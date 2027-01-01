import { toast } from 'vue-sonner';
import { api, readResponse } from '../../api.ts';

function readNote(id: number) {
    return readResponse(api.notes[':id'].$get({ param: { id: String(id) } }));
}

export async function copyNote(id: number) {
    try {
        const text = readNote(id).then(({ content }) => content);
        // Safari only allows copying while handling a click, so it gets the text later.
        await navigator.clipboard.write([new ClipboardItem({ 'text/plain': text })]);
        toast.success('Note copied');
    } catch {
        toast.error('The note couldn’t be copied.');
    }
}

export async function downloadNote(id: number) {
    try {
        const { title, content } = await readNote(id);
        const link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob([content], { type: 'text/markdown' }));
        link.download = title.replace(/[\\/:*?"<>|]/g, '-') + '.md';
        link.click();
        URL.revokeObjectURL(link.href);
    } catch {
        toast.error('The note couldn’t be downloaded.');
    }
}
