<script setup lang="ts">
import { Settings2 } from '@lucide/vue';
import { ref } from 'vue';
import { api } from '@/api.ts';
import Checklist from '@/components/Checklist.vue';
import FormDialog from '@/components/FormDialog.vue';
import FormField from '@/components/FormField.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useLogin } from '@/composables/useLogin.ts';
import { useSave } from '@/composables/useSave.ts';
import { columns, type Section } from '../../../contracts/preferences.ts';

const props = defineProps<{ section: Section; labels: Record<string, string> }>();
const { account } = useLogin();
const { save, busy } = useSave();
const open = ref(false);
const shown = ref<readonly string[]>([]);
const perPage = ref(10);

function start() {
    const preferences = account.value?.preferences[props.section];
    if (!preferences) return;
    shown.value = preferences.columns;
    perPage.value = preferences.perPage;
    open.value = true;
}

async function submit() {
    const preferences = account.value?.preferences[props.section];
    const change = {
        ...preferences,
        columns: shown.value,
        perPage: perPage.value,
    };
    const json = { [props.section]: change };
    if (await save(() => api.account.preferences.$patch({ json }), 'List updated')) {
        open.value = false;
    }
}
</script>
<template>
    <Button variant="outline" size="icon" aria-label="Customize the list" @click="start"
        ><Settings2
    /></Button>
    <FormDialog
        v-model:open="open"
        title="Customize the list"
        :busy="busy"
        :disabled="shown.length === 0"
        @submit="submit"
    >
        <Checklist v-model="shown" label="Columns" :names="columns[section]" :labels="labels" />
        <FormField v-slot="{ id }" label="Rows per page">
            <Input
                :id="id"
                :model-value="perPage"
                type="number"
                min="1"
                max="500"
                required
                @update:model-value="perPage = Number($event)"
            />
        </FormField>
    </FormDialog>
</template>
