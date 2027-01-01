<script setup lang="ts">
import { LayoutGrid, Table2 } from '@lucide/vue';
import { keepPreviousData, useQuery } from '@tanstack/vue-query';
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import { api, readResponse } from '@/api.ts';
import ActionMenu from '@/components/ActionMenu.vue';
import IconButton from '@/components/IconButton.vue';
import ListPage from '@/components/list/ListPage.vue';
import MarkedText from '@/components/MarkedText.vue';
import RowMarks from '@/components/RowMarks.vue';
import { useDates } from '@/composables/useDates.ts';
import { useList } from '@/composables/useList.ts';
import { useLogin } from '@/composables/useLogin.ts';
import { useSave } from '@/composables/useSave.ts';
import { noteSorts } from '../../../contracts/notes.ts';
import NoteItems from './NoteItems.vue';

const labels = {
    title: 'Title',
    content: 'Text',
    createdAt: 'Created',
};

const router = useRouter();
const { account } = useLogin();
const { dateTime } = useDates();
const { save, busy } = useSave();
const list = useList('notes', noteSorts);
const query = useQuery({
    queryKey: ['notes', list.query],
    queryFn: () => readResponse(api.notes.$get({ query: list.query.value })),
    placeholderData: keepPreviousData,
});
const settings = computed(() => account.value?.preferences.notes);
const isCards = computed(() => settings.value?.view === 'card');

async function switchView() {
    if (!settings.value) return;
    const notes = { ...settings.value, view: isCards.value ? 'table' : 'card' } as const;
    await save(() => api.account.preferences.$patch({ json: { notes } }));
}
</script>
<template>
    <ListPage
        title="Notes"
        text="Anything worth writing down"
        noun="note"
        :list="list"
        :query="query"
        :labels="labels"
        :widths="{ title: 'w-1/3', content: 'w-2/3' }"
        :brief="['content']"
        :name-of="(note) => note.title"
        :remove-rows="(ids) => api.notes.$delete({ json: { ids } })"
        has-hidden
        can-create
        @create="router.push('/notes/new')"
    >
        <template #actions>
            <IconButton
                :label="isCards ? 'Show as a table' : 'Show as cards'"
                :disabled="busy"
                @click="switchView"
                ><Table2 v-if="isCards" /><LayoutGrid v-else
            /></IconButton>
        </template>
        <template #empty>Type <code>!note Title | Text</code> in the search box, or</template>
        <template v-if="isCards" #rows="{ rows, q, remove }">
            <ul class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <li
                    v-for="note in rows"
                    :key="note.id"
                    class="hover:bg-muted/40 relative flex min-w-0 flex-col gap-2 rounded-lg border p-4"
                >
                    <div class="-mt-1.5 -mr-2 flex items-center gap-2">
                        <h2 class="min-w-0 flex-1 truncate font-medium">
                            <RowMarks :row="note" /><RouterLink
                                :to="`/notes/${note.id}`"
                                class="after:absolute after:inset-0"
                                ><MarkedText :text="note.title" :q="q"
                            /></RouterLink>
                        </h2>
                        <div class="relative z-10">
                            <ActionMenu :label="`Actions for ${note.title}`" @remove="remove(note)"
                                ><NoteItems :note="note"
                            /></ActionMenu>
                        </div>
                    </div>
                    <p
                        v-if="settings?.columns.includes('content')"
                        class="text-muted-foreground line-clamp-3 text-sm wrap-break-word"
                    >
                        <MarkedText :text="note.preview" :q="q" />
                    </p>
                    <p
                        v-if="settings?.columns.includes('createdAt')"
                        class="text-muted-foreground mt-auto pt-2 text-xs"
                    >
                        {{ dateTime(note.createdAt) }}
                    </p>
                </li>
            </ul>
        </template>
        <template #cell-title="{ row, q }"
            ><RowMarks :row="row" /><RouterLink
                :to="`/notes/${row.id}`"
                class="underline-offset-4 hover:underline"
                ><MarkedText :text="row.title" :q="q" /></RouterLink
        ></template>
        <template #cell-content="{ row, q }"><MarkedText :text="row.preview" :q="q" /></template>
        <template #cell-createdAt="{ row }">{{ dateTime(row.createdAt) }}</template>
        <template #menu="{ row }"><NoteItems :note="row" /></template>
    </ListPage>
</template>
