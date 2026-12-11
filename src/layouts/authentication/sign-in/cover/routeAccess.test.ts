import { describe, expect, it } from "vitest";
import { hasRouteAccess, normalizeRoutePath } from "./routeAccess";

describe("normalizeRoutePath", () => {
  it("keeps the first path segment", () => {
    expect(normalizeRoutePath("/kanban")).toBe("/kanban");
    expect(normalizeRoutePath("/board/default/card/abc")).toBe("/board");
    expect(normalizeRoutePath("/tickets/detail/1")).toBe("/tickets");
  });

  it("handles hrefs without a leading slash", () => {
    expect(normalizeRoutePath("kanban")).toBe("/kanban");
  });
});

describe("hasRouteAccess", () => {
  it("allows an exact menu permission match", () => {
    expect(hasRouteAccess("/kanban", ["/kanban"])).toBe(true);
    expect(hasRouteAccess("/kanban/card/1", ["/kanban"])).toBe(true);
  });

  it("allows /board deep links when the user has /kanban permission", () => {
    expect(hasRouteAccess("/board/default/card/abc", ["/kanban"])).toBe(true);
    expect(hasRouteAccess("/board/default", ["/profile/profile-overview", "/kanban"])).toBe(true);
  });

  it("denies /board when the user does not have /kanban permission", () => {
    expect(hasRouteAccess("/board/default/card/abc", ["/profile/profile-overview"])).toBe(false);
    expect(hasRouteAccess("/board/default", [])).toBe(false);
  });

  it("ignores null or empty permission hrefs", () => {
    expect(hasRouteAccess("/kanban", [null, undefined, "", "/kanban"])).toBe(true);
  });
});
