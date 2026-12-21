import { axiosInstance } from "utils/axiosInstance";

export type WorkCompanyLocationDto = {
  id: string;
  workCompanyId: string;
  locationName: string;
  isDelete?: boolean;
};

export type WorkCompanyLocationInsertPayload = {
  workCompanyId: string;
  locationName: string;
};

export type WorkCompanyLocationUpdatePayload = {
  id: string;
  workCompanyId: string;
  locationName: string;
};

const normalizeLocation = (item: Record<string, unknown>): WorkCompanyLocationDto => ({
  id: String(item.id ?? item.Id ?? ""),
  workCompanyId: String(item.workCompanyId ?? item.WorkCompanyId ?? ""),
  locationName: String(item.locationName ?? item.LocationName ?? ""),
  isDelete: Boolean(item.isDelete ?? item.IsDelete ?? false),
});

export const fetchWorkCompanyLocationsByCompany = async (
  workCompanyId: string
): Promise<WorkCompanyLocationDto[]> => {
  const response = await axiosInstance.get<Record<string, unknown>[]>(
    `/api/WorkCompanyLocation/by-company-id/${workCompanyId}`
  );

  return (response.data ?? [])
    .map(normalizeLocation)
    .filter((item) => item.id && !item.isDelete);
};

export const createWorkCompanyLocation = async (
  payload: WorkCompanyLocationInsertPayload
): Promise<void> => {
  await axiosInstance.post("/api/WorkCompanyLocation", payload);
};

export const updateWorkCompanyLocation = async (
  payload: WorkCompanyLocationUpdatePayload
): Promise<void> => {
  await axiosInstance.put("/api/WorkCompanyLocation", payload);
};

export const deleteWorkCompanyLocation = async (id: string): Promise<void> => {
  await axiosInstance.delete(`/api/WorkCompanyLocation/${id}`);
};
