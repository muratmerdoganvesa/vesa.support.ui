import * as XLSX from "xlsx";
import { describe, expect, it } from "vitest";
import {
  isExcelImportFileName,
  parseProjectTaskNamesFromExcel,
} from "./excelTaskImport";

const buildWorkbookBuffer = (rows: Array<Array<string | number>>) => {
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, "Transfer Yönetimi");
  return XLSX.write(workbook, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
};

describe("excelTaskImport", () => {
  it("parses task names from column A starting at row 2", () => {
    const buffer = buildWorkbookBuffer([
      ["Madde"],
      ["Genel UI Tasarımı"],
      ["Transfer Talebi Yönetimi"],
      [""],
      ["Araç Yönetimi"],
    ]);

    expect(parseProjectTaskNamesFromExcel(buffer)).toEqual([
      "Genel UI Tasarımı",
      "Transfer Talebi Yönetimi",
      "Araç Yönetimi",
    ]);
  });

  it("returns empty list when only header exists", () => {
    const buffer = buildWorkbookBuffer([["Madde"]]);
    expect(parseProjectTaskNamesFromExcel(buffer)).toEqual([]);
  });

  it("accepts common excel file extensions", () => {
    expect(isExcelImportFileName("Redstar_Maddeler_1910.xlsx")).toBe(true);
    expect(isExcelImportFileName("tasks.XLS")).toBe(true);
    expect(isExcelImportFileName("tasks.csv")).toBe(true);
    expect(isExcelImportFileName("tasks.txt")).toBe(false);
  });
});
