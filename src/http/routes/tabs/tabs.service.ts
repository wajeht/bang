import type { ListQuery } from '../../../contracts/list.ts';
import type { TabInput, TabItemInput, tabSorts } from '../../../contracts/tabs.ts';
import { rejectMissing } from '../../errors.ts';
import type { Previews } from '../../clients/previews.ts';
import type { Triggers } from '../triggers.ts';
import type { TabsRepository } from './tabs.repository.ts';

export function createTabsService({
    repository,
    triggers,
    previews,
}: {
    repository: TabsRepository;
    triggers: Triggers;
    previews: Previews;
}) {
    const get = (userId: number, id: number) =>
        repository.get(userId, id) ?? rejectMissing('tab group');

    return {
        list: (userId: number, query: ListQuery<(typeof tabSorts)[number]>) =>
            repository.list(userId, query),
        get,
        create(userId: number, value: TabInput) {
            triggers.requireFree(userId, value.trigger);
            return repository.create({ ...value, userId });
        },
        update(userId: number, id: number, change: Partial<TabInput>) {
            triggers.requireFree(userId, change.trigger, { tabId: id });
            return repository.update(userId, id, change) ?? rejectMissing('tab group');
        },
        remove: (userId: number, ids: number[]) => ({
            deleted: repository.remove(userId, ids) || rejectMissing('tab group'),
        }),
        addItem(userId: number, id: number, value: TabItemInput) {
            const item = repository.addItem(get(userId, id).id, value);
            void previews.prepare(value.url);
            return item;
        },
        updateItem: (userId: number, id: number, itemId: number, change: Partial<TabItemInput>) =>
            repository.updateItem(get(userId, id).id, itemId, change) ?? rejectMissing('tab'),
        removeItem: (userId: number, id: number, itemId: number) =>
            repository.removeItem(get(userId, id).id, itemId) ?? rejectMissing('tab'),
    };
}

export type TabsService = ReturnType<typeof createTabsService>;
