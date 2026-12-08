import { describe, expect, it } from "vitest";
import { hasMenuAccess } from "./privateRouteAccess";

describe("PrivateRoute board deep-link access", () => {
  it("allows /board card deep links when user only has /kanban menu permission", () => {
    expect(
      hasMenuAccess(
        "/board/default/card/a5949221-a98b-43e2-8240-7d8289abeb0e",
        ["/kanban"]
      )
    ).toBe(true);
  });

  it("still denies unrelated paths", () => {
    expect(hasMenuAccess("/board/default/card/abc", ["/tickets"])).toBe(false);
  });

  it("allows /kanban when permission is stored as /board", () => {
    expect(hasMenuAccess("/kanban", ["/board"])).toBe(true);
  });
});
