import { join } from 'path';
import { z } from 'zod';
import { bangFile, mergeBangs } from './merge.ts';

/** Later lists win where triggers clash. */
const sources = [
    'https://duckduckgo.com/bang.js',
    'https://raw.githubusercontent.com/kagisearch/bangs/refs/heads/main/data/bangs.json',
];

async function readBangs(url: string) {
    const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });
    if (!response.ok) throw new Error(`${url} answered ${response.status}`);
    const entries = z
        .array(z.unknown())
        .min(1000)
        .parse(await response.json());
    console.log(`${entries.length} bangs from ${url}`);
    return entries;
}

const bangs = mergeBangs(await Promise.all(sources.map(readBangs)));
await Bun.write(join(import.meta.dirname, 'bangs.ts'), bangFile(bangs));
console.log(`${bangs.size} bangs saved`);
