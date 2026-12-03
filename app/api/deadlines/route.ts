import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAuthUser } from "@/lib/supabase/auth";
import { addDaysISO, todayISO } from "@/lib/date";
import { TODO_OVERDUE_DAYS, deadlineWindow, type DeadlineRow, type TodoRow } from "@/lib/deadlines";

// Tenggat proyek dan fase yang mendekati/lewat, untuk pengingat di layar. Hanya membaca data milik pengguna (RLS).
export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } });

  const today = todayISO();
  const { from, to } = deadlineWindow(today);
  const supabase = await createClient();
  const [projects, phases, clients, todos] = await Promise.all([
    supabase.from("projects").select("id, name, client_id, status, target_date").not("status", "in", "(done,on_hold)"),
    supabase
      .from("project_phases")
      .select("id, project_id, name, status, target_date")
      .neq("status", "done")
      .gte("target_date", from)
      .lte("target_date", to),
    supabase.from("clients").select("id, canonical_name"),
    // To-do terbuka bertanggal: terlewat (maks 60 hari), hari ini, dan besok. Dirangkum jadi satu kartu di klien.
    supabase
      .from("todos")
      .select("id, title, due_date")
      .neq("status", "done")
      .gte("due_date", addDaysISO(today, -TODO_OVERDUE_DAYS))
      .lte("due_date", addDaysISO(today, 1))
      .order("due_date", { ascending: true })
      .limit(500),
  ]);
  const error = projects.error ?? phases.error ?? clients.error ?? todos.error;
  if (error) return NextResponse.json({ error: error.message }, { status: 500, headers: { "Cache-Control": "no-store" } });

  const clientName = new Map((clients.data ?? []).map((c) => [c.id, c.canonical_name]));
  const live = new Map((projects.data ?? []).map((p) => [p.id, p]));
  const rows: DeadlineRow[] = [];
  for (const p of live.values()) {
    if (p.target_date && p.target_date >= from && p.target_date <= to) {
      rows.push({ kind: "project", id: p.id, projectId: p.id, name: p.name, projectName: p.name, clientName: clientName.get(p.client_id) ?? "", date: p.target_date });
    }
  }
  for (const ph of phases.data ?? []) {
    const p = live.get(ph.project_id);
    if (!p || !ph.target_date) continue; // fase proyek yang sudah selesai/ditahan tidak diingatkan
    rows.push({ kind: "phase", id: ph.id, projectId: p.id, name: ph.name, projectName: p.name, clientName: clientName.get(p.client_id) ?? "", date: ph.target_date });
  }
  const todoRows: TodoRow[] = (todos.data ?? []).filter((t): t is TodoRow => Boolean(t.due_date));
  return NextResponse.json({ rows, todos: todoRows }, { headers: { "Cache-Control": "no-store" } });
}
