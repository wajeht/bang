<script setup lang="ts">
import { Copy, Download, Eye, EyeOff, Pencil, Pin, PinOff } from '@lucide/vue';
import { api } from '@/api.ts';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { useLogin } from '@/composables/useLogin.ts';
import { useSave } from '@/composables/useSave.ts';
import type { Note, NoteRow } from '@/types.ts';
import { copyNote, downloadNote } from './file.ts';

/** What people can do with a note, in any of its menus. */
const props = defineProps<{ note: Note | NoteRow }>();
const { account } = useLogin();
const { save } = useSave();

function change(json: { pinned?: boolean; hidden?: boolean }, message: string) {
    const param = { id: String(props.note.id) };
    void save(() => api.notes[':id'].$patch({ param, json }), message);
}
</script>
<template>
    <DropdownMenuItem
        @select="change({ pinned: !note.pinned }, note.pinned ? 'Note unpinned' : 'Note pinned')"
        ><PinOff v-if="note.pinned" /><Pin v-else />{{
            note.pinned ? 'Unpin' : 'Pin'
        }}</DropdownMenuItem
    >
    <DropdownMenuItem as-child
        ><RouterLink :to="`/notes/${note.id}/edit`"><Pencil />Edit</RouterLink></DropdownMenuItem
    >
    <DropdownMenuItem @select="copyNote(note.id)"><Copy />Copy</DropdownMenuItem>
    <DropdownMenuItem @select="downloadNote(note.id)"><Download />Download</DropdownMenuItem>
    <DropdownMenuItem
        v-if="account?.hasHiddenPassword"
        @select="
            change({ hidden: !note.hidden }, note.hidden ? 'Note is visible again' : 'Note hidden')
        "
        ><Eye v-if="note.hidden" /><EyeOff v-else />{{
            note.hidden ? 'Stop hiding' : 'Hide'
        }}</DropdownMenuItem
    >
</template>
