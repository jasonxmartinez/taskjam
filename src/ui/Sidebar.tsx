import { ChartNoAxesColumn, Calendar, Download, Inbox, PanelLeft, Plus, Settings as SettingsIcon, Sun } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { openCounts, placeTask, projectTree } from "../model/db";
import { INBOX_ID } from "../model/types";
import type { AppUpdate } from "../platform";
import { useStore } from "../store";
import { ICON } from "./common";
import { useProjectActions } from "./projectActions";
import { ProjectSidebar, TASK_MIME } from "./ProjectSidebar";

export type View =
  | { kind: "inbox" }
  | { kind: "today" }
  | { kind: "calendar" }
  | { kind: "stats" }
  | { kind: "projects" }
  | { kind: "project"; id: string }
  /** The blank New project page; `back` is where Cancel and Escape return to. */
  | { kind: "newProject"; parentId: string | null; back: View };
type NavKind = "inbox" | "today" | "calendar" | "stats";

export interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
  /** False below 1000px, where the rail is fixed and the expand button hides. */
  canToggle: boolean;
  /** Leave room for the Mac window buttons, which sit inside the sidebar. */
  macWindow: boolean;
  view: View;
  onView: (view: View) => void;
  counts: { inbox: number; today: number };
  onAddTask: () => void;
  settingsOpen: boolean;
  onSettings: () => void;
  update: AppUpdate | null;
  installing: boolean;
  onInstall: () => void;
}

const NAV: { kind: NavKind; label: string; icon: (size: number) => ReactNode }[] = [
  { kind: "inbox", label: "Inbox", icon: (size) => <Inbox {...ICON} size={size} /> },
  { kind: "today", label: "Today", icon: (size) => <Sun {...ICON} size={size} /> },
  { kind: "calendar", label: "Calendar", icon: (size) => <Calendar {...ICON} size={size} /> },
  { kind: "stats", label: "Stats", icon: (size) => <ChartNoAxesColumn {...ICON} size={size} /> },
];

const tasksLabel = (n: number) => `${n} ${n === 1 ? "task" : "tasks"}`;

export function Sidebar(props: SidebarProps) {
  return (
    <aside
      aria-label="Main"
      className={`flex shrink-0 flex-col overflow-hidden transition-[width] duration-150 ease-out motion-reduce:transition-none ${props.collapsed ? "w-[88px] items-center pb-3 pt-4" : "w-60 px-3 pb-3 pt-4"}`}
    >
      {props.collapsed ? <Rail {...props} /> : <Expanded {...props} />}
    </aside>
  );
}

/** Highlight and drop handling for moving a dragged task onto Inbox or a project. */
function useTaskDrop(onOver?: (el: HTMLElement | null, id: string | null) => void) {
  const { apply } = useStore();
  const [over, setOver] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!error) return;
    const id = setTimeout(() => setError(null), 4000);
    return () => clearTimeout(id);
  }, [error]);
  const props = (projectId: string) => ({
    onDragOver: (e: React.DragEvent<HTMLElement>) => {
      if (!e.dataTransfer.types.includes(TASK_MIME)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      if (over !== projectId) {
        setOver(projectId);
        onOver?.(e.currentTarget, projectId);
      }
    },
    onDragLeave: (e: React.DragEvent<HTMLElement>) => {
      if (e.currentTarget.contains(e.relatedTarget as Node)) return;
      setOver((o) => (o === projectId ? null : o));
      onOver?.(null, null);
    },
    onDrop: (e: React.DragEvent<HTMLElement>) => {
      e.preventDefault();
      setOver(null);
      onOver?.(null, null);
      const id = e.dataTransfer.getData(TASK_MIME);
      if (id) setError(apply((s) => placeTask(s, id, { projectId, sectionId: null, index: Number.MAX_SAFE_INTEGER })));
    },
  });
  return { over, error, props };
}

function Expanded({ macWindow, collapsed, onToggle, view, onView, counts, onAddTask, settingsOpen, onSettings, update, installing, onInstall }: SidebarProps) {
  const drop = useTaskDrop();
  const item = (active: boolean) =>
    `flex h-[34px] w-full items-center gap-2.5 rounded-[10px] px-3 text-left ${active ? "bg-[var(--nav-active)] font-medium shadow-raised" : "hover:bg-surface-hover"}`;
  const count = (kind: NavKind) => (kind === "inbox" ? counts.inbox : kind === "today" ? counts.today : 0);

  return (
    <>
      <div data-tauri-drag-region className={`mb-3 flex h-8 shrink-0 items-center justify-end ${macWindow ? "pl-[76px]" : ""}`}>
        <button
          type="button"
          className="flex h-8 w-8 items-center justify-center rounded-[10px] text-ink-muted hover:bg-surface-hover hover:text-ink"
          aria-label="Collapse sidebar"
          aria-expanded={!collapsed}
          title="Collapse sidebar"
          onClick={onToggle}
        >
          <PanelLeft {...ICON} size={17} />
        </button>
      </div>
      <button className="tj-btn tj-btn-primary mb-3 w-full shrink-0" onClick={onAddTask}>
        <Plus {...ICON} />
        Add task
        <span className="text-xs opacity-65">Q</span>
      </button>
      <nav className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto" aria-label="Views and projects">
        {NAV.map(({ kind, label, icon }) => {
          const active = view.kind === kind;
          const button = (
            <button key={kind} className={item(active)} aria-current={active ? "page" : undefined} onClick={() => onView({ kind } as View)}>
              {icon(16)}
              <span>{label}</span>
              <span className="ml-auto text-xs font-normal text-ink-muted">{count(kind) || ""}</span>
            </button>
          );
          if (kind !== "inbox") return button;
          return (
            <div key={kind} className={`rounded-[10px] ${drop.over === INBOX_ID ? "bg-accent-soft ring-1 ring-accent" : ""}`} {...drop.props(INBOX_ID)}>
              {button}
            </div>
          );
        })}
        {drop.error && <div className="px-3 text-xs text-danger">{drop.error}</div>}
        <ProjectSidebar activeId={view.kind === "project" ? view.id : null} onSelect={(id) => onView({ kind: "project", id })} itemClass={item} allActive={view.kind === "projects"} onAll={() => onView({ kind: "projects" })} />
      </nav>
      {update && (
        <div className="mt-2 shrink-0 rounded-[10px] bg-accent-soft p-3 text-sm">
          <div className="font-medium">Update available</div>
          <div className="mb-2 text-xs text-ink-muted">Version {update.version}. Todojam restarts after updating.</div>
          <button className="tj-btn tj-btn-primary tj-btn-sm w-full" disabled={installing} onClick={onInstall}>
            {installing ? "Updating…" : "Update now"}
          </button>
        </div>
      )}
      <button className={`${item(settingsOpen)} mt-2 shrink-0`} onClick={onSettings}>
        <SettingsIcon {...ICON} />
        Settings
      </button>
    </>
  );
}

type Tip = { label: string; sub?: string; top: number; left: number; error?: boolean };

/** The collapsed 88px rail: icons, project dots, tooltips on hover or keyboard focus. */
function Rail({ macWindow, collapsed, onToggle, canToggle, view, onView, counts, onAddTask, settingsOpen, onSettings, update, installing, onInstall }: SidebarProps) {
  const { state } = useStore();
  const actions = useProjectActions();
  const tree = projectTree(state);
  const projectCounts = openCounts(state);
  const [tip, setTip] = useState<Tip | null>(null);
  const tipFor = useRef(new Map<string, { label: string; sub?: string }>());

  const place = (el: HTMLElement, label: string, sub?: string, error = false) => {
    const r = el.getBoundingClientRect();
    setTip({ label, sub, top: r.top + r.height / 2, left: r.right + 14, error });
  };
  const drop = useTaskDrop((el, id) => {
    if (!el || !id) return setTip(null);
    const t = tipFor.current.get(id);
    if (t) place(el, t.label, t.sub);
  });
  useEffect(() => {
    if (drop.error) setTip((t) => (t ? { ...t, label: drop.error!, sub: undefined, error: true } : t));
  }, [drop.error]);

  /** Hover, or focus from the keyboard (not a click), shows the tooltip. */
  const tipProps = (label: string, sub?: string) => ({
    onMouseEnter: (e: React.MouseEvent<HTMLElement>) => place(e.currentTarget, label, sub),
    onMouseLeave: () => setTip(null),
    onFocus: (e: React.FocusEvent<HTMLElement>) => {
      if (e.currentTarget.matches(":focus-visible")) place(e.currentTarget, label, sub);
    },
    onBlur: () => setTip(null),
  });

  const cell = (active: boolean, over = false) =>
    `relative flex h-[38px] w-11 shrink-0 items-center justify-center rounded-[10px] ${over ? "bg-accent-soft ring-1 ring-accent" : active ? "bg-[var(--nav-active)] shadow-raised" : "hover:bg-surface-hover"}`;

  const projectDot = (id: string, name: string, color: string, label: string, child: boolean) => {
    const n = projectCounts.get(id) ?? 0;
    const sub = tasksLabel(n);
    tipFor.current.set(id, { label, sub });
    const active = view.kind === "project" && view.id === id;
    return (
      <button
        key={id}
        type="button"
        aria-label={`${label}, ${sub}`}
        aria-current={active ? "page" : undefined}
        className={cell(active, drop.over === id)}
        onClick={() => onView({ kind: "project", id })}
        {...tipProps(label, sub)}
        {...drop.props(id)}
      >
        <span aria-hidden className="block rounded-full" style={{ width: child ? 8 : 12, height: child ? 8 : 12, background: color }} />
        <span className="sr-only">{name}</span>
      </button>
    );
  };

  tipFor.current.set(INBOX_ID, { label: "Inbox", sub: tasksLabel(counts.inbox) });

  return (
    <>
      {macWindow && <div data-tauri-drag-region className="mb-2 h-8 w-full shrink-0" />}
      {canToggle && (
        <button
          type="button"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] text-ink-muted hover:bg-surface-hover hover:text-ink"
          aria-label="Expand sidebar"
          aria-expanded={!collapsed}
          onClick={onToggle}
          {...tipProps("Expand sidebar")}
        >
          <PanelLeft {...ICON} size={17} />
        </button>
      )}
      <button
        type="button"
        aria-label="Add task"
        aria-keyshortcuts="Q"
        className="mb-2.5 mt-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-accent text-accent-ink"
        onClick={onAddTask}
        {...tipProps("Add task", "Q")}
      >
        <Plus {...ICON} size={18} />
      </button>
      <nav className="flex min-h-0 w-full flex-1 flex-col items-center gap-0.5" aria-label="Views and projects">
        {NAV.map(({ kind, label, icon }) => {
          const active = view.kind === kind;
          const n = kind === "inbox" ? counts.inbox : kind === "today" ? counts.today : 0;
          const sub = kind === "inbox" || kind === "today" ? tasksLabel(n) : undefined;
          return (
            <button
              key={kind}
              type="button"
              aria-label={sub ? `${label}, ${sub}` : label}
              aria-current={active ? "page" : undefined}
              className={cell(active, kind === "inbox" && drop.over === INBOX_ID)}
              onClick={() => onView({ kind } as View)}
              {...tipProps(label, sub)}
              {...(kind === "inbox" ? drop.props(INBOX_ID) : {})}
            >
              {icon(18)}
              {kind === "inbox" && n > 0 && (
                <span aria-hidden className="absolute right-0.5 top-0.5 h-[15px] min-w-[15px] rounded-full bg-accent px-1 text-[10px] font-medium leading-[15px] text-accent-ink">
                  {n}
                </span>
              )}
            </button>
          );
        })}
        <div aria-hidden className="my-2.5 h-px w-7 shrink-0 bg-line" />
        <div className="flex min-h-0 w-full flex-1 flex-col items-center gap-0.5 overflow-y-auto overflow-x-hidden" onScroll={() => setTip(null)}>
          {tree.map(({ project, children }) => [
            projectDot(project.id, project.name, project.color, project.name, false),
            ...children.map((c) => projectDot(c.id, c.name, c.color, `${project.name} › ${c.name}`, true)),
          ])}
          <button
            type="button"
            aria-label="New project"
            aria-current={view.kind === "newProject" ? "page" : undefined}
            className={`flex h-[34px] w-11 shrink-0 items-center justify-center rounded-[10px] ${view.kind === "newProject" ? "bg-[var(--nav-active)] text-ink shadow-raised" : "text-ink-muted hover:bg-surface-hover hover:text-ink"}`}
            onClick={() => {
              setTip(null);
              actions.newProject();
            }}
            {...tipProps("New project")}
          >
            <Plus {...ICON} size={15} />
          </button>
        </div>
      </nav>
      {update && (
        <button
          type="button"
          aria-label={`Update to version ${update.version}`}
          disabled={installing}
          className="mt-2 flex h-[38px] w-11 shrink-0 items-center justify-center rounded-[10px] bg-accent-soft disabled:opacity-50"
          onClick={onInstall}
          {...tipProps(installing ? "Updating…" : "Update available", installing ? undefined : `Version ${update.version}, restarts Todojam`)}
        >
          <Download {...ICON} size={18} />
        </button>
      )}
      <button type="button" aria-label="Settings" className={`${cell(settingsOpen)} mt-2`} onClick={onSettings} {...tipProps("Settings")}>
        <SettingsIcon {...ICON} size={18} />
      </button>
      {tip && (
        <div
          role="tooltip"
          className={`pointer-events-none fixed z-50 flex -translate-y-1/2 items-center gap-2.5 whitespace-nowrap rounded-[10px] px-3 py-[7px] text-[13px] font-medium leading-[18px] shadow-overlay ${tip.error ? "bg-danger text-surface" : "bg-ink text-surface"}`}
          style={{ top: tip.top, left: tip.left }}
        >
          {tip.label}
          {tip.sub && <span className="font-normal opacity-70">{tip.sub}</span>}
        </div>
      )}
    </>
  );
}
