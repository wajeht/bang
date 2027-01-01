<script setup lang="ts">
import { useQuery } from '@tanstack/vue-query';
import { computed } from 'vue';
import { api, readResponse, type ApiError } from '@/api.ts';
import QueryState from '@/components/QueryState.vue';
import UnlockPanel from '@/components/UnlockPanel.vue';
import type { Note } from '@/types.ts';

const props = defineProps<{
    id: string;
    /** Never loads it again by itself, which could take away a form someone is filling in. */
    once?: boolean;
}>();
defineSlots<{ default: (props: { note: Note }) => unknown }>();
const query = useQuery({
    queryKey: ['notes', () => props.id],
    queryFn: () => readResponse(api.notes[':id'].$get({ param: { id: props.id } })),
    refetchOnWindowFocus: !props.once,
    refetchOnReconnect: !props.once,
});
const isLocked = computed(() => (query.error.value as ApiError | null)?.status === 403);
</script>
<template>
    <UnlockPanel v-if="isLocked" />
    <QueryState v-else v-slot="{ data }" :query="query"><slot :note="data" /></QueryState>
</template>
