import type { BookmarkChange, BookmarkInput, bookmarkSorts } from '../../../contracts/bookmarks.ts';
import type { ListQuery } from '../../../contracts/list.ts';
import { rejectConflict, rejectMissing } from '../../errors.ts';
import type { PageTitles } from '../../page-titles.ts';
import type { Previews } from '../../previews.ts';
import { requireHiddenPassword, requireUnlocked, requireVisible, type Viewer } from '../viewer.ts';
import type { Bookmark, BookmarksRepository } from './bookmarks.repository.ts';
import { bookmarksHtml } from './netscape.ts';

/** Stands in for the title until the page answers. */
function shortUrl(url: string) {
    return url
        .replace(/^https?:\/\/(www\.)?/i, '')
        .replace(/\/$/, '')
        .slice(0, 255);
}

export function createBookmarksService({
    repository,
    titles,
    previews,
}: {
    repository: BookmarksRepository;
    titles: PageTitles;
    previews: Previews;
}) {
    function get(viewer: Viewer, id: number) {
        const bookmark = repository.get(viewer.user.id, id) ?? rejectMissing('bookmark');
        return requireVisible(bookmark, viewer);
    }
    async function addTitle(bookmark: Bookmark) {
        const title = await titles.find(bookmark.url);
        if (!title) return bookmark;
        return repository.update(bookmark.userId, bookmark.id, { title }) ?? bookmark;
    }

    return {
        list(viewer: Viewer, query: ListQuery<(typeof bookmarkSorts)[number]>) {
            requireUnlocked(query.hidden, viewer);
            return repository.list(viewer.user.id, query);
        },
        get,
        /** The bookmark is saved at once. Only its title may have to wait for the page. */
        create(viewer: Viewer, { title, ...value }: BookmarkInput) {
            requireHiddenPassword(value.hidden, viewer);
            const userId = viewer.user.id;
            const twin = repository.findByUrl(userId, value.url, title);
            if (twin) rejectConflict(`You already saved this page as “${twin.title}”.`);
            const bookmark = repository.create({
                ...value,
                userId,
                title: title ?? shortUrl(value.url),
            });
            void previews.prepare(value.url);
            return { bookmark, titled: title ? Promise.resolve(bookmark) : addTitle(bookmark) };
        },
        update(viewer: Viewer, id: number, change: BookmarkChange) {
            get(viewer, id);
            requireHiddenPassword(change.hidden, viewer);
            return repository.update(viewer.user.id, id, change) ?? rejectMissing('bookmark');
        },
        remove: (viewer: Viewer, ids: number[]) => ({
            deleted: repository.remove(viewer.user.id, ids) || rejectMissing('bookmark'),
        }),
        exportHtml: (userId: number) => bookmarksHtml(repository.all(userId)),
    };
}
