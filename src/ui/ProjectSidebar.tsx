import { ChevronRight, Ellipsis, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { addProject, canNestProject, openCounts, placeProject, placeTask, projectTree, renameProject } from "../model/db";
import { DEFAULT_PROJECT_COLOR, type Project } from "../model/types";
import { useStore } from "../store";
import { ColorDot, ColorPicker } from "./ColorPicker";
import { ProjectMenu } from "./ProjectMenu";

export const TASK_MIME = "text/task";
const PROJECT_MIME = "text/project";

type Zone = "before" | "after" | "inside";
type Drop = { id: string; zone: Zone } | null;

/** Inline name field used for creating and renaming. */
export function NameField({ initial, placeholder, onDone }: { initial: string; placeholder: string; onDone: (name: string | null) => void }) {
  const [name, setName] = useState(initial);
  const done = useRef(false);
  const finish = (value: string | null) => {
    if (done.current) return;
    done.current = true;
    onDone(value);
  };
  return (
    <input
      autoFocus
      value={name}
      placeholder={placeholder}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setName(e.target.value)}
      onBlur={() => finish(name.trim() ? name : null)}
      onKeyDown={(e) => {
        if (e.key === "Escape") finish(null);
        if (e.key === "Enter") finish(name.trim() ? name : null);
      }}
      className="w-full min-w-0 rounded-md border border-line-strong bg-surface px-2 py-1 text-sm outline-none"
    />
  );
}

export function ProjectSidebar({
  activeId,
  onSelect,
  itemClass,
  createSignal = 0,
  allActive = false,
  onAll,
}: {
  activeId: string | null;
  onSelect: (id: string) => void;
  itemClass: (active: boolean) => string;
  /** Changing this opens the New project name field (used by the collapsed rail). */
  createSignal?: number;
  /** The All projects view is open. */
  allActive?: boolean;
  /** Opens All projects (the Projects heading). */
  onAll: () => void;
}) {
  const { state, apply } = useStore();
  const tree = projectTree(state);
  const counts = openCounts(state);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState<{ parentId: string | null; color: string } | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ id: string; top: number; left: number } | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [drop, setDrop] = useState<Drop>(null);
  const [taskOver, setTaskOver] = useState<string | null>(null);

  useEffect(() => {
    if (createSignal) setCreating({ parentId: null, color: DEFAULT_PROJECT_COLOR });
  }, [createSignal]);

  const run = (fn: Parameters<typeof apply>[0]) => setError(apply(fn));

  // ---- drag and drop ----
  const zoneFor = (e: React.DragEvent, p: Project): Zone | null => {
    if (!dragging || dragging === p.id) return null;
    const r = e.currentTarget.getBoundingClientRect();
    const y = (e.clientY - r.top) / r.height;
    // Top-level rows: middle third nests the dragged project inside (when allowed).
    if (!p.parentId && y > 0.3 && y < 0.7 && canNestProject(state, dragging, p.id)) return "inside";
    const zone: Zone = y < 0.5 ? "before" : "after";
    return canNestProject(state, dragging, p.parentId) ? zone : null;
  };

  const onRowDragOver = (e: React.DragEvent, p: Project) => {
    if (e.dataTransfer.types.includes(TASK_MIME)) {
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      setTaskOver(p.id);
      return;
    }
    if (!e.dataTransfer.types.includes(PROJECT_MIME)) return;
    const zone = zoneFor(e, p);
    if (!zone) return setDrop(null);
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (drop?.id !== p.id || drop.zone !== zone) setDrop({ id: p.id, zone });
  };

  const onRowDrop = (e: React.DragEvent, p: Project) => {
    e.preventDefault();
    const taskId = e.dataTransfer.getData(TASK_MIME);
    setTaskOver(null);
    if (taskId) {
      run((s) => placeTask(s, taskId, { projectId: p.id, sectionId: null, index: Number.MAX_SAFE_INTEGER }));
      return;
    }
    const id = e.dataTransfer.getData(PROJECT_MIME) || dragging;
    const zone = drop?.id === p.id ? drop.zone : null;
    endDrag();
    if (!id || !zone) return;
    if (zone === "inside") {
      run((s) => placeProject(s, id, { parentId: p.id, index: Number.MAX_SAFE_INTEGER }));
      return;
    }
    run((s) => {
      const siblings = s.projects
        .filter((x) => x.parentId === p.parentId && !x.archived && x.id !== id && x.id !== "inbox")
        .sort((a, b) => a.order - b.order);
      const at = siblings.findIndex((x) => x.id === p.id);
      return placeProject(s, id, { parentId: p.parentId, index: at + (zone === "after" ? 1 : 0) });
    });
  };

  const endDrag = () => {
    setDragging(null);
    setDrop(null);
  };

  const indicator = (p: Project) =>
    drop?.id !== p.id
      ? taskOver === p.id
        ? "bg-accent-soft"
        : ""
      : drop.zone === "inside"
        ? "bg-accent-soft ring-1 ring-accent"
        : drop.zone === "before"
          ? "shadow-[inset_0_2px_0_var(--accent)]"
          : "shadow-[inset_0_-2px_0_var(--accent)]";

  // ---- rows ----
  const row = (p: Project, child: boolean) => {
    const active = activeId === p.id;
    return (
      <div
        key={p.id}
        className={`group relative flex items-center rounded-[10px] ${indicator(p)} ${dragging === p.id ? "opacity-40" : ""}`}
        draggable={renaming !== p.id}
        onDragStart={(e) => {
          e.dataTransfer.setData(PROJECT_MIME, p.id);
          e.dataTransfer.effectAllowed = "move";
          setDragging(p.id);
          setMenu(null);
        }}
        onDragEnd={endDrag}
        onDragOver={(e) => onRowDragOver(e, p)}
        onDragLeave={(e) => {
          if (e.currentTarget.contains(e.relatedTarget as Node)) return;
          if (drop?.id === p.id) setDrop(null);
          if (taskOver === p.id) setTaskOver(null);
        }}
        onDrop={(e) => onRowDrop(e, p)}
      >
        {renaming === p.id ? (
          <div className="flex w-full items-center gap-2 py-0.5 pl-3 pr-1" style={child ? { marginLeft: 16 } : undefined}>
            <ColorDot color={p.color} />
            <NameField
              initial={p.name}
              placeholder="Project name"
              onDone={(name) => {
                setRenaming(null);
                if (name) run((s) => renameProject(s, p.id, name));
              }}
            />
          </div>
        ) : (
          <button
            className={itemClass(active)}
            style={child ? { marginLeft: 16 } : undefined}
            onClick={() => onSelect(p.id)}
            onDoubleClick={() => setRenaming(p.id)}
            title="Double-click to rename. Drag to reorder."
            aria-current={active ? "page" : undefined}
          >
            <ColorDot color={p.color} className="!h-[9px] !w-[9px]" />
            <span className="min-w-0 truncate">{p.name}</span>
            <span className="ml-auto text-xs font-normal text-ink-muted group-hover:opacity-0 group-has-focus-visible:opacity-0">{counts.get(p.id) || ""}</span>
          </button>
        )}
        {renaming !== p.id && (
          <div className="absolute right-1.5 flex items-center opacity-0 group-hover:opacity-100 focus-within:opacity-100 group-has-focus-visible:opacity-100">
            {!child && (
              <button className="rounded p-0.5 text-ink-muted hover:text-ink" title="New subproject" aria-label={`New subproject in ${p.name}`} onClick={() => setCreating({ parentId: p.id, color: DEFAULT_PROJECT_COLOR })}>
                <Plus size={14} strokeWidth={1.75} aria-hidden />
              </button>
            )}
            <button className="rounded p-0.5 text-ink-muted hover:text-ink" title="Edit project" aria-label={`Edit ${p.name}`} onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                setMenu(menu?.id === p.id ? null : { id: p.id, top: Math.min(r.bottom + 6, window.innerHeight - 290), left: r.left - 6 });
              }}>
              <Ellipsis size={14} strokeWidth={1.75} aria-hidden />
            </button>
          </div>
        )}
        {menu?.id === p.id && (
          <ProjectMenu
            project={p}
            at={{ top: menu.top, left: menu.left }}
            onClose={() => setMenu(null)}
            onRename={() => setRenaming(p.id)}
            onNewSubproject={() => setCreating({ parentId: p.id, color: DEFAULT_PROJECT_COLOR })}
          />
        )}
      </div>
    );
  };

  const newField = (parentId: string | null) =>
    creating && creating.parentId === parentId ? (
      <div className={`mt-1 space-y-2 rounded-[10px] border border-line bg-surface-raised p-2 shadow-raised ${parentId ? "ml-4" : ""}`}>
        <NameField
          initial=""
          placeholder={parentId ? "Subproject name" : "Project name"}
          onDone={(name) => {
            const color = creating.color;
            setCreating(null);
            if (name) run((s) => addProject(s, { name, parentId, color }).state);
          }}
        />
        <ColorPicker value={creating.color} onChange={(color) => setCreating({ ...creating, color })} />
        <div className="text-[11px] text-ink-muted">Enter to add, Esc to cancel</div>
      </div>
    ) : null;

  return (
    <>
      <div className="tj-label flex items-center justify-between gap-1.5 pb-1 pl-1 pr-3 pt-[18px]">
        <button
          className={`flex h-7 flex-1 items-center gap-1.5 rounded-[10px] px-2 text-left ${allActive ? "bg-[var(--nav-active)] text-ink shadow-raised" : "hover:bg-surface-hover hover:text-ink"}`}
          aria-current={allActive ? "page" : undefined}
          title="All projects and archive"
          onClick={onAll}
        >
          Projects
          <ChevronRight size={12} strokeWidth={1.75} aria-hidden />
        </button>
        <button className="rounded p-0.5 hover:text-ink" title="New project" aria-label="New project" onClick={() => setCreating({ parentId: null, color: DEFAULT_PROJECT_COLOR })}>
          <Plus size={14} strokeWidth={1.75} aria-hidden />
        </button>
      </div>
      {tree.map(({ project, children }) => (
        <div key={project.id}>
          {row(project, false)}
          {children.map((c) => row(c, true))}
          {newField(project.id)}
        </div>
      ))}
      {newField(null)}
      {error && <div className="px-3 text-xs text-danger">{error}</div>}
    </>
  );
}
