import { lookup } from 'dns/promises';
import { isIP } from 'net';
import { isPublicAddress } from './addresses.ts';

const timeoutMs = 5000;
const maxBytes = 256 * 1024;
const maxRedirects = 3;
const userAgent = 'Bang/2.0 (https://github.com/wajeht/bang)';

const entities: Record<string, string> = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    nbsp: ' ',
    ndash: '–',
    mdash: '—',
    middot: '·',
    bull: '•',
    raquo: '»',
    laquo: '«',
    hellip: '…',
};

function decodeEntities(html: string) {
    return html.replace(
        /&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|([a-z]+));/gi,
        (match, hex, dec, name) => {
            if (name) return entities[name.toLowerCase()] ?? match;
            const code = hex ? Number.parseInt(hex, 16) : Number(dec);
            return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
        },
    );
}

interface Options {
    /** Resolves names itself and only lets public addresses through. */
    readonly proxy?: string;
    readonly resolve?: (host: string) => Promise<string[]>;
    readonly request?: (url: string, init: BunFetchRequestInit) => Promise<Response>;
}

async function resolveHost(host: string) {
    const addresses = await lookup(host, { all: true });
    return addresses.sort((a, b) => a.family - b.family).map(({ address }) => address);
}

/** Asks pages for their titles without ever reaching into the local network. */
export function createPageTitles({ proxy, resolve = resolveHost, request = fetch }: Options = {}) {
    async function open(url: URL, signal: AbortSignal) {
        const init = {
            headers: { Accept: 'text/html', 'User-Agent': userAgent },
            redirect: 'manual',
            signal,
        } satisfies BunFetchRequestInit;
        const host = url.hostname.replace(/^\[|\]$/g, '');
        if (proxy) {
            if (isIP(host) && !isPublicAddress(host)) return;
            return request(url.href, { ...init, proxy });
        }
        const addresses = isIP(host) ? [host] : await resolve(host);
        const address = addresses[0];
        if (!address || !addresses.every(isPublicAddress)) return;
        // Connects to the address that was checked, so a second lookup can't swap it.
        const pinned = new URL(url);
        pinned.hostname = isIP(address) === 6 ? `[${address}]` : address;
        return request(pinned.href, {
            ...init,
            headers: { ...init.headers, Host: url.host },
            tls: { serverName: host },
        });
    }

    async function read(response: Response) {
        const decoder = new TextDecoder();
        let bytes = 0;
        let html = '';
        for await (const chunk of response.body ?? []) {
            bytes += chunk.length;
            if (bytes > maxBytes) return;
            html += decoder.decode(chunk, { stream: true });
            const title = /<title\b[^>]*>([^<]*)<\/title\s*>/i.exec(html)?.[1];
            if (title !== undefined) {
                return decodeEntities(title).replace(/\s+/g, ' ').trim().slice(0, 100).trim();
            }
        }
    }

    return {
        async find(address: string) {
            const signal = AbortSignal.timeout(timeoutMs);
            try {
                let url = new URL(address);
                for (let redirects = 0; redirects <= maxRedirects; redirects++) {
                    if (!/^https?:$/.test(url.protocol) || url.username || url.password) return;
                    const response = await open(url, signal);
                    const next = response?.headers.get('location');
                    if (response && response.status >= 300 && response.status < 400 && next) {
                        await response.body?.cancel();
                        url = new URL(next, url);
                        continue;
                    }
                    return response?.ok ? (await read(response)) || undefined : undefined;
                }
            } catch {
                // A page that can't be read has no title.
            }
        },
    };
}

/** Stands in for a title until the page answers. */
export function shortUrl(url: string) {
    return url
        .replace(/^https?:\/\/(www\.)?/i, '')
        .replace(/\/$/, '')
        .slice(0, 255);
}

export type PageTitles = ReturnType<typeof createPageTitles>;
