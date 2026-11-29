import { describe, expect, it } from "vitest";
import { addProject, addSection, addTask, archiveProject, completeTask, deleteProject, deleteSummary, doneToday, emptyState, hiddenProjectIds, projectTree, restoreProject, startTimer, todayTasks, visibleTasks } from "./db";
import { parseQuickAdd } from "../parser/quickAdd";
import { allProjectRows } from "../ui/AllProjectsView";
import { deleteLine } from "../ui/projectActions";
import { INBOX_ID } from "./types";

/** School (with subproject Strategy, one section), Freelance, and tasks in each. */
function setup() {
  const school = addProject(emptyState(), { name: "School" });
  const strategy = addProject(school.state, { name: "Strategy", parentId: school.project.id });
  const freelance = addProject(strategy.state, { name: "Freelance" });
  let s = addSection(freelance.state, { name: "Readings", projectId: strategy.project.id }).state;
  const a = addTask(s, { title: "essay", projectId: school.project.id, dueDate: "2026-11-29" });
  const b = addTask(a.state, { title: "case", projectId: strategy.project.id, dueDate: "2026-11-29" });
  const sub = addTask(b.state, { title: "outline", parentId: b.task.id });
  const c = addTask(sub.state, { title: "invoice", projectId: freelance.project.id, dueDate: "2026-11-29" });
  const done = addTask(c.state, { title: "quiz", projectId: strategy.project.id, dueDate: "2026-11-29" });
  s = completeTask(done.state, done.task.id, new Date(2026, 10, 29, 12).getTime());
  return { s, school: school.project.id, strategy: strategy.project.id, freelance: freelance.project.id, caseId: b.task.id };
}

describe("archiving projects", () => {
  it("hides the project, its subprojects and their tasks, keeping the data", () => {
    const { s, school, strategy } = setup();
    const next = archiveProject(s, school);
    expect([...hiddenProjectIds(next)].sort()).toEqual([school, strategy].sort());
    expect(projectTree(next).map((n) => n.project.name)).toEqual(["Freelance"]);
    expect(todayTasks(next, "2026-11-29").today.map((t) => t.title)).toEqual(["invoice"]);
    expect(doneToday(next, "2026-11-29", new Date(2026, 10, 29, 13).getTime())).toEqual([]);
    expect(visibleTasks(next).map((t) => t.title)).toEqual(["invoice"]);
    expect(next.tasks).toHaveLength(s.tasks.length);
  });

  it("keeps archived projects out of quick add", () => {
    const { s, school } = setup();
    const next = archiveProject(s, school);
    expect(parseQuickAdd("read #Strategy", next).projectId).toBeNull();
    expect(parseQuickAdd("read #Strategy", s).projectId).not.toBeNull();
  });

  it("stops a running timer on its tasks", () => {
    const { s, school, caseId } = setup();
    const running = startTimer(s, caseId, 1_000);
    const next = archiveProject(running, school, 61_000);
    const t = next.tasks.find((x) => x.id === caseId)!;
    expect(t.timerStartedAt).toBeNull();
    expect(t.timeSpentSec).toBe(60);
  });

  it("restores a project with its subprojects in the same place", () => {
    const { s, school } = setup();
    const back = restoreProject(archiveProject(s, school), school);
    expect(projectTree(back).map((n) => [n.project.name, n.children.map((c) => c.name)])).toEqual([
      ["School", ["Strategy"]],
      ["Freelance", []],
    ]);
  });

  it("restoring a subproject brings back its archived parent", () => {
    const { s, school, strategy } = setup();
    const back = restoreProject(archiveProject(s, school), strategy);
    expect(hiddenProjectIds(back).size).toBe(0);
  });

  it("archiving a subproject leaves its parent", () => {
    const { s, strategy } = setup();
    const next = archiveProject(s, strategy);
    expect(projectTree(next)[0].children).toEqual([]);
    expect(allProjectRows(next, true).map((r) => [r.project.name, r.child])).toEqual([["Strategy", false]]);
  });

  it("refuses Inbox", () => {
    expect(() => archiveProject(emptyState(), INBOX_ID)).toThrow();
    expect(() => deleteProject(emptyState(), INBOX_ID)).toThrow();
  });
});

describe("All projects rows", () => {
  it("lists live projects with subprojects indented, and the archive separately", () => {
    const { s, school } = setup();
    expect(allProjectRows(s, false).map((r) => [r.project.name, r.child])).toEqual([
      ["School", false],
      ["Strategy", true],
      ["Freelance", false],
    ]);
    expect(allProjectRows(s, true)).toEqual([]);
    const next = archiveProject(s, school);
    expect(allProjectRows(next, false).map((r) => r.project.name)).toEqual(["Freelance"]);
    expect(allProjectRows(next, true).map((r) => [r.project.name, r.child])).toEqual([
      ["School", false],
      ["Strategy", true],
    ]);
  });
});

describe("deleting projects", () => {
  it("counts what goes with it, subtasks and completed tasks included", () => {
    const { s, school, freelance } = setup();
    const sum = deleteSummary(s, school);
    expect(sum).toEqual({ subprojects: ["Strategy"], open: 3, completed: 1 });
    expect(deleteLine(sum)).toBe("its subproject Strategy, 3 open tasks and 1 completed task");
    expect(deleteLine(deleteSummary(s, freelance))).toBe("1 open task");
  });

  it("removes the project, its subprojects, their sections and tasks", () => {
    const { s, school } = setup();
    const next = deleteProject(s, school);
    expect(next.projects.map((p) => p.name)).toEqual(["Inbox", "Freelance"]);
    expect(next.sections).toEqual([]);
    expect(next.tasks.map((t) => t.title)).toEqual(["invoice"]);
  });
});
