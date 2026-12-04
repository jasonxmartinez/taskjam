import { useEffect, useRef, useState } from "react";
import { addProject, projectTree } from "../model/db";
import { DEFAULT_PROJECT_COLOR, PROJECT_DESCRIPTION_MAX, type AppState, type Project } from "../model/types";
import { useStore } from "../store";
import { ColorPicker } from "./ColorPicker";
import { Dot } from "./common";

/** Projects a new one can go inside: live top-level projects in sidebar order (subprojects stay one level deep). */
export function parentChoices(s: AppState): Project[] {
  return projectTree(s).map(({ project }) => project);
}

/** The parent to start with: the one asked for, if it can still hold a subproject. */
export function startingParent(s: AppState, parentId: string | null): string | null {
  return parentId && parentChoices(s).some((p) => p.id === parentId) ? parentId : null;
}

/**
 * The blank New project page, shown in the main area for every way of making a project or subproject:
 * name (focused), optional description, color, optional parent, Create and Cancel. Enter creates; Escape or Cancel goes back.
 */
export function NewProjectPage({
  parentId,
  onCreated,
  onCancel,
  paused = false,
}: {
  /** Parent chosen up front, from "+ subproject" or New subproject. */
  parentId: string | null;
  onCreated: (id: string) => void;
  onCancel: () => void;
  /** A dialog is open on top, so Escape belongs to it. */
  paused?: boolean;
}) {
  const { state, apply } = useStore();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState(DEFAULT_PROJECT_COLOR);
  const [parent, setParent] = useState<string | null>(() => startingParent(state, parentId));
  const [error, setError] = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const choices = parentChoices(state);

  // Opened again with a different parent (e.g. + on another project): start over.
  useEffect(() => {
    setParent(startingParent(state, parentId));
    setName("");
    setDescription("");
    setColor(DEFAULT_PROJECT_COLOR);
    setError(null);
    nameRef.current?.focus();
  }, [parentId]);

  // The chosen parent was archived or deleted meanwhile.
  useEffect(() => {
    if (parent && !choices.some((p) => p.id === parent)) setParent(null);
  }, [parent, choices]);

  const cancelRef = useRef(onCancel);
  cancelRef.current = onCancel;
  useEffect(() => {
    if (paused) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      // A menu or confirmation on top closes first.
      if (document.querySelector('[role="menu"], [role="alertdialog"], [role="dialog"]')) return;
      e.preventDefault();
      cancelRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [paused]);

  const canCreate = name.trim().length > 0;
  const create = () => {
    if (!canCreate) return;
    let made: string | null = null;
    const err = apply((s) => {
      const r = addProject(s, { name, description, parentId: parent, color });
      made = r.project.id;
      return r.state;
    });
    if (err || !made) return setError(err ?? "Couldn’t create the project");
    onCreated(made);
  };

  return (
    <form
      className="mx-auto max-w-[560px]"
      aria-labelledby="new-project-title"
      onSubmit={(e) => {
        e.preventDefault();
        create();
      }}
    >
      <h1 id="new-project-title" className="sr-only">
        {parent ? "New subproject" : "New project"}
      </h1>
      <div className="flex items-center gap-3">
        <span className="-mt-1 flex">
          <Dot color={color} size={12} />
        </span>
        <input
          ref={nameRef}
          autoFocus
          aria-label="Project name"
          placeholder={parent ? "Subproject name" : "Project name"}
          value={name}
          maxLength={200}
          onChange={(e) => {
            setName(e.target.value);
            setError(null);
          }}
          className="tj-new-name min-w-0 flex-1 border-0 border-b border-line-strong bg-transparent pb-1 text-ink"
        />
      </div>
      <input
        aria-label="Description"
        placeholder="Add a description (optional)"
        value={description}
        maxLength={PROJECT_DESCRIPTION_MAX}
        onChange={(e) => setDescription(e.target.value)}
        className="ml-6 mt-2 block w-[calc(100%-1.5rem)] border-0 bg-transparent p-0 text-sm text-ink-muted outline-none focus-visible:outline-none"
      />

      <div className="tj-label mt-6" id="new-project-color">
        Color
      </div>
      <div className="mt-2.5">
        <ColorPicker value={color} onChange={setColor} size="lg" labelledBy="new-project-color" />
      </div>

      <label className="tj-label mt-6 block">
        Inside
        <select
          value={parent ?? ""}
          onChange={(e) => setParent(e.target.value || null)}
          className="mt-2 block h-10 w-full rounded-[10px] border border-line bg-surface-raised px-2.5 text-sm font-normal text-ink"
        >
          <option value="">No parent project</option>
          {choices.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>

      {error && <div className="mt-3 text-xs text-danger">{error}</div>}

      <div className="mt-7 flex flex-wrap gap-2">
        <button type="submit" className="tj-btn tj-btn-primary !h-10 !text-[13px]" disabled={!canCreate}>
          Create project
        </button>
        <button type="button" className="tj-btn tj-btn-secondary !h-10 !text-[13px]" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
