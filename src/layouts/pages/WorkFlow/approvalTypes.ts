import type { ApproveItemsDto } from "api/generated";
import manDayCustomers from "../../../manDayCustomers.json";

export type ApprovalProcessKind =
  | "effort"
  | "msp_ticket"
  | "ticket"
  | "form"
  | "generic";

export type ApprovalDetailStrategy = "effort_tab" | "ticket_detail" | "open_detail";
export type ApprovalApproveStrategy = "effort_manager" | "workflow_continue";

export interface ApprovalTypeConfig {
  kind: ApprovalProcessKind;
  label: string;
  shortLabel: string;
  badgeClassName: string;
  dotClassName: string;
  supportsManDay: boolean;
  detailStrategy: ApprovalDetailStrategy;
  detailActionLabel: string;
  approveStrategy: ApprovalApproveStrategy;
}

export const APPROVAL_TYPE_CONFIGS: Record<ApprovalProcessKind, ApprovalTypeConfig> = {
  effort: {
    kind: "effort",
    label: "Efor Onayı",
    shortLabel: "Efor",
    badgeClassName: "bg-indigo-50 text-indigo-700 ring-indigo-200",
    dotClassName: "bg-indigo-500",
    supportsManDay: false,
    detailStrategy: "effort_tab",
    detailActionLabel: "Efor Bilgisine Git",
    approveStrategy: "effort_manager",
  },
  msp_ticket: {
    kind: "msp_ticket",
    label: "MSP Talep Onayı",
    shortLabel: "MSP",
    badgeClassName: "bg-amber-50 text-amber-800 ring-amber-300",
    dotClassName: "bg-amber-500",
    supportsManDay: true,
    detailStrategy: "ticket_detail",
    detailActionLabel: "Talep Detayına Git",
    approveStrategy: "workflow_continue",
  },
  ticket: {
    kind: "ticket",
    label: "Talep Onayı",
    shortLabel: "Talep",
    badgeClassName: "bg-sky-50 text-sky-700 ring-sky-200",
    dotClassName: "bg-sky-500",
    supportsManDay: true,
    detailStrategy: "ticket_detail",
    detailActionLabel: "Talep Detayına Git",
    approveStrategy: "workflow_continue",
  },
  form: {
    kind: "form",
    label: "Form Onayı",
    shortLabel: "Form",
    badgeClassName: "bg-teal-50 text-teal-700 ring-teal-200",
    dotClassName: "bg-teal-500",
    supportsManDay: false,
    detailStrategy: "open_detail",
    detailActionLabel: "Form Detayını Aç",
    approveStrategy: "workflow_continue",
  },
  generic: {
    kind: "generic",
    label: "Süreç Onayı",
    shortLabel: "Diğer",
    badgeClassName: "bg-slate-100 text-slate-700 ring-slate-200",
    dotClassName: "bg-slate-400",
    supportsManDay: false,
    detailStrategy: "open_detail",
    detailActionLabel: "Süreç Detayını Aç",
    approveStrategy: "workflow_continue",
  },
};

export interface ResolvedApprovalMeta {
  kind: ApprovalProcessKind;
  config: ApprovalTypeConfig;
  processName: string;
  stepName: string | null;
  hasTicket: boolean;
  detailText: string;
  waitingDays: number | null;
}

/** Detay kolonunda gösterilmemesi için WorkFlowInfo içindeki "UID:{guid}" işaretini temizler. */
export const stripUidFromWorkFlowInfo = (info?: string | null): string => {
  if (!info) return "";
  return info
    .replace(/\s*\|\s*UID:[^\s|]+/gi, "")
    .replace(/\bUID:[^\s|]+/gi, "")
    .replace(/\s*\|\s*\|/g, " | ")
    .replace(/^\s*\|\s*|\s*\|\s*$/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
};

export const isEffortApprovalWorkFlow = (
  workFlowInfo?: string | null,
  workflowName?: string | null
): boolean => {
  const infoLower = (workFlowInfo ?? "").trim().toLocaleLowerCase("tr-TR");
  if (infoLower.startsWith("efor onayı:")) return true;
  const nameLower = (workflowName ?? "").trim().toLocaleLowerCase("tr-TR");
  return nameLower.includes("efor onay");
};

const isFormApprovalWorkFlow = (
  workFlowInfo?: string | null,
  workflowName?: string | null
): boolean => {
  const combined = `${workflowName ?? ""} ${workFlowInfo ?? ""}`.toLocaleLowerCase("tr-TR");
  return combined.includes("form");
};

export const getWaitingDays = (
  dateStr?: string | null,
  now: Date = new Date()
): number | null => {
  if (!dateStr) return null;
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return null;
  const diffMs = now.getTime() - parsed.getTime();
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
};

export const getWaitingDaysToneClass = (days: number | null): string => {
  if (days === null) return "text-slate-400";
  if (days >= 7) return "bg-rose-50 text-rose-700 ring-rose-200";
  if (days >= 3) return "bg-amber-50 text-amber-700 ring-amber-200";
  return "bg-slate-100 text-slate-600 ring-slate-200";
};

const normalizeForCustomerMatch = (value?: string | null): string =>
  (value ?? "").toLocaleLowerCase("tr-TR").replace(/[^\p{L}\p{N}]/gu, "");

const extractRequesterCompanyText = (createUser?: string | null): string => {
  const normalized = (createUser ?? "").trim().toLocaleLowerCase("tr-TR");
  if (!normalized) return "";
  const atIndex = normalized.indexOf("@");
  return atIndex >= 0 ? normalized.slice(atIndex + 1) : normalized;
};

export const isCustomerManDayEnabled = (
  customerRefName?: string | null,
  allowedCustomers: readonly string[] = manDayCustomers.customers
): boolean => {
  const normalizedCustomer = normalizeForCustomerMatch(customerRefName);
  if (!normalizedCustomer) return false;
  return allowedCustomers.some((entry) => {
    const normalizedEntry = normalizeForCustomerMatch(entry);
    return normalizedEntry.length > 0 && normalizedCustomer.includes(normalizedEntry);
  });
};

export const isManDayEnabledForApproval = (
  row: ApproveItemsDto,
  allowedCustomers: readonly string[] = manDayCustomers.customers
): boolean => {
  const meta = resolveApprovalMeta(row);
  if (!meta.config.supportsManDay) return false;
  if (isCustomerManDayEnabled(row.customerRefName, allowedCustomers)) return true;

  const head = row.workFlowItem?.workflowHead ?? row.workFlowHead;
  const requesterCompany = extractRequesterCompanyText(head?.createUser);
  return isCustomerManDayEnabled(requesterCompany, allowedCustomers);
};

export const resolveApprovalMeta = (
  row: ApproveItemsDto,
  now: Date = new Date()
): ResolvedApprovalMeta => {
  const head = row.workFlowItem?.workflowHead ?? row.workFlowHead;
  const workFlowInfo = head?.workFlowInfo ?? "";
  const rawWorkflowName =
    head?.workflowName?.trim() ||
    head?.workFlowDefination?.workflowName?.trim() ||
    "";
  const hasTicket = row.ticketNumber != null && row.ticketNumber > 0;

  let kind: ApprovalProcessKind = "generic";
  if (isEffortApprovalWorkFlow(workFlowInfo, rawWorkflowName)) {
    kind = "effort";
  } else if (row.isMsp === true) {
    kind = "msp_ticket";
  } else if (hasTicket) {
    kind = "ticket";
  } else if (isFormApprovalWorkFlow(workFlowInfo, rawWorkflowName)) {
    kind = "form";
  }

  const config = APPROVAL_TYPE_CONFIGS[kind];
  const stepName =
    row.workFlowItem?.nodeName?.trim() ||
    head?.currentNodeName?.trim() ||
    null;

  return {
    kind,
    config,
    processName: rawWorkflowName || config.label,
    stepName,
    hasTicket,
    detailText: stripUidFromWorkFlowInfo(workFlowInfo) || "-",
    waitingDays: getWaitingDays(
      row.workFlowItem?.workflowHead?.createdDate ?? row.createdDate,
      now
    ),
  };
};
