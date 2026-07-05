"use client";

import { motion } from "framer-motion";
import {
  FileText,
  FileCode,
  FileSpreadsheet,
  Image as ImageIcon,
  Presentation,
} from "lucide-react";

const TYPE_META = {
  pdf: { label: "PDF", Icon: FileText },
  docx: { label: "DOCX", Icon: FileText },
  pptx: { label: "PPTX", Icon: Presentation },
  xlsx: { label: "XLSX", Icon: FileSpreadsheet },
  csv: { label: "CSV", Icon: FileSpreadsheet },
  text: { label: "TXT", Icon: FileText },
  code: { label: "CODE", Icon: FileCode },
  image: { label: "IMG", Icon: ImageIcon },
};

function formatDate(iso) {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  } catch {
    return "";
  }
}

// Turns a document id into something that reads like a library call
// number — deterministic, not random, so the same doc always gets the
// same "shelf mark". Purely cosmetic, but grounded in the id so it's
// stable across re-renders instead of feeling arbitrary.
function callNumber(id) {
  const hash = String(id).replace(/[^a-zA-Z0-9]/g, "").slice(0, 6).toUpperCase() || "000000";
  return `MS ${hash}`;
}

export default function DocumentCard({ doc, selected, onClick }) {
  // Guard against undefined/null doc slipping through from a bad map()
  // or prop mismatch upstream — better to render nothing than crash
  // the whole workspace.
  if (!doc) return null;

  const meta = TYPE_META[doc.filetype] || TYPE_META.text;
  const { Icon } = meta;

  return (
    <motion.button
      onClick={onClick}
      whileHover={{ x: 2 }}
      whileTap={{ scale: 0.99 }}
      className={`group relative w-full text-left rounded-r-md rounded-l-sm
        border-y border-r border-ink-line bg-ink-soft pl-4 pr-3 pt-3 pb-2.5
        transition-colors
        ${selected ? "border-l-[3px] border-l-brass bg-ink-soft" : "border-l border-l-ink-line hover:border-l-brass/40"}
      `}
    >
      {/* filetype stamp badge — the one deliberate flourish per card */}
      <span
        className={`stamp absolute -top-2 right-3 inline-flex items-center gap-1 rounded-[2px]
          border px-1.5 py-0.5 text-[10px] font-mono tracking-wider
          ${selected ? "border-brass text-brass-bright bg-ink" : "border-bone/25 text-bone/50 bg-ink"}
        `}
      >
        <Icon size={10} strokeWidth={2} />
        {meta.label}
      </span>

      <p className="font-mono text-[10px] tracking-widest text-brass-dim/70 mb-1">
        {callNumber(doc.id)}
      </p>

      <p className="truncate pr-2 text-sm font-medium text-bone">{doc.filename}</p>

      <div className="perforated mt-2 mb-2 text-bone/40" />

      <div className="flex items-center justify-between">
        <p className="font-mono text-[11px] text-bone/45 tracking-wide">
          {doc.num_chunks} chunk{doc.num_chunks === 1 ? "" : "s"}
        </p>
        {/* due-date stamp — reuses the same ink-stamp rotation as the
            filetype badge, so the two read as one consistent object
            language rather than two different effects. */}
        <p className="stamp font-mono text-[10px] text-teal-bright/70 border border-teal-bright/25 rounded-[2px] px-1 leading-tight">
          {formatDate(doc.upload_time)}
        </p>
      </div>
    </motion.button>
  );
}