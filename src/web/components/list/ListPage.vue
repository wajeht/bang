<script setup lang="ts" generic="T extends { id: number }, C extends string">
import type { UseQueryReturnType } from '@tanstack/vue-query';
import { ChevronDown, ChevronRight, Plus, Trash2 } from '@lucide/vue';
import { computed, nextTick, ref, watch } from 'vue';
import type { readResponse } from '@/api.ts';
import ActionMenu from '@/components/ActionMenu.vue';
import UsageDialog from '@/components/UsageDialog.vue';
import PageHeader from '@/components/PageHeader.vue';
import QueryState from '@/components/QueryState.vue';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import {
    Empty,
    EmptyContent,
    EmptyDescription,
    EmptyHeader,
    EmptyTitle,
} from '@/components/ui/empty';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { useConfirm } from '@/composables/useConfirm.ts';
import type { List } from '@/composables/useList.ts';
import { useLogin } from '@/composables/useLogin.ts';
import { useSave } from '@/composables/useSave.ts';
import { countText } from '@/format.ts';
import type { Page } from '../../../contracts/list.ts';
import type { PreviewSection } from '../../../contracts/previews.ts';
import HiddenSwitch from './HiddenSwitch.vue';
import ListFooter from './ListFooter.vue';
import ListHeading from './ListHeading.vue';
import ListSearch from './ListSearch.vue';
import ListSettings from './ListSettings.vue';
import PreviewsButton from './PreviewsButton.vue';

const props = defineProps<{
    title: string;
    text: string;
    /** What one row is called. */
    noun: string;
    list: List;
    query: UseQueryReturnType<Page<T>, Error>;
    labels: Record<C, string>;
    /** What the server sorts by, where the column is called differently. */
    sorts?: Partial<Record<C, string | undefined>>;
    nameOf: (row: T) => string;
    removeRows: (ids: number[]) => Parameters<typeof readResponse<{ deleted: number }>>[0];
    isRemovable?: (row: T) => boolean;
    hasHidden?: boolean;
    previews?: PreviewSection;
    canCreate?: boolean;
}>();
defineEmits<{ create: [] }>();
defineSlots<
    Record<`cell-${C}`, (props: { row: T; q: string }) => unknown> & {
        /** Buttons of this list only. */
        actions?: () => unknown;
        /** More about a row, which opens below it. */
        details?: (props: { row: T; q: string }) => unknown;
        /** What people can do with a row. */
        menu?: (props: { row: T }) => unknown;
        /** Says how to add the first row. */
        empty?: () => unknown;
        /** Replaces the table. */
        rows?: (props: { rows: T[]; q: string; remove: (row: T) => void }) => unknown;
    }
>();

const { account } = useLogin();
const confirm = useConfirm();
const { save, busy } = useSave();
const q = computed(() => props.list.q.value);
const rows = computed<T[]>(() => props.query.data.value?.rows ?? []);
const usesHidden = computed(() => !!props.hasHidden && !!account.value?.hasHiddenPassword);
const columns = computed(() => {
    const shown: readonly string[] = account.value?.preferences[props.list.section].columns ?? [];
    return shown.filter((name) => name !== 'hidden' || usesHidden.value) as C[];
});
const sortOf = (column: C) => (props.sorts && column in props.sorts ? props.sorts[column] : column);

const removable = computed(() =>
    rows.value.filter((row) => !props.isRemovable || props.isRemovable(row)),
);
const selected = ref(new Set<number>());
const chosen = computed(() => removable.value.filter((row) => selected.value.has(row.id)));
const allChosen = computed(() => {
    if (chosen.value.length === 0) return false;
    return chosen.value.length === removable.value.length || 'indeterminate';
});

function select(row: T, isOn: boolean | 'indeterminate') {
    const ids = new Set(selected.value);
    if (isOn) ids.add(row.id);
    else ids.delete(row.id);
    selected.value = ids;
}
function selectAll(isOn: boolean | 'indeterminate') {
    selected.value = new Set(isOn ? removable.value.map((row) => row.id) : []);
}

async function remove(targets: T[]) {
    const names = targets.map(props.nameOf);
    const count = countText(targets.length, props.noun);
    const isOne = targets.length === 1;
    const confirmed = await confirm({
        title: isOne ? `Delete “${names[0]}”?` : `Delete ${count}?`,
        message: 'This can’t be undone.',
        items: isOne ? undefined : names,
        action: 'Delete',
    });
    if (!confirmed) return;
    const ids = targets.map((row) => row.id);
    if (await save(() => props.removeRows(ids), `Deleted ${count}`)) selected.value = new Set();
}

const opened = ref(new Set<number>());
const isOpen = (row: T) => opened.value.has(row.id) !== !!q.value;
function toggle(row: T) {
    const ids = new Set(opened.value);
    if (!ids.delete(row.id)) ids.add(row.id);
    opened.value = ids;
}
watch(q, () => (opened.value = new Set()));

// Deleting the last rows of the last page leaves it empty.
watch(
    () => props.query.data.value?.pages,
    (pages) => {
        if (pages && props.list.page.value > pages) void props.list.show({ page: pages });
    },
);
watch(
    [rows, props.list.id],
    async ([, id]) => {
        if (!id) return;
        await nextTick();
        document.getElementById('row-' + id)?.scrollIntoView({ block: 'center' });
    },
    { immediate: true },
);
</script>
<template>
    <PageHeader :title="title" :count="query.data.value?.total">
        {{ text }} <UsageDialog />
        <template #actions>
            <Button v-if="chosen.length" variant="outline" :disabled="busy" @click="remove(chosen)"
                ><Trash2 />Delete {{ chosen.length }}</Button
            >
            <ListSearch
                :q="q"
                :label="`Search ${title.toLowerCase()}`"
                @search="list.show({ q: $event })"
            />
            <slot name="actions" />
            <HiddenSwitch
                v-if="usesHidden"
                :hidden="list.hidden.value"
                @show="list.show({ hidden: $event ? 'true' : undefined })"
            />
            <PreviewsButton v-if="previews" :section="previews" />
            <ListSettings :section="list.section" :labels="labels" />
            <Button v-if="canCreate" @click="$emit('create')"><Plus />New {{ noun }}</Button>
        </template>
    </PageHeader>
    <QueryState v-slot="{ data }" :query="query">
        <Empty v-if="data.total === 0" class="border">
            <EmptyHeader>
                <EmptyTitle>{{
                    q ? `Nothing found for “${q}”` : `No ${title.toLowerCase()} yet`
                }}</EmptyTitle>
                <EmptyDescription v-if="!q"><slot name="empty" /></EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
                <Button v-if="q" variant="outline" @click="list.show({ q: '' })"
                    >Clear the search</Button
                >
                <Button v-else-if="canCreate" variant="outline" @click="$emit('create')"
                    ><Plus />New {{ noun }}</Button
                >
            </EmptyContent>
        </Empty>
        <slot
            v-else-if="$slots.rows"
            name="rows"
            :rows="data.rows"
            :q="q"
            :remove="(row: T) => remove([row])"
        />
        <div v-else class="rounded-lg border">
            <!-- Wide screens give every column the same room. -->
            <Table class="2xl:table-fixed">
                <TableHeader>
                    <TableRow>
                        <TableHead class="w-10 pl-3"
                            ><Checkbox
                                aria-label="Select all"
                                :model-value="allChosen"
                                @update:model-value="selectAll"
                        /></TableHead>
                        <TableHead v-if="$slots.details" class="w-10" />
                        <ListHeading
                            v-for="column in columns"
                            :key="column"
                            :label="labels[column]"
                            :sort="sortOf(column)"
                            :list="list"
                        />
                        <TableHead class="w-12"><span class="sr-only">Actions</span></TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    <template v-for="row in data.rows" :key="row.id">
                        <TableRow
                            :id="`row-${row.id}`"
                            :data-state="
                                selected.has(row.id) || list.id.value === row.id
                                    ? 'selected'
                                    : undefined
                            "
                        >
                            <TableCell class="pl-3"
                                ><Checkbox
                                    v-if="!isRemovable || isRemovable(row)"
                                    :aria-label="`Select ${nameOf(row)}`"
                                    :model-value="selected.has(row.id)"
                                    @update:model-value="select(row, $event)"
                            /></TableCell>
                            <TableCell v-if="$slots.details" class="p-0"
                                ><Button
                                    variant="ghost"
                                    size="icon-sm"
                                    :aria-label="`Details of ${nameOf(row)}`"
                                    :aria-expanded="isOpen(row)"
                                    @click="toggle(row)"
                                    ><ChevronDown v-if="isOpen(row)" /><ChevronRight
                                        v-else /></Button
                            ></TableCell>
                            <TableCell
                                v-for="column in columns"
                                :key="column"
                                class="max-w-[65vw] truncate md:max-w-sm"
                                ><slot :name="`cell-${column}`" :row="row" :q="q"
                            /></TableCell>
                            <TableCell
                                class="max-md:bg-background py-1 text-right max-md:sticky max-md:right-0"
                            >
                                <ActionMenu
                                    v-if="$slots.menu || !isRemovable || isRemovable(row)"
                                    :label="`Actions for ${nameOf(row)}`"
                                >
                                    <slot name="menu" :row="row" />
                                    <DropdownMenuItem
                                        v-if="!isRemovable || isRemovable(row)"
                                        @select="remove([row])"
                                        ><Trash2 />Delete</DropdownMenuItem
                                    >
                                </ActionMenu>
                            </TableCell>
                        </TableRow>
                        <TableRow v-if="$slots.details && isOpen(row)" class="hover:bg-transparent">
                            <TableCell
                                :colspan="columns.length + 3"
                                class="bg-muted/40 p-3 whitespace-normal"
                                ><slot name="details" :row="row" :q="q"
                            /></TableCell>
                        </TableRow>
                    </template>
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
