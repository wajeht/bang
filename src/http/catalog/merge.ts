import { z } from 'zod';
import type { Bang } from './bang.ts';

const required = z.looseObject({
    t: z.string().trim().min(1),
    s: z.string(),
    d: z.string(),
    u: z.string().min(1),
});

function isBang(entry: unknown): entry is Bang {
    return required.safeParse(entry).success;
}

/** Leaves out entries that couldn't open anything. */
export function mergeBangs(sources: readonly (readonly unknown[])[]) {
    const bangs = new Map<string, Bang>();
    for (const bang of sources.flat().filter(isBang)) {
        const t = bang.t.trim();
        // DuckDuckGo leaves out its own domain.
        bangs.set(t, { ...bang, t, d: bang.d || 'duckduckgo.com' });
    }
    return bangs;
}

/** One bang per line keeps the weekly changes readable. */
export function bangFile(bangs: ReadonlyMap<string, Bang>) {
    const lines = Array.from(
        bangs,
        ([trigger, bang]) => `    [${JSON.stringify(trigger)}]: ${JSON.stringify(bang)},`,
    );
    return `import type { Bang } from './bang.ts';

export const bangs: Record<string, Bang> = {
${lines.join('\n')}
};
`;
}
