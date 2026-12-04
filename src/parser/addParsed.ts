import { addProject, addSection, addTask } from "../model/db";
import { INBOX_ID, type AppState } from "../model/types";
import { resolve, toNewTask, type ParsedTask } from "./quickAdd";

/** Where a task goes when the typed text doesn't say: the place it was added from. */
export interface AddDefaults {
  projectId?: string;
  sectionId?: string | null;
  dueDate?: string;
  dueTime?: string;
}

/**
 * Adds parsed tasks. Typed values win over the defaults; unknown project and section names
 * are created, not rejected. Returns the new state and the new task ids, in order.
 */
export function addParsedTasks(
  s: AppState,
  list: ParsedTask[],
  defaults: AddDefaults,
  reminders: number[],
): { state: AppState; ids: string[] } {
  let next = s;
  const ids: string[] = [];
  for (const parsed of list) {
    let projectId = parsed.projectId ?? defaults.projectId ?? INBOX_ID;
    // A typed project starts at its top list; otherwise keep the section the task was added from.
    let sectionId = parsed.projectId || !defaults.projectId ? parsed.sectionId : (defaults.sectionId ?? null);
    if (parsed.unresolvedProject) {
      const made = addProject(next, { name: parsed.unresolvedProject.split("/").pop()! });
      next = made.state;
      projectId = made.project.id;
    }
    if (parsed.unresolvedSection && projectId !== INBOX_ID) {
      // "/Readings" with no #project means a section of the project it was added in.
      const pid = projectId;
      const found = resolve(next.sections.filter((x) => x.projectId === pid), parsed.unresolvedSection);
      if (found) sectionId = found.id;
      else {
        const made = addSection(next, { name: parsed.unresolvedSection, projectId });
        next = made.state;
        sectionId = made.section.id;
      }
    }
    const fields = toNewTask(parsed);
    const res = addTask(next, {
      ...fields,
      projectId,
      sectionId,
      dueDate: fields.dueDate ?? defaults.dueDate ?? null,
      dueTime: fields.dueDate ? fields.dueTime : (defaults.dueTime ?? null),
      reminders: [...reminders],
    });
    next = res.state;
    ids.push(res.task.id);
  }
  return { state: next, ids };
}
