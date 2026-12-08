export const DEFAULT_BOARD_BASE = "/board/default";

export const getBoardBasePath = (pathname: string): string => {
  const withoutCard = pathname.replace(/\/card\/[^/]+\/?$/, "");
  if (withoutCard.startsWith("/board/")) {
    return withoutCard.replace(/\/$/, "") || DEFAULT_BOARD_BASE;
  }
  if (withoutCard === "/kanban" || withoutCard.startsWith("/kanban/")) {
    return "/kanban";
  }
  return DEFAULT_BOARD_BASE;
};

export const getCardDeepLinkPath = (pathname: string, cardId: string): string => {
  const base = getBoardBasePath(pathname);
  if (base.startsWith("/board/")) {
    return `${base}/card/${cardId}`;
  }
  // Prefer the shareable /board/default/card/:id format used in mails/notifications.
  return `${DEFAULT_BOARD_BASE}/card/${cardId}`;
};
