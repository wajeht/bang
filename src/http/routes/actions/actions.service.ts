import type { ActionChange, ActionInput, actionSorts } from '../../../contracts/actions.ts';
import type { ListQuery } from '../../../contracts/list.ts';
import { rejectInvalid, rejectMissing } from '../../errors.ts';
import { shortUrl, type PageTitles } from '../../clients/page-titles.ts';
import type { Previews } from '../../clients/previews.ts';
import type { Triggers } from '../triggers.ts';
import { requireHiddenPassword, requireUnlocked, requireVisible, type Viewer } from '../viewer.ts';
import type { Action, ActionsRepository } from './actions.repository.ts';

/** A hidden action asks for the password first, which makes no sense for a search. */
function requireHideable({ hidden, type }: { hidden?: boolean; type: string }) {
    if (hidden && type !== 'redirect') rejectInvalid('Only redirects can be hidden.');
}

export function createActionsService({
    repository,
    triggers,
    titles,
    previews,
}: {
    repository: ActionsRepository;
    triggers: Triggers;
    titles: PageTitles;
    previews: Previews;
}) {
    function get(viewer: Viewer, id: number) {
        const action = repository.get(viewer.user.id, id) ?? rejectMissing('action');
        return requireVisible(action, viewer);
    }
    function create(viewer: Viewer, value: ActionInput) {
        requireHideable(value);
        requireHiddenPassword(value.hidden, viewer);
        triggers.requireFree(viewer.user.id, value.trigger);
        if (value.type === 'redirect') void previews.prepare(value.url);
        return repository.create({ ...value, userId: viewer.user.id });
    }
    function update(viewer: Viewer, id: number, change: ActionChange) {
        const action = get(viewer, id);
        requireHideable({ ...action, ...change });
        requireHiddenPassword(change.hidden, viewer);
        triggers.requireFree(viewer.user.id, change.trigger, { actionId: id });
        return repository.update(viewer.user.id, id, change) ?? rejectMissing('action');
    }
    /** Names an action after its page. */
    async function addName({ id, userId, url }: Action) {
        const name = await titles.find(url);
        if (name) repository.update(userId, id, { name });
    }

    return {
        list(viewer: Viewer, query: ListQuery<(typeof actionSorts)[number]>) {
            requireUnlocked(query.hidden, viewer);
            return repository.list(viewer.user.id, query);
        },
        get,
        create,
        update,
        /** For the search box, which only knows the trigger and the address. */
        add(viewer: Viewer, value: Pick<ActionInput, 'trigger' | 'url' | 'hidden'>) {
            void addName(create(viewer, { ...value, name: shortUrl(value.url), type: 'redirect' }));
        },
        change(viewer: Viewer, id: number, change: Pick<ActionChange, 'trigger' | 'url'>) {
            const action = update(viewer, id, change);
            if (!change.url) return;
            void addName(action);
            void previews.prepare(change.url);
        },
        markUsed: repository.markUsed,
        remove: (viewer: Viewer, ids: number[]) => ({
            deleted: repository.remove(viewer.user.id, ids) || rejectMissing('action'),
        }),
    };
}

export type ActionsService = ReturnType<typeof createActionsService>;
