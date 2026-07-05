# Private Knowledge Workspace — MVP backend

A working slice of the full architecture in your doc: **phases 1–7** of the
roadmap (project setup → upload → parse → chunk → embed → FAISS → Gemma chat),
plus a bonus `/summarize` endpoint. One file, `main.py`, FastAPI backend only
(no frontend yet). Everything runs locally — nothing leaves your machine.

Supports: PDF, DOCX, PPTX, XLSX, CSV, Markdown, TXT, code files (as plain
text), and images (via OCR, see note below).

**Assumption I made:** you're serving Gemma 4 through **Ollama** (the
fastest path to "download it and verify it's working"). If that's wrong,
skip to "Not using Ollama?" below — it's a one-function swap.

## 1. Prerequisites

- Python 3.10+
- [Ollama](https://ollama.com) installed, with a Gemma 4 model pulled:
  ```bash
  ollama pull gemma4:4b        # ~2.5GB, good default for most laptops
  # or gemma4:12b / gemma4:26b / gemma4:31b if your hardware can take it
  ollama run gemma4:4b "say hi"   # confirm it responds, then Ctrl+D
  ```
  Check `ollama list` to see the exact tag you actually have — if it's not
  `gemma4:4b`, update `OLLAMA_MODEL` near the top of `main.py`.

## 2. Set up the venv

```bash
# macOS / Linux
python3 -m venv venv
source venv/bin/activate

# Windows
python -m venv venv
venv\Scripts\activate

pip install -r requirements.txt
```

The first time you actually call `/upload`, `sentence-transformers` will
download the embedding model (`bge-small-en-v1.5`, ~130MB) from Hugging Face —
that's the one piece that needs internet, one time only. Everything after
that is fully offline.

## 3. Run it

```bash
uvicorn main:app --reload --port 8000
```

Visit `http://localhost:8000/docs` for interactive Swagger docs, or use curl:

```bash
# Upload a document
curl -X POST http://localhost:8000/upload -F "file=@/path/to/some.pdf"

# Ask a question (RAG: retrieves relevant chunks, then asks Gemma)
curl -X POST http://localhost:8000/chat \
  -H "Content-Type: application/json" \
  -d '{"query": "What are the payment terms?"}'

# Semantic search only, no LLM call
curl -X POST http://localhost:8000/search \
  -H "Content-Type: application/json" \
  -d '{"query": "renewable energy policy"}'

# Summarize a specific uploaded document (use the document_id from /upload's response)
curl -X POST http://localhost:8000/summarize \
  -H "Content-Type: application/json" \
  -d '{"document_id": 1}'

# List everything you've indexed so far
curl http://localhost:8000/documents
```

Data persists in `workspace.db` (SQLite, metadata) and `vector_db/index.faiss`
(the vector index) — both are created next to `main.py` and survive restarts.

## 4. Not using Ollama?

Everything (parsing, chunking, embeddings, FAISS, the API routes) is backend-
agnostic. The only thing to change is `ask_gemma()` in `main.py`:

**llama.cpp** (via `llama-server`'s OpenAI-compatible endpoint):
```python
def ask_gemma(prompt: str, system: Optional[str] = None) -> str:
    messages = ([{"role": "system", "content": system}] if system else []) + \
               [{"role": "user", "content": prompt}]
    resp = requests.post("http://localhost:8080/v1/chat/completions",
                          json={"messages": messages}, timeout=180)
    resp.raise_for_status()
    return resp.json()["choices"][0]["message"]["content"].strip()
```

**Transformers** (local HF weights, loaded once and reused):
```python
_tok = _model = None
def ask_gemma(prompt: str, system: Optional[str] = None) -> str:
    global _tok, _model
    if _model is None:
        from transformers import AutoModelForCausalLM, AutoTokenizer
        _tok = AutoTokenizer.from_pretrained("google/gemma-4-E4B-it")
        _model = AutoModelForCausalLM.from_pretrained("google/gemma-4-E4B-it", device_map="auto")
    msgs = ([{"role": "system", "content": system}] if system else []) + \
           [{"role": "user", "content": prompt}]
    ids = _tok.apply_chat_template(msgs, add_generation_prompt=True, return_tensors="pt").to(_model.device)
    out = _model.generate(ids, max_new_tokens=512)
    return _tok.decode(out[0][ids.shape[-1]:], skip_special_tokens=True).strip()
```
(Transformers pulls in `torch` + `transformers` + `accelerate` — heavier
install, but no separate server process to manage.)

## 5. Image OCR note

`pytesseract` (in requirements.txt) is just a Python wrapper — it needs the
actual Tesseract binary installed separately:
```bash
brew install tesseract              # macOS
sudo apt install tesseract-ocr      # Ubuntu/Debian
# Windows: https://github.com/UB-Mannheim/tesseract/wiki
```
If it's missing, uploading an image returns a clear error rather than crashing
the server.

## 6. Gotchas

- **Changing the embedding model** (`EMBED_MODEL_NAME`) changes the vector
  dimension, which breaks the existing index. Delete `workspace.db` and
  `vector_db/index.faiss` and re-upload after switching.
- The chunker splits on whitespace as a fast proxy for tokens — fine for v1,
  but if you want exact token-based chunking later, swap in Gemma's own
  tokenizer via `transformers.AutoTokenizer`.

## 7. What's next (not built yet)

This covers phases 1–7 of your roadmap. Still open, in the order they appear
in your doc: document comparison (phase 9), knowledge graph extraction
(phase 10), smart auto-organization into collections (phase 11), and the
React/Next.js frontend (phase 12) — this MVP is backend-only, tested via
curl/Swagger. Happy to build any of those next; the modular
`backend/api|ai|parser|rag|...` folder split from your architecture doc is
also a quick follow-up once you want to move past a single file.
