<script setup lang="ts">
import { useQuery } from '@tanstack/vue-query';
import { ref, watchEffect } from 'vue';
import { api, readResponse } from '@/api.ts';
import FormDialog from './FormDialog.vue';
import FormField from './FormField.vue';
import { NativeSelect, NativeSelectOption } from './ui/native-select';
import { useSave } from '@/composables/useSave.ts';

/** The page that should open together with others. */
const page = defineModel<{ title: string; url: string }>();
const { save, busy } = useSave();
const groupId = ref('');
const { data: groups } = useQuery({
    queryKey: ['tabs', 'all'],
    queryFn: () =>
        readResponse(api.tabs.$get({ query: { perPage: '500', sort: 'title', direction: 'asc' } })),
    enabled: () => !!page.value,
});
watchEffect(() => {
    groupId.value ||= String(groups.value?.rows[0]?.id ?? '');
});

async function submit() {
    const json = page.value;
    if (!json) return;
    const param = { id: groupId.value };
    if (await save(() => api.tabs[':id'].items.$post({ param, json }), 'Added to the tab group')) {
        page.value = undefined;
    }
}
</script>
<template>
    <FormDialog
        :open="!!page"
        title="Add to a tab group"
        :text="page?.title"
        action="Add"
        :busy="busy"
        :disabled="!groupId"
        @update:open="page = undefined"
        @submit="submit"
    >
        <p v-if="groups?.total === 0" class="text-sm">
            You don’t have any tab groups yet.
            <RouterLink to="/tabs" class="underline">Create one</RouterLink>
            first.
        </p>
        <FormField v-else v-slot="{ id }" label="Tab group">
            <NativeSelect :id="id" v-model="groupId" class="w-full">
                <NativeSelectOption
                    v-for="group in groups?.rows"
                    :key="group.id"
                    :value="String(group.id)"
                    >{{ group.title }} ({{ group.trigger }})</NativeSelectOption
                >
            </NativeSelect>
        </FormField>
    </FormDialog>
</template>
