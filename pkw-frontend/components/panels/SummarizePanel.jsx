"use client";

import { useState } from "react";
import { Sparkles } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import Spinner from "@/components/ui/Spinner";
import { EmptyState, ErrorNote } from "@/components/ui/EmptyState";

export default function SummarizePanel({ documents }) {
  const [docId, setDocId] = useState("");
  const [focus, setFocus] = useState("");
  const [style, setStyle] = useState("concise");
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const run = async () => {
    if (!docId) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const res = await api.summarize({
        docId: Number(docId),
        focus: focus.trim() || null,
        style,
      });
      setResult(res.summary);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  if (documents.length === 0) {
    return (
      <EmptyState
        title="Nothing to summarize yet"
        body="Upload a document from the catalog on the left to summarize it here."
      />
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-6 py-8 space-y-6">
      <div>
        <h2 className="font-display italic text-2xl text-bone">Summarize a document</h2>
        <p className="text-sm text-bone/45 mt-1">
          Runs a map-reduce summary through Gemma, chunk by chunk, then combines the results.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <Field label="Document">
          <select
            value={docId}
            onChange={(e) => setDocId(e.target.value)}
            className="w-full bg-ink border border-ink-line rounded-sm px-3 py-2 text-sm text-bone focus:border-brass/60"
          >
            <option value="">Choose a document…</option>
            {documents.map((d) => (
              <option key={d.id} value={d.id}>
                {d.filename}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Length">
          <select
            value={style}
            onChange={(e) => setStyle(e.target.value)}
            className="w-full bg-ink border border-ink-line rounded-sm px-3 py-2 text-sm text-bone focus:border-brass/60"
          >
            <option value="concise">Concise (3–5 sentences)</option>
            <option value="detailed">Detailed (multi-paragraph)</option>
          </select>
        </Field>

        <div className="col-span-2">
          <Field label="Focus on a section (optional)">
            <input
              value={focus}
              onChange={(e) => setFocus(e.target.value)}
              placeholder="e.g. Chapter 3, the payment terms, the conclusion"
              className="w-full bg-ink border border-ink-line rounded-sm px-3 py-2 text-sm text-bone placeholder:text-bone/35 focus:border-brass/60"
            />
          </Field>
        </div>
      </div>

      <Button onClick={run} disabled={!docId || busy}>
        {busy ? <Spinner className="w-4 h-4" /> : <Sparkles size={15} />}
        Summarize
      </Button>

      <ErrorNote message={error} />

      {result && (
        <Card className="p-5">
          <p className="text-[11px] font-mono uppercase tracking-wider text-brass-bright/80 mb-2">
            Summary
          </p>
          <p className="text-sm text-bone leading-relaxed whitespace-pre-wrap">{result}</p>
        </Card>
      )}
    </div>
  );
}

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="block text-xs text-bone/50 mb-1.5">{label}</span>
      {children}
    </label>
  );
}
