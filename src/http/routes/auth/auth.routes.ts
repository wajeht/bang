import { Hono, type Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { loginRequest, loginToken, unlockRequest } from '../../../contracts/account.ts';
import type { AppContext } from '../../context.ts';
import { rejectApiKeys, requireUser, type UserEnv } from '../middleware.ts';
import type { User } from '../users/users.repository.ts';
import { jsonBody } from '../validate.ts';
import { loginDays } from './auth.service.ts';
import { cookiePrefix, loginCookie } from './cookies.ts';

export function account({ hiddenPasswordHash, ...user }: User) {
    return { ...user, hasHiddenPassword: !!hiddenPasswordHash };
}

export function createAuthRoutes({ auth, secureCookies }: AppContext) {
    const prefix = cookiePrefix(secureCookies);
    const cookie = {
        httpOnly: true,
        secure: secureCookies,
        sameSite: 'Lax' as const,
        path: '/',
        prefix,
    };
    const readToken = (c: Context) => getCookie(c, loginCookie, prefix) ?? '';

    return new Hono<UserEnv>()
        .get('/me', (c) => {
            const login = auth.findLogin(readToken(c));
            if (!login) return c.json({ user: null, unlocked: false });
            return c.json({ user: account(login.user), unlocked: login.unlocked });
        })
        .post('/login', jsonBody(loginRequest), async (c) => {
            const { email, next, captcha } = c.req.valid('json');
            await auth.sendLink({ email, next, captcha });
            return c.json({ email });
        })
        .post('/login/confirm', jsonBody(loginToken), (c) => {
            const { token, next } = auth.signIn(c.req.valid('json').token);
            setCookie(c, loginCookie, token, { ...cookie, maxAge: loginDays * 86_400 });
            return c.json({ next });
        })
        .post(
            '/unlock',
            requireUser(auth, secureCookies),
            rejectApiKeys,
            jsonBody(unlockRequest),
            async (c) => {
                const { password } = c.req.valid('json');
                return c.json(await auth.unlock(c.var.user, readToken(c), password));
            },
        )
        .post('/logout', (c) => {
            auth.signOut(readToken(c));
            deleteCookie(c, loginCookie, cookie);
            return c.json({ user: null });
        });
}
