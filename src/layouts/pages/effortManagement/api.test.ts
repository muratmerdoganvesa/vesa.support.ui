import { beforeEach, describe, expect, it, vi } from "vitest";
import { fetchEffortManagementListByStatuses } from "./api";

const axiosMocks = vi.hoisted(() => ({
  get: vi.fn(),
}));

vi.mock("utils/axiosInstance", () => ({
  axiosInstance: { get: axiosMocks.get, post: vi.fn() },
}));

vi.mock("layouts/pages/talepYonetimi/createTicket/api/ticketEffortApi", () => ({
  readEffortApiError: () => "error",
}));

type ListParams = { skip: number; top: number; status?: number };

const itemsByStatus: Record<number, { id: string; sentAt: string }[]> = {
  1: [
    { id: "a", sentAt: "2026-12-05T10:00:00Z" },
    { id: "b", sentAt: "2026-12-01T10:00:00Z" },
  ],
  2: [
    { id: "c", sentAt: "2026-12-04T10:00:00Z" },
    { id: "d", sentAt: "2026-11-30T10:00:00Z" },
  ],
};

describe("fetchEffortManagementListByStatuses", () => {
  beforeEach(() => {
    axiosMocks.get.mockReset();
    axiosMocks.get.mockImplementation((_url: string, config: { params: ListParams }) => {
      const { skip, top, status } = config.params;
      const items = status ? itemsByStatus[status] ?? [] : [];
      return Promise.resolve({
        data: {
          count: items.length,
          totalInvoiceHours: items.length * 8,
          canViewAllRecords: true,
          items: items.slice(skip, skip + top),
        },
      });
    });
  });

  it("passes a single status straight through to the list endpoint", async () => {
    const result = await fetchEffortManagementListByStatuses({ skip: 0, top: 20 }, [2]);

    expect(axiosMocks.get).toHaveBeenCalledTimes(1);
    expect(axiosMocks.get.mock.calls[0][1].params.status).toBe(2);
    expect(result.items?.map((item) => item.id)).toEqual(["c", "d"]);
  });

  it("omits the status filter when no status is given", async () => {
    await fetchEffortManagementListByStatuses({ skip: 0, top: 20 }, []);

    expect(axiosMocks.get.mock.calls[0][1].params.status).toBeUndefined();
  });

  it("merges statuses by sent date and pages over the combined set", async () => {
    const firstPage = await fetchEffortManagementListByStatuses({ skip: 0, top: 3 }, [1, 2]);
    const secondPage = await fetchEffortManagementListByStatuses({ skip: 3, top: 3 }, [1, 2]);

    expect(firstPage.items?.map((item) => item.id)).toEqual(["a", "c", "b"]);
    expect(secondPage.items?.map((item) => item.id)).toEqual(["d"]);
    expect(firstPage.count).toBe(4);
    expect(firstPage.totalInvoiceHours).toBe(32);
  });

  it("requests enough rows from every status to fill the requested page", async () => {
    await fetchEffortManagementListByStatuses({ skip: 20, top: 20 }, [1, 2]);

    const requestedParams = axiosMocks.get.mock.calls.map((call) => call[1].params);
    expect(requestedParams).toEqual([
      expect.objectContaining({ status: 1, skip: 0, top: 40 }),
      expect.objectContaining({ status: 2, skip: 0, top: 40 }),
    ]);
  });
});
