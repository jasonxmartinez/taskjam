import { useCallback, useEffect, useState } from "react";

/** Windows at least this wide show the full sidebar unless you collapsed it. */
export const WIDE_WINDOW = 1000;
const KEY = "todojam.sidebar.collapsed";

/**
 * Wide windows follow your saved choice. Narrower windows collapse to the rail
 * automatically, and expanding there lasts only until the window is resized past the line.
 */
export function isCollapsed(width: number, savedCollapsed: boolean, narrowOpen: boolean): boolean {
  return width >= WIDE_WINDOW ? savedCollapsed : !narrowOpen;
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
  const [narrowOpen, setNarrowOpen] = useState(false);
  const wide = width >= WIDE_WINDOW;

  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  // Crossing the line drops a temporary expand made in a narrow window.
  useEffect(() => setNarrowOpen(false), [wide]);

  const collapsed = isCollapsed(width, saved, narrowOpen);
  const setOpen = useCallback(
    (open: boolean) => {
      if (!wide) return setNarrowOpen(open);
      setSaved(!open);
      try {
        localStorage.setItem(KEY, open ? "0" : "1");
      } catch {
        // ignore
      }
    },
    [wide],
  );
  return { collapsed, toggle: () => setOpen(collapsed), expand: () => setOpen(true) };
}
