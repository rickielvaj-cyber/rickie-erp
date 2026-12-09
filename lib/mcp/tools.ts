import { z } from "zod";
import type { CallToolResult, McpServer, ServerContext } from "@modelcontextprotocol/server";
import { addDaysISO, isISODate, mondayOfISO, todayISO } from "@/lib/date";
import { ISSUE_CATEGORIES, defaultIssueTitle } from "@/lib/issues";
import { currentPhase, sortPhases } from "@/lib/projects";
import { buildPlanText, buildSummaryText } from "@/lib/summary";
import { createUserClient } from "./supabase";

// Tools MCP. Semua dijalankan dengan klien Supabase milik pengguna (RLS berlaku).
// Sengaja TIDAK ada tool hapus. Tanggal "hari ini"/batas minggu memakai Asia/Jakarta (lib/date).

const TIME_ZONE = "Asia/Jakarta";
const WIB = "+07:00";
const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

const TODO_STATUSES = ["todo", "in_progress", "done"] as const;
const PRIORITIES = ["low", "medium", "high"] as const;

const dateString = (what: string) =>
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, `${what} must be YYYY-MM-DD`)
    .refine(isISODate, `${what} is not a valid calendar date`);
const idString = (what: string) => z.guid(`${what} must be a UUID`);
const limitField = z
  .number()
  .int()
  .min(1)
  .max(MAX_LIMIT)
  .optional()
  .describe(`Maximum rows to return (default ${DEFAULT_LIMIT}, max ${MAX_LIMIT}).`);

function ok(data: unknown): CallToolResult {
  return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
}

function fail(message: string): CallToolResult {
  return { content: [{ type: "text", text: message }], isError: true };
}

/** Klien Supabase atas nama pemanggil; token berasal dari withMcpAuth (sudah divalidasi). */
function dbFor(ctx: ServerContext) {
  const token = ctx.http?.authInfo?.token;
  if (!token) throw new Error("Not authenticated.");
  return createUserClient(token);
}

/** Bungkus handler: galat tak terduga jadi hasil isError (bukan crash) tanpa membocorkan detail internal. */
function guarded<A>(fn: (args: A, ctx: ServerContext) => Promise<CallToolResult>) {
  return async (args: A, ctx: ServerContext): Promise<CallToolResult> => {
    try {
      return await fn(args, ctx);
    } catch (error) {
      console.error("mcp tool error:", error instanceof Error ? error.message : error);
      return fail("The request failed. Please try again.");
    }
  };
}

/** Escape karakter khusus LIKE supaya input pengguna dicocokkan apa adanya. */
const likeEscape = (text: string) => text.replace(/[\\%_]/g, (c) => `\\${c}`);

export function registerTools(server: McpServer) {
  // ---------------------------------------------------------------- To-dos
  server.registerTool(
    "list_todos",
    {
      title: "List to-dos",
      description:
        "List the user's to-do items, ordered by due date (undated last). " +
        "status: 'open' (default) = todo + in_progress, 'all', or one of todo / in_progress / done. " +
        "Dates are YYYY-MM-DD in Asia/Jakarta time; the response includes today's date.",
      inputSchema: z.object({
        status: z
          .enum(["open", "all", ...TODO_STATUSES])
          .optional()
          .describe("Which to-dos to return. Default 'open' (todo and in_progress)."),
        limit: limitField,
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    guarded(async ({ status = "open", limit = DEFAULT_LIMIT }, ctx) => {
      const db = dbFor(ctx);
      let query = db
        .from("todos")
        .select("id, title, description, status, priority, due_date, project_id, completed_at, created_at")
        .order("due_date", { ascending: true, nullsFirst: false })
        .order("created_at", { ascending: true })
        .limit(limit);
      if (status === "open") query = query.in("status", ["todo", "in_progress"]);
      else if (status !== "all") query = query.eq("status", status);
      const { data, error } = await query;
      if (error) return fail(`Could not load to-dos: ${error.message}`);
      return ok({ today: todayISO(), timezone: TIME_ZONE, count: data.length, todos: data });
    }),
  );

  server.registerTool(
    "add_todo",
    {
      title: "Add a to-do",
      description:
        "Create a new to-do (status 'todo'). Optionally set a description, priority (default medium), " +
        "due_date (YYYY-MM-DD, Asia/Jakarta), and the project (project_id) and phase (phase_id) it belongs to. " +
        "Get ids from list_projects. phase_id requires project_id and must belong to that project. " +
        "Does not create a calendar block.",
      inputSchema: z.object({
        title: z.string().trim().min(1).max(300).describe("Short title of the to-do."),
        description: z.string().trim().max(5000).optional().describe("Optional details."),
        priority: z.enum(PRIORITIES).optional().describe("Default 'medium'."),
        due_date: dateString("due_date").optional().describe("Due date, YYYY-MM-DD. Omit for no date."),
        project_id: idString("project_id").optional().describe("Project id from list_projects."),
        phase_id: idString("phase_id").optional().describe("Phase id from list_projects; needs project_id."),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    guarded(async ({ title, description, priority = "medium", due_date, project_id, phase_id }, ctx) => {
      const db = dbFor(ctx);
      if (phase_id && !project_id) return fail("phase_id requires project_id.");
      if (project_id) {
        const { data: project, error: projectError } = await db.from("projects").select("id").eq("id", project_id).maybeSingle();
        if (projectError) return fail(`Could not check the project: ${projectError.message}`);
        if (!project) return fail("Project not found. Use list_projects to get a valid project_id.");
        if (phase_id) {
          const { data: phase, error: phaseError } = await db
            .from("project_phases")
            .select("id")
            .eq("id", phase_id)
            .eq("project_id", project_id)
            .maybeSingle();
          if (phaseError) return fail(`Could not check the phase: ${phaseError.message}`);
          if (!phase) return fail("Phase not found in that project. Use list_projects to get valid phase ids.");
        }
      }
      const { data, error } = await db
        .from("todos")
        .insert({
          title,
          description: description || null,
          status: "todo",
          priority,
          due_date: due_date ?? null,
          project_id: project_id ?? null,
          phase_id: phase_id ?? null,
        })
        .select("id, title, description, status, priority, due_date, project_id, phase_id")
        .single();
      if (error) return fail(`Could not add the to-do: ${error.message}`);
      return ok({ created: data });
    }),
  );

  server.registerTool(
    "complete_todo",
    {
      title: "Complete a to-do",
      description:
        "Mark one to-do as done (completion time is recorded automatically). Does nothing else. Get the id from list_todos.",
      inputSchema: z.object({ id: idString("id").describe("The to-do's id.") }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    guarded(async ({ id }, ctx) => {
      const db = dbFor(ctx);
      const { data, error } = await db
        .from("todos")
        .update({ status: "done" })
        .eq("id", id)
        .select("id, title, status, completed_at")
        .maybeSingle();
      if (error) return fail(`Could not complete the to-do: ${error.message}`);
      if (!data) return fail("To-do not found.");
      return ok({ completed: data });
    }),
  );

  // ---------------------------------------------------------------- Issues
  server.registerTool(
    "list_issues",
    {
      title: "List issues",
      description:
        "List entries of the user's issue log, newest resolved date first. Filter by date resolved " +
        "(date_from / date_to, inclusive, YYYY-MM-DD) and/or client (case-insensitive substring of the client name). " +
        "Returns client, module, category, description, root cause and resolution.",
      inputSchema: z.object({
        date_from: dateString("date_from").optional().describe("Earliest date resolved, YYYY-MM-DD."),
        date_to: dateString("date_to").optional().describe("Latest date resolved, YYYY-MM-DD."),
        client: z.string().trim().min(1).max(200).optional().describe("Part of the client name, e.g. 'nagiya'."),
        limit: limitField,
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    guarded(async ({ date_from, date_to, client, limit = DEFAULT_LIMIT }, ctx) => {
      if (date_from && date_to && date_from > date_to) return fail("date_from must not be after date_to.");
      const db = dbFor(ctx);
      let query = db
        .from("issue_log")
        .select("id, title, client_name, module, category, description, root_cause, resolution, date_resolved, created_at")
        .order("date_resolved", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false })
        .limit(limit);
      if (date_from) query = query.gte("date_resolved", date_from);
      if (date_to) query = query.lte("date_resolved", date_to);
      if (client) query = query.ilike("client_name", `%${likeEscape(client)}%`);
      const { data, error } = await query;
      if (error) return fail(`Could not load issues: ${error.message}`);
      return ok({ timezone: TIME_ZONE, count: data.length, issues: data });
    }),
  );

  server.registerTool(
    "add_issue",
    {
      title: "Add an issue",
      description:
        "Record a resolved issue in the issue log. 'description' is required. 'client' must match an existing " +
        "client (canonical name or alias, case-insensitive) so the name is stored exactly as in the client list; " +
        "otherwise the call fails (create it with add_client first). 'category' must be one of the allowed values. date_resolved defaults to today " +
        "(Asia/Jakarta). The title defaults to the first line of the description.",
      inputSchema: z.object({
        description: z.string().trim().min(1).max(10000).describe("What the issue was."),
        client: z.string().trim().min(1).max(200).optional().describe("Client name or alias."),
        module: z.string().trim().min(1).max(100).optional().describe("ERP module, e.g. 'General Ledger'."),
        category: z.enum(ISSUE_CATEGORIES).optional().describe("Issue category."),
        root_cause: z.string().trim().max(5000).optional().describe("Why it happened."),
        resolution: z.string().trim().max(5000).optional().describe("How it was resolved."),
        title: z.string().trim().max(300).optional().describe("Internal label; defaults to the description's first line."),
        date_resolved: dateString("date_resolved").optional().describe("YYYY-MM-DD; defaults to today."),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    guarded(async ({ description, client, module, category, root_cause, resolution, title, date_resolved }, ctx) => {
      const db = dbFor(ctx);

      let clientFields: { client_id: string; client_name: string } | null = null;
      if (client) {
        const { data: clients, error } = await db.from("clients").select("id, canonical_name, aliases");
        if (error) return fail(`Could not check the client: ${error.message}`);
        const wanted = client.toLowerCase();
        const match = (clients ?? []).find(
          (c) => c.canonical_name.toLowerCase() === wanted || (c.aliases ?? []).some((a) => a.toLowerCase() === wanted),
        );
        if (!match) return fail(`Client "${client}" was not found. Add it under Clients in the app first, or omit 'client'.`);
        clientFields = { client_id: match.id, client_name: match.canonical_name };
      }

      const { data, error } = await db
        .from("issue_log")
        .insert({
          title: title || defaultIssueTitle(description),
          description,
          module: module ?? null,
          category: category ?? null,
          root_cause: root_cause || null,
          resolution: resolution || null,
          date_resolved: date_resolved ?? todayISO(),
          client_id: clientFields?.client_id ?? null,
          client_name: clientFields?.client_name ?? null,
        })
        .select("id, title, client_name, module, category, date_resolved")
        .single();
      if (error) return fail(`Could not add the issue: ${error.message}`);
      return ok({ created: data });
    }),
  );

  // ------------------------------------------------- Projects & clients
  server.registerTool(
    "list_projects",
    {
      title: "List projects",
      description:
        "List projects with their client and phases (ids included), so add_todo can attach a to-do to a " +
        "project and phase. Done projects are hidden unless include_done is true.",
      inputSchema: z.object({
        include_done: z.boolean().optional().describe("Include projects with status 'done'. Default false."),
        limit: limitField,
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    guarded(async ({ include_done = false, limit = DEFAULT_LIMIT }, ctx) => {
      const db = dbFor(ctx);
      let query = db.from("projects").select("id, name, client_id, status, target_date").order("name", { ascending: true }).limit(limit);
      if (!include_done) query = query.neq("status", "done");
      const [projects, phases, clients] = await Promise.all([
        query,
        db.from("project_phases").select("*"),
        db.from("clients").select("id, canonical_name"),
      ]);
      const failed = [projects, phases, clients].find((r) => r.error);
      if (failed?.error) return fail(`Could not load projects: ${failed.error.message}`);
      const clientNames = new Map((clients.data ?? []).map((c) => [c.id, c.canonical_name]));
      const phaseRows = phases.data ?? [];
      return ok({
        count: projects.data?.length ?? 0,
        projects: (projects.data ?? []).map((p) => ({
          id: p.id,
          name: p.name,
          client: clientNames.get(p.client_id) ?? null,
          status: p.status,
          target_date: p.target_date,
          phases: sortPhases(phaseRows.filter((ph) => ph.project_id === p.id)).map((ph) => ({
            id: ph.id,
            name: ph.name,
            status: ph.status,
          })),
        })),
      });
    }),
  );

  server.registerTool(
    "add_client",
    {
      title: "Add a client",
      description:
        "Create a new client (or partner) so add_issue can reference it. Fails if a client with the same name " +
        "already exists. Use only when add_issue reports the client was not found. New entries start as " +
        "'not verified in Sheet1', same as clients added in the app.",
      inputSchema: z.object({
        name: z.string().trim().min(1).max(200).describe("Canonical client name."),
        aliases: z.array(z.string().trim().min(1).max(200)).max(20).optional().describe("Other names for the client."),
        kind: z.enum(["client", "partner"]).optional().describe("Default 'client'."),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    guarded(async ({ name, aliases = [], kind = "client" }, ctx) => {
      const db = dbFor(ctx);
      const canonical = name.replace(/\s+/g, " ").trim();
      const cleanAliases = Array.from(
        new Set(aliases.map((a) => a.replace(/\s+/g, " ").trim()).filter((a) => a && a.toLowerCase() !== canonical.toLowerCase())),
      );
      const { data, error } = await db
        .from("clients")
        .insert({ canonical_name: canonical, aliases: cleanAliases, kind, verified_in_sheet: false })
        .select("id, canonical_name, aliases, kind")
        .single();
      if (error) {
        return fail(error.code === "23505" ? "A client or partner with this name already exists." : `Could not add the client: ${error.message}`);
      }
      return ok({ created: data });
    }),
  );

  // -------------------------------------------------------- Weekly summary
  server.registerTool(
    "get_weekly_summary",
    {
      title: "Get weekly summary",
      description:
        "Build the Weekly Summary report (tasks completed, issues handled, project status) for the Monday-Friday " +
        "week containing week_start, plus the plan for the following week. week_start is any date YYYY-MM-DD " +
        "(snapped to that week's Monday); default = the current week in Asia/Jakarta. " +
        "Calendar time blocks (Google Calendar) are not included.",
      inputSchema: z.object({
        week_start: dateString("week_start").optional().describe("Any date in the wanted week; default = this week."),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    guarded(async ({ week_start }, ctx) => {
      const db = dbFor(ctx);
      const weekStart = mondayOfISO(week_start ?? todayISO());
      const weekEnd = addDaysISO(weekStart, 4);
      const nextStart = addDaysISO(weekStart, 7);
      const nextEnd = addDaysISO(weekStart, 11);

      // Query yang sama dengan halaman /summary (tanpa bagian kalender Google).
      const [done, issues, plan, projects, phases, clients] = await Promise.all([
        db
          .from("todos")
          .select("title, project_id, phase_id")
          .eq("status", "done")
          .gte("completed_at", `${weekStart}T00:00:00${WIB}`)
          .lt("completed_at", `${addDaysISO(weekEnd, 1)}T00:00:00${WIB}`)
          .order("completed_at", { ascending: true }),
        db
          .from("issue_log")
          .select("title, client_name, module")
          .gte("date_resolved", weekStart)
          .lte("date_resolved", weekEnd)
          .order("date_resolved", { ascending: true })
          .order("created_at", { ascending: true }),
        db
          .from("todos")
          .select("title, project_id, phase_id, due_date")
          .neq("status", "done")
          .not("due_date", "is", null)
          .lte("due_date", nextEnd)
          .order("due_date", { ascending: true }),
        db.from("projects").select("id, name, client_id, status, target_date"),
        db.from("project_phases").select("*"),
        db.from("clients").select("id, canonical_name"),
      ]);
      const failed = [done, issues, plan, projects, phases, clients].find((r) => r.error);
      if (failed?.error) return fail(`Could not build the summary: ${failed.error.message}`);
      const clientNames = new Map((clients.data ?? []).map((c) => [c.id, c.canonical_name]));
      const allProjects = projects.data ?? [];
      const projectNames = new Map(
        allProjects.map((p) => {
          const client = clientNames.get(p.client_id);
          return [p.id, client ? `${client} — ${p.name}` : p.name] as const;
        }),
      );
      const phaseRows = phases.data ?? [];
      const phaseNames = new Map(phaseRows.map((ph) => [ph.id, ph.name]));
      const projectOf = (id: string | null) => (id ? (projectNames.get(id) ?? null) : null);
      const phaseOf = (id: string | null) => (id ? (phaseNames.get(id) ?? null) : null);

      const projectStatus = allProjects
        .filter((p) => p.status !== "done" && p.status !== "planning")
        .map((p) => {
          const own = sortPhases(phaseRows.filter((ph) => ph.project_id === p.id));
          return {
            name: p.name,
            clientName: clientNames.get(p.client_id) ?? null,
            currentPhase: currentPhase(own)?.name ?? null,
            phasesDone: own.filter((ph) => ph.status === "done").length,
            phasesTotal: own.length,
            targetDate: p.target_date,
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name));

      const summary = buildSummaryText({
        weekStart,
        weekEnd,
        done: (done.data ?? []).map((t) => ({
          title: t.title,
          projectTitle: projectOf(t.project_id),
          phaseTitle: phaseOf(t.phase_id),
        })),
        issues: (issues.data ?? []).map((i) => ({ client: i.client_name, module: i.module, title: i.title })),
        projects: projectStatus,
        timeBlocks: null,
      });
      const planText = buildPlanText({
        nextStart,
        nextEnd,
        tasks: (plan.data ?? []).map((t) => ({
          title: t.title,
          dueDate: t.due_date,
          projectTitle: projectOf(t.project_id),
          phaseTitle: phaseOf(t.phase_id),
        })),
      });

      return ok({
        timezone: TIME_ZONE,
        week: { start: weekStart, end: weekEnd },
        next_week: { start: nextStart, end: nextEnd },
        counts: { tasks_completed: done.data?.length ?? 0, issues_handled: issues.data?.length ?? 0 },
        summary,
        plan: planText,
      });
    }),
  );
}
