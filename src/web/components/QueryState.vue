<script setup lang="ts" generic="T">
import type { UseQueryReturnType } from '@tanstack/vue-query';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

defineProps<{ query: UseQueryReturnType<T, Error> }>();
defineSlots<{ default: (props: { data: NonNullable<T> }) => unknown }>();
</script>
<template>
    <slot v-if="query.data.value" :data="query.data.value" />
    <div v-else-if="query.isError.value" role="alert" class="grid justify-items-start gap-3 py-6">
        <p>{{ query.error.value?.message }}</p>
        <Button variant="outline" @click="query.refetch()">Try again</Button>
    </div>
    <div v-else class="grid gap-3" aria-busy="true">
        <Skeleton v-for="i in 4" :key="i" class="h-20" />
    </div>
</template>
