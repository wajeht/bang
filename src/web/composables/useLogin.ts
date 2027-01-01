import { useQuery } from '@tanstack/vue-query';
import { computed } from 'vue';
import { loginQuery, siteQuery } from '../queries.ts';

export function useLogin() {
    const { data } = useQuery(loginQuery);
    return {
        account: computed(() => data.value?.user ?? null),
        /** Hidden items are visible for a while after entering their password. */
        unlocked: computed(() => data.value?.unlocked ?? false),
    };
}

/** How this installation looks. */
export function useSite() {
    return useQuery(siteQuery).data;
}
