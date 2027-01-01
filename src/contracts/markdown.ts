/** The start of a note as plain text, for lists. */
export function markdownPreview(markdown: string, length = 200) {
    const text = markdown
        // Pictures inside a note are longer than everything else, and can be cut off.
        .replace(/!\[([^\]]*)\](?:\([^)]*(?:\)|$))?/g, '$1')
        .replace(/\[([^\]]*)\]\([^)]*(?:\)|$)/g, '$1')
        .replace(/^\s*(?:```|~~~).*$/gm, '')
        .replace(/^\s*\|?(?:\s*:?-+:?\s*\|)+\s*:?-*:?\s*$/gm, '')
        .replace(/<\/?[a-z][^>]*>/gi, '')
        .replace(/^\s*(?:#{1,6}\s+|>\s?|[-*+]\s+(?:\[[ x]\]\s+)?|\d+[.)]\s+)/gim, '')
        .replace(/^\s*(?:[-*_]\s*){3,}$/gm, '')
        .replace(/(\*\*|__|~~|`)(.+?)\1/g, '$2')
        .replace(/(?<![\w*])[*_]([^*_\n]+)[*_](?![\w*])/g, '$1')
        .replace(/\|/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    return text.length > length ? text.slice(0, length).trim() + '…' : text;
}
