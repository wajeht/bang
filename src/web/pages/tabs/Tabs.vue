<script setup lang="ts">
import { ExternalLink, Pencil, Plus } from '@lucide/vue';
import { keepPreviousData, useQuery } from '@tanstack/vue-query';
import { ref } from 'vue';
import { api, readResponse } from '@/api.ts';
import ListPage from '@/components/list/ListPage.vue';
import MarkedText from '@/components/MarkedText.vue';
import { Badge } from '@/components/ui/badge';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { useDates } from '@/composables/useDates.ts';
import { useList } from '@/composables/useList.ts';
import type { TabGroup } from '@/types.ts';
import { tabSorts } from '../../../contracts/tabs.ts';
import TabDialog from './TabDialog.vue';
import TabItemDialog from './TabItemDialog.vue';
import TabItems from './TabItems.vue';

const labels = { title: 'Title', trigger: 'Trigger', itemCount: 'Pages', createdAt: 'Created' };

const { dateTime } = useDates();
const list = useList('tabs', tabSorts);
const query = useQuery({
    queryKey: ['tabs', list.query],
    queryFn: () => readResponse(api.tabs.$get({ query: list.query.value })),
    placeholderData: keepPreviousData,
});
const editing = ref<TabGroup>();
const isOpen = ref(false);
const growing = ref<TabGroup>();

function edit(group?: TabGroup) {
    editing.value = group;
    isOpen.value = true;
}
</script>
<template>
    <ListPage
        title="Tab groups"
        text="Pages that open together. Your browser has to allow pop-ups for this site."
        noun="tab group"
        :list="list"
        :query="query"
        :labels="labels"
        :widths="{ title: 'w-1/3', trigger: 'w-1/3', itemCount: 'w-1/3' }"
        :brief="['trigger']"
        :name-of="(group) => group.title"
        :remove-rows="(ids) => api.tabs.$delete({ json: { ids } })"
        previews="tabs"
        can-create
        @create="edit()"
    >
        <template #empty
            >Create a group, add pages to it, then open all of them with its trigger.</template
        >
        <template #cell-title="{ row, q }"
            ><RouterLink
                v-if="row.itemCount"
                :to="`/tabs/${row.id}/launch`"
                class="underline-offset-4 hover:underline"
                ><MarkedText :text="row.title" :q="q" /></RouterLink
            ><MarkedText v-else :text="row.title" :q="q"
        /></template>
        <template #cell-trigger="{ row, q }"
            ><Badge variant="secondary" class="font-mono"
                ><MarkedText :text="row.trigger" :q="q" /></Badge
        ></template>
        <template #cell-itemCount="{ row }">{{ row.itemCount }}</template>
        <template #cell-createdAt="{ row }">{{ dateTime(row.createdAt) }}</template>
        <template #details="{ row, q }"><TabItems :group="row" :q="q" /></template>
        <template #menu="{ row }">
            <DropdownMenuItem v-if="row.itemCount" as-child
                ><RouterLink :to="`/tabs/${row.id}/launch`"
                    ><ExternalLink />Open all pages</RouterLink
                ></DropdownMenuItem
            >
            <DropdownMenuItem @select="growing = row"><Plus />Add a page</DropdownMenuItem>
            <DropdownMenuItem @select="edit(row)"><Pencil />Edit</DropdownMenuItem>
        </template>
    </ListPage>
    <TabDialog v-if="isOpen" v-model:open="isOpen" :group="editing" />
    <TabItemDialog v-if="growing" open :group="growing" @update:open="growing = undefined" />
</template>
