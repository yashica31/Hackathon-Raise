"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

export default function HealthBadge() {
  const [health, setHealth] = useState(null);
  const [reachable, setReachable] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const poll = () => {
      api
        .health()
        .then((res) => {
          if (!cancelled) {
            setHealth(res);
            setReachable(true);
          }
        })
        .catch(() => !cancelled && setReachable(false));
    };
    poll();
    const id = setInterval(poll, 15000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  const ok = reachable && health?.ollama?.ok;
  const dotColor = !reachable ? "bg-rust" : ok ? "bg-teal-bright" : "bg-brass";
  const label = !reachable
    ? "Backend unreachable"
    : ok
    ? `Gemma ready (${health.ollama.model})`
    : health?.ollama?.detail || "Checking…";

  return (
    <div className="flex items-center gap-2 text-xs text-bone/45 font-mono" title={label}>
      <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
      <span className="hidden md:inline truncate max-w-[260px]">{label}</span>
    </div>
  );
}
