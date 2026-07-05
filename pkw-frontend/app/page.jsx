"use client";

import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  MessageSquare,
  Sparkles,
  GitCompareArrows,
  Repeat,
} from "lucide-react";
import UploadDropzone from "@/components/UploadDropzone";

const FEATURES = [
  {
    letter: "A",
    Icon: MessageSquare,
    title: "Ask",
    body: "Chat with your documents directly — answers are grounded only in what you uploaded.",
  },
  {
    letter: "B",
    Icon: Sparkles,
    title: "Rework",
    body: "Summarize, simplify, translate, or rewrite any passage in a chosen tone.",
  },
  {
    letter: "C",
    Icon: GitCompareArrows,
    title: "Compare",
    body: "Line up two versions of a document and see exactly what changed.",
  },
  {
    letter: "D",
    Icon: Repeat,
    title: "Convert",
    body: "Turn a PDF into an editable Word doc, or the reverse — without leaving your machine.",
  },
];

export default function LandingPage() {
  const router = useRouter();

  return (
    <main className="min-h-screen bg-ink bg-grain flex flex-col">
      <div className="flex-1 flex items-center justify-center px-6 py-16 md:py-24">
        <div className="w-full max-w-6xl">
          {/* Top strip: eyebrow left, call-number stamp right */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.4 }}
            className="flex items-center justify-between mb-10 md:mb-16"
          >
            <p className="font-mono text-[11px] tracking-[0.2em] text-brass-bright/70">
              OFFLINE · LOCAL · GEMMA + FAISS
            </p>
            <p className="stamp font-mono text-[10px] tracking-[0.12em] text-bone/35 border border-bone/20 rounded-[2px] px-1.5 py-0.5">
              VOL. II — LOCAL COPY
            </p>
          </motion.div>

          {/* Asymmetric hero: copy on the left, the drawer itself on the
              right. This replaces the centered stack entirely - the
              drawer is a built object, not a bordered box floating in
              space. */}
          <div className="grid grid-cols-1 lg:grid-cols-[1.1fr_1fr] gap-14 lg:gap-10 items-center">
            <motion.div
              initial={{ opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.55, ease: "easeOut" }}
            >
              <h1 className="font-display italic text-4xl md:text-[3.4rem] text-bone leading-[1.1]">
                A private
                <br />
                reading room
                <br />
                for your documents.
              </h1>
              <p className="mt-6 text-bone/50 text-[15px] leading-relaxed max-w-md">
                Upload a file and it stays on your machine. Nothing is sent to the cloud —
                every answer comes from a local Gemma model reading only what you gave it.
              </p>
              <button
                onClick={() => router.push("/workspace")}
                className="mt-8 inline-flex items-center gap-2 text-sm text-brass-bright/80 hover:text-brass-bright transition-colors border-b border-brass-bright/30 hover:border-brass-bright pb-0.5"
              >
                Open the workspace without uploading →
              </button>
            </motion.div>

            {/* The drawer illustration - the single elaborate element */}
            <motion.div
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.55, delay: 0.1, ease: "easeOut" }}
              className="drawer-panel wood-grain px-6 pt-10 pb-6"
            >
              <div className="drawer-pull" />
              <div className="absolute top-3 left-3 drawer-screw" />
              <div className="absolute top-3 right-3 drawer-screw" />
              <div className="absolute bottom-3 left-3 drawer-screw" />
              <div className="absolute bottom-3 right-3 drawer-screw" />

              <UploadDropzone onUploaded={() => router.push("/workspace")} />
            </motion.div>
          </div>

          {/* Rail divider, then the four guide tabs - Ask / Rework /
              Compare / Convert - read as the alphabetical tabs inside
              the drawer, not a generic feature grid. */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.35 }}
            className="mt-16 md:mt-20"
          >
            <div className="rail text-brass/60" />

            <div className="grid grid-cols-2 md:grid-cols-4 gap-5 md:gap-6">
              {FEATURES.map(({ letter, Icon, title, body }, i) => (
                <motion.div
                  key={title}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, delay: 0.45 + i * 0.07, ease: "easeOut" }}
                  className="guide-tab stamp -mt-3 rounded-b-md rounded-t-[3px] px-4 pt-5 pb-4 text-left"
                >
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className="font-mono text-[10px] tracking-widest text-brass-dim border border-brass-dim/50 rounded-[2px] w-4 h-4 flex items-center justify-center shrink-0">
                      {letter}
                    </span>
                    <Icon size={14} className="text-brass-dim shrink-0" strokeWidth={1.75} />
                    <p className="text-sm font-semibold text-paper-ink">{title}</p>
                  </div>
                  <p className="text-xs text-paper-ink/60 leading-relaxed">{body}</p>
                </motion.div>
              ))}
            </div>
          </motion.div>
        </div>
      </div>

      <footer className="text-center pb-6">
        <p className="font-mono text-[10px] text-bone/25 tracking-wide">
          bge-small-en-v1.5 embeddings · FAISS index · SQLite metadata
        </p>
      </footer>
    </main>
  );
}
