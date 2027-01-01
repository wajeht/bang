import { z } from 'zod';
import { hasChange, title, webUrl } from './fields.ts';
import { listQuery } from './list.ts';

export const bookmarkSorts = ['createdAt', 'title', 'url', 'pinned', 'hidden'] as const;
export const bookmarksQuery = listQuery(bookmarkSorts);

const fields = z.strictObject({ title, url: webUrl, pinned: z.boolean(), hidden: z.boolean() });
/** Without a title the page is asked for its own. */
export const bookmarkInput = fields.partial({ title: true, pinned: true, hidden: true });
export type BookmarkInput = z.infer<typeof bookmarkInput>;
export const bookmarkChange = fields.partial().refine(hasChange, 'Nothing changed.');
export type BookmarkChange = z.infer<typeof bookmarkChange>;
