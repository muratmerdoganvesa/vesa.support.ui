import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import { KANBAN_COLUMNS, TYPE_OPTIONS, STATUS_OPTIONS, PRIORITY_OPTIONS, getStatusLabel } from "./types/kanban.types";
import KanbanBoard from "./components/KanbanBoard";
import AllProjectsBoard from "./components/AllProjectsBoard";
import KanbanBoardShell from "./components/KanbanBoardShell";
import ProjectFilterDialog from "./components/ProjectFilterDialog";
import PeopleStatsView from "./components/PeopleStatsView";
// import KanbanCalendarView from "./components/KanbanCalendarView"; // takvim görünümü devre dışı
import KanbanStatsDialog from "./components/KanbanStatsDialog";
import { useProjectCatalog } from "./hooks/useProjectCatalog";
import {
  buildPersonStats,
  findAssigneesOutsideRoster,
  toPersonRoster,
} from "./utils/buildPersonStats";
import { isOverdue, isDueToday, isDueThisWeek, formatDueDate, getDueDateStatus } from "./utils/dueDateHelpers";

import {
  KanbanApi,
  KanbanTasksInsertDto,
  KanbanTasksListDto,
  KanbanTasksUpdateDto,
  UserApi,
  UserAppDtoWithoutPhoto,
  UserCalendarApi,
  TicketProjectsListDto,
} from "api/generated";
import { KanbanTasksListDtoFixed, mapKanbanItem } from "./utils/fetchKanbanData";
import getConfiguration from "confiuration";
import { useAlert } from "../hooks/useAlert";
import { useBusy } from "../hooks/useBusy";
import { createKanbanRankId, formatDate, isGuid } from "./utils/kanbanHelpers";
import { getBoardBasePath, getCardDeepLinkPath } from "./utils/deepLinkHelpers";
import {
  buildDepartmentItems,
  buildDepartmentUserMap,
  buildUniqueAssignees,
  collectUserIdsForDepartments,
  countUniqueAssignees,
  filterActiveKanbanUsers,
  mergeUsersById,
  resolveEffectiveDepartmentFilter,
  resolveSelectedTeamRadio,
  type TeamScopeStats,
} from "./utils/teamFilterHelpers";
import { fetchTicketDepartments } from "layouts/pages/ticketProjects/api/fetchTicketDepartments";
import {
  buildDepartmentTree,
  buildRelevantDepartmentNodes,
  flattenDepartmentTree,
  getSelfAndDescendantNames,
  type DepartmentNode,
  type DepartmentTreeListItem,
} from "layouts/pages/ticketProjects/utils/departmentTree";
import {
  KANBAN_BRAND,
  kanbanActiveCountClass,
  kanbanActiveFilterClass,
  kanbanIdleCountClass,
  kanbanIdleFilterClass,
} from "./utils/kanbanTheme";
import {
  Plus,
  Search,
  X,
  LayoutGrid,
  List,
  Layers,
  Users,
  Tag,
  SlidersHorizontal,
  AlertTriangle,
  User,
  Folder,
  Check,
  ChevronDown,
  ChevronUp,
  Building2,
  // CalendarDays, // takvim görünümü devre dışı
  CalendarClock,
  Clock,
  BarChart2,
} from "lucide-react";
import { Button } from "components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "components/ui/tooltip";
import { cn } from "lib/utils";
import KanbanTaskDialog from "./components/KanbanTaskDialog";


// ─── Type colour map ──────────────────────────────────────────────────────────

const TYPE_COLORS: Record<string, string> = {
  Task: "#3b82f6",
  "Proje Planlama": "#8b5cf6",
  Proje: "#8b5cf6",
  Destek: "#f59e0b",
  CR: "#6366f1",
  Bug: "#ef4444",
  Günlük: "#22c55e",
  Ticket: "#0ea5e9",
};

// ─── Priority colour map ──────────────────────────────────────────────────────

const PRIORITY_COLORS: Record<string, string> = {
  Critical: "#ef4444",
  "Release Breaker": "#dc2626",
  High: "#f59e0b",
  Normal: "#3b82f6",
  Low: "#22c55e",
};

// ─── Project label helper ─────────────────────────────────────────────────────

const getProjectLabel = (p: TicketProjectsListDto) =>
  p.subProjectName ? `${p.name} - ${p.subProjectName}` : p.name ?? "";


// ─── List-view table ──────────────────────────────────────────────────────────

type ListSortCol =
  | "Summary"
  | "Type"
  | "Priority"
  | "Status"
  | "Assignee"
  | "creatorName"
  | "dueDate"
  | "createdDate"
  | "projectName";

type ListSortDir = "asc" | "desc";

const LIST_PAGE_SIZE_OPTIONS = [10, 20, 50] as const;

const PRIORITY_SORT_ORDER: Record<string, number> = {
  "Release Breaker": 0,
  Critical: 1,
  High: 2,
  Normal: 3,
  Low: 4,
};

const ListView = ({
  data,
  showProjectName = false,
  onRowClick,
}: {
  data: KanbanTasksListDtoFixed[];
  showProjectName?: boolean;
  onRowClick?: (row: KanbanTasksListDtoFixed) => void;
}) => {
  const [sortCol, setSortCol] = useState<ListSortCol>("createdDate");
  const [sortDir, setSortDir] = useState<ListSortDir>("desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(20);

  useEffect(() => { setPage(1); }, [data]);

  const handleSortCol = (col: ListSortCol) => {
    if (sortCol === col) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortCol(col);
      setSortDir("asc");
    }
    setPage(1);
  };

  const sorted = useMemo(() => [...data].sort((a, b) => {
    let cmp = 0;
    switch (sortCol) {
      case "Summary":     cmp = (a.Summary ?? "").localeCompare(b.Summary ?? "", "tr"); break;
      case "Type":        cmp = (a.Type ?? "").localeCompare(b.Type ?? "", "tr"); break;
      case "Priority":    cmp = (PRIORITY_SORT_ORDER[a.Priority] ?? 99) - (PRIORITY_SORT_ORDER[b.Priority] ?? 99); break;
      case "Status":      cmp = (a.Status ?? "").localeCompare(b.Status ?? "", "tr"); break;
      case "Assignee":    cmp = (a.Assignee ?? "").localeCompare(b.Assignee ?? "", "tr"); break;
      case "creatorName": cmp = (a.creatorName ?? "").localeCompare(b.creatorName ?? "", "tr"); break;
      case "projectName": cmp = (a.projectName ?? "").localeCompare(b.projectName ?? "", "tr"); break;
      case "dueDate":     cmp = (a.dueDate ?? "").localeCompare(b.dueDate ?? ""); break;
      case "createdDate": cmp = (a.createdDate ?? "").localeCompare(b.createdDate ?? ""); break;
    }
    return sortDir === "asc" ? cmp : -cmp;
  }), [data, sortCol, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const paged = sorted.slice((page - 1) * pageSize, page * pageSize);
  const colSpanCount = showProjectName ? 9 : 8;

  const getSortIcon = (col: ListSortCol) => {
    if (sortCol !== col)
      return <ChevronDown className="w-3 h-3 opacity-20" aria-hidden />;
    return sortDir === "asc"
      ? <ChevronUp className="w-3 h-3 text-[#3e5d8f]" aria-hidden />
      : <ChevronDown className="w-3 h-3 text-[#3e5d8f]" aria-hidden />;
  };

  const renderSortableTh = (col: ListSortCol, label: string) => (
    <th
      key={col}
      className="px-4 py-3 text-left cursor-pointer select-none hover:text-[#3e5d8f] transition-colors"
      onClick={() => handleSortCol(col)}
      aria-sort={sortCol === col ? (sortDir === "asc" ? "ascending" : "descending") : "none"}
    >
      <span className="inline-flex items-center gap-1 text-xs uppercase font-semibold tracking-wide">
        {label}
        {getSortIcon(col)}
      </span>
    </th>
  );

  const pageNumbers = Array.from({ length: totalPages }, (_, i) => i + 1)
    .filter((p) => p === 1 || p === totalPages || Math.abs(p - page) <= 1)
    .reduce<(number | "...")[]>((acc, p, idx, arr) => {
      if (idx > 0 && p - (arr[idx - 1] as number) > 1) acc.push("...");
      acc.push(p);
      return acc;
    }, []);

  return (
    <TooltipProvider delayDuration={300}>
    <div className="flex flex-col gap-3">
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
              {renderSortableTh("Summary", "Özet")}
              {showProjectName && renderSortableTh("projectName", "Proje")}
              {renderSortableTh("Type", "Tür")}
              {renderSortableTh("Priority", "Öncelik")}
              {renderSortableTh("Status", "Durum")}
              {renderSortableTh("Assignee", "Atanan")}
              {renderSortableTh("creatorName", "Oluşturan")}
              {renderSortableTh("dueDate", "Son Tarih")}
              {renderSortableTh("createdDate", "Oluşturulma")}
            </tr>
          </thead>
          <tbody>
            {paged.length === 0 ? (
              <tr>
                <td colSpan={colSpanCount} className="px-4 py-10 text-center text-slate-400 text-xs">
                  Görev bulunamadı
                </td>
              </tr>
            ) : (
              paged.map((row) => {
                const dueSt = getDueDateStatus(row);
                const rowOverdue = dueSt === "overdue";
                return (
                  <tr
                    key={row.Id}
                    onClick={() => onRowClick?.(row)}
                    onKeyDown={(e) => e.key === "Enter" && onRowClick?.(row)}
                    tabIndex={onRowClick ? 0 : undefined}
                    role={onRowClick ? "button" : undefined}
                    aria-label={onRowClick ? `${row.Summary} görevini düzenle` : undefined}
                    className={cn(
                      "border-b border-slate-100 transition-colors",
                      rowOverdue && "bg-red-50/40",
                      onRowClick && "hover:bg-slate-50 cursor-pointer focus-visible:outline-none focus-visible:bg-[rgba(62,93,143,0.08)]",
                    )}
                  >
                    <td className="px-4 py-3 text-slate-700 font-medium max-w-xs">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span className="block truncate cursor-default">
                            {row.Summary}
                          </span>
                        </TooltipTrigger>
                        <TooltipContent side="top" className="max-w-sm">
                          <p className="text-xs leading-relaxed">{row.Summary}</p>
                        </TooltipContent>
                      </Tooltip>
                    </td>
                    {showProjectName && (
                      <td className="px-4 py-3">
                        {row.projectName ? (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium bg-[rgba(62,93,143,0.08)] text-[#3e5d8f] whitespace-nowrap">
                            <Folder className="w-3 h-3 shrink-0" aria-hidden />
                            {row.projectName}
                          </span>
                        ) : (
                          <span className="text-slate-300 text-xs">—</span>
                        )}
                      </td>
                    )}
                    <td className="px-4 py-3">
                      <span
                        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-semibold"
                        style={{
                          backgroundColor: `${TYPE_COLORS[row.Type] ?? "#94a3b8"}18`,
                          color: TYPE_COLORS[row.Type] ?? "#64748b",
                        }}
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: TYPE_COLORS[row.Type] ?? "#94a3b8" }}
                        />
                        {row.Type}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className="inline-flex items-center gap-1 text-xs font-semibold"
                        style={{ color: PRIORITY_COLORS[row.Priority] ?? "#64748b" }}
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: PRIORITY_COLORS[row.Priority] ?? "#94a3b8" }}
                        />
                        {row.Priority}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 bg-slate-100 text-slate-600 text-xs rounded-full border border-slate-200">
                        {getStatusLabel(row.Status)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-full bg-[rgba(62,93,143,0.14)] text-[#3e5d8f] text-[9px] font-bold flex items-center justify-center shrink-0">
                          {(row.Assignee ?? "?")[0]?.toUpperCase()}
                        </div>
                        <span className="text-slate-600 text-xs">{row.Assignee}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600 text-xs whitespace-nowrap">
                      {row.creatorName ?? "—"}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {row.dueDate ? (
                        <span className={cn(
                          "inline-flex items-center gap-1 text-xs font-semibold",
                          dueSt === "overdue"  && "text-red-600",
                          dueSt === "dueToday" && "text-orange-500",
                          dueSt === "dueSoon"  && "text-amber-600",
                          dueSt === "ok"       && "text-slate-500",
                        )}>
                          {(dueSt === "overdue" || dueSt === "dueToday") && (
                            <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden />
                          )}
                          {formatDueDate(row.dueDate)}
                        </span>
                      ) : (
                        <span className="text-slate-300 text-xs">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-500 text-xs whitespace-nowrap">
                      {row.createdDate
                        ? formatDate(row.createdDate)
                        : "—"}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Sayfalama */}
      {sorted.length > 0 && (
        <div className="flex items-center justify-between px-1 flex-wrap gap-2">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>Sayfa başı:</span>
            <select
              value={pageSize}
              onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}
              aria-label="Sayfa başı kayıt sayısı"
              className="h-7 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-[rgba(62,93,143,0.2)]"
            >
              {LIST_PAGE_SIZE_OPTIONS.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <span className="text-slate-400 tabular-nums">
              {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, sorted.length)} / {sorted.length} görev
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setPage(1)}
              disabled={page === 1}
              aria-label="İlk sayfa"
              className="w-7 h-7 flex items-center justify-center rounded-md border border-slate-200 text-slate-500 text-xs hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >«</button>
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              aria-label="Önceki sayfa"
              className="w-7 h-7 flex items-center justify-center rounded-md border border-slate-200 text-slate-500 text-xs hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >‹</button>

            {pageNumbers.map((p, i) =>
              p === "..." ? (
                <span key={`ellipsis-${i}`} className="w-7 h-7 flex items-center justify-center text-slate-400 text-xs">…</span>
              ) : (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPage(p as number)}
                  aria-label={`Sayfa ${p}`}
                  aria-current={page === p ? "page" : undefined}
                  className={cn(
                    "w-7 h-7 flex items-center justify-center rounded-md text-xs font-medium transition-colors border",
                    page === p
                      ? "text-white border-transparent"
                      : "border-slate-200 text-slate-600 hover:bg-slate-50"
                  )}
                  style={page === p ? { backgroundColor: KANBAN_BRAND.primary } : undefined}
                >{p}</button>
              )
            )}

            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              aria-label="Sonraki sayfa"
              className="w-7 h-7 flex items-center justify-center rounded-md border border-slate-200 text-slate-500 text-xs hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >›</button>
            <button
              type="button"
              onClick={() => setPage(totalPages)}
              disabled={page === totalPages}
              aria-label="Son sayfa"
              className="w-7 h-7 flex items-center justify-center rounded-md border border-slate-200 text-slate-500 text-xs hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >»</button>
          </div>
        </div>
      )}
    </div>
    </TooltipProvider>
  );
};

// ─── Default form state ───────────────────────────────────────────────────────

const DEFAULT_FORM = {
  Status: "Backlog",
  Type: "Task",
  Priority: "Normal",
  Assignee: "",
  AssigneeId: "",
  Summary: "",
  Description: "",
  Tags: "",
  RankId: "1",
  projectId: "",
  dueDate: "",
};

// ─── Selection step type ──────────────────────────────────────────────────────

// ─── View context type ────────────────────────────────────────────────────────

type ViewContext = "single" | "all-projects" | "no-project";

// ─── Page component ───────────────────────────────────────────────────────────

function KanbanPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { cardId: routeCardId } = useParams<{ boardKey?: string; cardId?: string }>();
  const [searchParams] = useSearchParams();
  const selectedRadioRef = useRef<number>(2);
  const deepLinkOpenedRef = useRef<string | null>(null);
  const [boardReady, setBoardReady] = useState(false);
  /** Disables Kendim/Ekibim/Herkes + depth toggles while a scope fetch is in flight */
  const [scopeLoading, setScopeLoading] = useState(false);
  const pendingScopeRef = useRef<{ radio?: number; depth?: 1 | 2 } | null>(null);

  const deepLinkCardId = routeCardId || searchParams.get("cardId") || undefined;

  // ── Project filter dialog state ───────────────────────────────────────────
  const [projectFilterOpen, setProjectFilterOpen] = useState(false);

  // ── Project selection state ───────────────────────────────────────────────
  const [selectedTicketProject, setSelectedTicketProject] = useState<TicketProjectsListDto | null>(null);

  // ── Board data ────────────────────────────────────────────────────────────
  /** Atama havuzu: admin için Herkes (tüm kullanıcılar), yönetici için ekip */
  const [assigneeData, setAssigneeData] = useState<UserAppDtoWithoutPhoto[]>([]);
  /** Ekibim roster: admin+genel müdür dahil yalnızca yönetilen ekip (Herkes ile karışmaz) */
  const [ekibimTeamUsers, setEkibimTeamUsers] = useState<UserAppDtoWithoutPhoto[]>([]);
  /** Full VESA department hierarchy (parentDepartmentId) for sidebar tree */
  const [departmentHierarchy, setDepartmentHierarchy] = useState<DepartmentNode[]>([]);
  const [allData, setAllData] = useState<KanbanTasksListDtoFixed[]>([]);
  const [filteredData, setFilteredData] = useState<KanbanTasksListDtoFixed[]>([]);
  const [currentFilter, setCurrentFilter] = useState<string>("All");
  const [currentPriorityFilter, setCurrentPriorityFilter] = useState<string>("All");
  const [currentAssigneeFilter, setCurrentAssigneeFilter] = useState<string>("All");
  const [currentDepartmentFilter, setCurrentDepartmentFilter] = useState<string>("All");
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [selectedRadio, setSelectedRadio] = useState<number>(2);
  /** Ekibim derinliği: 1 = direkt yönetilen kök (default), 2 = + bir seviye alt */
  const [ekibimTeamDepth, setEkibimTeamDepth] = useState<1 | 2>(1);
  const [hasPerm, setHasPerm] = useState(false);
  const [isManager, setIsManager] = useState(false);
  const [permissionsReady, setPermissionsReady] = useState(false);
  const [teamScopeStats, setTeamScopeStats] = useState<Record<number, TeamScopeStats>>({});
  const [viewMode, setViewMode] = useState<"kanban" | "list" | "people">("kanban");
  const assigneeDataRef = useRef<UserAppDtoWithoutPhoto[]>([]);
  const ekibimTeamUsersRef = useRef<UserAppDtoWithoutPhoto[]>([]);
  const ekibimTeamDepthRef = useRef<1 | 2>(1);
  const isAdminUserRef = useRef(false);
  const [viewContext] = useState<ViewContext>("all-projects");
  const [currentProjectFilter, setCurrentProjectFilter] = useState<string>("All");
  const [currentDueDateFilter, setCurrentDueDateFilter] = useState<"All" | "overdue" | "today" | "thisWeek" | "noDueDate">("All");
  const [isMobile, setIsMobile] = useState(false);

  // ── Mobile filters drawer ─────────────────────────────────────────────────
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // ── Stats dialog state ────────────────────────────────────────────────────
  const [statsDialogOpen, setStatsDialogOpen] = useState(false);

  // ── Custom dialog state ───────────────────────────────────────────────────
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<"add" | "edit">("add");
  const [dialogForm, setDialogForm] = useState({ ...DEFAULT_FORM });
  const [editCardId, setEditCardId] = useState<string>("");
  const [editCardCreatorId, setEditCardCreatorId] = useState<string>("");
  const [currentUserId, setCurrentUserId] = useState<string>("");
  const [isAdminUser, setIsAdminUser] = useState<boolean>(false);
  const [dialogErrors, setDialogErrors] = useState<Record<string, string>>({});

  const dispatchAlert = useAlert();
  const dispatchBusy = useBusy();

  // ── Keep ref in sync ──────────────────────────────────────────────────────

  useEffect(() => {
    selectedRadioRef.current = selectedRadio;
  }, [selectedRadio]);

  useEffect(() => {
    assigneeDataRef.current = assigneeData;
  }, [assigneeData]);

  useEffect(() => {
    ekibimTeamUsersRef.current = ekibimTeamUsers;
  }, [ekibimTeamUsers]);

  useEffect(() => {
    ekibimTeamDepthRef.current = ekibimTeamDepth;
  }, [ekibimTeamDepth]);

  useEffect(() => {
    isAdminUserRef.current = isAdminUser;
  }, [isAdminUser]);

  /** Sidebar / departman filtresi: Ekibim'de ekip roster, Herkes'te atama havuzu */
  const scopeUserDirectory = useMemo(
    () => (selectedRadio === 2 ? ekibimTeamUsers : assigneeData),
    [selectedRadio, ekibimTeamUsers, assigneeData]
  );

  // ── Mobile detection ──────────────────────────────────────────────────────

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth <= 800);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  // ── Support navigating in with a pre-selected project (deep-link) ────────

  useEffect(() => {
    if (location.state?.selectedTicketProject) {
      const proj = location.state.selectedTicketProject as TicketProjectsListDto;
      setSelectedTicketProject(proj);
      if (proj?.id) setCurrentProjectFilter(proj.id);
      return;
    }

    const projectIdFromQuery = searchParams.get("projectId");
    if (projectIdFromQuery) {
      setCurrentProjectFilter(projectIdFromQuery);
    }
  }, [location.state, searchParams]);

  // ── Permissions + current user identity ──────────────────────────────────

  useEffect(() => {
    const loadPermissions = async () => {
      try {
        const calendarApi = new UserCalendarApi(getConfiguration());
        const userApi = new UserApi(getConfiguration());
        const [permRes, managerRes, detailRes] = await Promise.allSettled([
          calendarApi.apiUserCalendarCheckOtherDeptpermGet(),
          calendarApi.apiUserCalendarCheckUserIsManagerGet(),
          userApi.apiUserGetLoginUserDetailGet(),
        ]);

        let detailHasPerm: boolean | null = null;
        let detailIsTeamLeader = false;

        if (detailRes.status === "fulfilled") {
          const d = detailRes.value.data;
          setCurrentUserId(d.id ?? "");
          setIsAdminUser(Boolean(d.isSystemAdmin) || Boolean(d.isKanbanAdmin));
          detailHasPerm = Boolean(d.hasOtherDeptCalendarPerm);
          detailIsTeamLeader = Boolean(d.isTeamLeader);
        } else {
          try {
            const [userRes, adminRes] = await Promise.all([
              userApi.apiUserGetLoginUserGet(),
              userApi.apiUserCheckIsAdminGet(),
            ]);
            setCurrentUserId(userRes.data.id);
            setIsAdminUser(Boolean(adminRes.data));
          } catch {
            /* ignore */
          }
        }

        const calendarHasPerm =
          permRes.status === "fulfilled" ? Boolean(permRes.value.data.perm) : false;
        const calendarIsManager =
          managerRes.status === "fulfilled" ? Boolean(managerRes.value.data.perm) : false;

        // Prefer login-user settings; fall back to calendar permission checks.
        setHasPerm(detailHasPerm ?? calendarHasPerm);
        setIsManager(calendarIsManager || detailIsTeamLeader);
      } finally {
        setPermissionsReady(true);
      }
    };
    void loadPermissions();
  }, []);

  // ── Department hierarchy (parent/child) for sidebar tree ──────────────────

  useEffect(() => {
    let cancelled = false;
    const loadHierarchy = async () => {
      try {
        const nodes = await fetchTicketDepartments();
        if (!cancelled) setDepartmentHierarchy(nodes);
      } catch (error) {
        console.error("Error loading department hierarchy for kanban:", error);
      }
    };
    void loadHierarchy();
    return () => {
      cancelled = true;
    };
  }, []);

  // ── Derived stats ─────────────────────────────────────────────────────────

  const stats = useMemo(() => {
    const count = (status: string) => filteredData.filter((d) => d.Status === status).length;
    const total = filteredData.length;
    const doneCount = count("Done");
    const criticalCount = filteredData.filter(
      (d) => d.Priority === "Critical" || d.Priority === "Release Breaker"
    ).length;
    const overdueCount = filteredData.filter((d) => isOverdue(d)).length;
    return {
      toplam: total,
      backlog: count("Backlog"),
      realization: count("Realization"),
      uat: count("UAT"),
      preparation: count("Preparation"),
      done: doneCount,
      donePercent: total > 0 ? Math.round((doneCount / total) * 100) : 0,
      criticalCount,
      overdueCount,
    };
  }, [filteredData]);

  // ── allData pre-filtered by the active project filter (used for sidebar counts) ──

  const sidebarBaseData = useMemo(() => {
    if (currentProjectFilter === "All") return allData;
    if (currentProjectFilter === "__no_project__")
      return allData.filter((d) => !d.projectId);
    return allData.filter((d) => d.projectId === currentProjectFilter);
  }, [allData, currentProjectFilter]);

  // ── Unique types from loaded data ─────────────────────────────────────────

  const uniqueTypes = useMemo(() => {
    const types = new Set(sidebarBaseData.map((d) => d.Type).filter(Boolean));
    return Array.from(types);
  }, [sidebarBaseData]);

  const departmentUserMap = useMemo(
    () => buildDepartmentUserMap(scopeUserDirectory),
    [scopeUserDirectory]
  );

  const departmentItems = useMemo(
    () => buildDepartmentItems(departmentUserMap, sidebarBaseData),
    [departmentUserMap, sidebarBaseData]
  );

  const relevantDepartmentNodes = useMemo(
    () => buildRelevantDepartmentNodes(departmentHierarchy, departmentItems),
    [departmentHierarchy, departmentItems]
  );

  const departmentTreeItems = useMemo((): DepartmentTreeListItem[] => {
    if (relevantDepartmentNodes.length === 0) {
      return departmentItems.map((name): DepartmentTreeListItem => ({
        id: `orphan:${name}`,
        name,
        parentId: null as string | null,
        depth: 0,
        hasChildren: false,
        count: (departmentUserMap.get(name) ?? []).filter((id) =>
          sidebarBaseData.some((t) => t.AssigneeId === id)
        ).length,
      }));
    }

    return flattenDepartmentTree(buildDepartmentTree(relevantDepartmentNodes)).map((node) => {
      const matchNames = getSelfAndDescendantNames(relevantDepartmentNodes, node.name);
      const userIds = collectUserIdsForDepartments(departmentUserMap, matchNames);
      const count = sidebarBaseData.filter(
        (t) => t.AssigneeId && userIds.includes(t.AssigneeId)
      ).length;
      return {
        id: node.id,
        name: node.name,
        parentId: node.parentId,
        depth: node.depth,
        hasChildren: node.children.length > 0,
        count,
      };
    });
  }, [relevantDepartmentNodes, departmentItems, departmentUserMap, sidebarBaseData]);

  // Always offer "Tümü" so a single department is never forced on the team view.
  const showDepartmentAll = departmentTreeItems.length > 0;

  const effectiveDepartmentFilter = useMemo(
    () =>
      resolveEffectiveDepartmentFilter(
        departmentTreeItems.map((d) => d.name),
        currentDepartmentFilter
      ),
    [departmentTreeItems, currentDepartmentFilter]
  );

  const effectiveDepartmentMatchNames = useMemo(() => {
    if (effectiveDepartmentFilter === "All") return null;
    if (relevantDepartmentNodes.length === 0) {
      return new Set([effectiveDepartmentFilter]);
    }
    return getSelfAndDescendantNames(relevantDepartmentNodes, effectiveDepartmentFilter);
  }, [effectiveDepartmentFilter, relevantDepartmentNodes]);

  const departmentFilteredBaseData = useMemo(() => {
    if (effectiveDepartmentFilter === "All" || !effectiveDepartmentMatchNames) {
      return sidebarBaseData;
    }
    const userIds = collectUserIdsForDepartments(
      departmentUserMap,
      effectiveDepartmentMatchNames
    );
    return sidebarBaseData.filter((d) => userIds.includes(d.AssigneeId));
  }, [
    sidebarBaseData,
    effectiveDepartmentFilter,
    effectiveDepartmentMatchNames,
    departmentUserMap,
  ]);

  // ── Data fetchers ─────────────────────────────────────────────────────────

  const loadDepartmentCalendarUsers = async (): Promise<UserAppDtoWithoutPhoto[]> => {
    const conf = getConfiguration();
    const userApi = new UserApi(conf);
    const calendarApi = new UserCalendarApi(conf);

    try {
      const departmentRes = await userApi.apiUserUserDepartmentGet();
      const userDepartment = departmentRes.data;
      const departmentId = userDepartment?.id;
      const departmentText = userDepartment?.departmentText ?? undefined;
      if (!departmentId) return [];

      const teamRes = await calendarApi.apiUserCalendarGetUsersByDepartmentAndLevelGet(
        departmentId
      );
      return (teamRes.data ?? []).map((user) => ({
        id: user.id ?? undefined,
        firstName: user.firstName ?? undefined,
        lastName: user.lastName ?? undefined,
        departmentText,
        userName: user.userName ?? undefined,
        email: user.email ?? undefined,
      }));
    } catch (error) {
      console.error("Error loading department team users for kanban:", error);
      return [];
    }
  };

  /**
   * Ekibim kullanıcı listesi — admin/genel müdür olsa bile teamScope=true.
   * teamDepth 1|2 ile sınırlı; calendar merge yok (şişirmeyi önler).
   */
  const loadEkibimTeamUsers = async (
    depth: 1 | 2 = ekibimTeamDepthRef.current
  ): Promise<UserAppDtoWithoutPhoto[]> => {
    const kanbanApi = new KanbanApi(getConfiguration());
    const teamScopeRes = await kanbanApi.apiKanbanGetUsersByAdminAndManagerGet({
      params: { teamScope: true, teamDepth: depth },
    });
    return teamScopeRes.data ?? [];
  };

  /** Atama havuzu — admin için tüm aktif kullanıcılar (görev oluşturma / Herkes filtresi) */
  const loadAssigneePool = async (): Promise<UserAppDtoWithoutPhoto[]> => {
    const kanbanApi = new KanbanApi(getConfiguration());
    const [poolRes, departmentUsers] = await Promise.all([
      kanbanApi.apiKanbanGetUsersByAdminAndManagerGet(),
      loadDepartmentCalendarUsers(),
    ]);
    // Pasif (isBlocked): never in assignee pool / Herkes roster / pickers.
    return filterActiveKanbanUsers(mergeUsersById(poolRes.data ?? [], departmentUsers));
  };

  const fetchUsers = async (withBusy = true, depth: 1 | 2 = ekibimTeamDepthRef.current) => {
    try {
      if (withBusy) dispatchBusy({ isBusy: true });
      const [pool, teamRaw] = await Promise.all([loadAssigneePool(), loadEkibimTeamUsers(depth)]);
      const team = filterActiveKanbanUsers(teamRaw);
      assigneeDataRef.current = pool;
      ekibimTeamUsersRef.current = team;
      setAssigneeData(pool);
      setEkibimTeamUsers(team);
      if (withBusy) dispatchBusy({ isBusy: false });
      return team;
    } catch (error) {
      console.log(error);
      if (withBusy) dispatchBusy({ isBusy: false });
      return [] as UserAppDtoWithoutPhoto[];
    }
  };

  const loadKanbanItemsForRadio = async (
    radio: number,
    projectId: string | undefined,
    _teamUsers: UserAppDtoWithoutPhoto[],
    depth: 1 | 2 = ekibimTeamDepthRef.current
  ): Promise<KanbanTasksListDtoFixed[]> => {
    const api = new KanbanApi(getConfiguration());

    const notePassiveUnassigned = (headers: Record<string, unknown> | undefined) => {
      const raw =
        headers?.["x-kanban-open-unassigned-from-passive"] ??
        headers?.["X-Kanban-Open-Unassigned-From-Passive"];
      if (raw == null || raw === "") return;
      console.info(
        `[Kanban] Open tasks shown as Atanmamış (assignee isBlocked/Pasif): ${String(raw)}`
      );
    };

    // Ekibim: depth-limited backend team scope (default 1).
    if (radio === 2) {
      const teamRes = await api.apiKanbanGet(2, projectId, {
        params: { teamDepth: depth },
      });
      notePassiveUnassigned(teamRes.headers as Record<string, unknown> | undefined);
      return (teamRes.data ?? []).map((item) => mapKanbanItem(item));
    }

    const response = await api.apiKanbanGet(radio, projectId);
    notePassiveUnassigned(response.headers as Record<string, unknown> | undefined);
    return (response.data ?? []).map((item) => mapKanbanItem(item));
  };

  const fetchedKanbanData = async (
    withBusy = true,
    projectId?: string | null,
    teamUsers: UserAppDtoWithoutPhoto[] = ekibimTeamUsersRef.current
  ) => {
    try {
      if (withBusy) dispatchBusy({ isBusy: true });
      const fixedData = await loadKanbanItemsForRadio(
        selectedRadioRef.current,
        projectId ?? undefined,
        teamUsers
      );
      setAllData(fixedData);
      setFilteredData(fixedData);
      const radio = selectedRadioRef.current;
      const rosterPeople =
        radio === 2
          ? ekibimTeamUsersRef.current.filter((u) => u.id).length
          : radio === 3
            ? assigneeDataRef.current.filter((u) => u.id).length
            : radio === 1
              ? 1
              : countUniqueAssignees(fixedData);
      setTeamScopeStats((prev) => ({
        ...prev,
        [radio]: {
          people: rosterPeople > 0 ? rosterPeople : countUniqueAssignees(fixedData),
          tasks: fixedData.length,
        },
      }));
      if (withBusy) dispatchBusy({ isBusy: false });
    } catch (error) {
      console.error("Error fetching kanban data:", error);
      if (withBusy) dispatchBusy({ isBusy: false });
    }
  };

  /**
   * People counts come from rosters (cheap). Do NOT prefetch full Herkes/Ekibim
   * task boards just to fill pill task counts — that made Herkes take 25s+.
   * Task counts update when that scope is actually loaded via fetchedKanbanData.
   */
  const syncRosterPeopleCounts = (
    radios: number[],
    teamUsers: UserAppDtoWithoutPhoto[] = ekibimTeamUsersRef.current
  ) => {
    setTeamScopeStats((prev) => {
      const next = { ...prev };
      for (const radio of radios) {
        const people =
          radio === 1
            ? 1
            : radio === 2
              ? teamUsers.filter((u) => u.id).length
              : radio === 3
                ? assigneeDataRef.current.filter((u) => u.id).length
                : prev[radio]?.people ?? 0;
        next[radio] = {
          people,
          tasks: prev[radio]?.tasks ?? 0,
        };
      }
      return next;
    });
  };

  const deleteKanbanData = useCallback(async (id: string) => {
    if (!isGuid(id)) return false;
    try {
      dispatchBusy({ isBusy: true });
      const api = new KanbanApi(getConfiguration());
      await api.apiKanbanDelete(id);
      await fetchedKanbanData(false, selectedTicketProject?.id ?? null);
      dispatchBusy({ isBusy: false });
    } catch (error) {
      console.error("Error deleting kanban data:", error);
      dispatchBusy({ isBusy: false });
    }
  }, [selectedTicketProject]);

  const updateKanbanData = useCallback(async (card: KanbanTasksListDtoFixed) => {
    const requiredFields: Record<string, string> = {
      Id: card.Id,
      Status: card.Status,
      Summary: card.Summary,
      Assignee: card.Assignee,
      creatorId: card.creatorId,
      Priority: card.Priority,
      RankId: card.RankId,
      Type: card.Type,
    };
    for (const [fieldName, fieldValue] of Object.entries(requiredFields)) {
      if (!fieldValue || fieldValue.trim() === "") {
        dispatchAlert({ message: `${fieldName} Boş olamaz`, type: "Error" });
        return;
      }
    }
    try {
      dispatchBusy({ isBusy: true });
      const api = new KanbanApi(getConfiguration());
      const fixedUpdateCard: KanbanTasksUpdateDto = {
        id: card.Id,
        assigneId: card.AssigneeId,
        rankId: card.RankId,
        priority: card.Priority,
        status: card.Status,
        tags: card.Tags,
        type: card.Type,
        description: card.Description,
        summary: card.Summary,
        creatorId: card.creatorId,
        dueDate: card.dueDate || null,
        projectId: card.Type === "Proje Planlama"
          ? (card.projectId || null)
          : selectedTicketProject?.id ?? null,
      };
      await api.apiKanbanPut(fixedUpdateCard);
      await fetchedKanbanData(false, selectedTicketProject?.id ?? null);
      dispatchBusy({ isBusy: false });
    } catch (error) {
      console.error("Error updating kanban data:", error);
      dispatchBusy({ isBusy: false });
    }
  }, [selectedTicketProject]);

  const addKanbanData = useCallback(async (card: any) => {
    try {
      dispatchBusy({ isBusy: true });
      const api = new KanbanApi(getConfiguration());
      const fixedCard: KanbanTasksInsertDto = {
        assigneId: card.AssigneeId,
        rankId:
          card.RankId && String(card.RankId) !== "1"
            ? String(card.RankId)
            : createKanbanRankId(),
        priority: card.Priority,
        status: card.Status,
        tags: card.Tags,
        type: card.Type,
        description: card.Description,
        summary: card.Summary,
        dueDate: card.dueDate || null,
        projectId: card.Type === "Proje Planlama"
          ? (card.projectId || null)
          : selectedTicketProject?.id ?? null,
      };
      await api.apiKanbanPost(fixedCard);
      await fetchedKanbanData(false, selectedTicketProject?.id ?? null);
      dispatchBusy({ isBusy: false });
    } catch (error) {
      console.error("Error adding kanban data:", error);
      dispatchBusy({ isBusy: false });
    }
  }, [selectedTicketProject]);

  // ── Custom dialog helpers ─────────────────────────────────────────────────

  const openAddDialog = () => {
    setDialogForm({ ...DEFAULT_FORM, RankId: createKanbanRankId() });
    setEditCardId("");
    setEditCardCreatorId("");
    setDialogErrors({});
    setDialogMode("add");
    setDialogOpen(true);
  };

  const openEditDialog = (card: KanbanTasksListDtoFixed, options?: { syncUrl?: boolean }) => {
    setDialogForm({
      Status: card.Status || "Backlog",
      Type: card.Type || "Task",
      Priority: card.Priority || "Normal",
      Assignee: card.Assignee || "",
      AssigneeId: card.AssigneeId || "",
      Summary: card.Summary || "",
      Description: card.Description || "",
      Tags: card.Tags || "",
      RankId: String(card.RankId ?? 1),
      projectId: card.projectId ?? "",
      dueDate: card.dueDate ? card.dueDate.split("T")[0] : "",
    });
    setEditCardId(card.Id || "");
    setEditCardCreatorId(card.creatorId || "");
    setDialogErrors({});
    setDialogMode("edit");
    setDialogOpen(true);

    if (card.Id) {
      deepLinkOpenedRef.current = card.Id;
      if (options?.syncUrl !== false) {
        const target = getCardDeepLinkPath(location.pathname, card.Id);
        if (location.pathname !== target) {
          navigate(target, { replace: true });
        }
      }
    }
  };

  const handleDialogOpenChange = (open: boolean) => {
    setDialogOpen(open);
    if (open) return;

    deepLinkOpenedRef.current = null;
    if (!deepLinkCardId && !location.pathname.includes("/card/")) return;

    const basePath = getBoardBasePath(location.pathname);
    if (location.pathname !== basePath) {
      navigate(basePath, { replace: true });
    }
  };

  const validateDialogForm = () => {
    const required: (keyof typeof dialogForm)[] = [
      "Status", "Type", "Priority", "Assignee", "AssigneeId", "Summary",
    ];
    const labels: Record<string, string> = {
      Status: "Durum",
      Type: "Tür",
      Priority: "Öncelik",
      Assignee: "Atanan",
      AssigneeId: "Atanan",
      Summary: "Özet",
    };
    const errors: Record<string, string> = {};
    for (const key of required) {
      if (!dialogForm[key]?.trim()) {
        errors[key] = `${labels[key] ?? key} zorunludur`;
      }
    }
    setDialogErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleDialogSave = async () => {
    if (!validateDialogForm()) return;
    if (dialogMode === "add") {
      await addKanbanData(dialogForm);
    } else {
      await updateKanbanData({
        Id: editCardId,
        creatorId: editCardCreatorId,
        RankId: dialogForm.RankId,
        ...dialogForm,
      } as KanbanTasksListDtoFixed);
    }
    handleDialogOpenChange(false);
  };

  const handleDialogDelete = async () => {
    if (!editCardId || !isGuid(editCardId)) return;
    await deleteKanbanData(editCardId);
    handleDialogOpenChange(false);
  };

  // ── Project filter dialog handler ─────────────────────────────────────────

  const handleProjectFilterApply = (filterId: string, project?: TicketProjectsListDto | null) => {
    setSelectedTicketProject(project ?? null);
    setCurrentProjectFilter(filterId);
    applyFilters(currentFilter, searchTerm, currentPriorityFilter, currentAssigneeFilter, filterId, currentDueDateFilter, effectiveDepartmentFilter);
  };

  // ── Board handlers ────────────────────────────────────────────────────────

  const handleAddCard = () => openAddDialog();

  const handleCardStatusChange = async (card: KanbanTasksListDtoFixed) => {
    await updateKanbanData(card);
  };

  const handleCardClick = (card: KanbanTasksListDtoFixed) => {
    openEditDialog(card);
  };

  const handleFilterChange = useCallback(
    (filter: string) => {
      setCurrentFilter(filter);
      applyFilters(filter, searchTerm, currentPriorityFilter, currentAssigneeFilter, currentProjectFilter, currentDueDateFilter, effectiveDepartmentFilter);
    },
    [searchTerm, currentPriorityFilter, currentAssigneeFilter, currentProjectFilter, currentDueDateFilter, effectiveDepartmentFilter]
  );

  const handleSearch = (term: string) => {
    setSearchTerm(term);
    applyFilters(currentFilter, term, currentPriorityFilter, currentAssigneeFilter, currentProjectFilter, currentDueDateFilter, effectiveDepartmentFilter);
  };

  const handleAssigneeFilter = (assigneeId: string) => {
    setCurrentAssigneeFilter(assigneeId);
    applyFilters(currentFilter, searchTerm, currentPriorityFilter, assigneeId, currentProjectFilter, currentDueDateFilter, effectiveDepartmentFilter);
  };

  const handleDepartmentFilter = (department: string) => {
    setCurrentDepartmentFilter(department);
    let assigneeId = currentAssigneeFilter;
    if (department !== "All" && assigneeId !== "All") {
      const matchNames =
        relevantDepartmentNodes.length > 0
          ? getSelfAndDescendantNames(relevantDepartmentNodes, department)
          : new Set([department]);
      const userIds = collectUserIdsForDepartments(departmentUserMap, matchNames);
      if (!userIds.includes(assigneeId)) {
        assigneeId = "All";
        setCurrentAssigneeFilter("All");
      }
    }
    applyFilters(
      currentFilter,
      searchTerm,
      currentPriorityFilter,
      assigneeId,
      currentProjectFilter,
      currentDueDateFilter,
      department
    );
  };

  const handleProjectFilter = (projectId: string) => {
    setCurrentProjectFilter(projectId);
    applyFilters(currentFilter, searchTerm, currentPriorityFilter, currentAssigneeFilter, projectId, currentDueDateFilter, effectiveDepartmentFilter);
  };

  const handleDueDateFilter = (dueDateFilter: "All" | "overdue" | "today" | "thisWeek" | "noDueDate") => {
    setCurrentDueDateFilter(dueDateFilter);
    applyFilters(currentFilter, searchTerm, currentPriorityFilter, currentAssigneeFilter, currentProjectFilter, dueDateFilter, effectiveDepartmentFilter);
  };

  const applyFilters = (
    filter: string,
    search: string,
    priority: string,
    assigneeId: string,
    projectFilter: string = "All",
    dueDateFilter: "All" | "overdue" | "today" | "thisWeek" | "noDueDate" = "All",
    department: string = "All",
  ) => {
    if (!allData || allData.length === 0) return;
    let filtered = allData;
    if (department !== "All") {
      const matchNames =
        relevantDepartmentNodes.length > 0
          ? getSelfAndDescendantNames(relevantDepartmentNodes, department)
          : new Set([department]);
      const deptUserIds = collectUserIdsForDepartments(departmentUserMap, matchNames);
      filtered = filtered.filter((item) => deptUserIds.includes(item.AssigneeId));
    }
    if (filter !== "All" && filter !== "") {
      filtered = filtered.filter((item) => item.Type === filter);
    }
    if (priority !== "All") {
      filtered = filtered.filter((item) => item.Priority === priority);
    }
    if (assigneeId === "__unassigned__") {
      filtered = filtered.filter((item) => !item.AssigneeId?.trim());
    } else if (assigneeId !== "All") {
      filtered = filtered.filter((item) => item.AssigneeId === assigneeId);
    }
    if (projectFilter === "__no_project__") {
      filtered = filtered.filter((item) => !item.projectId);
    } else if (projectFilter !== "All") {
      filtered = filtered.filter((item) => item.projectId === projectFilter);
    }
    if (dueDateFilter === "overdue") {
      filtered = filtered.filter((item) => isOverdue(item));
    } else if (dueDateFilter === "today") {
      filtered = filtered.filter((item) => isDueToday(item));
    } else if (dueDateFilter === "thisWeek") {
      filtered = filtered.filter((item) => isDueThisWeek(item));
    } else if (dueDateFilter === "noDueDate") {
      filtered = filtered.filter((item) => !item.dueDate);
    }
    if (search.trim()) {
      const searchLower = search.toLowerCase();
      filtered = filtered.filter(
        (item) =>
          item.Summary.toLowerCase().includes(searchLower) ||
          item.Description?.toLowerCase().includes(searchLower) ||
          item.Tags.toLowerCase().includes(searchLower) ||
          item.Assignee.toLowerCase().includes(searchLower)
      );
    }
    setFilteredData(filtered);
  };

  // ── Effects ───────────────────────────────────────────────────────────────

  // ── Sidebar filter items ──────────────────────────────────────────────────

  const radioItems = useMemo(
    () => [
      { value: 1, label: "Kendim" },
      ...(isAdminUser || isManager || hasPerm ? [{ value: 2, label: "Ekibim" }] : []),
      ...(isAdminUser ? [{ value: 3, label: "Herkes" }] : []),
    ],
    [isAdminUser, isManager, hasPerm]
  );

  useEffect(() => {
    if (!permissionsReady) return;

    const nextRadio = resolveSelectedTeamRadio(
      selectedRadio,
      radioItems.map((r) => r.value),
      true
    );
    if (nextRadio !== selectedRadio) {
      setSelectedRadio(nextRadio);
      return;
    }

    let cancelled = false;
    const fetchData = async () => {
      setScopeLoading(true);
      // Clear previous scope so KPIs/cards never mix old tasks with new people counts.
      setAllData([]);
      setFilteredData([]);
      dispatchBusy({ isBusy: true });
      try {
        // Assignee pool (Herkes) + Ekibim team roster (teamScope) separately.
        const teamUsers = await fetchUsers(false);
        if (cancelled) return;
        syncRosterPeopleCounts(
          radioItems.map((r) => r.value),
          teamUsers
        );
        await fetchedKanbanData(false, null, teamUsers);
        if (cancelled) return;
        setBoardReady(true);

        // Apply a scope click that arrived while loading (queued).
        const pending = pendingScopeRef.current;
        pendingScopeRef.current = null;
        if (pending?.depth && pending.depth !== ekibimTeamDepthRef.current) {
          setEkibimTeamDepth(pending.depth);
        } else if (pending?.radio != null && pending.radio !== selectedRadioRef.current) {
          setSelectedRadio(pending.radio);
        }
      } catch (error) {
        console.error("Error loading kanban scope data:", error);
      } finally {
        if (!cancelled) {
          dispatchBusy({ isBusy: false });
          setScopeLoading(false);
        }
      }
    };
    void fetchData();
    return () => {
      cancelled = true;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [permissionsReady, selectedRadio, radioItems, ekibimTeamDepth]);

  useEffect(() => {
    if (!permissionsReady || !boardReady) return;
    syncRosterPeopleCounts(radioItems.map((r) => r.value));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [permissionsReady, boardReady, isAdminUser, isManager, hasPerm, ekibimTeamDepth, ekibimTeamUsers, assigneeData]);

  // ── Open task dialog from /board/.../card/:cardId (or ?cardId=) deep-links ─

  useEffect(() => {
    if (!boardReady || !deepLinkCardId) return;
    if (deepLinkOpenedRef.current === deepLinkCardId) return;

    let cancelled = false;

    const openDeepLinkedCard = async () => {
      let card = allData.find((item) => item.Id === deepLinkCardId);

      if (!card) {
        try {
          const api = new KanbanApi(getConfiguration());
          const response = await api.apiKanbanIdGet(deepLinkCardId);
          if (response.data) {
            card = mapKanbanItem(response.data);
          }
        } catch (error) {
          console.error("Error loading deep-linked kanban card:", error);
        }
      }

      if (cancelled) return;

      if (!card) {
        deepLinkOpenedRef.current = deepLinkCardId;
        dispatchAlert({
          message: "Görev bulunamadı veya erişim yetkiniz yok.",
          type: "Error",
        });
        const basePath = getBoardBasePath(location.pathname);
        if (location.pathname !== basePath) {
          navigate(basePath, { replace: true });
        }
        return;
      }

      openEditDialog(card, { syncUrl: false });
    };

    void openDeepLinkedCard();
    return () => {
      cancelled = true;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boardReady, deepLinkCardId, allData]);

  useEffect(() => {
    applyFilters(currentFilter, searchTerm, currentPriorityFilter, currentAssigneeFilter, currentProjectFilter, currentDueDateFilter, effectiveDepartmentFilter);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentFilter, searchTerm, currentPriorityFilter, currentAssigneeFilter, currentProjectFilter, currentDueDateFilter, allData, selectedRadio, effectiveDepartmentFilter]);

  const typeItems = ["All", ...uniqueTypes];

  const uniqueAssignees = useMemo(
    () =>
      buildUniqueAssignees(
        scopeUserDirectory,
        sidebarBaseData,
        effectiveDepartmentFilter,
        effectiveDepartmentMatchNames
      ),
    [
      scopeUserDirectory,
      sidebarBaseData,
      effectiveDepartmentFilter,
      effectiveDepartmentMatchNames,
    ]
  );

  const personRoster = useMemo(() => {
    const rosterUsers =
      selectedRadio === 2
        ? ekibimTeamUsers
        : selectedRadio === 3
          ? assigneeData
          : [];
    return rosterUsers.length > 0 ? toPersonRoster(rosterUsers) : undefined;
  }, [selectedRadio, ekibimTeamUsers, assigneeData]);

  const personStats = useMemo(
    () => buildPersonStats(filteredData, personRoster),
    [filteredData, personRoster]
  );

  // Herkes: task assignees outside the people pool (pill vs old inflated card).
  useEffect(() => {
    if (selectedRadio !== 3 || !personRoster || personRoster.length === 0) return;
    const extras = findAssigneesOutsideRoster(allData, personRoster);
    if (extras.length === 0) return;
    console.info(
      `[Kanban Herkes] ${extras.length} task assignee(s) outside people pool (excluded from Kişi sayısı):`,
      extras.map((e) => `${e.name} (${e.taskCount} tasks, id=${e.userId})`)
    );
  }, [selectedRadio, personRoster, allData]);

  const handlePersonClick = useCallback(
    (userId: string) => {
      setCurrentAssigneeFilter(userId);
      applyFilters(currentFilter, searchTerm, currentPriorityFilter, userId, currentProjectFilter, currentDueDateFilter, effectiveDepartmentFilter);
      setViewMode("kanban");
    },
    [currentFilter, searchTerm, currentPriorityFilter, currentProjectFilter, currentDueDateFilter, effectiveDepartmentFilter]
  );


  // ── Project catalog (for filter dialog) ──────────────────────────────────
  const { projects: catalogProjects, companies: catalogCompanies, loading: catalogLoading, taskStats, noProjectStats } = useProjectCatalog(allData);

  // ─── Render ────────────────────────────────────────────────────────────────

  const projectLabel =
    currentProjectFilter === "All"
      ? "Tüm Projeler"
      : currentProjectFilter === "__no_project__"
        ? "Genel"
        : selectedTicketProject
          ? getProjectLabel(selectedTicketProject)
          : "Proje Seçili";

  const typeCounts = Object.fromEntries(
    typeItems.map((type) => [
      type,
      type === "All"
        ? sidebarBaseData.length
        : sidebarBaseData.filter((d) => d.Type === type).length,
    ])
  );

  const showDepthControl =
    selectedRadio === 2 && (isManager || isAdminUser || hasPerm);

  const handleRadioChange = useCallback(
    (value: number) => {
      if (scopeLoading) {
        pendingScopeRef.current = { ...(pendingScopeRef.current ?? {}), radio: value };
        return;
      }
      setSelectedRadio(value);
    },
    [scopeLoading]
  );

  const handleDepthChange = useCallback(
    (depth: 1 | 2) => {
      if (scopeLoading) {
        pendingScopeRef.current = { ...(pendingScopeRef.current ?? {}), depth };
        return;
      }
      setEkibimTeamDepth(depth);
    },
    [scopeLoading]
  );

  const groupingLabel =
    viewContext === "all-projects" && currentProjectFilter === "All"
      ? "Proje"
      : "Durum";

  return (
    <DashboardLayout>
      <DashboardNavbar />

      <KanbanBoardShell
        projectLabel={projectLabel}
        taskCount={stats.toplam}
        donePercent={stats.donePercent}
        overdueCount={stats.overdueCount}
        overdueActive={currentDueDateFilter === "overdue"}
        onOpenProjectFilter={() => setProjectFilterOpen(true)}
        onToggleOverdue={() =>
          handleDueDateFilter(currentDueDateFilter === "overdue" ? "All" : "overdue")
        }
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        onOpenStats={() => setStatsDialogOpen(true)}
        onAddCard={handleAddCard}
        radioItems={radioItems}
        selectedRadio={selectedRadio}
        onRadioChange={handleRadioChange}
        teamScopeStats={teamScopeStats}
        ekibimTeamUsers={ekibimTeamUsers}
        assigneePoolUsers={assigneeData}
        showDepthControl={showDepthControl}
        ekibimTeamDepth={ekibimTeamDepth}
        onDepthChange={handleDepthChange}
        scopeControlsDisabled={scopeLoading}
        typeItems={typeItems}
        currentFilter={currentFilter}
        onTypeFilter={handleFilterChange}
        typeCounts={typeCounts}
        departmentTreeItems={departmentTreeItems}
        departmentFilter={effectiveDepartmentFilter}
        onDepartmentFilter={handleDepartmentFilter}
        uniqueAssignees={uniqueAssignees}
        assigneeFilter={currentAssigneeFilter}
        onAssigneeFilter={handleAssigneeFilter}
        priorityFilter={currentPriorityFilter}
        onPriorityFilter={(next) => {
          setCurrentPriorityFilter(next);
          applyFilters(
            currentFilter,
            searchTerm,
            next,
            currentAssigneeFilter,
            currentProjectFilter,
            currentDueDateFilter,
            effectiveDepartmentFilter
          );
        }}
        groupingLabel={groupingLabel}
        searchTerm={searchTerm}
        onSearch={handleSearch}
        mobileFiltersOpen={sidebarOpen}
        onMobileFiltersOpenChange={setSidebarOpen}
      >
        {viewMode === "list" ? (
          <ListView
            data={filteredData}
            showProjectName={viewContext !== "no-project"}
            onRowClick={handleCardClick}
          />
        ) : viewMode === "people" ? (
          <PeopleStatsView
            stats={personStats}
            onPersonClick={handlePersonClick}
            loading={scopeLoading}
          />
        ) : viewContext === "all-projects" ? (
          filteredData.length === 0 ? (
            <p className="py-16 text-center text-sm text-slate-400">Görev bulunamadı</p>
          ) : (
            <AllProjectsBoard
              data={filteredData}
              columns={KANBAN_COLUMNS}
              isMobile={isMobile}
              onCardStatusChange={handleCardStatusChange}
              onCardClick={handleCardClick}
            />
          )
        ) : (
          <KanbanBoard
            data={filteredData}
            columns={KANBAN_COLUMNS}
            isMobile={isMobile}
            onCardStatusChange={handleCardStatusChange}
            onCardClick={handleCardClick}
          />
        )}
      </KanbanBoardShell>

      {/* ── Stats Dialog ── */}
      <KanbanStatsDialog
        open={statsDialogOpen}
        onOpenChange={setStatsDialogOpen}
        stats={stats}
        filteredData={filteredData}
        personStats={personStats}
      />

      {/* ── Project Filter Dialog ── */}
      <ProjectFilterDialog
        open={projectFilterOpen}
        onOpenChange={setProjectFilterOpen}
        companies={catalogCompanies}
        projects={catalogProjects}
        projectsLoading={catalogLoading}
        taskStats={taskStats}
        noProjectStats={noProjectStats}
        totalCards={allData.length}
        selectedFilter={currentProjectFilter}
        onApply={handleProjectFilterApply}
      />

      {/* ── Task Dialog ── */}
      <KanbanTaskDialog
        open={dialogOpen}
        onOpenChange={handleDialogOpenChange}
        mode={dialogMode}
        form={dialogForm}
        setForm={setDialogForm}
        errors={dialogErrors}
        setErrors={setDialogErrors}
        assigneeData={assigneeData}
        catalogProjects={catalogProjects}
        catalogLoading={catalogLoading}
        canDelete={dialogMode === "edit" && (isAdminUser || currentUserId === editCardCreatorId)}
        onSave={handleDialogSave}
        onDelete={handleDialogDelete}
      />

    </DashboardLayout>
  );
}

export default KanbanPage;
