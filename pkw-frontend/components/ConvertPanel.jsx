"use client";

import { useCallback, useRef, useState } from "react";
import { UploadCloud, ArrowRight, Download, RotateCcw } from "lucide-react";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

// Mirrors exactly what backend/main.py's convert_file() actually supports -
// keep this in sync if you add a new conversion path server-side.
const FORMAT_OPTIONS = {
  pdf: ["docx", "txt", "md"],
  docx: ["pdf", "txt", "md"],
  pptx: ["pdf"],
  xlsx: ["pdf", "csv"],
  csv: ["xlsx", "pdf"],
  txt: ["docx", "pdf"],
  md: ["docx"],
  png: ["pdf"],
  jpg: ["pdf"],
  jpeg: ["pdf"],
  bmp: ["pdf"],
  tiff: ["pdf"],
  tif: ["pdf"],
};

function getExtension(filename) {
  const parts = filename.toLowerCase().split(".");
  return parts.length > 1 ? parts.pop() : "";
}

export default function ConvertPanel() {
  const [file, setFile] = useState(null);
  const [sourceExt, setSourceExt] = useState(null);
  const [targetFormat, setTargetFormat] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [status, setStatus] = useState("idle"); // idle | converting | done | error
  const [error, setError] = useState(null);
  const [resultFilename, setResultFilename] = useState(null);
  const inputRef = useRef(null);

  const availableTargets = sourceExt ? FORMAT_OPTIONS[sourceExt] || [] : [];

  const pickFile = useCallback((fileList) => {
    const picked = fileList?.[0];
    if (!picked) return;
    const ext = getExtension(picked.name);

    if (!FORMAT_OPTIONS[ext]) {
      setError(
        `"." + ext + " isn't supported by the converter yet. Supported source types: ${Object.keys(
          FORMAT_OPTIONS
        ).join(", ")}.`
      );
      setFile(null);
      setSourceExt(null);
      return;
    }

    setFile(picked);
    setSourceExt(ext);
    setTargetFormat(FORMAT_OPTIONS[ext][0]);
    setStatus("idle");
    setError(null);
    setResultFilename(null);
  }, []);

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    pickFile(e.dataTransfer.files);
  };

  const runConversion = async () => {
    if (!file || !targetFormat) return;
    setStatus("converting");
    setError(null);

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("target_format", targetFormat);

      const res = await fetch(`${API_BASE}/convert`, {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        let message = "Conversion failed.";
        try {
          const data = await res.json();
          message = data.detail || message;
        } catch {
          /* response wasn't JSON - keep the generic message */
        }
        throw new Error(message);
      }

      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") || "";
      const match = disposition.match(/filename="?([^"]+)"?/);
      const base = file.name.substring(0, file.name.lastIndexOf(".")) || file.name;
      const filename = match ? match[1] : `${base}.${targetFormat}`;

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      setResultFilename(filename);
      setStatus("done");
    } catch (err) {
      setError(err.message || "Conversion failed unexpectedly.");
      setStatus("error");
    }
  };

  const reset = () => {
    setFile(null);
    setSourceExt(null);
    setTargetFormat(null);
    setStatus("idle");
    setError(null);
    setResultFilename(null);
  };

  return (
    <div className="max-w-xl mx-auto px-6 py-10">
      <p className="font-mono text-[11px] tracking-[0.2em] text-brass-bright/70 mb-2">
        FORMAT CONVERSION
      </p>
      <h2 className="font-display italic text-2xl text-bone mb-2">
        Change a document's format.
      </h2>
      <p className="text-sm text-bone/45 mb-8 leading-relaxed">
        Runs the same way as everything else here — the file never leaves your machine.
      </p>

      {!file && (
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
          className={`corner-frame cursor-pointer transition-colors flex flex-col items-center justify-center text-center py-14 px-8
            ${isDragging ? "text-brass bg-brass/5" : "text-ink-line hover:text-brass/50"}
          `}
        >
          <input
            ref={inputRef}
            type="file"
            className="hidden"
            onChange={(e) => pickFile(e.target.files)}
          />
          <UploadCloud className="mb-4 text-brass/80" size={36} strokeWidth={1.5} />
          <p className="font-display italic text-xl text-bone">Drop a file to convert</p>
          <p className="mt-1 text-bone/45 text-sm">
            PDF · DOCX · PPTX · XLSX · CSV · TXT · MD · images
          </p>
        </div>
      )}

      {file && (
        <div className="guide-tab rounded-md px-5 py-5">
          <div className="flex items-center justify-between mb-5">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-paper-ink truncate">{file.name}</p>
              <p className="font-mono text-[11px] text-paper-ink/50 uppercase mt-0.5">
                {sourceExt}
              </p>
            </div>
            <button
              onClick={reset}
              className="text-paper-ink/40 hover:text-paper-ink/70 transition-colors shrink-0 ml-3"
              title="Choose a different file"
            >
              <RotateCcw size={16} />
            </button>
          </div>

          <div className="flex items-center gap-3 mb-6">
            <span className="font-mono text-xs uppercase text-paper-ink/60 border border-paper-ink/20 rounded-[2px] px-2 py-1">
              {sourceExt}
            </span>
            <ArrowRight size={14} className="text-paper-ink/40" />
            <select
              value={targetFormat || ""}
              onChange={(e) => setTargetFormat(e.target.value)}
              className="font-mono text-xs uppercase bg-paper-dim border border-paper-ink/20 rounded-[2px] px-2 py-1 text-paper-ink"
            >
              {availableTargets.map((fmt) => (
                <option key={fmt} value={fmt}>
                  {fmt}
                </option>
              ))}
            </select>
          </div>

          {status === "done" ? (
            <div className="flex items-center gap-2 text-teal-bright text-sm font-medium">
              <Download size={16} />
              Downloaded {resultFilename}
            </div>
          ) : (
            <button
              onClick={runConversion}
              disabled={status === "converting"}
              className="w-full bg-brass hover:bg-brass-bright disabled:opacity-50 disabled:cursor-not-allowed text-ink font-semibold text-sm rounded-[3px] py-2.5 transition-colors"
            >
              {status === "converting" ? "Converting…" : `Convert to ${targetFormat?.toUpperCase() || ""}`}
            </button>
          )}
        </div>
      )}

      {error && <p className="mt-3 text-xs text-rust font-mono">{error}</p>}

      {status === "done" && (
        <button
          onClick={reset}
          className="mt-4 text-xs text-bone/35 hover:text-bone/60 transition-colors"
        >
          Convert another file →
        </button>
      )}
    </div>
  );
}
