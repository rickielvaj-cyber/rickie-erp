// Pengingat tenggat proyek dan fase. Murni (tanpa database/jam) supaya mudah diuji.

import { addDaysISO } from "@/lib/date";

export const WARN_DAYS = 3; // mulai diingatkan 3 hari sebelum tenggat
export const OVERDUE_DAYS = 14; // yang lewat tenggat lebih dari ini tidak lagi mengganggu

export type DeadlineRow = {
  kind: "project" | "phase";
  id: string;
  projectId: string;
  name: string;
  projectName: string;
  clientName: string;
  date: string; // YYYY-MM-DD
};

export type DeadlineLevel = "overdue" | "today" | "soon";
export type DeadlineItem = DeadlineRow & { key: string; days: number; level: DeadlineLevel };

/** Selisih hari kalender (date - today); negatif = sudah lewat. */
export function daysUntil(today: string, date: string): number {
  const [ty, tm, td] = today.split("-").map(Number);
  const [dy, dm, dd] = date.split("-").map(Number);
  return Math.round((Date.UTC(dy, dm - 1, dd) - Date.UTC(ty, tm - 1, td)) / 86_400_000);
}

/** Rentang tanggal tenggat yang perlu diambil dari database untuk `today`. */
export function deadlineWindow(today: string): { from: string; to: string } {
  return { from: addDaysISO(today, -OVERDUE_DAYS), to: addDaysISO(today, WARN_DAYS) };
}

/** Yang perlu diingatkan: lewat tenggat (maks OVERDUE_DAYS), hari ini, atau dalam WARN_DAYS ke depan. Paling mendesak dulu. */
export function buildReminders(rows: DeadlineRow[], today: string): DeadlineItem[] {
  const items: DeadlineItem[] = [];
  for (const r of rows) {
    const days = daysUntil(today, r.date);
    if (Number.isNaN(days) || days > WARN_DAYS || days < -OVERDUE_DAYS) continue;
    items.push({ ...r, key: `${r.kind}:${r.id}`, days, level: days < 0 ? "overdue" : days === 0 ? "today" : "soon" });
  }
  const rank = (l: DeadlineLevel) => (l === "overdue" ? 0 : l === "today" ? 1 : 2);
  return items.sort((a, b) => rank(a.level) - rank(b.level) || a.days - b.days || a.name.localeCompare(b.name));
}

export function reminderText(item: Pick<DeadlineItem, "kind" | "days">): string {
  const what = item.kind === "project" ? "Project" : "Phase";
  if (item.days < 0) return `${what} overdue by ${-item.days} ${-item.days === 1 ? "day" : "days"}`;
  if (item.days === 0) return `${what} deadline is today`;
  if (item.days === 1) return `${what} deadline is tomorrow`;
  return `${what} deadline in ${item.days} days`;
}

// "Tutup" berlaku untuk hari itu saja: besok pengingat yang belum beres muncul lagi.
export type Dismissed = { day: string; keys: string[] };

export function parseDismissed(raw: string | null, today: string): Set<string> {
  try {
    const v = JSON.parse(raw ?? "null") as Dismissed | null;
    if (!v || v.day !== today || !Array.isArray(v.keys)) return new Set();
    return new Set(v.keys.filter((k): k is string => typeof k === "string").slice(0, 200));
  } catch {
    return new Set();
  }
}

// ---------------------------------------------------------------- To-do
// Satu kartu ringkas untuk to-do (bukan satu kartu per to-do, supaya tidak banjir): jumlah yang terlewat, jatuh tempo hari ini, dan besok.
// To-do tanpa tanggal tidak ikut (sudah ada di grup "No date" di halaman To-Do).

export const TODO_OVERDUE_DAYS = 60; // yang lewat lebih lama dari ini dianggap terbengkalai dan tidak ikut diingatkan

export type TodoRow = { id: string; title: string; due_date: string };
export type TodoReminder = { overdue: number; today: number; tomorrow: number; headline: string; level: DeadlineLevel };

export const TODO_REMINDER_KEY = "todos";

/** Rekap to-do terbuka yang lewat tenggat, jatuh tempo hari ini, atau besok; null bila tidak ada. */
export function summarizeTodos(rows: TodoRow[], today: string): TodoReminder | null {
  let overdue = 0;
  let due = 0;
  let tomorrow = 0;
  let first: { days: number; title: string } | null = null;
  for (const r of rows) {
    const days = daysUntil(today, r.due_date);
    if (Number.isNaN(days) || days > 1 || days < -TODO_OVERDUE_DAYS) continue;
    if (days < 0) overdue++;
    else if (days === 0) due++;
    else tomorrow++;
    if (!first || days < first.days || (days === first.days && r.title.localeCompare(first.title) < 0)) first = { days, title: r.title };
  }
  if (!first) return null;
  return { overdue, today: due, tomorrow, headline: first.title, level: overdue > 0 ? "overdue" : due > 0 ? "today" : "soon" };
}

export function todoReminderText(t: Pick<TodoReminder, "overdue" | "today" | "tomorrow">): string {
  const parts: string[] = [];
  if (t.overdue > 0) parts.push(`${t.overdue} overdue`);
  if (t.today > 0) parts.push(`${t.today} due today`);
  if (t.tomorrow > 0) parts.push(`${t.tomorrow} due tomorrow`);
  return `To-dos: ${parts.join(" · ")}`;
}
