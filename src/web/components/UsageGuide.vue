<script setup lang="ts">
import { useRouter } from 'vue-router';
import guide from '../../../docs/usage.md?raw';
import Markdown from './Markdown.vue';

const text = guide.replaceAll('https://bang.jaw.dev', location.origin);
const router = useRouter();

/** Markdown links aren’t router links, so pages of Bang would open in a new tab. */
function follow(event: MouseEvent) {
    const href = (event.target as HTMLElement).closest('a')?.getAttribute('href');
    if (!href?.startsWith('/') || event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    void router.push(href);
}
</script>
<template>
    <Markdown :text="text" @click="follow" />
</template>
