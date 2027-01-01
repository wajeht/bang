<script setup lang="ts">
import { computed } from 'vue';
import { renderMarkdown } from '@/markdown.ts';

const props = defineProps<{ text: string }>();
const html = computed(() => renderMarkdown(props.text));
</script>
<template>
    <div
        class="prose prose-neutral dark:prose-invert prose-pre:bg-muted prose-pre:text-foreground prose-pre:border prose-code:before:content-none prose-code:after:content-none max-w-none wrap-break-word"
        v-html="html"
    />
</template>
