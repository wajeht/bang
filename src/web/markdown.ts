import createSanitizer from 'dompurify';
import highlighter from 'highlight.js/lib/common';
import { Marked, Renderer } from 'marked';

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
        // Wide tables scroll by themselves instead of stretching the page.
        table(token) {
            const table = Renderer.prototype.table.call(this, token);
            return `<div class="my-7 overflow-x-auto *:my-0">${table}</div>\n`;
        },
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
