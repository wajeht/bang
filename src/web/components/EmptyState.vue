<script setup lang="ts">
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from './ui/empty';

defineProps<{ title: string; text?: string }>();
</script>
<template>
    <Empty class="border">
        <EmptyHeader>
            <EmptyTitle>{{ title }}</EmptyTitle>
            <EmptyDescription v-if="text">{{ text }}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent v-if="$slots.default"><slot /></EmptyContent>
    </Empty>
</template>
