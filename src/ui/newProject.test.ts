import { describe, expect, it } from "vitest";
import { addProject, archiveProject, emptyState } from "../model/db";
import { parentChoices, startingParent } from "./NewProjectPage";

function setup() {
  const school = addProject(emptyState(), { name: "School" });
  const strategy = addProject(school.state, { name: "Strategy", parentId: school.project.id });
  const old = addProject(strategy.state, { name: "Old" });
  const s = archiveProject(old.state, old.project.id);
  return { s, school: school.project.id, strategy: strategy.project.id, old: old.project.id };
}

describe("New project page parents", () => {
  it("offers live top-level projects only", () => {
    const { s, school } = setup();
    expect(parentChoices(s).map((p) => p.id)).toEqual([school]);
  });
  it("starts with the parent it was opened for", () => {
    const { s, school } = setup();
    expect(startingParent(s, school)).toBe(school);
    expect(startingParent(s, null)).toBeNull();
  });
  it("drops a parent that can't hold a subproject", () => {
    const { s, strategy, old } = setup();
    expect(startingParent(s, strategy)).toBeNull();
    expect(startingParent(s, old)).toBeNull();
    expect(startingParent(s, "inbox")).toBeNull();
  });
});
