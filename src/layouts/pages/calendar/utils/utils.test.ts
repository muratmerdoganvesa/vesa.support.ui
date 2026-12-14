import { describe, expect, it } from "vitest";
import {
  collectAndStripUserPhotos,
  getFallbackVisibleMonths,
  getIsoWeekInfo,
  getMonthsCoveringRange,
  getWeekDayDates,
  indexLeavesAndHolidays,
  mapPercentageToDensity,
  shiftIsoWeek,
  toJpegDataUrl,
} from "./utils";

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

describe("collectAndStripUserPhotos", () => {
  it("moves raw base64 into a data-URL map and clears photo on users", () => {
    const { users, photos } = collectAndStripUserPhotos([
      { id: "u1", photo: "AAAA" },
      { id: "u2", photo: null },
    ]);

    expect(photos).toEqual({ u1: "data:image/jpeg;base64,AAAA" });
    expect(users[0].photo).toBeUndefined();
    expect(users[1].photo).toBeNull();
  });

  it("keeps existing data URLs as-is", () => {
    expect(toJpegDataUrl("data:image/png;base64,BB")).toBe("data:image/png;base64,BB");
  });
});

describe("ISO week helpers", () => {
  it("computes ISO week and year accurately", () => {
    // Monday 14 Dec 2026 is ISO week 51 of 2026
    expect(getIsoWeekInfo(new Date(2026, 11, 14))).toEqual({ week: 51, year: 2026 });
  });

  it("rolls across 53-week and 52-week year boundaries", () => {
    // 2026 has 53 ISO weeks
    expect(shiftIsoWeek(53, 2026, 1)).toEqual({ week: 1, year: 2027 });
    expect(shiftIsoWeek(1, 2027, -1)).toEqual({ week: 53, year: 2026 });
    expect(shiftIsoWeek(1, 2026, -1)).toEqual({ week: 52, year: 2025 });
  });

  it("builds 7 day columns with Turkish short dates and today highlight", () => {
    const days = getWeekDayDates(51, 2026, "2026-12-14");
    expect(days).toHaveLength(7);
    expect(days[0]).toMatchObject({
      key: "monday",
      isoDate: "2026-12-14",
      dateLabel: "14 Ara",
      isToday: true,
      isWeekend: false,
    });
    expect(days[5]).toMatchObject({ key: "saturday", isWeekend: true, isToday: false });
    expect(days[6]).toMatchObject({ key: "sunday", isoDate: "2026-12-20", isWeekend: true });
  });
});

describe("indexLeavesAndHolidays", () => {
  it("indexes holidays by dayOfWeek and leaves by lowercased email + dayOfWeek", () => {
    const indexed = indexLeavesAndHolidays({
      holidays: [{ dayOfWeek: "monday", resmi_Tatil: "Resmi Tatil" }],
      leaves: [{ dayOfWeek: "tuesday", mail: "Ali.Veli@Vesa.com", atext: "Yıllık İzin" }],
    });

    expect(indexed.holidayByDay.get("monday")?.resmi_Tatil).toBe("Resmi Tatil");
    expect(indexed.leaveByEmailAndDay.get("ali.veli@vesa.com|tuesday")?.atext).toBe("Yıllık İzin");
    expect(indexed.leaveByEmailAndDay.get("other@vesa.com|tuesday")).toBeUndefined();
  });
});

describe("mapPercentageToDensity", () => {
  it("maps percentage values to density buckets 0..4", () => {
    expect(mapPercentageToDensity(0)).toBe(0);
    expect(mapPercentageToDensity("25")).toBe(1);
    expect(mapPercentageToDensity(50)).toBe(2);
    expect(mapPercentageToDensity(75)).toBe(3);
    expect(mapPercentageToDensity(100)).toBe(4);
    expect(mapPercentageToDensity(null)).toBe(0);
  });
});
