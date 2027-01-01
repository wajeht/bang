import { getConnInfo } from '@hono/bun';
import { Hono, type Context } from 'hono';
import { setCookie } from 'hono/cookie';
import { HTTPException } from 'hono/http-exception';
import { commandRequest, noticeCookie, type Notice } from '../../../contracts/command.ts';
import type { AppContext } from '../../context.ts';
import { findViewer } from '../middleware.ts';
import { jsonBody } from '../validate.ts';
import { createVisitors } from './visitors.ts';

/** The proxy in front adds the address it saw at the end. */
function clientAddress(c: Context) {
    const forwarded = c.req.header('X-Forwarded-For')?.split(',').at(-1)?.trim();
    return forwarded || (c.env ? getConnInfo(c).remote.address : undefined) || 'unknown';
}

const goBack = '<!doctype html><title>Done</title><script src="/back.js"></script>';

/** Answers `/?q=…`, which browsers open for everything typed into their address bar. */
export function createSearchBox({ auth, command, logger, secureCookies }: AppContext) {
    const visitors = createVisitors();

    function stop(c: Context, q: string, notice: Notice) {
        setCookie(c, noticeCookie, JSON.stringify(notice), {
            path: '/command',
            maxAge: 60,
            sameSite: 'Lax',
            secure: secureCookies,
        });
        return c.redirect('/command?q=' + encodeURIComponent(q));
    }

    return new Hono().get('/', async (c, next) => {
        const q = c.req.query('q')?.trim();
        if (!q) return next();
        c.header('Cache-Control', 'no-store');
        const viewer = findViewer(c, auth, secureCookies);
        if (!viewer) {
            const notice = visitors.count(clientAddress(c));
            if (notice) return stop(c, q, notice);
        }
        const site = c.req.header('Sec-Fetch-Site');
        if (viewer && command.needsConsent(q) && (site === 'cross-site' || site === 'same-site')) {
            const message = 'Another website wants to run this. Only go on if you asked for it.';
            return stop(c, q, { reason: 'confirm', message, wait: 0 });
        }
        try {
            const { to } = command.run(q, viewer);
            return to ? c.redirect(to) : c.html(goBack);
        } catch (error) {
            if (error instanceof HTTPException && error.status < 500) {
                const reason = error.status === 403 ? 'locked' : 'error';
                return stop(c, q, { reason, message: error.message, wait: 0 });
            }
            logger.error('search.failed', { reason: String(error) });
            const message = 'Something went wrong. Please try again.';
            return stop(c, q, { reason: 'error', message, wait: 0 });
        }
    });
}

export function createCommandRoutes({ auth, command, secureCookies }: AppContext) {
    return new Hono().post('/', jsonBody(commandRequest), (c) =>
        c.json(command.run(c.req.valid('json').q, findViewer(c, auth, secureCookies))),
    );
}
