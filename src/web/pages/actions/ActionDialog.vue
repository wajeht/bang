<script setup lang="ts">
import { reactive } from 'vue';
import { api } from '@/api.ts';
import FormDialog from '@/components/FormDialog.vue';
import FormField from '@/components/FormField.vue';
import HiddenField from '@/components/HiddenField.vue';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { useSave } from '@/composables/useSave.ts';
import type { Action } from '@/types.ts';

/** Without an action it creates one, which may start with a name and an address. */
const props = defineProps<{ action?: Action; name?: string; url?: string }>();
const open = defineModel<boolean>('open', { required: true });
const { save, busy } = useSave();
const values = reactive({
    name: props.action?.name ?? props.name ?? '',
    trigger: props.action?.trigger ?? '',
    type: props.action?.type ?? ('redirect' as const),
    url: props.action?.url ?? props.url ?? '',
    hidden: props.action?.hidden ?? false,
});

async function submit() {
    const json = { ...values, hidden: values.hidden && values.type === 'redirect' };
    const { action } = props;
    const saved = action
        ? await save(
              () => api.actions[':id'].$patch({ param: { id: String(action.id) }, json }),
              'Action updated',
          )
        : await save(() => api.actions.$post({ json }), 'Action created');
    if (saved) open.value = false;
}
</script>
<template>
    <FormDialog
        v-model:open="open"
        :title="action ? 'Edit action' : 'New action'"
        :busy="busy"
        @submit="submit"
    >
        <FormField v-slot="{ id }" label="Name">
            <Input :id="id" v-model="values.name" required maxlength="255" placeholder="Google" />
        </FormField>
        <FormField v-slot="{ id }" label="Trigger" hint="What to type, such as !g.">
            <Input
                :id="id"
                v-model="values.trigger"
                required
                pattern="!?[a-zA-Z0-9]{1,50}"
                title="Only letters and numbers"
                placeholder="!g"
                autocapitalize="off"
                autocomplete="off"
            />
        </FormField>
        <FormField
            v-slot="{ id }"
            label="Type"
            :hint="
                values.type === 'search'
                    ? 'Puts the words after the trigger where the address says {query}.'
                    : 'Opens the address as it is.'
            "
        >
            <NativeSelect :id="id" v-model="values.type" class="w-full">
                <NativeSelectOption value="redirect">Redirect</NativeSelectOption>
                <NativeSelectOption value="search">Search</NativeSelectOption>
            </NativeSelect>
        </FormField>
        <FormField v-slot="{ id }" label="Address">
            <Input
                :id="id"
                v-model="values.url"
                required
                :placeholder="
                    values.type === 'search'
                        ? 'https://www.google.com/search?q={query}'
                        : 'https://example.com'
                "
                inputmode="url"
                autocapitalize="off"
            />
        </FormField>
        <HiddenField v-if="values.type === 'redirect'" v-model="values.hidden" />
    </FormDialog>
</template>
