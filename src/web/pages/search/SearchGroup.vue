<script setup lang="ts" generic="T extends { id: number; createdAt: number }">
import { ArrowUpRight } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import { useDates } from '@/composables/useDates.ts';

const props = defineProps<{
    title: string;
    rows: T[];
    /** The page with the list. */
    page: string;
    nameOf: (row: T) => string;
}>();
defineSlots<{ default: (props: { row: T }) => unknown }>();
const { dateTime } = useDates();

/** Searching for its name brings a row up wherever it is in the list. */
function place(row: T) {
    return { path: props.page, query: { q: props.nameOf(row).slice(0, 200), id: row.id } };
}
</script>
<template>
    <section v-if="rows.length" class="grid grid-cols-1 gap-2">
        <h2 class="font-semibold">
            {{ title }}
            <span class="text-muted-foreground ml-1 font-normal">{{ rows.length }}</span>
        </h2>
        <ul class="divide-y rounded-lg border text-sm">
            <li
                v-for="row in rows"
                :key="row.id"
                class="flex items-center gap-3 py-1.5 pr-1.5 pl-4"
            >
                <div
                    class="grid min-w-0 flex-1 grid-cols-1 gap-0.5 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none lg:items-center lg:gap-6"
                >
                    <slot :row="row" />
                </div>
                <span class="text-muted-foreground text-xs whitespace-nowrap max-sm:hidden">{{
                    dateTime(row.createdAt)
                }}</span>
                <Button as-child variant="ghost" size="icon"
                    ><RouterLink :to="place(row)" :aria-label="`Show ${nameOf(row)} in its list`"
                        ><ArrowUpRight /></RouterLink
                ></Button>
            </li>
        </ul>
    </section>
</template>
