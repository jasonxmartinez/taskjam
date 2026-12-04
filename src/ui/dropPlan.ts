import { canBeSubtask } from "../model/db";
import type { AppState, Task } from "../model/types";

/** One row of a task list as shown: a top-level task (depth 0) or one of its subtasks (depth 1). */
export interface ListRow {
  task: Task;
  depth: 0 | 1;
}

/** Where a dragged task would land, and how to show it. */
export interface DropPlan {
  /** The parent it lands under, or null for a top-level task. */
  parentId: string | null;
  /** The task it lands in front of, or null for the end. */
  beforeId: string | null;
  /** The line is drawn above this row index (rows.length = below the last row). */
  gap: number;
  /** Line moved in 32px, in line with subtasks. */
  indent: boolean;
  /** Tag beside the line when the drop changes nesting. */
  tag: string | null;
  /** False under a Sort by other than Manual: the task lands where the sort puts it. */
  line: boolean;
}

export const NEST_TAG = "Release to make it a subtask";
export const UNNEST_TAG = "Release to make it a task";

/** Index just past `i`'s block: the row itself and any subtasks shown under it. */
const blockEnd = (rows: ListRow[], i: number) => {
  let j = i + 1;
  while (j < rows.length && rows[j].depth === 1) j++;
  return j;
};
const nextTopLevel = (rows: ListRow[], from: number) => rows.slice(from).find((r) => r.depth === 0)?.task.id ?? null;

/**
 * Works out what dropping `draggedId` on a row does. `y` is the pointer's height in the row, 0 (top)
 * to 1 (bottom); `at` is the row index, or rows.length for the empty space below the list.
 *
 * - Near the top or bottom of a row: the task goes there, at that row's level.
 * - The middle of a top-level row (with `nest`): it becomes that task's subtask, at the end.
 * - One level only: a task with subtasks never lands among subtasks, and subtasks take no subtasks.
 * - `reorder` false (a sorted project): only drops that change the parent or the list count, and no
 *   line is shown except for nesting.
 * - `inList`: whether the dragged task's current place is this list (else any drop moves it here).
 * Returns null when the drop would change nothing.
 */
export function planDrop(
  s: AppState,
  rows: ListRow[],
  draggedId: string,
  at: number,
  y: number,
  opts: { nest: boolean; reorder: boolean; inList: boolean },
): DropPlan | null {
  const dragged = s.tasks.find((t) => t.id === draggedId);
  if (!dragged) return null;
  const canSub = (parentId: string) => canBeSubtask(s, draggedId, parentId);

  let plan: Omit<DropPlan, "tag" | "line">;
  const top = (beforeId: string | null, gap: number) => ({ parentId: null, beforeId, gap, indent: false });
  const sub = (parentId: string, beforeId: string | null, gap: number) => ({ parentId, beforeId, gap, indent: true });

  const row = rows[at];
  if (!row) plan = top(null, rows.length);
  else if (row.depth === 0) {
    const end = blockEnd(rows, at);
    const hasSubs = end > at + 1;
    if (opts.nest && y > 0.25 && y < 0.75 && canSub(row.task.id)) plan = sub(row.task.id, null, end);
    else if (y < 0.5) plan = top(row.task.id, at);
    else if (hasSubs && canSub(row.task.id)) plan = sub(row.task.id, rows[at + 1].task.id, at + 1);
    else plan = top(nextTopLevel(rows, end), end);
  } else {
    // A subtask row: its parent is the nearest top-level row above.
    let p = at;
    while (p > 0 && rows[p].depth === 1) p--;
    const parentId = rows[p].task.id;
    const end = blockEnd(rows, p);
    if (canSub(parentId)) {
      plan = y < 0.5 ? sub(parentId, row.task.id, at) : sub(parentId, rows[at + 1]?.depth === 1 ? rows[at + 1].task.id : null, at + 1);
    } else plan = top(nextTopLevel(rows, end), end);
  }

  // Nothing changes when the task would land right where it is.
  const sameParent = plan.parentId === dragged.parentId && (plan.parentId !== null || opts.inList);
  if (sameParent) {
    if (!opts.reorder) return null;
    const siblings = rows.filter((r) => (plan.parentId ? r.depth === 1 && r.task.parentId === plan.parentId : r.depth === 0)).map((r) => r.task.id);
    const i = siblings.indexOf(draggedId);
    if (i >= 0 && (plan.beforeId === draggedId || plan.beforeId === (siblings[i + 1] ?? null))) return null;
  }
  const nesting = plan.parentId !== null && plan.parentId !== dragged.parentId;
  const unnesting = plan.parentId === null && dragged.parentId !== null;
  return {
    ...plan,
    tag: nesting ? NEST_TAG : unnesting ? UNNEST_TAG : null,
    line: opts.reorder || nesting,
  };
}

/** Task detail: subtasks reorder only. Same result shape, always under `parentId`. */
export function planSubtaskDrop(rows: Task[], draggedId: string, at: number, y: number): DropPlan | null {
  const gap = at >= rows.length ? rows.length : y < 0.5 ? at : at + 1;
  const beforeId = rows[gap]?.id ?? null;
  const i = rows.findIndex((t) => t.id === draggedId);
  if (i < 0 || beforeId === draggedId || beforeId === (rows[i + 1]?.id ?? null)) return null;
  return { parentId: rows[i].parentId, beforeId, gap, indent: false, tag: null, line: true };
}
