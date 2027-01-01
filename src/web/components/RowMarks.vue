<script setup lang="ts">
import { EyeOff, Pin } from '@lucide/vue';

/** What is special about a row, in front of its title. */
defineProps<{ row: { pinned?: boolean; hidden: boolean } }>();
</script>
<template>
    <Pin v-if="row.pinned" class="mr-1.5 inline size-3.5" role="img" aria-label="Pinned" /><EyeOff
        v-if="row.hidden"
        class="mr-1.5 inline size-3.5"
        role="img"
        aria-label="Hidden"
    />
</template>
