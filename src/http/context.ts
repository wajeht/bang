import type { Alerts } from './clients/alerts.ts';
import type { Captcha } from './clients/captcha.ts';
import { openDatabase } from './db/index.ts';
import { createLogger, type Logger } from './logger.ts';
import type { Mailer } from './clients/mailer.ts';
import type { PageTitles } from './clients/page-titles.ts';
import type { Previews } from './clients/previews.ts';
import { createAccountRepository, createAccountService } from './routes/account/index.ts';
import { createActionsRepository, createActionsService } from './routes/actions/index.ts';
import { createApiKeysRepository, createApiKeysService } from './routes/api-keys/index.ts';
import { createAuthRepository, createAuthService } from './routes/auth/index.ts';
import { createBookmarksRepository, createBookmarksService } from './routes/bookmarks/index.ts';
import { createCommandService } from './routes/command/index.ts';
import { createDataRepository, createDataService } from './routes/data/index.ts';
import { createHealthRepository, createHealthService } from './routes/health/index.ts';
import { createNotesRepository, createNotesService } from './routes/notes/index.ts';
import { createPreviewsRepository, createPreviewsService } from './routes/previews/index.ts';
import { createRemindersRepository, createRemindersService } from './routes/reminders/index.ts';
import { createSearchRepository, createSearchService } from './routes/search/index.ts';
import { createSiteRepository, createSiteService } from './routes/site/index.ts';
import { createTabsRepository, createTabsService } from './routes/tabs/index.ts';
import { createTriggers } from './routes/triggers.ts';
import { createUsersRepository, createUsersService } from './routes/users/index.ts';

interface ContextOptions {
    readonly databaseFile: string;
    readonly appUrl: string;
    readonly mailer: Mailer;
    readonly alerts: Alerts;
    readonly captcha: Captcha;
    readonly titles: PageTitles;
    readonly previews: Previews;
    readonly adminEmail?: string;
    readonly logger?: Logger;
    /** Browser tests log in more often than people do. */
    readonly limitRequests?: boolean;
}

export function createContext({
    databaseFile,
    appUrl,
    mailer,
    alerts,
    captcha,
    titles,
    previews,
    adminEmail = '',
    logger = createLogger(),
    limitRequests = true,
}: ContextOptions) {
    const db = openDatabase(databaseFile);
    const people = createUsersRepository(db);
    const triggers = createTriggers(db);
    const site = createSiteService({ repository: createSiteRepository(db), captcha, appUrl });
    const actions = createActionsService({
        repository: createActionsRepository(db),
        triggers,
        titles,
        previews,
    });
    const bookmarks = createBookmarksService({
        repository: createBookmarksRepository(db),
        titles,
        previews,
    });
    const notes = createNotesService({ repository: createNotesRepository(db) });
    const reminders = createRemindersService({
        repository: createRemindersRepository(db),
        site,
        mailer,
        titles,
        logger,
    });
    const tabs = createTabsService({ repository: createTabsRepository(db), triggers, previews });
    return {
        db,
        logger,
        limitRequests,
        alerts,
        secureCookies: appUrl.startsWith('https:'),
        health: createHealthService({ repository: createHealthRepository(db), logger }),
        site,
        auth: createAuthService({
            repository: createAuthRepository(db),
            users: people,
            site,
            mailer,
            captcha,
            logger,
            appUrl,
            adminEmail,
        }),
        account: createAccountService({ repository: createAccountRepository(db), users: people }),
        actions,
        apiKeys: createApiKeysService({ repository: createApiKeysRepository(db) }),
        bookmarks,
        command: createCommandService({ triggers, actions, bookmarks, notes, reminders, tabs }),
        data: createDataService({ repository: createDataRepository(db), bookmarks, site, mailer }),
        notes,
        previews: createPreviewsService({ repository: createPreviewsRepository(db), previews }),
        reminders,
        search: createSearchService({
            repository: createSearchRepository(db),
            actions,
            bookmarks,
            notes,
            reminders,
            tabs,
        }),
        tabs,
        users: createUsersService({ repository: people }),
        close: () => db.$client.close(),
    };
}

export type AppContext = ReturnType<typeof createContext>;
