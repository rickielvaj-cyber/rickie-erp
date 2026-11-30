// Validasi edit to-do langsung di halaman Proyek (judul, tanggal jatuh tempo, prioritas, fase). Murni: dipakai server action `updateProjectTodo`
// dan diuji. Masukan dari browser tidak dipercaya. Hal lain (jam blok kalender, goal, deskripsi) tetap di editor penuh halaman To-Do.

export const INLINE_PRIORITIES = ["low", "medium", "high"] as const;
export type InlinePriority = (typeof INLINE_PRIORITIES)[number];
export const TITLE_MAX = 500;

export type InlineTodoPatch = {
  title: string;
  priority: InlinePriority;
  phase_id: string | null;
  /** undefined = tanggal tidak diubah (to-do tertaut blok kalender: tanggalnya hanya boleh diubah dari editor penuh, supaya tidak berbeda dari acaranya). */
  due_date?: string | null;
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const isRealDate = (s: string) => {
  if (!ISO_DATE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};

export function parseInlineTodo(raw: unknown, ctx: { phaseIds: ReadonlySet<string>; calendarLinked: boolean }): { ok: true; value: InlineTodoPatch } | { ok: false; error: string } {
  if (typeof raw !== "object" || raw === null) return { ok: false, error: "Invalid input." };
  const r = raw as Record<string, unknown>;
  const title = typeof r.title === "string" ? r.title.trim() : "";
  if (!title) return { ok: false, error: "Write a title first." };
  if (title.length > TITLE_MAX) return { ok: false, error: "The title is too long." };
  const priority = INLINE_PRIORITIES.find((p) => p === r.priority);
  if (!priority) return { ok: false, error: "Choose a priority." };
  const phaseRaw = typeof r.phase_id === "string" ? r.phase_id : "";
  if (phaseRaw !== "" && !ctx.phaseIds.has(phaseRaw)) return { ok: false, error: "That phase is not part of this project." };
  const value: InlineTodoPatch = { title, priority, phase_id: phaseRaw === "" ? null : phaseRaw };
  if (!ctx.calendarLinked) {
    const due = typeof r.due_date === "string" ? r.due_date.trim() : "";
    if (due !== "" && !isRealDate(due)) return { ok: false, error: "That is not a valid date." };
    value.due_date = due === "" ? null : due;
  }
  return { ok: true, value };
}
