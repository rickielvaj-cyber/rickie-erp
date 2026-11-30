"use client";

import Link from "next/link";
import { useId, useMemo, useState } from "react";
import { groupForSwitcher, type SwitcherProject } from "@/lib/project-switcher";

const DOT: Record<SwitcherProject["status"], string> = {
  active: "bg-accent",
  planning: "bg-subtle",
  on_hold: "bg-warning",
  done: "bg-success",
};
const STATUS_TEXT: Record<SwitcherProject["status"], string> = { active: "Active", planning: "Planning", on_hold: "On hold", done: "Done" };

/**
 * Daftar semua proyek (per klien) di sisi kiri halaman proyek, supaya pindah proyek tanpa kembali ke daftar.
 * Kotak cari menyaring nama proyek atau klien; proyek selesai disembunyikan kecuali dicentang atau sedang dibuka.
 */
export function ProjectSwitcher({ projects, currentId }: { projects: SwitcherProject[]; currentId: string }) {
  const searchId = useId();
  const [query, setQuery] = useState("");
  const [showDone, setShowDone] = useState(false);
  const groups = useMemo(() => groupForSwitcher(projects, query, showDone, currentId), [projects, query, showDone, currentId]);
  const doneCount = projects.filter((p) => p.status === "done" && p.id !== currentId).length;

  return (
    <nav aria-label="Projects" className="flex min-h-0 flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <Link href="/projects" className="text-sm font-medium text-muted hover:text-foreground">
          All projects
        </Link>
        <Link href="/projects?new=1" className="rounded-full border border-accent px-3 py-1 text-xs font-medium text-accent-ink transition-colors hover:bg-accent-soft">
          + New
        </Link>
      </div>
      <input
        id={searchId}
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search projects"
        aria-label="Search projects"
        className="h-9 w-full rounded-xl border border-border bg-background px-3 text-sm placeholder:text-subtle focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none"
      />
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
        {groups.length === 0 && <p className="px-1 text-sm text-muted">No project matches.</p>}
        {groups.map((g) => (
          <section key={g.client} aria-label={g.client}>
            <h3 className="mb-1 truncate px-2 text-xs font-medium uppercase tracking-wide text-subtle" title={g.client}>
              {g.client}
            </h3>
            <ul className="space-y-0.5">
              {g.projects.map((p) => {
                const current = p.id === currentId;
                return (
                  <li key={p.id}>
                    <Link
                      href={`/projects/${p.id}`}
                      aria-current={current ? "page" : undefined}
                      title={`${p.name} · ${STATUS_TEXT[p.status]}`}
                      className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm transition-colors ${
                        current ? "bg-accent-soft font-medium text-accent-ink" : "text-foreground hover:bg-surface"
                      }`}
                    >
                      <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${DOT[p.status]}`} />
                      <span className={`min-w-0 flex-1 truncate ${p.status === "done" && !current ? "text-muted" : ""}`}>{p.name}</span>
                      {p.phasesTotal > 0 && (
                        <span className="shrink-0 text-xs text-muted" title="Phases done">
                          {p.phasesDone}/{p.phasesTotal}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      {doneCount > 0 && query.trim() === "" && (
        <label className="flex items-center gap-2 px-1 text-xs text-muted">
          <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} className="h-3.5 w-3.5 accent-foreground" />
          Show {doneCount} done {doneCount === 1 ? "project" : "projects"}
        </label>
      )}
    </nav>
  );
}
