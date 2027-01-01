<script setup lang="ts">
import { Download, Eye, EyeOff, PanelsTopLeft, Pencil, Pin, PinOff, Zap } from '@lucide/vue';
import { keepPreviousData, useQuery } from '@tanstack/vue-query';
import { ref } from 'vue';
import { api, readResponse } from '@/api.ts';
import ListPage from '@/components/list/ListPage.vue';
import MarkedText from '@/components/MarkedText.vue';
import TabPicker from '@/components/TabPicker.vue';
import { Button } from '@/components/ui/button';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import UrlLink from '@/components/UrlLink.vue';
import { useDates } from '@/composables/useDates.ts';
import { useList } from '@/composables/useList.ts';
import { useLogin } from '@/composables/useLogin.ts';
import { useSave } from '@/composables/useSave.ts';
import type { Bookmark } from '@/types.ts';
import { bookmarkSorts } from '../../../contracts/bookmarks.ts';
import ActionDialog from '../actions/ActionDialog.vue';
import BookmarkDialog from './BookmarkDialog.vue';

const labels = {
    title: 'Title',
    url: 'Address',
    pinned: 'Pinned',
    createdAt: 'Created',
    hidden: 'Hidden',
};

const { account } = useLogin();
const { dateTime } = useDates();
const { save } = useSave();
const list = useList('bookmarks', bookmarkSorts);
const query = useQuery({
    queryKey: ['bookmarks', list.query],
    queryFn: () => readResponse(api.bookmarks.$get({ query: list.query.value })),
    placeholderData: keepPreviousData,
});
const editing = ref<Bookmark>();
const isOpen = ref(false);
const tabPage = ref<{ title: string; url: string }>();
const source = ref<Bookmark>();

function edit(bookmark?: Bookmark) {
    editing.value = bookmark;
    isOpen.value = true;
}
function change({ id }: Bookmark, json: { pinned?: boolean; hidden?: boolean }, message: string) {
    void save(() => api.bookmarks[':id'].$patch({ param: { id: String(id) }, json }), message);
}
</script>
<template>
    <ListPage
        title="Bookmarks"
        text="Pages you want to find again"
        noun="bookmark"
        :list="list"
        :query="query"
        :labels="labels"
        :name-of="(bookmark) => bookmark.title"
        :remove-rows="(ids) => api.bookmarks.$delete({ json: { ids } })"
        has-hidden
        previews="bookmarks"
        can-create
        @create="edit()"
    >
        <template #actions>
            <Button as-child variant="outline" size="icon"
                ><a href="/api/bookmarks/export" aria-label="Export for browsers"><Download /></a
            ></Button>
        </template>
        <template #empty>Type <code>!bm https://example.com</code> in the search box, or</template>
        <template #cell-title="{ row, q }"
            ><Pin v-if="row.pinned" class="mr-1.5 inline size-3.5" aria-label="Pinned" /><MarkedText
                :text="row.title"
                :q="q"
        /></template>
        <template #cell-url="{ row, q }"><UrlLink :url="row.url" :q="q" /></template>
        <template #cell-pinned="{ row }">{{ row.pinned ? 'Yes' : 'No' }}</template>
        <template #cell-createdAt="{ row }">{{ dateTime(row.createdAt) }}</template>
        <template #cell-hidden="{ row }">{{ row.hidden ? 'Yes' : 'No' }}</template>
        <template #menu="{ row }">
            <DropdownMenuItem
                @select="
                    change(
                        row,
                        { pinned: !row.pinned },
                        row.pinned ? 'Bookmark unpinned' : 'Bookmark pinned',
                    )
                "
                ><PinOff v-if="row.pinned" /><Pin v-else />{{
                    row.pinned ? 'Unpin' : 'Pin'
                }}</DropdownMenuItem
            >
            <DropdownMenuItem @select="edit(row)"><Pencil />Edit</DropdownMenuItem>
            <DropdownMenuItem @select="tabPage = { title: row.title, url: row.url }"
                ><PanelsTopLeft />Add to a tab group</DropdownMenuItem
            >
            <DropdownMenuItem @select="source = row"><Zap />Create an action</DropdownMenuItem>
            <DropdownMenuItem
                v-if="account?.hasHiddenPassword"
                @select="
                    change(
                        row,
                        { hidden: !row.hidden },
                        row.hidden ? 'Bookmark is visible again' : 'Bookmark hidden',
                    )
                "
                ><Eye v-if="row.hidden" /><EyeOff v-else />{{
                    row.hidden ? 'Stop hiding' : 'Hide'
                }}</DropdownMenuItem
            >
        </template>
    </ListPage>
    <BookmarkDialog v-if="isOpen" v-model:open="isOpen" :bookmark="editing" />
    <ActionDialog
        v-if="source"
        open
        :name="source.title"
        :url="source.url"
        @update:open="source = undefined"
    />
    <TabPicker v-model="tabPage" />
</template>
