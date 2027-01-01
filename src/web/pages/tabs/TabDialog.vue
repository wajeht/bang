<script setup lang="ts">
import { reactive } from 'vue';
import { api } from '@/api.ts';
import FormDialog from '@/components/FormDialog.vue';
import FormField from '@/components/FormField.vue';
import { Input } from '@/components/ui/input';
import { useSave } from '@/composables/useSave.ts';
import type { TabGroup } from '@/types.ts';

const props = defineProps<{ group?: TabGroup }>();
const open = defineModel<boolean>('open', { required: true });
const { save, busy } = useSave();
const values = reactive({
    title: props.group?.title ?? '',
    trigger: props.group?.trigger ?? '',
});

async function submit() {
    const { group } = props;
    const saved = group
        ? await save(
              () => api.tabs[':id'].$patch({ param: { id: String(group.id) }, json: values }),
              'Tab group updated',
          )
        : await save(() => api.tabs.$post({ json: values }), 'Tab group created');
    if (saved) open.value = false;
}
</script>
<template>
    <FormDialog
        v-model:open="open"
        :title="group ? 'Edit tab group' : 'New tab group'"
        :busy="busy"
        @submit="submit"
    >
        <FormField v-slot="{ id }" label="Title">
            <Input :id="id" v-model="values.title" required maxlength="255" placeholder="Work" />
        </FormField>
        <FormField v-slot="{ id }" label="Trigger" hint="What to type to open all of its pages.">
            <Input
                :id="id"
                v-model="values.trigger"
                required
                pattern="!?[a-zA-Z0-9]{1,50}"
                title="Only letters and numbers"
                placeholder="!work"
                autocapitalize="off"
                autocomplete="off"
            />
        </FormField>
    </FormDialog>
</template>
