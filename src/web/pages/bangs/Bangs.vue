<script setup lang="ts">
import { keepPreviousData, useQuery } from '@tanstack/vue-query';
import { Images } from '@lucide/vue';
import { toast } from 'vue-sonner';
import { api, readResponse } from '@/api.ts';
import ListFooter from '@/components/list/ListFooter.vue';
import ListHeading from '@/components/list/ListHeading.vue';
import ListSearch from '@/components/list/ListSearch.vue';
import MarkedText from '@/components/MarkedText.vue';
import PageHeader from '@/components/PageHeader.vue';
import QueryState from '@/components/QueryState.vue';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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

const { account } = useLogin();
const { save, busy } = useSave();
const list = useListAddress(bangSorts, 'asc', () => 100);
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
            <Button
                v-if="account?.isAdmin"
                variant="outline"
                size="icon"
                aria-label="Prepare all previews"
                :disabled="busy"
                @click="preparePreviews"
                ><Images
            /></Button>
        </template>
    </PageHeader>
    <QueryState v-slot="{ data }" :query="query">
        <Empty v-if="data.total === 0" class="border">
            <EmptyHeader
                ><EmptyTitle>Nothing found for “{{ list.q.value }}”</EmptyTitle></EmptyHeader
            >
        </Empty>
        <div v-else class="rounded-lg border">
            <Table class="2xl:table-fixed">
                <TableHeader>
                    <TableRow>
                        <ListHeading label="Bang" sort="trigger" :list="list" />
                        <ListHeading label="Name" sort="name" :list="list" />
                        <ListHeading label="Page" sort="domain" :list="list" />
                        <TableHead>Address</TableHead>
                        <ListHeading label="Category" sort="category" :list="list" />
                        <ListHeading label="Subcategory" sort="subcategory" :list="list" />
                        <ListHeading label="Popularity" sort="popularity" :list="list" />
                    </TableRow>
                </TableHeader>
                <TableBody>
                    <TableRow v-for="bang in data.rows" :key="bang.trigger">
                        <TableCell class="whitespace-normal"
                            ><span class="flex flex-wrap gap-1"
                                ><Badge
                                    v-for="trigger in [bang.trigger, ...bang.aliases]"
                                    :key="trigger"
                                    variant="secondary"
                                    class="font-mono"
                                    ><MarkedText :text="trigger" :q="list.q.value" /></Badge></span
                        ></TableCell>
                        <TableCell class="max-w-60 truncate"
                            ><MarkedText :text="bang.name" :q="list.q.value"
                        /></TableCell>
                        <TableCell class="max-w-60 truncate"
                            ><UrlLink
                                :url="`https://${bang.domain}`"
                                :text="bang.domain"
                                :q="list.q.value"
                        /></TableCell>
                        <TableCell
                            class="text-muted-foreground max-w-72 truncate font-mono text-xs"
                            :title="bang.url"
                            ><MarkedText :text="bang.url" :q="list.q.value"
                        /></TableCell>
                        <TableCell>{{ bang.category }}</TableCell>
                        <TableCell>{{ bang.subcategory }}</TableCell>
                        <TableCell class="tabular-nums">{{
                            numberText(bang.popularity)
                        }}</TableCell>
                    </TableRow>
                </TableBody>
            </Table>
        </div>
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
