<script setup lang="ts">
import { Settings2 } from '@lucide/vue';
import { ref } from 'vue';
import { api } from '@/api.ts';
import FormDialog from '@/components/FormDialog.vue';
import FormField from '@/components/FormField.vue';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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

function toggle(column: string, show: boolean | 'indeterminate') {
    const others = shown.value.filter((name) => name !== column);
    shown.value = show ? [...others, column] : others;
}

async function submit() {
    const preferences = account.value?.preferences[props.section];
    const change = {
        ...preferences,
        // In the order of the table, whatever was clicked first.
        columns: columns[props.section].filter((column) => shown.value.includes(column)),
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
        <fieldset class="grid gap-3">
            <legend class="mb-3 text-sm font-medium">Columns</legend>
            <label
                v-for="column in columns[section]"
                :key="column"
                class="flex items-center gap-2.5 text-sm"
            >
                <Checkbox
                    :model-value="shown.includes(column)"
                    @update:model-value="toggle(column, $event)"
                />
                {{ labels[column] }}
            </label>
        </fieldset>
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
