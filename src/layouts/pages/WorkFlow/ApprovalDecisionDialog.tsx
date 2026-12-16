import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  Hash,
  Info,
  Loader2,
  ShieldCheck,
  User,
  XCircle,
} from "lucide-react";
import type { ApproveItemsDto } from "api/generated";
import { Button } from "components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "components/ui/dialog";
import { Input } from "components/ui/input";
import { Textarea } from "components/ui/textarea";
import { cn } from "lib/utils";
import {
  APPROVAL_TYPE_CONFIGS,
  getWaitingDaysToneClass,
  isManDayEnabledForApproval,
  resolveApprovalMeta,
  type ApprovalProcessKind,
} from "./approvalTypes";

export type ApprovalDecisionMode =
  | "approve"
  | "reject"
  | "bulk_approve"
  | "bulk_reject";

interface ApprovalDecisionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: ApprovalDecisionMode;
  rows: ApproveItemsDto[];
  note: string;
  onNoteChange: (value: string) => void;
  manDay: string;
  onManDayChange: (value: string) => void;
  lastManDay: number | null;
  isManDayReadOnly: boolean;
  submitting: boolean;
  onConfirm: () => void;
  onOpenDetail?: (row: ApproveItemsDto) => void;
}

const ApprovalDecisionDialog = ({
  open,
  onOpenChange,
  mode,
  rows,
  note,
  onNoteChange,
  manDay,
  onManDayChange,
  lastManDay,
  isManDayReadOnly,
  submitting,
  onConfirm,
  onOpenDetail,
}: ApprovalDecisionDialogProps) => {
  const isApprove = mode === "approve" || mode === "bulk_approve";
  const isBulk = mode === "bulk_approve" || mode === "bulk_reject";
  const singleRow = !isBulk ? rows[0] : undefined;
  const singleMeta = singleRow ? resolveApprovalMeta(singleRow) : null;

  const typeCounts = rows.reduce<Partial<Record<ApprovalProcessKind, number>>>((acc, row) => {
    const { kind } = resolveApprovalMeta(row);
    acc[kind] = (acc[kind] ?? 0) + 1;
    return acc;
  }, {});
  const distinctKinds = Object.keys(typeCounts) as ApprovalProcessKind[];
  const hasMixedTypes = isBulk && distinctKinds.length > 1;
  const hasEffortInBulk = isBulk && (typeCounts.effort ?? 0) > 0;

  const showManDayField =
    !isBulk && isApprove && Boolean(singleRow && isManDayEnabledForApproval(singleRow));

  const head = singleRow?.workFlowItem?.workflowHead ?? singleRow?.workFlowHead;
  const uniqNumber = head?.uniqNumber ?? singleRow?.uniqNumber;
  const requester = head?.createUser?.trim() || "-";
  const customerRefName = singleRow?.customerRefName?.trim() || "";
  const mspClientId = singleRow?.mspClientId?.trim() || "";
  const isMsp = singleRow?.isMsp === true;

  const titleText = isBulk
    ? isApprove
      ? `${rows.length} Kaydı Toplu Onayla`
      : `${rows.length} Kaydı Toplu Reddet`
    : isApprove
      ? "Kaydı Onayla"
      : "Kaydı Reddet";

  const handleOpenChange = (nextOpen: boolean) => {
    if (submitting) return;
    onOpenChange(nextOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg rounded-2xl border-slate-200 p-0 overflow-hidden shadow-xl">
        <DialogHeader className="px-5 pt-5 pb-3.5 border-b border-slate-100 bg-slate-50/70">
          <div className="flex items-center gap-2.5 pr-6">
            <div
              className={cn(
                "w-9 h-9 rounded-xl flex items-center justify-center shrink-0",
                isApprove
                  ? "bg-emerald-100 text-emerald-700"
                  : "bg-rose-100 text-rose-700"
              )}
            >
              {isApprove ? (
                <CheckCircle2 className="w-5 h-5" aria-hidden />
              ) : (
                <XCircle className="w-5 h-5" aria-hidden />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <DialogTitle className="text-base font-semibold text-slate-900">
                  {titleText}
                </DialogTitle>
                {singleMeta && (
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1",
                      singleMeta.config.badgeClassName
                    )}
                  >
                    <span
                      className={cn("h-1.5 w-1.5 rounded-full", singleMeta.config.dotClassName)}
                      aria-hidden
                    />
                    {singleMeta.config.label}
                  </span>
                )}
              </div>
              <DialogDescription className="text-xs text-slate-500 mt-0.5">
                {isApprove
                  ? "Onaylandıktan sonra bu adım tamamlanır ve işlem geri alınamaz."
                  : "Reddedildikten sonra süreç sonlandırılır ve işlem geri alınamaz."}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="px-5 py-4 space-y-4 max-h-[65vh] overflow-y-auto">
          {/* Single row context card */}
          {singleRow && singleMeta && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {uniqNumber != null && (
                    <span className="inline-flex items-center rounded-md bg-violet-50 px-2 py-0.5 text-xs font-mono font-semibold text-violet-700 ring-1 ring-violet-200">
                      Onay #{uniqNumber}
                    </span>
                  )}
                  {singleMeta.hasTicket && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 text-xs font-mono font-semibold text-slate-700 ring-1 ring-slate-200">
                      <Hash className="w-3 h-3 text-slate-400" aria-hidden />
                      {singleRow.ticketNumber}
                    </span>
                  )}
                  {singleMeta.stepName && (
                    <span className="inline-flex items-center rounded-md bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200">
                      {singleMeta.stepName}
                    </span>
                  )}
                </div>
                {singleMeta.waitingDays !== null && (
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1",
                      getWaitingDaysToneClass(singleMeta.waitingDays)
                    )}
                  >
                    <Clock className="w-3 h-3" aria-hidden />
                    {singleMeta.waitingDays === 0
                      ? "Bugün"
                      : `${singleMeta.waitingDays} gün`}
                  </span>
                )}
              </div>

              {singleRow.ticketTitle?.trim() && (
                <p className="text-sm font-semibold text-slate-800 leading-snug">
                  {singleRow.ticketTitle.trim()}
                </p>
              )}

              {singleMeta.detailText !== "-" && (
                <p className="text-xs text-slate-600 leading-relaxed break-words">
                  {singleMeta.detailText}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 border-t border-slate-200/70 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-slate-400" aria-hidden />
                  <span>{requester}</span>
                </span>
                {customerRefName && (
                  <span className="inline-flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-slate-400" aria-hidden />
                    <span className="font-medium text-slate-700">{customerRefName}</span>
                  </span>
                )}
              </div>
            </div>
          )}

          {/* MSP warning banner */}
          {singleRow && isMsp && (
            <div
              className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900"
              role="status"
            >
              <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0" aria-hidden />
              <span className="font-semibold">MSP Müşterisi:</span>
              {customerRefName && <span>{customerRefName}</span>}
              {mspClientId && (
                <span className="rounded bg-amber-100 px-1.5 py-0.5 font-mono font-semibold text-amber-900">
                  Client ID: {mspClientId}
                </span>
              )}
            </div>
          )}

          {/* Effort approval specific guidance */}
          {singleRow && singleMeta?.kind === "effort" && isApprove && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-2.5 text-xs text-indigo-900 flex items-start justify-between gap-3">
              <div className="flex items-start gap-2">
                <Info className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" aria-hidden />
                <p className="leading-relaxed">
                  Departman yönetici onayı tamamlanır. Fatura saatleri eksikse sistem sizi Efor
                  Bilgisi sekmesine yönlendirir.
                </p>
              </div>
              {onOpenDetail && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onOpenDetail(singleRow)}
                  className="h-7 shrink-0 gap-1 border-indigo-200 bg-white text-indigo-700 hover:bg-indigo-50 text-xs"
                >
                  <ExternalLink className="w-3 h-3" aria-hidden />
                  Efora Git
                </Button>
              )}
            </div>
          )}

          {/* Bulk breakdown */}
          {isBulk && (
            <div className="space-y-2.5">
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-2">
                <p className="text-xs font-medium text-slate-600">
                  Seçili kayıtların süreç dağılımı:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {distinctKinds.map((kind) => {
                    const cfg = APPROVAL_TYPE_CONFIGS[kind];
                    return (
                      <span
                        key={kind}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1",
                          cfg.badgeClassName
                        )}
                      >
                        <span className={cn("h-1.5 w-1.5 rounded-full", cfg.dotClassName)} />
                        {cfg.label}: {typeCounts[kind]}
                      </span>
                    );
                  })}
                </div>
              </div>

              {(hasMixedTypes || hasEffortInBulk) && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden />
                  <p className="leading-relaxed">
                    {hasMixedTypes
                      ? "Farklı süreç tiplerinden kayıtlar seçili. Her kayıt kendi onay akışına göre işlenecektir."
                      : "Seçili Efor Onayı kayıtları departman onay servisi üzerinden sırayla işlenir."}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Man/Day input only for ticket / MSP approvals */}
          {showManDayField && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="approval-man-day"
                  className="text-xs font-semibold text-slate-700"
                >
                  Adam / Gün
                </label>
                {lastManDay != null && (
                  <span className="text-[11px] text-slate-500">
                    Önceki değer: <strong className="text-slate-700">{lastManDay}</strong>
                  </span>
                )}
              </div>
              <Input
                id="approval-man-day"
                type="number"
                step="any"
                min="0"
                disabled={isManDayReadOnly || submitting}
                value={manDay}
                onChange={(e) => onManDayChange(e.target.value)}
                placeholder="Adam/Gün giriniz"
                aria-label="Adam/Gün"
                onKeyDown={(e) => {
                  if (e.key === "e" || e.key === "E" || e.key === "-" || e.key === "+") {
                    e.preventDefault();
                  }
                }}
                className="h-9 bg-white border-slate-200"
              />
              {isManDayReadOnly && (
                <p className="text-[11px] text-slate-400">
                  Bu alan yalnızca yetkili onaylayıcılar tarafından düzenlenebilir.
                </p>
              )}
            </div>
          )}

          {/* Note / Reject reason */}
          <div className="space-y-1.5">
            <label
              htmlFor="approval-decision-note"
              className="text-xs font-semibold text-slate-700"
            >
              {isApprove ? "Onay Açıklaması (Opsiyonel)" : "Red Sebebi"}
            </label>
            <Textarea
              id="approval-decision-note"
              value={note}
              onChange={(e) => onNoteChange(e.target.value)}
              disabled={submitting}
              rows={3}
              placeholder={
                isApprove
                  ? "İsterseniz onay notu ekleyebilirsiniz..."
                  : "Reddetme nedenini yazınız..."
              }
              className="resize-none bg-white border-slate-200 text-sm"
            />
          </div>
        </div>

        <DialogFooter className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/50 gap-2 sm:gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={submitting}
            onClick={() => handleOpenChange(false)}
            className="h-9 border-slate-200 text-slate-700"
          >
            Vazgeç
          </Button>
          <Button
            type="button"
            disabled={submitting}
            onClick={onConfirm}
            className={cn(
              "h-9 gap-1.5 text-white",
              isApprove
                ? "bg-emerald-600 hover:bg-emerald-700"
                : "bg-rose-600 hover:bg-rose-700"
            )}
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />}
            {isApprove
              ? isBulk
                ? `${rows.length} Kaydı Onayla`
                : "Onayla"
              : isBulk
                ? `${rows.length} Kaydı Reddet`
                : "Reddet"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default ApprovalDecisionDialog;
