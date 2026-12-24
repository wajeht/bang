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
            return text.replaceAll(REGEX_HTML_CHARS, getHtmlEntity);
        }

        if (text.search(REGEX_HTML_CHARS) === -1) {
            return text;
        }

        // Literal replacements avoid a JavaScript callback for common markup characters.
        return text
            .replaceAll(REGEX_HTML_AMPERSAND, getHtmlEntity('&'))
            .replaceAll(REGEX_HTML_LT, getHtmlEntity('<'))
            .replaceAll(REGEX_HTML_GT, getHtmlEntity('>'))
            .replaceAll(REGEX_HTML_DOUBLE_QUOTE, getHtmlEntity('"'))
            .replaceAll(REGEX_HTML_APOSTROPHE, getHtmlEntity("'"));
    }

    function buildSearchPattern(searchTerm: string | null | undefined) {
        const trimmedSearch = searchTerm?.trim();

        if (!trimmedSearch) {
            return undefined;
        }

        const escapedCharacter = HTML_ENTITIES.get(trimmedSearch);

        if (escapedCharacter) {
            // A complete entity in escaped text comes from exactly one input character.
            return { regex: new RegExp(escapedCharacter, 'g'), escapeFirst: true };
        }

        const escapedWords: Array<string> = [];

        for (const word of trimmedSearch.split(REGEX_WHITESPACE)) {
            escapedWords.push(word.replaceAll(REGEX_ESCAPE_SPECIAL, String.raw`\$&`));
        }

        const regex = new RegExp(escapedWords.join('|'), 'gi');

        // Escaping first preserves matches when the query cannot touch an entity.
        const escapeFirst =
            !REGEX_ESCAPE_SENSITIVE_SEARCH.test(trimmedSearch) &&
            ESCAPED_ENTITIES.search(regex) === -1;

        return { regex, escapeFirst };
    }

    function highlight(text: string, pattern: ReturnType<typeof buildSearchPattern>): string {
        if (!pattern) {
            return escapeHtml(text);
        }

        const { regex, escapeFirst } = pattern;

        if (escapeFirst) {
            return escapeHtml(text).replace(regex, '<mark>$&</mark>');
        }

        if (text.search(REGEX_HTML_CHARS) === -1) {
            return text.replace(regex, '<mark>$&</mark>');
        }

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
        fields: Array<keyof T>,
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
            return (JSON.stringify(value) ?? 'null').replaceAll(
                REGEX_SCRIPT_UNSAFE,
                (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`,
            );
        },

        escapeHtml,

        highlightSearchTerm<T>(text: T, searchTerm: string | null | undefined) {
            if (text == null) {
                return text;
            }

            return highlight(String(text), buildSearchPattern(searchTerm));
        },

        applyHighlighting<T extends object>(
            items: Array<T>,
            fields: Array<keyof T>,
            searchTerm: string | null | undefined,
        ): Array<T> {
            if (!searchTerm || !items.length) {
                return items;
            }

            const pattern = buildSearchPattern(searchTerm);

            for (const item of items) {
                highlightFields(item, fields, pattern);
            }

            return items;
        },

        stripHtmlTags(text: string | null | undefined): string {
            if (!text) {
                return '';
            }

            const value = String(text);
            const stripped = value.includes('<') ? value.replaceAll(REGEX_HTML_TAGS, '') : value;

            if (!REGEX_NEEDS_NORMALIZATION.test(stripped)) {
                return stripped;
            }

            return stripped
                .replaceAll(REGEX_MULTI_WHITESPACE, ' ')
                .replaceAll(REGEX_SPACE_AROUND_PUNCTUATION, '$1')
                .trim();
        },

        decodeHtmlEntities(html: string): string {
            return html
                .replaceAll(REGEX_HTML_TAGS, '')
                .replaceAll(REGEX_NBSP, ' ')
                .replaceAll(REGEX_LT_ENTITY, '<')
                .replaceAll(REGEX_GT_ENTITY, '>')
                .replaceAll(REGEX_AMP_ENTITY, '&')
                .trim();
        },

        nl2br<T>(str: T): string {
            if (str === null || str === undefined || str === '') {
                return '';
            }

            return String(str).replaceAll(REGEX_NL2BR, (match) => NL2BR_MAP.get(match) || match);
        },
    };
}
