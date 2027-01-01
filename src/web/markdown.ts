import createSanitizer from 'dompurify';
import highlighter from 'highlight.js/lib/common';
import { Marked } from 'marked';

const sanitizer = createSanitizer(window);
sanitizer.addHook('afterSanitizeAttributes', (node) => {
    if (!(node instanceof HTMLAnchorElement) || !node.getAttribute('href')) return;
    node.target = '_blank';
    node.rel = 'noreferrer';
});

/** The sanitizer takes these out together with their text. */
const removed = ['script', 'style', 'template'];

/** Shows code outside of code blocks and things like `<host>`, which would vanish. */
function keepText(html: string) {
    return html.replace(/<(?=\/?([a-z][\w-]*))/gi, (bracket, name: string) =>
        removed.includes(name.toLowerCase()) ||
        document.createElement(name) instanceof HTMLUnknownElement
            ? '&lt;'
            : bracket,
    );
}

const markdown = new Marked({
    breaks: true,
    renderer: {
        html: ({ text }) => keepText(text),
        code({ text, lang }) {
            const language = lang?.split(/\s/)[0];
            if (!language || !highlighter.getLanguage(language)) return false;
            const { value } = highlighter.highlight(text, { language });
            return `<pre><code>${value}</code></pre>\n`;
        },
    },
});

/** Safe to put on a page, whoever wrote it. */
export function renderMarkdown(text: string) {
    return sanitizer.sanitize(markdown.parse(text, { async: false }), {
        FORBID_TAGS: ['form'],
    });
}
