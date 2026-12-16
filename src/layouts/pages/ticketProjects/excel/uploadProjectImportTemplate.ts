import axios, { type AxiosError } from "axios";

import { axiosInstance } from "utils/axiosInstance";

export const PROJECT_LIST_EXCEL_FILE_NAME = "Müşteri Proje ve Alt Proje Listesi.xlsx";

type ImportResponse = {
  data?: {
    updatedCompanyCount?: number;
    createdProjectCount?: number;
    updatedProjectCount?: number;
    createdSubProjectCount?: number;
  };
  errors?: string[];
  Errors?: string[];
};

export const isProjectImportTemplateFile = (fileName: string) =>
  fileName.trim().toLowerCase() === PROJECT_LIST_EXCEL_FILE_NAME.toLowerCase();

/** Large project lists can take several minutes on the server; default axios timeout (30s) cancels the request. */
const IMPORT_FROM_EXCEL_TIMEOUT_MS = 10 * 60 * 1000;

export const readProjectImportError = (error: unknown) => {
  if (!axios.isAxiosError(error)) {
    return "Excel yüklenirken hata oluştu.";
  }

  const axiosError = error as AxiosError<ImportResponse>;
  if (axiosError.code === "ECONNABORTED" || /timeout/i.test(axiosError.message)) {
    return "Excel işleme süresi aşıldı. Dosyayı daha küçük parçalara bölüp tekrar deneyin.";
  }

  const data = axiosError.response?.data;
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
    { timeout: IMPORT_FROM_EXCEL_TIMEOUT_MS },
  );

  return {
    updatedCompanyCount: response.data?.data?.updatedCompanyCount ?? 0,
    createdProjectCount: response.data?.data?.createdProjectCount ?? 0,
    updatedProjectCount: response.data?.data?.updatedProjectCount ?? 0,
    createdSubProjectCount: response.data?.data?.createdSubProjectCount ?? 0,
  };
};
