import { useEffect, useRef, useState } from "react";
import { format } from "date-fns";
import { tr } from "date-fns/locale";
import {
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  Pencil,
  Plus,
  Send,
  Timer,
  Trash2,
} from "lucide-react";
import { Button } from "components/ui/button";
import { Input } from "components/ui/input";
import { Switch } from "components/ui/switch";
import { Textarea } from "components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "components/ui/table";
import { cn } from "lib/utils";
import type { TicketEffortListDto } from "../../types/ticketEffort.types";
import type { TicketEffortManagementStatusDto } from "layouts/pages/effortManagement/types";
import { TicketEffortStatus } from "layouts/pages/effortManagement/types";
import { EffortStatusBadge, formatDateTime, formatManDays } from "layouts/pages/effortManagement/shared";

interface EffortListProps {
  efforts: TicketEffortListDto[];
  loading: boolean;
  isDepartmentManager?: boolean;
  canEnterInvoiceHours?: boolean;
  isEffortEnter?: boolean;
  canEnterEffort?: boolean;
  isEffortLockedInApproval?: boolean;
  canCompleteEffort?: boolean;
  isEffortComplated?: boolean;
  canApproveEffortAsManager?: boolean;
  onEffortEnterChange?: (isEffortEnter: boolean) => Promise<void>;
  onCompleteEffort?: () => Promise<void>;
  onAdd: (
    effortHours: number,
    description?: string | null,
    invoiceHours?: number | null
  ) => Promise<void>;
  onUpdate: (
    effortId: string,
    effortHours: number,
    description?: string | null,
    invoiceHours?: number | null
  ) => Promise<void>;
  onDelete: (effortId: string) => Promise<void>;
  effortSendStatus?: TicketEffortManagementStatusDto | null;
  onSendToEffortManager?: () => Promise<void>;
}

const formatHours = (value: number | null | undefined): string => {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "—";
  return Number(value).toFixed(2);
};

const InlineInvoiceInput = ({
  effort,
  onSave,
}: {
  effort: TicketEffortListDto;
  onSave: (effort: TicketEffortListDto, invoiceHours: number) => Promise<void>;
}) => {
  const initialValue =
    effort.invoiceHours === null || effort.invoiceHours === undefined
      ? ""
      : String(effort.invoiceHours);
  const [value, setValue] = useState(initialValue);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setValue(initialValue);
  }, [initialValue]);

  const commit = async () => {
    if (saving) return;
    const trimmed = value.trim();
    if (trimmed === initialValue) return;
    if (trimmed === "") {
      setValue(initialValue);
      return;
    }
    const parsed = Number(trimmed.replace(",", "."));
    if (Number.isNaN(parsed) || parsed < 0) {
      setValue(initialValue);
      return;
    }
    try {
      setSaving(true);
      await onSave(effort, parsed);
    } finally {
      setSaving(false);
    }
  };

  const isMissing = initialValue === "";

  return (
    <div className="flex items-center gap-1.5">
      <Input
        type="number"
        min="0"
        step="0.25"
        inputMode="decimal"
        value={value}
        disabled={saving}
        placeholder="Eksik"
        aria-label={`${effort.userAppName || "Kayıt"} fatura saati`}
        onChange={(event) => setValue(event.target.value)}
        onBlur={() => void commit()}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            void commit();
          }
          if (event.key === "Escape") {
            setValue(initialValue);
            event.currentTarget.blur();
          }
        }}
        className={cn(
          "h-8 w-24 rounded-lg px-2 text-sm font-semibold tabular-nums",
          isMissing
            ? "border-rose-300 bg-rose-50/60 placeholder:text-rose-400 focus-visible:border-rose-400"
            : "border-slate-200 bg-white"
        )}
      />
      {saving && <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-slate-400" />}
    </div>
  );
};

const EffortList = ({
  efforts,
  loading,
  isDepartmentManager = false,
  canEnterInvoiceHours = false,
  isEffortEnter = false,
  canEnterEffort = false,
  isEffortLockedInApproval = false,
  canCompleteEffort = false,
  isEffortComplated = false,
  canApproveEffortAsManager = false,
  onEffortEnterChange,
  onCompleteEffort,
  onAdd,
  onUpdate,
  onDelete,
  effortSendStatus = null,
  onSendToEffortManager,
}: EffortListProps) => {
  const [hours, setHours] = useState("");
  const [invoiceHours, setInvoiceHours] = useState("");
  const [description, setDescription] = useState("");
  const [hoursError, setHoursError] = useState("");
  const [invoiceHoursError, setInvoiceHoursError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [effortEnterSaving, setEffortEnterSaving] = useState(false);
  const [completingEffort, setCompletingEffort] = useState(false);
  const [sendingToManager, setSendingToManager] = useState(false);
  const [sendError, setSendError] = useState("");
  const completingEffortRef = useRef(false);
  const sendingToManagerRef = useRef(false);
  const hoursRef = useRef<HTMLInputElement>(null);
  const invoiceHoursRef = useRef<HTMLInputElement>(null);

  const [editOpen, setEditOpen] = useState(false);
  const [editingEffort, setEditingEffort] = useState<TicketEffortListDto | null>(null);
  const [editHours, setEditHours] = useState("");
  const [editInvoiceHours, setEditInvoiceHours] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editHoursError, setEditHoursError] = useState("");
  const [editInvoiceError, setEditInvoiceError] = useState("");
  const [isUpdating, setIsUpdating] = useState(false);
  const editHoursRef = useRef<HTMLInputElement>(null);
  const editInvoiceRef = useRef<HTMLInputElement>(null);

  const totalHours = efforts.reduce((sum, effort) => sum + (Number(effort.effortHours) || 0), 0);
  const totalInvoiceHours = efforts.reduce(
    (sum, effort) => sum + (Number(effort.invoiceHours) || 0),
    0
  );

  // Fatura yalnızca canEnterInvoiceHours veya alt çalışan satırı / onay bekleyen yönetici görünümünde.
  // Efor onaycısı dolu departman yöneticisi yalnızca fiili girer → liste de fatura göstermez / zorunlu tutmaz.
  const requireOwnInvoiceHours = canEnterInvoiceHours;
  const hasSubordinateEffortRows = efforts.some((effort) => !effort.isOwn);
  const showInvoiceColumn =
    canEnterInvoiceHours ||
    (isDepartmentManager && (hasSubordinateEffortRows || canApproveEffortAsManager));
  const showPersonColumn =
    isDepartmentManager && (hasSubordinateEffortRows || canApproveEffortAsManager);
  /** Yalnızca fiili saat giren efor istenen kişi (departman yöneticisi olsa bile). */
  const isFiiliOnlyAssignee =
    !canEnterInvoiceHours && !hasSubordinateEffortRows && !canApproveEffortAsManager;
  const isAssigneeDepartmentManager = canEnterInvoiceHours && !isDepartmentManager;
  const effortsRequiringInvoice = showInvoiceColumn
    ? requireOwnInvoiceHours
      ? efforts
      : efforts.filter((effort) => !effort.isOwn)
    : [];

  const isReturnedForEdit = effortSendStatus?.status === TicketEffortStatus.ReturnedToDepartment;
  const isCustomerApproved = effortSendStatus?.status === TicketEffortStatus.CustomerApproved;
  const isProcessLocked =
    isEffortLockedInApproval || (Boolean(effortSendStatus?.exists) && !isReturnedForEdit);
  // Fiili-only modda tamamlayınca kilitlenir; yönetici alt satır görünümünde kilitlenmez.
  const isEffortLocked =
    isProcessLocked ||
    (isFiiliOnlyAssignee ? isEffortComplated : !isDepartmentManager && isEffortComplated);

  const canEditEffort = (effort: TicketEffortListDto) => {
    if (isEffortLocked) return false;
    if (isDepartmentManager) return true;
    return Boolean(canEnterEffort && effort.isOwn);
  };

  const canEditActualHours = (effort: TicketEffortListDto) => {
    if (isEffortLocked) return false;
    if (!effort.isOwn) return false;
    if (isDepartmentManager) return true;
    return Boolean(canEnterEffort);
  };

  const canDeleteEffort = (effort: TicketEffortListDto) => {
    if (isEffortLocked) return false;
    if (isDepartmentManager) return true;
    if (!isEffortEnter) return false;
    return Boolean(canEnterEffort && effort.isOwn);
  };

  const showEffortForm = !isEffortLocked && (isDepartmentManager || canEnterEffort);
  const editingLocksActualHours = Boolean(editingEffort) && !canEditActualHours(editingEffort!);
  const editingRequiresInvoice = Boolean(
    editingEffort &&
      (editingEffort.isOwn
        ? requireOwnInvoiceHours
        : showInvoiceColumn && !editingEffort.isOwn)
  );

  useEffect(() => {
    if (!editOpen || !editingEffort) return;
    setEditHours(String(editingEffort.effortHours ?? ""));
    setEditInvoiceHours(
      editingEffort.invoiceHours === null || editingEffort.invoiceHours === undefined
        ? ""
        : String(editingEffort.invoiceHours)
    );
    setEditDescription(editingEffort.description ?? "");
    setEditHoursError("");
    setEditInvoiceError("");
  }, [editOpen, editingEffort]);

  const rejectedByCustomer = isReturnedForEdit && Boolean(effortSendStatus?.customerApprovedByUserName);

  const isInvoiceHoursMissing = (effort: TicketEffortListDto) =>
    effort.invoiceHours === null ||
    effort.invoiceHours === undefined ||
    Number.isNaN(Number(effort.invoiceHours));

  const rowNeedsInvoice = (effort: TicketEffortListDto) =>
    effort.isOwn ? requireOwnInvoiceHours : showInvoiceColumn && !effort.isOwn;

  const missingInvoiceCount = effortsRequiringInvoice.filter(isInvoiceHoursMissing).length;
  const hasMissingInvoiceHours = missingInvoiceCount > 0;
  const isManagerWorkflowApprove = canApproveEffortAsManager;
  const canSendToEffortManager =
    Boolean(onSendToEffortManager) &&
    !sendingToManager &&
    efforts.length > 0 &&
    !hasMissingInvoiceHours &&
    (isManagerWorkflowApprove || (!isEffortEnter && (!effortSendStatus?.exists || isReturnedForEdit)));

  const handleSendToEffortManager = async () => {
    if (!onSendToEffortManager || sendingToManager || sendingToManagerRef.current) return;
    if (!isManagerWorkflowApprove && isEffortEnter) return;
    if (!isManagerWorkflowApprove && effortSendStatus?.exists && !isReturnedForEdit) return;

    if (efforts.length === 0) {
      setSendError("Efor onayına göndermek için en az bir efor kaydı olmalıdır.");
      return;
    }

    if (hasMissingInvoiceHours) {
      setSendError("Göndermeden önce eksik fatura saatlerini doldurun.");
      return;
    }

    try {
      setSendError("");
      sendingToManagerRef.current = true;
      setSendingToManager(true);
      await onSendToEffortManager();
    } finally {
      sendingToManagerRef.current = false;
      setSendingToManager(false);
    }
  };

  const handleToggleEffortEnter = async (next: boolean) => {
    if (!onEffortEnterChange || effortEnterSaving || isProcessLocked) return;
    try {
      setEffortEnterSaving(true);
      await onEffortEnterChange(next);
    } finally {
      setEffortEnterSaving(false);
    }
  };

  const showCompleteEffortPanel = Boolean(canCompleteEffort || isEffortComplated);

  const handleCompleteEffort = async () => {
    if (!onCompleteEffort || completingEffort || completingEffortRef.current || isEffortComplated) return;

    // Fatura alanı görünüyorsa (requireOwnInvoiceHours) kendi kayıtlarında zorunlu;
    // alan yoksa onaya gönderirken fatura saati aranmaz.
    if (requireOwnInvoiceHours) {
      const ownMissingInvoice = efforts.some(
        (effort) => effort.isOwn && isInvoiceHoursMissing(effort)
      );
      if (ownMissingInvoice) {
        setSendError("Eforu tamamlamadan önce kendi kayıtlarınızın fatura saatini doldurun.");
        return;
      }
    }

    try {
      setSendError("");
      completingEffortRef.current = true;
      setCompletingEffort(true);
      await onCompleteEffort();
    } finally {
      completingEffortRef.current = false;
      setCompletingEffort(false);
    }
  };

  const handleAdd = async () => {
    if (!showEffortForm) return;
    const parsed = Number(hours.replace(",", "."));
    if (!hours.trim() || Number.isNaN(parsed) || parsed <= 0) {
      setHoursError("Geçerli bir fiili saat giriniz.");
      hoursRef.current?.focus();
      return;
    }

    let parsedInvoice: number | undefined;
    if (requireOwnInvoiceHours) {
      parsedInvoice = Number(invoiceHours.replace(",", "."));
      if (!invoiceHours.trim() || Number.isNaN(parsedInvoice) || parsedInvoice < 0) {
        setInvoiceHoursError("Fatura saati 0 veya daha büyük olmalıdır.");
        invoiceHoursRef.current?.focus();
        return;
      }
    }

    try {
      setIsSaving(true);
      setHoursError("");
      setInvoiceHoursError("");
      await onAdd(parsed, description.trim() || null, parsedInvoice);
      setHours("");
      setInvoiceHours("");
      setDescription("");
    } finally {
      setIsSaving(false);
    }
  };

  const handleInlineInvoiceSave = async (effort: TicketEffortListDto, nextInvoiceHours: number) => {
    if (!effort.id) return;
    const actualHours = Number(effort.effortHours);
    if (Number.isNaN(actualHours) || actualHours <= 0) return;
    await onUpdate(effort.id, actualHours, effort.description ?? null, nextInvoiceHours);
  };

  const handleOpenEdit = (effort: TicketEffortListDto) => {
    if (!canEditEffort(effort) || !effort.id) return;
    setEditingEffort(effort);
    setEditOpen(true);
  };

  const handleCloseEdit = () => {
    if (isUpdating) return;
    setEditOpen(false);
    setEditingEffort(null);
    setEditHoursError("");
    setEditInvoiceError("");
  };

  const handleUpdate = async () => {
    if (!editingEffort?.id) return;

    const allowActualHoursEdit = canEditActualHours(editingEffort);
    const parsed = allowActualHoursEdit
      ? Number(editHours.replace(",", "."))
      : Number(editingEffort.effortHours);

    if (allowActualHoursEdit && (!editHours.trim() || Number.isNaN(parsed) || parsed <= 0)) {
      setEditHoursError("Geçerli bir fiili saat giriniz.");
      editHoursRef.current?.focus();
      return;
    }

    if (!allowActualHoursEdit && (Number.isNaN(parsed) || parsed <= 0)) {
      setEditHoursError("Fiili saat kaydı geçersiz.");
      return;
    }

    let nextInvoiceHours: number | undefined;
    if (editingRequiresInvoice) {
      const parsedInvoice = Number(editInvoiceHours.replace(",", "."));
      if (!editInvoiceHours.trim() || Number.isNaN(parsedInvoice) || parsedInvoice < 0) {
        setEditInvoiceError("Fatura saati 0 veya daha büyük olmalıdır.");
        editInvoiceRef.current?.focus();
        return;
      }
      nextInvoiceHours = parsedInvoice;
    }

    try {
      setIsUpdating(true);
      setEditHoursError("");
      setEditInvoiceError("");
      await onUpdate(editingEffort.id, parsed, editDescription.trim() || null, nextInvoiceHours);
      setEditOpen(false);
      setEditingEffort(null);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleDelete = async (effortId: string) => {
    try {
      setDeletingId(effortId);
      await onDelete(effortId);
    } finally {
      setDeletingId(null);
    }
  };

  const handleHoursKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      void handleAdd();
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin" />
        Efor kayıtları yükleniyor...
      </div>
    );
  }

  const managerTitle = rejectedByCustomer
    ? "Müşteri reddetti · Düzeltme bekleniyor"
    : isReturnedForEdit
      ? "Düzeltme için geri döndü"
      : isManagerWorkflowApprove
        ? "Ekip eforlarını onaylayın"
        : isEffortEnter
          ? "Efor girişi açık"
          : "Efor onaya gönderilebilir";

  const managerHint = isManagerWorkflowApprove
    ? hasMissingInvoiceHours
      ? `${missingInvoiceCount} kayıtta fatura saati eksik. Tablodan doğrudan doldurup onaylayabilirsiniz.`
      : "Fatura saatlerini kontrol edip onayı tamamlayın."
    : isEffortEnter
      ? "Ekip efor girişini bitirince anahtarı kapatıp onaya gönderebilirsiniz."
      : hasMissingInvoiceHours
        ? `${missingInvoiceCount} kayıtta fatura saati eksik. Tablodan doğrudan doldurun.`
        : "Fatura saatleri tamam. Eforu proje yönetimine gönderebilirsiniz.";

  return (
    <div className="flex flex-col gap-4">
      {/* Tek üst durum ve aksiyon şeridi */}
      {isCustomerApproved ? (
        <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-4">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-emerald-900">Efor onaylandı</p>
            <p className="mt-0.5 text-xs text-emerald-800">
              {effortSendStatus?.customerApprovedByUserName || "Onaylayan"}
              {effortSendStatus?.customerApprovedAt
                ? ` · ${formatDateTime(effortSendStatus.customerApprovedAt)}`
                : ""}
            </p>
            <p className="mt-1 text-xs text-emerald-700">
              Onay tamamlandığı için efor kayıtları kilitlidir.
            </p>
          </div>
        </div>
      ) : isProcessLocked ? (
        <div className="flex items-start justify-between gap-3 rounded-2xl border border-sky-200 bg-sky-50 px-5 py-4">
          <div className="flex items-start gap-3">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" aria-hidden />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-sky-900">Efor onay sürecinde</p>
              <p className="mt-0.5 text-xs text-sky-800">
                {effortSendStatus?.sentByUserName ? `Gönderen: ${effortSendStatus.sentByUserName}` : ""}
                {effortSendStatus?.sentAt ? ` · ${formatDateTime(effortSendStatus.sentAt)}` : ""}
              </p>
              <p className="mt-1 text-xs text-sky-700">
                Süreç tamamlanana veya departmana geri dönene kadar kayıtlar değiştirilemez.
              </p>
            </div>
          </div>
          {effortSendStatus?.exists && (
            <EffortStatusBadge status={effortSendStatus.status} label={effortSendStatus.statusText} />
          )}
        </div>
      ) : (
        <>
          {/* Efor istenen kişi (departman yöneticisi olsa bile efor onaycısı doluysa) normal tamamlar. */}
          {showCompleteEffortPanel && (
            <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white px-5 py-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900">
                  {isEffortComplated ? "Eforunuz tamamlandı" : "Efor girişinizi tamamlayın"}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {isEffortComplated
                    ? isAssigneeDepartmentManager
                      ? "Kayıtlarınız kilitlendi. Bekleyen başka giriş yoksa proje yönetimine iletilecek."
                      : "Kayıtlarınız kilitlendi ve departmanınızın onayına sunuldu."
                    : requireOwnInvoiceHours
                      ? "Saatleri ve açıklamayı girdikten sonra tamamlayın."
                      : "Fiili saati ve açıklamayı girdikten sonra tamamlayın; eforunuz efor onaycınızın onayına gider. Fatura saati zorunlu değildir."}
                </p>
                {sendError && (isFiiliOnlyAssignee || !isDepartmentManager) && (
                  <p className="mt-1.5 text-xs font-medium text-rose-600" role="alert">
                    {sendError}
                  </p>
                )}
              </div>
              {isEffortComplated ? (
                <span className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-emerald-50 px-4 text-sm font-semibold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" />
                  Tamamlandı
                </span>
              ) : (
                <Button
                  type="button"
                  onClick={() => void handleCompleteEffort()}
                  disabled={completingEffort || !onCompleteEffort}
                  aria-label="Eforu tamamla"
                  className="h-10 shrink-0 rounded-xl bg-emerald-600 px-5 text-white hover:bg-emerald-700"
                >
                  {completingEffort ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                  Eforu Tamamla
                </Button>
              )}
            </div>
          )}

          {/* Fiili-only: yönetici paneli gizlenir; efor onaycısına Tamamla ile gider. */}
          {isDepartmentManager && !isFiiliOnlyAssignee && (
            <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white px-5 py-4 shadow-sm">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">{managerTitle}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{managerHint}</p>
                  {isReturnedForEdit && effortSendStatus?.returnNote && (
                    <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-800">
                      <strong>
                        {rejectedByCustomer
                          ? effortSendStatus.customerApprovedByUserName
                          : effortSendStatus.effortManagerUserName || "Not"}
                        :
                      </strong>{" "}
                      {effortSendStatus.returnNote}
                    </p>
                  )}
                  {sendError && (
                    <p className="mt-1.5 text-xs font-medium text-rose-600" role="alert">
                      {sendError}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                    <span className="text-xs font-medium text-slate-600">Efor girişi</span>
                    <span
                      className={cn(
                        "text-xs font-semibold",
                        isEffortEnter ? "text-emerald-600" : "text-slate-400"
                      )}
                    >
                      {isEffortEnter ? "Açık" : "Kapalı"}
                    </span>
                    <Switch
                      checked={isEffortEnter}
                      disabled={effortEnterSaving || !onEffortEnterChange}
                      onCheckedChange={(checked) => void handleToggleEffortEnter(checked)}
                      aria-label="Efor girilebilir durumunu değiştir"
                    />
                    {effortEnterSaving && <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />}
                  </div>

                  <Button
                    type="button"
                    onClick={() => void handleSendToEffortManager()}
                    disabled={!canSendToEffortManager}
                    aria-label={
                      isReturnedForEdit
                        ? "Eforu tekrar onaya gönder"
                        : isManagerWorkflowApprove
                          ? "Efor onayını tamamla"
                          : "Efor onayına gönder"
                    }
                    className="h-10 shrink-0 rounded-xl bg-[#3e5d8f] px-5 text-white hover:bg-[#324d7a]"
                  >
                    {sendingToManager ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    {isReturnedForEdit
                      ? "Tekrar gönder"
                      : isManagerWorkflowApprove
                        ? "Onayı Tamamla"
                        : "Efor Onayına Gönder"}
                  </Button>
                </div>
              </div>
            </div>
          )}

          {!showCompleteEffortPanel && !(isDepartmentManager && !isFiiliOnlyAssignee) && !canEnterEffort ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3 text-sm text-amber-900">
              Efor girişi kapalı. Mevcut kayıtları görüntüleyebilirsiniz; ekleme veya değişiklik yapılamaz.
            </div>
          ) : null}
        </>
      )}

      {/* Efor Ekleme Formu */}
      {showEffortForm && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
          <div
            className={cn(
              "grid grid-cols-1 items-end gap-3",
              requireOwnInvoiceHours
                ? "sm:grid-cols-[120px_120px_1fr_auto]"
                : "sm:grid-cols-[120px_1fr_auto]"
            )}
          >
            <div className="flex flex-col gap-1">
              <label htmlFor="effort-hours" className="text-xs font-semibold text-slate-600">
                Fiili saat <span className="text-rose-500">*</span>
              </label>
              <Input
                id="effort-hours"
                ref={hoursRef}
                type="number"
                min="0.25"
                step="0.25"
                inputMode="decimal"
                value={hours}
                onChange={(event) => {
                  setHours(event.target.value);
                  if (hoursError) setHoursError("");
                }}
                onKeyDown={handleHoursKeyDown}
                placeholder="örn. 4"
                aria-label="Fiili saat"
                className="h-10 rounded-xl border-slate-200"
              />
            </div>

            {requireOwnInvoiceHours && (
              <div className="flex flex-col gap-1">
                <label htmlFor="effort-invoice-hours" className="text-xs font-semibold text-slate-600">
                  Fatura saati <span className="text-rose-500">*</span>
                </label>
                <Input
                  id="effort-invoice-hours"
                  ref={invoiceHoursRef}
                  type="number"
                  min="0"
                  step="0.25"
                  inputMode="decimal"
                  value={invoiceHours}
                  onChange={(event) => {
                    setInvoiceHours(event.target.value);
                    if (invoiceHoursError) setInvoiceHoursError("");
                  }}
                  onKeyDown={handleHoursKeyDown}
                  placeholder="örn. 8"
                  aria-label="Fatura saati"
                  className="h-10 rounded-xl border-slate-200"
                />
              </div>
            )}

            <div className="flex flex-col gap-1">
              <label htmlFor="effort-description" className="text-xs font-semibold text-slate-600">
                Yapılan iş açıklaması
              </label>
              <Textarea
                id="effort-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Kısa açıklama"
                aria-label="Efor açıklaması"
                rows={1}
                className="min-h-10 resize-none rounded-xl border-slate-200 py-2.5"
              />
            </div>

            <Button
              type="button"
              onClick={() => void handleAdd()}
              disabled={isSaving}
              aria-label="Efor ekle"
              className="h-10 rounded-xl bg-[#3e5d8f] px-5 text-white hover:bg-[#324d7a]"
            >
              {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Ekle
            </Button>
          </div>

          {hoursError && <p className="mt-2 text-xs text-rose-600">{hoursError}</p>}
          {invoiceHoursError && <p className="mt-1 text-xs text-rose-600">{invoiceHoursError}</p>}
        </div>
      )}

      {/* Özet Çubuğu */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Efor Kayıtları
          </span>
          <span className="inline-flex min-w-[22px] items-center justify-center rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
            {efforts.length}
          </span>
          {hasMissingInvoiceHours && !isEffortLocked && (
            <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-600">
              {missingInvoiceCount} eksik fatura saati
            </span>
          )}
        </div>

        {efforts.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden />
              {showInvoiceColumn ? "Fiili" : "Toplam"}:{" "}
              <strong className="tabular-nums text-slate-800">{totalHours.toFixed(2)} saat</strong>
            </span>
            {showInvoiceColumn && (
              <>
                <span className="text-slate-300">·</span>
                <span>
                  Fatura: <strong className="tabular-nums text-slate-800">{totalInvoiceHours.toFixed(2)} saat</strong>
                </span>
                <span className="text-slate-300">·</span>
                <span>
                  Adam gün: <strong className="tabular-nums text-[#3e5d8f]">{formatManDays(totalInvoiceHours)}</strong>
                </span>
              </>
            )}
          </div>
        )}
      </div>

      {/* Tablo */}
      {efforts.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-200 py-10 text-center">
          <Timer className="h-7 w-7 text-slate-300" aria-hidden />
          <p className="text-sm text-slate-500">Henüz efor kaydı yok.</p>
          {showEffortForm && (
            <p className="text-xs text-slate-400">Yukarıdaki formdan yeni efor ekleyebilirsiniz.</p>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-sm">
          <Table className={showInvoiceColumn || showPersonColumn ? "min-w-[760px]" : "min-w-[520px]"}>
            <TableHeader>
              <TableRow className="border-slate-100 bg-slate-50/80 hover:bg-slate-50/80">
                {showPersonColumn && (
                  <TableHead className="px-3.5 py-2.5 text-xs font-semibold text-slate-500">
                    Personel
                  </TableHead>
                )}
                <TableHead className="w-[100px] px-3.5 py-2.5 text-xs font-semibold text-slate-500">
                  {showInvoiceColumn ? "Fiili saat" : "Efor (saat)"}
                </TableHead>
                {showInvoiceColumn && (
                  <TableHead className="w-[140px] px-3.5 py-2.5 text-xs font-semibold text-slate-500">
                    Fatura saati
                  </TableHead>
                )}
                {showInvoiceColumn && (
                  <TableHead className="w-[90px] px-3.5 py-2.5 text-right text-xs font-semibold text-slate-500">
                    Adam gün
                  </TableHead>
                )}
                <TableHead className="px-3.5 py-2.5 text-xs font-semibold text-slate-500">
                  Açıklama
                </TableHead>
                <TableHead className="w-[140px] px-3.5 py-2.5 text-xs font-semibold text-slate-500">
                  Tarih
                </TableHead>
                <TableHead className="w-[88px] px-3.5 py-2.5 text-right text-xs font-semibold text-slate-500">
                  İşlem
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {efforts.map((effort) => {
                const canEdit = canEditEffort(effort);
                const canDelete = canDeleteEffort(effort);
                const canInlineInvoice = canEdit && rowNeedsInvoice(effort) && Boolean(effort.id);
                const created = effort.createdDate
                  ? format(new Date(effort.createdDate), "dd MMM yyyy HH:mm", { locale: tr })
                  : "—";

                return (
                  <TableRow key={effort.id} className="border-slate-100 hover:bg-slate-50/60">
                    {showPersonColumn && (
                      <TableCell className="px-3.5 py-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="truncate text-sm font-medium text-slate-800">
                            {effort.userAppName || "—"}
                          </span>
                          {effort.isOwn && (
                            <span className="shrink-0 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                              Sizin
                            </span>
                          )}
                        </div>
                      </TableCell>
                    )}
                    <TableCell className="px-3.5 py-2 text-sm font-semibold tabular-nums text-slate-800">
                      {formatHours(effort.effortHours)}
                    </TableCell>
                    {showInvoiceColumn && (
                      <TableCell className="px-3.5 py-2">
                        {canInlineInvoice ? (
                          <InlineInvoiceInput effort={effort} onSave={handleInlineInvoiceSave} />
                        ) : rowNeedsInvoice(effort) && isInvoiceHoursMissing(effort) ? (
                          <span className="inline-flex items-center rounded-md bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-600">
                            Eksik
                          </span>
                        ) : (
                          <span className="text-sm font-semibold tabular-nums text-slate-800">
                            {formatHours(effort.invoiceHours)}
                          </span>
                        )}
                      </TableCell>
                    )}
                    {showInvoiceColumn && (
                      <TableCell className="px-3.5 py-2 text-right text-sm font-semibold tabular-nums text-[#3e5d8f]">
                        {isInvoiceHoursMissing(effort) ? "—" : formatManDays(effort.invoiceHours)}
                      </TableCell>
                    )}
                    <TableCell className="max-w-[320px] px-3.5 py-2">
                      {effort.description ? (
                        <p className="line-clamp-2 whitespace-pre-wrap break-words text-sm text-slate-600">
                          {effort.description}
                        </p>
                      ) : (
                        <span className="text-xs italic text-slate-300">Açıklama yok</span>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap px-3.5 py-2 text-xs text-slate-500">
                      {created}
                    </TableCell>
                    <TableCell className="px-3.5 py-2">
                      {canEdit || canDelete ? (
                        <div className="flex items-center justify-end gap-1">
                          {canEdit && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => handleOpenEdit(effort)}
                              aria-label="Efor kaydını güncelle"
                              className="h-8 w-8 rounded-lg p-0 text-slate-400 hover:bg-[#3e5d8f]/10 hover:text-[#3e5d8f]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          {canDelete && effort.id && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={deletingId === effort.id}
                              onClick={() => void handleDelete(effort.id!)}
                              aria-label="Efor kaydını sil"
                              className="h-8 w-8 rounded-lg p-0 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            >
                              {deletingId === effort.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="h-3.5 w-3.5" />
                              )}
                            </Button>
                          )}
                        </div>
                      ) : (
                        <span className="block text-right text-xs text-slate-300">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Düzenleme Modalı */}
      <Dialog
        open={editOpen}
        onOpenChange={(open) => {
          if (!open) handleCloseEdit();
          else setEditOpen(true);
        }}
      >
        <DialogContent className="rounded-2xl sm:max-w-md" aria-describedby="effort-edit-desc">
          <DialogHeader>
            <DialogTitle>Efor Güncelle</DialogTitle>
            <DialogDescription id="effort-edit-desc">
              {editingLocksActualHours
                ? "Fiili saat yalnızca giren kişi tarafından değiştirilebilir. Fatura saati ve açıklamayı güncelleyebilirsiniz."
                : editingRequiresInvoice
                  ? "Fiili saat, fatura saati ve açıklamayı güncelleyin."
                  : editingEffort?.userAppName
                    ? `${editingEffort.userAppName} kaydını düzenliyorsunuz.`
                    : "Fiili saat ve açıklamayı güncelleyin."}
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-3.5 py-1">
            <div className="flex flex-col gap-1">
              <label htmlFor="edit-effort-hours" className="text-xs font-semibold text-slate-600">
                Fiili saat <span className="text-rose-500">*</span>
              </label>
              <Input
                id="edit-effort-hours"
                ref={editHoursRef}
                type="number"
                min="0.25"
                step="0.25"
                inputMode="decimal"
                value={editHours}
                disabled={editingLocksActualHours}
                readOnly={editingLocksActualHours}
                onChange={(event) => {
                  if (editingLocksActualHours) return;
                  setEditHours(event.target.value);
                  if (editHoursError) setEditHoursError("");
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void handleUpdate();
                  }
                }}
                aria-label={editingLocksActualHours ? "Fiili saat salt okunur" : "Güncellenecek fiili saat"}
                className={cn(
                  "h-10 rounded-xl border-slate-200",
                  editingLocksActualHours && "cursor-not-allowed bg-slate-50 text-slate-500"
                )}
              />
              {editHoursError && <p className="text-xs text-rose-600">{editHoursError}</p>}
            </div>

            {editingRequiresInvoice && (
              <div className="flex flex-col gap-1">
                <label htmlFor="edit-invoice-hours" className="text-xs font-semibold text-slate-600">
                  Fatura saati <span className="text-rose-500">*</span>
                </label>
                <Input
                  id="edit-invoice-hours"
                  ref={editInvoiceRef}
                  type="number"
                  min="0"
                  step="0.25"
                  inputMode="decimal"
                  value={editInvoiceHours}
                  onChange={(event) => {
                    setEditInvoiceHours(event.target.value);
                    if (editInvoiceError) setEditInvoiceError("");
                  }}
                  aria-label="Fatura saati"
                  placeholder="0 olabilir"
                  className="h-10 rounded-xl border-slate-200"
                />
                {editInvoiceError && <p className="text-xs text-rose-600">{editInvoiceError}</p>}
              </div>
            )}

            <div className="flex flex-col gap-1">
              <label htmlFor="edit-effort-description" className="text-xs font-semibold text-slate-600">
                Açıklama
              </label>
              <Textarea
                id="edit-effort-description"
                value={editDescription}
                onChange={(event) => setEditDescription(event.target.value)}
                placeholder="Yapılan işin kısa açıklaması"
                aria-label="Güncellenecek efor açıklaması"
                rows={4}
                className="resize-none rounded-xl border-slate-200"
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={handleCloseEdit} disabled={isUpdating} className="rounded-xl">
              İptal
            </Button>
            <Button
              type="button"
              onClick={() => void handleUpdate()}
              disabled={isUpdating}
              className="rounded-xl bg-[#3e5d8f] text-white hover:bg-[#324d7a]"
            >
              {isUpdating ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Kaydediliyor
                </>
              ) : (
                "Kaydet"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default EffortList;
