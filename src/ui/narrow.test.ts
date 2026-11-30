import { describe, expect, it } from "vitest";
import { weekOf } from "./CalendarView";
import { isNarrow, NARROW_WINDOW } from "./useWindowWidth";

describe("slim window", () => {
  it("switches below 640px", () => {
    expect(isNarrow(440)).toBe(true);
    expect(isNarrow(NARROW_WINDOW - 1)).toBe(true);
    expect(isNarrow(NARROW_WINDOW)).toBe(false);
  });
  it("week strip runs Monday to Sunday around the day", () => {
    expect(weekOf("2026-11-30")).toEqual(["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]);
    expect(weekOf("2026-11-29")[0]).toBe("2026-11-23");
    expect(weekOf("2026-11-29")[6]).toBe("2026-11-29");
  });
});
