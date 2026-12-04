"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { todayISO } from "@/lib/date";
import {
  TODO_REMINDER_KEY,
  buildReminders,
  parseDismissed,
  reminderText,
  summarizeTodos,
  todoReminderText,
  type DeadlineItem,
  type DeadlineRow,
  type TodoRow,
} from "@/lib/deadlines";

const DISMISS_KEY = "deadline-dismissed-v1";
const POLL_MS = 30 * 60 * 1000;
const MIN_GAP_MS = 60 * 1000;
const COLLAPSED_COUNT = 3;

const STYLE: Record<DeadlineItem["level"], { bar: string; chip: string }> = {
  overdue: { bar: "border-l-danger", chip: "bg-danger-soft text-danger" },
  today: { bar: "border-l-warning", chip: "bg-warning-soft text-warning-ink" },
  soon: { bar: "border-l-accent", chip: "bg-accent-soft text-accent-ink" },
};

function readDismissed(day: string): Set<string> {
  try {
    return parseDismissed(window.localStorage.getItem(DISMISS_KEY), day);
  } catch {
    return new Set();
  }
}

/**
 * Pengingat tenggat di kiri atas layar: proyek/fase yang tenggatnya hari ini, dalam 3 hari, atau baru lewat (maks 14 hari), plus satu kartu
 * rekap to-do (terlewat / hari ini / besok) yang selalu di paling atas.
 * Dibaca dari /api/deadlines saat halaman dibuka, tiap 30 menit, dan saat tab kembali terlihat. "Tutup" berlaku untuk hari itu.
 */
export function DeadlineReminders() {
  const pathname = usePathname();
  const [rows, setRows] = useState<DeadlineRow[]>([]);
  const [todoRows, setTodoRows] = useState<TodoRow[]>([]);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [day, setDay] = useState("");
  const [expanded, setExpanded] = useState(false);
  const last = useRef(0);

  const load = useCallback(async (force = false) => {
    const now = Date.now();
    if (!force && now - last.current < MIN_GAP_MS) return;
    last.current = now;
    try {
      const res = await fetch("/api/deadlines", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { rows?: DeadlineRow[]; todos?: TodoRow[] };
      const today = todayISO();
      setRows(Array.isArray(data.rows) ? data.rows : []);
      setTodoRows(Array.isArray(data.todos) ? data.todos : []);
      setDay(today);
      setDismissed(readDismissed(today));
    } catch {
      /* offline: pengingat berikutnya mencoba lagi */
    }
  }, []);

  useEffect(() => {
    const timer = setInterval(() => void load(true), POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  // Saat dibuka dan tiap pindah halaman (tanggal bisa baru diedit): ambil ulang, dibatasi satu kali per menit.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- pengambilan data dari jaringan, hasilnya masuk ke state
    void load();
  }, [pathname, load]);

  const items = useMemo(() => (day ? buildReminders(rows, day).filter((i) => !dismissed.has(i.key)) : []), [rows, day, dismissed]);

  const todoCard = useMemo(() => (day && !dismissed.has(TODO_REMINDER_KEY) ? summarizeTodos(todoRows, day) : null), [todoRows, day, dismissed]);

  const dismiss = (keys: string[]) => {
    const next = new Set(dismissed);
    keys.forEach((k) => next.add(k));
    setDismissed(next);
    try {
      window.localStorage.setItem(DISMISS_KEY, JSON.stringify({ day, keys: [...next] }));
    } catch {
      /* penyimpanan diblokir: hanya berlaku selama halaman terbuka */
    }
  };

  if (items.length === 0 && !todoCard) return null;
  const total = items.length + (todoCard ? 1 : 0);
  const shown = expanded ? items : items.slice(0, COLLAPSED_COUNT);
  const hidden = items.length - shown.length;

  return (
    <section aria-label="Deadline reminders" aria-live="polite" className="fixed left-4 top-16 z-30 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2">
      {todoCard && (
        <div className={`flex items-start gap-2 rounded-xl border border-l-4 border-border bg-background py-2.5 pl-3 pr-2 shadow-pop ${STYLE[todoCard.level].bar}`}>
          <Link href="/todos" className="min-w-0 flex-1 hover:opacity-80">
            <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${STYLE[todoCard.level].chip}`}>{todoReminderText(todoCard)}</span>
            <span className="mt-1 block truncate text-sm font-medium">{todoCard.headline}</span>
            <span className="block truncate text-xs text-muted">Open your to-do list</span>
          </Link>
          <button type="button" onClick={() => dismiss([TODO_REMINDER_KEY])} aria-label="Dismiss the to-do reminder for today" title="Dismiss for today" className="rounded-full px-2 py-0.5 text-muted transition-colors hover:bg-surface hover:text-foreground">
            ×
          </button>
        </div>
      )}
      {shown.map((item) => {
        const s = STYLE[item.level];
        const href = item.kind === "project" ? `/projects/${item.projectId}` : `/projects/${item.projectId}#phase-${item.id}`;
        return (
          <div key={item.key} className={`flex items-start gap-2 rounded-xl border border-l-4 border-border bg-background py-2.5 pl-3 pr-2 shadow-pop ${s.bar}`}>
            <Link href={href} className="min-w-0 flex-1 hover:opacity-80">
              <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${s.chip}`}>{reminderText(item)}</span>
              <span className="mt-1 block truncate text-sm font-medium">{item.name}</span>
              <span className="block truncate text-xs text-muted">
                {item.kind === "phase" ? `${item.projectName} · ` : ""}
                {item.clientName}
              </span>
            </Link>
            <button type="button" onClick={() => dismiss([item.key])} aria-label={`Dismiss for today: ${item.name}`} title="Dismiss for today" className="rounded-full px-2 py-0.5 text-muted transition-colors hover:bg-surface hover:text-foreground">
              ×
            </button>
          </div>
        );
      })}
      {(hidden > 0 || expanded || total > 1) && (
        <div className="flex items-center justify-between gap-2 rounded-full border border-border bg-background px-3 py-1 text-xs text-muted shadow-pop">
          {hidden > 0 ? (
            <button type="button" onClick={() => setExpanded(true)} className="hover:text-foreground">
              Show {hidden} more
            </button>
          ) : expanded && items.length > COLLAPSED_COUNT ? (
            <button type="button" onClick={() => setExpanded(false)} className="hover:text-foreground">
              Show less
            </button>
          ) : (
            <span />
          )}
          {total > 1 && (
            <button type="button" onClick={() => dismiss([...items.map((i) => i.key), ...(todoCard ? [TODO_REMINDER_KEY] : [])])} className="hover:text-foreground">
              Dismiss all for today
            </button>
          )}
        </div>
      )}
    </section>
  );
}
