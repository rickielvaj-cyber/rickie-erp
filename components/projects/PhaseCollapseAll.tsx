"use client";

import { withAll } from "@/lib/project-ui";
import { writeCollapse } from "@/components/projects/collapse-store";

/** "Collapse all" / "Expand all" untuk semua fase proyek ini (disimpan sebagai pilihan pengguna). Hanya berguna bila ada lebih dari satu fase. */
export function PhaseCollapseAll({ projectId, phaseIds }: { projectId: string; phaseIds: string[] }) {
  if (phaseIds.length < 2) return null;
  const btn = "rounded-full px-3 py-1.5 text-sm text-muted transition-colors hover:bg-surface hover:text-foreground";
  return (
    <div className="flex items-center gap-1" role="group" aria-label="All phases">
      <button type="button" onClick={() => writeCollapse(projectId, withAll(phaseIds, true))} className={btn}>
        Collapse all
      </button>
      <button type="button" onClick={() => writeCollapse(projectId, withAll(phaseIds, false))} className={btn}>
        Expand all
      </button>
    </div>
  );
}
