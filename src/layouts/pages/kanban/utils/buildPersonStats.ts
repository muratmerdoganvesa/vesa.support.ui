import { KanbanTasksListDtoFixed } from "./fetchKanbanData";

export type KanbanStatus = "Backlog" | "Realization" | "UAT" | "Preparation" | "Done";

export const KANBAN_STATUSES: KanbanStatus[] = [
  "Backlog",
  "Realization",
  "UAT",
  "Preparation",
  "Done",
];

export type PersonKanbanStats = {
  userId: string;
  name: string;
  total: number;
  byStatus: Record<KanbanStatus, number>;
  criticalCount: number;
  donePercent: number;
  activeCount: number;
};

export type PersonRosterEntry = {
  userId: string;
  name: string;
};

const EMPTY_BY_STATUS: Record<KanbanStatus, number> = {
  Backlog: 0,
  Realization: 0,
  UAT: 0,
  Preparation: 0,
  Done: 0,
};

const displayName = (user: {
  firstName?: string | null;
  lastName?: string | null;
  userName?: string | null;
  id?: string | null;
}): string => {
  const full = `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim();
  if (full) return full;
  if (user.userName?.trim()) return user.userName.trim();
  return user.id ?? "";
};

export const toPersonRoster = (
  users: Array<{
    id?: string | null;
    firstName?: string | null;
    lastName?: string | null;
    userName?: string | null;
  }>
): PersonRosterEntry[] =>
  users
    .filter((u): u is typeof u & { id: string } => Boolean(u.id))
    .map((u) => ({ userId: u.id, name: displayName(u) }));

export const buildPersonStats = (
  tasks: KanbanTasksListDtoFixed[],
  roster?: PersonRosterEntry[]
): PersonKanbanStats[] => {
  const map = new Map<string, PersonKanbanStats>();

  const ensurePerson = (userId: string, name: string) => {
    const existing = map.get(userId);
    if (existing) return existing;
    const person: PersonKanbanStats = {
      userId,
      name,
      total: 0,
      byStatus: { ...EMPTY_BY_STATUS },
      criticalCount: 0,
      donePercent: 0,
      activeCount: 0,
    };
    map.set(userId, person);
    return person;
  };

  if (roster) {
    for (const entry of roster) {
      if (!entry.userId) continue;
      ensurePerson(entry.userId, entry.name || entry.userId);
    }
  }

  for (const task of tasks) {
    if (!task.AssigneeId || !task.Assignee) continue;

    const person = ensurePerson(task.AssigneeId, task.Assignee);
    person.total += 1;

    const status = task.Status as KanbanStatus;
    if (KANBAN_STATUSES.includes(status)) {
      person.byStatus[status] = (person.byStatus[status] ?? 0) + 1;
    }

    // Critical badge: only open (non-Done) work
    if (
      (task.Priority === "Critical" || task.Priority === "Release Breaker") &&
      task.Status !== "Done"
    ) {
      person.criticalCount += 1;
    }
  }

  const result = roster
    ? Array.from(map.values())
    : Array.from(map.values()).filter((p) => p.total >= 1);

  for (const p of result) {
    p.donePercent = p.total > 0 ? Math.round((p.byStatus.Done / p.total) * 100) : 0;
    p.activeCount = p.total - p.byStatus.Done;
  }

  result.sort(
    (a, b) =>
      b.donePercent - a.donePercent ||
      b.total - a.total ||
      a.name.localeCompare(b.name, "tr")
  );

  return result;
};
