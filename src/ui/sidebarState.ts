import { useCallback, useEffect, useState } from "react";

/** Windows at least this wide show the full sidebar unless you collapsed it. */
export const WIDE_WINDOW = 1000;
const KEY = "todojam.sidebar.collapsed";

/** Wide windows follow your saved choice. Narrower windows always use the collapsed rail. */
export function isCollapsed(width: number, savedCollapsed: boolean): boolean {
  return width < WIDE_WINDOW || savedCollapsed;
}

/** The expand and collapse button only shows where the choice applies. */
export function canToggle(width: number): boolean {
  return width >= WIDE_WINDOW;
}

function loadSaved(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function useSidebarState() {
  const [width, setWidth] = useState(() => window.innerWidth);
  const [saved, setSaved] = useState(loadSaved);

  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const collapsed = isCollapsed(width, saved);
  const toggleable = canToggle(width);
  const toggle = useCallback(() => {
    // Below the line the rail is fixed, and the saved choice is kept for when the window widens again.
    if (!toggleable) return;
    const next = !saved;
    setSaved(next);
    try {
      localStorage.setItem(KEY, next ? "1" : "0");
    } catch {
      // ignore
    }
  }, [saved, toggleable]);
  return { collapsed, canToggle: toggleable, toggle };
}
