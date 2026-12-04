import {
  DEFAULT_PROJECT_COLOR,
  DEFAULT_REMINDERS,
  INBOX_ID,
  PROJECT_DESCRIPTION_MAX,
  type AppState,
  type Label,
  type Priority,
  type Project,
  type Section,
  type Task,
  type TaskSort,
} from "./types";

export const newId = () => crypto.randomUUID();

export function emptyState(): AppState {
  return {
    projects: [
      { id: INBOX_ID, name: "Inbox", color: "#64748b", parentId: null, order: 0, archived: false },
    ],
    sections: [],
    tasks: [],
    labels: [],
  };
}

const byId = <T extends { id: string }>(xs: T[], id: string) => xs.find((x) => x.id === id);

// ---------- projects ----------

export function addProject(
  s: AppState,
  input: { name: string; parentId?: string | null; color?: string; description?: string },
): { state: AppState; project: Project } {
  const name = input.name.trim();
  if (!name) throw new Error("Project name is required");
  const parentId = input.parentId ?? null;
  if (parentId) {
    const parent = byId(s.projects, parentId);
    if (!parent) throw new Error("Parent project not found");
    if (parent.id === INBOX_ID) throw new Error("Inbox cannot have subprojects");
    if (parent.parentId) throw new Error("Subprojects cannot have their own subprojects");
  }
  const siblings = s.projects.filter((p) => p.parentId === parentId);
  const project: Project = {
    id: newId(),
    name,
    color: input.color ?? DEFAULT_PROJECT_COLOR,
    parentId,
    order: siblings.length,
    archived: false,
  };
  const description = cleanDescription(input.description ?? "");
  if (description) project.description = description;
  return { state: { ...s, projects: [...s.projects, project] }, project };
}

/** Trimmed, line breaks folded to spaces, cut to the 200-character limit. */
export function cleanDescription(text: string): string {
  return text.replace(/\s+/g, " ").trim().slice(0, PROJECT_DESCRIPTION_MAX).trim();
}

/** Set or clear (empty text) a project's description. */
export function setProjectDescription(s: AppState, id: string, text: string): AppState {
  if (id === INBOX_ID) throw new Error("Inbox has no description");
  if (!byId(s.projects, id)) throw new Error("Project not found");
  const description = cleanDescription(text);
  return {
    ...s,
    projects: s.projects.map((p) => {
      if (p.id !== id) return p;
      const { description: _old, ...rest } = p;
      return description ? { ...rest, description } : rest;
    }),
  };
}

/** Saves how a project view sorts its tasks. Manual is the default, so it is stored as no value. */
export function setProjectSort(s: AppState, id: string, sort: TaskSort): AppState {
  if (id === INBOX_ID) throw new Error("Inbox has no sort");
  if (!byId(s.projects, id)) throw new Error("Project not found");
  return {
    ...s,
    projects: s.projects.map((p) => {
      if (p.id !== id) return p;
      const { sort: _old, ...rest } = p;
      return sort === "manual" ? rest : { ...rest, sort };
    }),
  };
}

const manualOrder = (a: Task, b: Task) => a.order - b.order || a.createdAt - b.createdAt;
const SORTS: Record<TaskSort, (a: Task, b: Task) => number> = {
  manual: () => 0,
  // Soonest first, timed before untimed on the same day, no date last.
  due: (a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") || (a.dueTime ?? "99:99").localeCompare(b.dueTime ?? "99:99"),
  deadline: (a, b) => (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999"),
  priority: (a, b) => a.priority - b.priority,
};

/** Orders one list of tasks by a project's sort. Ties keep the manual order. */
export function sortTasksBy(tasks: Task[], sort: TaskSort = "manual"): Task[] {
  return [...tasks].sort((a, b) => SORTS[sort](a, b) || manualOrder(a, b));
}

export function renameProject(s: AppState, id: string, name: string): AppState {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Project name is required");
  if (id === INBOX_ID) throw new Error("Inbox cannot be renamed");
  if (!byId(s.projects, id)) throw new Error("Project not found");
  return { ...s, projects: s.projects.map((p) => (p.id === id ? { ...p, name: trimmed } : p)) };
}

export function setProjectColor(s: AppState, id: string, color: string): AppState {
  if (!byId(s.projects, id)) throw new Error("Project not found");
  return { ...s, projects: s.projects.map((p) => (p.id === id ? { ...p, color } : p)) };
}

/** Whether `id` may be dropped under `parentId` (one level of nesting only). */
export function canNestProject(s: AppState, id: string, parentId: string | null): boolean {
  if (!parentId) return id !== INBOX_ID;
  if (id === INBOX_ID || id === parentId || parentId === INBOX_ID) return false;
  const parent = byId(s.projects, parentId);
  if (!parent || parent.parentId) return false;
  // A project that has its own subprojects cannot become a subproject.
  return !s.projects.some((p) => p.parentId === id && !p.archived);
}

/**
 * Moves a project to `index` among the live children of `parentId` (null = top level),
 * renumbering both the old and the new sibling lists.
 */
export function placeProject(s: AppState, id: string, to: { parentId: string | null; index: number }): AppState {
  const project = byId(s.projects, id);
  if (!project) throw new Error("Project not found");
  if (!canNestProject(s, id, to.parentId)) throw new Error("Projects can only be nested one level deep");
  const siblings = (parentId: string | null) =>
    s.projects
      .filter((p) => p.parentId === parentId && p.id !== id && p.id !== INBOX_ID && !p.archived)
      .sort((a, b) => a.order - b.order);
  const target = siblings(to.parentId);
  const index = Math.max(0, Math.min(to.index, target.length));
  target.splice(index, 0, { ...project, parentId: to.parentId });
  const order = new Map<string, { order: number; parentId: string | null }>();
  target.forEach((p, i) => order.set(p.id, { order: i, parentId: to.parentId }));
  if (project.parentId !== to.parentId) siblings(project.parentId).forEach((p, i) => order.set(p.id, { order: i, parentId: p.parentId }));
  return { ...s, projects: s.projects.map((p) => (order.has(p.id) ? { ...p, ...order.get(p.id)! } : p)) };
}

// ---------- archive & delete ----------

/** Ids of projects that are out of sight: archived, or under an archived parent. */
export function hiddenProjectIds(s: AppState): Set<string> {
  const archived = new Set(s.projects.filter((p) => p.archived).map((p) => p.id));
  return new Set(s.projects.filter((p) => archived.has(p.id) || (p.parentId !== null && archived.has(p.parentId))).map((p) => p.id));
}

/** Tasks that belong to visible projects; archived projects' tasks stay out of Today, Calendar and reminders. */
export function visibleTasks(s: AppState): Task[] {
  const hidden = hiddenProjectIds(s);
  return hidden.size ? s.tasks.filter((t) => !hidden.has(t.projectId)) : s.tasks;
}

/** The project plus its subprojects. */
function withChildren(s: AppState, id: string): Set<string> {
  return new Set([id, ...s.projects.filter((p) => p.parentId === id).map((p) => p.id)]);
}

function stopTimersIn(tasks: Task[], projectIds: Set<string>, now: number): Task[] {
  return tasks.map((t) => (t.timerStartedAt && projectIds.has(t.projectId) ? stopped(t, now) : t));
}

/** Hides a project with its subprojects and tasks, keeping the data. Running timers on its tasks stop. */
export function archiveProject(s: AppState, id: string, now = Date.now()): AppState {
  if (id === INBOX_ID) throw new Error("Inbox cannot be archived");
  if (!byId(s.projects, id)) throw new Error("Project not found");
  return {
    ...s,
    projects: s.projects.map((p) => (p.id === id ? { ...p, archived: true } : p)),
    tasks: stopTimersIn(s.tasks, withChildren(s, id), now),
  };
}

/**
 * Brings an archived project back with its subprojects and tasks. A subproject under an
 * archived parent can't show on its own, so the parent comes back too.
 */
export function restoreProject(s: AppState, id: string): AppState {
  const project = byId(s.projects, id);
  if (!project) throw new Error("Project not found");
  const back = new Set([id, ...(project.parentId ? [project.parentId] : [])]);
  // Archiving never renumbers, so a restored project goes back to the slot it had.
  return { ...s, projects: s.projects.map((p) => (back.has(p.id) ? { ...p, archived: false } : p)) };
}

/** What deleting a project would remove, for the confirmation. Counts subtasks too. */
export function deleteSummary(s: AppState, id: string): { subprojects: string[]; open: number; completed: number } {
  const ids = withChildren(s, id);
  const tasks = s.tasks.filter((t) => ids.has(t.projectId));
  return {
    subprojects: s.projects.filter((p) => p.parentId === id).sort((a, b) => a.order - b.order).map((p) => p.name),
    open: tasks.filter((t) => !t.completedAt).length,
    completed: tasks.filter((t) => t.completedAt).length,
  };
}

/** Removes a project, its subprojects, their sections and all their tasks, completed ones too. */
export function deleteProject(s: AppState, id: string): AppState {
  if (id === INBOX_ID) throw new Error("Inbox cannot be deleted");
  if (!byId(s.projects, id)) throw new Error("Project not found");
  const ids = withChildren(s, id);
  return {
    ...s,
    projects: s.projects.filter((p) => !ids.has(p.id)),
    sections: s.sections.filter((x) => !ids.has(x.projectId)),
    tasks: s.tasks.filter((t) => !ids.has(t.projectId)),
  };
}

// ---------- sections ----------

export function addSection(
  s: AppState,
  input: { name: string; projectId: string },
): { state: AppState; section: Section } {
  const name = input.name.trim();
  if (!name) throw new Error("Section name is required");
  if (input.projectId === INBOX_ID) throw new Error("Inbox cannot have sections");
  if (!byId(s.projects, input.projectId)) throw new Error("Project not found");
  const section: Section = {
    id: newId(),
    name,
    projectId: input.projectId,
    order: s.sections.filter((x) => x.projectId === input.projectId).length,
  };
  return { state: { ...s, sections: [...s.sections, section] }, section };
}

// ---------- labels ----------

export function ensureLabels(s: AppState, names: string[]): AppState {
  const missing = names
    .map((n) => n.toLowerCase())
    .filter((n, i, a) => a.indexOf(n) === i && !s.labels.some((l) => l.name === n));
  if (!missing.length) return s;
  const added: Label[] = missing.map((name) => ({ name, color: "#94a3b8" }));
  return { ...s, labels: [...s.labels, ...added] };
}

// ---------- tasks ----------

export interface NewTask {
  title: string;
  notes?: string;
  projectId?: string;
  sectionId?: string | null;
  parentId?: string | null;
  priority?: Priority;
  dueDate?: string | null;
  dueTime?: string | null;
  deadline?: string | null;
  labels?: string[];
  recurrence?: string | null;
  durationMin?: number | null;
  reminders?: number[];
}

export function addTask(s: AppState, input: NewTask, now = Date.now()): { state: AppState; task: Task } {
  const title = input.title.trim();
  if (!title) throw new Error("Task title is required");

  let projectId = input.projectId ?? INBOX_ID;
  let sectionId = input.sectionId ?? null;
  const parentId = input.parentId ?? null;

  if (parentId) {
    const parent = byId(s.tasks, parentId);
    if (!parent) throw new Error("Parent task not found");
    if (parent.parentId) throw new Error("Subtasks cannot have their own subtasks");
    // Subtasks default to their parent's location.
    if (!input.projectId) projectId = parent.projectId;
    if (input.sectionId === undefined) sectionId = parent.sectionId;
  }
  if (!byId(s.projects, projectId)) throw new Error("Project not found");
  if (sectionId) {
    const sec = byId(s.sections, sectionId);
    if (!sec || sec.projectId !== projectId) throw new Error("Section does not belong to that project");
  }

  const labels = (input.labels ?? []).map((l) => l.toLowerCase());
  const dueDate = input.dueDate ?? null;
  const task: Task = {
    id: newId(),
    title,
    notes: input.notes ?? "",
    projectId,
    sectionId,
    parentId,
    priority: input.priority ?? 4,
    dueDate,
    dueTime: dueDate ? (input.dueTime ?? null) : null,
    deadline: input.deadline ?? null,
    labels,
    recurrence: input.recurrence ?? null,
    durationMin: input.durationMin ?? null,
    reminders: input.reminders ?? [...DEFAULT_REMINDERS],
    timeSpentSec: 0,
    timerStartedAt: null,
    completedAt: null,
    createdAt: now,
    // New tasks go to the bottom of their list.
    order: s.tasks
      .filter((t) => t.projectId === projectId && t.parentId === parentId)
      .reduce((max, t) => Math.max(max, t.order + 1), 0),
  };
  const next = ensureLabels({ ...s, tasks: [...s.tasks, task] }, labels);
  return { state: next, task };
}

export function updateTask(s: AppState, id: string, patch: Partial<Omit<Task, "id">>): AppState {
  if (!byId(s.tasks, id)) throw new Error("Task not found");
  return { ...s, tasks: s.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)) };
}

export function moveTask(
  s: AppState,
  id: string,
  to: { projectId: string; sectionId?: string | null },
): AppState {
  const task = byId(s.tasks, id);
  if (!task) throw new Error("Task not found");
  if (!byId(s.projects, to.projectId)) throw new Error("Project not found");
  const sectionId = to.sectionId ?? null;
  if (sectionId) {
    const sec = byId(s.sections, sectionId);
    if (!sec || sec.projectId !== to.projectId) throw new Error("Section does not belong to that project");
  }
  // Subtasks travel with their parent.
  return {
    ...s,
    tasks: s.tasks.map((t) =>
      t.id === id || t.parentId === id ? { ...t, projectId: to.projectId, sectionId } : t,
    ),
  };
}

/**
 * Whether `id` may go under `parentId` as a subtask. One level only: the parent must be an open
 * top-level task, and a task that has subtasks of its own (open or done) cannot become one.
 */
export function canBeSubtask(s: AppState, id: string, parentId: string): boolean {
  if (id === parentId) return false;
  const task = byId(s.tasks, id);
  const parent = byId(s.tasks, parentId);
  if (!task || !parent || parent.parentId || parent.completedAt) return false;
  return !s.tasks.some((t) => t.parentId === id);
}

/** Inserts `id` before `beforeId` (or at the end) in `siblings` and renumbers them 0, 1, 2... */
function renumber(s: AppState, id: string, siblings: Task[], beforeId: string | null | undefined, patch: Partial<Task>): AppState {
  const moved = { ...byId(s.tasks, id)!, ...patch };
  const list = siblings.filter((t) => t.id !== id).sort(manualOrder);
  const at = beforeId ? list.findIndex((t) => t.id === beforeId) : -1;
  list.splice(at < 0 ? list.length : at, 0, moved);
  const order = new Map(list.map((t, i) => [t.id, i]));
  return {
    ...s,
    tasks: s.tasks.map((t) => (t.id === id ? { ...moved, order: order.get(id)! } : order.has(t.id) ? { ...t, order: order.get(t.id)! } : t)),
  };
}

/**
 * Drag and drop: puts a task before `beforeId` (null = at the end) in a list.
 * - With `parentId`, the task becomes (or stays) a subtask of that task and moves to the parent's
 *   project and section. Subtask order counts done subtasks too, as Task detail shows them.
 * - Without, it becomes (or stays) a top-level task of `projectId` + `sectionId` (default: where it
 *   is now), and its subtasks travel with it. Only open top-level tasks are renumbered.
 * Due dates never change.
 */
export function dropTask(
  s: AppState,
  id: string,
  to: { parentId: string | null; projectId?: string; sectionId?: string | null; beforeId?: string | null },
): AppState {
  const task = byId(s.tasks, id);
  if (!task) throw new Error("Task not found");
  if (to.parentId) {
    const parent = byId(s.tasks, to.parentId);
    if (!parent) throw new Error("Parent task not found");
    if (!canBeSubtask(s, id, to.parentId)) {
      throw new Error(s.tasks.some((t) => t.parentId === id) ? "A task with subtasks can't become a subtask" : "Subtasks can't have their own subtasks");
    }
    const siblings = s.tasks.filter((t) => t.parentId === parent.id);
    return renumber(s, id, siblings, to.beforeId, { parentId: parent.id, projectId: parent.projectId, sectionId: parent.sectionId });
  }
  const projectId = to.projectId ?? task.projectId;
  const sectionId = to.sectionId === undefined ? task.sectionId : to.sectionId;
  let next = task.projectId === projectId && task.sectionId === sectionId ? s : moveTask(s, id, { projectId, sectionId });
  if (task.parentId) next = updateTask(next, id, { parentId: null });
  const siblings = next.tasks.filter((t) => !t.completedAt && !t.parentId && t.projectId === projectId && t.sectionId === sectionId);
  return renumber(next, id, siblings, to.beforeId, {});
}

/**
 * Drag and drop by position: puts a task at `index` among the open top-level tasks of
 * `projectId` + `sectionId`, moving it (and its subtasks) there if needed. A subtask dropped this way
 * (on a project in the sidebar, for example) becomes a top-level task there.
 */
export function placeTask(
  s: AppState,
  id: string,
  to: { projectId: string; sectionId: string | null; index: number },
): AppState {
  if (!byId(s.tasks, id)) throw new Error("Task not found");
  const list = s.tasks
    .filter((t) => !t.completedAt && !t.parentId && t.projectId === to.projectId && t.sectionId === to.sectionId && t.id !== id)
    .sort(manualOrder);
  const before = list[Math.max(0, to.index)] ?? null;
  return dropTask(s, id, { parentId: null, projectId: to.projectId, sectionId: to.sectionId, beforeId: before?.id ?? null });
}

/** The open top-level task right after `id` in its project list (manual order), if any. */
export function nextInList(s: AppState, id: string): string | null {
  const task = byId(s.tasks, id);
  if (!task) return null;
  const list = s.tasks
    .filter((t) => !t.completedAt && !t.parentId && t.projectId === task.projectId && t.sectionId === task.sectionId)
    .sort(manualOrder);
  return list[list.findIndex((t) => t.id === id) + 1]?.id ?? null;
}

/** Saves Today's order on `date`: the tasks in `ids`, top to bottom. */
export function setTodayOrder(s: AppState, date: string, ids: string[]): AppState {
  const order = new Map(ids.map((id, i) => [id, i]));
  return { ...s, tasks: s.tasks.map((t) => (order.has(t.id) ? { ...t, todayOrder: { date, order: order.get(t.id)! } } : t)) };
}

/** Puts back the saved copies of tasks (Undo after a drop). Tasks deleted since stay deleted. */
export function restoreTasks(s: AppState, saved: Task[]): AppState {
  const back = new Map(saved.map((t) => [t.id, t]));
  return { ...s, tasks: s.tasks.map((t) => back.get(t.id) ?? t) };
}

/** Deletes a task and its subtasks. */
export function deleteTask(s: AppState, id: string): AppState {
  if (!byId(s.tasks, id)) throw new Error("Task not found");
  return { ...s, tasks: s.tasks.filter((t) => t.id !== id && t.parentId !== id) };
}

// ---------- completion & timer ----------

/** Seconds recorded so far, including a running stretch. */
export function elapsedSec(t: Task, now = Date.now()): number {
  return t.timeSpentSec + (t.timerStartedAt ? Math.max(0, Math.floor((now - t.timerStartedAt) / 1000)) : 0);
}

function stopped(t: Task, now: number): Task {
  return t.timerStartedAt ? { ...t, timeSpentSec: elapsedSec(t, now), timerStartedAt: null } : t;
}

export function startTimer(s: AppState, id: string, now = Date.now()): AppState {
  const task = byId(s.tasks, id);
  if (!task) throw new Error("Task not found");
  if (task.completedAt) throw new Error("Cannot time a completed task");
  // One timer at a time: starting one pauses any other.
  return {
    ...s,
    tasks: s.tasks.map((t) => (t.id === id ? { ...t, timerStartedAt: t.timerStartedAt ?? now } : stopped(t, now))),
  };
}

export function pauseTimer(s: AppState, id: string, now = Date.now()): AppState {
  if (!byId(s.tasks, id)) throw new Error("Task not found");
  return { ...s, tasks: s.tasks.map((t) => (t.id === id ? stopped(t, now) : t)) };
}

/** Marking complete stops the timer automatically. */
export function completeTask(s: AppState, id: string, now = Date.now()): AppState {
  if (!byId(s.tasks, id)) throw new Error("Task not found");
  return {
    ...s,
    tasks: s.tasks.map((t) => (t.id === id ? { ...stopped(t, now), completedAt: now } : t)),
  };
}

export function uncompleteTask(s: AppState, id: string): AppState {
  return updateTask(s, id, { completedAt: null });
}

/** Manual edit of time spent (hours, minutes, seconds), e.g. after forgetting to check a task off. */
export function setTimeSpent(s: AppState, id: string, sec: number, now = Date.now()): AppState {
  if (!Number.isFinite(sec) || sec < 0) throw new Error("Time must be zero or more seconds");
  const task = byId(s.tasks, id);
  if (!task) throw new Error("Task not found");
  // If the timer is running, keep it running from now on top of the new base.
  return updateTask(s, id, {
    timeSpentSec: Math.floor(sec),
    timerStartedAt: task.timerStartedAt ? now : null,
  });
}

export function formatHMS(totalSec: number): string {
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const sec = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${h}:${pad(m)}:${pad(sec)}`;
}

/** Parses "1:05:09", "5:09" or "45" (seconds) into seconds; null if invalid. */
export function parseHMS(text: string): number | null {
  const parts = text.trim().split(":");
  if (parts.length < 1 || parts.length > 3 || parts.some((p) => !/^\d+$/.test(p))) return null;
  const nums = parts.map(Number);
  while (nums.length < 3) nums.unshift(0);
  const [h, m, s] = nums;
  if (m >= 60 || s >= 60) return null;
  return h * 3600 + m * 60 + s;
}

// ---------- selectors ----------

export const localDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const open = (t: Task) => !t.completedAt;
const sortTasks = (a: Task, b: Task) =>
  (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") ||
  (a.dueTime ?? "99:99").localeCompare(b.dueTime ?? "99:99") ||
  a.priority - b.priority ||
  a.order - b.order;

export function inboxTasks(s: AppState): Task[] {
  return s.tasks.filter((t) => open(t) && !t.parentId && t.projectId === INBOX_ID).sort((a, b) => b.createdAt - a.createdAt);
}

export function todayTasks(s: AppState, today: string): { overdue: Task[]; today: Task[] } {
  const live = visibleTasks(s).filter((t) => open(t) && !t.parentId && t.dueDate);
  return {
    overdue: live.filter((t) => t.dueDate! < today).sort(sortTasks),
    today: inTodayOrder(live.filter((t) => t.dueDate === today), today),
  };
}

/**
 * Today's list: tasks dragged into place today keep that order. The rest keep the usual sort (time,
 * then priority) and each goes right after the last placed task that sorts before it.
 */
function inTodayOrder(tasks: Task[], today: string): Task[] {
  const placed = tasks.filter((t) => t.todayOrder?.date === today).sort((a, b) => a.todayOrder!.order - b.todayOrder!.order);
  const rest = tasks.filter((t) => t.todayOrder?.date !== today).sort(sortTasks);
  // after[i + 1] holds the unplaced tasks that follow placed[i]; after[0] goes first.
  const after: Task[][] = placed.map(() => []).concat([[]]);
  for (const t of rest) {
    let j = -1;
    placed.forEach((p, i) => {
      if (sortTasks(p, t) <= 0) j = i;
    });
    after[j + 1].push(t);
  }
  return [...after[0], ...placed.flatMap((p, i) => [p, ...after[i + 1]])];
}

/** Tasks finished today that were on Today; they stay there, struck through, until tomorrow. */
export function doneToday(s: AppState, today: string, now = Date.now()): Task[] {
  return visibleTasks(s)
    .filter((t) => t.completedAt && !t.parentId && t.dueDate && t.dueDate <= today && localDate(new Date(t.completedAt)) === localDate(new Date(now)))
    .sort((a, b) => a.completedAt! - b.completedAt!);
}

/** Open tasks with a deadline in the next `days` days that are not already on Today. */
export function deadlinesSoon(s: AppState, today: string, days = 3): Task[] {
  const [y, m, d] = today.split("-").map(Number);
  const last = localDate(new Date(y, m - 1, d + days));
  return visibleTasks(s)
    .filter((t) => open(t) && !t.parentId && t.deadline && t.deadline >= today && t.deadline <= last && !(t.dueDate && t.dueDate <= today))
    .sort((a, b) => a.deadline!.localeCompare(b.deadline!) || a.priority - b.priority);
}

/** Open top-level tasks per project id, for sidebar counts. */
export function openCounts(s: AppState): Map<string, number> {
  const out = new Map<string, number>();
  for (const t of s.tasks) if (open(t) && !t.parentId) out.set(t.projectId, (out.get(t.projectId) ?? 0) + 1);
  return out;
}

/** Planned duration typed by hand: "90", "45m", "2h", "1h30m", "1.5h", "1:30". Null if invalid. */
export function parseDurationText(text: string): number | null {
  const t = text.trim().toLowerCase().replace(/\s+/g, "");
  if (!t) return null;
  let m = /^(\d+):(\d{1,2})$/.exec(t);
  if (m) return Number(m[1]) * 60 + Number(m[2]) || null;
  if (/^\d+$/.test(t)) return Number(t) || null;
  m = /^(?:(\d+(?:\.\d+)?)(?:h|hr|hrs|hours?))?(?:(\d+)(?:m|min|mins|minutes?))?$/.exec(t);
  if (!m || (!m[1] && !m[2])) return null;
  const min = Math.round(Number(m[1] ?? 0) * 60) + Number(m[2] ?? 0);
  return min > 0 ? min : null;
}

export function subtasksOf(s: AppState, parentId: string, sort: TaskSort = "manual"): Task[] {
  return sortTasksBy(s.tasks.filter((t) => t.parentId === parentId), sort);
}

export function projectTree(s: AppState): { project: Project; children: Project[] }[] {
  const live = s.projects.filter((p) => !p.archived && p.id !== INBOX_ID);
  return live
    .filter((p) => !p.parentId)
    .sort((a, b) => a.order - b.order)
    .map((project) => ({
      project,
      children: live.filter((c) => c.parentId === project.id).sort((a, b) => a.order - b.order),
    }));
}

/** Project views use the manual (drag and drop) order. */
/** A project's open top-level tasks, split into the top list and each section, each sorted by `sort`. */
export function projectTasks(s: AppState, projectId: string, sort: TaskSort = "manual") {
  const tasks = sortTasksBy(
    s.tasks.filter((t) => open(t) && !t.parentId && t.projectId === projectId),
    sort,
  );
  const sections = s.sections.filter((x) => x.projectId === projectId).sort((a, b) => a.order - b.order);
  return {
    unsectioned: tasks.filter((t) => !t.sectionId),
    sections: sections.map((section) => ({ section, tasks: tasks.filter((t) => t.sectionId === section.id) })),
  };
}
