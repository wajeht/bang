import { expect, test } from 'bun:test';
import { markdownPreview } from './markdown.ts';

test('a preview only keeps the words', () => {
    const note = `# Shopping

> Buy **milk** and _eggs_ at [the shop](https://shop.test), not \`snake_case_name\`.

- [x] bread
1. butter

| a | b |
| --- | --- |
| c | d |

\`\`\`js
run();
\`\`\`
---
<b>bold</b> ![cat](data:image/png;base64,AAAA)`;
    expect(markdownPreview(note)).toBe(
        'Shopping Buy milk and eggs at the shop, not snake_case_name. bread butter a b c d run(); bold cat',
    );
});

test('a long preview is cut', () => {
    expect(markdownPreview('word '.repeat(100), 9)).toBe('word word…');
    expect(markdownPreview('![cat](data:image/png;base64,' + 'A'.repeat(5000))).toBe('cat');
    expect(markdownPreview('')).toBe('');
});
