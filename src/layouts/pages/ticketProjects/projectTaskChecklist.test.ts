import { describe, expect, it } from "vitest";
import {
  isOnlyEcpModuleSelection,
  readProjectTaskChecklist,
} from "./projectTaskChecklist";

describe("readProjectTaskChecklist", () => {
  it("reads checklist statuses bound to the list item", () => {
    expect(
      readProjectTaskChecklist({
        SystemAccess: 4,
        conceptualApproval: "2",
        UATTestScenarios: null,
        masterDataTemplate: 9,
        authorization: "",
        Integration: 3,
        IsSchemaMigrated: 1,
        isMasterDataMigratedFromLegacySystem: "4",
      }),
    ).toEqual({
      systemAccess: 4,
      conceptualApproval: 2,
      uatTestScenarios: null,
      masterDataTemplate: null,
      authorization: null,
      integration: 3,
      isSchemaMigrated: 1,
      isMasterDataMigratedFromLegacySystem: 4,
    });
  });
});

describe("isOnlyEcpModuleSelection", () => {
  it("is true only when the single selected module is ECP", () => {
    expect(isOnlyEcpModuleSelection(["ECP"])).toBe(true);
    expect(isOnlyEcpModuleSelection([" ecp "])).toBe(true);
    expect(isOnlyEcpModuleSelection(["ECP", "ONB"])).toBe(false);
    expect(isOnlyEcpModuleSelection(["EC"])).toBe(false);
    expect(isOnlyEcpModuleSelection([])).toBe(false);
  });
});
