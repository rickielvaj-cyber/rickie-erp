"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { updateProjectTodo } from "@/app/(dashboard)/projects/actions";
import { INLINE_PRIORITIES } from "@/lib/todo-inline";

const LABEL = { low: "Low", medium: "Medium", high: "High" } as const;
const control =
  "mt-1 h-10 rounded-xl border border-border bg-background px-3 text-base focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none disabled:opacity-60";

export type TodoMainData = {
  id: string;
  title: string;
  due_date: string | null;
  priority: "low" | "medium" | "high";
  phase_id: string | null;
  done: boolean;
  /** To-do tertaut ke blok Google Calendar: tanggalnya milik acaranya, jadi hanya bisa diubah dari editor penuh. */
  calendarLinked: boolean;
};

/**
 * Judul, tanggal jatuh tempo, dan tombol Edit sebuah to-do di halaman Proyek. Mengedit terjadi DI TEMPAT (judul, due date, prioritas, fase) tanpa
 * pindah halaman; hal lain (jam blok kalender, goal, deskripsi) ada di "Time block, goal & more", tautan ke editor penuh yang kembali ke halaman ini.
 * `actions` = tombol Delete (dirender server) yang tampil di samping Edit.
 */
export function TodoMain({
  projectId,
  todo,
  phases,
  dueLabel,
  overdue,
  statusNote,
  fullEditHref,
  actions,
}: {
  projectId: string;
  todo: TodoMainData;
  phases: { id: string; name: string }[];
  dueLabel: string;
  overdue: boolean;
  statusNote: string;
  fullEditHref: string;
  actions: React.ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(todo.title);
  const [due, setDue] = useState(todo.due_date ?? "");
  const [priority, setPriority] = useState(todo.priority);
  const [phase, setPhase] = useState(todo.phase_id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const open = () => {
    setTitle(todo.title);
    setDue(todo.due_date ?? "");
    setPriority(todo.priority);
    setPhase(todo.phase_id ?? "");
    setError(null);
    setEditing(true);
  };
  const save = () =>
    startTransition(async () => {
      const result = await updateProjectTodo(projectId, todo.id, { title, due_date: due, priority, phase_id: phase });
      if (result.ok) setEditing(false);
      else setError(result.error);
    });

  if (!editing) {
    return (
      <>
        <div className="min-w-0 flex-1 basis-40">
          <button type="button" onClick={open} title="Edit this to-do" className={`text-left text-lg hover:underline ${todo.done ? "text-muted line-through" : ""}`}>
            {todo.title}
          </button>
          <p className={`text-xs ${overdue ? "font-medium text-danger" : "text-muted"}`}>
            {dueLabel}
            {statusNote}
          </p>
        </div>
        <button type="button" onClick={open} className="rounded-full px-3 py-1 text-sm text-muted transition-colors hover:bg-surface hover:text-foreground">
          Edit
        </button>
        {actions}
      </>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") setEditing(false);
      }}
      aria-label={`Edit to-do: ${todo.title}`}
      className="w-full space-y-3 rounded-xl border border-border bg-surface p-3"
    >
      <label className="block text-sm font-medium">
        Title
        <input value={title} onChange={(e) => setTitle(e.target.value)} required autoFocus maxLength={500} disabled={pending} className={`${control} w-full text-lg`} />
      </label>
      <div className="flex flex-wrap gap-4">
        <label className="block text-sm font-medium">
          Due date
          <input type="date" value={due} onChange={(e) => setDue(e.target.value)} disabled={pending || todo.calendarLinked} className={`${control} block`} />
        </label>
        <label className="block text-sm font-medium">
          Priority
          <select value={priority} onChange={(e) => setPriority(e.target.value as typeof priority)} disabled={pending} className={`${control} block`}>
            {INLINE_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {LABEL[p]}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium">
          Phase
          <select value={phase} onChange={(e) => setPhase(e.target.value)} disabled={pending} className={`${control} block`}>
            <option value="">No phase</option>
            {phases.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {todo.calendarLinked && <p className="text-xs text-muted">This to-do is linked to a calendar block, so its date is changed in the full editor (below), where the block moves with it.</p>}
      {error && (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className="rounded-full bg-accent px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-60">
          {pending ? "Saving…" : "Save"}
        </button>
        <button type="button" onClick={() => setEditing(false)} disabled={pending} className="rounded-full border border-border-strong px-4 py-2 text-sm transition-colors hover:bg-background">
          Cancel
        </button>
        <Link href={fullEditHref} className="ml-auto text-sm text-muted underline underline-offset-4 hover:text-foreground">
          Time block, goal &amp; more →
        </Link>
      </div>
    </form>
  );
}
