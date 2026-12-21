import * as XLSX from "xlsx";

/**
 * Reads task names from the first sheet: column A starting at row 2 (A2).
 * Row 1 is treated as header and skipped. Empty cells are ignored.
 */
export const parseProjectTaskNamesFromExcel = (data: ArrayBuffer): string[] => {
  const workbook = XLSX.read(data, { type: "array" });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) return [];

  const sheet = workbook.Sheets[firstSheetName];
  if (!sheet) return [];

  const rows = XLSX.utils.sheet_to_json<(string | number | boolean | Date | null)[]>(sheet, {
    header: 1,
    defval: "",
    blankrows: false,
    raw: false,
  });

  const names: string[] = [];
  for (let i = 1; i < rows.length; i++) {
    const cell = rows[i]?.[0];
    const name = String(cell ?? "").trim();
    if (name) names.push(name);
  }
  return names;
};

export const isExcelImportFileName = (fileName: string): boolean => {
  const lower = fileName.trim().toLowerCase();
  return lower.endsWith(".xlsx") || lower.endsWith(".xls") || lower.endsWith(".csv");
};
