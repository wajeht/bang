<script setup lang="ts">
import { ArrowDown, ArrowUp, ChevronsUpDown } from '@lucide/vue';
import { computed } from 'vue';
import { TableHead } from '@/components/ui/table';
import type { ListAddress } from '@/composables/useList.ts';

const props = defineProps<{
    label: string;
    /** What the server sorts by. Without it the column can’t be sorted. */
    sort?: string;
    list: ListAddress;
}>();
const isSorted = computed(() => !!props.sort && props.list.sort.value === props.sort);
const isAscending = computed(() => props.list.direction.value === 'asc');
const ariaSort = computed(() => {
    if (!isSorted.value) return 'none';
    return isAscending.value ? 'ascending' : 'descending';
});

function toggle() {
    const direction = isSorted.value && isAscending.value ? 'desc' : 'asc';
    void props.list.show({ sort: props.sort, direction });
}
</script>
<template>
    <TableHead class="text-muted-foreground" :aria-sort="sort ? ariaSort : undefined">
        <button
            v-if="sort"
            type="button"
            class="hover:text-foreground group -mx-1 inline-flex cursor-pointer items-center gap-1 rounded-sm px-1"
            :class="{ 'text-foreground': isSorted }"
            @click="toggle"
        >
            {{ label }}
            <component
                :is="isAscending ? ArrowUp : ArrowDown"
                v-if="isSorted"
                class="size-3.5"
            /><ChevronsUpDown v-else class="size-3.5 opacity-30 group-hover:opacity-100" />
        </button>
        <template v-else>{{ label }}</template>
    </TableHead>
</template>
