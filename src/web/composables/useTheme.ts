import { useColorMode } from '@vueuse/core';
import { computed, watch } from 'vue';
import { api, readResponse } from '../api.ts';
import { loginQuery, queryClient } from '../queries.ts';
import { useLogin } from './useLogin.ts';

/** People keep their theme on every device. Everyone else keeps it in this browser. */
export function useTheme() {
    const { account } = useLogin();
    const mode = useColorMode({ emitAuto: true });
    const isDark = computed(() => mode.state.value === 'dark');

    watch(
        () => account.value?.theme,
        (theme) => {
            if (theme) mode.value = theme === 'system' ? 'auto' : theme;
        },
        { immediate: true },
    );

    async function toggle() {
        const theme = isDark.value ? 'light' : 'dark';
        mode.value = theme;
        if (!account.value) return;
        const user = await readResponse(api.account.$patch({ json: { theme } }));
        queryClient.setQueryData(loginQuery.queryKey, (login) => login && { ...login, user });
    }

    return { isDark, toggle };
}
