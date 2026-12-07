import { axiosInstance } from "utils/axiosInstance";
import { readEffortApiError } from "layouts/pages/talepYonetimi/createTicket/api/ticketEffortApi";
import type {
  MailDecisionPreviewDto,
  TicketEffortManagementCustomerOptionDto,
  TicketEffortManagementDetailDto,
  TicketEffortManagementEffortsDto,
  TicketEffortManagementListResultDto,
  TicketEffortManagementStatusDto,
  TicketEffortManagementUserOptionDto,
} from "./types";

export { readEffortApiError };

export interface EffortManagementListQuery {
  skip?: number;
  top?: number;
  status?: number | null;
  customerId?: string | null;
  search?: string | null;
}

export const fetchEffortManagementByTicket = async (
  ticketId: string
): Promise<TicketEffortManagementStatusDto> => {
  const response = await axiosInstance.get<TicketEffortManagementStatusDto>(
    `/api/TicketEffortManagement/by-ticket/${ticketId}`
  );
  return response.data ?? { exists: false, ticketId };
};

export const sendTicketEffortManagement = async (
  ticketId: string
): Promise<TicketEffortManagementStatusDto> => {
  const response = await axiosInstance.post<TicketEffortManagementStatusDto>(
    "/api/TicketEffortManagement/send",
    { ticketId }
  );
  return response.data;
};

export const fetchEffortManagementList = async (
  query: EffortManagementListQuery
): Promise<TicketEffortManagementListResultDto> => {
  const response = await axiosInstance.get<TicketEffortManagementListResultDto>(
    "/api/TicketEffortManagement",
    {
      params: {
        skip: query.skip ?? 0,
        top: query.top ?? 20,
        status: query.status ?? undefined,
        customerId: query.customerId || undefined,
        search: query.search?.trim() || undefined,
      },
    }
  );
  return response.data ?? { count: 0, items: [] };
};

const sentAtTime = (value?: string | null): number => {
  if (!value) return 0;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? 0 : time;
};

/**
 * Liste API'si tek durum filtresi kabul eder. Birden fazla durum için her durumun ilk
 * (skip + top) kaydı çekilir, gönderim tarihine göre (yeniden eskiye) birleştirilir ve
 * istenen sayfa kesilir; böylece sayfalama birleşik küme üzerinde doğru kalır.
 */
export const fetchEffortManagementListByStatuses = async (
  query: Omit<EffortManagementListQuery, "status">,
  statuses: number[]
): Promise<TicketEffortManagementListResultDto> => {
  const skip = query.skip ?? 0;
  const top = query.top ?? 20;

  if (statuses.length <= 1) {
    return fetchEffortManagementList({ ...query, skip, top, status: statuses[0] ?? null });
  }

  const results = await Promise.all(
    statuses.map((status) =>
      fetchEffortManagementList({ ...query, status, skip: 0, top: skip + top })
    )
  );

  const items = results
    .flatMap((result) => result.items ?? [])
    .sort((left, right) => sentAtTime(right.sentAt) - sentAtTime(left.sentAt))
    .slice(skip, skip + top);

  return {
    count: results.reduce((sum, result) => sum + (result.count ?? 0), 0),
    totalInvoiceHours: results.reduce((sum, result) => sum + (result.totalInvoiceHours ?? 0), 0),
    canViewAllRecords: results.every((result) => result.canViewAllRecords !== false),
    items,
  };
};

export const fetchEffortManagementCustomers = async (): Promise<
  TicketEffortManagementCustomerOptionDto[]
> => {
  const response = await axiosInstance.get<TicketEffortManagementCustomerOptionDto[]>(
    "/api/TicketEffortManagement/customers"
  );
  return response.data ?? [];
};

export const fetchEffortManagementDetail = async (
  id: string
): Promise<TicketEffortManagementDetailDto> => {
  const response = await axiosInstance.get<TicketEffortManagementDetailDto>(
    `/api/TicketEffortManagement/${id}`
  );
  return response.data;
};

export const fetchEffortManagementEfforts = async (
  id: string
): Promise<TicketEffortManagementEffortsDto> => {
  const response = await axiosInstance.get<TicketEffortManagementEffortsDto>(
    `/api/TicketEffortManagement/${id}/efforts`
  );
  return response.data ?? { items: [], totalEffortHours: 0, totalInvoiceHours: 0 };
};

export const claimEffortManagement = async (
  id: string
): Promise<TicketEffortManagementStatusDto> => {
  const response = await axiosInstance.post<TicketEffortManagementStatusDto>(
    `/api/TicketEffortManagement/${id}/claim`
  );
  return response.data;
};

export const returnEffortManagement = async (
  id: string,
  note: string
): Promise<TicketEffortManagementStatusDto> => {
  const response = await axiosInstance.post<TicketEffortManagementStatusDto>(
    `/api/TicketEffortManagement/${id}/return`,
    { note }
  );
  return response.data;
};

export const fetchEffortApprovalUsers = async (
  id: string
): Promise<TicketEffortManagementUserOptionDto[]> => {
  const response = await axiosInstance.get<TicketEffortManagementUserOptionDto[]>(
    `/api/TicketEffortManagement/${id}/approval-users`
  );
  return response.data ?? [];
};

export const assignCustomerApprovalUser = async (
  id: string,
  userAppId: string
): Promise<TicketEffortManagementStatusDto> => {
  const response = await axiosInstance.post<TicketEffortManagementStatusDto>(
    `/api/TicketEffortManagement/${id}/customer-approval-user`,
    { userAppId }
  );
  return response.data;
};

export const markMailEffortRequested = async (
  id: string
): Promise<TicketEffortManagementStatusDto> => {
  const response = await axiosInstance.post<TicketEffortManagementStatusDto>(
    `/api/TicketEffortManagement/${id}/mail-effort-requested`
  );
  return response.data;
};

export const decideCustomerApproval = async (
  id: string,
  approve: boolean,
  note?: string
): Promise<TicketEffortManagementStatusDto> => {
  const response = await axiosInstance.post<TicketEffortManagementStatusDto>(
    `/api/TicketEffortManagement/${id}/customer-decision`,
    { approve, note: note?.trim() || null }
  );
  return response.data;
};

export const managerApproveEffort = async (
  id: string,
  note: string
): Promise<TicketEffortManagementStatusDto> => {
  const response = await axiosInstance.post<TicketEffortManagementStatusDto>(
    `/api/TicketEffortManagement/${id}/manager-approve`,
    { note: note.trim() }
  );
  return response.data;
};

export const fetchMailDecisionPreview = async (
  token: string
): Promise<MailDecisionPreviewDto> => {
  const response = await axiosInstance.get<MailDecisionPreviewDto>(
    "/api/TicketEffortManagement/mail-decision",
    { params: { token } }
  );
  return response.data;
};

export const decideCustomerApprovalByMail = async (
  token: string,
  approve: boolean,
  note?: string
): Promise<TicketEffortManagementStatusDto> => {
  const response = await axiosInstance.post<TicketEffortManagementStatusDto>(
    "/api/TicketEffortManagement/mail-decision",
    { token, approve, note: note?.trim() || null }
  );
  return response.data;
};
