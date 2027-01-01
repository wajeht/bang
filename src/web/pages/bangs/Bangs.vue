<script setup lang="ts">
import { keepPreviousData, useQuery } from '@tanstack/vue-query';
import { useMediaQuery } from '@vueuse/core';
import { Images } from '@lucide/vue';
import { toast } from 'vue-sonner';
import { api, readResponse } from '@/api.ts';
import IconButton from '@/components/IconButton.vue';
import ListFooter from '@/components/list/ListFooter.vue';
import ListHeading from '@/components/list/ListHeading.vue';
import ListSort from '@/components/list/ListSort.vue';
import ListSearch from '@/components/list/ListSearch.vue';
import MarkedText from '@/components/MarkedText.vue';
import PageHeader from '@/components/PageHeader.vue';
import QueryState from '@/components/QueryState.vue';
import { Badge } from '@/components/ui/badge';
import { Empty, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import UrlLink from '@/components/UrlLink.vue';
import { useListAddress } from '@/composables/useList.ts';
import { useLogin } from '@/composables/useLogin.ts';
import { useSave } from '@/composables/useSave.ts';
import { countText, numberText } from '@/format.ts';
import { bangSorts } from '../../../contracts/bangs.ts';

const labels = {
    trigger: 'Bang',
    name: 'Name',
    domain: 'Page',
    category: 'Category',
    subcategory: 'Subcategory',
    popularity: 'Popularity',
};

const { account } = useLogin();
const { save, busy } = useSave();
const list = useListAddress(bangSorts, 'desc', () => 100);
const isWide = useMediaQuery('(min-width: 768px)');
const names = Object.entries(labels);
const query = useQuery({
    queryKey: ['bangs', list.query],
    queryFn: () => readResponse(api.bangs.$get({ query: list.query.value })),
    placeholderData: keepPreviousData,
});

async function preparePreviews() {
    const result = await save(() => api.bangs.previews.$post());
    if (result) toast.success(`Preparing ${countText(result.count, 'preview')}`);
}
</script>
<template>
    <PageHeader title="Built-in bangs" :count="query.data.value?.total">
        Type one before your search. Your own actions come first.
        <template #actions>
            <ListSearch
                :q="list.q.value"
                label="Search built-in bangs"
                @search="list.show({ q: $event })"
            />
            <IconButton
                v-if="account?.isAdmin"
                label="Prepare all previews"
                :disabled="busy"
                @click="preparePreviews"
                ><Images
            /></IconButton>
        </template>
    </PageHeader>
    <QueryState v-slot="{ data }" :query="query">
        <Empty v-if="data.total === 0" class="border">
            <EmptyHeader
                ><EmptyTitle>Nothing found for “{{ list.q.value }}”</EmptyTitle></EmptyHeader
            >
        </Empty>
        <div v-else-if="isWide" class="rounded-lg border">
            <Table>
                <TableHeader>
                    <TableRow class="hover:bg-transparent">
                        <ListHeading label="Bang" sort="trigger" :list="list" class="w-1/5" />
                        <ListHeading label="Name" sort="name" :list="list" class="w-1/5" />
                        <ListHeading label="Page" sort="domain" :list="list" class="w-1/5" />
                        <TableHead class="text-muted-foreground w-2/5">Address</TableHead>
                        <ListHeading label="Category" sort="category" :list="list" />
                        <ListHeading label="Subcategory" sort="subcategory" :list="list" />
                        <ListHeading label="Popularity" sort="popularity" :list="list" />
                    </TableRow>
                </TableHeader>
                <TableBody>
                    <TableRow v-for="bang in data.rows" :key="bang.trigger">
                        <TableCell class="min-w-32 whitespace-normal"
                            ><span class="flex flex-wrap gap-1"
                                ><Badge
                                    v-for="trigger in [bang.trigger, ...bang.aliases]"
                                    :key="trigger"
                                    variant="secondary"
                                    class="font-mono"
                                    ><MarkedText :text="trigger" :q="list.q.value" /></Badge></span
                        ></TableCell>
                        <TableCell class="max-w-0 min-w-36 truncate font-medium"
                            ><MarkedText :text="bang.name" :q="list.q.value"
                        /></TableCell>
                        <TableCell class="text-muted-foreground max-w-0 min-w-36 truncate"
                            ><UrlLink
                                :url="`https://${bang.domain}`"
                                :text="bang.domain"
                                :q="list.q.value"
                        /></TableCell>
                        <TableCell
                            class="text-muted-foreground max-w-0 min-w-36 truncate font-mono text-xs"
                            :title="bang.url"
                            ><MarkedText :text="bang.url" :q="list.q.value"
                        /></TableCell>
                        <TableCell class="text-muted-foreground">{{ bang.category }}</TableCell>
                        <TableCell class="text-muted-foreground">{{ bang.subcategory }}</TableCell>
                        <TableCell class="text-muted-foreground tabular-nums">{{
                            numberText(bang.popularity)
                        }}</TableCell>
                    </TableRow>
                </TableBody>
            </Table>
        </div>
        <template v-else>
            <div class="mb-3 flex"><ListSort :list="list" :names="names" /></div>
            <ul class="divide-y rounded-lg border text-sm">
                <li
                    v-for="bang in data.rows"
                    :key="bang.trigger"
                    class="grid grid-cols-1 gap-1 px-3 py-2"
                >
                    <span class="truncate font-medium"
                        ><MarkedText :text="bang.name" :q="list.q.value"
                    /></span>
                    <span class="text-muted-foreground flex items-center gap-2"
                        ><Badge variant="secondary" class="font-mono"
                            ><MarkedText :text="bang.trigger" :q="list.q.value" /></Badge
                        ><UrlLink
                            :url="`https://${bang.domain}`"
                            :text="bang.domain"
                            :q="list.q.value"
                    /></span>
                </li>
            </ul>
        </template>
        <ListFooter
            :page="list.page.value"
            :pages="data.pages"
            :per-page="list.perPage.value"
            :total="data.total"
            @page="list.show({ page: $event })"
            @per-page="list.show({ perPage: $event })"
        />
    </QueryState>
</template>
