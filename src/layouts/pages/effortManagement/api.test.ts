import { beforeEach, describe, expect, it, vi } from "vitest";
import { fetchEffortManagementQueue } from "./api";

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

describe("fetchEffortManagementQueue", () => {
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

  it("returns a single status queue sorted oldest first", async () => {
    const items = await fetchEffortManagementQueue({}, [2]);

    expect(items.map((item) => item.id)).toEqual(["d", "c"]);
  });

  it("merges several statuses into one list sorted oldest first", async () => {
    const items = await fetchEffortManagementQueue({}, [1, 2]);

    expect(items.map((item) => item.id)).toEqual(["d", "b", "c", "a"]);
  });

  it("omits the status filter when no status is given", async () => {
    await fetchEffortManagementQueue({}, []);

    expect(axiosMocks.get.mock.calls[0][1].params.status).toBeUndefined();
  });

  it("fetches every page of a queue before sorting", async () => {
    const manyItems = Array.from({ length: 250 }, (_, index) => ({
      id: `r${index}`,
      sentAt: new Date(Date.UTC(2026, 0, 1 + index)).toISOString(),
    }));
    itemsByStatus[3] = manyItems;

    const items = await fetchEffortManagementQueue({}, [3]);

    expect(items).toHaveLength(250);
    expect(items[0].id).toBe("r0");
    expect(items[249].id).toBe("r249");
    delete itemsByStatus[3];
  });
});
