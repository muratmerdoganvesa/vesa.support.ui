import { ListModuleDto, ProjectSupportTypes, UserAppDto } from "api/generated";
import { axiosInstance } from "utils/axiosInstance";
import { normalizeProjectSupportType } from "../projectSupportTypeHelpers";

export type TicketSubProjectDto = {
  id: string;
  ticketProjectId: string;
  name: string;
  userIds: string[];
  users: UserAppDto[];
  moduleIds: string[];
  modules: ListModuleDto[];
  /** Alt proje eforu, gün cinsinden. */
  effortDuration: number | null;
  projectSubSupportType: ProjectSupportTypes;
  /** Kullanıcı adında vesacons geçen giriş yapmış kullanıcı bu alt projeyi görür. */
  hasVesaconsUsers: boolean;
  beginDate: string | null;
  endDate: string | null;
  isActive: boolean;
  isCompleted: boolean;
  createdDate?: string | null;
};

export type TicketSubProjectPayload = {
  ticketProjectId: string;
  name: string;
  userIds: string[];
  moduleIds: string[];
  effortDuration: number | null;
  projectSubSupportType: ProjectSupportTypes;
  hasVesaconsUsers: boolean;
  beginDate: string | null;
  endDate: string | null;
  isActive: boolean;
  isCompleted: boolean;
};

export type TicketSubProjectDraftPayload = Omit<TicketSubProjectPayload, "ticketProjectId">;

const toBool = (value: unknown, fallback = false): boolean => {
  if (value == null) return fallback;
  return value === true || value === 1 || value === "1" || value === "true" || value === "True";
};

const toStringList = (value: unknown): string[] => {
  if (!Array.isArray(value)) return [];
  return value.map((item) => String(item)).filter((item) => item.length > 0);
};

const toSupportType = (value: unknown): ProjectSupportTypes => {
  if (value == null || value === "") return normalizeProjectSupportType(null);
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return normalizeProjectSupportType(null);
  return normalizeProjectSupportType(numeric as ProjectSupportTypes);
};

const toNullableDate = (value: unknown): string | null => {
  if (value == null || value === "") return null;
  return String(value);
};

export const normalizeTicketSubProject = (item: Record<string, unknown>): TicketSubProjectDto => {
  const rawUsers = item.users ?? item.Users;
  const users = Array.isArray(rawUsers) ? (rawUsers as UserAppDto[]) : [];
  const rawModules = item.modules ?? item.Modules;
  const modules = Array.isArray(rawModules) ? (rawModules as ListModuleDto[]) : [];

  const effortRaw = item.effortDuration ?? item.EffortDuration;
  const effortDuration =
    effortRaw == null || effortRaw === "" ? null : Number(effortRaw);

  return {
    id: String(item.id ?? item.Id ?? ""),
    ticketProjectId: String(item.ticketProjectId ?? item.TicketProjectId ?? ""),
    name: String(item.name ?? item.Name ?? ""),
    userIds: toStringList(item.userIds ?? item.UserIds),
    users,
    moduleIds: toStringList(item.moduleIds ?? item.ModuleIds),
    modules,
    effortDuration: Number.isFinite(effortDuration) ? effortDuration : null,
    projectSubSupportType: toSupportType(item.projectSubSupportType ?? item.ProjectSubSupportType),
    hasVesaconsUsers: toBool(item.hasVesaconsUsers ?? item.HasVesaconsUsers),
    beginDate: toNullableDate(item.beginDate ?? item.BeginDate),
    endDate: toNullableDate(item.endDate ?? item.EndDate),
    isActive: toBool(item.isActive ?? item.IsActive, true),
    isCompleted: toBool(item.isCompleted ?? item.IsCompleted),
    createdDate: (item.createdDate ?? item.CreatedDate) as string | null | undefined,
  };
};

export const fetchTicketSubProjectsByProject = async (
  ticketProjectId: string,
  projectSubSupportType?: ProjectSupportTypes | null
): Promise<TicketSubProjectDto[]> => {
  const response = projectSubSupportType == null
    ? await axiosInstance.get<Record<string, unknown>[]>(
        "/api/TicketSubProjects",
        { params: { ticketProjectId } },
      )
    : await axiosInstance.get<Record<string, unknown>[]>(
        `/api/TicketSubProjects/ByProject/${ticketProjectId}`,
        { params: { projectSubSupportType } },
      );

  return (response.data ?? []).map(normalizeTicketSubProject);
};

export const createTicketSubProject = async (payload: TicketSubProjectPayload): Promise<void> => {
  await axiosInstance.post("/api/TicketSubProjects", payload);
};

export const updateTicketSubProject = async (
  id: string,
  payload: TicketSubProjectPayload
): Promise<void> => {
  await axiosInstance.put("/api/TicketSubProjects", { id, ...payload });
};

export const deleteTicketSubProject = async (id: string): Promise<void> => {
  await axiosInstance.delete("/api/TicketSubProjects", { params: { id } });
};
