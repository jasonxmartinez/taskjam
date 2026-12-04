import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { restoreTasks } from "../model/db";
import type { AppState, Task } from "../model/types";
import { useStore } from "../store";
import type { DropPlan } from "./dropPlan";
import { PRIORITY_RING } from "./format";
import { TASK_MIME } from "./ProjectSidebar";

/**
 * Drag and drop of tasks, shared by every task list, Task detail's subtasks and the sidebar.
 * Uses the browser's own drag and drop, so Escape cancels a drag and tasks can still be dropped
 * on the sidebar or the Calendar.
 */
interface TaskDrag {
  /** The task being dragged (the browser hides drag data until the drop). */
  dragging: string | null;
  start: (e: React.DragEvent, task: Task) => void;
  end: () => void;
  /** The one drop line on screen: which list shows it, and the plan behind it. */
  drop: { key: string; plan: DropPlan } | null;
  setDrop: (key: string, plan: DropPlan | null) => void;
  clearDrop: (key: string) => void;
  /**
   * Applies a drop. When it makes the task a subtask, an Undo message follows.
   * Returns an error message, if any.
   */
  commit: (taskId: string, plan: DropPlan, fn: (s: AppState) => AppState) => string | null;
}

const Ctx = createContext<TaskDrag | null>(null);

export function useTaskDrag() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useTaskDrag outside TaskDragProvider");
  return v;
}

/** The lifted copy under the pointer: grip, priority ring and title on a raised card. */
function liftedCopy(task: Task): HTMLElement {
  const el = document.createElement("div");
  el.className = "tj-lifted";
  el.setAttribute("aria-hidden", "true");
  const card = document.createElement("div");
  card.className = "tj-lifted-card";
  card.innerHTML =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="var(--ink-muted)" style="flex:none"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>';
  const ring = document.createElement("span");
  ring.style.cssText = `width:20px;height:20px;box-sizing:border-box;flex:none;border-radius:999px;border:1.5px solid ${PRIORITY_RING[task.priority]}`;
  const title = document.createElement("span");
  title.textContent = task.title;
  card.append(ring, title);
  el.append(card);
  return el;
}

export function TaskDragProvider({ children }: { children: ReactNode }) {
  const { apply } = useStore();
  const [dragging, setDragging] = useState<string | null>(null);
  const [drop, setDropState] = useState<{ key: string; plan: DropPlan } | null>(null);
  const [toast, setToast] = useState<{ text: string; saved: Task[] } | null>(null);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  const start = useCallback((e: React.DragEvent, task: Task) => {
    e.dataTransfer.setData(TASK_MIME, task.id);
    e.dataTransfer.effectAllowed = "move";
    const copy = liftedCopy(task);
    document.body.append(copy);
    e.dataTransfer.setDragImage(copy, 36, 26);
    // The browser takes its picture right away; the element can go on the next tick.
    setTimeout(() => copy.remove(), 0);
    // Set state after the browser has started the drag, or dimming the row can cancel it.
    setTimeout(() => setDragging(task.id), 0);
  }, []);
  const end = useCallback(() => {
    setDragging(null);
    setDropState(null);
  }, []);
  // A drop elsewhere (the sidebar, the Calendar) can remove the dragged row before its dragend fires.
  useEffect(() => {
    window.addEventListener("drop", end);
    window.addEventListener("dragend", end);
    return () => {
      window.removeEventListener("drop", end);
      window.removeEventListener("dragend", end);
    };
  }, [end]);
  const setDrop = useCallback((key: string, plan: DropPlan | null) => {
    setDropState((d) => {
      if (!plan) return d?.key === key ? null : d;
      if (d && d.key === key && d.plan.gap === plan.gap && d.plan.indent === plan.indent && d.plan.tag === plan.tag && d.plan.parentId === plan.parentId) return d;
      return { key, plan };
    });
  }, []);
  const clearDrop = useCallback((key: string) => setDropState((d) => (d?.key === key ? null : d)), []);

  const commit = useCallback(
    (taskId: string, plan: DropPlan, fn: (s: AppState) => AppState) => {
      let saved: Task[] = [];
      let was: Task | undefined;
      let parent: Task | undefined;
      const error = apply((s) => {
        const next = fn(s);
        // Undo puts back only the tasks this drop moved or renumbered.
        const after = new Map(next.tasks.map((t) => [t.id, t]));
        saved = s.tasks.filter((t) => after.get(t.id) !== t);
        was = s.tasks.find((t) => t.id === taskId);
        parent = s.tasks.find((t) => t.id === plan.parentId);
        return next;
      });
      setDropState(null);
      setDragging(null);
      if (!error && was && parent && was.parentId !== parent.id) setToast({ text: `Made it a subtask of ${parent.title}`, saved });
      return error;
    },
    [apply],
  );

  const value = useMemo(() => ({ dragging, start, end, drop, setDrop, clearDrop, commit }), [dragging, start, end, drop, setDrop, clearDrop, commit]);
  return (
    <Ctx.Provider value={value}>
      {children}
      {toast && (
        <div role="status" className="tj-anim-pop fixed bottom-6 left-1/2 z-50 flex w-[min(440px,calc(100vw-24px))] -translate-x-1/2 items-center justify-between gap-4 rounded-[10px] bg-ink px-4 py-2.5 text-sm text-surface shadow-overlay">
          <span className="truncate">{toast.text}</span>
          <button
            className="shrink-0 font-medium underline underline-offset-2"
            onClick={() => {
              const saved = toast.saved;
              apply((s) => restoreTasks(s, saved));
              setToast(null);
            }}
          >
            Undo
          </button>
        </div>
      )}
    </Ctx.Provider>
  );
}

/**
 * The 2px drop line, drawn over the list without moving any rows. Indented 32px when the task will
 * land among subtasks, with a tag when the drop changes nesting.
 */
export function DropLine({ plan }: { plan: DropPlan }) {
  return (
    <div className="pointer-events-none relative h-0" aria-hidden>
      <div className="absolute right-0 top-[-1px] z-[15] h-0.5 rounded-sm bg-accent" style={{ left: plan.indent ? 32 : 0 }} />
      {plan.tag && (
        <span className="absolute right-0 top-[-13px] z-[16] whitespace-nowrap rounded-full bg-accent px-2.5 py-1 text-xs font-medium leading-4 text-accent-ink">{plan.tag}</span>
      )}
    </div>
  );
}
