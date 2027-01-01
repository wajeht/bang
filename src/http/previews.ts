const batchSize = 5;
const timeoutMs = 10_000;

interface Options {
    readonly request?: (url: string, init: RequestInit) => Promise<unknown>;
}

/** The services behind favicons and screenshots are slow once per page, so they are asked early. */
export function createPreviews({ request = fetch }: Options = {}) {
    async function open(service: string, url: string) {
        try {
            await request(`https://${service}.jaw.dev/?url=${encodeURIComponent(url)}`, {
                method: 'HEAD',
                headers: { 'User-Agent': 'Bang/2.0 (https://bang.jaw.dev)' },
                signal: AbortSignal.timeout(timeoutMs),
            });
        } catch {
            // The preview is then made when someone looks at it.
        }
    }

    return {
        async prepare(url: string) {
            await Promise.all([open('screenshot', url), open('favicon', new URL(url).hostname)]);
        },
        async prepareAll(urls: readonly string[], pauseMs = 0) {
            for (let start = 0; start < urls.length; start += batchSize) {
                if (start > 0) await Bun.sleep(pauseMs);
                const batch = urls.slice(start, start + batchSize);
                await Promise.all(batch.map((url) => open('screenshot', url)));
            }
        },
    };
}

export type Previews = ReturnType<typeof createPreviews>;
