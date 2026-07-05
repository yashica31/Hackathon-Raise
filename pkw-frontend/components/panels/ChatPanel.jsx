"use client";

import { useRef, useState, useEffect } from "react";
import { Send } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import Button from "@/components/ui/Button";
import Textarea from "@/components/ui/Textarea";
import Spinner from "@/components/ui/Spinner";
import { EmptyState } from "@/components/ui/EmptyState";

export default function ChatPanel({ selectedIds, hasDocuments }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const scrollRef = useRef(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);

  const send = async () => {
    const message = input.trim();
    if (!message || busy) return;
    setInput("");
    setMessages((m) => [...m, { role: "user", text: message }]);
    setBusy(true);
    try {
      const res = await api.chat({
        message,
        docIds: selectedIds.length ? selectedIds : null,
      });
      setMessages((m) => [
        ...m,
        { role: "assistant", text: res.answer, sources: res.sources },
      ]);
    } catch (err) {
      const text = err instanceof ApiError ? err.message : "Something went wrong.";
      setMessages((m) => [...m, { role: "error", text }]);
    } finally {
      setBusy(false);
    }
  };

  if (!hasDocuments) {
    return (
      <EmptyState
        title="Nothing to talk to yet"
        body="Upload a document from the catalog on the left, then come back to ask it questions."
      />
    );
  }

  return (
    <div className="flex flex-col h-full">
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-6 py-6 space-y-5">
        {messages.length === 0 && (
          <EmptyState
            title="Ask your documents anything"
            body={
              selectedIds.length
                ? `Scoped to ${selectedIds.length} selected document${selectedIds.length === 1 ? "" : "s"}.`
                : "Searches across your whole catalog unless you select specific cards on the left."
            }
          />
        )}
        {messages.map((m, i) => (
          <ChatBubble key={i} message={m} />
        ))}
        {busy && (
          <div className="flex items-center gap-2 text-bone/40 text-sm pl-1">
            <Spinner className="w-3.5 h-3.5" />
            Reading through the context…
          </div>
        )}
      </div>

      <div className="border-t border-ink-line px-6 py-4">
        <div className="flex items-end gap-3">
          <Textarea
            rows={2}
            value={input}
            placeholder="What do the payment terms say?"
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
          />
          <Button onClick={send} disabled={busy || !input.trim()} className="mb-0.5">
            <Send size={15} />
            Ask
          </Button>
        </div>
      </div>
    </div>
  );
}

function ChatBubble({ message }) {
  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[75%] rounded-md rounded-tr-sm bg-brass/15 border border-brass/25 px-4 py-2.5 text-sm text-bone">
          {message.text}
        </div>
      </div>
    );
  }
  if (message.role === "error") {
    return (
      <div className="max-w-[75%] rounded-md border border-rust/40 bg-rust/10 px-4 py-2.5 text-sm text-rust">
        {message.text}
      </div>
    );
  }
  return (
    <div className="max-w-[80%] space-y-2">
      <div className="rounded-md rounded-tl-sm bg-ink-soft border border-ink-line px-4 py-2.5 text-sm text-bone leading-relaxed whitespace-pre-wrap">
        {message.text}
      </div>
      {message.sources?.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pl-1">
          {message.sources.map((s, i) => (
            <span
              key={i}
              className="font-mono text-[10px] text-bone/45 border border-ink-line rounded-[2px] px-1.5 py-0.5"
              title={s.text}
            >
              {s.filename} #{s.chunk_index} · {(s.score * 100).toFixed(0)}%
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
