"use client";

import { useState } from "react";
import { GitCompareArrows, Plus, Minus, Pencil } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import Spinner from "@/components/ui/Spinner";
import { EmptyState, ErrorNote } from "@/components/ui/EmptyState";

const DIFF_STYLES = {
  added: { Icon: Plus, color: "text-teal-bright", label: "Added" },
  removed: { Icon: Minus, color: "text-rust", label: "Removed" },
  modified: { Icon: Pencil, color: "text-brass-bright", label: "Changed" },
};

export default function ComparePanel({ documents }) {
  const [docIdA, setDocIdA] = useState("");
  const [docIdB, setDocIdB] = useState("");
  const [report, setReport] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const canRun = docIdA && docIdB && docIdA !== docIdB;

  const run = async () => {
    if (!canRun) return;
    setBusy(true);
    setError(null);
    setReport(null);
    try {
      const res = await api.compare({ docIdA: Number(docIdA), docIdB: Number(docIdB) });
      setReport(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  if (documents.length < 2) {
    return (
      <EmptyState
        title="Need two documents to compare"
        body="Upload at least two versions of a document in the catalog on the left — then bring them here."
      />
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-6 py-8 space-y-6">
      <div>
        <h2 className="font-display italic text-2xl text-bone">Compare two versions</h2>
        <p className="text-sm text-bone/45 mt-1">
          Aligns matching sections by meaning, then explains what changed between them.
        </p>
      </div>

      <div className="flex items-center gap-3">
        <select
          value={docIdA}
          onChange={(e) => setDocIdA(e.target.value)}
          className="flex-1 bg-ink border border-ink-line rounded-sm px-3 py-2 text-sm text-bone focus:border-brass/60"
        >
          <option value="">Version A…</option>
          {documents.map((d) => (
            <option key={d.id} value={d.id}>
              {d.filename}
            </option>
          ))}
        </select>
        <span className="text-bone/30 text-xs font-mono">vs</span>
        <select
          value={docIdB}
          onChange={(e) => setDocIdB(e.target.value)}
          className="flex-1 bg-ink border border-ink-line rounded-sm px-3 py-2 text-sm text-bone focus:border-brass/60"
        >
          <option value="">Version B…</option>
          {documents.map((d) => (
            <option key={d.id} value={d.id}>
              {d.filename}
            </option>
          ))}
        </select>
      </div>

      <Button onClick={run} disabled={!canRun || busy}>
        {busy ? <Spinner className="w-4 h-4" /> : <GitCompareArrows size={15} />}
        Compare
      </Button>

      <ErrorNote message={error} />

      {report && (
        <div className="space-y-4">
          <Card className="p-5">
            <p className="text-[11px] font-mono uppercase tracking-wider text-brass-bright/80 mb-2">
              Executive summary
            </p>
            <p className="text-sm text-bone leading-relaxed whitespace-pre-wrap">
              {report.executive_summary}
            </p>
          </Card>

          {report.differences.length > 0 && (
            <div className="space-y-2">
              {report.differences.map((d, i) => {
                const style = DIFF_STYLES[d.type] || DIFF_STYLES.modified;
                const { Icon } = style;
                return (
                  <div
                    key={i}
                    className="flex gap-3 items-start rounded-sm border border-ink-line bg-ink-soft px-3 py-2.5"
                  >
                    <Icon size={14} className={`mt-0.5 shrink-0 ${style.color}`} />
                    <div>
                      <p className={`text-[10px] font-mono uppercase tracking-wider ${style.color}`}>
                        {style.label}
                      </p>
                      <p className="text-sm text-bone/85 leading-relaxed">{d.section}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
