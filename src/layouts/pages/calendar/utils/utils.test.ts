import { describe, expect, it } from "vitest";
import { getFallbackVisibleMonths, getMonthsCoveringRange } from "./utils";

describe("getMonthsCoveringRange", () => {
  it("includes the next month when week 49 spills out of November 2026", () => {
    // Monday 26 Oct 2026 through Sunday 6 Dec 2026. End is exclusive.
    const rangeStart = new Date(2026, 9, 26);
    const rangeEnd = new Date(2026, 11, 7);

    expect(getMonthsCoveringRange(rangeStart, rangeEnd)).toEqual([
      { year: 2026, month: 10 },
      { year: 2026, month: 11 },
      { year: 2026, month: 12 },
    ]);
  });

  it("includes November when December's first week starts in the previous month", () => {
    const rangeStart = new Date(2026, 10, 30);
    const rangeEnd = new Date(2027, 0, 4);

    expect(getMonthsCoveringRange(rangeStart, rangeEnd)).toEqual([
      { year: 2026, month: 11 },
      { year: 2026, month: 12 },
      { year: 2027, month: 1 },
    ]);
  });

  it("stays on one month when the grid does not cross a boundary", () => {
    const rangeStart = new Date(2026, 5, 1);
    const rangeEnd = new Date(2026, 6, 1);

    expect(getMonthsCoveringRange(rangeStart, rangeEnd)).toEqual([{ year: 2026, month: 6 }]);
  });
});

describe("getFallbackVisibleMonths", () => {
  it("asks for the previous and next month around the anchor", () => {
    expect(getFallbackVisibleMonths(2026, 11)).toEqual([
      { year: 2026, month: 10 },
      { year: 2026, month: 11 },
      { year: 2026, month: 12 },
    ]);
  });

  it("rolls the year when the anchor is January", () => {
    expect(getFallbackVisibleMonths(2026, 1)).toEqual([
      { year: 2025, month: 12 },
      { year: 2026, month: 1 },
      { year: 2026, month: 2 },
    ]);
  });
});
