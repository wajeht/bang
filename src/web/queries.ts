import { QueryCache, QueryClient, queryOptions } from '@tanstack/vue-query';
import { api, readResponse, type ApiError } from './api.ts';

/** Who is logged in, and whether hidden items are unlocked. */
export const loginQuery = queryOptions({
    queryKey: ['login'],
    staleTime: Infinity,
    queryFn: () => readResponse(api.auth.me.$get()),
});

export const siteQuery = queryOptions({
    queryKey: ['site'],
    staleTime: Infinity,
    queryFn: () => readResponse(api.site.$get()),
});

export const queryClient: QueryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
    queryCache: new QueryCache({ onError: handleError }),
});

/** Once a login has ended, nothing that was loaded with it may stay. */
export function forgetLogin() {
    queryClient.setQueryData(loginQuery.queryKey, { user: null, unlocked: false });
    queryClient.removeQueries({
        predicate: ({ queryKey }) => queryKey[0] !== 'login' && queryKey[0] !== 'site',
    });
}

export function handleError(error: ApiError) {
    if (error.status === 401) forgetLogin();
    // Hidden items may have locked themselves again.
    if (error.status === 403) void queryClient.invalidateQueries(loginQuery);
}
