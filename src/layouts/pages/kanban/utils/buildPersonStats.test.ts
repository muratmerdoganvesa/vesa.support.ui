import { describe, expect, it } from "vitest";
import { buildPersonStats, toPersonRoster } from "./buildPersonStats";
import type { KanbanTasksListDtoFixed } from "./fetchKanbanData";

const task = (
  overrides: Partial<KanbanTasksListDtoFixed> & {
    AssigneeId: string;
    Assignee: string;
  }
): KanbanTasksListDtoFixed =>
  ({
    Id: "1",
    Status: "Backlog",
    Priority: "Normal",
    Summary: "t",
    ...overrides,
  }) as KanbanTasksListDtoFixed;

describe("buildPersonStats", () => {
  it("counts critical only for open (non-Done) tasks", () => {
    const stats = buildPersonStats([
      task({
        AssigneeId: "a",
        Assignee: "Ada",
        Priority: "Critical",
        Status: "Done",
      }),
      task({
        Id: "2",
        AssigneeId: "a",
        Assignee: "Ada",
        Priority: "Critical",
        Status: "UAT",
      }),
    ]);

    expect(stats).toHaveLength(1);
    expect(stats[0].criticalCount).toBe(1);
    expect(stats[0].total).toBe(2);
  });

  it("includes roster people with zero tasks", () => {
    const roster = toPersonRoster([
      { id: "a", firstName: "Ada", lastName: "Yılmaz" },
      { id: "b", firstName: "Bora", lastName: "Demir" },
    ]);
    const stats = buildPersonStats(
      [task({ AssigneeId: "a", Assignee: "Ada Yılmaz", Status: "Backlog" })],
      roster
    );

    expect(stats.map((p) => p.userId).sort()).toEqual(["a", "b"]);
    expect(stats.find((p) => p.userId === "b")?.total).toBe(0);
  });

  it("does not inflate roster stats with task-only outsiders", () => {
    const roster = toPersonRoster([{ id: "a", firstName: "Ada", lastName: "Yılmaz" }]);
    const stats = buildPersonStats(
      [
        task({ AssigneeId: "a", Assignee: "Ada Yılmaz" }),
        task({ Id: "2", AssigneeId: "x", Assignee: "Extra User", Status: "UAT" }),
      ],
      roster
    );

    expect(stats).toHaveLength(1);
    expect(stats[0].userId).toBe("a");
  });
});
