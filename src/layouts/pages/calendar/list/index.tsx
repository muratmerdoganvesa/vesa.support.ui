import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import FilterCalendar, { filterData } from "../components/filter/filter";
import EventModal from "../components/eventmodal";
import getConfiguration from "confiuration";
import { useAlert } from "layouts/pages/hooks/useAlert";
import { useBusy } from "layouts/pages/hooks/useBusy";
import {
  HolidaysAndLeavesDto,
  PositionsApi,
  TicketDepartmensListDto,
  TicketDepartmentsApi,
  UserApi,
  UserCalendarApi,
  UserCalendarListDto,
  UserCalendarUpdateDto,
  UserWeeklyTasksDto,
} from "api/generated";
import {
  DayColumnKey,
  getDateRangeFromWeek,
  getIsoWeekInfo,
  getTaskColor,
  getUserInitials,
  getWeekDayDates,
  indexLeavesAndHolidays,
  PERCENTAGE_OPTIONS,
  shiftIsoWeek,
} from "../utils/utils";
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Plus,
  Search,
} from "lucide-react";
import { Button } from "components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "components/ui/tooltip";
import { cn } from "lib/utils";

// ─── Color palette (exported for compatibility) ───────────────────────────────

export const colors = {
  primary: "#4F46E5",
  success: "#10B981",
  warning: "#F59E0B",
  error: "#EF4444",
  text: {
    primary: "#1E293B",
    secondary: "#64748B",
    disabled: "#94A3B8",
  },
  background: {
    paper: "#FFFFFF",
    default: "#F8FAFC",
    hover: "#F1F5F9",
  },
  border: "#E2E8F0",
};

const VESA_COMPANY_ID = "2e5c2ba5-3eb8-414d-8bc7-08dd44716854";

const AvailableBadge = () => (
  <span className="ml-1 inline-flex shrink-0 items-center gap-0.5 rounded-full border border-green-700/40 bg-green-600/95 px-1.5 py-px text-[9px] font-semibold tracking-tight text-white shadow-sm">
    <Check className="size-2.5" aria-hidden />
    Müsait
  </span>
);

interface TableRowItem {
  id: string;
  firstName: string;
  lastName: string;
  department: string;
  position: string;
  email: string;
  monday: any[];
  tuesday: any[];
  wednesday: any[];
  thursday: any[];
  friday: any[];
  saturday: any[];
  sunday: any[];
}

// ─── Component ────────────────────────────────────────────────────────────────

function CalendarList() {
  const dispatchAlert = useAlert();
  const dispatchBusy = useBusy();
  const navigate = useNavigate();

  const initialWeekInfo = useMemo(() => getIsoWeekInfo(), []);

  const [authReady, setAuthReady] = useState(false);
  const [hasPerm, setHasPerm] = useState(false);
  const [isManager, setIsManager] = useState(false);
  const [userDepartment, setUserDepartment] = useState<TicketDepartmensListDto | null>(null);
  const [departmentsData, setDepartmentsData] = useState<TicketDepartmensListDto[]>([]);
  const [positionsData, setPositionsData] = useState<any[]>([]);
  const [levelData, setLevelData] = useState<any[]>([]);

  const [rawWeeklyTasks, setRawWeeklyTasks] = useState<UserWeeklyTasksDto[]>([]);
  const [leavesAndHolidays, setLeavesAndHolidays] = useState<HolidaysAndLeavesDto>({
    leaves: [],
    holidays: [],
  });

  const [filterParams, setFilterParams] = useState({
    week: initialWeekInfo.week,
    year: initialWeekInfo.year,
    departmentId: "",
    userIds: [] as string[],
    levelId: 0 as number | null,
    userMail: [] as string[],
    daysOfWeek: [] as string[],
    percentageId: [] as number[],
    isGetAll: false,
  });

  const [showWeekends, setShowWeekends] = useState(true);
  const [itemsPerPage, setItemsPerPage] = useState(50);
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(0);
  const [modalEventOpen, setModalEventOpen] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<UserCalendarListDto | null>(null);

  const tableAbortRef = useRef<AbortController | null>(null);

  // ── Single consolidated bootstrap (eliminates 3x perm + 2x dept calls) ─────

  useEffect(() => {
    let cancelled = false;

    const bootstrap = async () => {
      try {
        dispatchBusy({ isBusy: true });
        const conf = getConfiguration();
        const calApi = new UserCalendarApi(conf);
        const deptApi = new TicketDepartmentsApi(conf);
        const posApi = new PositionsApi(conf);
        const userApi = new UserApi(conf);

        const [permRes, managerRes, deptRes, posRes, levelRes] = await Promise.all([
          calApi.apiUserCalendarCheckOtherDeptpermGet(),
          calApi.apiUserCalendarCheckUserIsManagerGet(),
          deptApi.apiTicketDepartmentsGetOnlyVesaDepartmentsGet(),
          posApi.apiPositionsGetPositionsByCompanyGet(VESA_COMPANY_ID),
          userApi.apiUserUserLevelsGet(),
        ]);

        if (cancelled) return;

        const otherDeptPerm = Boolean(permRes.data.perm);
        setHasPerm(otherDeptPerm);
        setIsManager(Boolean(managerRes.data.perm));
        setDepartmentsData(deptRes.data ?? []);
        setPositionsData(posRes.data ?? []);
        setLevelData((levelRes.data as any) ?? []);

        if (!otherDeptPerm) {
          const userDeptRes = await userApi.apiUserUserDepartmentGet();
          if (cancelled) return;
          setUserDepartment(userDeptRes.data ?? null);
          setFilterParams((prev) => ({
            ...prev,
            departmentId: userDeptRes.data?.id ?? "",
          }));
        }

        setAuthReady(true);
      } catch (error) {
        console.error("CalendarList bootstrap failed", error);
        if (!cancelled) {
          dispatchAlert({
            message: "Sayfa verileri hazırlanırken bir hata oluştu",
            type: "Error",
          });
        }
      } finally {
        if (!cancelled) {
          dispatchBusy({ isBusy: false });
        }
      }
    };

    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, [dispatchBusy, dispatchAlert]);

  // ── Fetch weekly tasks & leaves in parallel ─────────────────────────────────

  const handleFetchTableData = useCallback(async () => {
    tableAbortRef.current?.abort();
    const controller = new AbortController();
    tableAbortRef.current = controller;

    try {
      dispatchBusy({ isBusy: true });
      const conf = getConfiguration();
      const api = new UserCalendarApi(conf);
      const reqOptions = { signal: controller.signal };

      const [tasksRes, leavesRes] = await Promise.all([
        api.apiUserCalendarGetTasksByWeeklyGet(
          filterParams.year,
          filterParams.week,
          filterParams.userIds.length ? filterParams.userIds : undefined,
          filterParams.departmentId || undefined,
          filterParams.levelId || undefined,
          filterParams.daysOfWeek.length ? filterParams.daysOfWeek : undefined,
          filterParams.percentageId.length ? filterParams.percentageId : undefined,
          filterParams.isGetAll || undefined,
          reqOptions
        ),
        api.apiUserCalendarGetEmployeeLeavesByWeeklyGet(
          filterParams.year,
          filterParams.week,
          filterParams.userMail.length ? filterParams.userMail : undefined,
          reqOptions
        ),
      ]);

      if (controller.signal.aborted) return;

      setRawWeeklyTasks(tasksRes.data ?? []);
      setLeavesAndHolidays(leavesRes.data ?? { leaves: [], holidays: [] });
    } catch (error: any) {
      if (error?.name === "CanceledError" || error?.code === "ERR_CANCELED") return;
      console.error("Error fetching table data:", error);
      dispatchAlert({
        message: "Haftalık görev verileri yüklenirken bir hata oluştu",
        type: "Error",
      });
    } finally {
      if (!controller.signal.aborted) {
        dispatchBusy({ isBusy: false });
      }
    }
  }, [filterParams, dispatchBusy, dispatchAlert]);

  useEffect(() => {
    if (!authReady || filterParams.week <= 0) return;
    if (!hasPerm && (!filterParams.departmentId || filterParams.userIds.length === 0)) return;
    void handleFetchTableData();
  }, [authReady, hasPerm, filterParams, handleFetchTableData]);

  useEffect(() => {
    return () => {
      tableAbortRef.current?.abort();
    };
  }, []);

  // ── Derived lookup maps & transformed rows (race-condition free, O(1)) ──────

  const departmentMap = useMemo(() => {
    const map = new Map<string, string>();
    departmentsData.forEach((d) => {
      if (d?.id) map.set(String(d.id), d.departmentText ?? "");
    });
    return map;
  }, [departmentsData]);

  const positionMap = useMemo(() => {
    const map = new Map<string, string>();
    positionsData.forEach((p) => {
      if (p?.id) map.set(String(p.id), p.name ?? "");
    });
    return map;
  }, [positionsData]);

  const indexedLeavesAndHolidays = useMemo(
    () => indexLeavesAndHolidays(leavesAndHolidays),
    [leavesAndHolidays]
  );

  const tableRows: TableRowItem[] = useMemo(() => {
    if (!rawWeeklyTasks.length) return [];

    return rawWeeklyTasks.map((weeklyTask) => {
      const dayTaskMap: Record<DayColumnKey, any[]> = {
        monday: [],
        tuesday: [],
        wednesday: [],
        thursday: [],
        friday: [],
        saturday: [],
        sunday: [],
      };

      weeklyTask.tasks?.forEach((task) => {
        if (!task.daysOfWeek) return;
        if (task.daysOfWeek[0]) dayTaskMap.monday.push(task);
        if (task.daysOfWeek[1]) dayTaskMap.tuesday.push(task);
        if (task.daysOfWeek[2]) dayTaskMap.wednesday.push(task);
        if (task.daysOfWeek[3]) dayTaskMap.thursday.push(task);
        if (task.daysOfWeek[4]) dayTaskMap.friday.push(task);
        if (task.daysOfWeek[5]) dayTaskMap.saturday.push(task);
        if (task.daysOfWeek[6]) dayTaskMap.sunday.push(task);
      });

      const firstTask = weeklyTask.tasks?.[0];
      const userInfo = firstTask?.userAppDtoWithoutPhoto ?? {
        firstName: weeklyTask.firstName || "",
        lastName: weeklyTask.lastName || "",
        email: weeklyTask.email || "",
        ticketDepartmentId: weeklyTask.ticketDepartmentId || "",
        positionId: weeklyTask.positionId || "",
      };

      const deptId = userInfo.ticketDepartmentId ? String(userInfo.ticketDepartmentId) : "";
      const posId = userInfo.positionId ? String(userInfo.positionId) : "";

      return {
        id: String(weeklyTask.userId ?? ""),
        firstName: userInfo.firstName || "",
        lastName: userInfo.lastName || "",
        department: departmentMap.get(deptId) || "",
        position: positionMap.get(posId) || "",
        email: userInfo.email || "",
        ...dayTaskMap,
      };
    });
  }, [rawWeeklyTasks, departmentMap, positionMap]);

  // ── Week navigation & filter handlers ───────────────────────────────────────

  const handleShiftWeek = (delta: number) => {
    const next = shiftIsoWeek(filterParams.week, filterParams.year, delta);
    setFilterParams((prev) => ({ ...prev, week: next.week, year: next.year }));
    setCurrentPage(0);
  };

  const handleJumpToCurrentWeek = () => {
    const current = getIsoWeekInfo();
    setFilterParams((prev) => ({ ...prev, week: current.week, year: current.year }));
    setCurrentPage(0);
  };

  const handleFilterApply = useCallback((data: filterData) => {
    setFilterParams((prev) => ({
      week: parseInt(data.week, 10) || prev.week,
      year: parseInt(data.year, 10) || prev.year,
      departmentId: data.selectedDepartmentForm || "",
      userIds: (data.selectedUsers?.map((u) => u.id).filter(Boolean) as string[]) || [],
      userMail: (data.selectedUsers?.map((u) => u.email).filter(Boolean) as string[]) || [],
      levelId: data.selectedLevelForm ?? null,
      daysOfWeek: (data.selectedDays || []).map(String),
      percentageId: (data.selectedPercentage || []).map(Number),
      isGetAll: data.showAll ?? false,
    }));
    setCurrentPage(0);
  }, []);

  const handleEditTask = async (updatedTask: UserCalendarListDto): Promise<boolean> => {
    try {
      dispatchBusy({ isBusy: true });
      const updateTask: UserCalendarUpdateDto = {
        id: updatedTask.id,
        name: updatedTask.name,
        startDate: updatedTask.startDate,
        endDate: updatedTask.endDate,
        percentage: updatedTask.percentage,
        customerRefId: updatedTask.customerRefId,
        userAppId: updatedTask.userAppId,
        description: updatedTask.description,
        workLocation: updatedTask.workLocation,
        isAvailable: updatedTask.isAvailable,
      };
      const conf = getConfiguration();
      const api = new UserCalendarApi(conf);
      await api.apiUserCalendarPut(updateTask);
      dispatchAlert({ message: "Görev başarıyla güncellendi", type: "Success" });
      void handleFetchTableData();
      return true;
    } catch (error) {
      console.error("Failed to update task from list", error);
      dispatchAlert({ message: "Görev güncellenirken bir hata oluştu", type: "Error" });
      return false;
    } finally {
      dispatchBusy({ isBusy: false });
    }
  };

  const handleOpenTaskEdit = useCallback((task: any) => {
    setSelectedEvent(task as UserCalendarListDto);
    setModalEventOpen(true);
  }, []);

  // ── Week columns, date range, search & pagination ───────────────────────────

  const weekDays = useMemo(
    () => getWeekDayDates(filterParams.week, filterParams.year),
    [filterParams.week, filterParams.year]
  );

  const visibleWeekDays = useMemo(
    () => (showWeekends ? weekDays : weekDays.filter((d) => !d.isWeekend)),
    [weekDays, showWeekends]
  );

  const weekRangeLabel = useMemo(() => {
    if (!filterParams.week || !filterParams.year) return "";
    const { startDate, endDate } = getDateRangeFromWeek(filterParams.week, filterParams.year);
    const fmt = (iso: string) => {
      const [y, m, d] = iso.split("-");
      return `${d}.${m}.${y}`;
    };
    return `${fmt(startDate)} – ${fmt(endDate)}`;
  }, [filterParams.week, filterParams.year]);

  const isViewingCurrentWeek =
    filterParams.week === initialWeekInfo.week && filterParams.year === initialWeekInfo.year;

  const filteredData = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return tableRows;
    return tableRows.filter(
      (row) =>
        `${row.firstName} ${row.lastName}`.toLowerCase().includes(q) ||
        row.department.toLowerCase().includes(q) ||
        row.position.toLowerCase().includes(q) ||
        row.email.toLowerCase().includes(q)
    );
  }, [tableRows, searchQuery]);

  const pageCount = Math.ceil(filteredData.length / itemsPerPage);
  const pagedData = useMemo(
    () => filteredData.slice(currentPage * itemsPerPage, (currentPage + 1) * itemsPerPage),
    [filteredData, currentPage, itemsPerPage]
  );

  // ── Dynamic-import Excel export using already-loaded data ───────────────────

  const formatExportDate = (dateString?: string | null) => {
    if (!dateString) return "";
    const date = new Date(dateString);
    if (Number.isNaN(date.getTime())) return "";
    const day = String(date.getDate()).padStart(2, "0");
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const year = date.getFullYear();
    return `${day}.${month}.${year}`;
  };

  const handleExcelExport = async () => {
    if (rawWeeklyTasks.length === 0) {
      dispatchAlert({ message: "Dışa aktarılacak veri bulunamadı", type: "Warning" });
      return;
    }

    try {
      dispatchBusy({ isBusy: true });
      const XLSX = await import("xlsx");

      type ExportRow = {
        Firstname: string;
        Lastname: string;
        Customer: string;
        Task: string;
        StartDate: string;
        EndDate: string;
        Description: string;
        WorkloadPercentage: string;
      };

      const columns: (keyof ExportRow)[] = [
        "Firstname",
        "Lastname",
        "Customer",
        "Task",
        "StartDate",
        "EndDate",
        "Description",
        "WorkloadPercentage",
      ];

      const dataToExport: ExportRow[] = rawWeeklyTasks.flatMap((item) =>
        (item.tasks ?? []).map((task) => ({
          Firstname: task.userAppDtoWithoutPhoto?.firstName ?? item.firstName ?? "",
          Lastname: task.userAppDtoWithoutPhoto?.lastName ?? item.lastName ?? "",
          Customer: task.customerRef?.name ?? "",
          Task: task.name ?? "",
          StartDate: formatExportDate(task.startDate),
          EndDate: formatExportDate(task.endDate),
          Description: task.description ?? "",
          WorkloadPercentage: task.percentage != null ? `%${task.percentage}` : "",
        }))
      );

      const ws = XLSX.utils.json_to_sheet(dataToExport, { header: columns as string[] });
      ws["!cols"] = columns.map((col) => {
        const maxLength = Math.max(
          col.length,
          ...dataToExport.map((row) => (row[col] ?? "").toString().length)
        );
        return { wch: Math.min(maxLength + 2, 50) };
      });
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Weekly Tasks");
      XLSX.writeFile(wb, `${filterParams.week}-${filterParams.year}_Tasks.xlsx`);
    } catch (error) {
      console.error("Excel export error:", error);
      dispatchAlert({ message: "Excel dışa aktarma sırasında bir hata oluştu", type: "Error" });
    } finally {
      dispatchBusy({ isBusy: false });
    }
  };

  // ── Cell renderer (O(1) lookup, shared TooltipProvider, no hidden badges) ───

  const renderDayCell = (tasks: any[], day: DayColumnKey, email: string) => {
    const holiday = indexedLeavesAndHolidays.holidayByDay.get(day);
    const leave = email
      ? indexedLeavesAndHolidays.leaveByEmailAndDay.get(`${email.toLowerCase()}|${day}`)
      : undefined;

    if (!tasks || tasks.length === 0) {
      if (holiday) {
        return (
          <div className="flex items-center rounded border border-blue-200 bg-blue-50 px-2 py-1 dark:border-blue-900 dark:bg-blue-950/50">
            <span className="truncate text-xs font-medium text-blue-700 dark:text-blue-300">
              {holiday.resmi_Tatil}
            </span>
          </div>
        );
      }
      if (leave) {
        return (
          <div className="flex items-center rounded border border-purple-200 bg-purple-50 px-2 py-1 dark:border-purple-900 dark:bg-purple-950/50">
            <span className="truncate text-xs font-medium text-purple-700 dark:text-purple-300">
              {leave.atext}
            </span>
          </div>
        );
      }
      return (
        <div className="flex w-full items-center justify-center">
          <span className="text-sm text-muted-foreground/40">—</span>
        </div>
      );
    }

    const mainTask = tasks[0];
    const mainColor = getTaskColor(mainTask.percentage);
    const mainLabel = `${mainTask.name ?? ""}${mainTask.customerRef?.name ? ` - ${mainTask.customerRef.name}` : ""}`;

    const holidayBadge = holiday && (
      <div className="flex items-center rounded border border-blue-200 bg-blue-50 px-2 py-0.5 dark:border-blue-900 dark:bg-blue-950/50">
        <span className="truncate text-[11px] font-medium text-blue-700 dark:text-blue-300">
          {holiday.resmi_Tatil}
        </span>
      </div>
    );

    const leaveBadge = leave && (
      <div className="flex items-center rounded border border-purple-200 bg-purple-50 px-2 py-0.5 dark:border-purple-900 dark:bg-purple-950/50">
        <span className="truncate text-[11px] font-medium text-purple-700 dark:text-purple-300">
          İzinli - {leave.atext}
        </span>
      </div>
    );

    if (tasks.length === 1) {
      return (
        <div className="w-full space-y-1">
          {holidayBadge}
          {leaveBadge}
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => handleOpenTaskEdit(mainTask)}
                className="flex w-full cursor-pointer items-center justify-between gap-1 rounded-md px-2 py-1 text-left text-xs text-white transition-opacity hover:opacity-90"
                style={{ backgroundColor: mainColor }}
              >
                <span className="truncate font-medium">{mainLabel}</span>
                {mainTask.isAvailable && <AvailableBadge />}
              </button>
            </TooltipTrigger>
            <TooltipContent
              side="top"
              className="max-w-[300px] rounded-lg border border-border bg-popover p-2 text-popover-foreground shadow-lg"
            >
              <p className="break-words text-xs font-medium">{mainLabel}</p>
              {mainTask.percentage != null && (
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Yoğunluk: %{mainTask.percentage} · Düzenlemek için tıklayın
                </p>
              )}
            </TooltipContent>
          </Tooltip>
        </div>
      );
    }

    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <div className="w-full space-y-1">
            {holidayBadge}
            {leaveBadge}
            <button
              type="button"
              onClick={() => handleOpenTaskEdit(mainTask)}
              className="flex w-full cursor-pointer items-center justify-between gap-1 rounded-md px-2 py-1 text-left text-xs text-white transition-opacity hover:opacity-90"
              style={{ backgroundColor: mainColor }}
            >
              <span className="truncate font-medium">{mainLabel}</span>
              <div className="flex shrink-0 items-center gap-1">
                {mainTask.isAvailable && <AvailableBadge />}
                <span
                  className="shrink-0 rounded bg-white px-1 py-0.5 text-[10px] font-bold leading-none"
                  style={{ color: mainColor }}
                >
                  +{tasks.length - 1}
                </span>
              </div>
            </button>
          </div>
        </TooltipTrigger>
        <TooltipContent
          side="top"
          className="max-w-[320px] rounded-lg border border-border bg-popover p-2.5 text-popover-foreground shadow-lg"
        >
          <div className="space-y-1.5">
            {holiday && (
              <div className="rounded border border-blue-200 bg-blue-50 px-2 py-1 text-xs font-medium text-blue-700">
                {holiday.resmi_Tatil}
              </div>
            )}
            {leave && (
              <div className="rounded border border-purple-200 bg-purple-50 px-2 py-1 text-xs font-medium text-purple-700">
                {leave.atext}
              </div>
            )}
            <p className="text-xs font-semibold text-muted-foreground">
              Görevler ({tasks.length}):
            </p>
            {tasks.map((task: any, index: number) => {
              const color = getTaskColor(task.percentage);
              const label = `${task.name ?? ""}${task.customerRef?.name ? ` - ${task.customerRef.name}` : ""}`;
              return (
                <button
                  key={task.id ?? index}
                  type="button"
                  onClick={() => handleOpenTaskEdit(task)}
                  className="flex w-full items-center justify-between gap-1 rounded-md px-2 py-1 text-left text-xs text-white hover:opacity-90"
                  style={{ backgroundColor: color }}
                >
                  <span className="break-words font-medium">{label}</span>
                  {task.isAvailable && <AvailableBadge />}
                </button>
              );
            })}
          </div>
        </TooltipContent>
      </Tooltip>
    );
  };

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <DashboardLayout>
      <DashboardNavbar />

      <div className="mx-1 mt-1 space-y-4">
        {/* Page Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border/60 bg-card px-6 py-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600">
              <CalendarDays className="size-5 text-white" aria-hidden />
            </div>
            <div>
              <h1 className="text-lg font-bold leading-tight tracking-tight text-foreground">
                Ekip Planlama
              </h1>
              <span className="text-sm text-muted-foreground">
                Haftalık ekip yoğunluğunu görüntüleyin, görevleri yönetin ve takvimden planlayın
              </span>
            </div>
          </div>

          <Button
            type="button"
            onClick={() => navigate("/calendar/detail")}
            className="shrink-0 gap-2 bg-indigo-600 text-white shadow-sm hover:bg-indigo-700"
          >
            <Plus className="size-4" aria-hidden />
            Takvimde Planla
          </Button>
        </div>

        {/* Filter Panel */}
        <FilterCalendar
          initialWeek={filterParams.week}
          initialYear={filterParams.year}
          hasPerm={hasPerm}
          isManager={isManager}
          authReady={authReady}
          departmentData={departmentsData}
          levelData={levelData}
          userDepartment={userDepartment}
          onFilterApply={handleFilterApply}
        />

        {/* Table Card */}
        <div className="overflow-hidden rounded-xl border border-border/60 bg-card shadow-sm">
          {/* Toolbar: Search + Quick Week Navigation + Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/50 bg-muted/30 px-5 py-3">
            {/* Search */}
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(0);
                }}
                placeholder="Ad, soyad, departman ara..."
                aria-label="Tabloda ara"
                className="h-9 w-60 rounded-lg border border-border/60 bg-background pl-9 pr-3 text-sm text-foreground transition-all focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100 dark:focus:ring-indigo-950"
              />
            </div>

            {/* Quick Week Switcher */}
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleShiftWeek(-1)}
                aria-label="Önceki hafta"
                className="size-8 p-0"
              >
                <ChevronLeft className="size-4" aria-hidden />
              </Button>

              <div className="flex items-center gap-2 rounded-lg border border-border/60 bg-background px-3 py-1.5 text-xs">
                <span className="font-semibold text-foreground">
                  {filterParams.week}. Hafta, {filterParams.year}
                </span>
                {weekRangeLabel && (
                  <span className="hidden text-muted-foreground sm:inline">
                    ({weekRangeLabel})
                  </span>
                )}
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleShiftWeek(1)}
                aria-label="Sonraki hafta"
                className="size-8 p-0"
              >
                <ChevronRight className="size-4" aria-hidden />
              </Button>

              {!isViewingCurrentWeek && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleJumpToCurrentWeek}
                  className="h-8 text-xs text-indigo-600 hover:bg-indigo-50 dark:text-indigo-300"
                >
                  Bu Hafta
                </Button>
              )}
            </div>

            {/* Right Controls */}
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant={showWeekends ? "outline" : "secondary"}
                size="sm"
                onClick={() => setShowWeekends((v) => !v)}
                className="h-8 text-xs"
              >
                {showWeekends ? "Hafta Sonu: Açık" : "Hafta Sonu: Gizli"}
              </Button>

              <div className="flex items-center gap-1.5">
                <span className="whitespace-nowrap text-xs text-muted-foreground">Göster:</span>
                <select
                  value={itemsPerPage}
                  onChange={(e) => {
                    setItemsPerPage(Number(e.target.value));
                    setCurrentPage(0);
                  }}
                  aria-label="Sayfa başına kayıt sayısı"
                  className="h-8 rounded-lg border border-border/60 bg-background px-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-indigo-300"
                >
                  {[10, 20, 50, 100].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleExcelExport}
                className="h-8 gap-1.5 text-xs"
              >
                <Download className="size-3.5" aria-hidden />
                Excel
              </Button>
            </div>
          </div>

          {/* Color Legend Bar */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-border/40 bg-card px-5 py-2 text-[11px] text-muted-foreground">
            <span className="font-semibold text-foreground/80">Yoğunluk:</span>
            {PERCENTAGE_OPTIONS.map((opt) => (
              <span key={opt.id} className="inline-flex items-center gap-1.5">
                <span
                  className="size-2.5 rounded-full"
                  style={{ backgroundColor: opt.color }}
                />
                {opt.description}
              </span>
            ))}
            <span className="hidden text-border sm:inline">|</span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded border border-purple-300 bg-purple-100" />
              İzinli
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded border border-blue-300 bg-blue-100" />
              Resmi Tatil
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-green-600" />
              Müsait
            </span>
          </div>

          {/* Table with single shared TooltipProvider and single opaque sticky Personel column */}
          <TooltipProvider delayDuration={200}>
            <div className="relative overflow-x-auto">
              <table className="min-w-full divide-y divide-border/50 text-sm">
                <thead>
                  <tr className="border-b border-border/50 bg-muted">
                    <th className="sticky left-0 z-20 min-w-[200px] border-r border-border/50 bg-muted px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground whitespace-nowrap">
                      Personel
                    </th>
                    <th className="min-w-[130px] px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground whitespace-nowrap">
                      Departman
                    </th>
                    <th className="min-w-[130px] px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground whitespace-nowrap">
                      Pozisyon
                    </th>
                    {visibleWeekDays.map((day) => (
                      <th
                        key={day.key}
                        className={cn(
                          "min-w-[155px] px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wide whitespace-nowrap",
                          day.isToday
                            ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                            : day.isWeekend
                              ? "bg-muted/80 text-muted-foreground/75"
                              : "text-muted-foreground"
                        )}
                      >
                        <div className="flex items-baseline justify-between gap-1.5">
                          <span>{day.label}</span>
                          {day.dateLabel && (
                            <span
                              className={cn(
                                "text-[10px] font-medium normal-case",
                                day.isToday
                                  ? "rounded bg-indigo-600 px-1.5 py-0.5 text-white"
                                  : "text-muted-foreground/80"
                              )}
                            >
                              {day.dateLabel}
                            </span>
                          )}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody className="divide-y divide-border/40 bg-card">
                  {pagedData.length === 0 ? (
                    <tr>
                      <td
                        colSpan={3 + visibleWeekDays.length}
                        className="px-5 py-14 text-center"
                      >
                        <div className="flex flex-col items-center gap-3">
                          <div className="flex size-14 items-center justify-center rounded-2xl bg-muted/60">
                            <CalendarDays
                              className="size-7 text-muted-foreground/40"
                              aria-hidden
                            />
                          </div>
                          <p className="text-sm font-medium text-muted-foreground">
                            {tableRows.length === 0
                              ? "Haftalık görev verisi bulunamadı"
                              : "Arama kriterine uygun kayıt bulunamadı"}
                          </p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    pagedData.map((row, rowIdx) => {
                      const fullName = `${row.firstName} ${row.lastName}`.trim();
                      const initials = getUserInitials(row.firstName, row.lastName);
                      return (
                        <tr
                          key={row.id || rowIdx}
                          className="group transition-colors hover:bg-accent/30"
                        >
                          {/* Single Opaque Sticky Personel Column */}
                          <td className="sticky left-0 z-10 border-r border-border/40 bg-card px-4 py-2.5 whitespace-nowrap group-hover:bg-accent/30">
                            <button
                              type="button"
                              onClick={() =>
                                navigate(
                                  row.id
                                    ? `/calendar/detail?userId=${encodeURIComponent(row.id)}`
                                    : "/calendar/detail"
                                )
                              }
                              title="Kişinin takvim detayını aç"
                              className="flex w-full items-center gap-2.5 text-left focus:outline-none"
                            >
                              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
                                {initials}
                              </span>
                              <span className="truncate text-sm font-semibold text-foreground group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                                {fullName}
                              </span>
                              <ExternalLink
                                className="ml-auto size-3 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"
                                aria-hidden
                              />
                            </button>
                          </td>

                          {/* Department */}
                          <td className="px-4 py-2.5 whitespace-nowrap">
                            <span className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                              {row.department || "—"}
                            </span>
                          </td>

                          {/* Position */}
                          <td className="px-4 py-2.5 whitespace-nowrap">
                            <span className="rounded-md border border-indigo-100 bg-indigo-50 px-2 py-0.5 text-xs text-indigo-600 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-300">
                              {row.position || "—"}
                            </span>
                          </td>

                          {/* Day Columns */}
                          {visibleWeekDays.map((day) => (
                            <td
                              key={day.key}
                              className={cn(
                                "min-w-[155px] max-w-[190px] px-2 py-2",
                                day.isToday && "bg-indigo-50/40 dark:bg-indigo-950/20",
                                day.isWeekend && !day.isToday && "bg-muted/25"
                              )}
                            >
                              {renderDayCell(row[day.key], day.key, row.email)}
                            </td>
                          ))}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </TooltipProvider>

          {/* Pagination footer */}
          {pageCount > 0 && (
            <div className="flex items-center justify-between gap-3 border-t border-border/50 bg-card px-5 py-3">
              <span className="text-xs text-muted-foreground">
                {filteredData.length} kayıttan{" "}
                <span className="font-semibold text-foreground">
                  {Math.min(currentPage * itemsPerPage + 1, filteredData.length)}–
                  {Math.min((currentPage + 1) * itemsPerPage, filteredData.length)}
                </span>{" "}
                gösteriliyor
              </span>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={currentPage === 0}
                  onClick={() => setCurrentPage((p) => p - 1)}
                  aria-label="Önceki sayfa"
                  className="flex size-7 items-center justify-center rounded-md border border-border/60 text-muted-foreground transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft className="size-3.5" aria-hidden />
                </button>

                {Array.from({ length: Math.min(pageCount, 7) }).map((_, i) => {
                  const page =
                    pageCount <= 7
                      ? i
                      : currentPage < 4
                        ? i
                        : currentPage > pageCount - 5
                          ? pageCount - 7 + i
                          : currentPage - 3 + i;
                  if (page < 0 || page >= pageCount) return null;
                  return (
                    <button
                      key={page}
                      type="button"
                      onClick={() => setCurrentPage(page)}
                      aria-label={`Sayfa ${page + 1}`}
                      aria-current={currentPage === page ? "page" : undefined}
                      className={cn(
                        "h-7 min-w-[28px] rounded-md border px-1.5 text-xs transition-colors",
                        currentPage === page
                          ? "border-indigo-600 bg-indigo-600 font-semibold text-white"
                          : "border-border/60 text-foreground/70 hover:bg-accent"
                      )}
                    >
                      {page + 1}
                    </button>
                  );
                })}

                <button
                  type="button"
                  disabled={currentPage >= pageCount - 1}
                  onClick={() => setCurrentPage((p) => p + 1)}
                  aria-label="Sonraki sayfa"
                  className="flex size-7 items-center justify-center rounded-md border border-border/60 text-muted-foreground transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronRight className="size-3.5" aria-hidden />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Inline Event Edit Modal */}
        <EventModal
          open={modalEventOpen}
          onClose={() => setModalEventOpen(false)}
          selectedDate={{ start: "", end: "" }}
          selectedEvent={selectedEvent}
          onEditEvent={handleEditTask}
          hasPerm={hasPerm}
        />
      </div>
    </DashboardLayout>
  );
}

export default CalendarList;
