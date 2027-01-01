import { markdownPreview } from '../../../contracts/markdown.ts';
import type { Suggestion } from '../../../contracts/search.ts';
import type { ActionsService } from '../actions/actions.service.ts';
import type { BookmarksService } from '../bookmarks/bookmarks.service.ts';
import type { NotesService } from '../notes/notes.service.ts';
import type { RemindersService } from '../reminders/reminders.service.ts';
import type { TabsService } from '../tabs/tabs.service.ts';
import type { Viewer } from '../viewer.ts';
import { suggestionLimit, type createSearchRepository } from './search.repository.ts';

interface Options {
    readonly repository: ReturnType<typeof createSearchRepository>;
    readonly actions: ActionsService;
    readonly bookmarks: BookmarksService;
    readonly notes: NotesService;
    readonly reminders: RemindersService;
    readonly tabs: TabsService;
}

interface Row {
    readonly id: number;
    readonly title: string;
    readonly detail: string;
    readonly pinned?: boolean;
    readonly trigger?: string;
}

function destination(kind: Suggestion['kind'], { id, title, detail, trigger = '' }: Row) {
    // The search box counts how often an action is used.
    if (kind === 'action') return '/?q=' + encodeURIComponent(trigger);
    if (kind === 'bookmark') return detail;
    if (kind === 'note') return `/notes/${id}`;
    if (kind === 'tab') return `/tabs/${id}/launch`;
    // Searching for its title brings it up wherever it is in the list.
    return `/reminders?q=${encodeURIComponent(title.slice(0, 200))}&id=${id}`;
}

function toSuggestions(kind: Suggestion['kind'], rows: readonly Row[]): Suggestion[] {
    return rows.map((row) => ({
        kind,
        pinned: false,
        trigger: null,
        ...row,
        to: destination(kind, row),
    }));
}

export function createSearchService({
    repository,
    actions,
    bookmarks,
    notes,
    reminders,
    tabs,
}: Options) {
    return {
        /** Looks through all lists. Hidden items stay out, even after entering the password. */
        find(viewer: Viewer, q: string) {
            const { id } = viewer.user;
            const query = { q, page: 1, perPage: 1000, direction: 'desc', hidden: false } as const;
            const newest = { ...query, sort: 'createdAt' } as const;
            return {
                bookmarks: bookmarks.list(viewer, newest).rows,
                actions: actions.list(viewer, newest).rows,
                notes: notes.list(viewer, newest).rows,
                tabs: tabs.list(id, newest).rows,
                reminders: reminders.list(id, newest).rows,
            };
        },
        /** Pinned ones come first, then titles that start with the text, then short ones. */
        suggest(userId: number, q: string) {
            if (q.startsWith('!')) return toSuggestions('action', repository.triggers(userId, q));
            const start = q.toLowerCase();
            const notesFound = repository
                .notes(userId, q)
                .map((note) => ({ ...note, detail: markdownPreview(note.detail) }));
            return [
                ...toSuggestions('action', repository.actions(userId, q)),
                ...toSuggestions('bookmark', repository.bookmarks(userId, q)),
                ...toSuggestions('note', notesFound),
                ...toSuggestions('tab', repository.tabs(userId, q)),
                ...toSuggestions('reminder', repository.reminders(userId, q)),
            ]
                .map((item) => ({ item, starts: item.title.toLowerCase().startsWith(start) }))
                .sort(
                    (a, b) =>
                        Number(b.item.pinned) - Number(a.item.pinned) ||
                        Number(b.starts) - Number(a.starts) ||
                        a.item.title.length - b.item.title.length,
                )
                .slice(0, suggestionLimit)
                .map(({ item }) => item);
        },
    };
}
