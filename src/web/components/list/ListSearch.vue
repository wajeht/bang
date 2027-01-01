<script setup lang="ts">
import { Search, X } from '@lucide/vue';
import { useDebounceFn } from '@vueuse/core';
import { ref, watch } from 'vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const props = defineProps<{ q: string; label: string }>();
const emit = defineEmits<{ search: [q: string] }>();
const text = ref(props.q);
watch(
    () => props.q,
    (q) => {
        if (q !== text.value.trim()) text.value = q;
    },
);

function search() {
    if (text.value.trim() !== props.q) emit('search', text.value.trim());
}
const searchSoon = useDebounceFn(search, 250);

function clear() {
    text.value = '';
    search();
}
</script>
<template>
    <form role="search" class="relative w-full sm:w-64" @submit.prevent="search">
        <Search
            class="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2"
        />
        <Input
            v-model="text"
            :aria-label="label"
            :placeholder="label"
            class="px-8.5"
            @update:model-value="searchSoon"
        />
        <Button
            v-if="text"
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label="Clear the search"
            class="absolute top-1/2 right-1.5 -translate-y-1/2"
            @click="clear"
            ><X
        /></Button>
    </form>
</template>
