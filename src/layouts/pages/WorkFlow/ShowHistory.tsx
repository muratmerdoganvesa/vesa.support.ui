import { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  Hourglass,
  MessageSquareText,
  User,
  Workflow,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import {
  ApproveItemsDto,
  ApproverStatus,
  WorkFlowItemApi,
  WorkFlowItemDtoWithApproveItems,
} from "api/generated";
import getConfiguration from "confiuration";
import { Button } from "components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "components/ui/dialog";
import { cn } from "lib/utils";
import { useAlert } from "../hooks/useAlert";
import { formatDateTime } from "../utils/utils";

interface ShowHistoryProps {
  open: boolean;
  onClose: () => void;
  approveId: string;
}

interface HistoryStep {
  nodeName: string;
  approveItem: ApproveItemsDto;
}

interface StepStatusStyle {
  label: string;
  icon: LucideIcon;
  markerClassName: string;
  badgeClassName: string;
}

const STEP_STATUS_STYLES: Record<"pending" | "approved" | "rejected", StepStatusStyle> = {
  pending: {
    label: "Beklemede",
    icon: Clock,
    markerClassName: "bg-amber-50 text-amber-600 ring-amber-200",
    badgeClassName: "bg-amber-50 text-amber-700 ring-amber-200",
  },
  approved: {
    label: "Onaylandı",
    icon: CheckCircle2,
    markerClassName: "bg-emerald-50 text-emerald-600 ring-emerald-200",
    badgeClassName: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  },
  rejected: {
    label: "Reddedildi",
    icon: XCircle,
    markerClassName: "bg-rose-50 text-rose-600 ring-rose-200",
    badgeClassName: "bg-rose-50 text-rose-700 ring-rose-200",
  },
};

const getStepStatusKey = (status?: ApproverStatus): keyof typeof STEP_STATUS_STYLES => {
  if (status === ApproverStatus.NUMBER_1) return "approved";
  if (status === ApproverStatus.NUMBER_2) return "rejected";
  return "pending";
};

const toTimestamp = (dateStr?: string | null): number => {
  if (!dateStr) return 0;
  const time = new Date(dateStr).getTime();
  return Number.isNaN(time) ? 0 : time;
};

const buildHistorySteps = (items: WorkFlowItemDtoWithApproveItems[]): HistoryStep[] =>
  items
    .flatMap((item) => {
      const approveItem = item.approveItems?.[0];
      if (!approveItem) return [];
      return [{ nodeName: item.nodeName?.trim() || "Onay Adımı", approveItem }];
    })
    .sort(
      (a, b) =>
        toTimestamp(a.approveItem.createdDate) - toTimestamp(b.approveItem.createdDate)
    );

const SummaryChip = ({
  label,
  count,
  className,
}: {
  label: string;
  count: number;
  className: string;
}) => (
  <span
    className={cn(
      "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1",
      className
    )}
  >
    {label}
    <span className="font-semibold tabular-nums">{count}</span>
  </span>
);

const InfoItem = ({
  icon: Icon,
  label,
  value,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
}) => (
  <div className="flex min-w-0 items-start gap-2">
    <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden />
    <div className="min-w-0">
      <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{label}</p>
      <p className="break-words text-sm text-slate-800">{value}</p>
    </div>
  </div>
);

const HistoryStepCard = ({
  step,
  index,
  isLast,
}: {
  step: HistoryStep;
  index: number;
  isLast: boolean;
}) => {
  const { approveItem } = step;
  const statusKey = getStepStatusKey(approveItem.approverStatus);
  const statusStyle = STEP_STATUS_STYLES[statusKey];
  const StatusIcon = statusStyle.icon;
  const isPending = statusKey === "pending";
  const note = approveItem.approvedUser_RuntimeNote?.trim();
  const manDay = approveItem.approvedUser_RuntimeNumberManDay?.trim();
  const actedBy = approveItem.approvedUser_RuntimeNameSurname?.trim();
  const approver = approveItem.approveUserNameSurname?.trim();

  return (
    <li className="relative flex gap-4">
      <div className="flex flex-col items-center">
        <span
          className={cn(
            "z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ring-4 ring-white",
            statusStyle.markerClassName
          )}
          aria-label={statusStyle.label}
        >
          <StatusIcon className="h-4 w-4" aria-hidden />
        </span>
        {!isLast && <span className="mt-1 w-px flex-1 bg-slate-200" aria-hidden />}
      </div>

      <div
        className={cn(
          "mb-4 min-w-0 flex-1 rounded-xl border bg-white p-4 shadow-xs",
          isPending ? "border-amber-200" : "border-slate-200"
        )}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Adım {index + 1}
            </p>
            <h3 className="break-words text-sm font-semibold text-slate-900">{step.nodeName}</h3>
          </div>
          <span
            className={cn(
              "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1",
              statusStyle.badgeClassName
            )}
          >
            {statusStyle.label}
          </span>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <InfoItem icon={User} label="Onaya gönderilen" value={approver || "—"} />
          <InfoItem
            icon={isPending ? Hourglass : User}
            label={isPending ? "İşlem durumu" : "İşlem yapan"}
            value={isPending ? "Henüz işlem yapılmadı" : actedBy || "—"}
          />
          <InfoItem
            icon={CalendarDays}
            label="Gönderim tarihi"
            value={
              approveItem.createdDate
                ? formatDateTime(approveItem.createdDate.toString())
                : "—"
            }
          />
          {!isPending && (
            <InfoItem
              icon={CalendarDays}
              label="İşlem tarihi"
              value={
                approveItem.updatedDate
                  ? formatDateTime(approveItem.updatedDate.toString())
                  : "—"
              }
            />
          )}
        </div>

        {(note || manDay) && (
          <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
            {manDay && (
              <span className="inline-flex items-center gap-1.5 rounded-md bg-violet-50 px-2 py-0.5 text-xs font-semibold text-violet-700 ring-1 ring-violet-200">
                Adam/Gün: <span className="tabular-nums">{manDay}</span>
              </span>
            )}
            {note && (
              <div className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2">
                <MessageSquareText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden />
                <p className="whitespace-pre-line break-words text-sm leading-relaxed text-slate-700">
                  {note}
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </li>
  );
};

const HistoryLoadingState = () => (
  <div className="space-y-4" aria-busy="true" aria-label="Onay geçmişi yükleniyor">
    {[0, 1].map((key) => (
      <div key={key} className="flex gap-4">
        <div className="h-9 w-9 shrink-0 animate-pulse rounded-full bg-slate-100" />
        <div className="h-28 flex-1 animate-pulse rounded-xl bg-slate-100" />
      </div>
    ))}
  </div>
);

const ShowHistory = ({ open, onClose, approveId }: ShowHistoryProps) => {
  const dispatchAlert = useAlert();
  const configuration = useMemo(() => getConfiguration(), []);
  const [steps, setSteps] = useState<HistoryStep[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (!approveId) {
      setSteps([]);
      return;
    }

    let cancelled = false;
    const loadHistory = async () => {
      setLoading(true);
      try {
        const api = new WorkFlowItemApi(configuration);
        const response = await api.apiWorkFlowItemGetApproveItemsWorkFlowHeadIdGet(approveId);
        if (cancelled) return;
        setSteps(buildHistorySteps(response.data ?? []));
      } catch {
        if (cancelled) return;
        setSteps([]);
        dispatchAlert({ message: "Onay geçmişi yüklenemedi.", type: "Error" });
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadHistory();
    return () => {
      cancelled = true;
    };
  }, [open, approveId]);

  const statusCounts = steps.reduce(
    (acc, step) => {
      acc[getStepStatusKey(step.approveItem.approverStatus)] += 1;
      return acc;
    },
    { pending: 0, approved: 0, rejected: 0 }
  );

  const renderBody = () => {
    if (loading) return <HistoryLoadingState />;

    if (!approveId) {
      return (
        <p className="py-12 text-center text-sm text-slate-500">
          Onay akışı bilgisi bulunamadı.
        </p>
      );
    }

    if (steps.length === 0) {
      return (
        <div className="flex flex-col items-center gap-2.5 py-12">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100">
            <Workflow className="h-6 w-6 text-slate-300" aria-hidden />
          </div>
          <p className="text-sm font-medium text-slate-500">
            Henüz onay kaydı bulunmamaktadır.
          </p>
        </div>
      );
    }

    return (
      <ol className="pt-1" aria-label="Onay adımları">
        {steps.map((step, index) => (
          <HistoryStepCard
            key={`${step.approveItem.id ?? step.nodeName}-${index}`}
            step={step}
            index={index}
            isLast={index === steps.length - 1}
          />
        ))}
      </ol>
    );
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <DialogContent className="sm:max-w-2xl gap-0 overflow-hidden rounded-2xl border-slate-200 p-0 shadow-xl">
        <DialogHeader className="border-b border-slate-100 bg-slate-50/70 px-5 pb-3.5 pt-5">
          <div className="flex items-center gap-3 pr-6">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-600 shadow-sm shadow-violet-600/20">
              <Workflow className="h-4 w-4 text-white" aria-hidden />
            </div>
            <div className="min-w-0">
              <DialogTitle className="text-base font-semibold text-slate-900">
                Onay Geçmişi
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                Talebin onay adımları ve karar kayıtları, gönderim sırasına göre
              </DialogDescription>
            </div>
          </div>

          {!loading && steps.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              <SummaryChip
                label="Toplam"
                count={steps.length}
                className="bg-white text-slate-700 ring-slate-200"
              />
              <SummaryChip
                label="Onaylandı"
                count={statusCounts.approved}
                className="bg-emerald-50 text-emerald-700 ring-emerald-200"
              />
              <SummaryChip
                label="Reddedildi"
                count={statusCounts.rejected}
                className="bg-rose-50 text-rose-700 ring-rose-200"
              />
              <SummaryChip
                label="Beklemede"
                count={statusCounts.pending}
                className="bg-amber-50 text-amber-700 ring-amber-200"
              />
            </div>
          )}
        </DialogHeader>

        <div className="max-h-[62vh] overflow-y-auto px-5 py-4">{renderBody()}</div>

        <DialogFooter className="gap-2 border-t border-slate-100 bg-slate-50/50 px-5 py-3">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            className="h-9 border-slate-200 text-slate-700"
          >
            Kapat
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default ShowHistory;
