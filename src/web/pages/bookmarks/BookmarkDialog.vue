<script setup lang="ts">
import { reactive } from 'vue';
import { api } from '@/api.ts';
import FormDialog from '@/components/FormDialog.vue';
import FormField from '@/components/FormField.vue';
import HiddenField from '@/components/HiddenField.vue';
import SwitchField from '@/components/SwitchField.vue';
import { Input } from '@/components/ui/input';
import { useSave } from '@/composables/useSave.ts';
import type { Bookmark } from '@/types.ts';

const props = defineProps<{ bookmark?: Bookmark }>();
const open = defineModel<boolean>('open', { required: true });
const { save, busy } = useSave();
const values = reactive({
    url: props.bookmark?.url ?? '',
    title: props.bookmark?.title ?? '',
    pinned: props.bookmark?.pinned ?? false,
    hidden: props.bookmark?.hidden ?? false,
});

async function submit() {
    const { bookmark } = props;
    const saved = bookmark
        ? await save(
              () =>
                  api.bookmarks[':id'].$patch({
                      param: { id: String(bookmark.id) },
                      json: values,
                  }),
              'Bookmark updated',
          )
        : await save(
              () => api.bookmarks.$post({ json: { ...values, title: values.title || undefined } }),
              'Bookmark created',
          );
    if (saved) open.value = false;
}
</script>
<template>
    <FormDialog
        v-model:open="open"
        :title="bookmark ? 'Edit bookmark' : 'New bookmark'"
        :busy="busy"
        @submit="submit"
    >
        <FormField v-slot="{ id }" label="Address">
            <Input
                :id="id"
                v-model="values.url"
                type="url"
                required
                placeholder="https://example.com"
            />
        </FormField>
        <FormField
            v-slot="{ id }"
            label="Title"
            :hint="bookmark ? undefined : 'Leave it empty to use the title of the page.'"
        >
            <Input :id="id" v-model="values.title" :required="!!bookmark" maxlength="255" />
        </FormField>
        <SwitchField v-model="values.pinned" label="Pinned" hint="Stays at the top of the list." />
        <HiddenField v-model="values.hidden" />
    </FormDialog>
</template>
