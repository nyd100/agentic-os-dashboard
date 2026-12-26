"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, FolderGit2, Search } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import type { AgentSession, ProjectArchitecture } from "@/lib/types";
import { PROVIDER_THEMES, ProviderIcon } from "./shared";

export interface CommandAction {
  id: string;
  groupKind: "nav" | "project" | "session";
  groupLabel: string;
  title: string;
  subtitle?: string;
  provider?: AgentSession["provider"];
  onSelect: () => void;
}

// Instant open/close command palette (no distracting entrance animations)
export default function CommandPalette({
  open,
  onClose,
  navActions,
  projects,
  sessions,
  onSelectProject,
  onSelectSession,
}: {
  open: boolean;
  onClose: () => void;
  navActions: Array<{ id: string; label: string; run: () => void }>;
  projects: ProjectArchitecture[];
  sessions: AgentSession[];
  onSelectProject: (projectName: string) => void;
  onSelectSession: (s: AgentSession) => void;
}) {
  const { t, dir, isRtl } = useI18n();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  const items = useMemo<CommandAction[]>(() => {
    const q = query.trim().toLowerCase();
    const list: CommandAction[] = [];

    for (const nav of navActions) {
      if (!q || nav.label.toLowerCase().includes(q)) {
        list.push({
          id: `nav:${nav.id}`,
          groupKind: "nav",
          groupLabel: t.cpGroupNav,
          title: nav.label,
          onSelect: () => {
            nav.run();
            onClose();
          },
        });
      }
    }

    for (const p of projects) {
      if (!q || p.name.toLowerCase().includes(q)) {
        list.push({
          id: `proj:${p.id}`,
          groupKind: "project",
          groupLabel: t.cpGroupProjects,
          title: p.name,
          subtitle: `${p.subagentsCount} ${t.cpSubagents} · ${p.sessionsCount} ${t.cpSessions}`,
          onSelect: () => {
            onSelectProject(p.name);
            onClose();
          },
        });
      }
    }

    for (const s of sessions.slice(0, 20)) {
      if (
        !q ||
        s.title.toLowerCase().includes(q) ||
        s.project.toLowerCase().includes(q) ||
        (s.model || "").toLowerCase().includes(q)
      ) {
        list.push({
          id: `sess:${s.id}`,
          groupKind: "session",
          groupLabel: t.cpGroupSessions,
          title: s.title,
          subtitle: `${s.project} · ${PROVIDER_THEMES[s.provider].shortName}`,
          provider: s.provider,
          onSelect: () => {
            onSelectSession(s);
            onClose();
          },
        });
      }
    }

    return list.slice(0, 14);
  }, [query, navActions, projects, sessions, onClose, onSelectProject, onSelectSession, t]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((i) => (items.length ? (i + 1) % items.length : 0));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((i) => (items.length ? (i - 1 + items.length) % items.length : 0));
      } else if (e.key === "Enter" && items[activeIndex]) {
        e.preventDefault();
        items[activeIndex].onSelect();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, items, activeIndex, onClose]);

  if (!open) return null;

  const NavArrow = isRtl ? ArrowLeft : ArrowRight;

  return (
    <div dir={dir} className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 pt-[12vh] px-4 backdrop-blur-sm">
      <div className="absolute inset-0" onClick={onClose} />
      <div className="relative z-10 w-full max-w-lg overflow-hidden rounded-2xl border border-white/15 bg-[#0c0f18] shadow-2xl">
        <div className="flex items-center gap-2.5 border-b border-white/[0.08] px-4 py-3">
          <Search className="h-4 w-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder={t.cpPlaceholder}
            className="w-full bg-transparent text-sm text-white placeholder:text-slate-400 focus:outline-none"
          />
          <kbd className="rounded border border-white/10 bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
            {t.esc}
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto p-2 space-y-0.5">
          {items.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">{t.noResults}</div>
          ) : (
            items.map((item, idx) => {
              const selected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={item.onSelect}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-start text-xs ${
                    selected ? "bg-white/[0.1] text-white" : "text-slate-300 hover:bg-white/[0.05]"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {item.provider ? (
                      <ProviderIcon id={item.provider} className="h-4 w-4 shrink-0" />
                    ) : item.groupKind === "project" ? (
                      <FolderGit2 className="h-4 w-4 shrink-0 text-blue-400" />
                    ) : (
                      <NavArrow className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    )}
                    <div className="min-w-0">
                      <div className="truncate font-medium">{item.title}</div>
                      {item.subtitle && (
                        <div className="truncate text-[10px] text-slate-400">{item.subtitle}</div>
                      )}
                    </div>
                  </div>
                  <span className="shrink-0 text-[10px] text-slate-400">{item.groupLabel}</span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
