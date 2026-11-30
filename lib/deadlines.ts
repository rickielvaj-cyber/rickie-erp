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
