"""
Private Knowledge Workspace - FastAPI backend (MVP)
=====================================================

Offline-first document workspace: upload documents, search them semantically,
chat with them (RAG), summarize, rewrite/simplify/translate/etc, compare
two documents, and convert between file formats - all backed by a local
Gemma 4 model served through Ollama, with FAISS for vector search and
SQLite for metadata.

Roadmap phases implemented here (see TODO.md for the authoritative status):
  Phase 1  - Project setup                                          [done]
  Phase 2  - File upload (pdf/docx/pptx/xlsx/csv/md/txt/code/image)  [done]
  Phase 3  - Document parsing                                       [done]
  Phase 4  - Chunking (350 words / 60 word overlap)                 [done]
  Phase 5  - Embeddings (bge-small-en-v1.5) -> FAISS, persisted      [done]
  Phase 6  - Gemma 4 integration via Ollama                         [done]
  Phase 7  - Offline RAG chat                          (/chat)      [done]
  Phase 8  - AI editing: summarize, rewrite, simplify, professional,
             bullets, translate, grammar    (/summarize, /rewrite)  [done]
  Phase 9  - Basic document comparison                 (/compare)   [done, basic]
  Phase 11 - Collections, grouped by file type          (/collections) [partial]
  Converter - Standalone format conversion              (/convert)  [done]
              PDF<->DOCX via pdf2docx, Office<->PDF via LibreOffice
              headless, plus small pure-Python paths for csv<->xlsx,
              txt/md<->docx, and image->pdf. Independent of the RAG
              pipeline - it does not touch the vector store or SQLite.

NOT implemented yet (see TODO.md for why, and the planned approach):
  Phase 10 - Knowledge graph
  Phase 11 - AI-driven smart tagging / topic clustering (collections
             below only do file-type grouping, not real "smart" org)
  Phase 12 - React/Next.js frontend
  Structural refactor into backend/api, backend/ai, etc. (deliberately
             deferred - see TODO.md, this is still the single-file MVP)
"""

from __future__ import annotations

import os
import pickle
import shutil
import sqlite3
import subprocess
import uuid
from contextlib import asynccontextmanager, contextmanager
from datetime import datetime, timezone
from typing import List, Optional

import numpy as np
import requests
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

# =============================================================================
# Configuration  (Phase 1)
# =============================================================================

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
UPLOAD_DIR = os.environ.get("PKW_UPLOAD_DIR", os.path.join(BASE_DIR, "uploads"))
VECTOR_DIR = os.environ.get("PKW_VECTOR_DIR", os.path.join(BASE_DIR, "vector_db"))
DB_PATH = os.environ.get("PKW_DB_PATH", os.path.join(BASE_DIR, "workspace.db"))
CONVERT_DIR = os.environ.get("PKW_CONVERT_DIR", os.path.join(BASE_DIR, "converted"))

FAISS_INDEX_PATH = os.path.join(VECTOR_DIR, "index.faiss")
FAISS_META_PATH = os.path.join(VECTOR_DIR, "meta.pkl")

EMBEDDING_MODEL_NAME = os.environ.get("PKW_EMBEDDING_MODEL", "BAAI/bge-small-en-v1.5")
EMBEDDING_DIM = 384  # bge-small-en-v1.5 output dimension

OLLAMA_HOST = os.environ.get("OLLAMA_HOST", "http://localhost:11434")
# gemma4:e4b is Ollama's own default/lowest-risk tag (~9.6GB) and matches the
# "Gemma 4 4B" size named in the original architecture doc. Bump to
# gemma4:12b / gemma4:26b / gemma4:31b in .env if your hardware allows it.
OLLAMA_MODEL = os.environ.get("OLLAMA_MODEL", "gemma3:4b")
# Gemma 4 supports 128K-256K context, but Ollama defaults new models to a 4K
# context window regardless - RAG prompts with several chunks can blow past
# that silently, so we set it explicitly on every call.
OLLAMA_NUM_CTX = int(os.environ.get("OLLAMA_NUM_CTX", "8192"))

CHUNK_SIZE_WORDS = int(os.environ.get("PKW_CHUNK_SIZE", "350"))
CHUNK_OVERLAP_WORDS = int(os.environ.get("PKW_CHUNK_OVERLAP", "60"))

# LibreOffice does the heavy lifting for any Office-format <-> PDF
# conversion, since it's the only free option that reliably preserves
# layout. It's a real desktop application, not a pip package - install it
# once (macOS: `brew install --cask libreoffice`, or libreoffice.org) and
# point PKW_LIBREOFFICE_PATH at the `soffice` binary if it isn't on PATH.
LIBREOFFICE_PATH = os.environ.get("PKW_LIBREOFFICE_PATH", "soffice")

CODE_EXTENSIONS = {
    ".py", ".js", ".jsx", ".ts", ".tsx", ".java", ".c", ".h", ".cpp", ".hpp",
    ".cs", ".go", ".rs", ".rb", ".php", ".swift", ".kt", ".kts", ".sh",
    ".sql", ".html", ".css", ".json", ".yaml", ".yml", ".xml",
}
IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".bmp", ".tiff", ".tif", ".gif"}

SUPPORTED_EXTENSIONS = {
    ".pdf": "pdf",
    ".docx": "docx",
    ".pptx": "pptx",
    ".xlsx": "xlsx",
    ".xls": "xlsx",
    ".csv": "csv",
    ".md": "text",
    ".txt": "text",
    **{ext: "code" for ext in CODE_EXTENSIONS},
    **{ext: "image" for ext in IMAGE_EXTENSIONS},
}

REWRITE_MODES = {"rewrite", "simplify", "professional", "bullets", "translate", "grammar"}

ALIGNMENT_THRESHOLD = 0.55  # cosine similarity below this = "no real match" (Phase 9)

# Formats LibreOffice can read/write headlessly. Used as the fallback path
# for any Office-format conversion not handled by a dedicated function below.
LIBREOFFICE_SOURCES = {"docx", "doc", "odt", "pptx", "ppt", "odp", "xlsx", "xls", "ods", "csv", "txt", "rtf"}
LIBREOFFICE_TARGETS = {"pdf", "docx", "odt", "pptx", "odp", "xlsx", "ods", "txt", "html"}

# Phase 12 - CORS, so the Next.js frontend (localhost:3000 in dev) can call this
# API from the browser. Comma-separated list; override in .env for other origins.
CORS_ORIGINS = [
    o.strip()
    for o in os.environ.get("PKW_CORS_ORIGINS", "http://localhost:3000").split(",")
    if o.strip()
]

os.makedirs(UPLOAD_DIR, exist_ok=True)
os.makedirs(VECTOR_DIR, exist_ok=True)
os.makedirs(CONVERT_DIR, exist_ok=True)


# =============================================================================
# Database (SQLite) - Phase 1
# =============================================================================

@contextmanager
def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def init_db():
    with get_db() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS documents (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                filename TEXT NOT NULL,
                filetype TEXT NOT NULL,
                upload_time TEXT NOT NULL,
                char_count INTEGER NOT NULL,
                num_chunks INTEGER NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS chunks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                doc_id INTEGER NOT NULL,
                chunk_index INTEGER NOT NULL,
                text TEXT NOT NULL,
                FOREIGN KEY (doc_id) REFERENCES documents (id)
            )
            """
        )


def insert_document(filename: str, filetype: str, char_count: int, num_chunks: int) -> int:
    with get_db() as conn:
        cur = conn.execute(
            "INSERT INTO documents (filename, filetype, upload_time, char_count, num_chunks) "
            "VALUES (?, ?, ?, ?, ?)",
            (filename, filetype, datetime.now(timezone.utc).isoformat(), char_count, num_chunks),
        )
        return cur.lastrowid


def insert_chunks(doc_id: int, chunks: List[str]):
    with get_db() as conn:
        conn.executemany(
            "INSERT INTO chunks (doc_id, chunk_index, text) VALUES (?, ?, ?)",
            [(doc_id, i, c) for i, c in enumerate(chunks)],
        )


def get_document(doc_id: int) -> Optional[dict]:
    with get_db() as conn:
        row = conn.execute("SELECT * FROM documents WHERE id = ?", (doc_id,)).fetchone()
        return dict(row) if row else None


def list_documents() -> List[dict]:
    with get_db() as conn:
        rows = conn.execute("SELECT * FROM documents ORDER BY id DESC").fetchall()
        return [dict(r) for r in rows]


def get_chunks_for_document(doc_id: int) -> List[str]:
    with get_db() as conn:
        rows = conn.execute(
            "SELECT text FROM chunks WHERE doc_id = ? ORDER BY chunk_index", (doc_id,)
        ).fetchall()
        return [r["text"] for r in rows]


def get_chunk(doc_id: int, chunk_index: int) -> Optional[str]:
    with get_db() as conn:
        row = conn.execute(
            "SELECT text FROM chunks WHERE doc_id = ? AND chunk_index = ?", (doc_id, chunk_index)
        ).fetchone()
        return row["text"] if row else None


# =============================================================================
# Document parsers - Phase 3
# =============================================================================

def parse_pdf(path: str) -> str:
    import fitz  # PyMuPDF

    parts = []
    with fitz.open(path) as doc:
        for page in doc:
            parts.append(page.get_text())
    return "\n".join(parts)


def parse_docx(path: str) -> str:
    import docx

    d = docx.Document(path)
    parts = [p.text for p in d.paragraphs if p.text]
    for table in d.tables:
        for row in table.rows:
            parts.append(" | ".join(cell.text for cell in row.cells))
    return "\n".join(parts)


def parse_pptx(path: str) -> str:
    from pptx import Presentation

    prs = Presentation(path)
    parts = []
    for i, slide in enumerate(prs.slides, start=1):
        parts.append(f"[Slide {i}]")
        for shape in slide.shapes:
            if shape.has_text_frame and shape.text_frame.text:
                parts.append(shape.text_frame.text)
            if shape.has_table:
                for row in shape.table.rows:
                    parts.append(" | ".join(cell.text for cell in row.cells))
        if slide.has_notes_slide and slide.notes_slide.notes_text_frame.text:
            parts.append(f"[Notes] {slide.notes_slide.notes_text_frame.text}")
    return "\n".join(parts)


def parse_xlsx(path: str) -> str:
    import openpyxl

    wb = openpyxl.load_workbook(path, data_only=True)
    parts = []
    for sheet in wb.worksheets:
        parts.append(f"[Sheet: {sheet.title}]")
        for row in sheet.iter_rows(values_only=True):
            if any(cell is not None for cell in row):
                parts.append(" | ".join("" if c is None else str(c) for c in row))
    return "\n".join(parts)


def parse_csv(path: str) -> str:
    import pandas as pd

    df = pd.read_csv(path)
    return df.to_string(index=False)


def parse_text(path: str) -> str:
    with open(path, "r", encoding="utf-8", errors="ignore") as f:
        return f.read()


def parse_image(path: str) -> str:
    import pytesseract
    from PIL import Image

    img = Image.open(path)
    return pytesseract.image_to_string(img)


PARSERS = {
    "pdf": parse_pdf,
    "docx": parse_docx,
    "pptx": parse_pptx,
    "xlsx": parse_xlsx,
    "csv": parse_csv,
    "text": parse_text,
    "code": parse_text,
    "image": parse_image,
}


def parse_document(path: str, filetype: str) -> str:
    parser = PARSERS.get(filetype)
    if parser is None:
        raise ValueError(f"No parser registered for filetype '{filetype}'")
    return parser(path)


# =============================================================================
# Chunking - Phase 4  (350 words / 60-word overlap, per TODO.md)
# =============================================================================

def chunk_text(
    text: str,
    chunk_size: int = CHUNK_SIZE_WORDS,
    overlap: int = CHUNK_OVERLAP_WORDS,
) -> List[str]:
    if overlap >= chunk_size:
        raise ValueError("overlap must be smaller than chunk_size")

    words = text.split()
    if not words:
        return []

    step = chunk_size - overlap
    chunks = []
    i = 0
    while True:
        window = words[i : i + chunk_size]
        chunks.append(" ".join(window))
        if i + chunk_size >= len(words):
            break
        i += step
    return chunks


# =============================================================================
# Embeddings - Phase 5
# =============================================================================

_embedding_model = None


def get_embedding_model():
    global _embedding_model
    if _embedding_model is None:
        from sentence_transformers import SentenceTransformer

        _embedding_model = SentenceTransformer(EMBEDDING_MODEL_NAME)
    return _embedding_model


def embed_texts(texts: List[str]) -> np.ndarray:
    if not texts:
        return np.zeros((0, EMBEDDING_DIM), dtype="float32")
    model = get_embedding_model()
    vectors = model.encode(
        texts, convert_to_numpy=True, show_progress_bar=False, normalize_embeddings=True
    )
    return vectors.astype("float32")


# =============================================================================
# Vector store (FAISS) - Phase 5, persisted to disk
# =============================================================================

class VectorStore:
    def __init__(self, dim: int, index_path: str, meta_path: str):
        import faiss

        self._faiss = faiss
        self.dim = dim
        self.index_path = index_path
        self.meta_path = meta_path

        if os.path.exists(index_path) and os.path.exists(meta_path):
            self.index = faiss.read_index(index_path)
            with open(meta_path, "rb") as f:
                self.metadata: List[dict] = pickle.load(f)
        else:
            self.index = faiss.IndexFlatIP(dim)  # inner product + normalised vectors = cosine sim
            self.metadata = []

    def add(self, vectors: np.ndarray, metadatas: List[dict]):
        if len(vectors) == 0:
            return
        self.index.add(vectors)
        self.metadata.extend(metadatas)
        self.save()

    def search(self, query_vector: np.ndarray, top_k: int = 5, doc_ids: Optional[List[int]] = None):
        if self.index.ntotal == 0:
            return []
        k = top_k if not doc_ids else min(self.index.ntotal, max(top_k * 10, 50))
        scores, indices = self.index.search(query_vector, k)
        results = []
        for score, idx in zip(scores[0], indices[0]):
            if idx == -1:
                continue
            meta = self.metadata[idx]
            if doc_ids and meta["doc_id"] not in doc_ids:
                continue
            results.append({**meta, "score": float(score)})
            if len(results) >= top_k:
                break
        return results

    def save(self):
        self._faiss.write_index(self.index, self.index_path)
        with open(self.meta_path, "wb") as f:
            pickle.dump(self.metadata, f)


_vector_store: Optional[VectorStore] = None


def get_vector_store() -> VectorStore:
    global _vector_store
    if _vector_store is None:
        _vector_store = VectorStore(EMBEDDING_DIM, FAISS_INDEX_PATH, FAISS_META_PATH)
    return _vector_store


def reset_vector_store():
    """Forces re-initialisation against (possibly patched) paths. Used by tests."""
    global _vector_store
    _vector_store = None


# =============================================================================
# Gemma 4 via Ollama - Phase 6
# =============================================================================

class OllamaError(RuntimeError):
    pass


def call_gemma(prompt: str, system: Optional[str] = None, temperature: float = 0.3) -> str:
    messages = ([{"role": "system", "content": system}] if system else []) + [
        {"role": "user", "content": prompt}
    ]
    try:
        resp = requests.post(
            f"{OLLAMA_HOST}/api/chat",
            json={
                "model": OLLAMA_MODEL,
                "messages": messages,
                "stream": False,
                "options": {"temperature": temperature, "num_ctx": OLLAMA_NUM_CTX},
            },
            timeout=600,
        )
        resp.raise_for_status()
    except requests.exceptions.RequestException as exc:
        raise OllamaError(
            f"Could not reach Ollama at {OLLAMA_HOST} for model '{OLLAMA_MODEL}'. "
            f"Make sure `ollama serve` is running and `ollama pull {OLLAMA_MODEL}` has "
            f"completed. Original error: {exc}"
        ) from exc

    data = resp.json()
    return data.get("message", {}).get("content", "").strip()


# =============================================================================
# Summarization (map-reduce for long docs) - Phase 8
# =============================================================================

def map_reduce_summarize(chunks: List[str], focus: Optional[str] = None, style: str = "concise") -> str:
    if not chunks:
        return ""

    length_hint = {
        "concise": "in 3-5 sentences",
        "detailed": "in a detailed multi-paragraph summary",
    }.get(style, "in 3-5 sentences")
    focus_clause = f" Focus specifically on: {focus}." if focus else ""
    system = "You are a precise, factual summarizer. Do not invent information that isn't present."

    if len(chunks) <= 6:
        combined = "\n\n".join(chunks)
        prompt = f"Summarize the following document {length_hint}.{focus_clause}\n\n{combined}"
        return call_gemma(prompt, system=system)

    group_size = 6
    partial_summaries = []
    for i in range(0, len(chunks), group_size):
        group = chunks[i : i + group_size]
        prompt = f"Summarize the following excerpt in 2-4 sentences:\n\n{chr(10).join(group)}"
        partial_summaries.append(call_gemma(prompt, system=system))

    combined_summary = "\n\n".join(partial_summaries)
    prompt = (
        "The following are summaries of consecutive sections of one document. Combine them "
        f"into a single coherent summary {length_hint}.{focus_clause}\n\n{combined_summary}"
    )
    return call_gemma(prompt, system=system)


def summarize_document(doc_id: int, focus: Optional[str] = None, style: str = "concise") -> str:
    all_chunks = get_chunks_for_document(doc_id)
    if not all_chunks:
        raise ValueError("Document has no chunks (did the upload succeed?)")

    if focus:
        query_vec = embed_texts([focus])
        results = get_vector_store().search(query_vec, top_k=8, doc_ids=[doc_id])
        chunks_to_use = [r["text"] for r in results] or all_chunks[:8]
    else:
        chunks_to_use = all_chunks

    return map_reduce_summarize(chunks_to_use, focus=focus, style=style)


# =============================================================================
# AI editing: rewrite / simplify / professional / bullets / translate / grammar
# - Phase 8
# =============================================================================

REWRITE_SYSTEM_PROMPTS = {
    "rewrite": (
        "You are an expert editor. Rewrite the user's text to improve clarity and flow "
        "while preserving its original meaning."
    ),
    "simplify": (
        "You are an expert editor. Rewrite the user's text using simpler words and shorter "
        "sentences so it is easy to understand, while preserving its original meaning."
    ),
    "professional": (
        "You are an expert editor. Rewrite the user's text in a polished, professional tone "
        "suitable for business communication, while preserving its original meaning."
    ),
    "bullets": (
        "You are an expert editor. Rewrite the user's text as a concise set of bullet points "
        "capturing all key information. Reply with only the bullet points."
    ),
    "grammar": (
        "You are a meticulous proofreader. Fix only the grammar, spelling, and punctuation "
        "errors in the user's text. Do not change the wording, tone, or structure beyond what "
        "is necessary to correct errors."
    ),
}


def rewrite_text(text: str, mode: str, target_language: Optional[str] = None) -> str:
    if mode not in REWRITE_MODES:
        raise ValueError(f"Unknown mode '{mode}'. Must be one of {sorted(REWRITE_MODES)}")

    if mode == "translate":
        if not target_language:
            raise ValueError("target_language is required when mode='translate'")
        system = (
            f"You are a professional translator. Translate the user's text into "
            f"{target_language}, preserving meaning, tone, and formatting. Reply with only "
            f"the translation."
        )
    else:
        system = REWRITE_SYSTEM_PROMPTS[mode]

    return call_gemma(text, system=system)


# =============================================================================
# Document comparison - Phase 9
# =============================================================================

def align_and_diff(chunks_a: List[str], chunks_b: List[str]) -> dict:
    """Greedy nearest-neighbour alignment between two chunk sets by cosine similarity."""
    if not chunks_a and not chunks_b:
        return {"pairs": [], "added": [], "removed": []}

    vecs_a = embed_texts(chunks_a) if chunks_a else np.zeros((0, EMBEDDING_DIM), dtype="float32")
    vecs_b = embed_texts(chunks_b) if chunks_b else np.zeros((0, EMBEDDING_DIM), dtype="float32")

    if len(chunks_a) and len(chunks_b):
        sim = vecs_a @ vecs_b.T  # vectors are L2-normalised -> inner product == cosine sim
    else:
        sim = np.zeros((len(chunks_a), len(chunks_b)))

    used_b = set()
    pairs, removed = [], []
    for i in range(len(chunks_a)):
        best_j, best_score = None, -1.0
        for j in range(len(chunks_b)):
            if j in used_b:
                continue
            if sim[i, j] > best_score:
                best_score, best_j = sim[i, j], j
        if best_j is not None and best_score >= ALIGNMENT_THRESHOLD:
            used_b.add(best_j)
            pairs.append((i, best_j, float(best_score)))
        else:
            removed.append(i)

    added = [j for j in range(len(chunks_b)) if j not in used_b]
    return {"pairs": pairs, "added": added, "removed": removed}


def generate_comparison_report(doc_id_a: int, doc_id_b: int) -> dict:
    doc_a = get_document(doc_id_a)
    doc_b = get_document(doc_id_b)
    if not doc_a or not doc_b:
        raise ValueError("One or both document IDs were not found")

    chunks_a = get_chunks_for_document(doc_id_a)
    chunks_b = get_chunks_for_document(doc_id_b)
    alignment = align_and_diff(chunks_a, chunks_b)
    system = "You are a precise document-comparison assistant."

    diffs = []
    for i, j, score in alignment["pairs"]:
        if score > 0.995:
            continue  # near-identical sections - skip the Gemma call
        prompt = (
            "Two versions of the same section from different document versions are shown "
            "below. Describe, in 1-3 sentences, what specifically changed between version A "
            "and version B (e.g. added clauses, removed sections, changed figures or dates). "
            "If there is no meaningful difference, say 'No meaningful change.'\n\n"
            f"Version A:\n{chunks_a[i]}\n\nVersion B:\n{chunks_b[j]}"
        )
        description = call_gemma(prompt, system=system)
        if "no meaningful change" not in description.lower():
            diffs.append({"type": "modified", "section": description})

    for i in alignment["removed"]:
        snippet = chunks_a[i][:200]
        diffs.append({"type": "removed", "section": f"Only in {doc_a['filename']}: {snippet}..."})

    for j in alignment["added"]:
        snippet = chunks_b[j][:200]
        diffs.append({"type": "added", "section": f"Only in {doc_b['filename']}: {snippet}..."})

    if diffs:
        summary_prompt = (
            f"You compared two documents ({doc_a['filename']} vs {doc_b['filename']}) and "
            "found the following differences:\n\n"
            + "\n".join(f"- [{d['type']}] {d['section']}" for d in diffs[:30])
            + "\n\nWrite a short executive summary (3-5 sentences) of the overall differences."
        )
        executive_summary = call_gemma(summary_prompt, system=system)
    else:
        executive_summary = "No meaningful differences were found between the two documents."

    return {
        "document_a": doc_a["filename"],
        "document_b": doc_b["filename"],
        "executive_summary": executive_summary,
        "differences": diffs,
    }


# =============================================================================
# Format conversion - standalone converter tool
# =============================================================================
# Independent of the RAG pipeline above: this never touches the vector store
# or SQLite. It takes whatever file the user uploads, converts it, and hands
# the result straight back - useful when someone just wants a PDF turned
# into an editable Word doc (or the reverse) without indexing it for chat.
#
# Conversion paths, in the order they're tried:
#   pdf        -> docx          via pdf2docx (pure Python, no install)
#   pdf        -> txt/md        via the existing PDF parser (Phase 3)
#   image      -> pdf           via Pillow (direct, no external tool)
#   csv <-> xlsx                via pandas
#   txt/md     -> docx          via python-docx (plain paragraphs)
#   docx/pptx/xlsx -> txt/md    via the existing parsers (Phase 3)
#   everything else             via LibreOffice headless (the general
#                                Office <-> PDF workhorse)

class ConversionError(RuntimeError):
    pass


def _run_libreoffice_convert(src_path: str, target_ext: str, out_dir: str) -> str:
    cmd = [
        LIBREOFFICE_PATH,
        "--headless",
        "--norestore",
        "--convert-to", target_ext,
        "--outdir", out_dir,
        src_path,
    ]
    try:
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
    except FileNotFoundError as exc:
        raise ConversionError(
            "LibreOffice isn't installed or isn't on your PATH. Install it "
            "(macOS: `brew install --cask libreoffice`, or download from "
            "libreoffice.org) and make sure `soffice` is runnable, or set "
            "the PKW_LIBREOFFICE_PATH environment variable to its full path."
        ) from exc

    if result.returncode != 0:
        raise ConversionError(f"LibreOffice conversion failed: {result.stderr or result.stdout}")

    base = os.path.splitext(os.path.basename(src_path))[0]
    out_path = os.path.join(out_dir, f"{base}.{target_ext}")
    if not os.path.exists(out_path):
        raise ConversionError("LibreOffice reported success but no output file was found.")
    return out_path


def _convert_pdf_to_docx(src_path: str, out_dir: str) -> str:
    from pdf2docx import Converter

    base = os.path.splitext(os.path.basename(src_path))[0]
    out_path = os.path.join(out_dir, f"{base}.docx")
    cv = Converter(src_path)
    try:
        cv.convert(out_path)
    finally:
        cv.close()
    return out_path


def _convert_image_to_pdf(src_path: str, out_dir: str) -> str:
    from PIL import Image

    base = os.path.splitext(os.path.basename(src_path))[0]
    out_path = os.path.join(out_dir, f"{base}.pdf")
    img = Image.open(src_path)
    if img.mode != "RGB":
        img = img.convert("RGB")
    img.save(out_path, "PDF")
    return out_path


def _convert_csv_xlsx(src_path: str, target_ext: str, out_dir: str) -> str:
    import pandas as pd

    base = os.path.splitext(os.path.basename(src_path))[0]
    out_path = os.path.join(out_dir, f"{base}.{target_ext}")
    if target_ext == "xlsx":
        df = pd.read_csv(src_path)
        df.to_excel(out_path, index=False)
    else:  # target_ext == "csv", source was xlsx
        df = pd.read_excel(src_path)
        df.to_csv(out_path, index=False)
    return out_path


def _convert_to_plain_text(src_path: str, source_ext: str, target_ext: str, out_dir: str) -> str:
    """Handles *->txt/md by reusing the existing parsers (Phase 3). This is
    content-only - it won't preserve layout, just the text itself."""
    filetype = SUPPORTED_EXTENSIONS.get(f".{source_ext}")
    if filetype is None:
        raise ConversionError(f"Don't know how to extract text from '.{source_ext}' files.")
    text = parse_document(src_path, filetype)
    base = os.path.splitext(os.path.basename(src_path))[0]
    out_path = os.path.join(out_dir, f"{base}.{target_ext}")
    with open(out_path, "w", encoding="utf-8") as f:
        f.write(text)
    return out_path


def _convert_text_to_docx(src_path: str, out_dir: str) -> str:
    import docx

    base = os.path.splitext(os.path.basename(src_path))[0]
    out_path = os.path.join(out_dir, f"{base}.docx")
    d = docx.Document()
    with open(src_path, "r", encoding="utf-8", errors="ignore") as f:
        for line in f:
            d.add_paragraph(line.rstrip("\n"))
    d.save(out_path)
    return out_path


def convert_file(src_path: str, source_ext: str, target_ext: str) -> str:
    source_ext = source_ext.lower().lstrip(".")
    target_ext = target_ext.lower().lstrip(".")

    if source_ext == target_ext:
        raise ConversionError("Source and target format are the same.")

    if source_ext == "pdf" and target_ext == "docx":
        return _convert_pdf_to_docx(src_path, CONVERT_DIR)

    if source_ext == "pdf" and target_ext in {"txt", "md"}:
        return _convert_to_plain_text(src_path, source_ext, target_ext, CONVERT_DIR)

    if source_ext in {"png", "jpg", "jpeg", "bmp", "tiff", "tif"} and target_ext == "pdf":
        return _convert_image_to_pdf(src_path, CONVERT_DIR)

    if {source_ext, target_ext} == {"csv", "xlsx"}:
        return _convert_csv_xlsx(src_path, target_ext, CONVERT_DIR)

    if source_ext in {"txt", "md"} and target_ext == "docx":
        return _convert_text_to_docx(src_path, CONVERT_DIR)

    if source_ext in {"docx", "pptx", "xlsx"} and target_ext in {"txt", "md"}:
        return _convert_to_plain_text(src_path, source_ext, target_ext, CONVERT_DIR)

    if source_ext in LIBREOFFICE_SOURCES and target_ext in LIBREOFFICE_TARGETS:
        return _run_libreoffice_convert(src_path, target_ext, CONVERT_DIR)

    raise ConversionError(
        f"No conversion path from '.{source_ext}' to '.{target_ext}' is implemented yet."
    )


# =============================================================================
# FastAPI app
# =============================================================================

@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    get_vector_store()  # loads the FAISS index from disk if present
    yield


app = FastAPI(title="Private Knowledge Workspace", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ChatRequest(BaseModel):
    message: str
    doc_ids: Optional[List[int]] = None
    top_k: int = Field(default=5, ge=1, le=20)


class SearchRequest(BaseModel):
    query: str
    top_k: int = Field(default=5, ge=1, le=20)
    doc_ids: Optional[List[int]] = None


class SummarizeRequest(BaseModel):
    doc_id: int
    focus: Optional[str] = None  # e.g. "Chapter 3" - restricts summary via semantic search
    style: str = "concise"  # concise | detailed


class RewriteRequest(BaseModel):
    text: Optional[str] = None
    doc_id: Optional[int] = None
    chunk_index: Optional[int] = None
    mode: str
    target_language: Optional[str] = None


class CompareRequest(BaseModel):
    doc_id_a: int
    doc_id_b: int


@app.post("/upload")
async def upload(file: UploadFile = File(...)):
    _, ext = os.path.splitext(file.filename.lower())
    filetype = SUPPORTED_EXTENSIONS.get(ext)
    if filetype is None:
        raise HTTPException(400, f"Unsupported file type '{ext}'.")

    dest_path = os.path.join(UPLOAD_DIR, file.filename)
    with open(dest_path, "wb") as f:
        shutil.copyfileobj(file.file, f)

    try:
        raw_text = parse_document(dest_path, filetype)
    except Exception as exc:
        raise HTTPException(422, f"Could not parse '{file.filename}': {exc}") from exc

    if not raw_text or not raw_text.strip():
        raise HTTPException(422, f"No extractable text found in '{file.filename}'.")

    chunks = chunk_text(raw_text)
    doc_id = insert_document(file.filename, filetype, len(raw_text), len(chunks))
    insert_chunks(doc_id, chunks)

    vectors = embed_texts(chunks)
    metadatas = [
        {"doc_id": doc_id, "chunk_index": i, "text": c, "filename": file.filename}
        for i, c in enumerate(chunks)
    ]
    get_vector_store().add(vectors, metadatas)

    return {"doc_id": doc_id, "filename": file.filename, "filetype": filetype, "num_chunks": len(chunks)}


@app.post("/search")
async def search(req: SearchRequest):
    query_vec = embed_texts([req.query])
    results = get_vector_store().search(query_vec, top_k=req.top_k, doc_ids=req.doc_ids)
    return {"results": results}


@app.post("/chat")
async def chat(req: ChatRequest):
    query_vec = embed_texts([req.message])
    results = get_vector_store().search(query_vec, top_k=req.top_k, doc_ids=req.doc_ids)

    if not results:
        return {
            "answer": "I don't have any indexed documents matching that yet - try uploading something first.",
            "sources": [],
        }

    context = "\n\n".join(f"[{r['filename']} #{r['chunk_index']}]\n{r['text']}" for r in results)
    prompt = f"Context:\n{context}\n\nQuestion: {req.message}\n\nAnswer using only the context above."
    system = (
        "You are a helpful assistant answering questions using only the provided document "
        "context. If the answer isn't in the context, say you don't know rather than guessing."
    )
    try:
        answer = call_gemma(prompt, system=system)
    except OllamaError as exc:
        raise HTTPException(503, str(exc)) from exc

    return {"answer": answer, "sources": results}


@app.post("/summarize")
async def summarize(req: SummarizeRequest):
    if not get_document(req.doc_id):
        raise HTTPException(404, f"No document with id {req.doc_id}")
    try:
        summary = summarize_document(req.doc_id, focus=req.focus, style=req.style)
    except OllamaError as exc:
        raise HTTPException(503, str(exc)) from exc
    return {"doc_id": req.doc_id, "summary": summary}


@app.post("/rewrite")
async def rewrite(req: RewriteRequest):
    if req.mode not in REWRITE_MODES:
        raise HTTPException(400, f"mode must be one of {sorted(REWRITE_MODES)}")

    if req.text:
        source_text = req.text
    elif req.doc_id is not None and req.chunk_index is not None:
        source_text = get_chunk(req.doc_id, req.chunk_index)
        if source_text is None:
            raise HTTPException(404, "No such doc_id/chunk_index")
    else:
        raise HTTPException(400, "Provide either 'text' or both 'doc_id' and 'chunk_index'.")

    try:
        result = rewrite_text(source_text, req.mode, req.target_language)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    except OllamaError as exc:
        raise HTTPException(503, str(exc)) from exc

    return {"mode": req.mode, "result": result}


@app.post("/compare")
async def compare(req: CompareRequest):
    try:
        report = generate_comparison_report(req.doc_id_a, req.doc_id_b)
    except ValueError as exc:
        raise HTTPException(404, str(exc)) from exc
    except OllamaError as exc:
        raise HTTPException(503, str(exc)) from exc
    return report


@app.post("/convert")
async def convert(file: UploadFile = File(...), target_format: str = Form(...)):
    """Converts an uploaded file to `target_format` and returns the result
    directly - not indexed, not stored in the RAG pipeline. Just a one-off
    conversion, entirely local."""
    _, ext = os.path.splitext(file.filename.lower())
    source_ext = ext.lstrip(".")
    if not source_ext:
        raise HTTPException(400, "Could not determine the source file's extension.")

    temp_name = f"{uuid.uuid4().hex}_{file.filename}"
    src_path = os.path.join(CONVERT_DIR, temp_name)
    with open(src_path, "wb") as f:
        shutil.copyfileobj(file.file, f)

    try:
        out_path = convert_file(src_path, source_ext, target_format)
    except ConversionError as exc:
        raise HTTPException(400, str(exc)) from exc
    finally:
        if os.path.exists(src_path):
            os.remove(src_path)

    original_base = os.path.splitext(file.filename)[0]
    target_ext = target_format.lower().lstrip(".")
    download_name = f"{original_base}.{target_ext}"
    return FileResponse(out_path, filename=download_name)


@app.get("/collections")
async def collections():
    docs = list_documents()
    groups: dict = {}
    for d in docs:
        groups.setdefault(d["filetype"], []).append(d)
    return {
        "collections": [{"name": k, "documents": v} for k, v in groups.items()],
        "note": (
            "Documents are currently grouped by file type only. AI-driven smart tagging and "
            "topic clustering (Phase 11) is on the roadmap - see TODO.md."
        ),
    }


@app.get("/documents")
async def documents():
    return {"documents": list_documents()}


@app.get("/health")
async def health():
    vector_store = get_vector_store()
    ollama_ok, ollama_detail = True, "reachable"
    try:
        r = requests.get(f"{OLLAMA_HOST}/api/tags", timeout=5)
        r.raise_for_status()
        models = [m["name"] for m in r.json().get("models", [])]
        if OLLAMA_MODEL not in models:
            ollama_ok = False
            ollama_detail = f"Ollama is running but '{OLLAMA_MODEL}' isn't pulled yet. Run: ollama pull {OLLAMA_MODEL}"
    except requests.exceptions.RequestException as exc:
        ollama_ok = False
        ollama_detail = f"Could not reach Ollama at {OLLAMA_HOST}: {exc}"

    return {
        "status": "ok",
        "documents_indexed": len(list_documents()),
        "chunks_indexed": vector_store.index.ntotal,
        "ollama": {"ok": ollama_ok, "model": OLLAMA_MODEL, "detail": ollama_detail},
    }


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
