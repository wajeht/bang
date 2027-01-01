import type { ListQuery } from '../../../contracts/list.ts';
import type { NoteChange, NoteInput, noteSorts } from '../../../contracts/notes.ts';
import { rejectMissing } from '../../errors.ts';
import { requireHiddenPassword, requireUnlocked, requireVisible, type Viewer } from '../viewer.ts';
import type { NotesRepository } from './notes.repository.ts';

export function createNotesService({ repository }: { repository: NotesRepository }) {
    function get(viewer: Viewer, id: number) {
        const note = repository.get(viewer.user.id, id) ?? rejectMissing('note');
        return requireVisible(note, viewer);
    }

    return {
        list(viewer: Viewer, query: ListQuery<(typeof noteSorts)[number]>) {
            requireUnlocked(query.hidden, viewer);
            return repository.list(viewer.user.id, query);
        },
        get,
        create(viewer: Viewer, value: NoteInput) {
            requireHiddenPassword(value.hidden, viewer);
            return repository.create({ ...value, userId: viewer.user.id });
        },
        update(viewer: Viewer, id: number, change: NoteChange) {
            get(viewer, id);
            requireHiddenPassword(change.hidden, viewer);
            return repository.update(viewer.user.id, id, change) ?? rejectMissing('note');
        },
        remove: (viewer: Viewer, ids: number[]) => ({
            deleted: repository.remove(viewer.user.id, ids) || rejectMissing('note'),
        }),
    };
}

export type NotesService = ReturnType<typeof createNotesService>;
