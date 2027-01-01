import type { ActionChange, ActionInput, actionSorts } from '../../../contracts/actions.ts';
import type { ListQuery } from '../../../contracts/list.ts';
import { rejectInvalid, rejectMissing } from '../../errors.ts';
import type { Previews } from '../../previews.ts';
import type { Triggers } from '../triggers.ts';
import { requireHiddenPassword, requireUnlocked, requireVisible, type Viewer } from '../viewer.ts';
import type { ActionsRepository } from './actions.repository.ts';

/** A hidden action asks for the password first, which makes no sense for a search. */
function requireHideable({ hidden, type }: { hidden?: boolean; type: string }) {
    if (hidden && type !== 'redirect') rejectInvalid('Only redirects can be hidden.');
}

export function createActionsService({
    repository,
    triggers,
    previews,
}: {
    repository: ActionsRepository;
    triggers: Triggers;
    previews: Previews;
}) {
    function get(viewer: Viewer, id: number) {
        const action = repository.get(viewer.user.id, id) ?? rejectMissing('action');
        return requireVisible(action, viewer);
    }

    return {
        list(viewer: Viewer, query: ListQuery<(typeof actionSorts)[number]>) {
            requireUnlocked(query.hidden, viewer);
            return repository.list(viewer.user.id, query);
        },
        get,
        create(viewer: Viewer, value: ActionInput) {
            requireHideable(value);
            requireHiddenPassword(value.hidden, viewer);
            triggers.requireFree(viewer.user.id, value.trigger);
            if (value.type === 'redirect') void previews.prepare(value.url);
            return repository.create({ ...value, userId: viewer.user.id });
        },
        update(viewer: Viewer, id: number, change: ActionChange) {
            const action = get(viewer, id);
            requireHideable({ ...action, ...change });
            requireHiddenPassword(change.hidden, viewer);
            triggers.requireFree(viewer.user.id, change.trigger, { actionId: id });
            return repository.update(viewer.user.id, id, change) ?? rejectMissing('action');
        },
        remove: (viewer: Viewer, ids: number[]) => ({
            deleted: repository.remove(viewer.user.id, ids) || rejectMissing('action'),
        }),
    };
}
