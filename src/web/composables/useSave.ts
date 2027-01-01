import { useQueryClient } from '@tanstack/vue-query';
import { nextTick, ref } from 'vue';
import { toast } from 'vue-sonner';
import { readResponse } from '../api.ts';
import { handleError } from '../queries.ts';

/** Sends a change, then reloads what is on the page. */
export function useSave() {
    const cache = useQueryClient();
    const busy = ref(false);

    async function save<T>(
        request: () => Parameters<typeof readResponse<T>>[0],
        message?: string,
        /** Goes to another page first, when the one that is open was about what got deleted. */
        leave?: () => Promise<unknown>,
    ): Promise<T | undefined> {
        if (busy.value) return;
        busy.value = true;
        try {
            const result = await readResponse(request());
            if (leave) {
                await leave();
                await nextTick();
            }
            await cache.invalidateQueries();
            if (message) toast.success(message);
            return result;
        } catch (error) {
            if (!(error instanceof Error)) throw error;
            toast.error(error.message);
            handleError(error);
        } finally {
            busy.value = false;
        }
    }
    return { save, busy };
}
