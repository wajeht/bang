import fs from 'node:fs';
import type { Bang } from '../type.js';

interface BangSource {
    name: string;
    url: string;
    priority: number;
}

interface Dependencies {
    fetch: typeof fetch;
    fs: { promises: Pick<typeof fs.promises, 'writeFile'> };
    console: Pick<typeof console, 'log' | 'error'>;
}

export function mergeBangSources(
    sources: Array<{ bangs: Array<Bang>; priority: number }>,
): Map<string, Bang> {
    const result = new Map<string, Bang>();

    // Sort by priority (lowest first, so higher priority overwrites)
    const sortedSources = sources.sort((a, b) => a.priority - b.priority);

    for (const source of sortedSources) {
        for (const bang of source.bangs) {
            if (bang.t && bang.t.trim()) {
                result.set(bang.t.trim(), bang);
            }
        }
    }

    return result;
}

function isBangArray(value: unknown): value is Array<Bang> {
    return Array.isArray(value);
}

function isPlainObject(value: unknown): value is object {
    return value !== null && value !== undefined && !Array.isArray(value);
}

function isBangEnvelope(value: unknown): value is { bangs: Array<Bang> } {
    if (!isPlainObject(value)) {
        return false;
    }

    // SAFETY: Array.isArray verifies the bangs property before it is trusted
    return Array.isArray((value as { bangs?: unknown })['bangs']);
}

export async function fetchBangsFromSource(url: string, fetcher = fetch): Promise<Array<Bang>> {
    if (url.startsWith('http')) {
        const response = await fetcher(url);
        const data: unknown = await response.json();

        if (isBangArray(data)) {
            return data;
        }

        if (isBangEnvelope(data)) {
            return data.bangs;
        }

        return [];
    } else {
        const fileContent = await fs.promises.readFile(url, 'utf8');
        const parsed: unknown = JSON.parse(fileContent);

        if (isBangArray(parsed)) {
            return parsed;
        }

        if (isBangEnvelope(parsed)) {
            return parsed.bangs;
        }

        return [];
    }
}

export function generateBangFile(bangs: Map<string, Bang>): string {
    const rows = [];

    for (const [trigger, bang] of bangs) {
        rows.push(`    [${JSON.stringify(trigger)}]: ${JSON.stringify(bang)},`);
    }

    return `import type { Bang } from '../type.js';\n\nexport const bangs: Record<string, Bang> = {\n${rows.join('\n')}\n};\n`;
}

export function getDefaultSources(): Array<BangSource> {
    return [
        {
            name: 'Kagi',
            url: 'https://raw.githubusercontent.com/kagisearch/bangs/refs/heads/main/data/bangs.json',
            priority: 2,
        },
        {
            name: 'DuckDuckGo',
            url: 'https://duckduckgo.com/bang.js',
            priority: 1,
        },
    ];
}

export function parseCliArgs(args: Array<string>): ParseCliArgsResult {
    if (args.length === 0) {
        return {
            sources: getDefaultSources(),
            outputPath: './src/db/bang.ts',
        };
    }

    if (args.length === 1) {
        return {
            sources: getDefaultSources(),
            outputPath: args[0],
        };
    }

    // Multiple args: last is output, rest are sources
    const outputPath = args.at(-1);
    const sourceUrls = args.slice(0, -1);

    const sources = sourceUrls.map((url, index) => ({
        name: `Source ${index + 1}`,
        url,
        priority: index + 1,
    }));

    return { sources, outputPath };
}

export async function buildBangs(
    sources: Array<BangSource>,
    outputPath: string,
    deps: Dependencies = {
        fetch,
        fs,
        console,
    },
): Promise<{ totalBangs: number; duplicates: number }> {
    const fetchedSources: Array<{ bangs: Array<Bang>; priority: number }> = [];

    for (const source of sources) {
        try {
            const bangs = await fetchBangsFromSource(source.url, deps.fetch);
            fetchedSources.push({ bangs, priority: source.priority });
            deps.console.log(`✓ Fetched ${bangs.length} bangs from ${source.name}`);
        } catch (error) {
            deps.console.error(
                `✗ Failed to fetch from ${source.name}:`,
                error instanceof Error ? error.message : 'Unknown error',
            );
            fetchedSources.push({ bangs: [], priority: source.priority });
        }
    }

    const mergedBangs = mergeBangSources(fetchedSources);
    const content = generateBangFile(mergedBangs);

    await deps.fs.promises.writeFile(outputPath, content);

    const totalFetched = fetchedSources.reduce((sum, s) => sum + s.bangs.length, 0);

    return {
        totalBangs: mergedBangs.size,
        duplicates: totalFetched - mergedBangs.size,
    };
}

export async function main(args: Array<string> = process.argv.slice(2)): Promise<void> {
    const { sources, outputPath } = parseCliArgs(args);

    if (!sources || !outputPath) {
        process.exit(1);
    }

    try {
        await buildBangs(sources, outputPath);
    } catch {
        process.exit(1);
    }
}

// tsx ./src/banger.mts ./src/db/bang.ts
// tsx ./src/banger.mts https://duckduckgo.com/bang.js ./src/db/bang.ts
// tsx ./src/banger.mts https://raw.githubusercontent.com/kagisearch/bangs/refs/heads/main/data/bangs.json ./src/db/bang.ts
if (import.meta.url === `file://${process.argv[1]}`) {
    void main();
}

interface ParseCliArgsResult {
    sources?: Array<BangSource>;
    outputPath?: string;
}
