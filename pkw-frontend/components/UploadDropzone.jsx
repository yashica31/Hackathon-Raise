"use client";

import { useCallback, useRef, useState } from "react";
import { UploadCloud } from "lucide-react";
import { api, ApiError } from "@/lib/api";

const ACCEPTED_HINT = "PDF · DOCX · PPTX · XLSX · CSV · TXT · code · images";

export default function UploadDropzone({ onUploaded, compact = false }) {
  const [isDragging, setIsDragging] = useState(false);
  const [pending, setPending] = useState(null); // { name, progress }
  const [error, setError] = useState(null);
  const inputRef = useRef(null);

  const uploadFile = useCallback(
    async (file) => {
      setError(null);
      setPending({ name: file.name, progress: 0 });
      try {
        const result = await api.upload(file, (progress) =>
          setPending((p) => (p ? { ...p, progress } : p))
        );
        onUploaded?.(result);
      } catch (err) {
        const message = err instanceof ApiError ? err.message : "Upload failed unexpectedly.";
        setError(message);
      } finally {
        setPending(null);
      }
    },
    [onUploaded]
  );

  const handleFiles = useCallback(
    (fileList) => {
      const file = fileList?.[0];
      if (file) uploadFile(file);
    },
    [uploadFile]
  );

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    handleFiles(e.dataTransfer.files);
  };

  return (
    <div>
      {/* A thin brass rail caps the slot like the metal runner at the
          front of a drawer, reinforcing that this is where a card goes in. */}
      <div className={`rail text-brass/50 mb-0 ${compact ? "opacity-70" : ""}`} />

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && inputRef.current?.click()}
        className={`corner-frame cursor-pointer transition-colors
          flex flex-col items-center justify-center text-center
          ${compact ? "py-6 px-4" : "py-16 px-8"}
          ${isDragging ? "text-brass bg-brass/5" : "text-ink-line hover:text-brass/50"}
        `}
      >
        <input
          ref={inputRef}
          type="file"
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />
        <UploadCloud
          className={`${compact ? "mb-2" : "mb-4"} text-brass/80`}
          size={compact ? 24 : 40}
          strokeWidth={1.5}
        />
        {pending ? (
          <div className="w-full max-w-xs">
            <p className="font-mono text-xs text-bone/70 mb-2 truncate">{pending.name}</p>
            <div className="h-1 w-full rounded-full bg-ink-line overflow-hidden">
              <div
                className="h-full bg-brass transition-all duration-150"
                style={{ width: `${pending.progress}%` }}
              />
            </div>
          </div>
        ) : (
          <>
            <p className={`font-display italic ${compact ? "text-base" : "text-2xl"} text-bone`}>
              {compact ? "Add another document" : "Drop a document here"}
            </p>
            <p className={`mt-1 text-bone/45 ${compact ? "text-xs" : "text-sm"}`}>
              or click to browse — {ACCEPTED_HINT}
            </p>
          </>
        )}
      </div>
      {error && (
        <p className="mt-2 text-xs text-rust font-mono">{error}</p>
      )}
    </div>
  );
}
