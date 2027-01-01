<script setup lang="ts">
import { isWebUrl } from '../../contracts/fields.ts';
import MarkedText from './MarkedText.vue';
import UrlLink from './UrlLink.vue';

/** People put addresses into all kinds of fields. */
defineProps<{ text: string; q?: string }>();
</script>
<template>
    <UrlLink v-if="isWebUrl(text)" :url="text" :q="q" /><MarkedText v-else :text="text" :q="q" />
</template>
