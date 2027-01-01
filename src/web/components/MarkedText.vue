<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{
    text: string;
    /** The words to point out. */
    q?: string;
}>();
const parts = computed(() => {
    const words = (props.q ?? '').split(/\s+/).filter(Boolean);
    if (words.length === 0) return [props.text];
    const pattern = words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
    // Splitting with a group puts every match at an odd place.
    return props.text.split(new RegExp(`(${pattern})`, 'gi'));
});
</script>
<template>
    <template v-for="(part, i) in parts" :key="i"
        ><mark v-if="i % 2" class="bg-foreground/15 rounded-xs text-inherit">{{ part }}</mark
        ><template v-else>{{ part }}</template></template
    >
</template>
