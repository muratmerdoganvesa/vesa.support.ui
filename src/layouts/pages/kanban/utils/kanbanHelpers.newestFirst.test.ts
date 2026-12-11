import { compareKanbanNewestFirst, formatCreatedAtTiny, sortKanbanNewestFirst } from "./kanbanHelpers";

describe("kanban newest-first helpers", () => {
  it("formats created at as dd.MM HH:mm", () => {
    expect(formatCreatedAtTiny("2026-12-11T22:28:00")).toBe("11.12 22:28");
    expect(formatCreatedAtTiny(null)).toBeNull();
  });

  it("sorts newest createdDate first", () => {
    const sorted = sortKanbanNewestFirst([
      { Id: "old", createdDate: "2026-12-01T10:00:00", RankId: "1" },
      { Id: "new", createdDate: "2026-12-11T22:28:00", RankId: "1" },
      { Id: "mid", createdDate: "2026-12-05T12:00:00", RankId: "1" },
    ]);
    expect(sorted.map((c) => c.Id)).toEqual(["new", "mid", "old"]);
  });

  it("falls back to RankId when createdDate missing", () => {
    expect(
      compareKanbanNewestFirst(
        { Id: "a", RankId: "100", createdDate: null },
        { Id: "b", RankId: "200", createdDate: null }
      )
    ).toBeGreaterThan(0);
  });
});
