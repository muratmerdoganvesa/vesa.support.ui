import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";

import {
  buildProjectImportWorkbook,
  projectImportDataHeaders,
  projectImportSheetNames,
} from "./projectImportTemplate";

const sheetRows = (workbook: XLSX.WorkBook, name: string) => {
  const sheet = workbook.Sheets[name];
  return XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true });
};

describe("buildProjectImportWorkbook", () => {
  const workbook = buildProjectImportWorkbook({
    companies: [
      { guidId: "company-guid-b", name: "Beta Firma" },
      { guidId: "company-guid-a", name: "Alfa Firma" },
    ],
    categories: [{ guidId: "category-guid", name: "Kurulum" }],
    modules: [
      { guidId: "module-guid-2", name: "İK" },
      { guidId: "module-guid-1", name: "Bordro" },
    ],
    users: [
      { guidId: "user-guid-2", name: "Ayşe Yılmaz", userName: "ayse" },
      { guidId: "user-guid-1", name: "Mehmet Demir", userName: "mehmet" },
    ],
    sourceProjects: [
      { guidId: "project-guid", name: "Eski Proje", subProjectName: "Dalga 1" },
    ],
  });

  it("keeps project, subproject, lookups and enums on separate sheets", () => {
    expect(workbook.SheetNames).toEqual([
      projectImportSheetNames.data,
      projectImportSheetNames.guide,
      projectImportSheetNames.subcontractor,
      projectImportSheetNames.customer,
      projectImportSheetNames.category,
      projectImportSheetNames.module,
      projectImportSheetNames.user,
      projectImportSheetNames.sourceProject,
      projectImportSheetNames.projectType,
      projectImportSheetNames.projectStatus,
      projectImportSheetNames.subProjectType,
      projectImportSheetNames.active,
      projectImportSheetNames.testData,
      projectImportSheetNames.copyTasks,
      projectImportSheetNames.copyTaskUsers,
      projectImportSheetNames.vesaconsUsers,
    ]);
  });

  it("writes selectable values by numeric id and keeps guid only on lookup sheets", () => {
    const dataRows = sheetRows(workbook, projectImportSheetNames.data);
    expect(dataRows[0]).toEqual(projectImportDataHeaders);

    const example = dataRows[1] as unknown[];
    expect(example[0]).toBe(1);
    expect(example[6]).toBe(1);
    expect(example[10]).toBe("1,2");
    expect(example[26]).toBe("1,2");
    expect(String(example)).not.toContain("guid");

    const companies = sheetRows(workbook, projectImportSheetNames.subcontractor);
    expect(companies[0]).toEqual(["Yazılacak Id", "Guid Id", "Ad"]);
    expect(companies[1]).toEqual([1, "company-guid-a", "Alfa Firma"]);
    expect(companies[2]).toEqual([2, "company-guid-b", "Beta Firma"]);
    expect(sheetRows(workbook, projectImportSheetNames.customer)[1]).toEqual([
      1,
      "company-guid-a",
      "Alfa Firma",
    ]);
  });

  it("lists each enum and yes-no value on its own sheet", () => {
    expect(sheetRows(workbook, projectImportSheetNames.projectType)).toEqual([
      ["Yazılacak Değer", "Anlamı"],
      [1, "Proje"],
      [2, "CR"],
      [3, "Destek"],
    ]);
    expect(sheetRows(workbook, projectImportSheetNames.projectStatus)).toContainEqual([1, "Analiz"]);
    expect(sheetRows(workbook, projectImportSheetNames.subProjectType)).toContainEqual([2, "Ek kapsam"]);
    expect(sheetRows(workbook, projectImportSheetNames.active)).toContainEqual([0, "Pasif"]);
    expect(sheetRows(workbook, projectImportSheetNames.testData)).toContainEqual([1, "Evet"]);
    expect(sheetRows(workbook, projectImportSheetNames.vesaconsUsers)).toEqual([
      ["Yazılacak Değer", "Anlamı"],
      [1, "Açık"],
      [0, "Kapalı"],
    ]);
    expect(workbook.SheetNames).not.toContain("Enum Tanımları");
  });

  it("puts a second subproject on the same project group", () => {
    const dataRows = sheetRows(workbook, projectImportSheetNames.data);
    const second = dataRows[2] as unknown[];
    expect(second[0]).toBe(1);
    expect(second[1]).toBe("");
    expect(second[23]).toBe("ÖRNEK Alt Proje 2");
    expect(second[24]).toBe(2);
  });
});
