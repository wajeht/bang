import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import type { Section } from '../../contracts/preferences.ts';
import { useLogin } from './useLogin.ts';

/** What a list shows. All of it is part of the address, so going back works. */
export function useListAddress<Sort extends string>(
    /** What it can be sorted by, starting with the usual one. */
    sorts: readonly [Sort, ...Sort[]],
    usualDirection: 'asc' | 'desc',
    usualPerPage: () => number,
) {
    const route = useRoute();
    const router = useRouter();
    const { unlocked } = useLogin();
    const read = (name: string) => {
        const value = route.query[name];
        return typeof value === 'string' && value ? value : undefined;
    };

    const q = computed(() => read('q') ?? '');
    const page = computed(() => Math.max(1, Math.trunc(Number(read('page'))) || 1));
    const perPage = computed(() => Number(read('perPage')) || usualPerPage());
    const sort = computed(() => sorts.find((name) => name === read('sort')) ?? sorts[0]);
    const direction = computed(() => {
        const value = read('direction');
        return value === 'asc' || value === 'desc' ? value : usualDirection;
    });
    const hidden = computed(() => read('hidden') === 'true' && unlocked.value);

    return {
        q,
        page,
        perPage,
        sort,
        direction,
        hidden,
        /** The row to point out. */
        id: computed(() => Number(read('id')) || undefined),
        /** Ready to be sent. */
        query: computed(() => ({
            q: q.value,
            page: String(page.value),
            perPage: String(perPage.value),
            sort: sort.value,
            direction: direction.value,
            hidden: String(hidden.value),
        })),
        /** Everything but another page starts over on the first one. */
        async show(change: Record<string, string | number | undefined>) {
            const query = { ...route.query, page: undefined, id: undefined, ...change };
            await router[change.q === undefined ? 'push' : 'replace']({ query });
        },
    };
}

/** A list whose columns and length people choose themselves. */
export function useList<Sort extends string>(
    section: Section,
    sorts: readonly [Sort, ...Sort[]],
    usualDirection: 'asc' | 'desc' = 'desc',
) {
    const { account } = useLogin();
    const usualPerPage = () => account.value?.preferences[section].perPage ?? 10;
    return { section, ...useListAddress(sorts, usualDirection, usualPerPage) };
}

export type ListAddress = Omit<ReturnType<typeof useListAddress<string>>, 'query'>;
export type List = ListAddress & { section: Section };
