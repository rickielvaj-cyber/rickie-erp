"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { addPhase } from "@/app/(dashboard)/projects/actions";

const input =
  "mt-1 h-10 w-full rounded-xl border border-border bg-background px-3.5 text-base focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none";

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="rounded-full bg-accent px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-60">
      {pending ? "Adding…" : "Add phase"}
    </button>
  );
}

/**
 * Menambah FASE (satu tahap proyek), sengaja berbeda dari kotak "Add a to-do" di dalam tiap fase: tombol "+ New phase" di tingkat bagian ini
 * membuka kartu bertajuk "New phase" (nama + tanggal mulai dan target opsional). `trailing` = kontrol di sisi kanan baris tombol.
 */
export function AddPhase({ projectId, defaultOpen, trailing }: { projectId: string; defaultOpen: boolean; trailing?: React.ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {open ? (
          <span />
        ) : (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="rounded-full border border-accent px-4 py-1.5 text-sm font-medium text-accent-ink transition-colors hover:bg-accent-soft"
          >
            + New phase
          </button>
        )}
        {trailing}
      </div>
      {open && (
        <form
          action={async (formData) => {
            await addPhase(projectId, formData);
            setOpen(false);
          }}
          aria-label="New phase"
          className="mt-3 space-y-3 rounded-2xl border border-accent/40 bg-accent-soft/50 p-4"
        >
          <h3 className="text-base font-semibold">New phase</h3>
          <p className="text-sm text-muted">A phase is one stage of the project (for example “Requirement gathering” or “UAT”). You add its to-dos inside it afterwards.</p>
          <label className="block text-sm font-medium">
            Phase name
            <input name="name" required autoFocus placeholder="e.g. Data migration" className={input} />
          </label>
          <div className="flex flex-wrap gap-4">
            <label className="block text-sm font-medium">
              Start <span className="font-normal text-muted">(optional)</span>
              <input name="start_date" type="date" className={`${input} w-auto`} />
            </label>
            <label className="block text-sm font-medium">
              Target <span className="font-normal text-muted">(optional)</span>
              <input name="target_date" type="date" className={`${input} w-auto`} />
            </label>
          </div>
          <div className="flex items-center gap-3">
            <Submit />
            {!defaultOpen && (
              <button type="button" onClick={() => setOpen(false)} className="rounded-full border border-border-strong px-4 py-2 text-sm transition-colors hover:bg-surface">
                Cancel
              </button>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
