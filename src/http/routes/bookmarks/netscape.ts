import { escapeHtml } from '../../utils/html.ts';

interface Bookmark {
    readonly url: string;
    readonly title: string;
    readonly createdAt: number;
}

/** The format every browser can import. */
export function bookmarksHtml(bookmarks: readonly Bookmark[]) {
    const lines = bookmarks.map(
        ({ url, title, createdAt }) =>
            `<DT><A HREF="${escapeHtml(url)}" ADD_DATE="${Math.floor(createdAt / 1000)}">${escapeHtml(title)}</A>`,
    );
    return `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<!-- This is an automatically generated file.
     It will be read and overwritten.
     DO NOT EDIT! -->
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
<TITLE>Bookmarks</TITLE>
<H1>Bookmarks</H1>
<DL><p>
${lines.join('\n')}
</DL><p>
`;
}
