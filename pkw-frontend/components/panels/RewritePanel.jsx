"use client";

import { useState } from "react";
import { Wand2 } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import Textarea from "@/components/ui/Textarea";
import Spinner from "@/components/ui/Spinner";
import { ErrorNote } from "@/components/ui/EmptyState";

const MODES = [
  { id: "rewrite", label: "Rewrite" },
  { id: "simplify", label: "Simplify" },
  { id: "professional", label: "Professional" },
  { id: "bullets", label: "Bullet points" },
  { id: "grammar", label: "Fix grammar" },
  { id: "translate", label: "Translate" },
];

export default function RewritePanel({ documents }) {
  const [source, setSource] = useState("paste"); // "paste" | "document"
  const [text, setText] = useState("");
  const [docId, setDocId] = useState("");
  const [chunkIndex, setChunkIndex] = useState(0);
  const [mode, setMode] = useState("rewrite");
  const [targetLanguage, setTargetLanguage] = useState("");
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const selectedDoc = documents.find((d) => String(d.id) === String(docId));

  const canRun =
    mode &&
    (mode !== "translate" || targetLanguage.trim()) &&
    (source === "paste" ? text.trim() : docId !== "");

  const run = async () => {
    if (!canRun) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const res = await api.rewrite({
        text: source === "paste" ? text.trim() : null,
        docId: source === "document" ? Number(docId) : null,
        chunkIndex: source === "document" ? Number(chunkIndex) : null,
        mode,
        targetLanguage: mode === "translate" ? targetLanguage.trim() : null,
      });
      setResult(res.result);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-6 py-8 space-y-6">
      <div>
        <h2 className="font-display italic text-2xl text-bone">Rewrite</h2>
        <p className="text-sm text-bone/45 mt-1">
          Paste text directly, or point at a chunk from something already in the catalog.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {MODES.map((m) => (
          <button
            key={m.id}
            onClick={() => setMode(m.id)}
            className={`px-3 py-1.5 rounded-sm text-xs font-medium border transition-colors
              ${mode === m.id
                ? "border-brass text-brass-bright bg-brass/10"
                : "border-ink-line text-bone/50 hover:text-bone/80"}
            `}
          >
            {m.label}
          </button>
        ))}
      </div>

      {mode === "translate" && (
        <input
          value={targetLanguage}
          onChange={(e) => setTargetLanguage(e.target.value)}
          placeholder="Target language, e.g. Portuguese"
          className="w-full bg-ink border border-ink-line rounded-sm px-3 py-2 text-sm text-bone placeholder:text-bone/35 focus:border-brass/60"
        />
      )}

      <div className="flex gap-1 text-xs">
        <SourceTab active={source === "paste"} onClick={() => setSource("paste")}>
          Paste text
        </SourceTab>
        <SourceTab
          active={source === "document"}
          onClick={() => setSource("document")}
          disabled={documents.length === 0}
        >
          From a document
        </SourceTab>
      </div>

      {source === "paste" ? (
        <Textarea
          rows={7}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Paste the text you want rewritten…"
        />
      ) : (
        <div className="grid grid-cols-2 gap-4">
          <select
            value={docId}
            onChange={(e) => {
              setDocId(e.target.value);
              setChunkIndex(0);
            }}
            className="bg-ink border border-ink-line rounded-sm px-3 py-2 text-sm text-bone focus:border-brass/60"
          >
            <option value="">Choose a document…</option>
            {documents.map((d) => (
              <option key={d.id} value={d.id}>
                {d.filename}
              </option>
            ))}
          </select>
          <select
            value={chunkIndex}
            onChange={(e) => setChunkIndex(e.target.value)}
            disabled={!selectedDoc}
            className="bg-ink border border-ink-line rounded-sm px-3 py-2 text-sm text-bone focus:border-brass/60 disabled:opacity-40"
          >
            {selectedDoc &&
              Array.from({ length: selectedDoc.num_chunks }, (_, i) => (
                <option key={i} value={i}>
                  Chunk #{i}
                </option>
              ))}
          </select>
        </div>
      )}

      <Button onClick={run} disabled={!canRun || busy}>
        {busy ? <Spinner className="w-4 h-4" /> : <Wand2 size={15} />}
        Run
      </Button>

      <ErrorNote message={error} />

      {result && (
        <Card className="p-5">
          <p className="text-[11px] font-mono uppercase tracking-wider text-brass-bright/80 mb-2">
            Result · {mode}
          </p>
          <p className="text-sm text-bone leading-relaxed whitespace-pre-wrap">{result}</p>
        </Card>
      )}
    </div>
  );
}

function SourceTab({ active, onClick, disabled, children }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`px-3 py-1.5 rounded-t-sm border-b-2 transition-colors disabled:opacity-30
        ${active ? "border-brass text-brass-bright" : "border-transparent text-bone/40 hover:text-bone/70"}
      `}
    >
      {children}
    </button>
  );
}
