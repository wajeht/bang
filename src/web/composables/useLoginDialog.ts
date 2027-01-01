import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';

/** Opens the login over the home page, and `next` once it is done. */
export function askLogin(next: string) {
    return { path: '/', query: { login: next } };
}

/** The address says whether the dialog is open, so it can sit on top of any page. */
export function useLoginDialog() {
    const route = useRoute();
    const router = useRouter();
    /** The page to open after logging in. */
    const next = computed(() => {
        const { login } = route.query;
        return typeof login === 'string' ? login : undefined;
    });
    const open = computed({
        get: () => next.value !== undefined,
        set: (isOpen) => {
            const { login: _, ...query } = route.query;
            if (isOpen) {
                void router.push({ query: { ...query, login: '/actions' }, hash: route.hash });
            } else {
                void router.replace({ query, hash: route.hash });
            }
        },
    });
    return { open, next };
}
