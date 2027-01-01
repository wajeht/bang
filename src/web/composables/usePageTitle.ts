import { useTitle } from '@vueuse/core';
import { toValue, type MaybeRefOrGetter } from 'vue';
import { useSite } from './useLogin.ts';

/** Names the browser tab after the page and the site. */
export function usePageTitle(title?: MaybeRefOrGetter<string>) {
    const site = useSite();
    useTitle(() => [toValue(title), site.value?.name ?? 'Bang'].filter(Boolean).join(' · '));
}
