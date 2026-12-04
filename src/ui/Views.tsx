import { Check, ChevronDown, Ellipsis } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { addSection, deadlinesSoon, hiddenProjectIds, doneToday, inboxTasks, localDate, placeTask, projectTasks, renameProject, setProjectColor, setProjectDescription, setProjectSort, todayTasks, updateTask } from "../model/db";
import { INBOX_ID, PROJECT_DESCRIPTION_MAX, TASK_SORTS, type Priority, type Project, type Task, type TaskSort } from "../model/types";
import { useStore } from "../store";
import { ColorPicker } from "./ColorPicker";
import { Backdrop, Dot, GroupHeader, ICON, ViewTitle } from "./common";
import { longDate } from "./format";
import { TASK_MIME } from "./ProjectSidebar";
import { ProjectMenu } from "./ProjectMenu";
import { useProjectActions } from "./projectActions";
import { InlineAddTask } from "./InlineAddTask";
import { TaskRow, type RowContext } from "./TaskRow";

/** How a task detail opens: plain, with Move to showing, or with the Due field open. */
export type OpenMode = "move" | "due" | undefined;
export type OnOpen = (id: string, mode?: OpenMode) => void;

/** Where a dragged task lands in a project view. */
type Target = { projectId: string; sectionId: string | null };
type DropAt = { key: string; index: number } | null;
const keyOf = (t: Target) => `${t.projectId}:${t.sectionId ?? ""}`;

/**
 * A task list. Rows can always be dragged (onto a project in the sidebar, for example);
 * with `target`, the list also accepts drops and shows where the task will land.
 * Under any Sort by other than Manual, a drop can only move a task here from another list:
 * it lands where the sort puts it, so no line is shown.
 */
function List({
  tasks,
  onOpen,
  context,
  empty,
  selected,
  onHover,
  target,
  dropAt,
  setDropAt,
  sort = "manual",
}: {
  tasks: Task[];
  onOpen: OnOpen;
  context: RowContext;
  empty?: string;
  selected?: string | null;
  onHover?: (id: string) => void;
  target?: Target;
  dropAt?: DropAt;
  setDropAt?: (d: DropAt) => void;
  sort?: TaskSort;
}) {
  const { apply } = useStore();
  const [dragging, setDragging] = useState<string | null>(null);
  const manual = sort === "manual";
  const key = target ? keyOf(target) : "";
  const dropIndex = target && dropAt?.key === key ? dropAt.index : -1;
  const showAt = manual ? dropIndex : -1;
  const accepts = (e: React.DragEvent) => !!target && e.dataTransfer.types.includes(TASK_MIME);
  const over = (e: React.DragEvent, index: number) => {
    if (!accepts(e)) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "move";
    if (dropAt?.key !== key || dropAt.index !== index) setDropAt?.({ key, index });
  };
  const dropped = (e: React.DragEvent) => {
    if (!accepts(e)) return;
    e.preventDefault();
    e.stopPropagation();
    const id = e.dataTransfer.getData(TASK_MIME);
    const index = showAt >= 0 ? showAt : tasks.length;
    setDropAt?.(null);
    if (!id || !target) return;
    // Indexes count the list as shown, including the dragged task itself.
    const from = tasks.findIndex((t) => t.id === id);
    // Sorted lists can't be reordered by hand: a drop only moves a task in from elsewhere.
    if (!manual && from >= 0) return;
    apply((s) => placeTask(s, id, { ...target, index: from >= 0 && from < index ? index - 1 : index }));
  };
  const line = <div className="h-0.5 rounded bg-accent" />;

  if (!tasks.length && !target) return empty ? <div className="py-3 text-sm text-ink-muted">{empty}</div> : null;
  return (
    <div onDragOver={(e) => over(e, tasks.length)} onDrop={dropped} className={target && dropAt ? "min-h-8 pb-1" : ""}>
      {tasks.map((t, i) => (
        <div
          key={t.id}
          draggable={!t.completedAt}
          onDragStart={(e) => {
            e.dataTransfer.setData(TASK_MIME, t.id);
            e.dataTransfer.effectAllowed = "move";
            setDragging(t.id);
          }}
          onDragEnd={() => {
            setDragging(null);
            setDropAt?.(null);
          }}
          onDragOver={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            over(e, e.clientY - r.top < r.height / 2 ? i : i + 1);
          }}
          className={dragging === t.id ? "opacity-40" : ""}
        >
          {showAt === i && line}
          <TaskRow task={t} onOpen={(id) => onOpen(id)} context={context} selected={selected === t.id} onHover={onHover} sort={sort} />
        </div>
      ))}
      {showAt === tasks.length && line}
      {!tasks.length && empty && dropIndex < 0 && <div className="py-2 text-sm text-ink-muted">{empty}</div>}
    </div>
  );
}

const isTyping = (e: KeyboardEvent) => {
  const el = e.target as HTMLElement;
  return !!el.closest("input, textarea, select, [contenteditable]") || e.metaKey || e.ctrlKey || e.altKey;
};

export function InboxView({ onOpen, paused }: { onOpen: OnOpen; paused: boolean }) {
  const { state, apply } = useStore();
  const tasks = inboxTasks(state);
  const [selected, setSelected] = useState<string | null>(null);
  const current = tasks.find((t) => t.id === selected)?.id ?? tasks[0]?.id ?? null;

  // Triage keys: arrows pick a task, M moves it, T schedules it, 1 to 4 set priority.
  useEffect(() => {
    if (paused) return;
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e) || !current) return;
      const k = e.key.toLowerCase();
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const i = tasks.findIndex((t) => t.id === current);
        const next = tasks[Math.max(0, Math.min(tasks.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))];
        setSelected(next.id);
      } else if (k === "m") {
        e.preventDefault();
        onOpen(current, "move");
      } else if (k === "t") {
        e.preventDefault();
        onOpen(current, "due");
      } else if (/^[1-4]$/.test(e.key)) {
        e.preventDefault();
        apply((s) => updateTask(s, current, { priority: Number(e.key) as Priority }));
      } else if (e.key === "Enter") {
        e.preventDefault();
        onOpen(current);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [paused, current, tasks, onOpen, apply]);

  return (
    <>
      <ViewTitle title="Inbox" subtitle={tasks.length ? `${tasks.length} task${tasks.length === 1 ? "" : "s"} to sort, newest first` : "Nothing to sort"} />
      <div className="mt-5">
        <List tasks={tasks} onOpen={onOpen} context="inbox" selected={selected ? current : null} onHover={setSelected} empty="Inbox zero. Press Q to capture something." />
      </div>
      <InlineAddTask slot="inbox" defaults={{ projectId: INBOX_ID }} />
      {tasks.length > 0 && (
        <div className="mt-8 flex flex-wrap gap-4 text-xs text-ink-muted">
          <span>
            <kbd className="tj-kbd">M</kbd> Move
          </span>
          <span>
            <kbd className="tj-kbd">T</kbd> Schedule
          </span>
          <span>
            <kbd className="tj-kbd">1</kbd> to <kbd className="tj-kbd">4</kbd> Priority
          </span>
          <span>
            <kbd className="tj-kbd">↑</kbd> <kbd className="tj-kbd">↓</kbd> Select
          </span>
        </div>
      )}
    </>
  );
}

export function TodayView({ onOpen }: { onOpen: OnOpen }) {
  const { state, apply } = useStore();
  const today = localDate(new Date());
  const { overdue, today: due } = todayTasks(state, today);
  const finished = doneToday(state, today);
  const soon = deadlinesSoon(state, today);
  const todays = [...due, ...finished];
  return (
    <>
      <ViewTitle title="Today" subtitle={longDate(today)} />
      {overdue.length > 0 && (
        <>
          <GroupHeader
            action={
              <button
                className="tj-btn tj-btn-secondary tj-btn-sm"
                onClick={() => apply((s) => {
                  const ids = new Set(overdue.map((t) => t.id));
                  return { ...s, tasks: s.tasks.map((t) => (ids.has(t.id) ? { ...t, dueDate: today } : t)) };
                })}
              >
                Reschedule all to today
              </button>
            }
          >
            Overdue
          </GroupHeader>
          <List tasks={overdue} onOpen={onOpen} context="today" />
        </>
      )}
      <GroupHeader>Today</GroupHeader>
      <List tasks={todays} onOpen={onOpen} context="today" empty="Nothing due today." />
      <InlineAddTask slot="today" defaults={{ projectId: INBOX_ID, dueDate: today }} />
      {soon.length > 0 && (
        <>
          <GroupHeader>Deadlines soon</GroupHeader>
          <List tasks={soon} onOpen={onOpen} context="deadlines" />
        </>
      )}
    </>
  );
}

function ProjectTitle({ projectId }: { projectId: string }) {
  const { state, apply } = useStore();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [menu, setMenu] = useState<null | "menu" | "color">(null);
  const actions = useProjectActions();
  const [error, setError] = useState<string | null>(null);
  const project = state.projects.find((p) => p.id === projectId)!;
  const parent = project.parentId ? state.projects.find((p) => p.id === project.parentId) : null;
  const archived = hiddenProjectIds(state).has(projectId);
  const startRename = () => {
    setDraft(project.name);
    setEditing(true);
    setMenu(null);
  };
  const save = () => {
    setEditing(false);
    if (draft.trim() && draft.trim() !== project.name) setError(apply((s) => renameProject(s, projectId, draft)));
  };
  return (
    <div className="relative">
      {parent && <div className="text-xs text-ink-muted">{parent.name}</div>}
      <div className="flex items-center gap-3">
        <button className="rounded-full p-1 hover:bg-surface-hover" title="Change color" aria-label="Change project color" onClick={() => setMenu(menu === "color" ? null : "color")}>
          <Dot color={project.color} size={12} />
        </button>
        {editing ? (
          <input
            autoFocus
            aria-label="Project name"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onFocus={(e) => e.currentTarget.select()}
            onBlur={save}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape") {
                setDraft(project.name);
                setEditing(false);
              }
            }}
            className="tj-display min-w-0 flex-1 rounded-md border border-line-strong bg-surface px-2"
          />
        ) : (
          <h1 className="tj-display m-0 min-w-0 truncate">
            <button className="rounded-md px-1 text-left hover:bg-surface-hover" title="Click to rename" onClick={startRename}>
              {project.name}
            </button>
          </h1>
        )}
        {!archived && <button
          aria-label="Project options"
          aria-expanded={menu === "menu"}
          onClick={() => setMenu(menu === "menu" ? null : "menu")}
          className="ml-auto flex h-8 w-8 items-center justify-center rounded-md text-ink-muted hover:bg-surface-hover"
        >
          <Ellipsis {...ICON} />
        </button>}
      </div>
      <ProjectDescription key={projectId} project={project} />
      {error && <div className="text-xs text-danger">{error}</div>}
      {menu === "menu" && (
        <ProjectMenu project={project} className="right-0 top-full mt-1" onClose={() => setMenu(null)} onRename={startRename} onNewSubproject={() => actions.newProject(projectId)} />
      )}
      {menu === "color" && (
        <>
          <Backdrop onClose={() => setMenu(null)} />
          <div className="tj-pop tj-anim-pop absolute left-0 top-full z-40 mt-1 p-2">
            <div className="px-2 py-1">
              <ColorPicker
                value={project.color}
                onChange={(c) => {
                  apply((s) => setProjectColor(s, projectId, c));
                  setMenu(null);
                }}
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/**
 * The optional short text under a project's name, lined up with the name. Click to edit in place:
 * Enter or clicking away saves, Escape cancels. Empty shows "Add a description".
 */
function ProjectDescription({ project }: { project: Project }) {
  const { apply } = useStore();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLTextAreaElement>(null);
  const saved = project.description ?? "";
  const cancelled = useRef(false);

  // Grow the field with its text so long descriptions wrap instead of scrolling.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [editing, draft]);

  const start = () => {
    setDraft(saved);
    setError(null);
    cancelled.current = false;
    setEditing(true);
  };
  const save = () => {
    setEditing(false);
    if (cancelled.current) return;
    if (draft.trim() !== saved) setError(apply((s) => setProjectDescription(s, project.id, draft)));
  };

  // Lined up with the name: 20px color dot button + 12px gap, then the name button's 4px padding.
  if (editing)
    return (
      <textarea
        ref={ref}
        autoFocus
        rows={1}
        aria-label="Project description"
        placeholder="Add a description"
        value={draft}
        maxLength={PROJECT_DESCRIPTION_MAX}
        onChange={(e) => setDraft(e.target.value.replace(/\n/g, " "))}
        onFocus={(e) => e.currentTarget.setSelectionRange(e.currentTarget.value.length, e.currentTarget.value.length)}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.currentTarget.blur();
          }
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            cancelled.current = true;
            e.currentTarget.blur();
          }
        }}
        className="ml-8 mt-1.5 block w-[calc(100%-2rem)] resize-none overflow-hidden rounded-md border border-line-strong bg-surface px-[3px] text-sm text-ink-muted"
      />
    );
  return (
    <>
      <button
        title="Click to edit the description"
        onClick={start}
        className="ml-8 mt-1.5 block max-w-[calc(100%-2rem)] rounded-md border border-transparent px-[3px] text-left text-sm text-ink-muted [overflow-wrap:anywhere] hover:bg-surface-hover"
      >
        {saved || "Add a description"}
      </button>
      {error && <div className="ml-9 text-xs text-danger">{error}</div>}
    </>
  );
}

/**
 * "Sort by: Manual" under the project description. Opens a small menu of task orders; the choice is
 * saved on the project. Arrow keys move through the menu, Escape closes it and returns to the pill.
 */
function SortPill({ project }: { project: Project }) {
  const { apply } = useStore();
  const [open, setOpen] = useState(false);
  const pill = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const current: TaskSort = project.sort ?? "manual";
  const label = TASK_SORTS.find((o) => o.value === current)!.label;

  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) pill.current?.focus();
  };
  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        e.preventDefault();
        close();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open]);

  const onMenuKey = (e: React.KeyboardEvent) => {
    const items = [...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [])];
    const i = items.indexOf(document.activeElement as HTMLElement);
    const go = (n: number) => {
      e.preventDefault();
      items[(n + items.length) % items.length]?.focus();
    };
    if (e.key === "ArrowDown") go(i + 1);
    else if (e.key === "ArrowUp") go(i - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(items.length - 1);
    else if (e.key === "Tab") close(false);
  };

  // Lined up with the description and the name: 20px color dot button + 12px gap.
  return (
    <div className="relative ml-8 mt-2">
      <button
        ref={pill}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Sort tasks: ${label}`}
        onClick={() => setOpen(!open)}
        className={`inline-flex h-[26px] items-center gap-1 rounded-full border border-line pl-2.5 pr-2 text-xs font-medium text-ink hover:bg-surface-hover ${open ? "bg-surface-hover" : ""}`}
      >
        <span className="font-normal text-ink-muted">Sort by:</span>
        {label}
        <ChevronDown size={14} strokeWidth={1.75} aria-hidden className="text-ink-muted" />
      </button>
      {open && (
        <>
          <Backdrop onClose={() => close(false)} />
          <div ref={menu} role="menu" aria-label="Sort tasks" onKeyDown={onMenuKey} className="tj-pop tj-anim-pop absolute left-0 top-full z-40 mt-1.5 w-[200px] p-1.5" style={{ transformOrigin: "top left" }}>
            {TASK_SORTS.map((o) => (
              <button
                key={o.value}
                type="button"
                role="menuitemradio"
                aria-checked={o.value === current}
                tabIndex={-1}
                onClick={() => {
                  apply((s) => setProjectSort(s, project.id, o.value));
                  close();
                }}
                className="flex h-[34px] w-full items-center gap-2.5 rounded-md px-2.5 text-left text-[13px] hover:bg-surface-hover focus-visible:bg-surface-hover"
              >
                <span className="flex w-3.5 justify-center">{o.value === current && <Check size={14} strokeWidth={1.75} aria-hidden />}</span>
                {o.label}
              </button>
            ))}
            <div className="mt-1 border-t border-line px-2.5 pb-1 pt-2 text-[11px] leading-[15px] text-ink-muted">Only tasks sort. Sections keep your order.</div>
          </div>
        </>
      )}
    </div>
  );
}

/** Shown on an archived project opened from All projects. */
function ArchivedNote({ projectId }: { projectId: string }) {
  const { state } = useStore();
  const actions = useProjectActions();
  const project = state.projects.find((p) => p.id === projectId)!;
  const parent = project.parentId ? state.projects.find((p) => p.id === project.parentId) : null;
  const viaParent = !project.archived && parent?.archived;
  return (
    <div role="note" className="mt-4 flex flex-wrap items-center gap-3 rounded-[10px] border border-line bg-surface-sidebar px-4 py-3 text-sm">
      <span className="min-w-0 flex-1">
        {viaParent ? `Archived with ${parent!.name}.` : "This project is archived."} It stays out of the sidebar, Today, Calendar and reminders.
      </span>
      <button className="tj-btn tj-btn-secondary tj-btn-sm" onClick={() => actions.restore(viaParent ? parent!.id : projectId)}>
        Restore
      </button>
      {!viaParent && (
        <button className="tj-btn tj-btn-sm text-danger" onClick={() => actions.askDelete(projectId)}>
          Delete…
        </button>
      )}
    </div>
  );
}

export function ProjectView({ projectId, onOpen }: { projectId: string; onOpen: OnOpen }) {
  const { state, apply } = useStore();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [dropAt, setDropAt] = useState<DropAt>(null);
  const project = state.projects.find((p) => p.id === projectId);
  if (!project) return null;
  const sort = project.sort ?? "manual";
  const { unsectioned, sections } = projectTasks(state, projectId, sort);
  const subprojects = state.projects.filter((p) => p.parentId === projectId && !p.archived).sort((a, b) => a.order - b.order);
  const dnd = { dropAt, setDropAt, onOpen, sort, context: "project" as const };
  // Tasks outside any section get their own heading once there are other groups to tell them from.
  const grouped = sections.length > 0 || subprojects.length > 0;

  return (
    <div onDragEnd={() => setDropAt(null)}>
      <ProjectTitle key={projectId} projectId={projectId} />
      <SortPill project={project} />
      {hiddenProjectIds(state).has(projectId) && <ArchivedNote projectId={projectId} />}
      <div className={grouped ? "" : "mt-3"}>
        {grouped && (
          <div className="mt-3 flex min-h-7 items-center">
            <h2 className="tj-label m-0">
              Unorganized <span className="ml-1.5 font-normal">{unsectioned.length}</span>
            </h2>
          </div>
        )}
        <List tasks={unsectioned} target={{ projectId, sectionId: null }} {...dnd} />
        <InlineAddTask slot={`${projectId}:`} defaults={{ projectId }} />
      </div>
      {sections.map(({ section, tasks }) => (
        <div key={section.id}>
          <GroupHeader>
            {section.name} <span className="ml-1.5 font-normal">{tasks.length}</span>
          </GroupHeader>
          <List tasks={tasks} target={{ projectId, sectionId: section.id }} {...dnd} />
          <InlineAddTask slot={`${projectId}:${section.id}`} defaults={{ projectId, sectionId: section.id }} />
        </div>
      ))}
      {subprojects.map((sp) => {
        const { unsectioned: u, sections: ss } = projectTasks(state, sp.id, sort);
        return (
          <div key={sp.id}>
            <h2 className="tj-title mt-7 mb-0 flex items-center gap-2.5">
              <Dot color={sp.color} />
              {sp.name}
            </h2>
            <List tasks={u} target={{ projectId: sp.id, sectionId: null }} {...dnd} />
            <InlineAddTask slot={`${sp.id}:`} defaults={{ projectId: sp.id }} />
            {ss.map(({ section, tasks }) => (
              <div key={section.id}>
                <GroupHeader>
                  {section.name} <span className="ml-1.5 font-normal">{tasks.length}</span>
                </GroupHeader>
                <List tasks={tasks} target={{ projectId: sp.id, sectionId: section.id }} {...dnd} />
                <InlineAddTask slot={`${sp.id}:${section.id}`} defaults={{ projectId: sp.id, sectionId: section.id }} />
              </div>
            ))}
          </div>
        );
      })}
      <div className="mt-5 flex items-center gap-3">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Add section"
          aria-label="Add section"
          className="tj-input !w-60"
          onKeyDown={(e) => {
            if (e.key === "Enter" && name.trim()) {
              setError(apply((s) => addSection(s, { name, projectId }).state));
              setName("");
            }
          }}
        />
        {error && <span className="text-xs text-danger">{error}</span>}
      </div>
    </div>
  );
}
