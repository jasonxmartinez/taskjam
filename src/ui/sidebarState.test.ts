import { describe, expect, it } from "vitest";
import { isCollapsed, WIDE_WINDOW } from "./sidebarState";

describe("isCollapsed", () => {
  it("follows the saved choice in wide windows", () => {
    expect(isCollapsed(1200, false, false)).toBe(false);
    expect(isCollapsed(1200, true, false)).toBe(true);
    expect(isCollapsed(WIDE_WINDOW, true, true)).toBe(true);
  });
  it("collapses narrow windows unless expanded there", () => {
    expect(isCollapsed(900, false, false)).toBe(true);
    expect(isCollapsed(900, false, true)).toBe(false);
    expect(isCollapsed(WIDE_WINDOW - 1, true, true)).toBe(false);
  });
});
