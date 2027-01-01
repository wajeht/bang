import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';

/** The page of a list. It is part of the address, so going back works. */
export function usePage() {
    const route = useRoute();
    const router = useRouter();
    return computed({
        get: () => Math.max(1, Math.trunc(Number(route.query.page)) || 1),
        set: (page) => void router.push({ query: { ...route.query, page } }),
    });
}
