<script setup lang="ts">
import { ChevronLeft, ChevronRight } from '@lucide/vue';
import { Button } from '@/components/ui/button';

defineProps<{ pages: number }>();
const page = defineModel<number>({ required: true });
</script>
<template>
    <nav v-if="pages > 1" aria-label="Pages" class="mt-6 flex items-center justify-center gap-3">
        <Button
            variant="outline"
            size="icon"
            aria-label="Previous page"
            :disabled="page <= 1"
            @click="page--"
            ><ChevronLeft
        /></Button>
        <span class="text-muted-foreground text-sm tabular-nums"
            >Page {{ page }} of {{ pages }}</span
        >
        <Button
            variant="outline"
            size="icon"
            aria-label="Next page"
            :disabled="page >= pages"
            @click="page++"
            ><ChevronRight
        /></Button>
    </nav>
</template>
