import axios, { type AxiosError } from "axios";

import { axiosInstance } from "utils/axiosInstance";
import { PROJECT_IMPORT_TEMPLATE_FILE_NAME } from "./projectImportTemplate";

type ImportResponse = {
  data?: {
    createdProjectCount?: number;
    createdSubProjectCount?: number;
  };
  errors?: string[];
  Errors?: string[];
};

export const isProjectImportTemplateFile = (fileName: string) =>
  fileName.trim().toLowerCase() === PROJECT_IMPORT_TEMPLATE_FILE_NAME.toLowerCase();

export const readProjectImportError = (error: unknown) => {
  if (!axios.isAxiosError(error)) {
    return "Excel yüklenirken hata oluştu.";
  }

  const data = (error as AxiosError<ImportResponse>).response?.data;
  const errors = data?.errors ?? data?.Errors ?? [];
  if (errors.length > 0) {
    return errors.slice(0, 8).join(" ");
  }

  return "Excel yüklenirken hata oluştu.";
};

export const uploadProjectImportTemplate = async (file: File) => {
  const body = new FormData();
  body.append("file", file);
  const response = await axiosInstance.post<ImportResponse>(
    "/api/TicketProjects/ImportFromExcel",
    body,
  );

  return {
    createdProjectCount: response.data?.data?.createdProjectCount ?? 0,
    createdSubProjectCount: response.data?.data?.createdSubProjectCount ?? 0,
  };
};
