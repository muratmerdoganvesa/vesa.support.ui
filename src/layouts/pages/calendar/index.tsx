import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Calendar from "examples/Calendar";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  TicketDepartmensListDto,
  TicketDepartmentsApi,
  UserApi,
  UserApp,
  UserCalendarApi,
  UserCalendarInsertDto,
  UserCalendarListDto,
  UserCalendarUpdateDto,
  WorkCompanyDto,
  WorkLocation,
} from "api/generated/api";
import {
  collectAndStripUserPhotos,
  getCurrentDate,
  getFallbackVisibleMonths,
  getMonthsCoveringRange,
  getUserInitials,
  stripUserPhoto,
  toJpegDataUrl,
} from "./utils/utils";
import { clientData, getWorkLocationData, IWorkLocation } from "./controller";
import getConfiguration from "confiuration";
import "./index.css";
import { useBusy } from "../hooks/useBusy";
import { useAlert } from "../hooks/useAlert";
import CustomMessageBox from "../Components/CustomMessageBox";
import { useNavigate, useSearchParams } from "react-router-dom";
import TaskModal from "./components/taskmodal";
import EventModal from "./components/eventmodal";
import { CalendarMultiSelect, CalendarSearchableSelect } from "./components/CalendarSelects";
import {
  Check,
  ChevronLeft,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Users,
  X,
} from "lucide-react";
import { Button } from "components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "components/ui/tooltip";
import { cn } from "lib/utils";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface TaskEvent {
  title: string;
  start: string;
  end: string;
  className: string;
  client: WorkCompanyDto;
  description: string;
  id?: string | number;
}

interface SelectArg {
  start: Date;
  end: Date;
  startStr: string;
  endStr: string;
  allDay: boolean;
  jsEvent: MouseEvent;
  view: object;
}

interface DatesSetArg {
  start: Date;
  end: Date;
  startStr: string;
  endStr: string;
  view: {
    currentStart: Date;
    currentEnd: Date;
    type: string;
    [key: string]: any;
  };
}

interface EventContentArg {
  event: {
    id: string;
    title: string;
    start: Date | null;
    end: Date | null;
    startStr: string;
    endStr: string;
    extendedProps: {
      className?: string;
      customerRef?: WorkCompanyDto;
      customerRefId?: string;
      description?: string;
      startDate?: string;
      endDate?: string;
      color?: string;
      userApp?: UserApp;
      userAppId?: string;
      workLocation?: WorkLocation;
      isLeave?: boolean;
      isHoliday?: boolean;
      firstName?: string;
      lastName?: string;
      mail?: string;
      status?: string;
      isAvailable?: boolean;
      [key: string]: any;
    };
  };
  timeText: string;
}

const CALENDAR_HEADER_TOOLBAR = {
  left: "prev,next today",
  center: "title",
  right: "dayGridMonth,dayGridWeek",
};

const CALENDAR_BUTTON_TEXT = {
  today: "Bugün",
  month: "Ay",
  week: "Hafta",
};

const CALENDAR_BUSINESS_HOURS = {
  daysOfWeek: [1, 2, 3, 4, 5],
  startTime: "09:00",
  endTime: "18:00",
};

const formatEventDate = (date: Date | null | undefined, fallback: string): string => {
  if (!date) return fallback;
  try {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  } catch {
    return fallback;
  }
};

const extractTaskDtoFromEvent = (event: EventContentArg["event"]): UserCalendarListDto => ({
  id: event.id,
  name: event.title || "",
  startDate: event.extendedProps.startDate || formatEventDate(event.start, event.startStr),
  endDate: event.extendedProps.endDate || formatEventDate(event.end, event.endStr),
  description: event.extendedProps.description || "",
  customerRef: event.extendedProps.customerRef || undefined,
  color: event.extendedProps.color || "",
  userAppDto: event.extendedProps.userAppDto || undefined,
  customerRefId: event.extendedProps.customerRefId || undefined,
  userAppId: event.extendedProps.userAppId || undefined,
  percentage: event.extendedProps.percentage || "0",
  workLocation: event.extendedProps.workLocation || undefined,
  userAppDtoWithoutPhoto: event.extendedProps.userAppDtoWithoutPhoto || undefined,
  isAvailable: Boolean(event.extendedProps.isAvailable),
});

// ─── Component ────────────────────────────────────────────────────────────────

function CalendarPage(): JSX.Element {
  const dispatchBusy = useBusy();
  const dispatchAlert = useAlert();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requestedUserId = searchParams.get("userId");

  const [events, setEvents] = useState<any[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalEventOpen, setModalEventOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [selectedDate, setSelectedDate] = useState({ start: "", end: "" });
  const [selectedEvent, setSelectedEvent] = useState<UserCalendarListDto | null>(null);

  const [teamUsers, setTeamUsers] = useState<UserApp[]>([]);
  const [departmentData, setDepartmentData] = useState<TicketDepartmensListDto[]>([]);
  const [selectedDepartment, setSelectedDepartment] = useState<TicketDepartmensListDto | null>(null);
  const [levelData, setLevelData] = useState<any[]>([]);
  const [selectedLevel, setSelectedLevel] = useState<any>(null);
  const [selectedUsers, setSelectedUsers] = useState<UserApp[]>([]);
  const [selectedFieldUsers, setSelectedFieldUsers] = useState<UserApp[]>([]);
  const [userData, setUserData] = useState<UserApp[]>([]);
  const [hasPerm, setHasPerm] = useState(false);
  const [isManager, setIsManager] = useState(false);

  // Shared modal lookup cache (loaded lazily once when any modal opens)
  const [clientOptions, setClientOptions] = useState<WorkCompanyDto[]>([]);
  const [workLocationOptions, setWorkLocationOptions] = useState<IWorkLocation[]>([]);
  const modalLookupsLoadedRef = useRef(false);

  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isLeaveConflictDialogOpen, setIsLeaveConflictDialogOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{
    id: string;
    startDate: string;
    endDate: string;
  } | null>(null);

  const visibleRangeRef = useRef<{ start: Date; end: Date } | null>(null);
  const fetchRequestRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const lastFetchedKeyRef = useRef("");
  const inFlightKeyRef = useRef("");
  const initialDate = useMemo(() => getCurrentDate(), []);

  /** Cached data-URL photos keyed by user id — keeps base64 out of calendar event state. */
  const [userPhotoById, setUserPhotoById] = useState<Record<string, string>>({});

  const mergeUserPhotos = useCallback((photos: Record<string, string>) => {
    if (Object.keys(photos).length === 0) return;
    setUserPhotoById((prev) => ({ ...prev, ...photos }));
  }, []);

  const ensureModalLookups = useCallback(() => {
    if (modalLookupsLoadedRef.current) return;
    modalLookupsLoadedRef.current = true;
    void Promise.all([
      clientData()
        .then((data) => {
          if (data) setClientOptions(data);
        })
        .catch((err) => console.error("Failed to fetch clients", err)),
      getWorkLocationData()
        .then((data) => {
          if (data) setWorkLocationOptions(data);
        })
        .catch((err) => console.error("Failed to fetch work locations", err)),
    ]);
  }, []);

  useEffect(() => {
    if (modalOpen || modalEventOpen) {
      ensureModalLookups();
    }
  }, [modalOpen, modalEventOpen, ensureModalLookups]);

  // ── Initial bootstrap ───────────────────────────────────────────────────────

  useEffect(() => {
    let cancelled = false;

    const bootstrap = async () => {
      try {
        dispatchBusy({ isBusy: true });
        const conf = getConfiguration();
        const calendarApi = new UserCalendarApi(conf);
        const userApi = new UserApi(conf);

        const [managerRes, permRes, levelRes] = await Promise.all([
          calendarApi.apiUserCalendarCheckUserIsManagerGet(),
          calendarApi.apiUserCalendarCheckOtherDeptpermGet(),
          userApi.apiUserUserLevelsGet(),
        ]);
        if (cancelled) return;

        const managerPerm = Boolean(managerRes.data.perm);
        const otherDeptPerm = Boolean(permRes.data.perm);
        setIsManager(managerPerm);
        setHasPerm(otherDeptPerm);
        setLevelData((levelRes.data as any) ?? []);

        if (otherDeptPerm) {
          const deptApi = new TicketDepartmentsApi(conf);
          const [deptRes, allUsersRes] = await Promise.all([
            deptApi.apiTicketDepartmentsGetOnlyVesaDepartmentsGet(),
            userApi.apiUserVesaUsersWithoutPhotoGet(),
          ]);
          if (cancelled) return;
          setDepartmentData(deptRes.data ?? []);
          const allUsers = (allUsersRes.data ?? []) as UserApp[];
          setUserData(allUsers);

          if (requestedUserId) {
            const matched = allUsers.find((u) => String(u.id) === String(requestedUserId));
            if (matched) {
              setSelectedFieldUsers([matched]);
              setTeamUsers([matched]);
              setSelectedUsers([matched]);
            }
          }
        } else {
          const deptRes = await userApi.apiUserUserDepartmentGet();
          if (cancelled) return;
          setSelectedDepartment(deptRes.data);

          if (!managerPerm || requestedUserId) {
            const usersRes = await calendarApi.apiUserCalendarGetUsersByDepartmentAndLevelGet(
              deptRes.data.id,
              undefined,
              requestedUserId ? [requestedUserId] : undefined
            );
            if (cancelled) return;
            const { users: lightUsers, photos } = collectAndStripUserPhotos(usersRes.data ?? []);
            mergeUserPhotos(photos);
            setTeamUsers(lightUsers);
            if (!managerPerm || requestedUserId) {
              setSelectedUsers(lightUsers);
            }
          }
        }
      } catch (error) {
        console.error("Calendar bootstrap failed", error);
        if (!cancelled) {
          dispatchAlert({ message: "Takvim verileri hazırlanırken bir hata oluştu", type: "Error" });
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
  }, [dispatchBusy, dispatchAlert, mergeUserPhotos, requestedUserId]);

  // ── Event fetching with AbortController ─────────────────────────────────────

  const fetchEvents = useCallback(
    async (customYear?: number, customMonth?: number) => {
      const userIds =
        selectedUsers.length > 0
          ? selectedUsers.map((user) => user.id).filter(Boolean)
          : teamUsers.map((user) => user.id).filter(Boolean);

      if (userIds.length === 0) {
        lastFetchedKeyRef.current = "";
        inFlightKeyRef.current = "";
        setEvents([]);
        return;
      }

      const visibleRange = visibleRangeRef.current;
      const months = visibleRange
        ? getMonthsCoveringRange(visibleRange.start, visibleRange.end)
        : getFallbackVisibleMonths(customYear, customMonth);
      if (months.length === 0) return;

      const rangeKey = `${months.map((item) => `${item.year}-${item.month}`).join(",")}|${[...userIds].sort().join(",")}`;
      if (lastFetchedKeyRef.current === rangeKey || inFlightKeyRef.current === rangeKey) return;

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      inFlightKeyRef.current = rangeKey;
      const requestId = ++fetchRequestRef.current;

      try {
        dispatchBusy({ isBusy: true });
        const conf = getConfiguration();
        const api = new UserCalendarApi(conf);
        const targetUsers = selectedUsers.length > 0 ? selectedUsers : teamUsers;
        const userEmails = targetUsers.map((user) => user.email).filter(Boolean) as string[];
        const requestOptions = { signal: controller.signal };

        const [leaveSettled, taskSettled] = await Promise.all([
          Promise.allSettled(
            months.map((item) =>
              api.apiUserCalendarGetEmployeeLeavesByMonthlyGet(
                item.year,
                item.month,
                userEmails,
                requestOptions
              )
            )
          ),
          Promise.allSettled(
            months.map((item) =>
              api.apiUserCalendarGetByUsersGet(item.year, item.month, userIds as string[], requestOptions)
            )
          ),
        ]);
        if (requestId !== fetchRequestRef.current || controller.signal.aborted) return;

        const leaveResponses = leaveSettled.flatMap((item) =>
          item.status === "fulfilled" ? [item.value] : []
        );
        const taskResponses = taskSettled.flatMap((item) =>
          item.status === "fulfilled" ? [item.value] : []
        );
        const failedRequests = [...leaveSettled, ...taskSettled].filter(
          (item): item is PromiseRejectedResult => item.status === "rejected"
        );
        if (taskResponses.length === 0) {
          throw failedRequests[0]?.reason ?? new Error("Calendar tasks could not be loaded");
        }

        interface LeaveItem {
          pernr: string;
          atext: string;
          begda: string;
          endda: string;
          vorna: string;
          nachn: string;
          mail: string;
          status: string;
        }
        interface HolidayItem {
          tarih: string;
          resmi_Tatil: string;
        }

        const leaveItems: LeaveItem[] = [];
        const holidayItems: HolidayItem[] = [];

        leaveResponses.forEach((response) => {
          const payload = response?.data as any;
          if (!payload) return;
          if (Array.isArray(payload)) {
            payload.forEach((item: any) => {
              if (Array.isArray(item?.leaves)) leaveItems.push(...item.leaves);
              else if (Array.isArray(item)) leaveItems.push(...item);
              if (Array.isArray(item?.holidays)) holidayItems.push(...item.holidays);
            });
          } else if (typeof payload === "object") {
            if (Array.isArray(payload.holidays)) holidayItems.push(...payload.holidays);
            if (Array.isArray(payload.leaves)) leaveItems.push(...payload.leaves);
          }
        });

        const uniqueLeaves = new Map<string, LeaveItem>();
        leaveItems.forEach((leave) => {
          const key = `${leave.pernr}-${leave.begda}-${leave.endda}`;
          if (!uniqueLeaves.has(key)) uniqueLeaves.set(key, leave);
        });

        const uniqueHolidays = new Map<string, HolidayItem>();
        holidayItems.forEach((holiday) => {
          if (!uniqueHolidays.has(holiday.tarih)) uniqueHolidays.set(holiday.tarih, holiday);
        });

        const leaveEvents = Array.from(uniqueLeaves.values()).map((leave) => {
          const endDate = new Date(leave.endda);
          endDate.setDate(endDate.getDate() + 1);
          return {
            id: `leave-${leave.pernr}-${leave.begda}`,
            title: leave.atext,
            start: leave.begda,
            end: endDate.toISOString().split("T")[0],
            allDay: true,
            color: "leave-event",
            className: "leave-event",
            extendedProps: {
              isLeave: true,
              mail: leave.mail,
              firstName: leave.vorna,
              lastName: leave.nachn,
              status: leave.status,
            },
          };
        });

        const holidayEvents = Array.from(uniqueHolidays.values()).map((holiday) => {
          const endDate = new Date(holiday.tarih);
          endDate.setDate(endDate.getDate() + 1);
          return {
            id: `holiday-${holiday.tarih}`,
            title: holiday.resmi_Tatil,
            start: holiday.tarih,
            end: endDate.toISOString().split("T")[0],
            allDay: true,
            color: "holiday-event",
            className: "holiday-event",
            extendedProps: {
              isHoliday: true,
              holidayName: holiday.resmi_Tatil,
            },
          };
        });

        const tasksById = new Map<string, any>();
        taskResponses.forEach((response) => {
          (response?.data ?? []).forEach((task: any) => {
            if (task?.id == null || tasksById.has(String(task.id))) return;
            tasksById.set(String(task.id), task);
          });
        });

        const photosFromTasks: Record<string, string> = {};
        const calendarEvents = Array.from(tasksById.values()).map((task: any) => {
          const endObj = new Date(task.endDate);
          endObj.setDate(endObj.getDate() + 1);
          const endDate = task.endDate === task.startDate ? task.endDate : endObj.toISOString();
          const lightUserDto = task.userAppDtoWithoutPhoto
            ? task.userAppDtoWithoutPhoto
            : task.userAppDto
              ? stripUserPhoto(task.userAppDto)
              : null;

          if (task.userAppDto?.id && task.userAppDto?.photo) {
            const src = toJpegDataUrl(task.userAppDto.photo);
            if (src) photosFromTasks[task.userAppDto.id] = src;
          }

          return {
            id: task.id,
            title: task.name,
            start: task.startDate,
            end: endDate,
            allDay: true,
            className: task.color,
            extendedProps: {
              customerRef: task.customerRef,
              customerRefId: task.customerRefId,
              description: task.description,
              startDate: task.startDate,
              endDate: task.endDate,
              color: task.color,
              userAppDto: lightUserDto,
              userAppDtoWithoutPhoto: task.userAppDtoWithoutPhoto ?? lightUserDto,
              userAppId: task.userAppId,
              percentage: task.percentage,
              workLocation: task.workLocation,
              isAvailable: Boolean(task.isAvailable),
            },
          };
        });

        if (failedRequests.length === 0) {
          lastFetchedKeyRef.current = rangeKey;
        } else {
          console.error(
            "Some calendar months failed to load",
            failedRequests.map((item) => item.reason)
          );
        }

        mergeUserPhotos(photosFromTasks);
        setEvents([...calendarEvents, ...leaveEvents, ...holidayEvents]);
      } catch (error: any) {
        if (error?.name === "CanceledError" || error?.code === "ERR_CANCELED") return;
        if (requestId === fetchRequestRef.current) {
          inFlightKeyRef.current = "";
          console.error("Failed to load calendar events", error);
          dispatchAlert({ message: "Takvim görevleri yüklenirken bir hata oluştu", type: "Error" });
        }
      } finally {
        if (requestId === fetchRequestRef.current) {
          inFlightKeyRef.current = "";
          dispatchBusy({ isBusy: false });
        }
      }
    },
    [selectedUsers, teamUsers, dispatchBusy, dispatchAlert, mergeUserPhotos]
  );

  // Debounced refetch when user selection changes (avoids request storms on rapid avatar clicks)
  useEffect(() => {
    if (selectedUsers.length === 0) {
      abortControllerRef.current?.abort();
      lastFetchedKeyRef.current = "";
      inFlightKeyRef.current = "";
      setEvents([]);
      return;
    }
    if (!visibleRangeRef.current) return;
    const timer = setTimeout(() => {
      void fetchEvents();
    }, 250);
    return () => clearTimeout(timer);
  }, [selectedUsers, fetchEvents]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  // ── CRUD Handlers ───────────────────────────────────────────────────────────

  const handleDateSelect = useCallback(
    (info: SelectArg): void => {
      const startDate = info.startStr;
      const endObj = new Date(info.endStr);
      endObj.setDate(endObj.getDate() - 1);
      const adjustedDate = endObj.toISOString().split("T")[0];
      setSelectedDate({ start: startDate, end: adjustedDate });

      const hasConflict = events.some((event) => {
        if (event.color === "leave-event" || event.color === "holiday-event") {
          const eventStart = new Date(event.start);
          const eventEnd = new Date(event.end);
          const rangeStart = new Date(startDate);
          const rangeEnd = new Date(adjustedDate);
          return eventStart <= rangeEnd && eventEnd > rangeStart;
        }
        return false;
      });

      if (hasConflict) {
        setIsLeaveConflictDialogOpen(true);
      } else {
        setModalOpen(true);
      }
    },
    [events]
  );

  const handleAddTask = useCallback(
    async (newTask: UserCalendarInsertDto): Promise<boolean> => {
      try {
        dispatchBusy({ isBusy: true });
        const conf = getConfiguration();
        const api = new UserCalendarApi(conf);
        await api.apiUserCalendarPost(newTask);
        dispatchAlert({ message: "Görev başarıyla eklendi", type: "Success" });
        const customYear = new Date(newTask.startDate ?? "").getFullYear();
        const customMonth = new Date(newTask.startDate ?? "").getMonth() + 1;
        lastFetchedKeyRef.current = "";
        inFlightKeyRef.current = "";
        void fetchEvents(customYear, customMonth);
        return true;
      } catch (error) {
        console.error("Failed to add task", error);
        dispatchAlert({ message: "Görev eklenirken bir hata oluştu", type: "Error" });
        return false;
      } finally {
        dispatchBusy({ isBusy: false });
      }
    },
    [dispatchBusy, dispatchAlert, fetchEvents]
  );

  const handleEditTask = useCallback(
    async (updatedTask: UserCalendarListDto): Promise<boolean> => {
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
        const customYear = new Date(updatedTask.startDate ?? "").getFullYear();
        const customMonth = new Date(updatedTask.startDate ?? "").getMonth() + 1;
        lastFetchedKeyRef.current = "";
        inFlightKeyRef.current = "";
        void fetchEvents(customYear, customMonth);
        return true;
      } catch (error) {
        console.error("Failed to update task", error);
        dispatchAlert({ message: "Görev güncellenirken bir hata oluştu", type: "Error" });
        return false;
      } finally {
        dispatchBusy({ isBusy: false });
      }
    },
    [dispatchBusy, dispatchAlert, fetchEvents]
  );

  const handleDeleteTask = useCallback(
    async (eventId: string, eventStartDate: string): Promise<void> => {
      try {
        dispatchBusy({ isBusy: true });
        const conf = getConfiguration();
        const api = new UserCalendarApi(conf);
        await api.apiUserCalendarDelete(eventId);
        dispatchAlert({ message: "Görev başarıyla silindi", type: "Success" });
        const customYear = new Date(eventStartDate).getFullYear();
        const customMonth = new Date(eventStartDate).getMonth() + 1;
        lastFetchedKeyRef.current = "";
        inFlightKeyRef.current = "";
        void fetchEvents(customYear, customMonth);
      } catch (error) {
        console.error("Failed to delete task", error);
        dispatchAlert({ message: "Görev silinirken bir hata oluştu", type: "Error" });
      } finally {
        dispatchBusy({ isBusy: false });
      }
    },
    [dispatchBusy, dispatchAlert, fetchEvents]
  );

  const handleOpenDeleteDialog = useCallback(
    (eventId: string, startDate: string, endDate: string) => {
      setPendingDelete({ id: eventId, startDate, endDate });
      setIsDeleteDialogOpen(true);
    },
    []
  );

  const handleCloseDeleteDialog = useCallback(
    async (action: string) => {
      if (action === "Evet" && pendingDelete) {
        await handleDeleteTask(pendingDelete.id, pendingDelete.startDate);
      }
      setIsDeleteDialogOpen(false);
      setPendingDelete(null);
    },
    [pendingDelete, handleDeleteTask]
  );

  const handleCloseLeaveConflictDialog = useCallback((action: string) => {
    if (action === "Evet") {
      setModalOpen(true);
    }
    setIsLeaveConflictDialogOpen(false);
  }, []);

  const handleOpenEditModal = useCallback((taskData: UserCalendarListDto) => {
    setSelectedEvent(taskData);
    setModalEventOpen(true);
  }, []);

  const handleEventClick = useCallback(
    (clickInfo: { event: EventContentArg["event"] }) => {
      if (clickInfo.event.extendedProps.isLeave || clickInfo.event.extendedProps.isHoliday) return;
      handleOpenEditModal(extractTaskDtoFromEvent(clickInfo.event));
    },
    [handleOpenEditModal]
  );

  // ── Sidebar handlers ────────────────────────────────────────────────────────

  const handleUserClick = useCallback((user: UserApp) => {
    setSelectedUsers((prev) => {
      const exists = prev.some((u) => u.id === user.id);
      return exists ? prev.filter((u) => u.id !== user.id) : [...prev, user];
    });
  }, []);

  const handleGetUsers = async () => {
    if (!selectedDepartment && !selectedLevel && selectedFieldUsers.length === 0) {
      dispatchAlert({
        message: "Lütfen bir departman, seviye veya kullanıcı seçin",
        type: "Error",
      });
      return;
    }
    try {
      dispatchBusy({ isBusy: true });
      const conf = getConfiguration();
      const api = new UserCalendarApi(conf);
      const userIds =
        selectedFieldUsers.length > 0
          ? (selectedFieldUsers.map((user) => user.id).filter(Boolean) as string[])
          : undefined;

      const res = await api.apiUserCalendarGetUsersByDepartmentAndLevelGet(
        selectedDepartment?.id,
        selectedLevel?.id,
        userIds
      );
      const { users: lightUsers, photos } = collectAndStripUserPhotos(res.data ?? []);
      mergeUserPhotos(photos);
      setTeamUsers(lightUsers);
      if (!hasPerm && !isManager) {
        setSelectedUsers(lightUsers);
      } else if (lightUsers.length === 1) {
        setSelectedUsers(lightUsers);
      } else {
        setSelectedUsers([]);
      }
    } catch (error) {
      console.error("Failed to fetch users", error);
      dispatchAlert({ message: "Kullanıcılar yüklenirken bir hata oluştu", type: "Error" });
    } finally {
      dispatchBusy({ isBusy: false });
    }
  };

  const handleResetSelections = () => {
    setSelectedUsers([]);
    setTeamUsers([]);
    if (hasPerm) {
      setSelectedDepartment(null);
      setSelectedLevel(null);
      setSelectedFieldUsers([]);
    } else if (isManager) {
      setSelectedLevel(null);
      setSelectedFieldUsers([]);
    }
  };

  const handleDatesSet = useCallback(
    (dateInfo: DatesSetArg) => {
      const prev = visibleRangeRef.current;
      visibleRangeRef.current = { start: dateInfo.start, end: dateInfo.end };
      if (selectedUsers.length === 0) return;
      if (
        prev &&
        prev.start.getTime() === dateInfo.start.getTime() &&
        prev.end.getTime() === dateInfo.end.getTime()
      ) {
        return;
      }
      void fetchEvents();
    },
    [selectedUsers.length, fetchEvents]
  );

  // ── Memoized custom event renderer ──────────────────────────────────────────

  const renderEventContent = useCallback(
    (eventInfo: EventContentArg) => {
      if (eventInfo.event.extendedProps.isLeave) {
        return (
          <div className="leave-event-simple">
            <span
              className="leave-name-reason"
              title={`${eventInfo.event.extendedProps.firstName ?? ""} ${eventInfo.event.extendedProps.lastName ?? ""}: ${eventInfo.event.title} (${eventInfo.event.extendedProps.status ?? ""})`}
            >
              <strong>
                {eventInfo.event.extendedProps.firstName} {eventInfo.event.extendedProps.lastName}
              </strong>
              : {eventInfo.event.title}
            </span>
          </div>
        );
      }

      if (eventInfo.event.extendedProps.isHoliday) {
        return (
          <div className="holiday-event-simple">
            <span className="holiday-name" title={eventInfo.event.title}>
              {eventInfo.event.title}
            </span>
          </div>
        );
      }

      const taskData = extractTaskDtoFromEvent(eventInfo.event);
      const userDisplay = taskData.userAppDto || taskData.userAppDtoWithoutPhoto || null;
      const photoUserId = taskData.userAppId || userDisplay?.id;
      const cachedPhoto = photoUserId ? userPhotoById[photoUserId] : undefined;
      const initials = getUserInitials(userDisplay?.firstName, userDisplay?.lastName);

      return (
        <div
          className="custom-event-container"
          style={{ backgroundColor: taskData.color || "#4f46e5" }}
        >
          <div className="action-buttons">
            <button
              type="button"
              className="action-button edit"
              aria-label="Görevi düzenle"
              title="Düzenle"
              onClick={(e) => {
                e.stopPropagation();
                handleOpenEditModal(taskData);
              }}
            >
              <Pencil className="size-2.5" aria-hidden />
            </button>
            <button
              type="button"
              className="action-button delete"
              aria-label="Görevi sil"
              title="Sil"
              onClick={(e) => {
                e.stopPropagation();
                handleOpenDeleteDialog(
                  eventInfo.event.id,
                  taskData.startDate || "",
                  taskData.endDate || ""
                );
              }}
            >
              <X className="size-2.5" aria-hidden />
            </button>
          </div>

          <div className="event-content">
            {userDisplay && (
              <div className="flex items-center gap-1.5">
                {cachedPhoto ? (
                  <img
                    src={cachedPhoto}
                    alt={`${userDisplay.firstName ?? ""} ${userDisplay.lastName ?? ""}`}
                    className="size-5 shrink-0 rounded-full border border-white/40 object-cover"
                  />
                ) : (
                  <div className="flex size-5 shrink-0 items-center justify-center rounded-full border border-white/40 bg-white/25 text-[9px] font-semibold text-white">
                    {initials}
                  </div>
                )}
                <span className="truncate text-[10.5px] font-semibold text-white/95">
                  {userDisplay.firstName} {userDisplay.lastName}
                </span>
              </div>
            )}
            <div className="event-title" title={taskData.name}>
              {taskData.name}
            </div>
            {taskData.customerRef?.name && (
              <div className="event-client" title={taskData.customerRef.name}>
                {taskData.customerRef.name}
              </div>
            )}
            {taskData.isAvailable && (
              <span className="available-pill">
                <Check className="size-2.5" aria-hidden />
                Müsait
              </span>
            )}
          </div>
        </div>
      );
    },
    [userPhotoById, handleOpenEditModal, handleOpenDeleteDialog]
  );

  const selectedUserIds = useMemo(
    () => new Set(selectedUsers.map((u) => u.id)),
    [selectedUsers]
  );

  const getDeptLabel = useCallback((o: TicketDepartmensListDto) => o.departmentText ?? "", []);
  const getLevelLabel = useCallback((o: any) => o.description ?? "", []);
  const getUserLabel = useCallback(
    (o: UserApp) => `${o.firstName ?? ""} ${o.lastName ?? ""}`.trim(),
    []
  );
  const getUserSearchText = useCallback(
    (o: UserApp) => `${o.firstName ?? ""} ${o.lastName ?? ""} ${o.userName ?? ""}`,
    []
  );

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <DashboardLayout>
      <DashboardNavbar />

      <div className="mx-1 mt-1 space-y-3">
        {/* Compact Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/60 bg-card px-4 py-3 shadow-sm">
          <div className="flex items-center gap-2.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => navigate("/calendar")}
              className="gap-1.5"
            >
              <ChevronLeft className="size-4" aria-hidden />
              Listeye Dön
            </Button>

            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setSidebarOpen((prev) => !prev)}
              aria-label={sidebarOpen ? "Üye panelini gizle" : "Üye panelini göster"}
              className="gap-1.5"
            >
              {sidebarOpen ? (
                <PanelLeftClose className="size-4" aria-hidden />
              ) : (
                <PanelLeftOpen className="size-4" aria-hidden />
              )}
              <span className="hidden sm:inline">
                {sidebarOpen ? "Paneli Gizle" : "Üyeler & Filtre"}
              </span>
            </Button>

            <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
              {selectedUsers.length} / {teamUsers.length} kişi seçili
            </span>
          </div>

          {/* Color Legend */}
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-green-500" />
              Müsait
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded border border-purple-300 bg-purple-100" />
              İzinli
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded border border-blue-300 bg-blue-100" />
              Resmi Tatil
            </span>
          </div>
        </div>

        {/* Main Workspace: Collapsible Left Sidebar + Calendar */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
          {sidebarOpen && (
            <aside className="w-full shrink-0 rounded-xl border border-border/60 bg-card p-4 shadow-sm lg:w-80">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-foreground">Departman Üyeleri</h2>
                <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                  {teamUsers.length} Üye
                </span>
              </div>

              <div className="space-y-3">
                <CalendarSearchableSelect
                  options={departmentData}
                  value={selectedDepartment}
                  onChange={setSelectedDepartment}
                  getLabel={getDeptLabel}
                  label="Departman"
                  placeholder="Departman seçiniz..."
                  disabled={!hasPerm}
                />

                {(hasPerm || isManager) && (
                  <CalendarSearchableSelect
                    options={levelData}
                    value={selectedLevel}
                    onChange={setSelectedLevel}
                    getLabel={getLevelLabel}
                    label="Seviye"
                    placeholder="Seviye seçiniz..."
                  />
                )}

                {hasPerm && (
                  <CalendarMultiSelect
                    options={userData}
                    value={selectedFieldUsers}
                    onChange={setSelectedFieldUsers}
                    getLabel={getUserLabel}
                    getSearchText={getUserSearchText}
                    label="Kullanıcı"
                    placeholder="Kullanıcı seçiniz..."
                    searchPlaceholder="Ad veya kullanıcı adı ara..."
                    showClearFooter
                  />
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleGetUsers}
                    className="flex-1 bg-indigo-600 text-white shadow-sm hover:bg-indigo-700"
                  >
                    Getir
                  </Button>

                  {(selectedDepartment || selectedLevel || selectedFieldUsers.length > 0) && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleResetSelections}
                    >
                      Sıfırla
                    </Button>
                  )}

                  {teamUsers.length > 0 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        if (selectedUsers.length === teamUsers.length) {
                          setSelectedUsers([]);
                        } else {
                          setSelectedUsers([...teamUsers]);
                        }
                      }}
                      className="w-full border-indigo-200 text-indigo-600 hover:bg-indigo-50 dark:border-indigo-800 dark:text-indigo-300 dark:hover:bg-indigo-950/50"
                    >
                      {selectedUsers.length === teamUsers.length ? "Tümünü Kaldır" : "Tümünü Seç"}
                    </Button>
                  )}
                </div>
              </div>

              {/* Member Avatar Grid */}
              <div className="mt-4 max-h-[420px] overflow-y-auto rounded-lg border border-border/50 bg-muted/20 p-3">
                {teamUsers.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-8 text-center">
                    <Users className="mb-2 size-9 text-muted-foreground/40" aria-hidden />
                    <p className="text-xs font-medium text-muted-foreground">
                      Henüz departman üyesi listelenmedi.
                    </p>
                    <p className="mt-1 text-[11px] text-muted-foreground/75">
                      Filtre seçip &ldquo;Getir&rdquo; butonuna tıklayın.
                    </p>
                  </div>
                ) : (
                  <TooltipProvider delayDuration={250}>
                    <div className="grid grid-cols-3 gap-3">
                      {teamUsers.map((user) => {
                        const isSelected = selectedUserIds.has(user.id);
                        const initials = getUserInitials(user.firstName, user.lastName);
                        const cachedPhoto = user.id ? userPhotoById[user.id] : undefined;
                        const fullName = `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim();

                        return (
                          <Tooltip key={user.id}>
                            <TooltipTrigger asChild>
                              <button
                                type="button"
                                onClick={() => handleUserClick(user)}
                                aria-pressed={isSelected}
                                aria-label={fullName}
                                className="group flex flex-col items-center rounded-lg p-1.5 text-center transition-colors hover:bg-accent/60 focus:outline-none focus:ring-2 focus:ring-indigo-400"
                              >
                                <span
                                  className={cn(
                                    "avatar-container",
                                    isSelected && "selected"
                                  )}
                                >
                                  {cachedPhoto ? (
                                    <img
                                      src={cachedPhoto}
                                      alt={fullName}
                                      className="size-10 rounded-full object-cover"
                                    />
                                  ) : (
                                    <div
                                      className={cn(
                                        "flex size-10 select-none items-center justify-center rounded-full text-xs font-semibold transition-colors",
                                        isSelected
                                          ? "bg-indigo-600 text-white"
                                          : "bg-muted text-muted-foreground"
                                      )}
                                    >
                                      {initials}
                                    </div>
                                  )}
                                  {isSelected && (
                                    <span className="avatar-check-icon">
                                      <Check className="size-2.5" aria-hidden />
                                    </span>
                                  )}
                                </span>
                                <span className="mt-1.5 w-full truncate text-[11px] font-medium text-foreground">
                                  {fullName}
                                </span>
                              </button>
                            </TooltipTrigger>
                            <TooltipContent side="bottom" className="border border-border bg-popover text-popover-foreground shadow-md">
                              <div className="text-xs">
                                <p className="font-semibold">{fullName}</p>
                                {user.department && (
                                  <p className="mt-0.5 text-muted-foreground">{user.department}</p>
                                )}
                              </div>
                            </TooltipContent>
                          </Tooltip>
                        );
                      })}
                    </div>
                  </TooltipProvider>
                )}
              </div>
            </aside>
          )}

          {/* Main Calendar Canvas */}
          <div className="min-w-0 flex-1">
            <Calendar
              initialView="dayGridMonth"
              initialDate={initialDate}
              events={events}
              selectable
              editable={false}
              eventStartEditable={false}
              eventDurationEditable={false}
              dayMaxEventRows={4}
              select={handleDateSelect}
              eventClick={handleEventClick}
              eventContent={renderEventContent}
              headerToolbar={CALENDAR_HEADER_TOOLBAR}
              buttonText={CALENDAR_BUTTON_TEXT}
              businessHours={CALENDAR_BUSINESS_HOURS}
              weekends={true}
              allDaySlot={true}
              datesSet={handleDatesSet}
            />
          </div>
        </div>

        {/* Modals */}
        <TaskModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          selectedDate={selectedDate}
          onAddTask={handleAddTask}
          selectedUsers={selectedUsers.length === 1 ? selectedUsers[0] : null}
          hasPerm={hasPerm}
          personnelOptions={hasPerm ? userData : teamUsers}
          clientOptions={clientOptions}
          workLocationOptions={workLocationOptions}
        />
        <EventModal
          open={modalEventOpen}
          onClose={() => setModalEventOpen(false)}
          selectedDate={selectedDate}
          selectedEvent={selectedEvent}
          onEditEvent={handleEditTask}
          hasPerm={hasPerm}
          personnelOptions={hasPerm ? userData : teamUsers}
          clientOptions={clientOptions}
          workLocationOptions={workLocationOptions}
        />
      </div>

      <CustomMessageBox
        titleText="Silme İşlemi"
        contentText="Mevcut görev silinecektir."
        type="warning"
        isQuestionmessageBoxOpen={isDeleteDialogOpen}
        warningText={{ text: "Bu işlem geri alınamaz. Emin misiniz?", color: "red" }}
        handleCloseQuestionBox={handleCloseDeleteDialog}
      />
      <CustomMessageBox
        titleText="İzin veya Tatil Çakışması"
        contentText="Bu tarihte izin veya resmi tatil bulunmaktadır. Devam etmek istiyor musunuz?"
        type="question"
        isQuestionmessageBoxOpen={isLeaveConflictDialogOpen}
        handleCloseQuestionBox={handleCloseLeaveConflictDialog}
      />
    </DashboardLayout>
  );
}

export default CalendarPage;
