<script setup lang="ts">
import { ChevronLeft, ChevronRight } from '@lucide/vue';
import { computed } from 'vue';
import { Button } from '@/components/ui/button';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { numberText } from '@/format.ts';

const props = defineProps<{ page: number; pages: number; perPage: number; total: number }>();
defineEmits<{ page: [page: number]; perPage: [perPage: number] }>();
const sizes = computed(() =>
    Array.from(new Set([10, 25, 50, 100, 250, 500, props.perPage])).sort((a, b) => a - b),
);
</script>
<template>
    <div
        v-if="pages > 1 || total > 25"
        class="text-muted-foreground mt-4 flex flex-wrap items-center justify-between gap-3 text-sm"
    >
        <label class="flex items-center gap-2"
            >Rows per page
            <NativeSelect
                :model-value="String(perPage)"
                @update:model-value="$emit('perPage', Number($event))"
            >
                <NativeSelectOption v-for="size in sizes" :key="size" :value="String(size)">{{
                    size
                }}</NativeSelectOption>
            </NativeSelect>
        </label>
        <nav v-if="pages > 1" aria-label="Pages" class="flex items-center gap-3">
            <Button
                variant="outline"
                size="icon"
                aria-label="Previous page"
                :disabled="page <= 1"
                @click="$emit('page', page - 1)"
                ><ChevronLeft
            /></Button>
            <span class="tabular-nums">Page {{ numberText(page) }} of {{ numberText(pages) }}</span>
            <Button
                variant="outline"
                size="icon"
                aria-label="Next page"
                :disabled="page >= pages"
                @click="$emit('page', page + 1)"
                ><ChevronRight
            /></Button>
        </nav>
    </div>
</template>
