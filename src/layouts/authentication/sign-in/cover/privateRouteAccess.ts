/** First path segment used by PrivateRoute permission checks. */
export const getNormalizedPath = (pathname: string): string =>
  "/" + pathname.split("/").slice(1, 2).join("/");

export const normalizePermissionUrl = (url: string): string =>
  "/" + url.split("/").slice(1, 2).join("/");

/** Menu routes that should unlock a given app path prefix. */
const PATH_ALIASES: Record<string, string[]> = {
  "/board": ["/board", "/kanban"],
  "/kanban": ["/kanban", "/board"],
};

export const getAllowedPermissionPaths = (normalizedPath: string): string[] =>
  PATH_ALIASES[normalizedPath] ?? [normalizedPath];

export const hasMenuAccess = (
  pathname: string,
  permissionHrefs: Array<string | null | undefined>
): boolean => {
  const normalizedPath = getNormalizedPath(pathname);
  const allowed = getAllowedPermissionPaths(normalizedPath);
  return permissionHrefs.some((href) =>
    allowed.includes(normalizePermissionUrl(href ?? ""))
  );
};
