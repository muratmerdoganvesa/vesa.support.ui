import { describe, expect, it } from "vitest";
import type { ApproveItemsDto } from "api/generated";
import {
  getWaitingDays,
  isCustomerManDayEnabled,
  isEffortApprovalWorkFlow,
  isManDayEnabledForApproval,
  resolveApprovalMeta,
  stripUidFromWorkFlowInfo,
} from "./approvalTypes";

describe("approvalTypes", () => {
  it("strips UID markers from workFlowInfo cleanly", () => {
    expect(
      stripUidFromWorkFlowInfo("Efor Onayı: #1042 | UID:123e4567-e89b-12d3 | Ayşe Demir")
    ).toBe("Efor Onayı: #1042 | Ayşe Demir");
    expect(stripUidFromWorkFlowInfo("UID:abc-123")).toBe("");
    expect(stripUidFromWorkFlowInfo(null)).toBe("");
  });

  it("classifies effort approvals with effort_manager approve strategy and no ManDay", () => {
    const row: ApproveItemsDto = {
      id: "1",
      ticketNumber: 1042,
      ticketTitle: "SAP entegrasyon eforu",
      workFlowItem: {
        nodeName: "Departman Yöneticisi",
        workflowHead: {
          workflowName: "Efor Onayı",
          workFlowInfo: "Efor Onayı: #1042 | Ayşe Demir | UID:abc",
          createdDate: "2026-12-05T10:00:00Z",
        },
      },
    };

    const meta = resolveApprovalMeta(row, new Date("2026-12-10T10:00:00Z"));
    expect(meta.kind).toBe("effort");
    expect(meta.config.supportsManDay).toBe(false);
    expect(meta.config.approveStrategy).toBe("effort_manager");
    expect(meta.config.detailStrategy).toBe("effort_tab");
    expect(meta.stepName).toBe("Departman Yöneticisi");
    expect(meta.waitingDays).toBe(5);
    expect(meta.detailText).toBe("Efor Onayı: #1042 | Ayşe Demir");
  });

  it("classifies MSP ticket approvals distinctly and keeps ManDay support", () => {
    const row: ApproveItemsDto = {
      id: "2",
      ticketNumber: 2050,
      ticketTitle: "Sunucu geçiş talebi",
      isMsp: true,
      mspClientId: "MSP-88",
      customerRefName: "Acme Holding",
      workFlowItem: {
        workflowHead: {
          workflowName: "Müşteri Talep Onayı",
          workFlowInfo: "Talep #2050 onaya gönderildi",
        },
      },
    };

    const meta = resolveApprovalMeta(row);
    expect(meta.kind).toBe("msp_ticket");
    expect(meta.config.supportsManDay).toBe(true);
    expect(meta.config.approveStrategy).toBe("workflow_continue");
    expect(meta.config.detailStrategy).toBe("ticket_detail");
  });

  it("classifies standard ticket approvals", () => {
    const row: ApproveItemsDto = {
      id: "3",
      ticketNumber: 3010,
      ticketTitle: "Rapor geliştirme",
      isMsp: false,
    };

    const meta = resolveApprovalMeta(row);
    expect(meta.kind).toBe("ticket");
    expect(meta.config.supportsManDay).toBe(true);
    expect(meta.config.detailStrategy).toBe("ticket_detail");
  });

  it("classifies form approvals without ticket as open_detail and without ManDay", () => {
    const row: ApproveItemsDto = {
      id: "4",
      ticketNumber: null,
      workFlowItem: {
        workflowHead: {
          workflowName: "İzin Formu Onayı",
          workFlowInfo: "Yıllık izin formu",
        },
      },
    };

    const meta = resolveApprovalMeta(row);
    expect(meta.kind).toBe("form");
    expect(meta.config.supportsManDay).toBe(false);
    expect(meta.config.detailStrategy).toBe("open_detail");
  });

  it("falls back to generic process approval when no ticket or specific marker exists", () => {
    const row: ApproveItemsDto = {
      id: "5",
      workFlowItem: {
        workflowHead: {
          workflowName: "Satınalma Süreci",
          workFlowInfo: "Donanım tedarik onayı",
        },
      },
    };

    const meta = resolveApprovalMeta(row);
    expect(meta.kind).toBe("generic");
    expect(meta.processName).toBe("Satınalma Süreci");
    expect(meta.config.supportsManDay).toBe(false);
    expect(meta.config.detailStrategy).toBe("open_detail");
  });

  it("detects Turkish casing for effort approval workflows", () => {
    expect(isEffortApprovalWorkFlow("EFOR ONAYI: #123")).toBe(true);
    expect(isEffortApprovalWorkFlow("Talep onayı", "Departman Efor Onayı")).toBe(true);
    expect(isEffortApprovalWorkFlow("Normal talep", "Standart Akış")).toBe(false);
  });

  it("returns null for invalid waiting day dates", () => {
    expect(getWaitingDays("not-a-date")).toBeNull();
    expect(getWaitingDays(null)).toBeNull();
  });

  it("enables ManDay only for configured customers on ticket/MSP approvals", () => {
    expect(isCustomerManDayEnabled("Oyak Çimento")).toBe(true);
    expect(isCustomerManDayEnabled("OYAK")).toBe(true);
    expect(isCustomerManDayEnabled("FLO Mağazacılık")).toBe(true);
    expect(isCustomerManDayEnabled("Norm AZ Yazılım")).toBe(true);
    expect(isCustomerManDayEnabled("NormAZ")).toBe(true);
    expect(isCustomerManDayEnabled("Norm-AZ A.Ş.")).toBe(true);
    expect(isCustomerManDayEnabled("Sanmar Tekstil")).toBe(true);
    expect(isCustomerManDayEnabled("Vesa Danışmanlık")).toBe(false);
    expect(isCustomerManDayEnabled("")).toBe(false);
    expect(isCustomerManDayEnabled(null)).toBe(false);

    const oyakTicket: ApproveItemsDto = {
      id: "10",
      ticketNumber: 8003,
      customerRefName: "Oyak Çimento",
    };
    const floRequesterTicket: ApproveItemsDto = {
      id: "13",
      ticketNumber: 8006,
      customerRefName: "Vesa Danışmanlık",
      workFlowItem: {
        workflowHead: {
          createUser: "destek@flo.com.tr",
        },
      },
    };
    const oyakRequesterTicket: ApproveItemsDto = {
      id: "14",
      ticketNumber: 8007,
      customerRefName: "Vesa Danışmanlık",
      workFlowHead: {
        createUser: "pelin.batuk@oyakcimento.com",
      },
    };
    const otherTicket: ApproveItemsDto = {
      id: "11",
      ticketNumber: 8004,
      customerRefName: "Vesa Danışmanlık",
      workFlowItem: {
        workflowHead: {
          createUser: "sude.akkaya@vesacons.com",
        },
      },
    };
    const oyakEffort: ApproveItemsDto = {
      id: "12",
      ticketNumber: 8005,
      customerRefName: "Oyak Çimento",
      workFlowItem: {
        workflowHead: {
          workflowName: "Efor Onayı",
          workFlowInfo: "Efor Onayı: #8005",
        },
      },
    };

    expect(isManDayEnabledForApproval(oyakTicket)).toBe(true);
    expect(isManDayEnabledForApproval(floRequesterTicket)).toBe(true);
    expect(isManDayEnabledForApproval(oyakRequesterTicket)).toBe(true);
    expect(isManDayEnabledForApproval(otherTicket)).toBe(false);
    expect(isManDayEnabledForApproval(oyakEffort)).toBe(false);
    expect(isManDayEnabledForApproval(otherTicket, ["vesa"])).toBe(true);
  });
});
