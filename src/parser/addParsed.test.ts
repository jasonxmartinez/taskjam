import { describe, expect, it } from "vitest";
import { addProject, addSection, emptyState } from "../model/db";
import { INBOX_ID, type AppState } from "../model/types";
import { addParsedTasks, type AddDefaults } from "./addParsed";
import { parseQuickAdd } from "./quickAdd";

// Wednesday, Dec 2 2026, 10am local.
const now = new Date(2026, 11, 2, 10, 0, 0);

function world() {
  let s = emptyState();
  const school = addProject(s, { name: "School" });
  s = school.state;
  const personal = addProject(s, { name: "Personal" });
  s = personal.state;
  const readings = addSection(s, { name: "Readings", projectId: school.project.id });
  s = readings.state;
  return { s, school: school.project.id, personal: personal.project.id, readings: readings.section.id };
}

const add = (s: AppState, text: string, defaults: AddDefaults) => {
  const res = addParsedTasks(s, [parseQuickAdd(text, s, { now })], defaults, [10]);
  return { state: res.state, task: res.state.tasks.find((t) => t.id === res.ids[0])! };
};

describe("addParsedTasks (inline Add task and quick add)", () => {
  it("puts the task where it was added: project and section", () => {
    const w = world();
    const { task } = add(w.s, "Chapter 4", { projectId: w.school, sectionId: w.readings });
    expect(task).toMatchObject({ title: "Chapter 4", projectId: w.school, sectionId: w.readings, dueDate: null, reminders: [10] });
  });

  it("Today adds to Inbox, due today", () => {
    const w = world();
    const { task } = add(w.s, "Call the bank", { projectId: INBOX_ID, dueDate: "2026-12-02" });
    expect(task).toMatchObject({ projectId: INBOX_ID, sectionId: null, dueDate: "2026-12-02" });
  });

  it("typed values win over where it was added", () => {
    const w = world();
    const { task } = add(w.s, "Dentist #Personal fri 3pm p2", { projectId: w.school, sectionId: w.readings, dueDate: "2026-12-02" });
    expect(task).toMatchObject({ title: "Dentist", projectId: w.personal, sectionId: null, dueDate: "2026-12-04", dueTime: "15:00", priority: 2 });
  });

  it("a typed /Section without #project uses the project it was added in", () => {
    const w = world();
    const { state, task } = add(w.s, "Case notes /readings", { projectId: w.school });
    expect(task.sectionId).toBe(w.readings);
    expect(state.sections).toHaveLength(1);
  });

  it("creates unknown projects", () => {
    const w = world();
    const { state, task } = add(w.s, "Plan trip #Travel", { projectId: w.school });
    expect(state.projects.find((p) => p.id === task.projectId)?.name).toBe("Travel");
  });
});
