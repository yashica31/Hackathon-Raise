"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import Card from "@/components/ui/Card";
import Spinner from "@/components/ui/Spinner";
import { EmptyState } from "@/components/ui/EmptyState";

export default function CollectionsPanel({ documents }) {
  const [collections, setCollections] = useState(null);
  const [note, setNote] = useState(null);
  const [busy, setBusy] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setBusy(true);
    api
      .collections()
      .then((res) => {
        if (cancelled) return;
        setCollections(res.collections);
        setNote(res.note);
      })
      .finally(() => !cancelled && setBusy(false));
    return () => {
      cancelled = true;
    };
  }, [documents.length]);

  if (documents.length === 0) {
    return (
      <EmptyState
        title="The shelves are empty"
        body="Once you upload documents, they'll be grouped here by file type."
      />
    );
  }

  if (busy) {
    return (
      <div className="flex items-center gap-2 text-bone/40 text-sm px-6 py-8">
        <Spinner className="w-4 h-4" />
        Sorting the shelves…
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-6 py-8 space-y-6">
      <div>
        <h2 className="font-display italic text-2xl text-bone">Collections</h2>
        {note && <p className="text-sm text-bone/40 mt-1">{note}</p>}
      </div>

      <div className="space-y-4">
        {collections.map((group) => (
          <Card key={group.name} className="p-4">
            <p className="text-[11px] font-mono uppercase tracking-wider text-brass-bright/80 mb-3">
              {group.name} · {group.documents.length}
            </p>
            <ul className="space-y-1.5">
              {group.documents.map((d) => (
                <li key={d.id} className="text-sm text-bone/80 flex justify-between">
                  <span className="truncate">{d.filename}</span>
                  <span className="font-mono text-xs text-bone/35 shrink-0 ml-3">
                    {d.num_chunks} chunks
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </div>
  );
}
