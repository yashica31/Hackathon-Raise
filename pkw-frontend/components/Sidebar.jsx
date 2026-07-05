"use client";

import DocumentCard from "@/components/DocumentCard";
import UploadDropzone from "@/components/UploadDropzone";
import { BookOpen } from "lucide-react";

export default function Sidebar({
  documents,
  selectedIds,
  onToggleSelect,
  onUploaded,
  loading,
}) {
  return (
    <aside className="w-[300px] shrink-0 border-r border-ink-line bg-ink flex flex-col h-full">
      <div className="px-5 pt-6 pb-4">
        <div className="flex items-center gap-2 text-brass-bright">
          <BookOpen size={18} strokeWidth={1.75} />
          <h1 className="font-display italic text-lg">The Catalog</h1>
        </div>
        <p className="mt-1 text-xs text-bone/40 font-mono">
          {documents.length} document{documents.length === 1 ? "" : "s"} indexed
        </p>
      </div>

      <div className="flex-1 overflow-y-auto px-4 space-y-3 pb-4">
        {loading && (
          <p className="text-xs text-bone/40 font-mono px-1">Loading catalog…</p>
        )}
        {!loading && documents.length === 0 && (
          <div className="text-center py-8 px-2">
            <p className="text-sm text-bone/50">
              No cards in the catalog yet. Upload a document below to start one.
            </p>
          </div>
        )}
        {documents.map((doc) => (
          <DocumentCard
            key={doc.id}
            doc={doc}
            selected={selectedIds.includes(doc.id)}
            onClick={() => onToggleSelect(doc.id)}
          />
        ))}
      </div>

      {selectedIds.length > 0 && (
        <p className="px-5 pb-2 text-[11px] font-mono text-brass-bright/80">
          Chat + search scoped to {selectedIds.length} selected
        </p>
      )}

      <div className="px-4 pb-5 pt-2 border-t border-ink-line">
        <UploadDropzone onUploaded={onUploaded} compact />
      </div>
    </aside>
  );
}
