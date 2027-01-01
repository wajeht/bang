/** Names the file after today, such as bookmarks-2026-01-31.html. */
export function fileName(name: string, extension: string) {
    return `${name}-${new Date().toISOString().slice(0, 10)}.${extension}`;
}

export function downloadHeaders(name: string, extension: string) {
    return { 'Content-Disposition': `attachment; filename="${fileName(name, extension)}"` };
}
