<script setup lang="ts">
import PageHeader from '@/components/PageHeader.vue';

defineProps<{ title: string; text?: string }>();
</script>
<template>
    <article class="mx-auto w-full max-w-7xl">
        <PageHeader :title="title">{{ text }}</PageHeader>
        <div class="text-page"><slot /></div>
    </article>
</template>
