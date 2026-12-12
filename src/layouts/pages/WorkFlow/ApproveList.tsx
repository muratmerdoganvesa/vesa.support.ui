import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import {
  ApproveItemsApi,
  ApproveItemsDto,
  ApproverStatus,
  UserApi,
  WorkFlowApi,
  WorkFlowContiuneApiDto,
  WorkFlowDefinationApi,
  WorkFlowDefinationListDto,
  WorkFlowItemApi,
} from "api/generated";
import { useNavigate } from "react-router-dom";
import {
  ArrowUpDown,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  FileText,
  Filter,
  Hash,
  History,
  Layers,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  User,
  Workflow,
  X,
  XCircle,
} from "lucide-react";

import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import getConfiguration from "confiuration";
import { Button } from "components/ui/button";
import { Input } from "components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "components/ui/select";
import { cn } from "lib/utils";
import {
  approveEffortAsManager,
  readEffortApiError,
} from "layouts/pages/talepYonetimi/createTicket/api/ticketEffortApi";
import emails from "../../../approvers.json";
import { useAlert } from "../hooks/useAlert";
import { useBusy } from "../hooks/useBusy";
import { useUser } from "../hooks/userName";
import ShowHistory from "./ShowHistory";
import ApprovalDecisionDialog, {
  type ApprovalDecisionMode,
} from "./ApprovalDecisionDialog";
import {
  APPROVAL_TYPE_CONFIGS,
  getWaitingDaysToneClass,
  resolveApprovalMeta,
  type ApprovalProcessKind,
} from "./approvalTypes";

type SortOrder = "newest" | "oldest";

interface StatusTabItem {
  label: string;
  icon: React.ReactNode;
  status: ApproverStatus;
  badgeCount: number;
  badgeColor: string;
}

const ALL_PROCESS_VALUE = "__all__";
const PROCESS_KIND_ORDER: ApprovalProcessKind[] = [
  "effort",
  "msp_ticket",
  "ticket",
  "form",
  "generic",
];

const formatTableDate = (dateStr?: string | null): string => {
  if (!dateStr) return "-";
  try {
    return new Date(dateStr).toLocaleString("tr-TR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return dateStr;
  }
};

const getInitials = (name?: string | null): string => {
  if (!name) return "?";
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((n) => n[0])
    .join("")
    .toUpperCase();
};

const extractApiErrorMessage = (error: unknown): string => {
  const err = error as {
    response?: { data?: string | { message?: string } };
    message?: string;
  };
  if (typeof err?.response?.data === "string" && err.response.data.trim()) {
    return err.response.data;
  }
  if (
    typeof err?.response?.data === "object" &&
    err.response.data?.message &&
    typeof err.response.data.message === "string"
  ) {
    return err.response.data.message;
  }
  return err?.message || "Bir hata oluştu";
};

const ApproveList = () => {
  const navigate = useNavigate();
  const dispatchAlert = useAlert();
  const dispatchBusy = useBusy();
  const { username } = useUser();
  const configuration = useMemo(() => getConfiguration(), []);

  // List & status counts
  const [gridData, setGridData] = useState<ApproveItemsDto[]>([]);
  const [selectedStatus, setSelectedStatus] = useState<ApproverStatus>(
    ApproverStatus.NUMBER_0
  );
  const [pendingCount, setPendingCount] = useState(0);
  const [approveCount, setApproveCount] = useState(0);
  const [rejectCount, setRejectCount] = useState(0);
  const [sendCount, setSendCount] = useState(0);
  const [approveDataCount, setApproveDataCount] = useState(0);
  const [itemsPerPage, setItemsPerPage] = useState(25);
  const [itemOffset, setItemOffset] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Filters & sorting
  const [processTypes, setProcessTypes] = useState<WorkFlowDefinationListDto[]>([]);
  const [selectedProcessTypeId, setSelectedProcessTypeId] = useState("");
  const [selectedKindFilter, setSelectedKindFilter] = useState<
    ApprovalProcessKind | "all"
  >("all");
  const [customerFilter, setCustomerFilter] = useState("");
  const [ticketNumberFilter, setTicketNumberFilter] = useState("");
  const [quickSearch, setQuickSearch] = useState("");
  const [sortOrder, setSortOrder] = useState<SortOrder>("newest");

  // Selection & modals
  const [selectedRows, setSelectedRows] = useState<ApproveItemsDto[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [selectedHistoryHeadId, setSelectedHistoryHeadId] = useState<string>("");

  // Decision dialog state
  const [decisionOpen, setDecisionOpen] = useState(false);
  const [decisionMode, setDecisionMode] = useState<ApprovalDecisionMode>("approve");
  const [decisionRows, setDecisionRows] = useState<ApproveItemsDto[]>([]);
  const [decisionNote, setDecisionNote] = useState("");
  const [decisionManDay, setDecisionManDay] = useState("");
  const [lastManDay, setLastManDay] = useState<number | null>(null);
  const [isManDayReadOnly, setIsManDayReadOnly] = useState(true);
  const [decisionSubmitting, setDecisionSubmitting] = useState(false);

  const [loginUserEmail, setLoginUserEmail] = useState("");

  const customerFilterRef = useRef("");
  const ticketNumberFilterRef = useRef("");
  const processTypeIdRef = useRef("");
  const skipNextFilterFetchRef = useRef(true);
  const didMountRef = useRef(false);
  const filterDebounceRef = useRef<number | null>(null);
  // Submit sırasında stale/default 0 gitmesin diye güncel adam/gün ref'te tutulur
  const decisionManDayRef = useRef<number | null>(null);

  const parsePositiveManDay = (raw: unknown): number | null => {
    if (raw == null || String(raw).trim() === "") return null;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed === 0) return null;
    return parsed;
  };

  const handleDecisionManDayChange = (value: string) => {
    setDecisionManDay(value);
    decisionManDayRef.current = parsePositiveManDay(value);
  };

  const resolveManDayForSubmit = (): string | null => {
    const fromDecision = parsePositiveManDay(decisionManDay);
    if (fromDecision != null) return String(fromDecision);
    const fromRef = parsePositiveManDay(decisionManDayRef.current);
    if (fromRef != null) return String(fromRef);
    const fromLast = parsePositiveManDay(lastManDay);
    if (fromLast != null) return String(fromLast);
    return null;
  };

  const currentPage = itemsPerPage > 0 ? Math.floor(itemOffset / itemsPerPage) : 0;
  const pageCount = itemsPerPage > 0 ? Math.ceil(approveDataCount / itemsPerPage) : 0;
  const canSelectRows = selectedStatus === ApproverStatus.NUMBER_0;
  const showNoteColumn =
    selectedStatus === ApproverStatus.NUMBER_1 ||
    selectedStatus === ApproverStatus.NUMBER_2;

  const statusLabelMap: Record<number, string> = {
    [ApproverStatus.NUMBER_0]: "Bekleyenler",
    [ApproverStatus.NUMBER_1]: "Onaylananlar",
    [ApproverStatus.NUMBER_2]: "Reddedilenler",
    [ApproverStatus.NUMBER_3]: "Gönderdiklerim",
  };

  // ── API Calls ───────────────────────────────────────────────────────────────

  const fetchApproveCounts = async () => {
    try {
      const api = new ApproveItemsApi(configuration);
      const response = await api.apiApproveItemsAllGet();
      const data = response.data;
      setPendingCount(data.pendingCount ?? 0);
      setApproveCount(data.approveCount ?? 0);
      setRejectCount(data.rejectCount ?? 0);
      setSendCount(data.sendCount ?? 0);
    } catch (error) {
      dispatchAlert({
        message: "Onay sayaçları alınamadı: " + extractApiErrorMessage(error),
        type: "Warning",
      });
    }
  };

  const fetchProcessTypes = async () => {
    try {
      const api = new WorkFlowDefinationApi(configuration);
      const response = await api.apiWorkFlowDefinationGet();
      const active = (response.data ?? []).filter((item) => item.workflowName);
      setProcessTypes(active);
    } catch {
      setProcessTypes([]);
    }
  };

  const fetchLoginUser = async () => {
    try {
      const api = new UserApi(configuration);
      const response = await api.apiUserGetLoginUserDetailGet();
      setLoginUserEmail((response.data?.email ?? "").trim().toLowerCase());
    } catch {
      setLoginUserEmail("");
    }
  };

  const fetchApproveItems = async (
    status: ApproverStatus,
    skip: number = 0,
    top: number = itemsPerPage,
    processTypeId: string = processTypeIdRef.current
  ) => {
    if (status !== ApproverStatus.NUMBER_0) {
      setSelectedRows([]);
    }
    setSelectedStatus(status);
    setIsRefreshing(true);
    dispatchBusy({ isBusy: true });

    try {
      const api = new ApproveItemsApi(configuration);
      const extraParams: Record<string, string> = {};
      const customer = customerFilterRef.current.trim();
      const ticketNumber = ticketNumberFilterRef.current.trim();
      if (customer) extraParams.customer = customer;
      if (ticketNumber) extraParams.ticketNumber = ticketNumber;

      const result = await api.apiApproveItemsGetApprovesGet(
        status,
        skip,
        top,
        processTypeId,
        "",
        Object.keys(extraParams).length > 0 ? { params: extraParams } : undefined
      );

      const list = [...(result.data.approveItemsDtoList ?? [])];
      setGridData(list);
      setApproveDataCount(result.data.count ?? list.length);
    } catch (error) {
      dispatchAlert({
        message: "Onay listesi yüklenemedi: " + extractApiErrorMessage(error),
        type: "Error",
      });
    } finally {
      setIsRefreshing(false);
      dispatchBusy({ isBusy: false });
    }
  };

  const fetchLastManDay = async (workflowHeadId: string): Promise<number | null> => {
    try {
      const api = new WorkFlowItemApi(configuration);
      const response = await api.apiWorkFlowItemGetApproveItemsWorkFlowHeadIdGet(
        workflowHeadId
      );
      const withManDay: { item: ApproveItemsDto; value: number }[] = [];

      // Tüm adımlardaki geçerli (>0) adam/gün kayıtlarını topla; hatalı "0" kayıtlarını yok say
      (response.data ?? []).forEach((item) => {
        (item.approveItems ?? []).forEach((temp) => {
          const value = parsePositiveManDay(temp?.approvedUser_RuntimeNumberManDay);
          if (value != null) {
            withManDay.push({ item: temp, value });
          }
        });
      });

      if (withManDay.length === 0) {
        setLastManDay(null);
        setDecisionManDay("");
        decisionManDayRef.current = null;
        return null;
      }

      // createdDate API'den string gelir; Date.getTime() ile en yeniyi seç
      withManDay.sort((a, b) => {
        const tA = a.item.createdDate ? new Date(a.item.createdDate).getTime() : 0;
        const tB = b.item.createdDate ? new Date(b.item.createdDate).getTime() : 0;
        return tB - tA;
      });

      const latestValue = withManDay[0].value;
      setLastManDay(latestValue);
      setDecisionManDay(String(latestValue));
      decisionManDayRef.current = latestValue;
      return latestValue;
    } catch {
      setLastManDay(null);
      decisionManDayRef.current = null;
      return null;
    }
  };

  // ── Lifecycle ───────────────────────────────────────────────────────────────

  useEffect(() => {
    void fetchProcessTypes();
    void fetchApproveCounts();
    void fetchLoginUser();
    void fetchApproveItems(ApproverStatus.NUMBER_0, 0, itemsPerPage, "");
    didMountRef.current = true;
  }, []);

  useEffect(() => {
    if (!didMountRef.current) return;
    setItemOffset(0);
    void fetchApproveItems(selectedStatus, 0, itemsPerPage, processTypeIdRef.current);
  }, [itemsPerPage]);

  useEffect(() => {
    if (skipNextFilterFetchRef.current) {
      skipNextFilterFetchRef.current = false;
      return;
    }

    if (filterDebounceRef.current) {
      window.clearTimeout(filterDebounceRef.current);
    }

    filterDebounceRef.current = window.setTimeout(() => {
      filterDebounceRef.current = null;
      setItemOffset(0);
      void fetchApproveItems(selectedStatus, 0, itemsPerPage, processTypeIdRef.current);
    }, 400);

    return () => {
      if (filterDebounceRef.current) {
        window.clearTimeout(filterDebounceRef.current);
        filterDebounceRef.current = null;
      }
    };
  }, [customerFilter, ticketNumberFilter]);

  // ── Derived / Filtered rows ─────────────────────────────────────────────────

  const resolvedRows = useMemo(
    () =>
      gridData.map((row) => ({
        row,
        meta: resolveApprovalMeta(row),
      })),
    [gridData]
  );

  const kindCounts = useMemo(() => {
    const counts: Record<ApprovalProcessKind, number> = {
      effort: 0,
      msp_ticket: 0,
      ticket: 0,
      form: 0,
      generic: 0,
    };
    resolvedRows.forEach(({ meta }) => {
      counts[meta.kind] += 1;
    });
    return counts;
  }, [resolvedRows]);

  const visibleRows = useMemo(() => {
    const query = quickSearch.trim().toLocaleLowerCase("tr-TR");
    const filtered = resolvedRows.filter(({ row, meta }) => {
      if (selectedKindFilter !== "all" && meta.kind !== selectedKindFilter) {
        return false;
      }
      if (!query) return true;
      const head = row.workFlowItem?.workflowHead ?? row.workFlowHead;
      const haystack = [
        head?.uniqNumber != null ? String(head.uniqNumber) : "",
        row.ticketNumber != null ? String(row.ticketNumber) : "",
        row.ticketTitle ?? "",
        row.customerRefName ?? "",
        row.mspClientId ?? "",
        meta.processName,
        meta.stepName ?? "",
        meta.detailText,
        head?.createUser ?? "",
        row.approveUserNameSurname ?? "",
        row.approvedUser_RuntimeNameSurname ?? "",
      ]
        .join(" ")
        .toLocaleLowerCase("tr-TR");
      return haystack.includes(query);
    });

    filtered.sort((a, b) => {
      const dateA = a.row.workFlowItem?.workflowHead?.createdDate
        ? new Date(a.row.workFlowItem.workflowHead.createdDate).getTime()
        : 0;
      const dateB = b.row.workFlowItem?.workflowHead?.createdDate
        ? new Date(b.row.workFlowItem.workflowHead.createdDate).getTime()
        : 0;
      return sortOrder === "oldest" ? dateA - dateB : dateB - dateA;
    });

    return filtered;
  }, [resolvedRows, selectedKindFilter, quickSearch, sortOrder]);

  // ── Navigation per approval type ────────────────────────────────────────────

  const handleOpenRowDetail = async (row: ApproveItemsDto) => {
    const meta = resolveApprovalMeta(row);
    const headId = row.workFlowItem?.workflowHead?.id;
    if (!headId) {
      dispatchAlert({ message: "Kayıt detayı için süreç kimliği bulunamadı.", type: "Warning" });
      return;
    }

    const api = new ApproveItemsApi(configuration);
    try {
      if (meta.config.detailStrategy === "open_detail") {
        const res = await api.apiApproveItemsGetOpenDetailGetOpenDetailGet(String(headId));
        if (res.data) {
          window.open(res.data, "_blank", "noopener,noreferrer");
          return;
        }
      }

      const ticketRes = await api.apiApproveItemsGetTicketIdGetTicketIdGet(String(headId));
      const ticketId = ticketRes.data;
      if (!ticketId) {
        const fallback = await api.apiApproveItemsGetOpenDetailGetOpenDetailGet(String(headId));
        if (fallback.data) {
          window.open(fallback.data, "_blank", "noopener,noreferrer");
          return;
        }
        dispatchAlert({ message: "Bu kayıt için detay bağlantısı bulunamadı.", type: "Warning" });
        return;
      }

      sessionStorage.setItem("ticketId", ticketId);
      if (meta.config.detailStrategy === "effort_tab") {
        sessionStorage.setItem("effortApprovalWorkflowHeadId", String(headId));
        navigate("/solveAllTicket/solveTicket", {
          state: {
            ticketId,
            fromApr: true,
            openEffortTab: true,
            workflowHeadId: String(headId),
          },
        });
        return;
      }

      sessionStorage.removeItem("effortApprovalWorkflowHeadId");
      navigate("/tickets/detail/", {
        state: { ticketId, fromApr: true },
      });
    } catch (error) {
      dispatchAlert({
        message: "Detay açılamadı: " + extractApiErrorMessage(error),
        type: "Warning",
      });
    }
  };

  // ── Approve / Reject execution ──────────────────────────────────────────────

  const executeSingleDecision = async (
    row: ApproveItemsDto,
    action: "approve" | "reject",
    note: string,
    manDayValue: string
  ): Promise<{ message: string; redirectToEffort?: boolean }> => {
    const meta = resolveApprovalMeta(row);
    const headId = row.workFlowItem?.workflowHead?.id;

    if (action === "approve" && meta.config.approveStrategy === "effort_manager") {
      if (!headId) {
        throw new Error("Efor onayı için süreç bilgisi bulunamadı.");
      }
      const api = new ApproveItemsApi(configuration);
      const ticketRes = await api.apiApproveItemsGetTicketIdGetTicketIdGet(String(headId));
      const ticketId = ticketRes.data;
      if (!ticketId) {
        throw new Error("Efor onayı için talep bulunamadı.");
      }
      const result = await approveEffortAsManager(ticketId, String(headId));
      return {
        message: result.sentToEffortManager
          ? "Tüm departman onayları tamamlandı; efor, efor yöneticisine gönderildi."
          : "Efor onayınız tamamlandı. Diğer kişilerin onayları bekleniyor.",
      };
    }

    const workFlowApi = new WorkFlowApi(configuration);
    const continueDto: WorkFlowContiuneApiDto = {
      approveItem: row.id,
      workFlowItemId: row.workflowItemId,
      userName: username,
      input: action === "approve" ? "yes" : "no",
      note,
    };

    if (action === "approve" && meta.config.supportsManDay) {
      const resolved = parsePositiveManDay(manDayValue);
      if (resolved == null) {
        throw new Error("Geçerli bir adam/gün giriniz. 0 ile onay yapılamaz.");
      }
      continueDto.numberManDay = String(resolved);
    }

    await workFlowApi.apiWorkFlowContiunePost(continueDto);
    return {
      message: action === "approve" ? "Onay işlemi tamamlandı." : "Red işlemi tamamlandı.",
    };
  };

  const handleOpenSingleDecision = async (
    row: ApproveItemsDto,
    action: "approve" | "reject"
  ) => {
    const meta = resolveApprovalMeta(row);
    setDecisionMode(action);
    setDecisionRows([row]);
    setDecisionNote("");
    setDecisionManDay("");
    setLastManDay(null);
    decisionManDayRef.current = null;

    const canEdit = emails.emails.some(
      (email) => email.trim().toLowerCase() === loginUserEmail
    );
    setIsManDayReadOnly(!canEdit);

    // Race önleme: dialog, en güncel adam/gün yüklendikten sonra açılır
    if (action === "approve" && meta.config.supportsManDay) {
      const headId = row.workFlowItem?.workflowHead?.id;
      if (headId) {
        dispatchBusy({ isBusy: true });
        try {
          await fetchLastManDay(String(headId));
        } catch (error) {
          dispatchAlert({
            message: "Adam/gün bilgisi alınamadı: " + extractApiErrorMessage(error),
            type: "Warning",
          });
        } finally {
          dispatchBusy({ isBusy: false });
        }
      }
    }

    setDecisionOpen(true);
  };

  const handleOpenBulkDecision = (action: "bulk_approve" | "bulk_reject") => {
    if (selectedRows.length === 0) return;
    setDecisionMode(action);
    setDecisionRows([...selectedRows]);
    setDecisionNote("");
    setDecisionManDay("");
    setLastManDay(null);
    setIsManDayReadOnly(true);
    setDecisionOpen(true);
  };

  const handleConfirmDecision = async () => {
    if (decisionRows.length === 0 || decisionSubmitting) return;
    const isApprove = decisionMode === "approve" || decisionMode === "bulk_approve";
    const action: "approve" | "reject" = isApprove ? "approve" : "reject";

    let manDayToSend = decisionManDay;
    if (isApprove && decisionRows.length === 1) {
      const meta = resolveApprovalMeta(decisionRows[0]);
      if (meta.config.supportsManDay) {
        const resolved = resolveManDayForSubmit();
        if (resolved == null) {
          dispatchAlert({
            message: "Geçerli bir adam/gün giriniz. 0 ile onay yapılamaz.",
            type: "Warning",
          });
          return;
        }
        manDayToSend = resolved;
      }
    }

    setDecisionSubmitting(true);
    dispatchBusy({ isBusy: true });

    try {
      if (decisionRows.length === 1) {
        const target = decisionRows[0];
        try {
          const outcome = await executeSingleDecision(
            target,
            action,
            decisionNote,
            manDayToSend
          );
          setDecisionOpen(false);
          setSelectedRows((prev) => prev.filter((item) => item.id !== target.id));
          await Promise.all([
            fetchApproveItems(selectedStatus, itemOffset, itemsPerPage, processTypeIdRef.current),
            fetchApproveCounts(),
          ]);
          dispatchAlert({ message: outcome.message, type: "Success" });
        } catch (error) {
          const meta = resolveApprovalMeta(target);
          const errorMessage =
            meta.kind === "effort" && isApprove
              ? readEffortApiError(error) ||
                "Efor onayı tamamlanamadı. Fatura saatlerini Efor Bilgisi sekmesinden doldurup tekrar deneyin."
              : extractApiErrorMessage(error);
          dispatchAlert({ message: errorMessage, type: "Warning" });
          if (meta.kind === "effort" && isApprove) {
            setDecisionOpen(false);
            void handleOpenRowDetail(target);
          }
        }
        return;
      }

      // Bulk execution sequentially so counters/errors are accurately tracked
      let successCount = 0;
      let failCount = 0;
      let firstError = "";

      for (const row of decisionRows) {
        try {
          await executeSingleDecision(row, action, decisionNote, "");
          successCount += 1;
        } catch (error) {
          failCount += 1;
          if (!firstError) {
            const meta = resolveApprovalMeta(row);
            firstError =
              meta.kind === "effort" && isApprove
                ? readEffortApiError(error)
                : extractApiErrorMessage(error);
          }
        }
      }

      setDecisionOpen(false);
      setSelectedRows([]);
      await Promise.all([
        fetchApproveItems(selectedStatus, itemOffset, itemsPerPage, processTypeIdRef.current),
        fetchApproveCounts(),
      ]);

      if (failCount === 0) {
        dispatchAlert({
          message: `${successCount} kayıt başarıyla ${isApprove ? "onaylandı" : "reddedildi"}.`,
          type: "Success",
        });
      } else {
        dispatchAlert({
          message: `${successCount} kayıt işlendi, ${failCount} kayıt başarısız${
            firstError ? `: ${firstError}` : "."
          }`,
          type: "Warning",
        });
      }
    } finally {
      setDecisionSubmitting(false);
      dispatchBusy({ isBusy: false });
    }
  };

  // ── Filter & Pagination handlers ────────────────────────────────────────────

  const handleStatusChange = (status: ApproverStatus) => {
    setItemOffset(0);
    setSelectedKindFilter("all");
    void fetchApproveItems(status, 0, itemsPerPage, processTypeIdRef.current);
  };

  const handleProcessTypeChange = (value: string) => {
    const nextId = value === ALL_PROCESS_VALUE ? "" : value;
    processTypeIdRef.current = nextId;
    setSelectedProcessTypeId(nextId);
    setItemOffset(0);
    void fetchApproveItems(selectedStatus, 0, itemsPerPage, nextId);
  };

  const handleCustomerFilterChange = (value: string) => {
    customerFilterRef.current = value;
    setCustomerFilter(value);
  };

  const handleTicketNumberFilterChange = (value: string) => {
    ticketNumberFilterRef.current = value;
    setTicketNumberFilter(value);
  };

  const handleApplyFilters = () => {
    if (filterDebounceRef.current) {
      window.clearTimeout(filterDebounceRef.current);
      filterDebounceRef.current = null;
    }
    setItemOffset(0);
    void fetchApproveItems(selectedStatus, 0, itemsPerPage, processTypeIdRef.current);
  };

  const handleClearFilters = () => {
    if (filterDebounceRef.current) {
      window.clearTimeout(filterDebounceRef.current);
      filterDebounceRef.current = null;
    }
    skipNextFilterFetchRef.current = true;
    customerFilterRef.current = "";
    ticketNumberFilterRef.current = "";
    processTypeIdRef.current = "";
    setCustomerFilter("");
    setTicketNumberFilter("");
    setSelectedProcessTypeId("");
    setSelectedKindFilter("all");
    setQuickSearch("");
    setSortOrder("newest");
    setItemOffset(0);
    void fetchApproveItems(selectedStatus, 0, itemsPerPage, "");
  };

  const handleFilterKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    handleApplyFilters();
  };

  const handleGoToPage = (page: number) => {
    if (page < 0 || page >= pageCount) return;
    const newOffset = page * itemsPerPage;
    setItemOffset(newOffset);
    void fetchApproveItems(
      selectedStatus,
      newOffset,
      itemsPerPage,
      processTypeIdRef.current
    );
  };

  // ── Selection helpers ───────────────────────────────────────────────────────

  const isRowSelected = (row: ApproveItemsDto) =>
    selectedRows.some((item) => item.id === row.id);

  const handleToggleRowSelection = (row: ApproveItemsDto) => {
    setSelectedRows((prev) =>
      isRowSelected(row)
        ? prev.filter((item) => item.id !== row.id)
        : [...prev, row]
    );
  };

  const handleToggleSelectAllVisible = () => {
    const visibleRaw = visibleRows.map((entry) => entry.row);
    const allSelected =
      visibleRaw.length > 0 && visibleRaw.every((row) => isRowSelected(row));
    if (allSelected) {
      setSelectedRows([]);
      return;
    }
    setSelectedRows(visibleRaw);
  };

  const activeFilterCount = [
    selectedProcessTypeId !== "",
    customerFilter.trim() !== "",
    ticketNumberFilter.trim() !== "",
    quickSearch.trim() !== "",
    selectedKindFilter !== "all",
  ].filter(Boolean).length;

  const statusTabs: StatusTabItem[] = [
    {
      label: "Bekleyenler",
      icon: <Clock className="w-4 h-4" aria-hidden />,
      status: ApproverStatus.NUMBER_0,
      badgeCount: pendingCount,
      badgeColor: "bg-amber-100 text-amber-800",
    },
    {
      label: "Onaylananlar",
      icon: <CheckCircle2 className="w-4 h-4" aria-hidden />,
      status: ApproverStatus.NUMBER_1,
      badgeCount: approveCount,
      badgeColor: "bg-emerald-100 text-emerald-800",
    },
    {
      label: "Reddedilenler",
      icon: <XCircle className="w-4 h-4" aria-hidden />,
      status: ApproverStatus.NUMBER_2,
      badgeCount: rejectCount,
      badgeColor: "bg-rose-100 text-rose-800",
    },
    {
      label: "Gönderdiklerim",
      icon: <Send className="w-4 h-4" aria-hidden />,
      status: ApproverStatus.NUMBER_3,
      badgeCount: sendCount,
      badgeColor: "bg-violet-100 text-violet-800",
    },
  ];

  const tableColumnCount = 9 + (canSelectRows ? 1 : 0) + (showNoteColumn ? 1 : 0);

  // ── Pagination renderer ─────────────────────────────────────────────────────

  const renderPagination = () => {
    const pages: (number | "...")[] = [];
    if (pageCount <= 7) {
      for (let i = 0; i < pageCount; i++) pages.push(i);
    } else {
      pages.push(0);
      if (currentPage > 2) pages.push("...");
      const start = Math.max(1, currentPage - 1);
      const end = Math.min(pageCount - 2, currentPage + 1);
      for (let i = start; i <= end; i++) pages.push(i);
      if (currentPage < pageCount - 3) pages.push("...");
      pages.push(pageCount - 1);
    }

    return (
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-t border-slate-100 bg-white">
        <div className="flex items-center gap-2.5">
          <span className="text-xs text-slate-500">
            Toplam <strong className="text-slate-700">{approveDataCount}</strong> kayıt
            {visibleRows.length !== gridData.length && (
              <span className="ml-1 text-violet-700 font-medium">
                (gösterilen: {visibleRows.length})
              </span>
            )}
          </span>
          <select
            value={itemsPerPage}
            onChange={(e) => setItemsPerPage(Number(e.target.value))}
            aria-label="Sayfa başına kayıt sayısı"
            className="h-7 px-2 text-xs border border-slate-200 rounded-md focus:outline-none focus:ring-1 focus:ring-violet-300 bg-white text-slate-700"
          >
            {[10, 25, 50, 100].map((n) => (
              <option key={n} value={n}>
                {n} / sayfa
              </option>
            ))}
          </select>
        </div>

        {pageCount > 1 && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={currentPage === 0}
              onClick={() => handleGoToPage(currentPage - 1)}
              aria-label="Önceki sayfa"
              className="h-7 w-7 flex items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>

            {pages.map((page, idx) =>
              page === "..." ? (
                <span key={`ellipsis-${idx}`} className="px-1 text-xs text-slate-400">
                  …
                </span>
              ) : (
                <button
                  key={page}
                  type="button"
                  onClick={() => handleGoToPage(page)}
                  className={cn(
                    "h-7 min-w-[28px] px-2 text-xs rounded-md border transition-colors",
                    currentPage === page
                      ? "bg-violet-600 text-white border-violet-600 font-semibold"
                      : "border-slate-200 text-slate-600 hover:bg-slate-50"
                  )}
                >
                  {page + 1}
                </button>
              )
            )}

            <button
              type="button"
              disabled={currentPage >= pageCount - 1}
              onClick={() => handleGoToPage(currentPage + 1)}
              aria-label="Sonraki sayfa"
              className="h-7 w-7 flex items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      <DashboardLayout>
        <DashboardNavbar />

        <div
          className="flex flex-col gap-3 mt-2 mx-1 w-full min-w-0 max-w-full"
          style={{ minHeight: "calc(100vh - 120px)" }}
        >
          {/* ── Top Header & Filter Card ── */}
          <div className="w-full min-w-0 shrink-0 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            {/* Status tabs bar */}
            <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/70 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-center gap-2.5 shrink-0">
                <div className="w-9 h-9 rounded-xl bg-violet-600 flex items-center justify-center shrink-0 shadow-sm shadow-violet-600/20">
                  <Workflow className="w-4 h-4 text-white" aria-hidden />
                </div>
                <div>
                  <h1 className="text-sm font-semibold text-slate-800 leading-tight">
                    Onay Kutusu
                  </h1>
                  <p className="text-xs text-slate-500">
                    Tüm süreç onaylarını tek yerden filtreleyin ve yönetin
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <nav
                  className="flex flex-wrap gap-1.5"
                  role="group"
                  aria-label="Onay durumu filtreleri"
                >
                  {statusTabs.map((item) => {
                    const isActive = selectedStatus === item.status;
                    return (
                      <button
                        key={item.label}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => handleStatusChange(item.status)}
                        className={cn(
                          "inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all border min-h-[36px]",
                          isActive
                            ? "bg-violet-50 text-violet-700 font-semibold border-violet-200 shadow-xs"
                            : "text-slate-600 border-slate-200 bg-white hover:bg-slate-50 hover:text-slate-800"
                        )}
                      >
                        <span
                          className={cn(
                            "shrink-0",
                            isActive ? "text-violet-600" : "text-slate-400"
                          )}
                        >
                          {item.icon}
                        </span>
                        <span className="whitespace-nowrap">{item.label}</span>
                        {item.badgeCount > 0 && (
                          <span
                            className={cn(
                              "text-[11px] font-bold px-1.5 py-0.5 rounded-full min-w-[20px] text-center",
                              item.badgeColor
                            )}
                          >
                            {item.badgeCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </nav>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    void fetchApproveCounts();
                    void fetchApproveItems(
                      selectedStatus,
                      itemOffset,
                      itemsPerPage,
                      processTypeIdRef.current
                    );
                  }}
                  disabled={isRefreshing}
                  aria-label="Listeyi yenile"
                  className="h-9 w-9 p-0 border-slate-200 text-slate-600 bg-white"
                  title="Yenile"
                >
                  <RefreshCw
                    className={cn("w-3.5 h-3.5", isRefreshing && "animate-spin")}
                    aria-hidden
                  />
                </Button>
              </div>
            </div>

            {/* Professional Filter Bar */}
            <div className="px-4 py-3 bg-white">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end">
                {/* Process Type Select (server-side) */}
                <div className="lg:col-span-3 flex flex-col gap-1 min-w-0">
                  <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 flex items-center gap-1">
                    <Layers className="w-3 h-3 text-slate-400" aria-hidden />
                    Süreç Tipi
                  </label>
                  <Select
                    value={selectedProcessTypeId || ALL_PROCESS_VALUE}
                    onValueChange={handleProcessTypeChange}
                  >
                    <SelectTrigger
                      aria-label="Süreç tipine göre filtrele"
                      className="h-9 bg-white border-slate-200 text-xs text-slate-700"
                    >
                      <SelectValue placeholder="Tüm Süreçler" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL_PROCESS_VALUE}>Tüm Süreçler</SelectItem>
                      {processTypes.map((pt) => (
                        <SelectItem key={String(pt.id)} value={String(pt.id)}>
                          {pt.workflowName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Customer filter (server-side) */}
                <div className="lg:col-span-2 flex flex-col gap-1 min-w-0">
                  <label
                    htmlFor="approve-customer-filter"
                    className="text-[11px] font-semibold uppercase tracking-wide text-slate-500"
                  >
                    Müşteri
                  </label>
                  <div className="relative">
                    <Building2
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none"
                      aria-hidden
                    />
                    <Input
                      id="approve-customer-filter"
                      type="text"
                      value={customerFilter}
                      onChange={(e) => handleCustomerFilterChange(e.target.value)}
                      onKeyDown={handleFilterKeyDown}
                      placeholder="Müşteri adı..."
                      aria-label="Müşteri adına göre filtrele"
                      className="h-9 pl-8 text-xs bg-white border-slate-200"
                    />
                  </div>
                </div>

                {/* Ticket Number filter (server-side) */}
                <div className="lg:col-span-2 flex flex-col gap-1 min-w-0">
                  <label
                    htmlFor="approve-ticket-number-filter"
                    className="text-[11px] font-semibold uppercase tracking-wide text-slate-500"
                  >
                    Talep No
                  </label>
                  <div className="relative">
                    <Hash
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none"
                      aria-hidden
                    />
                    <Input
                      id="approve-ticket-number-filter"
                      type="text"
                      inputMode="numeric"
                      value={ticketNumberFilter}
                      onChange={(e) => handleTicketNumberFilterChange(e.target.value)}
                      onKeyDown={handleFilterKeyDown}
                      placeholder="Örn: 1042"
                      aria-label="Talep numarasına göre filtrele"
                      className="h-9 pl-8 text-xs bg-white border-slate-200"
                    />
                  </div>
                </div>

                {/* Instant Search (client-side) */}
                <div className="lg:col-span-3 flex flex-col gap-1 min-w-0">
                  <label
                    htmlFor="approve-quick-search"
                    className="text-[11px] font-semibold uppercase tracking-wide text-slate-500"
                  >
                    Hızlı Arama
                  </label>
                  <div className="relative">
                    <Search
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none"
                      aria-hidden
                    />
                    <Input
                      id="approve-quick-search"
                      type="text"
                      value={quickSearch}
                      onChange={(e) => setQuickSearch(e.target.value)}
                      placeholder="Başlık, detay, kişi, onay no..."
                      aria-label="Listede hızlı ara"
                      className="h-9 pl-8 text-xs bg-white border-slate-200"
                    />
                  </div>
                </div>

                {/* Sort & Reset */}
                <div className="lg:col-span-2 flex items-end gap-1.5 min-w-0">
                  <div className="flex flex-col gap-1 flex-1 min-w-0">
                    <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 flex items-center gap-1">
                      <ArrowUpDown className="w-3 h-3 text-slate-400" aria-hidden />
                      Sırala
                    </label>
                    <Select
                      value={sortOrder}
                      onValueChange={(val) => setSortOrder(val as SortOrder)}
                    >
                      <SelectTrigger
                        aria-label="Sıralama düzeni"
                        className="h-9 bg-white border-slate-200 text-xs text-slate-700"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="newest">En yeni önce</SelectItem>
                        <SelectItem value="oldest">En eski (gecikenler)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {activeFilterCount > 0 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleClearFilters}
                      aria-label="Tüm filtreleri temizle"
                      title="Filtreleri temizle"
                      className="h-9 px-2.5 border-slate-200 text-slate-600 shrink-0 gap-1"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden />
                      <span className="hidden xl:inline text-xs">Temizle</span>
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* ── Table Card ── */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm flex flex-col overflow-hidden w-full min-w-0 flex-1">
            {/* Table sub-header: Quick Approval Type Chips + Bulk Actions */}
            <div className="px-4 py-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2.5 bg-slate-50/40">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 mr-1">
                  <Filter className="w-3.5 h-3.5 text-slate-400" aria-hidden />
                  {statusLabelMap[selectedStatus] ?? "Onaylar"}:
                </span>

                <button
                  type="button"
                  onClick={() => setSelectedKindFilter("all")}
                  aria-pressed={selectedKindFilter === "all"}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition-colors border",
                    selectedKindFilter === "all"
                      ? "bg-slate-800 text-white border-slate-800"
                      : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                  )}
                >
                  Tümü
                  <span
                    className={cn(
                      "rounded-full px-1.5 text-[11px] font-semibold",
                      selectedKindFilter === "all"
                        ? "bg-white/20 text-white"
                        : "bg-slate-100 text-slate-600"
                    )}
                  >
                    {gridData.length}
                  </span>
                </button>

                {PROCESS_KIND_ORDER.map((kind) => {
                  const count = kindCounts[kind];
                  if (count === 0 && selectedKindFilter !== kind) return null;
                  const cfg = APPROVAL_TYPE_CONFIGS[kind];
                  const active = selectedKindFilter === kind;
                  return (
                    <button
                      key={kind}
                      type="button"
                      onClick={() =>
                        setSelectedKindFilter(active ? "all" : kind)
                      }
                      aria-pressed={active}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition-all ring-1",
                        active
                          ? cn(cfg.badgeClassName, "ring-2 font-semibold shadow-xs")
                          : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"
                      )}
                    >
                      <span
                        className={cn("h-1.5 w-1.5 rounded-full", cfg.dotClassName)}
                        aria-hidden
                      />
                      {cfg.label}
                      <span className="text-[11px] font-semibold opacity-80">
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Bulk action bar (Bekleyenler only) */}
              {canSelectRows && selectedRows.length > 0 && (
                <div className="flex items-center gap-2 rounded-lg bg-violet-50 border border-violet-200 px-2.5 py-1">
                  <span className="text-xs font-semibold text-violet-800">
                    {selectedRows.length} seçili
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => handleOpenBulkDecision("bulk_approve")}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1 h-7 px-2.5 text-xs"
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden />
                    Onayla
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => handleOpenBulkDecision("bulk_reject")}
                    className="bg-rose-600 hover:bg-rose-700 text-white gap-1 h-7 px-2.5 text-xs"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden />
                    Reddet
                  </Button>
                  <button
                    type="button"
                    onClick={() => setSelectedRows([])}
                    className="text-xs text-violet-600 hover:text-violet-800 px-1"
                    aria-label="Seçimi temizle"
                  >
                    Temizle
                  </button>
                </div>
              )}
            </div>

            {/* Table */}
            <div className="overflow-x-auto w-full min-w-0 overscroll-x-contain">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-200">
                    {canSelectRows && (
                      <th className="w-10 px-3 py-2.5 align-middle">
                        <input
                          type="checkbox"
                          checked={
                            visibleRows.length > 0 &&
                            visibleRows.every((entry) => isRowSelected(entry.row))
                          }
                          onChange={handleToggleSelectAllVisible}
                          className="w-3.5 h-3.5 rounded border-slate-300 accent-violet-600 cursor-pointer"
                          aria-label="Görünen tüm satırları seç"
                        />
                      </th>
                    )}
                    <th className="px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 whitespace-nowrap">
                      İşlemler
                    </th>
                    <th className="px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 whitespace-nowrap">
                      Süreç / Tip
                    </th>
                    <th className="px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 whitespace-nowrap">
                      Onay / Talep
                    </th>
                    <th className="px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 min-w-[14rem]">
                      Konu & Müşteri
                    </th>
                    <th className="px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 min-w-[15rem]">
                      Detay
                    </th>
                    <th className="px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">
                        <User className="w-3 h-3 text-slate-400" aria-hidden />
                        Talep Eden
                      </span>
                    </th>
                    <th className="px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 whitespace-nowrap">
                      Beklenen / İşlem Yapan
                    </th>
                    <th className="px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-slate-400" aria-hidden />
                        Tarih & Bekleme
                      </span>
                    </th>
                    {showNoteColumn && (
                      <th className="px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 min-w-[11rem]">
                        {selectedStatus === ApproverStatus.NUMBER_1
                          ? "Onay Notu"
                          : "Red Sebebi"}
                      </th>
                    )}
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100 bg-white">
                  {visibleRows.length === 0 ? (
                    <tr>
                      <td colSpan={tableColumnCount} className="px-5 py-14 text-center">
                        <div className="flex flex-col items-center gap-2.5">
                          <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center">
                            <FileText className="w-6 h-6 text-slate-300" aria-hidden />
                          </div>
                          <p className="text-sm font-medium text-slate-500">
                            Gösterilecek onay kaydı bulunamadı
                          </p>
                          {activeFilterCount > 0 && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={handleClearFilters}
                              className="h-8 text-xs border-slate-200 text-slate-600"
                            >
                              Filtreleri Temizle
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ) : (
                    visibleRows.map(({ row, meta }, idx) => {
                      const rowSelected = isRowSelected(row);
                      const head = row.workFlowItem?.workflowHead ?? row.workFlowHead;
                      const uniqNumber = head?.uniqNumber ?? row.uniqNumber;
                      const createUser = head?.createUser?.trim() || "-";
                      const expectedUser = row.approveUserNameSurname?.trim() || "-";
                      const actedUser = row.approvedUser_RuntimeNameSurname?.trim() || "";
                      const noteStr = row.approvedUser_RuntimeNote?.trim() || "-";
                      const ticketTitle = row.ticketTitle?.trim() || "-";
                      const isMspCustomer = row.isMsp === true;
                      const mspClientId = row.mspClientId?.trim() || "";
                      const customerRefName = row.customerRefName?.trim() || "";
                      const sentDate =
                        row.workFlowItem?.workflowHead?.createdDate ?? row.createdDate;

                      return (
                        <tr
                          key={row.id ?? idx}
                          className={cn(
                            "transition-colors",
                            rowSelected ? "bg-violet-50/50" : "hover:bg-slate-50/70"
                          )}
                        >
                          {canSelectRows && (
                            <td className="w-10 px-3 py-2.5 align-middle">
                              <input
                                type="checkbox"
                                checked={rowSelected}
                                onChange={() => handleToggleRowSelection(row)}
                                className="w-3.5 h-3.5 rounded border-slate-300 accent-violet-600 cursor-pointer"
                                aria-label={`Onay #${uniqNumber ?? idx} satırını seç`}
                              />
                            </td>
                          )}

                          {/* Actions */}
                          <td className="px-3 py-2.5 align-middle whitespace-nowrap">
                            <div className="flex items-center gap-1">
                              {canSelectRows && (
                                <>
                                  <button
                                    type="button"
                                    title="Onayla"
                                    onClick={() => void handleOpenSingleDecision(row, "approve")}
                                    className="w-7 h-7 flex items-center justify-center rounded-lg text-emerald-600 hover:bg-emerald-50 border border-transparent hover:border-emerald-200 transition-all"
                                    aria-label="Onayla"
                                  >
                                    <CheckCircle2 className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    title="Reddet"
                                    onClick={() => void handleOpenSingleDecision(row, "reject")}
                                    className="w-7 h-7 flex items-center justify-center rounded-lg text-rose-500 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition-all"
                                    aria-label="Reddet"
                                  >
                                    <XCircle className="w-4 h-4" />
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                title="Onay Geçmişi"
                                onClick={() => {
                                  const headId = row.workFlowItem?.workflowHead?.id;
                                  if (!headId) return;
                                  setSelectedHistoryHeadId(String(headId));
                                  setHistoryOpen(true);
                                }}
                                className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 border border-transparent hover:border-slate-200 transition-all"
                                aria-label="Onay Geçmişi"
                              >
                                <History className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                title={meta.config.detailActionLabel}
                                onClick={() => void handleOpenRowDetail(row)}
                                className="w-7 h-7 flex items-center justify-center rounded-lg text-violet-600 hover:bg-violet-50 border border-transparent hover:border-violet-200 transition-all"
                                aria-label={meta.config.detailActionLabel}
                              >
                                <ExternalLink className="w-4 h-4" />
                              </button>
                            </div>
                          </td>

                          {/* Process / Approval Type */}
                          <td className="px-3 py-2.5 align-middle whitespace-nowrap">
                            <div className="flex flex-col gap-1">
                              <span
                                className={cn(
                                  "inline-flex w-fit items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1",
                                  meta.config.badgeClassName
                                )}
                              >
                                <span
                                  className={cn(
                                    "h-1.5 w-1.5 rounded-full shrink-0",
                                    meta.config.dotClassName
                                  )}
                                  aria-hidden
                                />
                                {meta.config.label}
                              </span>
                              {(meta.processName !== meta.config.label || meta.stepName) && (
                                <span
                                  className="text-[11px] text-slate-500 truncate max-w-[160px]"
                                  title={[meta.processName, meta.stepName]
                                    .filter(Boolean)
                                    .join(" · ")}
                                >
                                  {meta.processName !== meta.config.label
                                    ? meta.processName
                                    : meta.stepName}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Onay No + Talep No */}
                          <td className="px-3 py-2.5 align-middle whitespace-nowrap">
                            <div className="flex flex-col gap-1">
                              <span className="inline-flex w-fit items-center text-[11px] font-mono font-semibold text-violet-700 bg-violet-50 px-1.5 py-0.5 rounded border border-violet-100">
                                #{uniqNumber ?? "-"}
                              </span>
                              {meta.hasTicket && (
                                <span className="inline-flex w-fit items-center gap-0.5 text-[11px] font-mono font-medium text-slate-600 bg-slate-50 px-1.5 py-0.5 rounded border border-slate-200">
                                  Talep #{row.ticketNumber}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Title & Customer / MSP */}
                          <td className="px-3 py-2.5 align-middle min-w-[14rem] max-w-xs">
                            <div className="flex flex-col gap-1">
                              <p className="text-xs font-medium text-slate-800 break-words leading-snug">
                                {ticketTitle}
                              </p>
                              {isMspCustomer ? (
                                <span
                                  className="inline-flex w-fit max-w-full items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-amber-200"
                                  role="status"
                                >
                                  <ShieldCheck
                                    className="h-3 w-3 shrink-0 text-amber-600"
                                    aria-hidden
                                  />
                                  <span>MSP</span>
                                  {customerRefName && (
                                    <span className="truncate font-medium">
                                      · {customerRefName}
                                    </span>
                                  )}
                                  {mspClientId && (
                                    <span className="font-mono font-bold">
                                      ({mspClientId})
                                    </span>
                                  )}
                                </span>
                              ) : customerRefName ? (
                                <span
                                  className="inline-flex w-fit max-w-full items-center gap-1 text-[11px] text-slate-500"
                                  title={customerRefName}
                                >
                                  <Building2
                                    className="h-3 w-3 shrink-0 text-slate-400"
                                    aria-hidden
                                  />
                                  <span className="truncate">{customerRefName}</span>
                                </span>
                              ) : null}
                            </div>
                          </td>

                          {/* Detail */}
                          <td className="px-3 py-2.5 align-middle min-w-[15rem] max-w-md">
                            <p className="text-xs text-slate-600 break-words leading-relaxed line-clamp-3">
                              {meta.detailText}
                            </p>
                          </td>

                          {/* Requester */}
                          <td className="px-3 py-2.5 align-middle whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <div className="w-6 h-6 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center font-semibold text-[11px] shrink-0">
                                {getInitials(createUser)}
                              </div>
                              <span className="text-xs text-slate-700">{createUser}</span>
                            </div>
                          </td>

                          {/* Expected / Acted user */}
                          <td className="px-3 py-2.5 align-middle whitespace-nowrap">
                            <div className="flex flex-col gap-0.5">
                              <span className="text-xs text-slate-700">{expectedUser}</span>
                              {actedUser && actedUser !== "-" && (
                                <span className="text-[11px] text-slate-400">
                                  İşlem: {actedUser}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Dates & Waiting days */}
                          <td className="px-3 py-2.5 align-middle whitespace-nowrap">
                            <div className="flex flex-col gap-1">
                              <div className="flex items-center gap-1.5">
                                {selectedStatus === ApproverStatus.NUMBER_0 &&
                                  meta.waitingDays !== null && (
                                    <span
                                      className={cn(
                                        "inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold ring-1",
                                        getWaitingDaysToneClass(meta.waitingDays)
                                      )}
                                    >
                                      {meta.waitingDays === 0
                                        ? "Bugün"
                                        : `${meta.waitingDays} gün`}
                                    </span>
                                  )}
                                <span className="text-xs text-slate-600">
                                  {formatTableDate(sentDate)}
                                </span>
                              </div>
                              {row.updatedDate &&
                                selectedStatus !== ApproverStatus.NUMBER_0 && (
                                  <span className="text-[11px] text-slate-400">
                                    İşlem: {formatTableDate(row.updatedDate)}
                                  </span>
                                )}
                            </div>
                          </td>

                          {/* Note column (Onaylananlar / Reddedilenler) */}
                          {showNoteColumn && (
                            <td className="px-3 py-2.5 align-middle min-w-[11rem] max-w-xs">
                              <p className="text-xs text-slate-600 break-words leading-relaxed">
                                {noteStr}
                              </p>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {renderPagination()}
          </div>
        </div>
      </DashboardLayout>

      {historyOpen && (
        <ShowHistory
          approveId={selectedHistoryHeadId}
          open={historyOpen}
          onClose={() => setHistoryOpen(false)}
        />
      )}

      <ApprovalDecisionDialog
        open={decisionOpen}
        onOpenChange={setDecisionOpen}
        mode={decisionMode}
        rows={decisionRows}
        note={decisionNote}
        onNoteChange={setDecisionNote}
        manDay={decisionManDay}
        onManDayChange={handleDecisionManDayChange}
        lastManDay={lastManDay}
        isManDayReadOnly={isManDayReadOnly}
        submitting={decisionSubmitting}
        onConfirm={() => void handleConfirmDecision()}
        onOpenDetail={(row) => {
          setDecisionOpen(false);
          void handleOpenRowDetail(row);
        }}
      />
    </>
  );
};

export default ApproveList;
