import { describe, expect, it } from "vitest";
import {
  DEFAULT_BOARD_BASE,
  getBoardBasePath,
  getCardDeepLinkPath,
} from "./deepLinkHelpers";

describe("kanban deep link helpers", () => {
  it("keeps board base when stripping a card segment", () => {
    expect(
      getBoardBasePath("/board/default/card/e77df7a3-dc51-4a92-ad7d-242352f2febc")
    ).toBe(DEFAULT_BOARD_BASE);
  });

  it("keeps /kanban as base for kanban card paths", () => {
    expect(getBoardBasePath("/kanban/card/abc")).toBe("/kanban");
    expect(getBoardBasePath("/kanban")).toBe("/kanban");
  });

  it("builds shareable card URLs from /kanban", () => {
    expect(getCardDeepLinkPath("/kanban", "e77df7a3-dc51-4a92-ad7d-242352f2febc")).toBe(
      "/board/default/card/e77df7a3-dc51-4a92-ad7d-242352f2febc"
    );
  });

  it("keeps the current board key when already on a board path", () => {
    expect(getCardDeepLinkPath("/board/default", "abc-123")).toBe(
      "/board/default/card/abc-123"
    );
  });
});
