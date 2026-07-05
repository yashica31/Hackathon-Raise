"use client";

import { useCallback, useEffect, useState } from "react";
import { MessageSquare, Sparkles, Wand2, GitCompareArrows, LibraryBig } from "lucide-react";
import Sidebar from "@/components/Sidebar";
import TabBar from "@/components/TabBar";
import HealthBadge from "@/components/HealthBadge";
import ChatPanel from "@/components/panels/ChatPanel";
import SummarizePanel from "@/components/panels/SummarizePanel";
import RewritePanel from "@/components/panels/RewritePanel";
import ComparePanel from "@/components/panels/ComparePanel";
import CollectionsPanel from "@/components/panels/CollectionsPanel";
import { api } from "@/lib/api";

const TABS = [
  { id: "chat", label: "Chat", icon: MessageSquare },
  { id: "summarize", label: "Summarize", icon: Sparkles },
  { id: "rewrite", label: "Rewrite", icon: Wand2 },
  { id: "compare", label: "Compare", icon: GitCompareArrows },
  { id: "collections", label: "Collections", icon: LibraryBig },
];

export default function WorkspacePage() {
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState([]);
  const [tab, setTab] = useState("chat");

  const refresh = useCallback(() => {
    return api
      .documents()
      .then((res) => setDocuments(res.documents))
      .catch(() => {
        /* surfaced via HealthBadge instead of duplicating an error here */
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const toggleSelect = (id) => {
    setSelectedIds((ids) =>
      ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]
    );
  };

  const handleUploaded = () => {
    refresh();
  };

  return (
    <div className="h-screen flex bg-ink">
      <Sidebar
        documents={documents}
        selectedIds={selectedIds}
        onToggleSelect={toggleSelect}
        onUploaded={handleUploaded}
        loading={loading}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <div className="flex items-center justify-between px-6 pt-5 pb-3">
          <p className="text-xs font-mono text-bone/35 tracking-wide">
            PRIVATE KNOWLEDGE WORKSPACE
          </p>
          <HealthBadge />
        </div>

        <TabBar tabs={TABS} active={tab} onChange={setTab} />

        <div className="flex-1 min-h-0 overflow-y-auto">
          {tab === "chat" && (
            <ChatPanel selectedIds={selectedIds} hasDocuments={documents.length > 0} />
          )}
          {tab === "summarize" && <SummarizePanel documents={documents} />}
          {tab === "rewrite" && <RewritePanel documents={documents} />}
          {tab === "compare" && <ComparePanel documents={documents} />}
          {tab === "collections" && <CollectionsPanel documents={documents} />}
        </div>
      </div>
    </div>
  );
}