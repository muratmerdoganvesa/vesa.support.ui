import { ReactNode } from "react";
import {
  BarChart2,
  ChevronDown,
  Folder,
  LayoutGrid,
  List,
  Plus,
  Search,
  SlidersHorizontal,
  Users,
  X,
} from "lucide-react";
import { Button } from "components/ui/button";
import { cn } from "lib/utils";
import type { UserAppDtoWithoutPhoto } from "api/generated";
import type { DepartmentTreeListItem } from "layouts/pages/ticketProjects/utils/departmentTree";
import type { TeamScopeStats } from "../utils/teamFilterHelpers";
import { PRIORITY_OPTIONS } from "../types/kanban.types";

type RadioItem = { value: number; label: string };
type AssigneeItem = { id: string; name: string };

type KanbanBoardShellProps = {
  children: ReactNode;
  projectLabel: string;
  taskCount: number;
  donePercent: number;
  overdueCount: number;
  overdueActive: boolean;
  onOpenProjectFilter: () => void;
  onToggleOverdue: () => void;
  viewMode: "kanban" | "list" | "people";
  onViewModeChange: (mode: "kanban" | "list" | "people") => void;
  onOpenStats: () => void;
  onAddCard: () => void;
  radioItems: RadioItem[];
  selectedRadio: number;
  onRadioChange: (value: number) => void;
  teamScopeStats: Record<number, TeamScopeStats>;
  ekibimTeamUsers: UserAppDtoWithoutPhoto[];
  assigneePoolUsers?: UserAppDtoWithoutPhoto[];
  showDepthControl: boolean;
  ekibimTeamDepth: 1 | 2;
  onDepthChange: (depth: 1 | 2) => void;
  scopeControlsDisabled?: boolean;
  typeItems: string[];
  currentFilter: string;
  onTypeFilter: (type: string) => void;
  typeCounts: Record<string, number>;
  departmentTreeItems: DepartmentTreeListItem[];
  departmentFilter: string;
  onDepartmentFilter: (value: string) => void;
  uniqueAssignees: AssigneeItem[];
  assigneeFilter: string;
  onAssigneeFilter: (value: string) => void;
  priorityFilter: string;
  onPriorityFilter: (value: string) => void;
  groupingLabel: string;
  searchTerm: string;
  onSearch: (value: string) => void;
  mobileFiltersOpen: boolean;
  onMobileFiltersOpenChange: (open: boolean) => void;
};

const selectClass =
  "h-9 min-w-[148px] max-w-[220px] rounded-lg border border-slate-200 bg-white px-3 text-[13px] text-slate-700 shadow-sm focus:border-[#5b6fd6] focus:outline-none focus:ring-2 focus:ring-[#5b6fd6]/15";

const KanbanBoardShell = ({
  children,
  projectLabel,
  taskCount,
  donePercent,
  overdueCount,
  overdueActive,
  onOpenProjectFilter,
  onToggleOverdue,
  viewMode,
  onViewModeChange,
  onOpenStats,
  onAddCard,
  radioItems,
  selectedRadio,
  onRadioChange,
  teamScopeStats,
  ekibimTeamUsers,
  assigneePoolUsers = [],
  showDepthControl,
  ekibimTeamDepth,
  onDepthChange,
  scopeControlsDisabled = false,
  typeItems,
  currentFilter,
  onTypeFilter,
  typeCounts,
  departmentTreeItems,
  departmentFilter,
  onDepartmentFilter,
  uniqueAssignees,
  assigneeFilter,
  onAssigneeFilter,
  priorityFilter,
  onPriorityFilter,
  groupingLabel,
  searchTerm,
  onSearch,
  mobileFiltersOpen,
  onMobileFiltersOpenChange,
}: KanbanBoardShellProps) => {
  const peopleCountFor = (value: number) => {
    // Prefer real team/pool roster size (includes people with 0 tasks).
    if (value === 1) return teamScopeStats[1]?.people ?? 1;
    if (value === 2) {
      const roster = ekibimTeamUsers.filter((u) => u.id).length;
      if (roster > 0) return roster;
    }
    if (value === 3) {
      const roster = assigneePoolUsers.filter((u) => u.id).length;
      if (roster > 0) return roster;
    }
    return teamScopeStats[value]?.people;
  };

  const filterControls = (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <div
          className="flex items-center gap-0.5 rounded-full bg-slate-100 p-1"
          role="group"
          aria-label="Ekip kapsamı"
        >
          {radioItems.map(({ value, label }) => {
            const isActive = selectedRadio === value;
            const count = peopleCountFor(value);
            return (
              <button
                key={value}
                type="button"
                onClick={() => onRadioChange(value)}
                className={cn(
                  "rounded-full px-3 py-1.5 text-[12px] font-semibold transition-colors",
                  isActive
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-700",
                  scopeControlsDisabled && "cursor-wait opacity-60"
                )}
                aria-pressed={isActive}
                aria-disabled={scopeControlsDisabled || undefined}
                aria-busy={scopeControlsDisabled || undefined}
              >
                {label}
                {count != null && (
                  <span className="ml-1.5 tabular-nums text-[11px] text-slate-400">{count}</span>
                )}
              </button>
            );
          })}
        </div>

        {showDepthControl && (
          <div
            className="flex items-center gap-0.5 rounded-full bg-slate-100 p-1"
            role="group"
            aria-label="Ekibim seviye derinliği"
            aria-busy={scopeControlsDisabled || undefined}
          >
            {([1, 2] as const).map((depth) => {
              const isActive = ekibimTeamDepth === depth;
              return (
                <button
                  key={depth}
                  type="button"
                  onClick={() => onDepthChange(depth)}
                  className={cn(
                    "rounded-full px-3 py-1.5 text-[12px] font-semibold transition-colors",
                    isActive
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-500 hover:text-slate-700",
                    scopeControlsDisabled && "cursor-wait opacity-60"
                  )}
                  aria-pressed={isActive}
                  aria-disabled={scopeControlsDisabled || undefined}
                  title={
                    depth === 1
                      ? "Organizasyon şemasındaki doğrudan bağlılar"
                      : "Doğrudan bağlılar + bir seviye daha"
                  }
                >
                  {depth === 1 ? "Direkt bağlı" : "2. Seviye"}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Görev türü">
          {typeItems.map((type) => {
            const isActive = currentFilter === type;
            const count = typeCounts[type] ?? 0;
            return (
              <button
                key={type}
                type="button"
                onClick={() => onTypeFilter(type)}
                className={cn(
                  "rounded-full px-3 py-1.5 text-[12px] font-semibold transition-colors",
                  isActive
                    ? "bg-[#5b6fd6] text-white shadow-sm"
                    : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
                )}
              >
                {type === "All" ? "Tümü" : type}
                <span className={cn("ml-1.5 tabular-nums", isActive ? "text-white/80" : "text-slate-400")}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <select
          className={selectClass}
          value={departmentFilter}
          onChange={(e) => onDepartmentFilter(e.target.value)}
          aria-label="Departman filtresi"
        >
          <option value="All">Departman: Tümü</option>
          {departmentTreeItems.map((item) => (
            <option key={item.id} value={item.name}>
              {`${"— ".repeat(item.depth)}${item.name}`}
            </option>
          ))}
        </select>

        <select
          className={selectClass}
          value={assigneeFilter}
          onChange={(e) => onAssigneeFilter(e.target.value)}
          aria-label="Atanan kişi filtresi"
        >
          <option value="All">Atanan kişi</option>
          <option value="__unassigned__">Atanmamış</option>
          {uniqueAssignees.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>

        <select
          className={selectClass}
          value={priorityFilter}
          onChange={(e) => onPriorityFilter(e.target.value)}
          aria-label="Öncelik filtresi"
        >
          <option value="All">Öncelik</option>
          {PRIORITY_OPTIONS.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>

        <div className="relative min-w-[180px] flex-1 sm:max-w-[240px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => onSearch(e.target.value)}
            placeholder="Görev ara..."
            aria-label="Görevlerde ara"
            className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-8 text-[13px] text-slate-700 shadow-sm placeholder:text-slate-400 focus:border-[#5b6fd6] focus:outline-none focus:ring-2 focus:ring-[#5b6fd6]/15"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => onSearch("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              aria-label="Aramayı temizle"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <span className="ml-auto hidden text-[12px] font-medium text-slate-500 sm:inline">
          Gruplama: <span className="font-semibold text-slate-700">{groupingLabel}</span>
        </span>
      </div>
    </>
  );

  return (
    <div
      className="flex h-full min-h-0 flex-col overflow-hidden bg-[#f3f4f6]"
      style={{ height: "calc(100vh - 156px)" }}
    >
      <div className="shrink-0 border-b border-slate-200/80 bg-[#f3f4f6] px-4 pb-3 pt-4 sm:px-6">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <button
              type="button"
              onClick={onOpenProjectFilter}
              className="mb-1 inline-flex items-center gap-1 text-[12px] text-slate-500 transition-colors hover:text-slate-700"
              aria-label="Proje filtrele"
            >
              <span>Ekip Planlama</span>
              <span className="text-slate-300">/</span>
              <span className="inline-flex items-center gap-1 font-medium text-slate-600">
                <Folder className="h-3 w-3" aria-hidden />
                <span className="max-w-[220px] truncate">{projectLabel}</span>
                <ChevronDown className="h-3 w-3 text-slate-400" aria-hidden />
              </span>
            </button>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <h1 className="text-[28px] font-semibold tracking-tight text-slate-900 sm:text-[32px]">
                Görev panosu
              </h1>

              <div className="flex flex-wrap items-center gap-3 text-[13px] text-slate-500">
                <span className="font-medium tabular-nums text-slate-600">{taskCount} görev</span>
                <span className="inline-flex items-center gap-2">
                  <span
                    className="relative h-1.5 w-28 overflow-hidden rounded-full bg-slate-200"
                    aria-hidden
                  >
                    <span
                      className="absolute inset-y-0 left-0 rounded-full bg-[#5b6fd6]"
                      style={{ width: `${Math.min(100, Math.max(0, donePercent))}%` }}
                    />
                  </span>
                  <span className="font-semibold tabular-nums text-slate-700">
                    %{donePercent} tamamlandı
                  </span>
                </span>
                {overdueCount > 0 && (
                  <button
                    type="button"
                    onClick={onToggleOverdue}
                    className={cn(
                      "font-semibold tabular-nums transition-colors",
                      overdueActive ? "text-red-700 underline" : "text-red-600 hover:text-red-700"
                    )}
                  >
                    {overdueCount} gecikmiş görev
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-sm lg:hidden"
              onClick={() => onMobileFiltersOpenChange(true)}
              aria-label="Filtreleri göster"
            >
              <SlidersHorizontal className="h-4 w-4" />
            </button>

            <div className="flex items-center rounded-lg border border-slate-200 bg-white p-0.5 shadow-sm">
              {(
                [
                  { id: "kanban", label: "Pano", icon: LayoutGrid },
                  { id: "list", label: "Liste", icon: List },
                  { id: "people", label: "Kişiler", icon: Users },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onViewModeChange(id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12px] font-semibold transition-colors",
                    viewMode === id
                      ? "bg-slate-900 text-white"
                      : "text-slate-500 hover:text-slate-800"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{label}</span>
                </button>
              ))}
              <button
                type="button"
                onClick={onOpenStats}
                className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12px] font-semibold text-slate-500 transition-colors hover:text-slate-800"
              >
                <BarChart2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">İstatistik</span>
              </button>
            </div>

            <Button
              type="button"
              onClick={onAddCard}
              className="h-9 gap-1.5 rounded-lg bg-[#5b6fd6] px-3.5 text-[13px] font-semibold text-white shadow-sm hover:bg-[#4f63c7]"
            >
              <Plus className="h-4 w-4" />
              Görev ekle
            </Button>
          </div>
        </div>

        <div className="hidden space-y-2.5 lg:block">{filterControls}</div>
      </div>

      {mobileFiltersOpen && (
        <>
          <div
            className="fixed inset-0 z-40 bg-slate-900/35 backdrop-blur-[1px] lg:hidden"
            onClick={() => onMobileFiltersOpenChange(false)}
          />
          <aside className="fixed inset-y-0 left-0 z-50 flex w-[min(100%,20rem)] flex-col overflow-y-auto bg-white p-4 shadow-xl lg:hidden">
            <div className="mb-4 flex items-center justify-between">
              <p className="text-sm font-semibold text-slate-800">Filtreler</p>
              <button
                type="button"
                onClick={() => onMobileFiltersOpenChange(false)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Filtreleri kapat"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3">{filterControls}</div>
          </aside>
        </>
      )}

      <div className="min-h-0 flex-1 overflow-auto px-3 py-4 sm:px-5">{children}</div>
    </div>
  );
};

export default KanbanBoardShell;
