import { Ellipsis, Plus, Search } from "lucide-react";
import { useState } from "react";
import { addProject, openCounts, renameProject } from "../model/db";
import { INBOX_ID, type AppState, type Project } from "../model/types";
import { useStore } from "../store";
import { Backdrop, Dot, ICON } from "./common";
import { useProjectActions } from "./projectActions";
import { ProjectMenu } from "./ProjectMenu";
import { NameField } from "./ProjectSidebar";

type Row = { project: Project; child: boolean };

const tasksLabel = (n: number) => `${n} ${n === 1 ? "task" : "tasks"}`;

/** Live projects in sidebar order, or the archive: each archived project with the subprojects that went with it. */
export function allProjectRows(s: AppState, archived: boolean): Row[] {
  const projects = s.projects.filter((p) => p.id !== INBOX_ID);
  const byOrder = (a: Project, b: Project) => a.order - b.order;
  const top = projects.filter((p) => !p.parentId).sort(byOrder);
  const kids = (id: string) => projects.filter((c) => c.parentId === id).sort(byOrder);
  if (!archived) return top.filter((p) => !p.archived).flatMap((p) => [{ project: p, child: false }, ...kids(p.id).filter((c) => !c.archived).map((c) => ({ project: c, child: true }))]);
  return top.flatMap((p) => {
    // An archived parent takes all its subprojects with it; a live parent only shows its archived ones.
    const under = p.archived ? kids(p.id) : kids(p.id).filter((c) => c.archived);
    if (!p.archived && !under.length) return [];
    if (!p.archived) return under.map((c) => ({ project: c, child: false }));
    return [{ project: p, child: false }, ...under.map((c) => ({ project: c, child: true }))];
  });
}

/** The All projects view, opened from the Projects heading: active projects, or the archive. */
export function AllProjectsView({ onOpen }: { onOpen: (id: string) => void }) {
  const { state, apply } = useStore();
  const actions = useProjectActions();
  // Starts off each time the view opens (the component remounts).
  const [archived, setArchived] = useState(false);
  const [query, setQuery] = useState("");
  const [menu, setMenu] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [creating, setCreating] = useState<{ parentId: string | null } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const counts = openCounts(state);
  const q = query.trim().toLowerCase();
  const all = allProjectRows(state, archived);
  const parentName = (p: Project) => (p.parentId ? state.projects.find((x) => x.id === p.parentId)?.name : undefined);
  const rows = q ? all.filter(({ project }) => project.name.toLowerCase().includes(q)) : all;
  const heading = archived ? `${all.length} archived ${all.length === 1 ? "project" : "projects"}` : `${all.length} ${all.length === 1 ? "project" : "projects"}`;

  const newField = (parentId: string | null) =>
    creating && creating.parentId === parentId ? (
      <div className={`flex min-h-12 items-center border-b border-line pr-1 ${parentId ? "pl-9" : "pl-2"}`}>
        <NameField
          initial=""
          placeholder={parentId ? "Subproject name" : "Project name"}
          onDone={(name) => {
            setCreating(null);
            if (name) setError(apply((s) => addProject(s, { name, parentId }).state));
          }}
        />
      </div>
    ) : null;

  return (
    <div>
      <h1 className="tj-display m-0">My projects</h1>
      <label className="mt-[18px] flex h-10 items-center gap-2.5 rounded-[10px] border border-line bg-surface-raised px-3 text-ink-muted focus-within:outline focus-within:outline-2 focus-within:-outline-offset-1 focus-within:outline-accent">
        <Search {...ICON} />
        <input
          aria-label="Search projects"
          placeholder="Search projects"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="min-w-0 flex-1 border-0 bg-transparent text-sm text-ink outline-none"
        />
      </label>
      <div className="mt-3.5 flex items-center gap-2.5 text-[13px] text-ink-muted">
        <span id="archived-only">Archived projects only</span>
        <button
          role="switch"
          aria-checked={archived}
          aria-labelledby="archived-only"
          onClick={() => {
            setArchived(!archived);
            setMenu(null);
            setCreating(null);
          }}
          className={`relative h-[22px] w-9 shrink-0 rounded-full p-0 transition-colors ${archived ? "bg-ink" : "bg-line-strong"}`}
        >
          <span className={`absolute top-[3px] h-4 w-4 rounded-full bg-surface transition-[left] duration-150 motion-reduce:transition-none ${archived ? "left-[17px]" : "left-[3px]"}`} />
        </button>
      </div>

      <h2 className="tj-label mb-0 mt-5 border-b border-line pb-2">{heading}</h2>
      {rows.length === 0 && (
        <div className="py-6 text-sm text-ink-muted">{q ? "No matching projects" : archived ? "No archived projects" : "No projects yet"}</div>
      )}
      {rows.map(({ project: p, child }) => {
        const hint = !child && p.parentId ? parentName(p) : undefined;
        return (
          <div key={p.id}>
            <div className={`group relative flex min-h-12 items-center gap-3 border-b border-line pr-1 hover:bg-surface-hover ${child ? "pl-9" : "pl-2"}`}>
              <Dot color={p.color} size={10} />
              {renaming === p.id ? (
                <div className="flex-1 py-1.5">
                  <NameField
                    initial={p.name}
                    placeholder="Project name"
                    onDone={(name) => {
                      setRenaming(null);
                      if (name) setError(apply((s) => renameProject(s, p.id, name)));
                    }}
                  />
                </div>
              ) : (
                <button className="flex min-h-12 min-w-0 flex-1 items-center gap-2 text-left" onClick={() => onOpen(p.id)}>
                  <span className="truncate">{p.name}</span>
                  {hint && <span className="shrink-0 text-xs text-ink-muted">in {hint}</span>}
                </button>
              )}
              <span className="shrink-0 text-xs text-ink-muted">{tasksLabel(counts.get(p.id) ?? 0)}</span>
              {archived && (
                <button className="tj-btn tj-btn-secondary tj-btn-sm shrink-0" aria-label={`Restore ${p.name}`} onClick={() => actions.restore(p.id)}>
                  Restore
                </button>
              )}
              <button
                aria-label={`${p.name} options`}
                aria-expanded={menu === p.id}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] text-ink-muted hover:bg-surface-hover hover:text-ink"
                onClick={() => setMenu(menu === p.id ? null : p.id)}
              >
                <Ellipsis {...ICON} size={18} />
              </button>
              {menu === p.id &&
                (archived ? (
                  <ArchivedMenu
                    name={p.name}
                    onClose={() => setMenu(null)}
                    onRestore={() => actions.restore(p.id)}
                    onDelete={() => actions.askDelete(p.id)}
                  />
                ) : (
                  <ProjectMenu
                    project={p}
                    className="right-1 top-full -mt-1"
                    onClose={() => setMenu(null)}
                    onRename={() => setRenaming(p.id)}
                    onNewSubproject={() => setCreating({ parentId: p.id })}
                  />
                ))}
            </div>
            {!archived && !child && newField(p.id)}
          </div>
        );
      })}
      {!archived && (
        <>
          {newField(null)}
          <button className="flex h-11 items-center gap-2.5 px-2 text-sm text-ink-muted hover:text-ink" onClick={() => setCreating({ parentId: null })}>
            <Plus {...ICON} />
            Add project
          </button>
        </>
      )}
      {error && <div className="text-xs text-danger">{error}</div>}
    </div>
  );
}

/** ⋯ on an archived project: Restore and Delete. */
function ArchivedMenu({ name, onClose, onRestore, onDelete }: { name: string; onClose: () => void; onRestore: () => void; onDelete: () => void }) {
  const item = "flex h-[34px] w-full items-center rounded-md px-2.5 text-left text-[13px] hover:bg-surface-hover";
  return (
    <>
      <Backdrop onClose={onClose} />
      <div
        role="menu"
        aria-label={`${name} options`}
        className="tj-pop tj-anim-pop absolute right-1 top-full z-40 -mt-1 flex w-44 flex-col p-1.5"
        onKeyDown={(e) => e.key === "Escape" && onClose()}
      >
        <button role="menuitem" autoFocus className={item} onClick={() => (onClose(), onRestore())}>
          Restore
        </button>
        <button role="menuitem" className={`${item} text-danger`} onClick={() => (onClose(), onDelete())}>
          Delete project…
        </button>
      </div>
    </>
  );
}
