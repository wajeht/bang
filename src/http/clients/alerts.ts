import type { Logger } from '../logger.ts';

interface Options {
    /** Without an address nothing is sent. */
    readonly url: string;
    readonly topic: string;
    readonly token: string;
    readonly logger: Logger;
    readonly request?: (url: string, init: RequestInit) => Promise<unknown>;
}

/** What the `bang` template in ntfy shows. */
export interface Alert {
    readonly method: string;
    readonly path: string;
    readonly error: Error;
    readonly user?: string;
    readonly ip?: string;
    readonly userAgent?: string;
    readonly referer?: string;
    readonly host?: string;
    readonly query?: Record<string, string | undefined>;
    readonly body?: unknown;
}

const secrets = new Set([
    'password',
    'current',
    'token',
    'captcha',
    'secret',
    'apikey',
    'api_key',
    'authorization',
]);

function redact(value: unknown) {
    const text = JSON.stringify(value, (name, part) =>
        secrets.has(name.toLowerCase()) ? '[REDACTED]' : part,
    );
    return text === undefined || text === '{}' ? undefined : text.slice(0, 500);
}

/** Tells the phone when something broke. */
export function createAlerts({ url, topic, token, logger, request = fetch }: Options) {
    return {
        async send({ error, query, body, user = 'anonymous', ...alert }: Alert) {
            if (!url) return;
            const stack = error.stack?.split('\n').filter((line) => !line.includes('node_modules'));
            try {
                await request(`${new URL(topic, url).href}?template=bang&markdown=yes`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        ...(token && { Authorization: `Bearer ${token}` }),
                    },
                    body: JSON.stringify({
                        ...alert,
                        severity: 'error',
                        status: 500,
                        user,
                        errorName: error.name,
                        errorMessage: error.message.slice(0, 200),
                        query: redact(query),
                        body: redact(body),
                        cause: error.cause ? String(error.cause) : undefined,
                        stack: stack?.slice(0, 8).join('\n').slice(0, 1500),
                    }),
                    signal: AbortSignal.timeout(5000),
                });
            } catch (failure) {
                logger.error('alert.failed', { reason: String(failure) });
            }
        },
    };
}

export type Alerts = ReturnType<typeof createAlerts>;
