<script setup lang="ts">
import { ChevronLeft } from '@lucide/vue';
import type { RouteLocationRaw } from 'vue-router';
import { numberText } from '@/format.ts';
import { usePageTitle } from '@/composables/usePageTitle.ts';

const props = defineProps<{
    title: string;
    /** How many things the page lists. */
    count?: number;
    /** The page this one belongs to. */
    back?: { label: string; to: RouteLocationRaw };
    /** Heads a part of a page, which has its own title. */
    isSection?: boolean;
}>();
if (!props.isSection) usePageTitle(() => props.title);
</script>
<template>
    <header class="mb-5">
        <RouterLink
            v-if="back"
            :to="back.to"
            class="text-muted-foreground hover:text-foreground mb-2 -ml-1 inline-flex items-center gap-0.5 py-1 text-sm"
            ><ChevronLeft class="size-4" />{{ back.label }}</RouterLink
        >
        <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="min-w-0">
                <component
                    :is="isSection ? 'h2' : 'h1'"
                    class="font-semibold tracking-tight wrap-break-word"
                    :class="isSection ? 'text-base' : 'text-2xl'"
                >
                    {{ title
                    }}<span
                        v-if="count !== undefined"
                        class="text-muted-foreground ml-2 font-normal"
                        >{{ numberText(count) }}</span
                    >
                </component>
                <div v-if="$slots.default" class="text-muted-foreground mt-1 text-sm"><slot /></div>
            </div>
            <div v-if="$slots.actions" class="flex flex-wrap items-center gap-2">
                <slot name="actions" />
            </div>
        </div>
    </header>
</template>
