import type { ReactNode } from "react";
import { differenceInCalendarDays, format } from "date-fns";
import { tr } from "date-fns/locale";
import { ChevronDown } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "components/ui/collapsible";
import { cn } from "lib/utils";
import { TicketEffortStatus, effortStatusClassName } from "./types";

/** Kurumsal vurgu rengi — efor yönetimi modülü */
export const EFFORT_BRAND = {
  primary: "#3e5d8f",
  primaryHover: "#324d7a",
  soft: "rgba(62, 93, 143, 0.08)",
  ring: "rgba(62, 93, 143, 0.18)",
} as const;

export const formatDateTime = (value?: string | null): string => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return format(date, "dd MMM yyyy HH:mm", { locale: tr });
};

/** Fatura/fiili girişleri saat tutulur; müşteriye gösterimde 1 adam gün = 8 saat. */
export const HOURS_PER_MAN_DAY = 8;

export const formatHours = (value?: number | null): string => {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "—";
  return Number(value).toFixed(2);
};

export const hoursToManDays = (hours?: number | null): number | null => {
  if (hours === null || hours === undefined || Number.isNaN(Number(hours))) return null;
  return Number(hours) / HOURS_PER_MAN_DAY;
};

export const formatManDays = (hours?: number | null): string => {
  const manDays = hoursToManDays(hours);
  if (manDays === null) return "—";
  return manDays.toLocaleString("tr-TR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  });
};

export const getDaysSince = (value?: string | null, now: Date = new Date()): number | null => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return Math.max(0, differenceInCalendarDays(now, date));
};

export const formatDateOnly = (value?: string | null): string => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return format(date, "dd MMM yyyy", { locale: tr });
};

export const getWaitingToneClass = (days: number | null): string => {
  if (days === null) return "text-slate-400";
  if (days >= 7) return "text-rose-600";
  if (days >= 3) return "text-amber-600";
  return "text-slate-700";
};

export type EffortStage = "entry" | "manager" | "customer" | "approved";

export const EFFORT_STAGES: { key: EffortStage; label: string; description: string }[] = [
  { key: "entry", label: "Departman", description: "Efor girişi ve gönderim" },
  { key: "manager", label: "Proje yönetimi", description: "İnceleme ve üstlenme" },
  { key: "customer", label: "Müşteri", description: "Uygulama veya mail ile karar" },
  { key: "approved", label: "Tamamlandı", description: "Çalışma planlanabilir" },
];

type EffortStatusDisplay = { label: string; detail: string };

const EFFORT_STATUS_DISPLAY: Partial<Record<number, EffortStatusDisplay>> = {
  [TicketEffortStatus.SentToEffortManager]: { label: "Proje yönetimi", detail: "Üstlenilmedi" },
  [TicketEffortStatus.UnderReview]: { label: "Proje yönetimi", detail: "İnceleniyor" },
  [TicketEffortStatus.WaitingCustomerApproval]: { label: "Müşteri", detail: "Uygulama onayı" },
  [TicketEffortStatus.MailEffortRequested]: { label: "Müşteri", detail: "Mail onayı" },
  [TicketEffortStatus.CustomerApproved]: { label: "Tamamlandı", detail: "Onaylandı" },
  [TicketEffortStatus.ReturnedToDepartment]: { label: "Departman", detail: "Düzeltme bekleniyor" },
  [TicketEffortStatus.CustomerRejected]: { label: "Departman", detail: "Müşteri reddetti" },
};

export const getEffortStatusDisplay = (status?: number | null): EffortStatusDisplay | undefined =>
  status != null ? EFFORT_STATUS_DISPLAY[status] : undefined;

export const getEffortStageIndex = (status?: number | null): number => {
  if (status === TicketEffortStatus.SentToEffortManager || status === TicketEffortStatus.UnderReview) return 1;
  if (status === TicketEffortStatus.WaitingCustomerApproval || status === TicketEffortStatus.MailEffortRequested) {
    return 2;
  }
  if (status === TicketEffortStatus.CustomerApproved) return 3;
  return 0;
};

export const isEffortReturned = (status?: number | null): boolean =>
  status === TicketEffortStatus.ReturnedToDepartment || status === TicketEffortStatus.CustomerRejected;

type EffortWaitingOnSource = {
  status?: number | null;
  effortManagerUserName?: string | null;
  customerApprovedByUserName?: string | null;
  departmentManagerName?: string | null;
  departmentName?: string | null;
  sentByUserName?: string | null;
};

/** Kaydın şu an kimin aksiyonunu beklediğini kullanıcıya okunur biçimde döner. */
export const getEffortWaitingOn = (source: EffortWaitingOnSource): string => {
  const { status } = source;
  if (status === TicketEffortStatus.SentToEffortManager) return "Efor yöneticisi (üstlenilmedi)";
  if (status === TicketEffortStatus.UnderReview) return source.effortManagerUserName || "Efor yöneticisi";
  if (status === TicketEffortStatus.WaitingCustomerApproval || status === TicketEffortStatus.MailEffortRequested) {
    return source.customerApprovedByUserName || "Müşteri";
  }
  if (isEffortReturned(status)) {
    return source.departmentManagerName || source.sentByUserName || source.departmentName || "Departman";
  }
  return "—";
};

export const EffortStageProgress = ({
  status,
  variant = "full",
}: {
  status?: number | null;
  variant?: "full" | "compact";
}) => {
  const activeIndex = getEffortStageIndex(status);
  const returned = isEffortReturned(status);
  const approved = status === TicketEffortStatus.CustomerApproved;

  const segmentClass = (index: number) =>
    cn(
      "rounded-full",
      index < activeIndex && "bg-emerald-500",
      index === activeIndex && !approved && !returned && "bg-[#3e5d8f]",
      index === activeIndex && approved && "bg-emerald-500",
      index === activeIndex && returned && "bg-rose-500",
      index > activeIndex && "bg-slate-200"
    );

  if (variant === "compact") {
    return (
      <div
        className="flex items-center gap-1"
        role="img"
        aria-label={`Süreç adımı: ${EFFORT_STAGES[activeIndex].label}`}
      >
        {EFFORT_STAGES.map((stage, index) => (
          <span key={stage.key} className={cn("h-1.5 w-4", segmentClass(index))} />
        ))}
      </div>
    );
  }

  return (
    <ol className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-4" aria-label="Efor onay süreci">
      {EFFORT_STAGES.map((stage, index) => {
        const isCurrent = index === activeIndex;
        return (
          <li key={stage.key} aria-current={isCurrent ? "step" : undefined} className="flex flex-col gap-2">
            <span className={cn("h-1.5 w-full", segmentClass(index))} />
            <div className="min-w-0">
              <p
                className={cn(
                  "truncate text-sm",
                  isCurrent ? "font-semibold text-slate-900" : "text-slate-500",
                  index < activeIndex && "text-slate-700"
                )}
              >
                {index + 1}. {stage.label}
              </p>
              <p className="truncate text-xs text-slate-400">
                {isCurrent && returned ? "Düzeltme için departmana döndü" : stage.description}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
};

export const EffortStatusBadge = ({
  status,
  label,
  size = "default",
}: {
  status?: number | null;
  label?: string | null;
  size?: "sm" | "default" | "lg";
}) => {
  const display = getEffortStatusDisplay(status);
  const text = display ? `${display.label} · ${display.detail}` : label || "—";

  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-full font-semibold ring-1 ring-inset",
        size === "lg" && "px-3 py-1.5 text-xs",
        size === "default" && "px-2.5 py-1 text-[11px]",
        size === "sm" && "px-1.5 py-0 text-[10px] leading-5",
        effortStatusClassName(status)
      )}
    >
      {text}
    </span>
  );
};

export const EffortPageShell = ({ children, className }: { children: ReactNode; className?: string }) => (
  <main
    className={cn(
      "flex min-h-[calc(100vh-6rem)] flex-col gap-5 bg-gradient-to-b from-slate-50/80 via-slate-50/40 to-transparent px-4 py-6 md:gap-6 md:px-6",
      className
    )}
  >
    {children}
  </main>
);

export const EffortPageHeader = ({
  icon,
  title,
  description,
  actions,
  breadcrumb,
}: {
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  breadcrumb?: ReactNode;
}) => (
  <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
    <div className="min-w-0 space-y-2">
      {breadcrumb}
      <div className="flex items-start gap-3">
        {icon && (
          <div
            className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-sm"
            style={{ backgroundColor: EFFORT_BRAND.primary, boxShadow: `0 4px 14px ${EFFORT_BRAND.ring}` }}
          >
            {icon}
          </div>
        )}
        <div className="min-w-0">
          <h1 className="truncate text-xl font-bold tracking-tight text-slate-800 md:text-2xl">{title}</h1>
          {description && <div className="mt-1 text-sm leading-relaxed text-slate-500">{description}</div>}
        </div>
      </div>
    </div>
    {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
  </header>
);

export const EffortSectionCard = ({
  title,
  description,
  actions,
  children,
  className,
  bodyClassName,
  accentBar,
}: {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  accentBar?: boolean;
}) => (
  <section
    className={cn(
      "overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm shadow-slate-200/40",
      className
    )}
  >
    {accentBar && (
      <div className="h-[3px] bg-gradient-to-r from-[#3e5d8f] via-[#5272a8] to-[#8aaad4]" />
    )}
    {(title || actions) && (
      <div className="flex flex-col gap-2 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          {title && <h2 className="text-sm font-semibold tracking-tight text-slate-800">{title}</h2>}
          {description && <p className="mt-0.5 text-xs text-slate-500">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    )}
    <div className={cn(bodyClassName)}>{children}</div>
  </section>
);

export const EffortCollapsibleSection = ({
  title,
  icon,
  badge,
  defaultOpen = false,
  children,
}: {
  title: string;
  icon?: ReactNode;
  badge?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
}) => (
  <Collapsible
    defaultOpen={defaultOpen}
    className="group/section overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm shadow-slate-200/40"
  >
    <CollapsibleTrigger className="flex w-full items-center gap-3 px-5 py-3.5 text-left transition-colors hover:bg-slate-50/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#3e5d8f]/30">
      {icon && <span className="text-slate-400">{icon}</span>}
      <span className="flex-1 text-sm font-semibold text-slate-800">{title}</span>
      {badge !== undefined && badge !== null && (
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">{badge}</span>
      )}
      <ChevronDown
        className="h-4 w-4 text-slate-400 transition-transform group-data-[state=open]/section:rotate-180"
        aria-hidden
      />
    </CollapsibleTrigger>
    <CollapsibleContent className="border-t border-slate-100">{children}</CollapsibleContent>
  </Collapsible>
);

export const EffortInfoItem = ({
  label,
  value,
  children,
}: {
  label: string;
  value?: string | number | null;
  children?: ReactNode;
}) => (
  <div className="flex flex-col gap-1.5 rounded-xl border border-slate-100 bg-slate-50/50 px-3.5 py-3">
    <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">{label}</span>
    {children ?? <span className="text-sm font-medium text-slate-800 break-words">{value || "—"}</span>}
  </div>
);

export const EffortAlert = ({
  tone = "error",
  children,
}: {
  tone?: "error" | "success" | "info" | "warning";
  children: ReactNode;
}) => {
  const styles = {
    error: "border-rose-100 bg-rose-50 text-rose-700",
    success: "border-emerald-100 bg-emerald-50 text-emerald-800",
    info: "border-sky-100 bg-sky-50 text-sky-800",
    warning: "border-amber-100 bg-amber-50 text-amber-800",
  } as const;

  return (
    <div
      role="alert"
      className={cn("rounded-xl border px-4 py-3 text-sm leading-relaxed", styles[tone])}
    >
      {children}
    </div>
  );
};

export const EffortEmptyState = ({
  icon,
  title,
  description,
}: {
  icon: ReactNode;
  title: string;
  description?: string;
}) => (
  <div className="flex flex-col items-center justify-center gap-3 px-4 py-16 text-center">
    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
      {icon}
    </div>
    <div className="space-y-1">
      <p className="text-sm font-semibold text-slate-600">{title}</p>
      {description && <p className="max-w-sm text-xs text-slate-400">{description}</p>}
    </div>
  </div>
);

export const effortPrimaryButtonClass =
  "h-10 rounded-xl bg-[#3e5d8f] px-5 text-white shadow-sm shadow-[#3e5d8f]/20 hover:bg-[#324d7a] focus-visible:ring-[#3e5d8f]/30";

export const effortSecondaryButtonClass =
  "h-10 rounded-xl border border-slate-200 bg-white px-4 text-slate-700 hover:bg-slate-50 focus-visible:ring-[#3e5d8f]/20";

export const effortFieldClass =
  "h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none transition-colors focus:border-[#3e5d8f] focus:ring-2 focus:ring-[#3e5d8f]/15";
