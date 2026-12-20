import { useQuery } from "react-query";

import getConfiguration from "confiuration";
import { UserApi, UserAppDto } from "api/generated";

/**
 * Shared cache key + fetcher for the logged-in user's detail.
 *
 * GetLoginUserDetail was previously fetched independently from many screens
 * (DashboardNavbar, profile-overview, userTasks, kanban, ...), so the same
 * request fired multiple times per page load. Routing every caller through
 * this single react-query key means the endpoint is hit once and shared from
 * cache for 5 minutes.
 */
export const LOGIN_USER_DETAIL_KEY = "loginUserDetail";

export function useLoginUserDetail() {
  return useQuery<UserAppDto>(
    LOGIN_USER_DETAIL_KEY,
    async () => {
      const res = await new UserApi(getConfiguration()).apiUserGetLoginUserDetailGet();
      return res.data;
    },
    {
      staleTime: 1000 * 60 * 5,
      cacheTime: 1000 * 60 * 60,
      refetchOnMount: false,
      refetchOnWindowFocus: false,
      enabled: !!localStorage.getItem("accessToken"),
    },
  );
}
