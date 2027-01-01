import { rejectConflict, rejectInvalid } from '../../errors.ts';
import type { Previews } from '../../previews.ts';
import type { createPreviewsRepository } from './previews.repository.ts';

export function createPreviewsService({
    repository,
    previews,
}: {
    repository: ReturnType<typeof createPreviewsRepository>;
    previews: Previews;
}) {
    const busy = new Set<number>();
    return {
        /** Goes on after the answer, as hundreds of screenshots take minutes. */
        prepare(userId: number, section: keyof typeof repository) {
            if (busy.has(userId)) rejectConflict('Previews are already on their way.');
            const urls = repository[section](userId);
            if (urls.length === 0) rejectInvalid('There is nothing to preview yet.');
            busy.add(userId);
            void previews.prepareAll(urls).finally(() => busy.delete(userId));
            return { count: urls.length };
        },
    };
}
