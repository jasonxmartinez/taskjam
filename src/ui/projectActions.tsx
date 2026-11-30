import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { archiveProject, deleteProject, deleteSummary, restoreProject } from "../model/db";
import { useStore } from "../store";

interface ProjectActions {
  /** Hides the project, shows an Undo message. */
  archive: (id: string) => void;
  restore: (id: string) => void;
  /** Opens the delete confirmation. */
  askDelete: (id: string) => void;
  /** Opens the New project page, with a parent already chosen for a subproject. */
  newProject: (parentId?: string | null) => void;
}

const Ctx = createContext<ProjectActions | null>(null);

export function useProjectActions() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useProjectActions outside ProjectActionsProvider");
  return v;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** "its subproject Strategy and 5 open tasks", or null when nothing else goes with it. */
export function deleteLine(summary: { subprojects: string[]; open: number; completed: number }): string | null {
  const parts: string[] = [];
  const subs = summary.subprojects;
  if (subs.length === 1) parts.push(`its subproject ${subs[0]}`);
  else if (subs.length > 1) parts.push(`its subprojects ${subs.slice(0, -1).join(", ")} and ${subs[subs.length - 1]}`);
  if (summary.open) parts.push(plural(summary.open, "open task"));
  if (summary.completed) parts.push(plural(summary.completed, "completed task"));
  if (!parts.length) return null;
  return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/**
 * Archive, restore and delete for projects, shared by the sidebar, the project view and All projects.
 * `onRemoved` gets the project and its subprojects' ids, so the app can leave a view that just disappeared.
 * `onNewProject` opens the New project page.
 */
export function ProjectActionsProvider({ children, onRemoved, onNewProject }: { children: ReactNode; onRemoved: (ids: string[]) => void; onNewProject: (parentId: string | null) => void }) {
  const { state, apply } = useStore();
  const [toast, setToast] = useState<{ id: string; text: string; undo: boolean } | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const removedRef = useRef(onRemoved);
  removedRef.current = onRemoved;
  const newRef = useRef(onNewProject);
  newRef.current = onNewProject;
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  const familyOf = (id: string) => [id, ...stateRef.current.projects.filter((p) => p.parentId === id).map((p) => p.id)];

  const archive = useCallback(
    (id: string) => {
      const p = stateRef.current.projects.find((x) => x.id === id);
      const ids = familyOf(id);
      const error = apply((s) => archiveProject(s, id));
      if (error) return setToast({ id, text: error, undo: false });
      removedRef.current(ids);
      setToast({ id, text: `Archived ${p?.name ?? "project"}`, undo: true });
    },
    [apply],
  );
  const restore = useCallback(
    (id: string) => {
      const error = apply((s) => restoreProject(s, id));
      if (error) setToast({ id, text: error, undo: false });
    },
    [apply],
  );
  const askDelete = useCallback((id: string) => setDeleting(id), []);
  const newProject = useCallback((parentId: string | null = null) => newRef.current(parentId), []);
  const value = useMemo(() => ({ archive, restore, askDelete, newProject }), [archive, restore, askDelete, newProject]);

  return (
    <Ctx.Provider value={value}>
      {children}
      {deleting && (
        <DeleteDialog
          id={deleting}
          onClose={() => setDeleting(null)}
          onArchive={() => {
            setDeleting(null);
            archive(deleting);
          }}
          onDelete={() => {
            const p = stateRef.current.projects.find((x) => x.id === deleting);
            const ids = familyOf(deleting);
            setDeleting(null);
            const error = apply((s) => deleteProject(s, deleting));
            if (error) return setToast({ id: deleting, text: error, undo: false });
            removedRef.current(ids);
            setToast({ id: deleting, text: `Deleted ${p?.name ?? "project"}`, undo: false });
          }}
        />
      )}
      {toast && (
        <div role="status" className="tj-anim-pop fixed bottom-6 left-1/2 z-50 flex w-[min(440px,calc(100vw-24px))] -translate-x-1/2 items-center justify-between gap-4 rounded-[10px] bg-ink px-4 py-2.5 text-sm text-surface shadow-overlay">
          <span className="truncate">{toast.text}</span>
          {toast.undo && (
            <button
              className="shrink-0 font-medium underline underline-offset-2"
              onClick={() => {
                restore(toast.id);
                setToast(null);
              }}
            >
              Undo
            </button>
          )}
        </div>
      )}
    </Ctx.Provider>
  );
}

function DeleteDialog({ id, onClose, onArchive, onDelete }: { id: string; onClose: () => void; onArchive: () => void; onDelete: () => void }) {
  const { state } = useStore();
  const project = state.projects.find((p) => p.id === id);
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);
  if (!project) return null;
  const line = deleteLine(deleteSummary(state, id));
  return (
    <div className="tj-anim-fade fixed inset-0 z-50 flex items-center justify-center bg-scrim px-3" onClick={onClose}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-title"
        aria-describedby="delete-body"
        className="w-[440px] max-w-full rounded-2xl bg-surface-raised p-6 shadow-overlay"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="delete-title" className="tj-title m-0 !text-2xl">
          Delete {project.name}?
        </h2>
        <p id="delete-body" className="mb-0 mt-2.5">
          {line ? `This also deletes ${line}. ` : ""}You can’t undo this.
        </p>
        {!project.archived && <p className="mb-0 mt-2 text-ink-muted">Archive instead to hide the project and keep everything.</p>}
        <div className="mt-[22px] flex items-center gap-2">
          {!project.archived && (
            <button className="mr-auto h-9 text-[13px] font-medium underline underline-offset-2" onClick={onArchive}>
              Archive instead
            </button>
          )}
          <button ref={cancelRef} className={`tj-btn tj-btn-secondary !h-9 !px-3.5 !text-[13px] ${project.archived ? "ml-auto" : ""}`} onClick={onClose}>
            Cancel
          </button>
          <button className="tj-btn !h-9 !bg-danger !px-3.5 !text-[13px] !text-surface" onClick={onDelete}>
            Delete project
          </button>
        </div>
      </div>
    </div>
  );
}
