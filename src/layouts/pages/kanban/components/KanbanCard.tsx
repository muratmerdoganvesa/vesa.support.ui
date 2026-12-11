import React, { useState } from "react";
import { Mail } from "lucide-react";
import { cn } from "lib/utils";
import { getDueDateStatus, formatDueDateShort, DueDateStatus } from "../utils/dueDateHelpers";
import { formatCreatedAtTiny } from "../utils/kanbanHelpers";
import { Tooltip, TooltipContent, TooltipTrigger } from "components/ui/tooltip";
import { Button } from "components/ui/button";
import {
  Dialog,
  DialogTitle,
  DialogHeader,
  DialogContent,
  DialogDescription,
  DialogFooter,
} from "components/ui/dialog";
import { useBusy } from "layouts/pages/hooks/useBusy";
import { KanbanApi } from "api/generated";
import getConfiguration from "confiuration";
import { useAlert } from "layouts/pages/hooks/useAlert";

interface KanbanCardData {
  Id?: string;
  Summary?: string;
  Description?: string;
  Type?: string;
  Priority?: string;
  Tags?: string;
  Assignee?: string;
  AssigneeId?: string;
  Status?: string;
  RankId?: string | number;
  creatorId?: string;
  creatorName?: string | null;
  createdDate?: string | null;
  projectName?: string | null;
  dueDate?: string | null;
  CanSendMail?: boolean;
}

interface KanbanCardProps {
  data: KanbanCardData;
}

const PRIORITY_LABEL: Record<string, string> = {
  Low: "Düşük",
  Normal: "Normal",
  High: "Yüksek",
  Critical: "Kritik",
  "Release Breaker": "Release Breaker",
};

const SHOW_PRIORITY_BADGE = new Set(["High", "Critical", "Release Breaker"]);

const avatarInitials = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

const dueDateClass = (status: DueDateStatus): string => {
  if (status === "overdue") return "text-red-600 font-semibold";
  if (status === "dueToday") return "text-orange-600 font-medium";
  return "text-slate-400";
};

const KanbanCard: React.FC<KanbanCardProps> = ({ data }) => {
  const dueDateStatus = getDueDateStatus({ dueDate: data.dueDate, Status: data.Status });
  const [showMailDialog, setShowMailDialog] = useState(false);
  const dispatchBusy = useBusy();
  const dispatchAlert = useAlert();

  const assigneeName = data.Assignee ?? "";
  const initials = avatarInitials(assigneeName) || "?";
  const subtitle =
    data.projectName?.trim() ||
    (data.Description ? data.Description.replace(/<[^>]+>/g, "").trim() : "") ||
    null;
  const showPriority = SHOW_PRIORITY_BADGE.has(data.Priority ?? "");
  const dueLabel = data.dueDate
    ? dueDateStatus === "overdue"
      ? `${formatDueDateShort(data.dueDate)} - gecikti`
      : formatDueDateShort(data.dueDate)
    : null;
  const createdAtTiny = formatCreatedAtTiny(data.createdDate);
  const creatorTiny = (data.creatorName ?? "").trim() || null;

  const handleMailClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    setShowMailDialog(true);
  };

  const handleMailSend = async () => {
    try {
      dispatchBusy({ isBusy: true });
      const api = new KanbanApi(getConfiguration());
      await api.apiKanbanSendTaskReminderMailTaskIdPost(data.Id);
      dispatchAlert({ message: "Hatırlatma maili başarıyla gönderildi", type: "Success" });
      dispatchBusy({ isBusy: false });
    } catch (error) {
      console.error("Error sending mail:", error);
      dispatchBusy({ isBusy: false });
      dispatchAlert({
        message: "Hatırlatma maili gönderimi sırasında bir hata oluştu",
        type: "Error",
      });
    }
    setShowMailDialog(false);
  };

  return (
    <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-shadow hover:shadow-[0_4px_12px_rgba(15,23,42,0.08)]">
      <div className="mb-1.5 flex items-start gap-2">
        <p className="min-w-0 flex-1 text-[13px] font-semibold leading-snug tracking-tight text-slate-900 line-clamp-2">
          {data.Summary}
        </p>
        <div className="flex max-w-[42%] shrink-0 flex-col items-end gap-0.5 pt-0.5">
          {creatorTiny && (
            <span
              className="max-w-full truncate text-[9px] leading-none tracking-tight text-slate-400"
              title={`Açan: ${creatorTiny}`}
            >
              {creatorTiny}
            </span>
          )}
          {createdAtTiny && (
            <time
              dateTime={data.createdDate ?? undefined}
              className="text-[9px] leading-none tabular-nums tracking-tight text-slate-400"
              title={data.createdDate ?? undefined}
            >
              {createdAtTiny}
            </time>
          )}
          {data.CanSendMail && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  onClick={handleMailClick}
                  variant="ghost"
                  className="h-5 w-5 shrink-0 p-0 text-sky-600 hover:bg-sky-50 hover:text-sky-700"
                  aria-label="Hatırlatma maili gönder"
                >
                  <Mail className="size-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="top" className="text-xs">
                Mail göndermek için tıklayınız.
              </TooltipContent>
            </Tooltip>
          )}
        </div>
      </div>

      {subtitle && (
        <p className="mb-2 line-clamp-1 text-[12px] leading-snug text-slate-500">{subtitle}</p>
      )}

      {showPriority && (
        <div className="mb-2.5">
          <span className="inline-flex items-center rounded-md border border-amber-300/80 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">
            {PRIORITY_LABEL[data.Priority ?? ""] ?? data.Priority}
          </span>
        </div>
      )}

      <div className="mt-auto flex items-center justify-between gap-2 pt-0.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <span
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[9px] font-bold text-slate-600"
            aria-hidden
          >
            {initials}
          </span>
          <span className="truncate text-[11px] font-medium text-slate-600">
            {assigneeName || "Atanmamış"}
          </span>
        </div>
        {dueLabel && (
          <span className={cn("shrink-0 text-[11px] tabular-nums", dueDateClass(dueDateStatus))}>
            {dueLabel}
          </span>
        )}
      </div>

      <Dialog open={showMailDialog} onOpenChange={setShowMailDialog}>
        <DialogContent
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          onCloseAutoFocus={(e) => e.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle>Hatırlatma Maili Gönder</DialogTitle>
          </DialogHeader>
          <DialogDescription className="space-y-2">
            <span className="block text-xs text-slate-500">
              Tamam butonuna basıldığında ilgili göreve ait atanan kişiye bir hatırlatma maili
              gönderilecektir.
            </span>
          </DialogDescription>
          <DialogFooter>
            <Button
              className="hover:cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                setShowMailDialog(false);
              }}
              variant="outline"
            >
              İptal
            </Button>
            <Button
              className="hover:cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                void handleMailSend();
              }}
              variant="default"
            >
              Gönder
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default KanbanCard;
