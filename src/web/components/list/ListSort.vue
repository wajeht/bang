<script setup lang="ts">
import { ArrowDown, ArrowUp } from '@lucide/vue';
import { computed } from 'vue';
import IconButton from '@/components/IconButton.vue';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import type { ListAddress } from '@/composables/useList.ts';

/** Sorts lists on phones, where they have no headings. */
const props = defineProps<{
    list: ListAddress;
    /** What the server sorts by, and what that is called. */
    names: [sort: string, label: string][];
}>();
const isAscending = computed(() => props.list.direction.value === 'asc');
</script>
<template>
    <div class="ml-auto flex items-center gap-2">
        <NativeSelect
            aria-label="Sort by"
            :model-value="list.sort.value"
            @update:model-value="list.show({ sort: String($event) })"
        >
            <NativeSelectOption v-for="[sort, label] in names" :key="sort" :value="sort">{{
                label
            }}</NativeSelectOption>
        </NativeSelect>
        <IconButton
            :label="isAscending ? 'Sort descending' : 'Sort ascending'"
            @click="list.show({ direction: isAscending ? 'desc' : 'asc' })"
            ><ArrowUp v-if="isAscending" /><ArrowDown v-else
        /></IconButton>
    </div>
</template>
