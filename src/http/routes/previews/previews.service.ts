import type { PreviewSection } from '../../../contracts/previews.ts';
import { bangPages } from '../../catalog/list.ts';
import { rejectConflict, rejectInvalid } from '../../errors.ts';
import type { Previews } from '../../clients/previews.ts';
import type { createPreviewsRepository } from './previews.repository.ts';

const recentMs = 7 * 86_400_000;
/** Gives the screenshot service a break between batches. */
const pauseMs = 2000;

export function createPreviewsService({
    repository,
    previews,
}: {
    repository: ReturnType<typeof createPreviewsRepository>;
    previews: Previews;
}) {
    const busy = new Set<number | 'catalog'>();
    /** Goes on after the answer, as hundreds of screenshots take minutes. */
    function start(owner: number | 'catalog', urls: string[], pause = 0) {
        if (busy.has(owner)) rejectConflict('Previews are already on their way.');
        if (urls.length === 0) rejectInvalid('There is nothing to preview yet.');
        busy.add(owner);
        void previews.prepareAll(urls, pause).finally(() => busy.delete(owner));
        return { count: urls.length };
    }
    return {
        prepare: (userId: number, section: PreviewSection) =>
            start(userId, repository[section](userId)),
        /** Services forget screenshots after a while, so recent pages are made again. */
        prepareRecent: () =>
            previews.prepareAll(repository.changedSince(Date.now() - recentMs), pauseMs),
        prepareCatalog: () => start('catalog', bangPages, pauseMs),
    };
}
