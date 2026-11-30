import { describe, expect, it } from "vitest";
import { canToggle, isCollapsed, WIDE_WINDOW } from "./sidebarState";

describe("isCollapsed", () => {
  it("follows the saved choice in wide windows", () => {
    expect(isCollapsed(1200, false)).toBe(false);
    expect(isCollapsed(1200, true)).toBe(true);
    expect(isCollapsed(WIDE_WINDOW, false)).toBe(false);
    expect(isCollapsed(WIDE_WINDOW, true)).toBe(true);
  });
  it("always collapses narrow windows", () => {
    expect(isCollapsed(WIDE_WINDOW - 1, false)).toBe(true);
    expect(isCollapsed(640, false)).toBe(true);
    expect(isCollapsed(440, true)).toBe(true);
  });
});

describe("canToggle", () => {
  it("hides the expand button below the line", () => {
    expect(canToggle(WIDE_WINDOW)).toBe(true);
    expect(canToggle(1200)).toBe(true);
    expect(canToggle(WIDE_WINDOW - 1)).toBe(false);
    expect(canToggle(440)).toBe(false);
  });
});
