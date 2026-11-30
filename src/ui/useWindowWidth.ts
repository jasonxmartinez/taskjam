import { useEffect, useState } from "react";

/** Below this width the content switches to its slim layout (one-day Calendar). */
export const NARROW_WINDOW = 640;

export const isNarrow = (width: number) => width < NARROW_WINDOW;

/** The window's inner width, kept up to date on resize. */
export function useWindowWidth(): number {
  const [width, setWidth] = useState(() => window.innerWidth);
  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return width;
}

export const useNarrow = () => isNarrow(useWindowWidth());
