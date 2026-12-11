export type DepartmentUserLike = {
  id?: string | null;
  departmentText?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  isBlocked?: boolean | null;
};

export type TaskAssigneeLike = {
  AssigneeId?: string | null;
  Assignee?: string | null;
};

export const buildDepartmentUserMap = (
  users: DepartmentUserLike[]
): Map<string, string[]> => {
  const map = new Map<string, string[]>();
  for (const user of users) {
    const dept = user.departmentText?.trim();
    if (!dept || !user.id) continue;
    const existing = map.get(dept) ?? [];
    if (!existing.includes(user.id)) existing.push(user.id);
    map.set(dept, existing);
  }
  return map;
};

/**
 * Departments that currently have at least one task assignee.
 * Used for the sidebar filter list only — never auto-applied.
 */
export const buildDepartmentItems = (
  departmentUserMap: Map<string, string[]>,
  tasks: TaskAssigneeLike[]
): string[] =>
  Array.from(departmentUserMap.keys())
    .filter((dept) => {
      const userIds = departmentUserMap.get(dept) ?? [];
      return tasks.some((task) => task.AssigneeId && userIds.includes(task.AssigneeId));
    })
    .sort((a, b) => a.localeCompare(b, "tr"));

/**
 * Keep "All" as the default even when only one department has tasks.
 * Auto-selecting a single department hid other team members/tasks.
 */
export const resolveEffectiveDepartmentFilter = (
  departmentItems: string[],
  currentDepartmentFilter: string
): string => {
  if (departmentItems.length === 0) return "All";
  if (currentDepartmentFilter !== "All" && departmentItems.includes(currentDepartmentFilter)) {
    return currentDepartmentFilter;
  }
  return "All";
};

/** Pasif = UserApp.isBlocked === true (users settings "Pasif"). */
export const isActiveKanbanUser = (user: {
  isBlocked?: boolean | null;
}): boolean => user.isBlocked !== true;

export const filterActiveKanbanUsers = <
  T extends { id?: string | null; isBlocked?: boolean | null }
>(
  users: T[]
): T[] => users.filter((u) => Boolean(u.id) && isActiveKanbanUser(u));

export const buildUniqueAssignees = (
  users: DepartmentUserLike[],
  _tasks: TaskAssigneeLike[],
  departmentFilter: string,
  /** When set (self + descendants), users in any matching department name are kept. */
  departmentMatchNames?: Set<string> | null
): Array<{ id: string; name: string }> => {
  const byId = new Map<string, string>();
  const matchNames =
    departmentMatchNames ??
    (departmentFilter !== "All" ? new Set([departmentFilter]) : null);

  // Active roster only — never reintroduce Pasif (isBlocked) users via Done-task history.
  for (const user of users) {
    if (!user.id) continue;
    if (!isActiveKanbanUser(user as { isBlocked?: boolean | null })) continue;
    const dept = user.departmentText?.trim() ?? "";
    if (matchNames && !matchNames.has(dept)) continue;
    const name = `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim();
    if (name) byId.set(user.id, name);
  }

  return Array.from(byId.entries())
    .map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name, "tr"));
};

/** Collect assignee user ids for one or more department names. */
export const collectUserIdsForDepartments = (
  departmentUserMap: Map<string, string[]>,
  departmentNames: Iterable<string>
): string[] => {
  const ids: string[] = [];
  const seen = new Set<string>();
  for (const name of departmentNames) {
    for (const id of departmentUserMap.get(name) ?? []) {
      if (seen.has(id)) continue;
      seen.add(id);
      ids.push(id);
    }
  }
  return ids;
};

export const resolveSelectedTeamRadio = (
  selectedRadio: number,
  availableRadios: number[],
  permissionsReady: boolean
): number => {
  if (!permissionsReady) return selectedRadio;
  if (availableRadios.includes(selectedRadio)) return selectedRadio;
  return availableRadios.includes(1) ? 1 : availableRadios[0] ?? 1;
};

export const mergeUsersById = <T extends { id?: string | null }>(
  ...groups: T[][]
): T[] => {
  const byId = new Map<string, T>();
  for (const group of groups) {
    for (const user of group) {
      if (!user.id || byId.has(user.id)) continue;
      byId.set(user.id, user);
    }
  }
  return Array.from(byId.values());
};

export const countUniqueAssignees = (tasks: TaskAssigneeLike[]): number => {
  const ids = new Set<string>();
  for (const task of tasks) {
    const id = task.AssigneeId?.trim();
    if (id) ids.add(id);
  }
  return ids.size;
};

export type TeamScopeStats = {
  people: number;
  tasks: number;
};

/**
 * Prefer apiKanbanGet(2) team payload.
 * Optional everyoneTasks filter is only a safety net when teamMemberIds is a
 * true team roster (never the admin "all users" list — that made Ekibim=Herkes
 * for admin + genel müdür).
 */
export const resolveEkibimTasks = <T extends { AssigneeId?: string | null }>(
  teamMemberIds: string[],
  teamRadioTasks: T[],
  everyoneTasks: T[] | null
): T[] => {
  const teamIds = new Set(teamMemberIds.filter(Boolean));
  if (everyoneTasks && teamIds.size > 0) {
    return everyoneTasks.filter((task) => {
      const id = task.AssigneeId?.trim();
      return Boolean(id && teamIds.has(id));
    });
  }
  return teamRadioTasks;
};
