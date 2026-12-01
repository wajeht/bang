import { setImmediate, setTimeout } from 'node:timers/promises';

const HIGHLIGHT_YIELD_MS = 8;

export function createHtml() {
    const REGEX_WHITESPACE = /\s+/;
    const REGEX_ESCAPE_SPECIAL = /[.*+?^${}()|[\]\\]/g;
    const REGEX_HTML_TAGS = /<[^>]*>/g;
    const REGEX_MULTI_WHITESPACE = /\s+/g;
    const REGEX_SPACE_AROUND_PUNCTUATION = /\s*([./:])\s*/g;
    const REGEX_NEEDS_NORMALIZATION = /[^\S ]|^ | $| {2}| [./:]|[./:] /;
    const REGEX_NBSP = /&nbsp;/g;
    const REGEX_LT_ENTITY = /&lt;/g;
    const REGEX_GT_ENTITY = /&gt;/g;
    const REGEX_AMP_ENTITY = /&amp;/g;
    const REGEX_NL2BR = /(?:\r\n|\r|\n|\t| )/g;
    const REGEX_SCRIPT_UNSAFE = /[<>&\u2028\u2029]/g;
    const REGEX_HTML_CHARS = /[&<>"']/g;
    const REGEX_HTML_AMPERSAND = /&/g;
    const REGEX_HTML_LT = /</g;
    const REGEX_HTML_GT = />/g;
    const REGEX_HTML_DOUBLE_QUOTE = /"/g;
    const REGEX_HTML_APOSTROPHE = /'/g;
    const REGEX_ESCAPE_SENSITIVE_SEARCH = /[&<>"';]/;
    const LARGE_HTML_TEXT_LENGTH = 64 * 1024;

    const HTML_ENTITIES = new Map(
        Object.entries({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;',
        }),
    );

    const ESCAPED_ENTITIES = [...HTML_ENTITIES.values()].join(' ');

    const NL2BR_MAP = new Map(
        Object.entries({
            '\r\n': '<br>',
            '\r': '<br>',
            '\n': '<br>',
            '\t': '&nbsp;&nbsp;&nbsp;&nbsp;',
            ' ': '&nbsp;',
        }),
    );

    function getHtmlEntity(char: string): string {
        return HTML_ENTITIES.get(char) ?? char;
    }

    function escapeHtml(text: string): string {
        if (text.length < LARGE_HTML_TEXT_LENGTH) {
            return text.replace(REGEX_HTML_CHARS, getHtmlEntity);
        }

        if (text.search(REGEX_HTML_CHARS) === -1) return text;

        // Literal replacements avoid a JavaScript callback for common markup characters.
        return text
            .replace(REGEX_HTML_AMPERSAND, getHtmlEntity('&'))
            .replace(REGEX_HTML_LT, getHtmlEntity('<'))
            .replace(REGEX_HTML_GT, getHtmlEntity('>'))
            .replace(REGEX_HTML_DOUBLE_QUOTE, getHtmlEntity('"'))
            .replace(REGEX_HTML_APOSTROPHE, getHtmlEntity("'"));
    }

    function buildSearchPattern(searchTerm: string | null | undefined) {
        const trimmedSearch = searchTerm?.trim();

        if (!trimmedSearch) return undefined;

        const escapedCharacter = HTML_ENTITIES.get(trimmedSearch);

        if (escapedCharacter) {
            // A complete entity in escaped text comes from exactly one input character.
            return { regex: new RegExp(escapedCharacter, 'g'), escapeFirst: true };
        }

        const escapedWords: string[] = [];

        for (const word of trimmedSearch.split(REGEX_WHITESPACE)) {
            escapedWords.push(word.replace(REGEX_ESCAPE_SPECIAL, '\\$&'));
        }

        const regex = new RegExp(escapedWords.join('|'), 'gi');

        // Escaping first preserves matches when the query cannot touch an entity.
        const escapeFirst =
            !REGEX_ESCAPE_SENSITIVE_SEARCH.test(trimmedSearch) &&
            ESCAPED_ENTITIES.search(regex) === -1;

        return { regex, escapeFirst };
    }

    function highlight(text: string, pattern: ReturnType<typeof buildSearchPattern>): string {
        if (!pattern) return escapeHtml(text);

        const { regex, escapeFirst } = pattern;

        if (escapeFirst) return escapeHtml(text).replace(regex, '<mark>$&</mark>');

        if (text.search(REGEX_HTML_CHARS) === -1) return text.replace(regex, '<mark>$&</mark>');

        let result = '';
        let previousEnd = 0;

        for (const match of text.matchAll(regex)) {
            result += escapeHtml(text.slice(previousEnd, match.index));
            result += `<mark>${escapeHtml(match[0])}</mark>`;
            previousEnd = match.index + match[0].length;
        }

        return result + escapeHtml(text.slice(previousEnd));
    }

    function highlightFields<T extends object>(
        item: T,
        fields: (keyof T)[],
        pattern: ReturnType<typeof buildSearchPattern>,
    ) {
        for (const field of fields) {
            if (item[field] != null) {
                Object.assign(item, {
                    [field]: highlight(String(item[field]), pattern),
                });
            }
        }
    }

    return {
        serializeForScript<T>(value: T): string {
            return (JSON.stringify(value) ?? 'null').replace(
                REGEX_SCRIPT_UNSAFE,
                (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`,
            );
        },

        escapeHtml,

        highlightSearchTerm(
            text: string | null | undefined,
            searchTerm: string | null | undefined,
        ) {
            if (text == null) return text;

            return highlight(String(text), buildSearchPattern(searchTerm));
        },

        applyHighlighting<T extends object>(
            items: T[],
            fields: (keyof T)[],
            searchTerm: string | null | undefined,
        ): T[] {
            if (!searchTerm || !items.length) return items;
            const pattern = buildSearchPattern(searchTerm);

            for (const item of items) {
                highlightFields(item, fields, pattern);
            }

            return items;
        },

        async applyHighlightingWithYields<T extends object>(
            items: T[],
            fields: (keyof T)[],
            searchTerm: string | null | undefined,
        ) {
            if (!searchTerm || !items.length) return;

            const pattern = buildSearchPattern(searchTerm);
            let firstYield = true;

            for (const item of items) {
                const start = performance.now();

                highlightFields(item, fields, pattern);

                if (performance.now() - start >= HIGHLIGHT_YIELD_MS) {
                    // Let network and file callbacks run before processing more long results.
                    if (firstYield) {
                        firstYield = false;
                        await setTimeout(0);
                    } else {
                        await setImmediate();
                    }
                }
            }
        },

        stripHtmlTags(text: string | null | undefined): string {
            if (!text) return '';

            const value = String(text);
            const stripped = value.includes('<') ? value.replace(REGEX_HTML_TAGS, '') : value;

            if (!REGEX_NEEDS_NORMALIZATION.test(stripped)) return stripped;

            return stripped
                .replace(REGEX_MULTI_WHITESPACE, ' ')
                .replace(REGEX_SPACE_AROUND_PUNCTUATION, '$1')
                .trim();
        },

        decodeHtmlEntities(html: string): string {
            return html
                .replace(REGEX_HTML_TAGS, '')
                .replace(REGEX_NBSP, ' ')
                .replace(REGEX_LT_ENTITY, '<')
                .replace(REGEX_GT_ENTITY, '>')
                .replace(REGEX_AMP_ENTITY, '&')
                .trim();
        },

        nl2br(str: string | null | undefined): string {
            if (str === null || str === undefined || str === '') {
                return '';
            }

            return String(str).replace(REGEX_NL2BR, (match) => NL2BR_MAP.get(match) || match);
        },
    };
}
