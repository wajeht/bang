import { createHash, randomBytes } from 'crypto';
import type { Captcha } from '../../clients/captcha.ts';
import { rejectInvalid } from '../../errors.ts';
import type { Logger } from '../../logger.ts';
import type { Mailer } from '../../clients/mailer.ts';
import type { SiteService } from '../site/site.service.ts';
import type { User, UsersRepository } from '../users/users.repository.ts';
import type { createAuthRepository } from './auth.repository.ts';

export const loginDays = 7;
const linkMinutes = 15;
const unlockMinutes = 30;

export function createToken() {
    return randomBytes(32).toString('base64url');
}

export function hashToken(token: string) {
    return createHash('sha256').update(token).digest('hex');
}

interface Options {
    readonly repository: ReturnType<typeof createAuthRepository>;
    readonly users: UsersRepository;
    readonly site: SiteService;
    readonly mailer: Mailer;
    readonly captcha: Captcha;
    readonly logger: Logger;
    readonly appUrl: string;
    readonly adminEmail: string;
}

export function createAuthService({
    repository,
    users,
    site,
    mailer,
    captcha,
    logger,
    appUrl,
    adminEmail,
}: Options) {
    function createUser(email: string) {
        const name = email.split('@')[0] ?? email;
        const taken = users.findByUsername(name);
        return users.create({
            email,
            username: taken ? `${name}-${randomBytes(3).toString('hex')}` : name,
            isAdmin: email === adminEmail,
        });
    }

    /** The token sits behind the `#`, which browsers keep to themselves. */
    function createLink(userId: number, next: string) {
        const token = createToken();
        const now = Date.now();
        repository.createLink(
            { tokenHash: hashToken(token), userId, next, expiresAt: now + linkMinutes * 60_000 },
            now,
        );
        return new URL('/login#' + token, appUrl).href;
    }

    return {
        /** Anyone who signed up a week ago and never opened a link gets another one. */
        async remindUnverified() {
            const { name, url } = site.get();
            const people = users.unverifiedSince(Date.now() - 7 * 86_400_000);
            for (const { id, email, username } of people) {
                try {
                    await mailer.send({
                        fromName: name,
                        to: email,
                        subject: `Verify your ${name} account`,
                        text: `Hello ${username},

You haven’t verified your ${name} account yet. Open this link to do so:
${createLink(id, '/actions')}

It works once and expires in ${linkMinutes} minutes. If you didn’t create an account, ignore this email.

--
${name}
${url}`,
                    });
                } catch (error) {
                    logger.error('verification.failed', { userId: id, reason: String(error) });
                }
            }
        },
        /** Signing in for the first time creates the account. */
        async sendLink({ email, next, captcha: answer }: LoginRequest) {
            if (!(await captcha.isValid(answer))) rejectInvalid('Solve the captcha again.');
            const user = users.findByEmail(email) ?? createUser(email);
            const { name, url } = site.get();
            await mailer.send({
                fromName: name,
                to: email,
                subject: `Your ${name} login link`,
                text: `Open this link to log in to ${name}:
${createLink(user.id, next)}

It works once and expires in ${linkMinutes} minutes. If you didn’t ask for it, ignore this email.

--
${name}
${url}`,
            });
        },
        signIn(linkToken: string) {
            const now = Date.now();
            const link =
                repository.takeLink(hashToken(linkToken), now) ??
                rejectInvalid('This link has expired. Ask for a new one.');
            const user = users.get(link.userId);
            if (!user?.verifiedAt) users.update(link.userId, { verifiedAt: now });
            const token = createToken();
            repository.createLogin(
                {
                    tokenHash: hashToken(token),
                    userId: link.userId,
                    expiresAt: now + loginDays * 86_400_000,
                },
                now,
            );
            return { token, next: link.next };
        },
        findLogin(token: string) {
            const now = Date.now();
            const login = repository.findLogin(hashToken(token), now);
            return login && { user: login.user, unlocked: login.unlockedUntil > now };
        },
        findKeyOwner: (key: string) => repository.findKeyOwner(hashToken(key), Date.now()),
        async unlock(user: User, token: string, password: string) {
            if (!user.hiddenPasswordHash) {
                rejectInvalid('Set a password for hidden items in the settings first.');
            }
            if (!(await Bun.password.verify(password, user.hiddenPasswordHash))) {
                rejectInvalid('This password is wrong.');
            }
            const unlockedUntil = Date.now() + unlockMinutes * 60_000;
            repository.unlock(hashToken(token), unlockedUntil);
            return { unlockedUntil };
        },
        signOut: (token: string) => repository.removeLogin(hashToken(token)),
    };
}

interface LoginRequest {
    readonly email: string;
    readonly next: string;
    readonly captcha?: string;
}

export type AuthService = ReturnType<typeof createAuthService>;
