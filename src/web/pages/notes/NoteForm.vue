<script setup lang="ts">
import { reactive } from 'vue';
import { useRouter } from 'vue-router';
import { api } from '@/api.ts';
import FormField from '@/components/FormField.vue';
import HiddenField from '@/components/HiddenField.vue';
import Markdown from '@/components/Markdown.vue';
import PageHeader from '@/components/PageHeader.vue';
import SwitchField from '@/components/SwitchField.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useSave } from '@/composables/useSave.ts';
import type { Note } from '@/types.ts';

/** Without a note it creates one. */
const props = defineProps<{ note?: Note }>();
const router = useRouter();
const { save, busy } = useSave();
const values = reactive({
    title: props.note?.title ?? '',
    content: props.note?.content ?? '',
    pinned: props.note?.pinned ?? false,
    hidden: props.note?.hidden ?? false,
});
const back = props.note
    ? { label: props.note.title, to: `/notes/${props.note.id}` }
    : { label: 'Notes', to: '/notes' };

async function submit() {
    const { note } = props;
    const saved = note
        ? await save(
              () => api.notes[':id'].$patch({ param: { id: String(note.id) }, json: values }),
              'Note updated',
          )
        : await save(() => api.notes.$post({ json: values }), 'Note created');
    if (saved) await router.replace(`/notes/${saved.id}`);
}
</script>
<template>
    <form @submit.prevent="submit">
        <PageHeader :title="note ? 'Edit note' : 'New note'" :back="back" />
        <div class="grid gap-5">
            <FormField v-slot="{ id }" label="Title">
                <Input :id="id" v-model="values.title" required maxlength="255" />
            </FormField>
            <Tabs default-value="write">
                <TabsList aria-label="Text">
                    <TabsTrigger value="write">Write</TabsTrigger>
                    <TabsTrigger value="preview" :disabled="!values.content">Preview</TabsTrigger>
                </TabsList>
                <TabsContent value="write">
                    <Textarea
                        v-model="values.content"
                        aria-label="Text"
                        placeholder="Markdown works here"
                        required
                        class="max-h-[60vh] min-h-72 font-mono"
                    />
                </TabsContent>
                <TabsContent value="preview" class="min-h-72 rounded-md border p-4">
                    <Markdown :text="values.content" />
                </TabsContent>
            </Tabs>
            <div class="grid max-w-lg gap-5">
                <SwitchField
                    v-model="values.pinned"
                    label="Pinned"
                    hint="Stays at the top of the list."
                />
                <HiddenField v-model="values.hidden" />
            </div>
            <div class="flex justify-end gap-2">
                <Button as-child variant="outline"
                    ><RouterLink :to="back.to">Cancel</RouterLink></Button
                >
                <Button type="submit" :disabled="busy">Save</Button>
            </div>
        </div>
    </form>
</template>
