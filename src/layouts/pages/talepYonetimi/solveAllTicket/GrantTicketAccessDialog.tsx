import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Loader2,
  Lock,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import ReactQuill from "react-quill";
import "react-quill/dist/quill.snow.css";
import "../createTicket/index.css";

import { TicketApi, UserApi } from "api/generated";
import getConfiguration from "confiuration";
import { axiosInstance } from "utils/axiosInstance";
import { cn } from "lib/utils";
import { useAlert } from "layouts/pages/hooks/useAlert";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "components/ui/collapsible";
import { Switch } from "components/ui/switch";
import { readEffortApiError, setTicketEffortEnter } from "../createTicket/api/ticketEffortApi";
import { fetchEffortManagementByTicket } from "layouts/pages/effortManagement/api";
import {
  TicketEffortStatus,
  type TicketEffortManagementStatusDto,
} from "layouts/pages/effortManagement/types";
import { EffortStatusBadge, formatDateTime } from "layouts/pages/effortManagement/shared";

export interface GrantTicketAccessTicket {
  id: string;
  ticketNumber?: number | string | null;
  title?: string | null;
  status?: number | null;
  statusText?: string | null;
  ticketAssigneText?: string | null;
  isEffortEnter?: boolean;
}

interface AssignUser {
  id: string;
  firstName?: string | null;
  lastName?: string | null;
  userName?: string | null;
  userAppName?: string | null;
  email?: string | null;
}

interface AccessListItem {
  id: string;
  userAppId: string;
  name: string;
  isPrimary: boolean;
  isActive: boolean;
  isEffort?: boolean;
  isEffortComplated?: boolean;
  /** null: onay başlamadı; false: yönetici onayında beklemede; true: yönetici onayladı */
  isManagerApproved?: boolean | null;
}

type AccessListApiItem = AccessListItem & {
  UserAppId?: string;
  IsPrimary?: boolean;
  Name?: string;
  Id?: string;
};

const normalizeAccessListItem = (raw: AccessListApiItem): AccessListItem => ({
  id: String(raw.id ?? raw.Id ?? ""),
  userAppId: String(raw.userAppId ?? raw.UserAppId ?? ""),
  name: String(raw.name ?? raw.Name ?? ""),
  isPrimary: Boolean(raw.isPrimary ?? raw.IsPrimary),
  isActive: Boolean(raw.isActive),
  isEffort: raw.isEffort,
  isEffortComplated: raw.isEffortComplated,
  isManagerApproved: raw.isManagerApproved,
});

const getAccessItemStatus = (item: AccessListItem): { label: string; className: string; done: boolean } => {
  if (item.isManagerApproved === true) {
    return { label: "Onaylandı", className: "bg-emerald-50 text-emerald-700 ring-emerald-200", done: true };
  }
  if (item.isManagerApproved === false) {
    return { label: "Yönetici onayında", className: "bg-violet-50 text-violet-700 ring-violet-200", done: true };
  }
  if (item.isEffortComplated) {
    return { label: "Efor girildi", className: "bg-sky-50 text-sky-700 ring-sky-200", done: true };
  }
  return { label: "Bekliyor", className: "bg-amber-50 text-amber-700 ring-amber-200", done: false };
};

const isSameUserId = (left?: string | null, right?: string | null): boolean => {
  if (!left || !right) return false;
  return left.trim().toLowerCase() === right.trim().toLowerCase();
};

interface GrantTicketAccessPanelProps {
  ticket: GrantTicketAccessTicket;
  onClose: () => void;
  onGranted: (ticketId: string) => void;
  onTicketStatusChange: (ticketId: string, status: number, statusText: string) => void;
  onEffortEnterChange: (ticketId: string, isEffortEnter: boolean) => void;
  onBusyChange: (busy: boolean) => void;
}

const hasVisibleRichText = (html?: string | null): boolean => {
  if (!html) return false;
  const text = html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#160;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > 0;
};

const normalizeCustomerEffortContact = (html?: string | null): string | null =>
  hasVisibleRichText(html) ? (html ?? "").trim() : null;

const customerEffortModules = {
  toolbar: [
    ["bold", "italic", "underline"],
    [{ list: "ordered" }, { list: "bullet" }],
    ["link"],
    ["clean"],
  ],
};

const customerEffortFormats = ["bold", "italic", "underline", "list", "bullet", "link"];

const fieldClassName =
  "h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition-colors focus:border-[#3e5d8f] focus:ring-2 focus:ring-[#3e5d8f]/15 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400";

const displayUserName = (user: AssignUser | null): string => {
  if (!user) return "";
  if (user.userAppName) return user.userAppName;
  if (user.firstName || user.lastName) {
    return `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim();
  }
  return user.email ?? user.userName ?? "";
};

const formatRequestError = (error: unknown): string => {
  if (typeof error === "object" && error !== null && "response" in error) {
    const data = (error as { response?: { data?: { errors?: unknown; message?: unknown } } }).response
      ?.data;
    const errors = data?.errors;
    if (Array.isArray(errors) && errors.length > 0) return errors.map(String).join(", ");
    if (typeof errors === "string" && errors.trim() !== "") return errors;
    if (typeof data?.message === "string" && data.message.trim() !== "") return data.message;
  }
  if (error instanceof Error) return error.message;
  return String(error);
};

const GrantTicketAccessPanel = ({
  ticket,
  onClose,
  onGranted,
  onTicketStatusChange,
  onEffortEnterChange,
  onBusyChange,
}: GrantTicketAccessPanelProps) => {
  const dispatchAlert = useAlert();
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const userInputRef = useRef<HTMLInputElement>(null);
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [selectedUser, setSelectedUser] = useState<AssignUser | null>(null);
  const [userQuery, setUserQuery] = useState("");
  const [userResults, setUserResults] = useState<AssignUser[]>([]);
  const [userSearchLoading, setUserSearchLoading] = useState(false);
  const [accessList, setAccessList] = useState<AccessListItem[]>([]);
  const [listLoading, setListLoading] = useState(false);
  const [revokingUserId, setRevokingUserId] = useState<string | null>(null);
  const [pendingSelfRevoke, setPendingSelfRevoke] = useState<AccessListItem | null>(null);
  const [isEffortEnter, setIsEffortEnter] = useState(Boolean(ticket.isEffortEnter));
  const [effortEnterSaving, setEffortEnterSaving] = useState(false);
  const [effortSendStatus, setEffortSendStatus] = useState<TicketEffortManagementStatusDto | null>(null);
  const [effortStatusLoading, setEffortStatusLoading] = useState(false);
  const [userInputFocused, setUserInputFocused] = useState(false);
  const [customerEffortContact, setCustomerEffortContact] = useState("");
  const [contactVisible, setContactVisible] = useState(false);
  const [contactSaving, setContactSaving] = useState(false);
  const initialContactRef = useRef("");
  const searchTimerRef = useRef<number | null>(null);
  const searchRequestIdRef = useRef(0);
  const currentUserIdRef = useRef("");

  const isReturnedForEdit = effortSendStatus?.status === TicketEffortStatus.ReturnedToDepartment;
  const isCustomerApproved = effortSendStatus?.status === TicketEffortStatus.CustomerApproved;
  const isEffortProcessLocked = Boolean(effortSendStatus?.exists) && !isReturnedForEdit;
  const isMutating =
    submitting ||
    revokingUserId != null ||
    effortEnterSaving ||
    effortStatusLoading ||
    contactSaving ||
    pendingSelfRevoke != null;
  const isFormLocked = isEffortProcessLocked || isMutating;

  const loadAccessList = async () => {
    setListLoading(true);
    try {
      const response = await axiosInstance.get<AccessListApiItem[]>("/api/Ticket/GetActiveTicketAccess", {
        params: { ticketId: ticket.id },
      });
      setAccessList((response.data ?? []).map(normalizeAccessListItem));
    } catch {
      setAccessList([]);
    } finally {
      setListLoading(false);
    }
  };

  const loadCustomerEffortContact = async () => {
    try {
      const api = new TicketApi(getConfiguration());
      const response = await api.apiTicketIdGet(ticket.id);
      const value = response.data?.customerEffortContact ?? "";
      if (!hasVisibleRichText(value)) {
        setContactVisible(false);
        setCustomerEffortContact("");
        initialContactRef.current = "";
        return;
      }
      setContactVisible(true);
      setCustomerEffortContact(value);
      initialContactRef.current = value;
    } catch {
      setContactVisible(false);
      setCustomerEffortContact("");
      initialContactRef.current = "";
    }
  };

  const persistCustomerEffortContact = async (): Promise<"saved" | "unchanged"> => {
    if (!contactVisible || isEffortProcessLocked) return "unchanged";
    const next = normalizeCustomerEffortContact(customerEffortContact);
    const initial = normalizeCustomerEffortContact(initialContactRef.current);
    if ((next ?? "") === (initial ?? "")) return "unchanged";

    const response = await axiosInstance.post<{ customerEffortContact?: string | null }>(
      "/api/Ticket/UpdateCustomerEffortContact",
      {
        ticketId: ticket.id,
        customerEffortContact: next,
      }
    );
    const saved = response.data?.customerEffortContact ?? "";
    initialContactRef.current = saved;
    setCustomerEffortContact(saved);
    if (!hasVisibleRichText(saved)) setContactVisible(false);
    return "saved";
  };

  const loadEffortStatus = async () => {
    setEffortStatusLoading(true);
    try {
      const status = await fetchEffortManagementByTicket(ticket.id);
      setEffortSendStatus(status);
    } catch {
      setEffortSendStatus(null);
    } finally {
      setEffortStatusLoading(false);
    }
  };

  const resolveCurrentUserId = async (): Promise<string> => {
    if (currentUserIdRef.current) return currentUserIdRef.current;
    try {
      const api = new UserApi(getConfiguration());
      const response = await api.apiUserGetLoginUserGet();
      const id = response.data?.id ?? "";
      currentUserIdRef.current = id;
      return id;
    } catch {
      currentUserIdRef.current = "";
      return "";
    }
  };

  useEffect(() => {
    setIsEffortEnter(Boolean(ticket.isEffortEnter));
    setPendingSelfRevoke(null);
  }, [ticket.id, ticket.isEffortEnter]);

  useEffect(() => {
    onBusyChange(
      submitting || revokingUserId != null || effortEnterSaving || contactSaving || pendingSelfRevoke != null
    );
    return () => onBusyChange(false);
  }, [submitting, revokingUserId, effortEnterSaving, contactSaving, pendingSelfRevoke, onBusyChange]);

  useEffect(() => {
    void resolveCurrentUserId();
  }, []);

  useEffect(() => {
    if (!isEffortProcessLocked) {
      userInputRef.current?.focus({ preventScroll: true });
    }
    void loadAccessList();
    void loadEffortStatus();
    void loadCustomerEffortContact();
  }, [ticket.id]);

  useEffect(() => {
    return () => {
      if (searchTimerRef.current) window.clearTimeout(searchTimerRef.current);
      searchRequestIdRef.current += 1;
    };
  }, []);

  const clearUserSearch = () => {
    if (searchTimerRef.current) {
      window.clearTimeout(searchTimerRef.current);
      searchTimerRef.current = null;
    }
    searchRequestIdRef.current += 1;
    setUserResults([]);
    setUserSearchLoading(false);
  };

  const handleSaveCustomerEffortContact = async () => {
    if (!contactVisible || isFormLocked || contactSaving) return;
    setContactSaving(true);
    try {
      const result = await persistCustomerEffortContact();
      if (result === "saved") {
        dispatchAlert({ message: "Müşteri yetkili bilgisi güncellendi.", type: "Success" });
      }
    } catch (error) {
      dispatchAlert({
        message: "Müşteri yetkili bilgisi güncellenemedi: " + formatRequestError(error),
        type: "Error",
      });
    } finally {
      setContactSaving(false);
    }
  };

  const handleCancel = () => {
    if (submitting || revokingUserId || effortEnterSaving || contactSaving || pendingSelfRevoke) return;
    onClose();
  };

  const handleCancelSelfRevoke = () => {
    if (revokingUserId) return;
    setPendingSelfRevoke(null);
  };

  const handleToggleEffortEnter = async (next: boolean) => {
    if (isEffortProcessLocked || effortEnterSaving || submitting || revokingUserId) return;
    setEffortEnterSaving(true);
    try {
      const saved = await setTicketEffortEnter(ticket.id, next);
      setIsEffortEnter(saved);
      onEffortEnterChange(ticket.id, saved);
      dispatchAlert({
        message: saved ? "Efor girişi açıldı." : "Efor girişi kapatıldı.",
        type: "Success",
      });
    } catch (error) {
      dispatchAlert({
        message: "Efor girilebilir durumu güncellenemedi: " + readEffortApiError(error),
        type: "Error",
      });
    } finally {
      setEffortEnterSaving(false);
    }
  };

  const handleUserQueryChange = (value: string) => {
    setUserQuery(value);
    setSelectedUser(null);
    if (searchTimerRef.current) window.clearTimeout(searchTimerRef.current);
    const query = value.trim();
    if (!query) {
      clearUserSearch();
      return;
    }
    const requestId = ++searchRequestIdRef.current;
    searchTimerRef.current = window.setTimeout(async () => {
      setUserSearchLoading(true);
      try {
        const api = new UserApi(getConfiguration());
        const response = await api.apiUserGetAllUsersWitNameAssignGet(query);
        if (requestId !== searchRequestIdRef.current) return;
        setUserResults((response.data ?? []) as AssignUser[]);
      } catch {
        if (requestId !== searchRequestIdRef.current) return;
        setUserResults([]);
      } finally {
        if (requestId === searchRequestIdRef.current) {
          setUserSearchLoading(false);
        }
      }
    }, 300);
  };

  const handleSelectUser = (user: AssignUser) => {
    clearUserSearch();
    setSelectedUser(user);
    setUserQuery(displayUserName(user));
    setUserInputFocused(false);
  };

  const handleUserInputBlur = () => {
    window.setTimeout(() => {
      setUserInputFocused(false);
      clearUserSearch();
    }, 150);
  };

  const handleSubmit = async () => {
    if (isEffortProcessLocked) {
      dispatchAlert({
        message: isCustomerApproved
          ? "Efor süreci tamamlandı. Yeni efor isteği gönderilemez."
          : "Efor onay sürecindeyken yeni efor isteği gönderilemez.",
        type: "Warning",
      });
      return;
    }

    if (submitting || !selectedUser?.id) {
      if (!selectedUser?.id) {
        dispatchAlert({ message: "Lütfen efor istenecek kişiyi seçiniz.", type: "Warning" });
        userInputRef.current?.focus();
      }
      return;
    }

    setSubmitting(true);
    try {
      try {
        await persistCustomerEffortContact();
      } catch (error) {
        dispatchAlert({
          message: "Müşteri yetkili bilgisi güncellenemedi: " + formatRequestError(error),
          type: "Error",
        });
        return;
      }

      const response = await axiosInstance.post<{ status?: number; statusText?: string }>(
        "/api/Ticket/GrantTicketAccess",
        {
          ticketId: ticket.id,
          userAppId: selectedUser.id,
          description: description.trim() || undefined,
        }
      );

      dispatchAlert({
        message: `${displayUserName(selectedUser)} kişisinden efor istendi.`,
        type: "Success",
      });
      setSelectedUser(null);
      setUserQuery("");
      setDescription("");
      await loadAccessList();
      if (response.data?.status != null) {
        onTicketStatusChange(
          ticket.id,
          response.data.status,
          response.data.statusText || String(response.data.status)
        );
      }
      onGranted(ticket.id);
    } catch (error) {
      dispatchAlert({
        message: "Efor istenirken hata oluştu: " + formatRequestError(error),
        type: "Error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const executeRevoke = async (item: AccessListItem) => {
    setRevokingUserId(item.userAppId);
    try {
      const response = await axiosInstance.post<{ status?: number; statusText?: string }>(
        "/api/Ticket/RevokeTicketAccess",
        {
          ticketId: ticket.id,
          userAppId: item.userAppId,
        }
      );
      dispatchAlert({ message: `${item.name} için efor isteği kaldırıldı.`, type: "Success" });
      setPendingSelfRevoke(null);
      await loadAccessList();
      if (response.data?.status != null) {
        onTicketStatusChange(
          ticket.id,
          response.data.status,
          response.data.statusText || String(response.data.status)
        );
      }
    } catch (error) {
      dispatchAlert({
        message: "Efor isteği kaldırılırken hata oluştu: " + formatRequestError(error),
        type: "Error",
      });
    } finally {
      setRevokingUserId(null);
    }
  };

  const handleRevoke = async (item: AccessListItem) => {
    if (
      item.isPrimary ||
      isEffortProcessLocked ||
      revokingUserId ||
      submitting ||
      effortEnterSaving ||
      contactSaving ||
      pendingSelfRevoke
    ) {
      return;
    }

    const loginUserId = await resolveCurrentUserId();
    if (isSameUserId(item.userAppId, loginUserId)) {
      setPendingSelfRevoke(item);
      return;
    }

    await executeRevoke(item);
  };

  const handleConfirmSelfRevoke = () => {
    if (!pendingSelfRevoke || revokingUserId) return;
    void executeRevoke(pendingSelfRevoke);
  };

  const handleUserKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      handleCancel();
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      descriptionRef.current?.focus();
    }
  };

  const ticketLabel =
    ticket.ticketNumber != null && ticket.ticketNumber !== ""
      ? `#${ticket.ticketNumber}`
      : "Talep";

  const extraAccess = accessList.filter((item) => !item.isPrimary);
  const completedCount = extraAccess.filter((item) => getAccessItemStatus(item).done).length;

  return (
    <div className="w-full bg-white">
      <div className="h-[3px] bg-gradient-to-r from-[#3e5d8f] via-[#5272a8] to-[#8aaad4]" />

      {/* Başlık */}
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-slate-900">Efor İste · {ticketLabel}</h2>
            {effortSendStatus?.exists && (
              <EffortStatusBadge status={effortSendStatus.status} label={effortSendStatus.statusText} size="sm" />
            )}
          </div>
          <p className="mt-0.5 truncate text-xs text-slate-500">
            {ticket.title || "Başlıksız talep"}
            {ticket.ticketAssigneText ? ` · Atanan: ${ticket.ticketAssigneText}` : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={handleCancel}
          disabled={
            submitting || revokingUserId != null || effortEnterSaving || contactSaving || pendingSelfRevoke != null
          }
          aria-label="Kapat"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {pendingSelfRevoke && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="self-revoke-title"
          aria-describedby="self-revoke-description"
          className="mx-5 mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden />
            <div className="min-w-0">
              <p id="self-revoke-title" className="text-sm font-semibold text-amber-950">
                Görünürlük yetkisini kaldırma
              </p>
              <p id="self-revoke-description" className="mt-1 text-xs leading-5 text-amber-900">
                Talebin görünürlük yetkisini kendinizden kaldırıyorsunuz. Onaylamanız halinde:
              </p>
              <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-xs leading-5 text-amber-900">
                <li>Bu talep için başka kişilerden efor isteğinde bulunamazsınız.</li>
                <li>Talebin sizin için görünürlüğü sona erebilir.</li>
              </ol>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={handleCancelSelfRevoke}
              disabled={revokingUserId != null}
              className="h-8 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40"
            >
              İptal
            </button>
            <button
              type="button"
              onClick={handleConfirmSelfRevoke}
              disabled={revokingUserId != null}
              aria-busy={revokingUserId === pendingSelfRevoke.userAppId}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-amber-700 px-3 text-xs font-semibold text-white hover:bg-amber-800 disabled:opacity-40"
            >
              {revokingUserId === pendingSelfRevoke.userAppId && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              )}
              Onayla
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-4 px-5 py-4">
        {/* Süreç kilidi veya Efor Girişi anahtarı */}
        {effortStatusLoading ? (
          <div className="flex items-center gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Efor süreci kontrol ediliyor...
          </div>
        ) : isCustomerApproved ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-emerald-100 bg-emerald-50 px-3.5 py-3">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden />
            <div className="min-w-0 text-xs text-emerald-900">
              <p className="font-semibold">Efor süreci tamamlandı</p>
              <p className="mt-0.5 text-emerald-800">
                {effortSendStatus?.customerApprovedByUserName || "Onaylayan"}
                {effortSendStatus?.customerApprovedAt
                  ? ` · ${formatDateTime(effortSendStatus.customerApprovedAt)}`
                  : ""}
              </p>
              <p className="mt-1 text-emerald-700">
                Onaylandıktan sonra yeni efor isteği veya değişiklik yapılamaz.
              </p>
            </div>
          </div>
        ) : isEffortProcessLocked ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-sky-100 bg-sky-50 px-3.5 py-3">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" aria-hidden />
            <div className="min-w-0 text-xs text-sky-900">
              <p className="font-semibold">Efor onay sürecinde</p>
              <p className="mt-0.5 text-sky-800">
                Süreç tamamlanana veya departmana geri gönderilene kadar efor isteği ve girişi kilitlidir.
              </p>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-800">Efor girişi</p>
              <p className="text-xs text-slate-500">
                {isEffortEnter
                  ? "Açık · Efor istenen kişiler efor girebilir."
                  : "Kapalı · Yeni efor girişi veya değişiklik yapılamaz."}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span
                className={cn(
                  "text-xs font-semibold",
                  isEffortEnter ? "text-emerald-600" : "text-slate-400"
                )}
              >
                {effortEnterSaving ? "Kaydediliyor" : isEffortEnter ? "Açık" : "Kapalı"}
              </span>
              <Switch
                checked={isEffortEnter}
                disabled={isFormLocked}
                onCheckedChange={(checked) => void handleToggleEffortEnter(checked)}
                aria-label="Efor girilebilir durumunu değiştir"
              />
            </div>
          </div>
        )}

        {/* Efor istenen kişiler */}
        <section aria-label="Efor istenen kişiler" className="rounded-xl border border-slate-200/80 bg-white">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-3.5 py-2.5">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <Users className="h-3.5 w-3.5 text-slate-400" aria-hidden />
              Efor istenen kişiler
            </p>
            {extraAccess.length > 0 && (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-slate-600">
                {completedCount} / {extraAccess.length} tamamladı
              </span>
            )}
          </div>
          <div className="p-2">
            {listLoading ? (
              <p className="px-2 py-2 text-xs text-slate-400">Yükleniyor...</p>
            ) : extraAccess.length === 0 ? (
              <p className="px-2 py-2 text-xs text-slate-400">Henüz kimse eklenmedi.</p>
            ) : (
              <ul className="m-0 flex list-none flex-col divide-y divide-slate-100 p-0">
                {extraAccess.map((item) => {
                  const status = getAccessItemStatus(item);
                  return (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-2 px-2 py-2 text-sm text-slate-700"
                    >
                      <span className="min-w-0 truncate font-medium">{item.name}</span>
                      <div className="flex shrink-0 items-center gap-2">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset",
                            status.className
                          )}
                        >
                          {status.done && <CheckCircle2 className="h-3 w-3" aria-hidden />}
                          {status.label}
                        </span>
                        {!isEffortProcessLocked && (
                          <button
                            type="button"
                            aria-label={`${item.name} efor isteğini kaldır`}
                            disabled={isFormLocked}
                            onClick={() => void handleRevoke(item)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                          >
                            {revokingUserId === item.userAppId ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="h-3.5 w-3.5" />
                            )}
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        {/* Yeni kişiden efor iste */}
        {!isEffortProcessLocked && (
          <section
            aria-label="Yeni kişiden efor iste"
            className="flex flex-col gap-3 rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5"
          >
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <UserPlus className="h-3.5 w-3.5 text-[#3e5d8f]" aria-hidden />
              Yeni kişiden efor iste
            </p>

            <div className="relative flex flex-col gap-1">
              <input
                ref={userInputRef}
                type="text"
                value={userQuery}
                disabled={isFormLocked}
                aria-label="Efor istenecek kişiyi ara"
                placeholder="Kişi ara (ad veya kullanıcı adı)"
                onChange={(event) => handleUserQueryChange(event.target.value)}
                onFocus={() => setUserInputFocused(true)}
                onBlur={handleUserInputBlur}
                onKeyDown={handleUserKeyDown}
                className={fieldClassName}
              />
              {userInputFocused && userSearchLoading && (
                <p className="text-xs text-slate-400">Aranıyor...</p>
              )}
              {userInputFocused &&
                !userSearchLoading &&
                !selectedUser &&
                userResults.length > 0 && (
                  <ul className="m-0 max-h-40 list-none overflow-auto rounded-xl border border-slate-200 bg-white p-1 shadow-md">
                    {userResults.map((user) => (
                      <li key={user.id}>
                        <button
                          type="button"
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => handleSelectUser(user)}
                          className="w-full rounded-lg px-2.5 py-1.5 text-left text-sm text-slate-700 hover:bg-slate-50"
                        >
                          <span className="font-medium">{displayUserName(user)}</span>
                          {user.email ? (
                            <span className="ml-2 text-xs text-slate-400">{user.email}</span>
                          ) : null}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
            </div>

            <textarea
              ref={descriptionRef}
              value={description}
              disabled={isFormLocked}
              aria-label="Efor açıklaması"
              placeholder="Kısa not (isteğe bağlı)"
              onChange={(event) => setDescription(event.target.value)}
              rows={2}
              className="w-full resize-none rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition-colors placeholder:text-slate-400 focus:border-[#3e5d8f] focus:ring-2 focus:ring-[#3e5d8f]/15 disabled:bg-slate-50"
            />

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleSubmit}
                disabled={isFormLocked || !selectedUser?.id || pendingSelfRevoke != null}
                aria-busy={submitting}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#3e5d8f] px-4 text-sm font-semibold text-white shadow-sm hover:bg-[#324d7a] disabled:opacity-40"
              >
                {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserPlus className="h-3.5 w-3.5" />}
                Efor İste
              </button>
            </div>
          </section>
        )}

        {/* Müşteri Yetkili Bilgisi (katlanabilir) */}
        {contactVisible && (
          <Collapsible className="group/contact overflow-hidden rounded-xl border border-slate-200/80 bg-white">
            <CollapsibleTrigger className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50">
              <span>Müşteri Yetkili Bilgisi</span>
              <ChevronDown
                className="h-4 w-4 text-slate-400 transition-transform group-data-[state=open]/contact:rotate-180"
                aria-hidden
              />
            </CollapsibleTrigger>
            <CollapsibleContent className="border-t border-slate-100 p-3.5">
              {isEffortProcessLocked ? (
                <div
                  className="max-h-36 overflow-auto rounded-lg bg-slate-50 px-3 py-2 text-sm leading-5 text-slate-700 [&_p]:mb-1"
                  dangerouslySetInnerHTML={{ __html: customerEffortContact }}
                />
              ) : (
                <div className="flex flex-col gap-2.5">
                  <ReactQuill
                    className="customer-effort-quill customer-effort-quill-dialog"
                    theme="snow"
                    value={customerEffortContact}
                    onChange={(value, _delta, source) => {
                      if (source === "user") setCustomerEffortContact(value);
                    }}
                    modules={customerEffortModules}
                    formats={customerEffortFormats}
                    readOnly={isFormLocked}
                    placeholder="Müşteri yetkili bilgisi"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => void handleSaveCustomerEffortContact()}
                      disabled={isFormLocked}
                      aria-label="Müşteri yetkili bilgisini güncelle"
                      className="h-8 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-[#3e5d8f] hover:bg-slate-50 disabled:opacity-40"
                    >
                      {contactSaving ? "Kaydediliyor..." : "Bilgiyi kaydet"}
                    </button>
                  </div>
                </div>
              )}
            </CollapsibleContent>
          </Collapsible>
        )}
      </div>

      <div className="flex items-center justify-end border-t border-slate-100 px-5 py-3">
        <button
          type="button"
          onClick={handleCancel}
          disabled={
            submitting || revokingUserId != null || effortEnterSaving || contactSaving || pendingSelfRevoke != null
          }
          className="h-9 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40"
        >
          Kapat
        </button>
      </div>
    </div>
  );
};

export default GrantTicketAccessPanel;
