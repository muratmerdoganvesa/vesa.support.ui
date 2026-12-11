import { useRef, useState, useCallback } from "react";
import { OrgChartApi } from "api/generated";
import getConfiguration from "confiuration";

type PhotoCache = Map<string, string | null>;

const MAX_CONCURRENT_PHOTO_FETCHES = 4;

const normalizePhoto = (raw: string | null | undefined): string | null => {
  if (!raw) return null;
  if (raw.startsWith("data:image")) return raw;
  return `data:image/jpeg;base64,${raw}`;
};

export const useUserPhotos = () => {
  const cacheRef = useRef<PhotoCache>(new Map());
  const pendingRef = useRef<Set<string>>(new Set());
  const queueRef = useRef<string[]>([]);
  const activeRef = useRef(0);
  const [, forceUpdate] = useState(0);

  const pump = useCallback(() => {
    while (
      activeRef.current < MAX_CONCURRENT_PHOTO_FETCHES &&
      queueRef.current.length > 0
    ) {
      const userId = queueRef.current.shift()!;
      if (cacheRef.current.has(userId)) {
        pendingRef.current.delete(userId);
        continue;
      }

      activeRef.current += 1;
      const api = new OrgChartApi(getConfiguration());
      api
        .apiOrgChartPhotoUserIdGet(userId)
        .then((res) => {
          cacheRef.current.set(userId, normalizePhoto(res.data as string));
        })
        .catch(() => {
          cacheRef.current.set(userId, null);
        })
        .finally(() => {
          pendingRef.current.delete(userId);
          activeRef.current -= 1;
          forceUpdate((n) => n + 1);
          pump();
        });
    }
  }, []);

  const getPhoto = useCallback(
    (userId: string): string | null | undefined => {
      if (cacheRef.current.has(userId)) return cacheRef.current.get(userId)!;
      if (pendingRef.current.has(userId)) return undefined; // loading

      pendingRef.current.add(userId);
      queueRef.current.push(userId);
      pump();
      return undefined;
    },
    [pump]
  );

  return { getPhoto };
};
