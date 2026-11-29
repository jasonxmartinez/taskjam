import { useEffect } from "react";
import { setProjectColor } from "../model/db";
import { INBOX_ID, type Project } from "../model/types";
import { useStore } from "../store";
import { ColorPicker } from "./ColorPicker";
import { Backdrop } from "./common";
import { useProjectActions } from "./projectActions";

/**
 * The one project menu, opened from ⋯ in the sidebar, the project view and All projects:
 * Rename, New subproject (top-level only), color, Archive, Delete. Escape or a click outside closes it.
 */
export function ProjectMenu({
  project,
  onClose,
  onRename,
  onNewSubproject,
  className = "",
  at,
}: {
  project: Project;
  onClose: () => void;
  onRename: () => void;
  onNewSubproject: () => void;
  /** Placement classes for the popover (it is absolutely positioned). */
  className?: string;
  /** Fixed screen position instead, for places that clip overflow (the sidebar). */
  at?: { top: number; left: number };
}) {
  const { apply } = useStore();
  const actions = useProjectActions();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);
  if (project.id === INBOX_ID) return null;

  const item = "flex h-[34px] w-full items-center rounded-md px-2.5 text-left text-[13px] hover:bg-surface-hover";
  const pick = (fn: () => void) => () => {
    onClose();
    fn();
  };
  return (
    <>
      <Backdrop onClose={onClose} />
      <div role="menu" aria-label={`${project.name} options`} className={`tj-pop tj-anim-pop z-40 flex w-56 flex-col p-1.5 ${at ? "fixed" : `absolute ${className}`}`} style={at ? { ...at, transformOrigin: "top left" } : undefined}>
        <button role="menuitem" className={item} onClick={pick(onRename)}>
          Rename
        </button>
        {!project.parentId && (
          <button role="menuitem" className={item} onClick={pick(onNewSubproject)}>
            New subproject
          </button>
        )}
        <div className="px-2.5 py-2">
          <ColorPicker value={project.color} onChange={(c) => apply((s) => setProjectColor(s, project.id, c))} />
        </div>
        <div aria-hidden className="mx-1.5 my-1 h-px bg-line" />
        <button role="menuitem" className={item} onClick={pick(() => actions.archive(project.id))}>
          Archive project
        </button>
        <button role="menuitem" className={`${item} text-danger`} onClick={pick(() => actions.askDelete(project.id))}>
          Delete project…
        </button>
      </div>
    </>
  );
}
