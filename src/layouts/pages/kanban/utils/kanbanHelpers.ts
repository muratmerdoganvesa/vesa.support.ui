import { KanbanCard } from '../types/kanban.types';

export const generateNextId = (data: KanbanCard[]): number => {
    return Math.max(...data.map(item => item.Id), 0) + 1;
};

export const formatDate = (date: string | Date): string => {
    const d = new Date(date);
    return d.toLocaleDateString('tr-TR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
    });
};

export const formatDateTime = (date: string | Date): string => formatDate(date);

export const getPriorityWeight = (priority: string): number => {
    const weights = {
        'Low': 1,
        'Normal': 2,
        'High': 3,
        'Critical': 4,
        'Release Breaker': 5
    };
    return weights[priority as keyof typeof weights] || 0;
};

export const sortCardsByPriority = (cards: KanbanCard[]): KanbanCard[] => {
    return [...cards].sort((a, b) => getPriorityWeight(b.Priority) - getPriorityWeight(a.Priority));
};

export const getStatusProgress = (status: string): number => {
    const progress = {
        'Backlog': 0,
        'Realization': 25,
        'UAT': 50,
        'Preparation': 75,
        'Done': 100
    };
    return progress[status as keyof typeof progress] || 0;
};

export const calculateTeamWorkload = (cards: KanbanCard[]): Record<string, number> => {
    const workload: Record<string, number> = {};

    cards.forEach(card => {
        if (card.Status !== 'Done') {
            const assignee = card.Assignee;
            workload[assignee] = (workload[assignee] || 0) + 1; // Count tasks instead of hours
        }
    });

    return workload;
};

export const getHighPriorityCards = (cards: KanbanCard[]): KanbanCard[] => {
    return cards.filter(card =>
        card.Priority === 'Critical' || card.Priority === 'Release Breaker'
    );
};

export const isGuid = (id: string): boolean => {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
};

/** Tiny card corner stamp: "11.12 22:28" */
export const formatCreatedAtTiny = (date?: string | Date | null): string | null => {
    if (!date) return null;
    const d = date instanceof Date ? date : new Date(date);
    if (Number.isNaN(d.getTime())) return null;
    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const hh = String(d.getHours()).padStart(2, "0");
    const mi = String(d.getMinutes()).padStart(2, "0");
    return `${dd}.${mm} ${hh}:${mi}`;
};

type NewestFirstCard = {
    Id?: string | number | null;
    RankId?: string | number | null;
    createdDate?: string | null;
};

/** Newest created first; RankId / Id as stable tie-breakers. */
export const compareKanbanNewestFirst = (a: NewestFirstCard, b: NewestFirstCard): number => {
    const ta = a.createdDate ? Date.parse(a.createdDate) : Number.NaN;
    const tb = b.createdDate ? Date.parse(b.createdDate) : Number.NaN;
    const aValid = !Number.isNaN(ta);
    const bValid = !Number.isNaN(tb);
    if (aValid && bValid && ta !== tb) return tb - ta;
    if (aValid !== bValid) return aValid ? -1 : 1;

    const rankCmp = String(b.RankId ?? "").localeCompare(String(a.RankId ?? ""));
    if (rankCmp !== 0) return rankCmp;

    return String(b.Id ?? "").localeCompare(String(a.Id ?? ""));
};

export const sortKanbanNewestFirst = <T extends NewestFirstCard>(cards: T[]): T[] =>
    [...cards].sort(compareKanbanNewestFirst);

/** Lexicographically descending rank suitable for "newest on top" boards. */
export const createKanbanRankId = (): string => {
    const ticks = Date.now().toString().padStart(19, "0");
    const suffix = Math.random().toString(16).slice(2, 10);
    return `${ticks}0000${suffix}`;
};