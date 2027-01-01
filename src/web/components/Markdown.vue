<script setup lang="ts">
import { computed } from 'vue';
import { renderMarkdown } from '@/markdown.ts';

const props = defineProps<{ text: string }>();
const html = computed(() => renderMarkdown(props.text));
</script>
<template>
    <div class="text-page" v-html="html" />
</template>
