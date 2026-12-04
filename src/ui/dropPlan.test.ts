import { describe, expect, it } from "vitest";
import { addProject, addTask, emptyState, subtasksOf } from "../model/db";
import type { AppState } from "../model/types";
import { NEST_TAG, UNNEST_TAG, planDrop, planSubtaskDrop, type ListRow } from "./dropPlan";

/** A list: a (with subtasks a1, a2), b, c. */
function setup() {
  const p = addProject(emptyState(), { name: "School" });
  let s: AppState = p.state;
  const add = (title: string, parentId?: string) => {
    const r = addTask(s, { title, projectId: p.project.id, parentId });
    s = r.state;
    return r.task.id;
  };
  const a = add("a");
  const b = add("b");
  const c = add("c");
  const a1 = add("a1", a);
  const a2 = add("a2", a);
  const rows = (): ListRow[] =>
    [a, b, c].flatMap((id) => [
      { task: s.tasks.find((t) => t.id === id)!, depth: 0 as const },
      ...subtasksOf(s, id).map((t) => ({ task: t, depth: 1 as const })),
    ]);
  // rows: 0 a, 1 a1, 2 a2, 3 b, 4 c
  return { s, rows: rows(), a, b, c, a1, a2 };
}
const manual = { nest: true, reorder: true, inList: true };

describe("planDrop", () => {
  it("reorders near the top or bottom of a row with a full-width line", () => {
    const { s, rows, b, c } = setup();
    expect(planDrop(s, rows, c, 3, 0.1, manual)).toMatchObject({ parentId: null, beforeId: b, gap: 3, indent: false, tag: null, line: true });
    // Below the last row.
    expect(planDrop(s, rows, b, 5, 0, manual)).toMatchObject({ parentId: null, beforeId: null, gap: 5 });
  });

  it("nests on the middle of a row, with the line moved in under its subtasks", () => {
    const { s, rows, a, c } = setup();
    expect(planDrop(s, rows, c, 0, 0.5, manual)).toMatchObject({ parentId: a, beforeId: null, gap: 3, indent: true, tag: NEST_TAG });
  });

  it("puts a task among subtasks from the bottom of a parent row", () => {
    const { s, rows, a, a1, c } = setup();
    expect(planDrop(s, rows, c, 0, 0.9, manual)).toMatchObject({ parentId: a, beforeId: a1, gap: 1, indent: true });
  });

  it("never nests a task that has subtasks, or under a subtask", () => {
    const { s, rows, a, b, c, a1, a2 } = setup();
    // a has subtasks: the middle of b is just before or after b.
    expect(planDrop(s, rows, a, 3, 0.4, manual)).toBeNull(); // right where it already is
    expect(planDrop(s, rows, a, 3, 0.6, manual)).toMatchObject({ parentId: null, beforeId: c, gap: 4, indent: false });
    // Over its own subtasks it stays put.
    expect(planDrop(s, rows, a, 1, 0.5, manual)).toBeNull();
    // The middle of a subtask row never nests: it's above or below that subtask.
    expect(planDrop(s, rows, b, 1, 0.5, manual)).toMatchObject({ parentId: a, beforeId: a2, gap: 2, tag: NEST_TAG });
    void a1;
  });

  it("moves a subtask onto another task", () => {
    const { s, rows, a1, b } = setup();
    expect(planDrop(s, rows, a1, 3, 0.5, manual)).toMatchObject({ parentId: b, beforeId: null, gap: 4, indent: true, tag: NEST_TAG });
  });

  it("reorders a subtask within its group, and makes it a task between top-level rows", () => {
    const { s, rows, a, a1, a2, b } = setup();
    expect(planDrop(s, rows, a2, 1, 0.2, manual)).toMatchObject({ parentId: a, beforeId: a1, gap: 1, indent: true, tag: null });
    expect(planDrop(s, rows, a1, 3, 0.1, manual)).toMatchObject({ parentId: null, beforeId: b, gap: 3, indent: false, tag: UNNEST_TAG });
    // Bottom of the last subtask keeps it in the group.
    expect(planDrop(s, rows, a1, 2, 0.9, manual)).toMatchObject({ parentId: a, beforeId: null, gap: 3, indent: true });
  });

  it("shows nothing for a drop that changes nothing", () => {
    const { s, rows, a1, b } = setup();
    expect(planDrop(s, rows, b, 3, 0.1, manual)).toBeNull();
    expect(planDrop(s, rows, b, 4, 0.1, manual)).toBeNull();
    expect(planDrop(s, rows, a1, 2, 0.1, manual)).toBeNull();
  });

  it("under a sort: no reordering by hand, nesting still works and moves from other lists land by the sort", () => {
    const { s, rows, a, c, b } = setup();
    const sorted = { nest: true, reorder: false, inList: true };
    expect(planDrop(s, rows, c, 3, 0.1, sorted)).toBeNull();
    expect(planDrop(s, rows, c, 0, 0.5, sorted)).toMatchObject({ parentId: a, line: true, tag: NEST_TAG });
    expect(planDrop(s, rows, b, 4, 0.1, { ...sorted, inList: false })).toMatchObject({ parentId: null, line: false });
  });
});

describe("planSubtaskDrop", () => {
  it("reorders only", () => {
    const { s, a, a1, a2 } = setup();
    const subs = subtasksOf(s, a);
    expect(planSubtaskDrop(subs, a2, 0, 0.3)).toMatchObject({ parentId: a, beforeId: a1, gap: 0 });
    expect(planSubtaskDrop(subs, a1, 1, 0.3)).toBeNull();
    expect(planSubtaskDrop(subs, a1, 1, 0.8)).toMatchObject({ beforeId: null, gap: 2 });
    void a2;
  });
});
