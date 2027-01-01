import { z } from 'zod';

interface Options {
    readonly url: string;
    readonly siteKey: string;
    readonly secret: string;
}

const outcome = z.object({ success: z.boolean() });

/** Asks Cap whether the answer to its puzzle is right. Without a secret there is no puzzle. */
export function createCaptcha({ url, siteKey, secret }: Options) {
    const base = url.replace(/\/$/, '');
    return {
        endpoint: secret ? `${base}/${siteKey}/` : null,
        async isValid(token: string | undefined) {
            if (!secret) return true;
            if (!token) return false;
            const response = await fetch(`${base}/siteverify`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ secret, response: token }),
                signal: AbortSignal.timeout(10_000),
            });
            return outcome.parse(await response.json()).success;
        },
    };
}

export type Captcha = ReturnType<typeof createCaptcha>;
