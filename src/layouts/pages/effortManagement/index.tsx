import { useEffect, useMemo, useState, type KeyboardEvent, type MouseEvent } from "react";
import { useNavigate } from "react-router-dom";
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Search,
  Timer,
  X,
} from "lucide-react";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import { Button } from "components/ui/button";
import { Input } from "components/ui/input";
import { Skeleton } from "components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "components/ui/table";
import { cn } from "lib/utils";
import {
  fetchEffortManagementCustomers,
  fetchEffortManagementList,
  fetchEffortManagementQueue,
  readEffortApiError,
} from "./api";
import {
  EffortAlert,
  EffortEmptyState,
  EffortPageHeader,
  EffortPageShell,
  EffortSectionCard,
  EffortStageProgress,
  EffortStatusBadge,
  effortFieldClass,
  formatDateOnly,
  formatDateTime,
  formatManDays,
  getDaysSince,
  getEffortWaitingOn,
  getWaitingToneClass,
} from "./shared";
import { TicketEffortStatus } from "./types";
import type { TicketEffortManagementCustomerOptionDto, TicketEffortManagementListItemDto } from "./types";

const PAGE_SIZE = 50;
const SEARCH_DEBOUNCE_MS = 350;

type QueueKey = "action" | "customer" | "returned" | "approved" | "open";

type QueueDefinition = {
  key: QueueKey;
  label: string;
  statuses: number[];
  description: string;
  emptyTitle: string;
  managerOnly?: boolean;
};

const QUEUES: QueueDefinition[] = [
  {
    key: "action",
    label: "Aksiyon bekleyen",
    statuses: [TicketEffortStatus.SentToEffortManager, TicketEffortStatus.UnderReview],
    description: "Departmanlardan gelen, efor yöneticisinin incelemesini ve kararını bekleyen kayıtlar.",
    emptyTitle: "İncelenmeyi bekleyen efor yok",
    managerOnly: true,
  },
  {
    key: "customer",
    label: "Müşteri onayında",
    statuses: [TicketEffortStatus.WaitingCustomerApproval, TicketEffortStatus.MailEffortRequested],
    description: "Müşteriye sunulmuş, uygulamadan veya mail bağlantısından karar bekleyen kayıtlar.",
    emptyTitle: "Müşteri kararı bekleyen efor yok",
  },
  {
    key: "returned",
    label: "Geri gönderilen",
    statuses: [TicketEffortStatus.ReturnedToDepartment, TicketEffortStatus.CustomerRejected],
    description: "Efor yöneticisi veya müşteri tarafından düzeltme için departmana geri gönderilen kayıtlar.",
    emptyTitle: "Geri gönderilen efor yok",
  },
  {
    key: "approved",
    label: "Onaylanan",
    statuses: [TicketEffortStatus.CustomerApproved],
    description: "Onayı tamamlanmış, çalışması planlanabilir kayıtlar.",
    emptyTitle: "Onaylanan efor yok",
  },
  {
    key: "open",
    label: "Tüm açık kayıtlar",
    statuses: [],
    description: "Onaylananlar dışındaki tüm efor kayıtları.",
    emptyTitle: "Açık efor kaydı yok",
  },
];

const COUNTED_STATUSES = [
  TicketEffortStatus.SentToEffortManager,
  TicketEffortStatus.UnderReview,
  TicketEffortStatus.WaitingCustomerApproval,
  TicketEffortStatus.MailEffortRequested,
  TicketEffortStatus.ReturnedToDepartment,
  TicketEffortStatus.CustomerRejected,
  TicketEffortStatus.CustomerApproved,
];

type StatusCounts = Partial<Record<number, number>>;

const sumCounts = (counts: StatusCounts, statuses: number[]): number =>
  statuses.reduce((sum, status) => sum + (counts[status] ?? 0), 0);

const getQueueCount = (queue: QueueDefinition, counts: StatusCounts): number => {
  if (queue.statuses.length > 0) return sumCounts(counts, queue.statuses);
  return sumCounts(
    counts,
    COUNTED_STATUSES.filter((status) => status !== TicketEffortStatus.CustomerApproved)
  );
};

const getQueueLabel = (queue: QueueDefinition, canViewAllRecords: boolean): string => {
  if (queue.key === "customer" && !canViewAllRecords) return "Onayımı bekleyen";
  return queue.label;
};

const Pagination = ({
  pageCount,
  currentPage,
  onPageChange,
  totalCount,
}: {
  pageCount: number;
  currentPage: number;
  onPageChange: (page: number) => void;
  totalCount: number;
}) => {
  const summary =
    pageCount <= 1 ? (
      <p className="text-sm text-slate-500">
        <span className="font-medium text-slate-700">{totalCount}</span> kayıt
      </p>
    ) : (
      <p className="text-sm text-slate-500">
        <span className="font-medium text-slate-700">
          {currentPage * PAGE_SIZE + 1}–{Math.min((currentPage + 1) * PAGE_SIZE, totalCount)}
        </span>{" "}
        / {totalCount} kayıt
      </p>
    );

  if (pageCount <= 1) return summary;

  const navButtonClass =
    "flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 disabled:pointer-events-none disabled:opacity-30";

  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      {summary}
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onPageChange(0)}
          disabled={currentPage === 0}
          aria-label="İlk sayfa"
          className={navButtonClass}
        >
          <ChevronsLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage === 0}
          aria-label="Önceki sayfa"
          className={navButtonClass}
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="px-2 text-sm font-medium text-slate-600">
          {currentPage + 1} / {pageCount}
        </span>
        <button
          type="button"
          onClick={() => onPageChange(currentPage + 1)}
          disabled={currentPage >= pageCount - 1}
          aria-label="Sonraki sayfa"
          className={navButtonClass}
        >
          <ChevronRight className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => onPageChange(pageCount - 1)}
          disabled={currentPage >= pageCount - 1}
          aria-label="Son sayfa"
          className={navButtonClass}
        >
          <ChevronsRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};

const TableSkeleton = ({ columns }: { columns: number }) => (
  <>
    {Array.from({ length: 6 }).map((_, rowIndex) => (
      <TableRow key={rowIndex} className="border-slate-100 hover:bg-transparent">
        {Array.from({ length: columns }).map((__, colIndex) => (
          <TableCell key={colIndex} className="px-4 py-3.5">
            <Skeleton className="h-4 w-full max-w-[160px] rounded" />
          </TableCell>
        ))}
      </TableRow>
    ))}
  </>
);

const COLUMN_COUNT = 6;

const EffortManagementPage = () => {
  const navigate = useNavigate();
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [customers, setCustomers] = useState<TicketEffortManagementCustomerOptionDto[]>([]);
  const [queue, setQueue] = useState<QueueKey | null>(null);
  const [statusCounts, setStatusCounts] = useState<StatusCounts>({});
  const [canViewAllRecords, setCanViewAllRecords] = useState(true);
  const [queueRows, setQueueRows] = useState<TicketEffortManagementListItemDto[]>([]);
  const [page, setPage] = useState(0);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const loadCustomers = async () => {
      try {
        setCustomers(await fetchEffortManagementCustomers());
      } catch (customerError) {
        setError(`Müşteri listesi yüklenemedi: ${readEffortApiError(customerError)}`);
      }
    };
    void loadCustomers();
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const nextSearch = searchInput.trim();
      if (nextSearch === appliedSearch) return;
      setPage(0);
      setAppliedSearch(nextSearch);
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [searchInput, appliedSearch]);

  useEffect(() => {
    let cancelled = false;
    const loadSummary = async () => {
      try {
        setSummaryLoading(true);
        const results = await Promise.all(
          COUNTED_STATUSES.map((status) =>
            fetchEffortManagementList({
              skip: 0,
              top: 1,
              status,
              customerId: customerId || null,
              search: appliedSearch,
            })
          )
        );
        if (cancelled) return;
        const nextCounts: StatusCounts = {};
        COUNTED_STATUSES.forEach((status, index) => {
          nextCounts[status] = results[index].count ?? 0;
        });
        const viewerCanViewAll = results.every((result) => result.canViewAllRecords !== false);
        setStatusCounts(nextCounts);
        setCanViewAllRecords(viewerCanViewAll);
        setQueue((current) => current ?? (viewerCanViewAll ? "action" : "customer"));
      } catch (summaryError) {
        if (cancelled) return;
        setStatusCounts({});
        setQueue((current) => current ?? "open");
        setError(readEffortApiError(summaryError));
      } finally {
        if (!cancelled) setSummaryLoading(false);
      }
    };
    void loadSummary();
    return () => {
      cancelled = true;
    };
  }, [customerId, appliedSearch]);

  const activeQueue = QUEUES.find((item) => item.key === queue) ?? null;

  useEffect(() => {
    if (!activeQueue) return;
    let cancelled = false;
    const load = async () => {
      try {
        setLoading(true);
        setError("");
        const items = await fetchEffortManagementQueue(
          {
            customerId: customerId || null,
            search: appliedSearch,
          },
          activeQueue.statuses
        );
        if (cancelled) return;
        setQueueRows(items);
      } catch (loadError) {
        if (cancelled) return;
        setQueueRows([]);
        setError(readEffortApiError(loadError));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [activeQueue, customerId, appliedSearch]);

  const totalCount = queueRows.length;
  const totalInvoiceHours = useMemo(
    () => queueRows.reduce((sum, row) => sum + (row.totalInvoiceHours ?? 0), 0),
    [queueRows]
  );
  const rows = useMemo(
    () => queueRows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE),
    [queueRows, page]
  );

  const visibleQueues = useMemo(
    () => QUEUES.filter((item) => canViewAllRecords || !item.managerOnly),
    [canViewAllRecords]
  );

  const handleQueueChange = (nextQueue: QueueKey) => {
    setPage(0);
    setQueue(nextQueue);
  };

  const handleCustomerChange = (nextCustomerId: string) => {
    setPage(0);
    setCustomerId(nextCustomerId);
  };

  const handleClearFilters = () => {
    setSearchInput("");
    setAppliedSearch("");
    setCustomerId("");
    setPage(0);
  };

  const handleOpenRow = (id: string | undefined, openInNewTab: boolean) => {
    if (!id) return;
    const url = `/effortManagement/${id}`;
    if (openInNewTab) {
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    }
    navigate(url);
  };

  const handleRowClick = (event: MouseEvent<HTMLTableRowElement>, id?: string) => {
    handleOpenRow(id, event.ctrlKey || event.metaKey);
  };

  const handleRowAuxClick = (event: MouseEvent<HTMLTableRowElement>, id?: string) => {
    if (event.button !== 1) return;
    handleOpenRow(id, true);
  };

  const handleRowKeyDown = (event: KeyboardEvent<HTMLTableRowElement>, id?: string) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    handleOpenRow(id, event.ctrlKey || event.metaKey);
  };

  const pageCount = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const hasActiveFilters = Boolean(appliedSearch || customerId);
  const isApprovedQueue = queue === "approved";
  const queueManDaysLabel = loading ? "—" : formatManDays(totalInvoiceHours);

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <EffortPageShell>
        <EffortPageHeader
          icon={<Timer className="h-5 w-5" aria-hidden />}
          title="Efor Yönetimi"
          description={
            canViewAllRecords
              ? "Departmanlardan gelen efor tekliflerini inceleyin, müşteriye sunun ve onay sürecini takip edin."
              : "Size sunulan efor tekliflerini inceleyin ve onaylayın ya da gerekçesiyle reddedin."
          }
          actions={
            <div className="rounded-xl border border-slate-200/80 bg-white px-4 py-2 text-right">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                {activeQueue ? getQueueLabel(activeQueue, canViewAllRecords) : "Efor"} · adam gün
              </p>
              <p className="text-xl font-bold tabular-nums text-slate-800">{queueManDaysLabel}</p>
            </div>
          }
        />

        <EffortSectionCard bodyClassName="p-0">
          <div
            role="tablist"
            aria-label="Efor kuyrukları"
            className="flex gap-1 overflow-x-auto border-b border-slate-100 px-3 pt-3"
          >
            {visibleQueues.map((item) => {
              const isActive = queue === item.key;
              const count = getQueueCount(item, statusCounts);
              return (
                <button
                  key={item.key}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => handleQueueChange(item.key)}
                  className={cn(
                    "relative flex shrink-0 items-center gap-2 rounded-t-lg px-3.5 pb-3 pt-2 text-sm font-medium text-slate-500 transition-colors hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3e5d8f]/30",
                    isActive && "text-[#3e5d8f] after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full after:bg-[#3e5d8f]"
                  )}
                >
                  {getQueueLabel(item, canViewAllRecords)}
                  <span
                    className={cn(
                      "inline-flex min-w-[22px] items-center justify-center rounded-full px-1.5 py-0.5 text-xs font-semibold tabular-nums",
                      isActive ? "bg-[#3e5d8f] text-white" : "bg-slate-100 text-slate-600"
                    )}
                  >
                    {summaryLoading ? "·" : count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-3 border-b border-slate-100 p-4 md:flex-row md:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                id="effort-search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Talep no veya başlık ara"
                aria-label="Talep no veya başlık ara"
                className="h-10 rounded-xl border-slate-200 pl-9 focus-visible:border-[#3e5d8f] focus-visible:ring-[#3e5d8f]/20"
              />
            </div>
            <select
              id="effort-customer"
              value={customerId}
              onChange={(event) => handleCustomerChange(event.target.value)}
              aria-label="Müşteriye göre filtrele"
              className={cn(effortFieldClass, "md:w-60")}
            >
              <option value="">Tüm müşteriler</option>
              {customers.map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.name || "—"}
                </option>
              ))}
            </select>
            {hasActiveFilters && (
              <Button
                type="button"
                variant="outline"
                onClick={handleClearFilters}
                aria-label="Arama ve müşteri filtresini temizle"
                className="h-10 rounded-xl border-slate-200 text-slate-600 hover:bg-slate-50"
              >
                <X className="h-3.5 w-3.5" />
                Temizle
              </Button>
            )}
          </div>

          {activeQueue && (
            <p className="border-b border-slate-100 bg-slate-50/60 px-4 py-2.5 text-xs text-slate-500">
              {activeQueue.description}
            </p>
          )}

          {error && (
            <div className="px-4 pt-4">
              <EffortAlert tone="error">{error}</EffortAlert>
            </div>
          )}

          <div className="overflow-x-auto">
            {!loading && rows.length === 0 ? (
              <EffortEmptyState
                icon={<Timer className="h-6 w-6" aria-hidden />}
                title={hasActiveFilters ? "Filtrelere uygun kayıt bulunamadı" : activeQueue?.emptyTitle ?? "Kayıt yok"}
                description={
                  hasActiveFilters
                    ? "Aramayı veya müşteri filtresini temizleyerek tekrar deneyin."
                    : "Diğer sekmelerden farklı aşamalardaki kayıtlara ulaşabilirsiniz."
                }
              />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="border-slate-100 bg-slate-50/70 hover:bg-slate-50/70">
                    <TableHead className="px-3 py-2 text-xs font-semibold text-slate-500">Talep</TableHead>
                    <TableHead className="hidden px-3 py-2 text-xs font-semibold text-slate-500 md:table-cell">
                      Müşteri
                    </TableHead>
                    <TableHead className="px-3 py-2 text-xs font-semibold text-slate-500">Aşama</TableHead>
                    <TableHead className="hidden px-3 py-2 text-xs font-semibold text-slate-500 lg:table-cell">
                      {isApprovedQueue ? "Onaylayan" : "Kimde bekliyor"}
                    </TableHead>
                    <TableHead className="px-3 py-2 text-right text-xs font-semibold text-slate-500">
                      Gönderimden beri
                    </TableHead>
                    <TableHead className="px-3 py-2 text-right text-xs font-semibold text-slate-500">
                      Adam gün
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableSkeleton columns={COLUMN_COUNT} />
                  ) : (
                    rows.map((row) => {
                      const daysSinceSent = getDaysSince(row.sentAt);
                      return (
                        <TableRow
                          key={row.id}
                          tabIndex={0}
                          role="link"
                          aria-label={`${row.ticketNumber ?? ""} numaralı talebin efor detayını aç`}
                          onClick={(event) => handleRowClick(event, row.id)}
                          onAuxClick={(event) => handleRowAuxClick(event, row.id)}
                          onKeyDown={(event) => handleRowKeyDown(event, row.id)}
                          className="cursor-pointer border-slate-100 transition-colors hover:bg-[#3e5d8f]/[0.03] focus-visible:bg-[#3e5d8f]/[0.05] focus-visible:outline-none"
                        >
                          <TableCell className="max-w-[420px] px-3 py-1.5">
                            <p className="truncate text-sm font-medium text-slate-800" title={row.title ?? undefined}>
                              {row.title || "—"}
                            </p>
                            <p className="truncate text-xs text-slate-500">
                              <span className="font-semibold tabular-nums text-slate-400">#{row.ticketNumber ?? "—"}</span>
                              {row.departmentName && <span> · {row.departmentName}</span>}
                            </p>
                          </TableCell>
                          <TableCell className="hidden max-w-[180px] px-3 py-1.5 text-sm text-slate-600 md:table-cell">
                            <span className="block truncate">{row.customerName || "—"}</span>
                          </TableCell>
                          <TableCell className="px-3 py-1.5">
                            <div className="flex items-center gap-2">
                              <EffortStageProgress status={row.status} variant="compact" />
                              <EffortStatusBadge status={row.status} label={row.statusText} />
                            </div>
                          </TableCell>
                          <TableCell className="hidden max-w-[180px] px-3 py-1.5 text-sm text-slate-600 lg:table-cell">
                            <span className="block truncate">
                              {isApprovedQueue ? row.customerApprovedByUserName || "—" : getEffortWaitingOn(row)}
                            </span>
                          </TableCell>
                          <TableCell className="whitespace-nowrap px-3 py-1.5 text-right">
                            <p className={cn("text-sm font-semibold tabular-nums", getWaitingToneClass(daysSinceSent))}>
                              {daysSinceSent === null ? "—" : `${daysSinceSent} gün`}
                            </p>
                            <p className="text-xs text-slate-400" title={formatDateTime(row.sentAt)}>
                              {formatDateOnly(row.sentAt)}
                            </p>
                          </TableCell>
                          <TableCell className="px-3 py-1.5 text-right text-sm font-semibold tabular-nums text-slate-800">
                            {formatManDays(row.totalInvoiceHours)}
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            )}
          </div>

          <div className={cn("border-t border-slate-100 px-4 py-3", loading && "opacity-60")}>
            <Pagination
              pageCount={pageCount}
              currentPage={page}
              onPageChange={setPage}
              totalCount={totalCount}
            />
          </div>
        </EffortSectionCard>
      </EffortPageShell>
    </DashboardLayout>
  );
};

export default EffortManagementPage;
