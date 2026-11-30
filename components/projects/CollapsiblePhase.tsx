"use client";

import { useId, useMemo } from "react";
import { isPhaseCollapsed, parseCollapseState, withPhase } from "@/lib/project-ui";
import { readCollapse, useCollapseRaw, writeCollapse } from "@/components/projects/collapse-store";

/**
 * Kartu satu fase yang bisa dilipat: tombol panah di kiri header membuka atau menutup daftar to-do dan formulir tambah di dalamnya (header tetap
 * terlihat dengan hitungan "x of y to-dos done"). Pilihan diingat per proyek di perangkat ini. `forceOpen` (saat fasenya sedang diedit) menahan kartu
 * tetap terbuka dan menyembunyikan panahnya. Header dan isi dirender server dan diteruskan sebagai `header` dan `children`.
 */
export function CollapsiblePhase({
  projectId,
  phaseId,
  phaseName,
  defaultCollapsed,
  forceOpen = false,
  header,
  children,
}: {
  projectId: string;
  phaseId: string;
  phaseName: string;
  defaultCollapsed: boolean;
  forceOpen?: boolean;
  header: React.ReactNode;
  children: React.ReactNode;
}) {
  const bodyId = useId();
  const raw = useCollapseRaw(projectId);
  const state = useMemo(() => parseCollapseState(raw), [raw]);
  const collapsed = !forceOpen && isPhaseCollapsed(state, phaseId, defaultCollapsed);

  return (
    <div id={`phase-${phaseId}`} data-collapsed={collapsed} className="scroll-mt-20 overflow-hidden rounded-2xl border border-border bg-background shadow-card">
      <div className={`flex items-stretch bg-surface ${collapsed ? "" : "border-b border-border"}`}>
        {!forceOpen && (
          <button
            type="button"
            onClick={() => writeCollapse(projectId, withPhase(readCollapse(projectId), phaseId, !collapsed))}
            aria-expanded={!collapsed}
            aria-controls={bodyId}
            aria-label={`${collapsed ? "Expand" : "Collapse"} phase: ${phaseName}`}
            title={collapsed ? "Expand" : "Collapse"}
            className="flex w-10 shrink-0 items-center justify-center text-muted transition-colors hover:text-foreground"
          >
            <span aria-hidden="true" className={`inline-block transition-transform ${collapsed ? "" : "rotate-90"}`}>
              ▸
            </span>
          </button>
        )}
        <div className="min-w-0 flex-1">{header}</div>
      </div>
      <div id={bodyId} hidden={collapsed}>
        {children}
      </div>
    </div>
  );
}
