/**
 * Menu permissions are stored as top-level paths (e.g. /kanban).
 * Some screens share the same page under an alias URL used for deep links.
 */
const PATH_ALIASES: Record<string, readonly string[]> = {
  // Kanban card deep links use /board/default/card/:id (mails/share URLs).
  "/board": ["/kanban"],
};

export const normalizeRoutePath = (url: string): string =>
  "/" + url.split("/").filter(Boolean).slice(0, 1).join("/");

export const hasRouteAccess = (
  currentPath: string,
  permissionHrefs: Array<string | null | undefined>
): boolean => {
  const normalizedPath = normalizeRoutePath(currentPath);
  const permissionPaths = permissionHrefs
    .filter((href): href is string => typeof href === "string" && href.length > 0)
    .map(normalizeRoutePath);

  if (permissionPaths.includes(normalizedPath)) {
    return true;
  }

  const aliases = PATH_ALIASES[normalizedPath] ?? [];
  return aliases.some((alias) => permissionPaths.includes(alias));
};
