import { bangPages } from '../../catalog/list.ts';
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
    const busy = new Set<number | 'catalog'>();
    /** Goes on after the answer, as hundreds of screenshots take minutes. */
    function start(owner: number | 'catalog', urls: string[], pauseMs = 0) {
        if (busy.has(owner)) rejectConflict('Previews are already on their way.');
        if (urls.length === 0) rejectInvalid('There is nothing to preview yet.');
        busy.add(owner);
        void previews.prepareAll(urls, pauseMs).finally(() => busy.delete(owner));
        return { count: urls.length };
    }
    return {
        prepare: (userId: number, section: keyof typeof repository) =>
            start(userId, repository[section](userId)),
        prepareCatalog: () => start('catalog', bangPages, 2000),
    };
}
