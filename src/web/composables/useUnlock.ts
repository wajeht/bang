import { ref } from 'vue';
import { api } from '../api.ts';
import { useSave } from './useSave.ts';

/** Shows hidden items for a while. */
export function useUnlock() {
    const { save, busy } = useSave();
    const password = ref('');
    async function unlock() {
        const json = { password: password.value };
        const result = await save(() => api.auth.unlock.$post({ json }));
        password.value = '';
        return !!result;
    }
    return { password, unlock, busy };
}
