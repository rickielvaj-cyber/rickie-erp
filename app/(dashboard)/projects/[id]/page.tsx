import { withFrom } from "@/lib/return-to";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { formatDate, todayISO } from "@/lib/date";
import { kindOf } from "@/lib/clients";
import { PHASE_STATUSES, PHASE_STATUS_LABEL, groupTodosByPhase, isOverdue, phaseProgress, sortPhases } from "@/lib/projects";
import type { Client, Project, ProjectPhase, Todo } from "@/lib/types";
import { ConfirmButton } from "@/components/ConfirmButton";
import { BatchSelection, SelectBox, SelectGroup } from "@/components/todo/BatchSelection";
import { ProgressBar, ProjectStatusPill, phasePillClass, phasePillText } from "@/components/projects/ProjectBits";
import { ClientPicker } from "@/components/ClientPicker";
import { ProjectSwitcher } from "@/components/projects/ProjectSwitcher";
import { daysUntil } from "@/lib/deadlines";
import { AddPhase } from "@/components/projects/AddPhase";
import { CollapsiblePhase } from "@/components/projects/CollapsiblePhase";
import { PhaseCollapseAll } from "@/components/projects/PhaseCollapseAll";
import { TodoMain } from "@/components/projects/TodoMain";
import { defaultCollapsedFor } from "@/lib/project-ui";
import { removeTodo, toggleTodoDone } from "../../todos/actions";
import {
  createTodoForProject,
  cyclePhaseStatus,
  deletePhase,
  deleteProject,
  movePhase,
  updatePhase,
  updateProject,
} from "../actions";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const field =
  "mt-1.5 w-full rounded-xl border border-border bg-background px-3.5 py-2 text-base focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none";

type SearchParams = { edit?: string; phase?: string; error?: string };

export default async function ProjectDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const query = await searchParams;
  const today = todayISO();

  const supabase = await createClient();
  const [projectResult, phasesResult, partnersResult, clientsResult, todosResult, issuesResult, allProjectsResult, allPhasesResult] = await Promise.all([
    supabase.from("projects").select("*").eq("id", id).maybeSingle(),
    supabase.from("project_phases").select("*").eq("project_id", id),
    supabase.from("project_partners").select("*").eq("project_id", id),
    supabase.from("clients").select("*").order("canonical_name", { ascending: true }),
    supabase
      .from("todos")
      .select("*")
      .eq("project_id", id)
      .order("due_date", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: true }),
    supabase
      .from("issue_log")
      .select("id, title, module, date_resolved, client_name")
      .eq("project_id", id)
      .order("date_resolved", { ascending: false, nullsFirst: false }),
    // Untuk edit massal: proyek lain (+ fasenya) sebagai tujuan pindah.
    supabase.from("projects").select("id, name, client_id, status").order("created_at", { ascending: false }),
    supabase.from("project_phases").select("id, project_id, name, position, created_at, status"),
  ]);

  const project: Project | null = projectResult.data;
  if (!project) notFound();

  const clients: Client[] = clientsResult.data ?? [];
  const clientName = new Map(clients.map((c) => [c.id, c.canonical_name]));
  const phases = sortPhases<ProjectPhase>(phasesResult.data ?? []);
  const partnerIds = new Set((partnersResult.data ?? []).map((p) => p.partner_id));
  const partnerNames = Array.from(partnerIds)
    .map((pid) => clientName.get(pid))
    .filter((n): n is string => Boolean(n))
    .sort((a, b) => a.localeCompare(b));
  const phaseOptions = phases.map((ph) => ({ id: ph.id, name: ph.name }));
  const todos: Todo[] = todosResult.data ?? [];
  const doneCount = todos.filter((t) => t.status === "done").length;
  const { byPhase, unphased } = groupTodosByPhase(todos, phases);
  const issues = issuesResult.data ?? [];
  const progress = phaseProgress(phases);
  const editing = query.edit === "1";
  const editingPhaseId = UUID_RE.test(query.phase ?? "") ? query.phase : null;
  const overdue = isOverdue(project.target_date, today, project.status === "done");
  const deadlineChip = (() => {
    if (!project.target_date || project.status === "done") return null;
    const days = daysUntil(today, project.target_date);
    if (days < 0) return { text: `${-days} ${-days === 1 ? "day" : "days"} overdue`, tone: "bg-danger-soft text-danger" };
    if (days === 0) return { text: "Due today", tone: "bg-warning-soft text-warning-ink" };
    if (days <= 3) return { text: `${days} ${days === 1 ? "day" : "days"} left`, tone: "bg-warning-soft text-warning-ink" };
    return { text: `${days} days left`, tone: "bg-accent-soft text-accent-ink" };
  })();
  const batchProjects = (allProjectsResult.data ?? [])
    .filter((p) => p.status !== "done" || p.id === id)
    .map((p) => ({
      id: p.id,
      label: `${clientName.get(p.client_id) ?? "Client"} — ${p.name}`,
      phases: sortPhases((allPhasesResult.data ?? []).filter((ph) => ph.project_id === p.id)).map((ph) => ({ id: ph.id, name: ph.name })),
    }));
  const switcherProjects = (allProjectsResult.data ?? []).map((p) => {
    const own = (allPhasesResult.data ?? []).filter((ph) => ph.project_id === p.id);
    return {
      id: p.id,
      name: p.name,
      clientName: clientName.get(p.client_id) ?? "Unknown client",
      status: p.status,
      phasesDone: own.filter((ph) => ph.status === "done").length,
      phasesTotal: own.length,
    };
  });
  const fetchError =
    projectResult.error ?? phasesResult.error ?? partnersResult.error ?? clientsResult.error ?? todosResult.error ?? issuesResult.error;

  return (
    <div className="lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10">
      <aside className="hidden lg:block">
        <div className="sticky top-20 flex max-h-[calc(100vh-6rem)] flex-col">
          <ProjectSwitcher projects={switcherProjects} currentId={project.id} />
        </div>
      </aside>
      <details key={project.id} className="group mb-6 rounded-2xl border border-border bg-surface lg:hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-medium">
          <span className="min-w-0 truncate">Switch project · {project.name}</span>
          <span aria-hidden="true" className="text-muted transition-transform group-open:rotate-90">▸</span>
        </summary>
        <div className="max-h-96 overflow-y-auto border-t border-border p-3">
          <ProjectSwitcher projects={switcherProjects} currentId={project.id} />
        </div>
      </details>
      <div className="min-w-0 max-w-3xl">
      <Link href="/projects" className="text-sm text-muted hover:text-foreground lg:hidden">
        ‹ All projects
      </Link>

      {editing ? (
        <div className="mt-4">
          <ProjectEditForm project={project} clients={clients} partnerIds={partnerIds} error={query.error} />
        </div>
      ) : (
        <header className="mt-4 rounded-3xl border border-border bg-surface p-6">
          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
            <div className="min-w-0">
              <h1 className="text-4xl font-semibold tracking-tight">{project.name}</h1>
              <p className="mt-1 text-base text-muted">
                {clientName.get(project.client_id) ?? "Unknown client"}
                {partnerNames.length > 0 && <> · with {partnerNames.join(", ")}</>}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2 text-sm">
              <Link
                href={`/projects/${project.id}?edit=1`}
                className="rounded-full border border-border-strong px-4 py-1.5 font-medium transition-colors hover:bg-background"
              >
                Edit
              </Link>
              <form action={deleteProject.bind(null, project.id)}>
                <ConfirmButton
                  label="Delete"
                  confirmText={`Delete project "${project.name}" and its ${phases.length} ${phases.length === 1 ? "phase" : "phases"}? Linked to-dos and issues are kept, just unlinked.`}
                  className="rounded-full px-3 py-1.5 text-muted transition-colors hover:bg-background hover:text-danger"
                />
              </form>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted">
            <ProjectStatusPill status={project.status} />
            {project.start_date && <span>Started {formatDate(project.start_date)}</span>}
            {project.target_date && (
              <span className={overdue ? "font-medium text-danger" : undefined}>
                {overdue ? "Overdue · target " : "Target "}
                {formatDate(project.target_date)}
              </span>
            )}
            {deadlineChip && (
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${deadlineChip.tone}`}>{deadlineChip.text}</span>
            )}
          </div>
          {project.note && <p className="mt-4 whitespace-pre-line text-base text-muted">{project.note}</p>}
          <div className="mt-5 grid grid-cols-1 gap-x-8 gap-y-3 border-t border-border pt-4 sm:grid-cols-2">
            <ProgressBar done={progress.done} total={progress.total} label="Phase progress" />
            <ProgressBar done={doneCount} total={todos.length} label="To-do progress" unit="to-dos" />
          </div>
        </header>
      )}

      {!editing && query.error && !editingPhaseId && (
        <p className="mt-5 rounded-xl bg-danger-soft px-4 py-2.5 text-sm text-danger">{query.error}</p>
      )}
      {fetchError && (
        <p className="mt-5 rounded-xl bg-danger-soft px-4 py-2.5 text-sm text-danger">Failed to load data: {fetchError.message}</p>
      )}

      {/* ---- Fase, masing-masing dengan daftar to-do sendiri ---- */}
      <section aria-labelledby="phases-heading" className="mt-10">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="phases-heading" className="text-2xl font-semibold tracking-tight">
            Phases &amp; to-dos
          </h2>
          <span className="text-sm text-muted">
            {doneCount} / {todos.length} to-dos done
          </span>
        </div>
        <p className="mb-4 mt-1 text-sm text-muted">
          Each phase has its own to-do list. The status of a phase follows its to-dos: all done → Done, some done → In progress. You can still
          set it by hand; it updates again the next time one of its to-dos changes.
        </p>

        <div className="mb-4">
          <AddPhase projectId={project.id} defaultOpen={phases.length === 0} trailing={<PhaseCollapseAll projectId={project.id} phaseIds={phases.map((ph) => ph.id)} />} />
        </div>

        <BatchSelection canSelect={todos.length > 0} today={today} projects={batchProjects}>
        {phases.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border-strong bg-surface/50 p-8 text-center text-base text-subtle">
            No phases yet. Create the first one with the form above, then add to-dos inside it.
          </p>
        ) : (
          <div className="space-y-4">
            {phases.map((phase, index) => {
              const list = byPhase.get(phase.id) ?? [];
              return (
                <CollapsiblePhase
                  key={phase.id}
                  projectId={project.id}
                  phaseId={phase.id}
                  phaseName={phase.name}
                  defaultCollapsed={defaultCollapsedFor(phase.status)}
                  forceOpen={editingPhaseId === phase.id}
                  header={
                    editingPhaseId === phase.id ? (
                      <div className="p-4">
                        <PhaseEditForm projectId={project.id} phase={phase} error={query.error} />
                      </div>
                    ) : (
                      <PhaseRow
                        projectId={project.id}
                        phase={phase}
                        today={today}
                        isFirst={index === 0}
                        isLast={index === phases.length - 1}
                        todoIds={list.map((t) => t.id)}
                        todoCount={list.length}
                        todoDone={list.filter((t) => t.status === "done").length}
                      />
                    )
                  }
                >
                  <TodoList todos={list} today={today} projectId={project.id} phases={phaseOptions} />
                  <AddTodoForm projectId={project.id} phaseId={phase.id} placeholder={`+ Add a to-do to ${phase.name}`} today={today} />
                </CollapsiblePhase>
              );
            })}
          </div>
        )}

        {(unphased.length > 0 || phases.length === 0) && (
          <div className="mt-8">
            <h3 className="mb-2 flex items-center gap-2 text-sm font-medium text-muted">
              <SelectGroup ids={unphased.map((t) => t.id)} label={phases.length === 0 ? "To-dos" : "Not in any phase"} />
              {phases.length === 0 ? "To-dos" : "Not in any phase"} · {unphased.length}
            </h3>
            <div className="overflow-hidden rounded-2xl border border-border">
              <TodoList todos={unphased} today={today} projectId={project.id} phases={phaseOptions} />
              <AddTodoForm projectId={project.id} phaseId="" placeholder="+ Add a to-do (no phase)" today={today} />
            </div>
          </div>
        )}
        </BatchSelection>
      </section>

      {/* ---- Issue ---- */}
      <section aria-labelledby="issues-heading" className="mt-12">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="issues-heading" className="text-2xl font-semibold tracking-tight">
            Issues
          </h2>
          <span className="text-sm text-muted">
            {issues.length} {issues.length === 1 ? "issue" : "issues"}
          </span>
        </div>
        <p className="mb-4 mt-1 text-sm text-muted">
          Issues linked to this project. Link one by choosing the project when you add or edit an issue.
        </p>

        {issues.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border-strong bg-surface/50 p-8 text-center text-base text-subtle">No linked issues yet.</p>
        ) : (
          <ul className="overflow-hidden rounded-2xl border border-border bg-background shadow-card">
            {issues.map((issue) => (
              <li key={issue.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-border px-4 py-3.5 last:border-b-0">
                <Link href={withFrom(`/issues?edit=${issue.id}`, `/projects/${project.id}`)} className="min-w-0 flex-1 basis-60 text-lg hover:underline">
                  {issue.title}
                </Link>
                <span className="text-sm text-muted">
                  {issue.module ? `${issue.module} · ` : ""}
                  {formatDate(issue.date_resolved)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      </div>
    </div>
  );
}

function PhaseRow({
  projectId,
  phase,
  today,
  isFirst,
  isLast,
  todoIds,
  todoCount,
  todoDone,
}: {
  projectId: string;
  phase: ProjectPhase;
  today: string;
  isFirst: boolean;
  isLast: boolean;
  todoIds: string[];
  todoCount: number;
  todoDone: number;
}) {
  const done = phase.status === "done";
  const overdue = isOverdue(phase.target_date, today, done);
  const move = "rounded-full px-2 py-1 text-muted transition-colors hover:bg-surface hover:text-foreground disabled:opacity-30 disabled:hover:bg-transparent";

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-2 py-3.5 pr-4">
      <SelectGroup ids={todoIds} label={phase.name} />
      <form action={cyclePhaseStatus.bind(null, projectId, phase.id, phase.status)}>
        <button
          type="submit"
          title="Click to change the status (it also updates by itself as to-dos are ticked)"
          aria-label={`${phase.name}: ${PHASE_STATUS_LABEL[phase.status]}. Click to change status`}
          className={`${phasePillClass(phase.status)} min-w-28 hover:opacity-80`}
        >
          {phasePillText(phase.status)}
        </button>
      </form>

      <div className="min-w-0 flex-1 basis-40">
        <p className={`text-lg ${done ? "text-muted line-through" : ""}`}>{phase.name}</p>
        <p className="text-xs text-muted">{todoCount === 0 ? "No to-dos yet" : `${todoDone} of ${todoCount} to-dos done`}</p>
        {(phase.start_date || phase.target_date) && (
          <p className="text-xs text-muted">
            {phase.start_date && <>From {formatDate(phase.start_date)}</>}
            {phase.start_date && phase.target_date && " · "}
            {phase.target_date && (
              <span className={overdue ? "font-medium text-danger" : undefined}>
                {overdue ? "Overdue · " : "Target "}
                {formatDate(phase.target_date)}
              </span>
            )}
          </p>
        )}
        {phase.note && <p className="mt-0.5 whitespace-pre-line text-sm text-muted">{phase.note}</p>}
      </div>

      <div className="flex shrink-0 items-center gap-0.5 text-sm">
        <form action={movePhase.bind(null, projectId, phase.id, "up")}>
          <button type="submit" disabled={isFirst} aria-label={`Move up: ${phase.name}`} title="Move up" className={move}>
            ↑
          </button>
        </form>
        <form action={movePhase.bind(null, projectId, phase.id, "down")}>
          <button type="submit" disabled={isLast} aria-label={`Move down: ${phase.name}`} title="Move down" className={move}>
            ↓
          </button>
        </form>
        <Link
          href={`/projects/${projectId}?phase=${phase.id}`}
          scroll={false}
          className="rounded-full px-3 py-1 text-muted transition-colors hover:bg-surface hover:text-foreground"
        >
          Edit
        </Link>
        <form action={deletePhase.bind(null, projectId, phase.id)}>
          <ConfirmButton
            label="Delete"
            confirmText={`Delete phase "${phase.name}"?`}
            className="rounded-full px-3 py-1 text-muted transition-colors hover:bg-surface hover:text-danger"
          />
        </form>
      </div>
    </div>
  );
}

function TodoList({ todos, today, projectId, phases }: { todos: Todo[]; today: string; projectId: string; phases: { id: string; name: string }[] }) {
  if (todos.length === 0) return null;
  return (
    <ul>
      {todos.map((todo) => (
        <TodoRow key={todo.id} todo={todo} today={today} projectId={projectId} phases={phases} />
      ))}
    </ul>
  );
}

function AddTodoForm({ projectId, phaseId, placeholder, today }: { projectId: string; phaseId: string; placeholder: string; today: string }) {
  return (
    <form action={createTodoForProject.bind(null, projectId)} className="flex flex-wrap items-center gap-2 border-t border-dashed border-border px-4 py-3">
      <input type="hidden" name="phase_id" value={phaseId} />
      <input
        name="title"
        required
        placeholder={placeholder}
        aria-label={placeholder.replace(/^\+ /, "")}
        className="h-10 min-w-48 flex-1 rounded-xl border border-border bg-background px-3.5 text-base placeholder:text-subtle focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none"
      />
      <label className="flex items-center gap-2 text-sm text-muted">
        Due
        <input
          name="due_date"
          type="date"
          defaultValue={today}
          aria-label="Due date"
          className="h-10 rounded-xl border border-border bg-background px-3 text-sm text-foreground focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none"
        />
      </label>
      <button
        type="submit"
        className="rounded-full bg-accent px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
      >
        Add
      </button>
    </form>
  );
}

function TodoRow({ todo, today, projectId, phases }: { todo: Todo; today: string; projectId: string; phases: { id: string; name: string }[] }) {
  const done = todo.status === "done";
  const overdue = isOverdue(todo.due_date, today, done);
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-border py-3 pl-8 pr-4 last:border-b-0">
      <SelectBox id={todo.id} title={todo.title} />
      <form action={toggleTodoDone.bind(null, todo.id, todo.status)} className="flex">
        <button
          type="submit"
          role="checkbox"
          aria-checked={done}
          aria-label={done ? `Mark as not done: ${todo.title}` : `Mark as done: ${todo.title}`}
          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border text-xs transition-colors ${
            done ? "border-success bg-success text-white" : "border-border-strong hover:border-success hover:bg-success-soft"
          }`}
        >
          {done ? "✓" : ""}
        </button>
      </form>
      <TodoMain
        projectId={projectId}
        todo={{
          id: todo.id,
          title: todo.title,
          due_date: todo.due_date,
          priority: todo.priority,
          phase_id: todo.phase_id,
          done,
          calendarLinked: Boolean(todo.calendar_event_id),
        }}
        phases={phases}
        dueLabel={todo.due_date ? `Due ${overdue ? "overdue · " : ""}${formatDate(todo.due_date)}` : "No due date"}
        overdue={overdue}
        statusNote={todo.status === "in_progress" ? " · In progress" : ""}
        fullEditHref={withFrom(`/todos?edit=${todo.id}`, `/projects/${projectId}`)}
        actions={
          <form action={removeTodo.bind(null, todo.id)} className="flex">
            <ConfirmButton
              label="Delete"
              confirmText={`Delete the to-do “${todo.title}”?`}
              className="rounded-full px-3 py-1 text-sm text-muted transition-colors hover:bg-surface hover:text-danger"
            />
          </form>
        }
      />
    </li>
  );
}

function PartnerChecklist({ partners, selected }: { partners: Client[]; selected: Set<string> }) {
  if (partners.length === 0) return null;
  return (
    <fieldset>
      <legend className="text-sm font-medium">Partners involved</legend>
      <div className="mt-1.5 flex flex-wrap gap-x-5 gap-y-2">
        {partners.map((p) => (
          <label key={p.id} className="flex items-center gap-2 text-base">
            <input
              type="checkbox"
              name="partner_ids"
              value={p.id}
              defaultChecked={selected.has(p.id)}
              className="h-4 w-4 accent-foreground"
            />
            {p.canonical_name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function ProjectEditForm({
  project,
  clients,
  partnerIds,
  error,
}: {
  project: Project;
  clients: Client[];
  partnerIds: Set<string>;
  error?: string;
}) {
  // Hanya entri aktif untuk dipilih, kecuali yang sudah terpasang di proyek ini.
  const selectable = clients.filter((c) => c.active || c.id === project.client_id || partnerIds.has(c.id));
  const partners = selectable.filter((c) => kindOf(c) === "partner" && c.id !== project.client_id);

  return (
    <form action={updateProject.bind(null, project.id)} className="space-y-4 rounded-3xl border border-border bg-surface p-6">
      <h2 className="text-xl font-semibold tracking-tight">Edit project</h2>

      {error && <p className="rounded-xl bg-danger-soft px-4 py-2.5 text-sm text-danger">{error}</p>}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="name" className="block text-sm font-medium">
            Project name
          </label>
          <input id="name" name="name" type="text" required defaultValue={project.name} className={field} />
        </div>
        <div>
          <label htmlFor="client_id" className="block text-sm font-medium">
            Client
          </label>
          <ClientPicker
            id="client_id"
            name="client_id"
            options={selectable.map((c) => ({ id: c.id, name: c.canonical_name, kind: kindOf(c), aliases: c.aliases }))}
            defaultId={project.client_id}
            inputClass={field}
          />
        </div>
      </div>

      <PartnerChecklist partners={partners} selected={partnerIds} />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor="status" className="block text-sm font-medium">
            Status
          </label>
          <select id="status" name="status" defaultValue={project.status} className={field}>
            <option value="planning">Planning</option>
            <option value="active">Active</option>
            <option value="on_hold">On hold</option>
            <option value="done">Done</option>
          </select>
        </div>
        <div>
          <label htmlFor="start_date" className="block text-sm font-medium">
            Start date
          </label>
          <input id="start_date" name="start_date" type="date" defaultValue={project.start_date ?? ""} className={field} />
        </div>
        <div>
          <label htmlFor="target_date" className="block text-sm font-medium">
            Target date
          </label>
          <input id="target_date" name="target_date" type="date" defaultValue={project.target_date ?? ""} className={field} />
        </div>
      </div>

      <div>
        <label htmlFor="note" className="block text-sm font-medium">
          Note
        </label>
        <textarea id="note" name="note" rows={3} defaultValue={project.note ?? ""} className={field} />
      </div>

      <div className="flex gap-2 pt-1">
        <button
          type="submit"
          className="rounded-full bg-accent px-6 py-2 text-base font-medium text-white transition-colors hover:bg-accent-hover"
        >
          Save
        </button>
        <Link
          href={`/projects/${project.id}`}
          className="rounded-full border border-border-strong px-6 py-2 text-base font-medium transition-colors hover:bg-background"
        >
          Cancel
        </Link>
      </div>
    </form>
  );
}

function PhaseEditForm({ projectId, phase, error }: { projectId: string; phase: ProjectPhase; error?: string }) {
  return (
    <form action={updatePhase.bind(null, projectId, phase.id)} className="space-y-3">
      {error && <p className="rounded-xl bg-danger-soft px-4 py-2.5 text-sm text-danger">{error}</p>}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={`name-${phase.id}`} className="block text-sm font-medium">
            Phase name
          </label>
          <input id={`name-${phase.id}`} name="name" required defaultValue={phase.name} className={field} />
        </div>
        <div>
          <label htmlFor={`status-${phase.id}`} className="block text-sm font-medium">
            Status
          </label>
          <select id={`status-${phase.id}`} name="status" defaultValue={phase.status} className={field}>
            {PHASE_STATUSES.map((s) => (
              <option key={s} value={s}>
                {PHASE_STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`start-${phase.id}`} className="block text-sm font-medium">
            Start date
          </label>
          <input id={`start-${phase.id}`} name="start_date" type="date" defaultValue={phase.start_date ?? ""} className={field} />
        </div>
        <div>
          <label htmlFor={`target-${phase.id}`} className="block text-sm font-medium">
            Target date
          </label>
          <input id={`target-${phase.id}`} name="target_date" type="date" defaultValue={phase.target_date ?? ""} className={field} />
        </div>
      </div>
      <div>
        <label htmlFor={`note-${phase.id}`} className="block text-sm font-medium">
          Note
        </label>
        <textarea id={`note-${phase.id}`} name="note" rows={2} defaultValue={phase.note ?? ""} className={field} />
      </div>
      <div className="flex gap-2">
        <button
          type="submit"
          className="rounded-full bg-accent px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
        >
          Save
        </button>
        <Link
          href={`/projects/${projectId}#phase-${phase.id}`}
          scroll={false}
          className="rounded-full border border-border-strong px-5 py-2 text-sm font-medium transition-colors hover:bg-background"
        >
          Cancel
        </Link>
      </div>
    </form>
  );
}
