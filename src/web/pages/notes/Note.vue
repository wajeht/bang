<script setup lang="ts">
import { Copy, Pencil, Pin, Trash2 } from '@lucide/vue';
import { useRouter } from 'vue-router';
import { api } from '@/api.ts';
import ActionMenu from '@/components/ActionMenu.vue';
import Markdown from '@/components/Markdown.vue';
import PageHeader from '@/components/PageHeader.vue';
import { Button } from '@/components/ui/button';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { useConfirm } from '@/composables/useConfirm.ts';
import { useDates } from '@/composables/useDates.ts';
import { useSave } from '@/composables/useSave.ts';
import type { Note } from '@/types.ts';
import { copyNote } from './file.ts';
import NoteItems from './NoteItems.vue';
import NoteLoader from './NoteLoader.vue';

defineProps<{ id: string }>();
const router = useRouter();
const confirm = useConfirm();
const { dateTime } = useDates();
const { save } = useSave();

async function remove({ id, title }: Note) {
    const confirmed = await confirm({
        title: `Delete “${title}”?`,
        message: 'This can’t be undone.',
        action: 'Delete',
    });
    if (!confirmed) return;
    await save(
        () => api.notes.$delete({ json: { ids: [id] } }),
        'Note deleted',
        () => router.replace('/notes'),
    );
}
</script>
<template>
    <NoteLoader :id="id" v-slot="{ note }">
        <article class="mx-auto w-full max-w-3xl">
            <PageHeader :title="note.title" :back="{ label: 'Notes', to: '/notes' }">
                <span class="flex flex-wrap items-center gap-x-3"
                    ><span v-if="note.pinned" class="inline-flex items-center gap-1"
                        ><Pin class="size-3.5" />Pinned</span
                    ><span>Created {{ dateTime(note.createdAt) }}</span
                    ><span v-if="note.updatedAt !== note.createdAt"
                        >Changed {{ dateTime(note.updatedAt) }}</span
                    ><span v-if="note.hidden">Hidden</span></span
                >
                <template #actions>
                    <Button variant="outline" @click="copyNote(note.id)"><Copy />Copy</Button>
                    <Button as-child variant="outline"
                        ><RouterLink :to="`/notes/${note.id}/edit`"
                            ><Pencil />Edit</RouterLink
                        ></Button
                    >
                    <ActionMenu label="More actions">
                        <NoteItems :note="note" />
                        <DropdownMenuItem @select="remove(note)"><Trash2 />Delete</DropdownMenuItem>
                    </ActionMenu>
                </template>
            </PageHeader>
            <Markdown :text="note.content" />
        </article>
    </NoteLoader>
</template>
