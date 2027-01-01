import type { Captcha } from './captcha.ts';
import { openDatabase } from './db/index.ts';
import { createLogger, type Logger } from './logger.ts';
import type { Mailer } from './mailer.ts';
import { createActionsRepository, createActionsService } from './routes/actions/index.ts';
import { createAuthRepository, createAuthService } from './routes/auth/index.ts';
import { createHealthRepository, createHealthService } from './routes/health/index.ts';
import { createSiteRepository, createSiteService } from './routes/site/index.ts';
import { createTabsRepository, createTabsService } from './routes/tabs/index.ts';
import { createTriggers } from './routes/triggers.ts';
import { createUsersRepository } from './routes/users/index.ts';

interface ContextOptions {
    readonly databaseFile: string;
    readonly appUrl: string;
    readonly mailer: Mailer;
    readonly captcha: Captcha;
    readonly adminEmail?: string;
    readonly logger?: Logger;
}

export function createContext({
    databaseFile,
    appUrl,
    mailer,
    captcha,
    adminEmail = '',
    logger = createLogger(),
}: ContextOptions) {
    const db = openDatabase(databaseFile);
    const users = createUsersRepository(db);
    const triggers = createTriggers(db);
    const site = createSiteService({ repository: createSiteRepository(db), captcha, appUrl });
    return {
        db,
        logger,
        secureCookies: appUrl.startsWith('https:'),
        health: createHealthService({ repository: createHealthRepository(db), logger }),
        site,
        auth: createAuthService({
            repository: createAuthRepository(db),
            users,
            site,
            mailer,
            captcha,
            appUrl,
            adminEmail,
        }),
        actions: createActionsService({ repository: createActionsRepository(db), triggers }),
        tabs: createTabsService({ repository: createTabsRepository(db), triggers }),
        close: () => db.$client.close(),
    };
}

export type AppContext = ReturnType<typeof createContext>;
