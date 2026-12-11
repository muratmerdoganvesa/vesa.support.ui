import { describe, expect, it } from "vitest";
import {
  buildDepartmentItems,
  buildDepartmentUserMap,
  buildUniqueAssignees,
  collectUserIdsForDepartments,
  countUniqueAssignees,
  mergeUsersById,
  resolveEffectiveDepartmentFilter,
  resolveEkibimTasks,
  resolveSelectedTeamRadio,
} from "./teamFilterHelpers";

describe("resolveEffectiveDepartmentFilter", () => {
  it("defaults to All even when only one department has tasks", () => {
    expect(resolveEffectiveDepartmentFilter(["SAP MM"], "All")).toBe("All");
  });

  it("keeps an explicitly selected department", () => {
    expect(resolveEffectiveDepartmentFilter(["SAP MM", "SAP FI"], "SAP FI")).toBe("SAP FI");
  });

  it("falls back to All when the selected department is no longer available", () => {
    expect(resolveEffectiveDepartmentFilter(["SAP MM"], "SAP FI")).toBe("All");
  });
});

describe("buildUniqueAssignees", () => {
  const users = [
    { id: "1", firstName: "Ali", lastName: "Yılmaz", departmentText: "SAP MM" },
    { id: "2", firstName: "Ayşe", lastName: "Demir", departmentText: "SAP FI" },
    { id: "3", firstName: "Can", lastName: "Kaya", departmentText: "SAP MM" },
  ];

  it("returns the full team when department filter is All", () => {
    expect(buildUniqueAssignees(users, [], "All").map((u) => u.id)).toEqual(["1", "2", "3"]);
  });

  it("filters by department only when explicitly selected", () => {
    expect(buildUniqueAssignees(users, [], "SAP MM").map((u) => u.id)).toEqual(["1", "3"]);
  });

  it("does not reintroduce task-only assignees (e.g. Pasif isBlocked history)", () => {
    const result = buildUniqueAssignees(
      users,
      [{ AssigneeId: "9", Assignee: "Zeynep Korkmaz" }],
      "All"
    );
    expect(result.map((u) => u.id)).not.toContain("9");
  });

  it("skips users marked isBlocked in the assignee filter", () => {
    const withBlocked = [
      ...users,
      {
        id: "9",
        departmentText: "SAP MM",
        firstName: "Eski",
        lastName: "Çalışan",
        isBlocked: true,
      },
    ];
    expect(buildUniqueAssignees(withBlocked, [], "All").map((u) => u.id)).not.toContain("9");
  });

  it("keeps users from descendant department names when match set is provided", () => {
    const result = buildUniqueAssignees(
      users,
      [],
      "SAP",
      new Set(["SAP MM", "SAP FI"])
    );
    expect(result.map((u) => u.id)).toEqual(["1", "2", "3"]);
  });
});

describe("collectUserIdsForDepartments", () => {
  it("unions user ids across department names without duplicates", () => {
    const map = new Map([
      ["SAP MM", ["1", "3"]],
      ["SAP FI", ["2", "1"]],
    ]);
    expect(collectUserIdsForDepartments(map, ["SAP MM", "SAP FI"])).toEqual([
      "1",
      "3",
      "2",
    ]);
  });
});

describe("buildDepartmentItems", () => {
  it("only lists departments that currently have task assignees", () => {
    const map = buildDepartmentUserMap([
      { id: "1", departmentText: "SAP MM" },
      { id: "2", departmentText: "SAP FI" },
    ]);
    expect(
      buildDepartmentItems(map, [{ AssigneeId: "1", Assignee: "Ali" }])
    ).toEqual(["SAP MM"]);
  });
});

describe("resolveSelectedTeamRadio", () => {
  it("keeps Ekibim while permissions are still loading", () => {
    expect(resolveSelectedTeamRadio(2, [1], false)).toBe(2);
  });

  it("falls back to Kendim only after permissions are ready", () => {
    expect(resolveSelectedTeamRadio(2, [1], true)).toBe(1);
  });

  it("keeps Ekibim when it remains available", () => {
    expect(resolveSelectedTeamRadio(2, [1, 2], true)).toBe(2);
  });
});

describe("mergeUsersById", () => {
  it("merges department users into the manager/admin list without duplicates", () => {
    const merged = mergeUsersById(
      [{ id: "1", firstName: "Ali" }],
      [{ id: "1", firstName: "Ali" }, { id: "2", firstName: "Ayşe" }]
    );
    expect(merged.map((u) => u.id)).toEqual(["1", "2"]);
  });
});

describe("countUniqueAssignees", () => {
  it("counts distinct assignees with tasks", () => {
    expect(
      countUniqueAssignees([
        { AssigneeId: "1" },
        { AssigneeId: "1" },
        { AssigneeId: "2" },
        { AssigneeId: " " },
      ])
    ).toBe(2);
  });
});

describe("resolveEkibimTasks", () => {
  it("filters Herkes tasks down to a true team roster when provided", () => {
    const result = resolveEkibimTasks(
      ["1", "2"],
      [{ AssigneeId: "9" }],
      [{ AssigneeId: "1" }, { AssigneeId: "2" }, { AssigneeId: "9" }]
    );
    expect(result.map((t) => t.AssigneeId)).toEqual(["1", "2"]);
  });

  it("falls back to radio=2 tasks when Herkes data is unavailable", () => {
    const teamTasks = [{ AssigneeId: "1" }, { AssigneeId: "3" }];
    expect(resolveEkibimTasks(["1", "2"], teamTasks, null)).toEqual(teamTasks);
  });

  it("must not treat an admin all-users roster as Ekibim (would equal Herkes)", () => {
    // Prefer trusting radio=2 when caller passes null everyoneTasks.
    const teamTasks = [{ AssigneeId: "1" }, { AssigneeId: "2" }];
    expect(resolveEkibimTasks(["1", "2", "3", "4", "5"], teamTasks, null)).toEqual(teamTasks);
  });
});
