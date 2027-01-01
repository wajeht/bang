import type { Bang } from './bang.ts';
import { bangs } from './bangs.ts';

const aliases = new Map(
    Object.values(bangs).flatMap((bang) => (bang.ts ?? []).map((alias) => [alias, bang] as const)),
);

function findExact(trigger: string) {
    return Object.hasOwn(bangs, trigger) ? bangs[trigger] : aliases.get(trigger);
}

/** A few built-in triggers have capital letters. */
export function findBang(trigger: string) {
    return findExact(trigger) ?? findExact(trigger.toLowerCase());
}

/** Without a search it opens the front page. Some addresses are relative to their domain. */
export function bangUrl({ u, d }: Pick<Bang, 'u' | 'd'>, search: string) {
    if (!search) return `https://${d}`;
    return new URL(u.replaceAll('{{{s}}}', encodeURIComponent(search)), `https://${d}`).href;
}
