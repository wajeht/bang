/** Names the file after today, such as bookmarks-2026-01-31.html. */
export function downloadHeaders(name: string, extension: string) {
    const date = new Date().toISOString().slice(0, 10);
    return { 'Content-Disposition': `attachment; filename="${name}-${date}.${extension}"` };
}
