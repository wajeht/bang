import { useEventListener } from '@vueuse/core';
import { onBeforeRouteLeave } from 'vue-router';
import { useConfirm } from './useConfirm.ts';

/** Asks before leaving a page with changes that would be lost. */
export function useUnsaved(hasChanges: () => boolean) {
    const confirm = useConfirm();
    onBeforeRouteLeave(
        () =>
            !hasChanges() ||
            confirm({
                title: 'Leave without saving?',
                message: 'Your changes will be lost.',
                action: 'Leave',
            }),
    );
    // Closing or reloading the browser tab, where only the browser may ask.
    useEventListener('beforeunload', (event) => {
        if (hasChanges()) event.preventDefault();
    });
}
