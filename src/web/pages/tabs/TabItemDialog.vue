<script setup lang="ts">
import { reactive } from 'vue';
import { api } from '@/api.ts';
import FormDialog from '@/components/FormDialog.vue';
import FormField from '@/components/FormField.vue';
import { Input } from '@/components/ui/input';
import { useSave } from '@/composables/useSave.ts';
import type { TabGroup, TabItem } from '@/types.ts';

const props = defineProps<{ group: TabGroup; item?: TabItem }>();
const open = defineModel<boolean>('open', { required: true });
const { save, busy } = useSave();
const values = reactive({ title: props.item?.title ?? '', url: props.item?.url ?? '' });

async function submit() {
    const { group, item } = props;
    const id = String(group.id);
    const saved = item
        ? await save(
              () =>
                  api.tabs[':id'].items[':itemId'].$patch({
                      param: { id, itemId: String(item.id) },
                      json: values,
                  }),
              'Page updated',
          )
        : await save(
              () => api.tabs[':id'].items.$post({ param: { id }, json: values }),
              'Page added',
          );
    if (saved) open.value = false;
}
</script>
<template>
    <FormDialog
        v-model:open="open"
        :title="item ? 'Edit page' : `Add a page to ${group.title}`"
        :busy="busy"
        @submit="submit"
    >
        <FormField v-slot="{ id }" label="Title">
            <Input :id="id" v-model="values.title" required maxlength="255" />
        </FormField>
        <FormField v-slot="{ id }" label="Address">
            <Input
                :id="id"
                v-model="values.url"
                type="url"
                required
                placeholder="https://example.com"
            />
        </FormField>
    </FormDialog>
</template>
