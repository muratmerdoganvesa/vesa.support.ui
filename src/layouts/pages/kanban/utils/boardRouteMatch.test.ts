import { describe, expect, it } from "vitest";
import { matchRoutes } from "react-router-dom";

const routes = [
  { path: "/" },
  { path: "/kanban" },
  { path: "/kanban/card/:cardId" },
  { path: "/board/:boardKey" },
  { path: "/board/:boardKey/card/:cardId" },
  { path: "*" },
];

describe("board deep-link route matching", () => {
  it("matches /board/default/card/:id instead of the catch-all", () => {
    const matches = matchRoutes(
      routes,
      "/board/default/card/e77df7a3-dc51-4a92-ad7d-242352f2febc"
    );

    expect(matches).not.toBeNull();
    expect(matches?.[0]?.route.path).toBe("/board/:boardKey/card/:cardId");
    expect(matches?.[0]?.params).toEqual({
      boardKey: "default",
      cardId: "e77df7a3-dc51-4a92-ad7d-242352f2febc",
    });
  });
});
