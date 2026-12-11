import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import { KANBAN_COLUMNS, TYPE_OPTIONS, STATUS_OPTIONS, PRIORITY_OPTIONS, getStatusLabel } from "./types/kanban.types";
import KanbanBoard from "./components/KanbanBoard";
import AllProjectsBoard from "./components/AllProjectsBoard";
import ProjectFilterDialog from "./components/ProjectFilterDialog";
import PeopleStatsView from "./components/PeopleStatsView";
// import KanbanCalendarView from "./components/KanbanCalendarView"; // takvim görünümü devre dışı
import KanbanStatsDialog from "./components/KanbanStatsDialog";
import { useProjectCatalog } from "./hooks/useProjectCatalog";
import { buildPersonStats } from "./utils/buildPersonStats";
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
import { formatDate, isGuid } from "./utils/kanbanHelpers";
import { getBoardBasePath, getCardDeepLinkPath } from "./utils/deepLinkHelpers";
import {
  buildDepartmentItems,
  buildDepartmentUserMap,
  buildUniqueAssignees,
  collectUserIdsForDepartments,
  countUniqueAssignees,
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
  const [assigneesExpanded, setAssigneesExpanded] = useState(false);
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

  // ── Assignee search in sidebar ────────────────────────────────────────────
  const [assigneeSearch, setAssigneeSearch] = useState<string>("");

  // ── Board area height ─────────────────────────────────────────────────────
  const boardAreaRef = useRef<HTMLDivElement>(null);
  const [boardAreaHeight, setBoardAreaHeight] = useState<number>(0);

  useEffect(() => {
    const updateHeight = () => {
      if (!boardAreaRef.current) return;
      const top = boardAreaRef.current.getBoundingClientRect().top;
      setBoardAreaHeight(Math.floor(window.innerHeight - top));
    };
    const raf = requestAnimationFrame(updateHeight);
    window.addEventListener("resize", updateHeight);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", updateHeight);
    };
  }, []);

  // ── Mobile sidebar state ──────────────────────────────────────────────────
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
      return departmentItems.map((name) => ({
        id: `orphan:${name}`,
        name,
        parentId: null,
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

  /** Atama havuzu — admin için tüm kullanıcılar (görev oluşturma / Herkes filtresi) */
  const loadAssigneePool = async (): Promise<UserAppDtoWithoutPhoto[]> => {
    const kanbanApi = new KanbanApi(getConfiguration());
    const [poolRes, departmentUsers] = await Promise.all([
      kanbanApi.apiKanbanGetUsersByAdminAndManagerGet(),
      loadDepartmentCalendarUsers(),
    ]);
    return mergeUsersById(poolRes.data ?? [], departmentUsers);
  };

  const fetchUsers = async (withBusy = true, depth: 1 | 2 = ekibimTeamDepthRef.current) => {
    try {
      if (withBusy) dispatchBusy({ isBusy: true });
      const [pool, team] = await Promise.all([loadAssigneePool(), loadEkibimTeamUsers(depth)]);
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

    // Ekibim: depth-limited backend team scope (default 1).
    if (radio === 2) {
      const teamRes = await api.apiKanbanGet(2, projectId, {
        params: { teamDepth: depth },
      });
      return (teamRes.data ?? []).map((item) => mapKanbanItem(item));
    }

    const response = await api.apiKanbanGet(radio, projectId);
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
      setTeamScopeStats((prev) => ({
        ...prev,
        [selectedRadioRef.current]: {
          people: countUniqueAssignees(fixedData),
          tasks: fixedData.length,
        },
      }));
      if (withBusy) dispatchBusy({ isBusy: false });
    } catch (error) {
      console.error("Error fetching kanban data:", error);
      if (withBusy) dispatchBusy({ isBusy: false });
    }
  };

  const fetchTeamScopeStats = async (
    radios: number[],
    teamUsers: UserAppDtoWithoutPhoto[],
    projectId?: string | null
  ) => {
    const entries = await Promise.all(
      radios.map(async (radio) => {
        try {
          const items = await loadKanbanItemsForRadio(radio, projectId ?? undefined, teamUsers);
          return [radio, { people: countUniqueAssignees(items), tasks: items.length }] as const;
        } catch (error) {
          console.error(`Error loading team scope stats for radio ${radio}:`, error);
          return [radio, { people: 0, tasks: 0 }] as const;
        }
      })
    );
    setTeamScopeStats(Object.fromEntries(entries));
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
        rankId: card.RankId,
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
    setDialogForm({ ...DEFAULT_FORM });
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
    if (assigneeId !== "All") {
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
      dispatchBusy({ isBusy: true });
      // Assignee pool (Herkes) + Ekibim team roster (teamScope) separately.
      const teamUsers = await fetchUsers(false);
      if (cancelled) return;
      await fetchedKanbanData(false, null, teamUsers);
      if (cancelled) return;
      dispatchBusy({ isBusy: false });
      setBoardReady(true);
    };
    void fetchData();
    return () => {
      cancelled = true;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [permissionsReady, selectedRadio, radioItems, ekibimTeamDepth]);

  useEffect(() => {
    if (!permissionsReady || !boardReady) return;
    let cancelled = false;
    const loadStats = async () => {
      const teamUsers =
        ekibimTeamUsersRef.current.length > 0
          ? ekibimTeamUsersRef.current
          : await loadEkibimTeamUsers(ekibimTeamDepthRef.current);
      if (cancelled) return;
      await fetchTeamScopeStats(
        radioItems.map((r) => r.value),
        teamUsers,
        null
      );
    };
    void loadStats();
    return () => {
      cancelled = true;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [permissionsReady, boardReady, isAdminUser, isManager, hasPerm, ekibimTeamDepth]);

  useEffect(() => {
    setAssigneesExpanded(false);
  }, [selectedRadio, effectiveDepartmentFilter]);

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

  const personStats = useMemo(() => buildPersonStats(filteredData), [filteredData]);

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

  return (
    <DashboardLayout>
      <DashboardNavbar />

      <div
        className="overflow-hidden rounded-2xl border border-slate-200/70 bg-gradient-to-br from-slate-50 via-white to-slate-100/80 shadow-sm shadow-slate-200/50"
        style={{ height: "calc(100vh - 156px)" }}
      >

        {/* ── Kanban board ──────────────────────────────────────────────── */}
        <div className="flex h-full w-full overflow-hidden">

              {/* ── Mobile backdrop ── */}
              {sidebarOpen && (
                <div
                  className="fixed inset-0 z-40 bg-slate-900/35 backdrop-blur-[2px] lg:hidden"
                  onClick={() => setSidebarOpen(false)}
                />
              )}

              {/* ── Left sidebar (mobile drawer; desktop filters live in top bar) ── */}
              <aside
                className={cn(
                  "flex flex-col border-r border-slate-200/80 bg-white/95 backdrop-blur-md transition-transform duration-300 ease-in-out",
                  "fixed inset-y-0 left-0 z-50 w-72 shadow-xl shadow-slate-300/40 lg:hidden",
                  sidebarOpen ? "translate-x-0" : "-translate-x-full"
                )}
                style={{ height: "100%" }}
              >
                <div className="border-b border-slate-100 px-3 py-3">
                  <div className="flex items-center gap-2.5">
                    <div
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-white shadow-sm"
                      style={{ backgroundColor: KANBAN_BRAND.primary, boxShadow: `0 4px 12px ${KANBAN_BRAND.ring}` }}
                    >
                      <LayoutGrid className="h-3.5 w-3.5" aria-hidden />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold tracking-tight text-slate-800">Kanban</p>
                      <p className="truncate text-[11px] text-slate-400">Görev ve ekip panosu</p>
                    </div>
                  </div>
                </div>

                {/* Filter sections */}
                <div className="mt-1 flex-1 space-y-5 overflow-y-auto px-2.5 pb-4 pt-3">

                  {/* ARAMA */}
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Görev ara..."
                      value={searchTerm}
                      onChange={(e) => handleSearch(e.target.value)}
                      aria-label="Görevlerde ara"
                      className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/80 pl-9 pr-8 text-xs text-slate-700 placeholder:text-slate-400 transition-all focus:border-[rgba(62,93,143,0.45)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[rgba(62,93,143,0.15)]"
                    />
                    {searchTerm && (
                      <button
                        type="button"
                        onClick={() => handleSearch("")}
                        aria-label="Aramayı temizle"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 transition-colors hover:text-slate-600"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>

                  {/* EKİPLER */}
                  <div>
                      <p className="mb-1.5 flex items-center gap-1.5 px-2 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                        <Users className="h-3 w-3" />
                        Ekipler
                      </p>
                      <div className="space-y-0.5">
                        {radioItems.map(({ value, label }) => {
                          const scope = teamScopeStats[value];
                          const peopleCount =
                            value === 2 && !scope
                              ? ekibimTeamUsers.filter((u) => u.id).length
                              : scope?.people;
                          const isActive = selectedRadio === value;
                          return (
                            <button
                              key={value}
                              type="button"
                              onClick={() => setSelectedRadio(value)}
                              className={cn(
                                "flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm transition-colors",
                                isActive ? kanbanActiveFilterClass : kanbanIdleFilterClass
                              )}
                              aria-label={
                                peopleCount != null
                                  ? `${label}, ${peopleCount} kişinin görevi`
                                  : label
                              }
                            >
                              {isActive && (
                                <span
                                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                                  style={{ backgroundColor: KANBAN_BRAND.primary }}
                                />
                              )}
                              <span className="flex-1 truncate">{label}</span>
                              {peopleCount != null && (
                                <span
                                  className={cn(
                                    "shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums min-w-[20px] text-center",
                                    isActive ? kanbanActiveCountClass : kanbanIdleCountClass
                                  )}
                                  title={
                                    scope
                                      ? `${scope.people} kişinin görevi · ${scope.tasks} görev`
                                      : `${peopleCount} ekip üyesi`
                                  }
                                >
                                  {peopleCount}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {selectedRadio === 2 && (isManager || isAdminUser || hasPerm) && (
                        <div
                          className="mt-1.5 flex items-center gap-1 rounded-xl bg-slate-100/80 p-1"
                          role="group"
                          aria-label="Ekibim seviye derinliği"
                        >
                          {([1, 2] as const).map((depth) => {
                            const isActive = ekibimTeamDepth === depth;
                            return (
                              <button
                                key={depth}
                                type="button"
                                onClick={() => setEkibimTeamDepth(depth)}
                                className={cn(
                                  "flex-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-colors",
                                  isActive
                                    ? "bg-white text-[#3e5d8f] shadow-sm"
                                    : "text-slate-500 hover:text-slate-700"
                                )}
                                aria-pressed={isActive}
                                title={
                                  depth === 1
                                    ? "Organizasyon şemasındaki doğrudan bağlılar"
                                    : "Doğrudan bağlılar + bir seviye daha"
                                }
                              >
                                {depth === 1 ? "Direkt" : "2. Seviye"}
                              </button>
                            );
                          })}
                        </div>
                      )}
                  </div>

                  {/* TÜR */}
                  <div>
                    <p className="px-2 mb-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                      <Tag className="w-3 h-3" />
                      Tür
                    </p>
                    <div className="space-y-0.5">
                      {typeItems.map((type) => {
                        const color = TYPE_COLORS[type];
                        const isActive = currentFilter === type;
                        const typeCount = type === "All"
                          ? sidebarBaseData.length
                          : sidebarBaseData.filter((d) => d.Type === type).length;
                        return (
                          <button
                            key={type}
                            type="button"
                            onClick={() => handleFilterChange(type)}
                            className={cn(
                              "w-full flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm transition-colors text-left",
                              isActive
                                ? kanbanActiveFilterClass
                                : "text-slate-600 hover:bg-slate-50"
                            )}
                          >
                            {type !== "All" ? (
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: color ?? "#94a3b8" }}
                              />
                            ) : (
                              <span className="w-2 h-2 rounded-full shrink-0 bg-slate-300" />
                            )}
                            <span className="flex-1 truncate">{type === "All" ? "Tümü" : type}</span>
                            <span className={cn(
                              "text-[10px] font-semibold tabular-nums px-1.5 py-0.5 rounded-full min-w-[20px] text-center shrink-0",
                              isActive ? kanbanActiveCountClass : kanbanIdleCountClass
                            )}>
                              {typeCount}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* DEPARTMAN (üst–alt ağaç) */}
                  {showDepartmentAll && (
                    <div>
                      <div className="px-2 mb-1.5 flex items-center justify-between">
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                          <Building2 className="w-3 h-3" />
                          Departman
                        </p>
                        {effectiveDepartmentFilter !== "All" && (
                          <button
                            type="button"
                            onClick={() => handleDepartmentFilter("All")}
                            className="text-[10px] text-[#3e5d8f] hover:text-[#324d7a] font-semibold transition-colors"
                            aria-label="Departman filtresini temizle"
                          >
                            Temizle
                          </button>
                        )}
                      </div>
                      <div
                        className="max-h-64 space-y-0.5 overflow-y-auto pr-0.5"
                        role="listbox"
                        aria-label="Departman ağacı"
                      >
                        <button
                          type="button"
                          role="option"
                          aria-selected={effectiveDepartmentFilter === "All"}
                          onClick={() => handleDepartmentFilter("All")}
                          className={cn(
                            "flex w-full items-center gap-2 rounded-xl px-3 py-1.5 text-left text-sm transition-colors",
                            effectiveDepartmentFilter === "All"
                              ? kanbanActiveFilterClass
                              : "text-slate-600 hover:bg-slate-50"
                          )}
                        >
                          <span className="h-2 w-2 shrink-0 rounded-full bg-slate-300" />
                          <span className="flex-1 truncate">Tümü</span>
                          <span
                            className={cn(
                              "min-w-[20px] shrink-0 rounded-full px-1.5 py-0.5 text-center text-[10px] font-semibold tabular-nums",
                              effectiveDepartmentFilter === "All"
                                ? kanbanActiveCountClass
                                : kanbanIdleCountClass
                            )}
                          >
                            {sidebarBaseData.length}
                          </span>
                        </button>

                        {departmentTreeItems.map((item) => {
                          const isActive = effectiveDepartmentFilter === item.name;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              role="option"
                              aria-selected={isActive}
                              title={
                                item.hasChildren
                                  ? `${item.name} (alt departmanlar dahil)`
                                  : item.name
                              }
                              onClick={() => handleDepartmentFilter(item.name)}
                              className={cn(
                                "flex w-full items-center gap-2 rounded-xl py-1.5 pr-3 text-left text-sm transition-colors",
                                isActive
                                  ? kanbanActiveFilterClass
                                  : "text-slate-600 hover:bg-slate-50"
                              )}
                              style={{ paddingLeft: `${12 + item.depth * 14}px` }}
                            >
                              {isActive ? (
                                <span
                                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                                  style={{ backgroundColor: KANBAN_BRAND.primary }}
                                />
                              ) : (
                                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-transparent" />
                              )}
                              <span className="flex min-w-0 flex-1 items-center gap-1 truncate">
                                {item.depth > 0 && (
                                  <span className="shrink-0 text-slate-300" aria-hidden>
                                    └
                                  </span>
                                )}
                                <span className="truncate">{item.name}</span>
                                {item.hasChildren && (
                                  <span className="shrink-0 text-[9px] font-medium text-slate-400">
                                    +alt
                                  </span>
                                )}
                              </span>
                              <span
                                className={cn(
                                  "min-w-[20px] shrink-0 rounded-full px-1.5 py-0.5 text-center text-[10px] font-semibold tabular-nums",
                                  isActive ? kanbanActiveCountClass : kanbanIdleCountClass
                                )}
                              >
                                {item.count}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* ATANAN KİŞİ */}
                  {uniqueAssignees.length > 0 && (
                    <div>
                      <div className="px-2 mb-2 flex items-center justify-between">
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                          <User className="w-3 h-3" />
                          Atanan
                        </p>
                        {currentAssigneeFilter !== "All" && (
                          <button
                            type="button"
                            onClick={() => handleAssigneeFilter("All")}
                            className="text-[10px] text-[#3e5d8f] hover:text-[#324d7a] font-semibold transition-colors"
                            aria-label="Atanan filtresini temizle"
                          >
                            Temizle
                          </button>
                        )}
                      </div>

                      <div className="relative mx-1 mb-2">
                        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-400 pointer-events-none" />
                        <input
                          type="text"
                          placeholder="Kişi ara..."
                          value={assigneeSearch}
                          onChange={(e) => setAssigneeSearch(e.target.value)}
                          className="w-full h-7 pl-7 pr-6 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[rgba(62,93,143,0.15)] focus:border-[rgba(62,93,143,0.45)] transition-all"
                        />
                        {assigneeSearch && (
                          <button
                            type="button"
                            onClick={() => setAssigneeSearch("")}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                            aria-label="Aramayı temizle"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>

                      <div className="space-y-0.5">
                        <button
                          type="button"
                          onClick={() => handleAssigneeFilter("All")}
                          className={cn(
                            "w-full flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm transition-colors text-left",
                            currentAssigneeFilter === "All"
                              ? kanbanActiveFilterClass
                              : "text-slate-600 hover:bg-slate-50"
                          )}
                        >
                          <span className="w-5 h-5 rounded-full bg-slate-200 text-slate-500 text-[9px] font-bold flex items-center justify-center shrink-0">
                            ∗
                          </span>
                          <span className="flex-1 truncate">Tümü</span>
                          <span className={cn(
                            "text-[10px] font-semibold tabular-nums px-1.5 py-0.5 rounded-full min-w-[20px] text-center shrink-0",
                            currentAssigneeFilter === "All" ? kanbanActiveCountClass : kanbanIdleCountClass
                          )}>
                            {departmentFilteredBaseData.length}
                          </span>
                        </button>

                        {(() => {
                          const filtered = uniqueAssignees.filter(({ name }) =>
                            !assigneeSearch || name.toLowerCase().includes(assigneeSearch.toLowerCase())
                          );
                          const collapsedLimit = 8;
                          const visible =
                            assigneeSearch || assigneesExpanded
                              ? filtered
                              : filtered.slice(0, collapsedLimit);
                          const hiddenCount =
                            !assigneeSearch && !assigneesExpanded
                              ? Math.max(0, filtered.length - collapsedLimit)
                              : 0;

                          return (
                            <>
                              {visible.map(({ id, name }) => {
                                const isActive = currentAssigneeFilter === id;
                                const initials = name.split(" ").slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("");
                                const aCount = departmentFilteredBaseData.filter((d) => d.AssigneeId === id).length;
                                return (
                                  <button
                                    key={id}
                                    type="button"
                                    onClick={() => handleAssigneeFilter(id)}
                                    className={cn(
                                      "w-full flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm transition-colors text-left",
                                      isActive
                                        ? kanbanActiveFilterClass
                                        : "text-slate-600 hover:bg-slate-50"
                                    )}
                                  >
                                    <span className={cn(
                                      "w-5 h-5 rounded-full text-[9px] font-bold flex items-center justify-center shrink-0 ring-1 ring-white",
                                      isActive ? "bg-[rgba(62,93,143,0.18)] text-[#3e5d8f]" : "bg-slate-200 text-slate-600"
                                    )}>
                                      {initials || "?"}
                                    </span>
                                    <span className="flex-1 truncate text-xs">{name}</span>
                                    <span className={cn(
                                      "text-[10px] font-semibold tabular-nums px-1.5 py-0.5 rounded-full min-w-[20px] text-center shrink-0",
                                      isActive ? kanbanActiveCountClass : kanbanIdleCountClass
                                    )}>
                                      {aCount}
                                    </span>
                                  </button>
                                );
                              })}

                              {hiddenCount > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setAssigneesExpanded(true)}
                                  className="w-full px-3 pt-1 pb-0.5 flex items-center gap-1.5 text-left hover:bg-slate-50 rounded-lg transition-colors"
                                  aria-label={`Kalan ${hiddenCount} ekip üyesini göster`}
                                >
                                  <div className="flex -space-x-1.5 shrink-0">
                                    {filtered.slice(collapsedLimit, collapsedLimit + 3).map(({ id, name }) => {
                                      const ini = name.split(" ").slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("");
                                      return (
                                        <span
                                          key={id}
                                          className="w-5 h-5 rounded-full bg-slate-200 text-slate-600 text-[8px] font-bold flex items-center justify-center ring-1 ring-white shrink-0"
                                        >
                                          {ini || "?"}
                                        </span>
                                      );
                                    })}
                                  </div>
                                  <span className="text-[11px] text-[#3e5d8f] font-semibold">
                                    +{hiddenCount} kişi daha
                                  </span>
                                </button>
                              )}

                              {assigneesExpanded && !assigneeSearch && filtered.length > collapsedLimit && (
                                <button
                                  type="button"
                                  onClick={() => setAssigneesExpanded(false)}
                                  className="w-full px-3 py-1 text-[11px] text-slate-500 hover:text-slate-700 text-left"
                                >
                                  Daha az göster
                                </button>
                              )}

                              {assigneeSearch && filtered.length === 0 && (
                                <p className="px-3 py-2.5 text-xs text-slate-400 text-center">
                                  Kişi bulunamadı
                                </p>
                              )}
                            </>
                          );
                        })()}
                      </div>
                    </div>
                  )}

                  {/* SON TARİH */}
                  <div>
                    <div className="px-2 mb-1.5 flex items-center justify-between">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                        <CalendarClock className="w-3 h-3" />
                        Son Tarih
                      </p>
                      {currentDueDateFilter !== "All" && (
                        <button
                          type="button"
                          onClick={() => handleDueDateFilter("All")}
                          className="text-[10px] text-[#3e5d8f] hover:text-[#324d7a] font-semibold transition-colors"
                          aria-label="Tarih filtresini temizle"
                        >
                          Temizle
                        </button>
                      )}
                    </div>
                    <div className="space-y-0.5">
                      {([
                        { key: "All",       label: "Tümü",          icon: null,          count: sidebarBaseData.length },
                        { key: "overdue",   label: "Gecikmiş",      icon: "red",         count: sidebarBaseData.filter((d) => isOverdue(d)).length },
                        { key: "today",     label: "Bugün",         icon: "orange",      count: sidebarBaseData.filter((d) => isDueToday(d)).length },
                        { key: "thisWeek",  label: "Bu Hafta",      icon: "amber",       count: sidebarBaseData.filter((d) => isDueThisWeek(d)).length },
                        { key: "noDueDate", label: "Tarihsiz",      icon: "slate",       count: sidebarBaseData.filter((d) => !d.dueDate).length },
                      ] as const).map(({ key, label, icon, count }) => {
                        const isActive = currentDueDateFilter === key;
                        const dotColor = icon === "red" ? "bg-red-400" : icon === "orange" ? "bg-orange-400" : icon === "amber" ? "bg-amber-400" : "bg-slate-300";
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => handleDueDateFilter(key as typeof currentDueDateFilter)}
                            className={cn(
                              "w-full flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm transition-colors text-left",
                              isActive ? kanbanActiveFilterClass : "text-slate-600 hover:bg-slate-50"
                            )}
                          >
                            <span className={cn("w-2 h-2 rounded-full shrink-0", dotColor)} />
                            <span className="flex-1 truncate">{label}</span>
                            <span className={cn(
                              "text-[10px] font-semibold tabular-nums px-1.5 py-0.5 rounded-full min-w-[20px] text-center shrink-0",
                              isActive ? kanbanActiveCountClass : kanbanIdleCountClass
                            )}>
                              {count}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                </div>
              </aside>

              {/* ── Main content ── */}
              <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-gradient-to-b from-slate-50/90 to-slate-100/60">

                {/* Top header bar */}
                <div className="sticky top-0 z-10 flex shrink-0 items-center justify-between gap-3 border-b border-slate-200/80 bg-white/90 px-4 py-3 shadow-sm shadow-slate-200/30 backdrop-blur-md">

                  {/* Mobile: filter toggle */}
                  <button
                    type="button"
                    onClick={() => setSidebarOpen(true)}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50 lg:hidden"
                    aria-label="Filtreleri göster"
                  >
                    <SlidersHorizontal className="h-4 w-4" />
                  </button>

                  {/* Project chip + stats */}
                  <div className="flex items-center gap-3 sm:gap-5 overflow-x-auto scrollbar-none">

                    {/* Proje Filtre chip — dialog trigger */}
                    <button
                      type="button"
                      onClick={() => setProjectFilterOpen(true)}
                      tabIndex={0}
                      onKeyDown={(e) => e.key === "Enter" && setProjectFilterOpen(true)}
                      aria-label="Proje filtrele"
                      className="shrink-0 flex items-center gap-1.5 rounded-lg border border-[rgba(62,93,143,0.22)] bg-[rgba(62,93,143,0.08)] px-2.5 py-1 text-xs font-semibold text-[#3e5d8f] transition hover:bg-[rgba(62,93,143,0.14)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgba(62,93,143,0.25)]"
                    >
                      <Folder className="w-3 h-3" aria-hidden />
                      <span className="max-w-[160px] truncate">
                        {currentProjectFilter === "All"
                          ? "Tüm Projeler"
                          : currentProjectFilter === "__no_project__"
                            ? "Genel"
                            : selectedTicketProject
                              ? getProjectLabel(selectedTicketProject)
                              : "Proje Seçili"}
                      </span>
                      <span className="text-[10px] font-bold tabular-nums text-[#6b86b0]">
                        · {filteredData.length}
                      </span>
                      <ChevronDown className="w-3 h-3 text-[#6b86b0] shrink-0" aria-hidden />
                    </button>

                    <span className="hidden sm:block w-px h-6 bg-slate-200 shrink-0" />

                    {/* ── Mini stat chips ── */}
                    <div className="hidden sm:flex items-center gap-2">
                      <span className="flex flex-col items-center min-w-[36px]">
                        <span className="text-base font-extrabold leading-none tabular-nums text-slate-700">{stats.toplam}</span>
                        <span className="text-[10px] text-slate-400 mt-0.5">Toplam</span>
                      </span>
                      <span className="w-px h-6 bg-slate-100" />
                      <span className="flex flex-col items-center min-w-[36px]">
                        <span className="text-base font-extrabold leading-none tabular-nums text-emerald-600">{stats.donePercent}<span className="text-[10px] font-semibold text-slate-400">%</span></span>
                        <span className="text-[10px] text-slate-400 mt-0.5">Tamam</span>
                      </span>
                    </div>

                    {/* ── Stats dialog trigger ── */}
                    <button
                      type="button"
                      onClick={() => setStatsDialogOpen(true)}
                      aria-label="İstatistikleri göster"
                      className="relative flex items-center gap-1.5 h-8 px-3 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:border-[rgba(62,93,143,0.35)] hover:text-[#3e5d8f] transition-all text-xs font-semibold shadow-sm"
                    >
                      <BarChart2 className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">İstatistikler</span>
                      {(stats.overdueCount > 0 || stats.criticalCount > 0) && (
                        <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-red-500 animate-pulse ring-2 ring-white" />
                      )}
                    </button>

                    {stats.overdueCount > 0 && (
                      <button
                        type="button"
                        onClick={() => handleDueDateFilter(currentDueDateFilter === "overdue" ? "All" : "overdue")}
                        className={cn(
                          "hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold shrink-0 transition-colors",
                          currentDueDateFilter === "overdue"
                            ? "bg-red-600 border-red-600 text-white"
                            : "bg-red-50 border-red-100 text-red-600 hover:bg-red-100"
                        )}
                        aria-label="Gecikmiş görevleri filtrele"
                      >
                        <Clock className="w-3 h-3" />
                        {stats.overdueCount} Gecikmiş
                      </button>
                    )}
                  </div>

                  {/* View toggle + Add */}
                  <div className="flex items-center gap-2 shrink-0 ml-auto">

                    <div className="flex items-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50/80 p-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setViewMode("kanban")}
                        className={cn(
                          "flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-all",
                          viewMode === "kanban"
                            ? "bg-white text-[#3e5d8f] shadow-sm ring-1 ring-slate-200/80"
                            : "text-slate-500 hover:text-slate-700"
                        )}
                      >
                        <LayoutGrid className="h-3.5 w-3.5" />
                        Kanban
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode("list")}
                        className={cn(
                          "flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-all",
                          viewMode === "list"
                            ? "bg-white text-[#3e5d8f] shadow-sm ring-1 ring-slate-200/80"
                            : "text-slate-500 hover:text-slate-700"
                        )}
                      >
                        <List className="h-3.5 w-3.5" />
                        Liste
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode("people")}
                        className={cn(
                          "flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-all",
                          viewMode === "people"
                            ? "bg-white text-[#3e5d8f] shadow-sm ring-1 ring-slate-200/80"
                            : "text-slate-500 hover:text-slate-700"
                        )}
                      >
                        <Users className="h-3.5 w-3.5" />
                        Kişiler
                      </button>
                      {/* Takvim görünümü şu an devre dışı
                      <button
                        type="button"
                        onClick={() => setViewMode("calendar")}
                        className={cn(
                          "flex items-center gap-1.5 px-3 py-1.5 transition-colors font-medium border-l border-slate-200",
                          viewMode === "calendar"
                            ? "bg-slate-800 text-white"
                            : "text-slate-600 hover:bg-slate-50"
                        )}
                      >
                        <CalendarDays className="w-3.5 h-3.5" />
                        Takvim
                      </button>
                      */}
                    </div>

                    <Button
                      type="button"
                      onClick={handleAddCard}
                      className="h-9 gap-1.5 rounded-xl px-3.5 text-xs text-white shadow-sm transition hover:opacity-95"
                      style={{
                        backgroundColor: KANBAN_BRAND.primary,
                        boxShadow: `0 4px 14px ${KANBAN_BRAND.ring}`,
                      }}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Görev Ekle
                    </Button>
                  </div>
                </div>

                {/* Desktop filter strip — mock Görev panosu yaklaşımı */}
                <div className="hidden shrink-0 flex-col gap-2.5 border-b border-slate-200/70 bg-white/80 px-4 py-2.5 lg:flex">
                  <div className="flex flex-wrap items-center gap-2">
                    <div
                      className="flex items-center gap-0.5 rounded-xl bg-slate-100/90 p-0.5"
                      role="group"
                      aria-label="Ekip kapsamı"
                    >
                      {radioItems.map(({ value, label }) => {
                        const scope = teamScopeStats[value];
                        const peopleCount =
                          value === 2 && !scope
                            ? ekibimTeamUsers.filter((u) => u.id).length
                            : scope?.people;
                        const isActive = selectedRadio === value;
                        return (
                          <button
                            key={value}
                            type="button"
                            onClick={() => setSelectedRadio(value)}
                            className={cn(
                              "rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                              isActive
                                ? "bg-white text-[#3e5d8f] shadow-sm"
                                : "text-slate-500 hover:text-slate-700"
                            )}
                            aria-pressed={isActive}
                          >
                            {label}
                            {peopleCount != null && (
                              <span className="ml-1.5 tabular-nums text-[10px] opacity-70">
                                {peopleCount}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {selectedRadio === 2 && (isManager || isAdminUser || hasPerm) && (
                      <div
                        className="flex items-center gap-0.5 rounded-xl bg-slate-100/90 p-0.5"
                        role="group"
                        aria-label="Ekibim seviye derinliği"
                      >
                        {([1, 2] as const).map((depth) => {
                          const isActive = ekibimTeamDepth === depth;
                          return (
                            <button
                              key={depth}
                              type="button"
                              onClick={() => setEkibimTeamDepth(depth)}
                              className={cn(
                                "rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors",
                                isActive
                                  ? "bg-white text-[#3e5d8f] shadow-sm"
                                  : "text-slate-500 hover:text-slate-700"
                              )}
                              aria-pressed={isActive}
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

                    <div className="mx-1 hidden h-5 w-px bg-slate-200 sm:block" />

                    <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Görev türü">
                      {typeItems.map((type) => {
                        const isActive = currentFilter === type;
                        const typeCount =
                          type === "All"
                            ? sidebarBaseData.length
                            : sidebarBaseData.filter((d) => d.Type === type).length;
                        return (
                          <button
                            key={type}
                            type="button"
                            onClick={() => handleFilterChange(type)}
                            className={cn(
                              "rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                              isActive
                                ? "border-[rgba(62,93,143,0.35)] bg-[rgba(62,93,143,0.1)] text-[#3e5d8f]"
                                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                            )}
                          >
                            {type === "All" ? "Tümü" : type}
                            <span className="ml-1 tabular-nums text-[10px] opacity-70">{typeCount}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <label className="sr-only" htmlFor="kanban-dept-filter">
                      Departman
                    </label>
                    <select
                      id="kanban-dept-filter"
                      className="h-8 max-w-[200px] rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-700"
                      value={effectiveDepartmentFilter}
                      onChange={(e) => handleDepartmentFilter(e.target.value)}
                      aria-label="Departman filtresi"
                    >
                      <option value="All">Departman: Tümü</option>
                      {departmentTreeItems.map((item) => (
                        <option key={item.id} value={item.name}>
                          {`${"— ".repeat(item.depth)}${item.name}`}
                        </option>
                      ))}
                    </select>

                    <label className="sr-only" htmlFor="kanban-assignee-filter">
                      Atanan kişi
                    </label>
                    <select
                      id="kanban-assignee-filter"
                      className="h-8 max-w-[200px] rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-700"
                      value={currentAssigneeFilter}
                      onChange={(e) => handleAssigneeFilter(e.target.value)}
                      aria-label="Atanan kişi filtresi"
                    >
                      <option value="All">Atanan kişi: Tümü</option>
                      {uniqueAssignees.map(({ id, name }) => (
                        <option key={id} value={id}>
                          {name}
                        </option>
                      ))}
                    </select>

                    <label className="sr-only" htmlFor="kanban-priority-filter">
                      Öncelik
                    </label>
                    <select
                      id="kanban-priority-filter"
                      className="h-8 max-w-[180px] rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-700"
                      value={currentPriorityFilter}
                      onChange={(e) => {
                        const next = e.target.value;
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
                      aria-label="Öncelik filtresi"
                    >
                      <option value="All">Öncelik: Tümü</option>
                      {PRIORITY_OPTIONS.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Board / List area */}
                <div
                  ref={boardAreaRef}
                  className="flex-1 overflow-y-auto p-4 md:p-5"
                  style={boardAreaHeight > 0 ? { height: boardAreaHeight } : undefined}
                >
                  {/* Takvim görünümü şu an devre dışı
                  {viewMode === "calendar" ? (
                    <KanbanCalendarView tasks={filteredData} onTaskClick={handleCardClick} />
                  ) : */ viewMode === "list" ? (
                    <ListView data={filteredData} showProjectName={viewContext !== "no-project"} onRowClick={handleCardClick} />
                  ) : viewMode === "people" ? (
                    <PeopleStatsView stats={personStats} onPersonClick={handlePersonClick} />
                  ) : viewContext === "all-projects" ? (
                    filteredData.length === 0 ? (
                      <p className="text-center text-slate-400 text-sm py-16">Görev bulunamadı</p>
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
                </div>
              </div>
        </div>
      </div>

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
