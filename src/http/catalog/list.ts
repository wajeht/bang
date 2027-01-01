import type { bangSorts } from '../../contracts/bangs.ts';
import { createPage, type ListQuery } from '../../contracts/list.ts';
import type { Bang } from './bang.ts';
import { bangs } from './bangs.ts';

function toRow({ t, ts, s, d, u, c, sc, r }: Bang) {
    return {
        trigger: '!' + t,
        aliases: (ts ?? []).map((alias) => '!' + alias),
        name: s,
        domain: d,
        url: u,
        category: c ?? '',
        subcategory: sc ?? '',
        popularity: r ?? 0,
    };
}

const entries = Object.values(bangs).map((bang) => {
    const row = toRow(bang);
    const { trigger, aliases, name, url, category, subcategory } = row;
    const texts = [trigger, ...aliases, name, row.domain, url, category, subcategory];
    return { row, text: texts.join('\n').toLowerCase() };
});

/** The front pages of everything in the catalog. */
export const bangPages = Array.from(new Set(entries.map(({ row }) => `https://${row.domain}`)));

/** Every word has to appear somewhere, except for the popularity. */
export function listBangs({
    q,
    sort,
    direction,
    page,
    perPage,
}: ListQuery<(typeof bangSorts)[number]>) {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const sign = direction === 'asc' ? 1 : -1;
    const rows = entries
        .filter(({ text }) => words.every((word) => text.includes(word)))
        .map(({ row }) => row)
        .sort((a, b) => (a[sort] < b[sort] ? -sign : a[sort] > b[sort] ? sign : 0));
    const start = (page - 1) * perPage;
    return createPage(rows.slice(start, start + perPage), rows.length, perPage);
}
