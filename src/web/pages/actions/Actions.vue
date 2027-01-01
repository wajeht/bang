<script setup lang="ts">
import { Eye, EyeOff, PanelsTopLeft, Pencil } from '@lucide/vue';
import { keepPreviousData, useQuery } from '@tanstack/vue-query';
import { ref } from 'vue';
import { api, readResponse } from '@/api.ts';
import ListPage from '@/components/list/ListPage.vue';
import MarkedText from '@/components/MarkedText.vue';
import RowMarks from '@/components/RowMarks.vue';
import TabPicker from '@/components/TabPicker.vue';
import { Badge } from '@/components/ui/badge';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import UrlLink from '@/components/UrlLink.vue';
import { useDates } from '@/composables/useDates.ts';
import { useList } from '@/composables/useList.ts';
import { useLogin } from '@/composables/useLogin.ts';
import { useSave } from '@/composables/useSave.ts';
import { numberText } from '@/format.ts';
import type { Action } from '@/types.ts';
import { actionSorts } from '../../../contracts/actions.ts';
import ActionDialog from './ActionDialog.vue';

const labels = {
    name: 'Name',
    trigger: 'Trigger',
    url: 'Address',
    type: 'Type',
    usageCount: 'Used',
    lastUsedAt: 'Last used',
    createdAt: 'Created',
};

const { account } = useLogin();
const { dateTime } = useDates();
const { save } = useSave();
const list = useList('actions', actionSorts);
const query = useQuery({
    queryKey: ['actions', list.query],
    queryFn: () => readResponse(api.actions.$get({ query: list.query.value })),
    placeholderData: keepPreviousData,
});
const editing = ref<Action>();
const isOpen = ref(false);
const tabPage = ref<{ title: string; url: string }>();

function edit(action?: Action) {
    editing.value = action;
    isOpen.value = true;
}
function toggleHidden({ id, hidden }: Action) {
    const request = { param: { id: String(id) }, json: { hidden: !hidden } };
    void save(
        () => api.actions[':id'].$patch(request),
        hidden ? 'Action is visible again' : 'Action hidden',
    );
}
</script>
<template>
    <ListPage
        title="Actions"
        text="Your own triggers for searching and opening pages"
        noun="action"
        :list="list"
        :query="query"
        :labels="labels"
        :widths="{ name: 'w-2/5', url: 'w-3/5' }"
        :brief="['trigger', 'url']"
        :name-of="(action) => action.name"
        :remove-rows="(ids) => api.actions.$delete({ json: { ids } })"
        has-hidden
        previews="actions"
        can-create
        @create="edit()"
    >
        <template #empty
            >Type <code>!add trigger https://example.com</code> in the search box, or</template
        >
        <template #cell-name="{ row, q }"
            ><RowMarks :row="row" /><UrlLink
                v-if="row.type === 'redirect'"
                :url="row.url"
                :text="row.name"
                :q="q"
                plain /><MarkedText v-else :text="row.name" :q="q"
        /></template>
        <template #cell-trigger="{ row, q }"
            ><Badge variant="secondary" class="font-mono"
                ><MarkedText :text="row.trigger" :q="q" /></Badge
        ></template>
        <template #cell-url="{ row, q }"><UrlLink :url="row.url" :q="q" /></template>
        <template #cell-type="{ row }">{{ row.type }}</template>
        <template #cell-usageCount="{ row }"
            ><span class="tabular-nums">{{ numberText(row.usageCount) }}</span></template
        >
        <template #cell-lastUsedAt="{ row }">{{
            row.lastUsedAt ? dateTime(row.lastUsedAt) : 'Never'
        }}</template>
        <template #cell-createdAt="{ row }">{{ dateTime(row.createdAt) }}</template>
        <template #menu="{ row }">
            <DropdownMenuItem @select="edit(row)"><Pencil />Edit</DropdownMenuItem>
            <DropdownMenuItem @select="tabPage = { title: row.name, url: row.url }"
                ><PanelsTopLeft />Add to a tab group</DropdownMenuItem
            >
            <DropdownMenuItem
                v-if="account?.hasHiddenPassword && row.type === 'redirect'"
                @select="toggleHidden(row)"
                ><Eye v-if="row.hidden" /><EyeOff v-else />{{
                    row.hidden ? 'Stop hiding' : 'Hide'
                }}</DropdownMenuItem
            >
        </template>
    </ListPage>
    <ActionDialog v-if="isOpen" v-model:open="isOpen" :action="editing" />
    <TabPicker v-model="tabPage" />
</template>
