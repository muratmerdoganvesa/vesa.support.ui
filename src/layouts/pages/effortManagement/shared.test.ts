import { describe, expect, it } from "vitest";
import {
  formatRelativeDays,
  getEffortStageIndex,
  getEffortStatusDisplay,
  getEffortWaitingOn,
  isEffortReturned,
} from "./shared";
import { TicketEffortStatus } from "./types";

describe("getEffortStatusDisplay", () => {
  it("names the holder of every effort status", () => {
    expect(getEffortStatusDisplay(TicketEffortStatus.SentToEffortManager)).toEqual({
      label: "Proje yönetimi",
      detail: "Üstlenilmedi",
    });
    expect(getEffortStatusDisplay(TicketEffortStatus.WaitingCustomerApproval)?.label).toBe("Müşteri");
    expect(getEffortStatusDisplay(TicketEffortStatus.MailEffortRequested)?.detail).toBe("Mail onayı");
    expect(getEffortStatusDisplay(TicketEffortStatus.ReturnedToDepartment)?.label).toBe("Departman");
    expect(getEffortStatusDisplay(TicketEffortStatus.CustomerApproved)?.label).toBe("Tamamlandı");
  });

  it("returns undefined for unknown statuses", () => {
    expect(getEffortStatusDisplay(undefined)).toBeUndefined();
    expect(getEffortStatusDisplay(99)).toBeUndefined();
  });
});

describe("getEffortStageIndex", () => {
  it("maps every effort status to its workflow stage", () => {
    expect(getEffortStageIndex(TicketEffortStatus.SentToEffortManager)).toBe(1);
    expect(getEffortStageIndex(TicketEffortStatus.UnderReview)).toBe(1);
    expect(getEffortStageIndex(TicketEffortStatus.WaitingCustomerApproval)).toBe(2);
    expect(getEffortStageIndex(TicketEffortStatus.MailEffortRequested)).toBe(2);
    expect(getEffortStageIndex(TicketEffortStatus.CustomerApproved)).toBe(3);
    expect(getEffortStageIndex(TicketEffortStatus.ReturnedToDepartment)).toBe(0);
    expect(getEffortStageIndex(TicketEffortStatus.CustomerRejected)).toBe(0);
    expect(getEffortStageIndex(undefined)).toBe(0);
  });
});

describe("isEffortReturned", () => {
  it("treats both return and rejection as returned", () => {
    expect(isEffortReturned(TicketEffortStatus.ReturnedToDepartment)).toBe(true);
    expect(isEffortReturned(TicketEffortStatus.CustomerRejected)).toBe(true);
    expect(isEffortReturned(TicketEffortStatus.UnderReview)).toBe(false);
  });
});

describe("getEffortWaitingOn", () => {
  it("names the person or role the record is waiting on", () => {
    expect(getEffortWaitingOn({ status: TicketEffortStatus.SentToEffortManager })).toBe(
      "Efor yöneticisi (üstlenilmedi)"
    );
    expect(
      getEffortWaitingOn({ status: TicketEffortStatus.UnderReview, effortManagerUserName: "Ayşe Yılmaz" })
    ).toBe("Ayşe Yılmaz");
    expect(
      getEffortWaitingOn({
        status: TicketEffortStatus.MailEffortRequested,
        customerApprovedByUserName: "Mehmet Kaya",
      })
    ).toBe("Mehmet Kaya");
    expect(getEffortWaitingOn({ status: TicketEffortStatus.WaitingCustomerApproval })).toBe("Müşteri");
    expect(
      getEffortWaitingOn({
        status: TicketEffortStatus.ReturnedToDepartment,
        departmentManagerName: "Burak Şen",
      })
    ).toBe("Burak Şen");
    expect(getEffortWaitingOn({ status: TicketEffortStatus.CustomerApproved })).toBe("—");
  });
});

describe("formatRelativeDays", () => {
  const now = new Date("2026-12-06T12:00:00");

  it("formats calendar day differences in Turkish", () => {
    expect(formatRelativeDays("2026-12-06T08:00:00", now)).toBe("Bugün");
    expect(formatRelativeDays("2026-12-05T23:00:00", now)).toBe("Dün");
    expect(formatRelativeDays("2026-12-01T09:00:00", now)).toBe("5 gün önce");
  });

  it("returns a dash for missing or invalid dates", () => {
    expect(formatRelativeDays(null, now)).toBe("—");
    expect(formatRelativeDays("not-a-date", now)).toBe("—");
  });
});
