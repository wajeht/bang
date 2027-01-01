<script setup lang="ts">
import { keepPreviousData, useQuery } from '@tanstack/vue-query';
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api, readResponse } from '@/api.ts';
import ListSearch from '@/components/list/ListSearch.vue';
import MarkedText from '@/components/MarkedText.vue';
import PageHeader from '@/components/PageHeader.vue';
import QueryState from '@/components/QueryState.vue';
import RowMarks from '@/components/RowMarks.vue';
import TextOrLink from '@/components/TextOrLink.vue';
import { Badge } from '@/components/ui/badge';
import UrlLink from '@/components/UrlLink.vue';
import { useDates } from '@/composables/useDates.ts';
import { countText } from '@/format.ts';
import SearchGroup from './SearchGroup.vue';

const route = useRoute();
const router = useRouter();
const { dateTime } = useDates();
const q = computed(() => String(route.query.q ?? '').trim());
const query = useQuery({
    queryKey: ['search', q],
    queryFn: () => readResponse(api.search.$get({ query: { q: q.value } })),
    enabled: () => !!q.value,
    placeholderData: keepPreviousData,
});
const total = computed(() =>
    q.value && query.data.value
        ? Object.values(query.data.value).reduce((sum, rows) => sum + rows.length, 0)
        : undefined,
);
</script>
<template>
    <div>
        <PageHeader title="Search everything" :count="total">
            <template #actions>
                <ListSearch
                    :q="q"
                    label="Search everything"
                    @search="router.replace({ query: { q: $event || undefined } })"
                />
            </template>
        </PageHeader>
        <p v-if="!q" class="text-muted-foreground">
            Looks through your bookmarks, actions, notes, tab groups and reminders, except for
            hidden ones. From the address bar, type <code>!find</code> and what you’re looking for.
        </p>
        <QueryState v-else v-slot="{ data }" :query="query">
            <p v-if="total === 0" class="text-muted-foreground">Nothing found for “{{ q }}”.</p>
            <div v-else class="grid grid-cols-1 gap-8">
                <SearchGroup
                    v-slot="{ row }"
                    title="Bookmarks"
                    page="/bookmarks"
                    :rows="data.bookmarks"
                    :name-of="(row) => row.title"
                >
                    <span class="truncate font-medium"
                        ><RowMarks :row="row" /><UrlLink
                            :url="row.url"
                            :text="row.title"
                            :q="q"
                            plain
                    /></span>
                    <span class="text-muted-foreground truncate"
                        ><UrlLink :url="row.url" :q="q"
                    /></span>
                </SearchGroup>
                <SearchGroup
                    v-slot="{ row }"
                    title="Actions"
                    page="/actions"
                    :rows="data.actions"
                    :name-of="(row) => row.name"
                >
                    <span class="flex items-center gap-2"
                        ><Badge variant="secondary" class="font-mono"
                            ><MarkedText :text="row.trigger" :q="q" /></Badge
                        ><span class="truncate font-medium"
                            ><UrlLink
                                v-if="row.type === 'redirect'"
                                :url="row.url"
                                :text="row.name"
                                :q="q"
                                plain /><MarkedText v-else :text="row.name" :q="q" /></span
                        ><span class="text-muted-foreground whitespace-nowrap">{{
                            countText(row.usageCount, 'use')
                        }}</span></span
                    >
                    <span class="text-muted-foreground truncate"
                        ><UrlLink :url="row.url" :q="q"
                    /></span>
                </SearchGroup>
                <SearchGroup
                    v-slot="{ row }"
                    title="Notes"
                    page="/notes"
                    :rows="data.notes"
                    :name-of="(row) => row.title"
                >
                    <span class="truncate font-medium"
                        ><RowMarks :row="row" /><RouterLink
                            :to="`/notes/${row.id}`"
                            class="underline-offset-4 hover:underline"
                            ><MarkedText :text="row.title" :q="q" /></RouterLink
                    ></span>
                    <span class="text-muted-foreground truncate"
                        ><MarkedText :text="row.preview" :q="q"
                    /></span>
                </SearchGroup>
                <SearchGroup
                    v-slot="{ row }"
                    title="Tab groups"
                    page="/tabs"
                    :rows="data.tabs"
                    :name-of="(row) => row.title"
                >
                    <span class="flex items-center gap-2"
                        ><Badge variant="secondary" class="font-mono"
                            ><MarkedText :text="row.trigger" :q="q" /></Badge
                        ><RouterLink
                            :to="`/tabs/${row.id}/launch`"
                            class="truncate font-medium underline-offset-4 hover:underline"
                            ><MarkedText :text="row.title" :q="q" /></RouterLink
                        ><span class="text-muted-foreground whitespace-nowrap">{{
                            countText(row.itemCount, 'page')
                        }}</span></span
                    >
                </SearchGroup>
                <SearchGroup
                    v-slot="{ row }"
                    title="Reminders"
                    page="/reminders"
                    :rows="data.reminders"
                    :name-of="(row) => row.title"
                >
                    <span class="truncate font-medium"
                        ><TextOrLink :text="row.title" :q="q"
                    /></span>
                    <span class="text-muted-foreground flex min-w-0 gap-2"
                        ><span class="whitespace-nowrap">Due {{ dateTime(row.dueAt) }}</span
                        ><span v-if="row.content" class="min-w-0 truncate"
                            ><TextOrLink :text="row.content" :q="q" /></span
                    ></span>
                </SearchGroup>
            </div>
        </QueryState>
    </div>
</template>
