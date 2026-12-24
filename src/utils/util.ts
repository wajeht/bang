import type { Action, Note, Tab, TabItem, Reminder, User } from '../type.js';
import type {
    Bookmark,
    AppContext,
    BookmarkToExport,
    ColumnPreferences,
    PaginateArrayOptions,
    CapVerifyResponse,
} from '../type.js';
import { fetchPublicPageTitle } from './page-title.js';
import type { Request } from 'express';

const DEFAULT_SCREENSHOT_PREFETCH_BATCH_SIZE = 5;

const DEFAULT_SCREENSHOT_PREFETCH_TIMEOUT_MS = 10_000;

const DEFAULT_SCREENSHOT_PREFETCH_USER_AGENT = 'Bang/1.0 (https://bang.jaw.dev)';

interface UserDataExport {
    exported_at: string;
    version: string;
    bookmarks?: Array<Pick<Bookmark, 'title' | 'url' | 'pinned' | 'hidden' | 'created_at'>>;
    actions?: Array<
        Pick<Action, 'trigger' | 'name' | 'url' | 'action_type' | 'hidden' | 'created_at'>
    >;
    notes?: Array<Pick<Note, 'title' | 'content' | 'pinned' | 'hidden' | 'created_at'>>;
    tabs?: Array<
        Pick<Tab, 'trigger' | 'title' | 'created_at' | 'updated_at'> & {
            items: Array<Pick<TabItem, 'title' | 'url' | 'created_at' | 'updated_at'>>;
        }
    >;
    reminders?: Array<
        Pick<
            Reminder,
            'title' | 'content' | 'due_date' | 'reminder_type' | 'frequency' | 'created_at'
        >
    >;
    user_preferences?: Pick<
        User,
        | 'username'
        | 'default_search_provider'
        | 'autocomplete_search_on_homepage'
        | 'column_preferences'
        | 'timezone'
        | 'theme'
    >;
}

interface ScreenshotPrefetchOptions {
    batchSize?: number;
    delayBetweenBatchesMs?: number;
    timeoutMs?: number;
    userAgent?: string;
}

export function createUtil(context: AppContext) {
    const { db, config, errors } = context;
    const { z } = context.libs;

    const columnPreferencesSchema = z
        .object({
            bookmarks: z
                .object({
                    title: z.boolean().optional(),
                    url: z.boolean().optional(),
                    default_per_page: z.number().optional(),
                    created_at: z.boolean().optional(),
                    pinned: z.boolean().optional(),
                    hidden: z.boolean().optional(),
                })
                .partial()
                .catch({}),
            actions: z
                .object({
                    name: z.boolean().optional(),
                    trigger: z.boolean().optional(),
                    url: z.boolean().optional(),
                    action_type: z.boolean().optional(),
                    usage_count: z.boolean().optional(),
                    default_per_page: z.number().optional(),
                    created_at: z.boolean().optional(),
                    last_read_at: z.boolean().optional(),
                    hidden: z.boolean().optional(),
                })
                .partial()
                .catch({}),
            notes: z
                .object({
                    title: z.boolean().optional(),
                    content: z.boolean().optional(),
                    default_per_page: z.number().optional(),
                    created_at: z.boolean().optional(),
                    pinned: z.boolean().optional(),
                    view_type: z.enum(['table', 'card']).optional(),
                    hidden: z.boolean().optional(),
                })
                .partial()
                .catch({}),
            tabs: z
                .object({
                    title: z.boolean().optional(),
                    trigger: z.boolean().optional(),
                    items_count: z.boolean().optional(),
                    default_per_page: z.number().optional(),
                    created_at: z.boolean().optional(),
                })
                .partial()
                .catch({}),
            reminders: z
                .object({
                    title: z.boolean().optional(),
                    content: z.boolean().optional(),
                    due_date: z.boolean().optional(),
                    next_due: z.boolean().optional(),
                    frequency: z.boolean().optional(),
                    default_per_page: z.number().optional(),
                    created_at: z.boolean().optional(),
                    default_reminder_timing: z.string().optional(),
                    default_reminder_time: z.string().optional(),
                })
                .partial()
                .catch({}),
            users: z
                .object({
                    username: z.boolean().optional(),
                    email: z.boolean().optional(),
                    is_admin: z.boolean().optional(),
                    email_verified_at: z.boolean().optional(),
                    created_at: z.boolean().optional(),
                    default_per_page: z.number().optional(),
                })
                .partial()
                .catch({}),
        })
        .partial()
        .catch({});

    const logger = context.logger.tag('service', 'util');

    const plainTextMarked = new context.libs.Marked({ gfm: true, breaks: true });
    const FTS_TOKEN_REGEX = /[A-Za-z0-9_]+/g;
    const REGEX_LITERAL_SEARCH_CHARACTERS = /[%_\\]/;

    const ACTION_TYPES = ['search', 'redirect'] as const;

    const DEFAULT_COLUMN_PREFERENCES: ColumnPreferences = {
        bookmarks: {
            title: true,
            url: true,
            default_per_page: 10,
            created_at: true,
            pinned: true,
            hidden: true,
        },
        actions: {
            name: true,
            trigger: true,
            url: true,
            action_type: true,
            default_per_page: 10,
            last_read_at: true,
            usage_count: true,
            created_at: true,
            hidden: true,
        },
        notes: {
            title: true,
            content: true,
            default_per_page: 10,
            created_at: true,
            pinned: true,
            view_type: 'table',
            hidden: true,
        },
        tabs: {
            title: true,
            trigger: true,
            items_count: true,
            default_per_page: 10,
            created_at: true,
        },
        reminders: {
            title: true,
            content: true,
            due_date: true,
            next_due: true,
            frequency: true,
            default_per_page: 10,
            created_at: true,
            default_reminder_timing: 'daily',
            default_reminder_time: '09:00',
        },
        users: {
            username: true,
            email: true,
            is_admin: true,
            default_per_page: 10,
            email_verified_at: true,
            created_at: true,
        },
    };

    return {
        ACTION_TYPES,

        buildFtsQuery(search: string): string | null {
            // FTS tokenization drops punctuation that literal searches must preserve.
            if (REGEX_LITERAL_SEARCH_CHARACTERS.test(search)) {
                return null;
            }

            const terms = search.match(FTS_TOKEN_REGEX);

            if (!terms || terms.length === 0 || terms.some((term) => term.length < 2)) {
                return null;
            }

            return terms.map((term) => `"${term}"*`).join(' AND ');
        },

        parseColumnPreferences<T>(raw: T): ColumnPreferences {
            let parsed;
            const serialized = z.string().safeParse(raw);

            try {
                parsed = columnPreferencesSchema.parse(
                    serialized.success ? JSON.parse(serialized.data) : raw,
                );
            } catch {
                parsed = columnPreferencesSchema.parse({});
            }

            return {
                bookmarks: { ...DEFAULT_COLUMN_PREFERENCES.bookmarks, ...parsed.bookmarks },
                actions: { ...DEFAULT_COLUMN_PREFERENCES.actions, ...parsed.actions },
                notes: { ...DEFAULT_COLUMN_PREFERENCES.notes, ...parsed.notes },
                tabs: { ...DEFAULT_COLUMN_PREFERENCES.tabs, ...parsed.tabs },
                reminders: { ...DEFAULT_COLUMN_PREFERENCES.reminders, ...parsed.reminders },
                users: { ...DEFAULT_COLUMN_PREFERENCES.users, ...parsed.users },
            };
        },

        paginate<T>(array: Array<T>, options: PaginateArrayOptions) {
            const { page, perPage, total } = options;
            const currentPage = Math.max(1, page);
            const offset = (currentPage - 1) * perPage;
            const data = array.slice(offset, offset + perPage);
            const lastPage = Math.ceil(total / perPage);

            return {
                data,
                total,
                perPage,
                currentPage,
                lastPage,
                from: offset + 1,
                to: offset + data.length,
                hasNext: currentPage < lastPage,
                hasPrev: currentPage > 1,
            };
        },

        normalizeBangTrigger(trigger: string): string {
            if (!trigger.length) {
                throw new errors.ValidationError({ trigger: 'Trigger cannot be empty' });
            }

            trigger = trigger.trim();

            if (trigger.startsWith('!')) {
                return trigger;
            }

            return `!${trigger}`;
        },

        ensureHttps(url: string): string {
            url = url.trim();

            if (url.length === 0) {
                throw new Error('Invalid input: URL cannot be empty');
            }

            if (url.toLowerCase().startsWith('https://')) {
                return url;
            }

            if (url.toLowerCase().startsWith('http://')) {
                url = url.slice(7);
            }

            url = url.replace(/^\/+/, '');

            return `https://${url}`;
        },

        capitalize(str: string): string {
            if (str === '') {
                return '';
            }

            if (str.length === 1) {
                return str.toUpperCase();
            }

            return str[0]?.toUpperCase() + str.slice(1);
        },

        truncateString(str: string | null | undefined, maxLength = 5) {
            if (!str) {
                return '';
            }

            if (str.length <= maxLength) {
                return str;
            }

            let truncated = str.slice(0, maxLength);

            // Remove trailing space if last char is space
            if (truncated.at(-1) === ' ') {
                truncated = truncated.slice(0, truncated.length - 1);
            }

            return truncated + '...';
        },

        getFaviconUrl(url: string): string {
            try {
                return `https://favicon.jaw.dev/?url=${encodeURIComponent(new URL(url).hostname)}`;
            } catch {
                const withHttps = url.startsWith('http') ? url : `https://${url}`;

                try {
                    return `https://favicon.jaw.dev/?url=${encodeURIComponent(new URL(withHttps).hostname)}`;
                } catch {
                    return `https://favicon.jaw.dev/?url=${encodeURIComponent(url)}`;
                }
            }
        },

        getScreenshotUrl(url: string): string {
            try {
                new URL(url);

                return `https://screenshot.jaw.dev?url=${encodeURIComponent(url)}`;
            } catch {
                const withHttps = url.startsWith('http') ? url : `https://${url}`;

                try {
                    new URL(withHttps);

                    return `https://screenshot.jaw.dev?url=${encodeURIComponent(withHttps)}`;
                } catch {
                    return `https://screenshot.jaw.dev?url=${encodeURIComponent(url)}`;
                }
            }
        },

        prefetchAssets(url: string): void {
            const signal = AbortSignal.timeout(10_000);
            const screenshotUrl = this.getScreenshotUrl(url);
            const faviconUrl = this.getFaviconUrl(url);

            void Promise.allSettled([
                fetch(screenshotUrl, {
                    method: 'HEAD',
                    headers: { 'User-Agent': 'Bang/1.0 (https://bang.jaw.dev) Prefetch' },
                    signal,
                }).then((res) => res.text().catch(() => {})),
                fetch(faviconUrl, {
                    method: 'HEAD',
                    headers: { 'User-Agent': 'Bang/1.0 (https://bang.jaw.dev) Prefetch' },
                    signal,
                }).then((res) => res.text().catch(() => {})),
            ]);
        },

        async prefetchScreenshots(
            urls: Array<string>,
            options: ScreenshotPrefetchOptions = {},
        ): Promise<void> {
            const batchSize = options.batchSize ?? DEFAULT_SCREENSHOT_PREFETCH_BATCH_SIZE;
            const delayBetweenBatchesMs = options.delayBetweenBatchesMs ?? 0;
            const timeoutMs = options.timeoutMs ?? DEFAULT_SCREENSHOT_PREFETCH_TIMEOUT_MS;
            const userAgent = options.userAgent ?? DEFAULT_SCREENSHOT_PREFETCH_USER_AGENT;

            for (let i = 0; i < urls.length; i += batchSize) {
                const batch = urls.slice(i, i + batchSize);
                const requests: Array<Promise<void>> = [];

                for (const url of batch) {
                    requests.push(
                        (async () => {
                            try {
                                const response = await fetch(this.getScreenshotUrl(url), {
                                    method: 'HEAD',
                                    headers: { 'User-Agent': userAgent },
                                    signal: AbortSignal.timeout(timeoutMs),
                                });

                                await response.text().catch(() => {});
                            } catch {
                                // Ignore screenshot cache failures.
                            }
                        })(),
                    );
                }

                await Promise.allSettled(requests);

                if (delayBetweenBatchesMs > 0 && i + batchSize < urls.length) {
                    await new Promise((resolve) => {
                        setTimeout(resolve, delayBetweenBatchesMs);
                    });
                }
            }
        },

        createBookmarkHtml(bookmark: BookmarkToExport): string {
            const escapedUrl = context.utils.html.escapeHtml(bookmark.url);
            const escapedTitle = context.utils.html.escapeHtml(bookmark.title);

            return `<DT><A HREF="${escapedUrl}" ADD_DATE="${bookmark.add_date}">${escapedTitle}</A>`;
        },

        createBookmarkDocument(bookmarks: Array<BookmarkToExport>): string {
            const header = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<!-- This is an automatically generated file.
     It will be read and overwritten.
     DO NOT EDIT! -->
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
<TITLE>Bookmarks</TITLE>
<H1>Bookmarks</H1>
<DL><p>`;

            const footer = '</DL><p>';

            const bookmarksHTML = bookmarks
                .map((bookmark) => this.createBookmarkHtml(bookmark))
                .join('\n');

            return `${header}\n${bookmarksHTML}\n${footer}`;
        },

        async fetchPageTitle(url: string): Promise<string> {
            return fetchPublicPageTitle(url);
        },

        async convertMarkdownToPlainText(
            markdownInput: string | null | undefined,
            maxLength?: number,
        ): Promise<string> {
            if (!markdownInput?.trim()) {
                return '';
            }

            try {
                const htmlOutput = plainTextMarked.parse(markdownInput, { async: false });
                let plainText = htmlOutput.replaceAll(/<(?!\/?mark\b)[^>]*>/g, '');
                plainText = plainText.replaceAll(/\s+/g, ' ').trim();

                if (maxLength && plainText.length > maxLength) {
                    plainText = plainText.slice(0, maxLength).trim() + '...';
                }

                return plainText;
            } catch {
                return '';
            }
        },

        async updateUserBangLastReadAt({
            userId,
            bangId,
        }: {
            userId: number;
            bangId: number;
        }): Promise<void> {
            try {
                await db('bangs')
                    .where({ user_id: userId, id: bangId })
                    .update({
                        last_read_at: db.fn.now(),
                        usage_count: db.raw('usage_count + 1'),
                    });
            } catch (error) {
                logger.error('Error updating bang last read at', { error });
            }
        },

        async checkDuplicateBookmarkUrl(
            userId: number,
            url: string,
            title?: string,
        ): Promise<Bookmark | null> {
            try {
                if (title) {
                    return (
                        (await db('bookmarks').where({ user_id: userId, url, title }).first()) ??
                        null
                    );
                }

                return (await db('bookmarks').where({ user_id: userId, url }).first()) ?? null;
            } catch (error) {
                logger.error('Error checking duplicate bookmark URL', { error, url });

                return null;
            }
        },

        async insertBookmark({
            url,
            userId,
            title,
            pinned,
            hidden,
            req,
        }: {
            url: string;
            userId: number;
            title?: string;
            pinned?: boolean;
            hidden?: boolean;
            req?: Request;
        }): Promise<void> {
            const onPageTitleFailure = (cause: unknown): void => {
                logger.error('Error inserting page title', { error: cause, url });
            };

            try {
                const [bookmark] = await db('bookmarks')
                    .insert({
                        user_id: userId,
                        url,
                        title: title || 'Fetching title...',
                        pinned: pinned || false,
                        hidden: hidden || false,
                    })
                    .returning('*');

                if (!title) {
                    void this.insertPageTitle({ bookmarkId: bookmark?.id, url, req }).catch(
                        onPageTitleFailure,
                    );
                }

                this.prefetchAssets(url);
            } catch (error) {
                logger.error('Error inserting bookmark', { error, url });
            }
        },

        async insertPageTitle({
            bookmarkId,
            actionId,
            reminderId,
            url,
            req,
        }: {
            bookmarkId?: number;
            actionId?: number;
            reminderId?: number;
            url: string;
            req?: Request;
        }): Promise<void> {
            const idCount = [bookmarkId, actionId, reminderId].filter(
                (id) => id !== undefined,
            ).length;

            if (idCount !== 1) {
                throw new errors.HttpError(
                    500,
                    'You must pass in exactly one id: either bookmarkId, actionId, or reminderId',
                    req,
                );
            }

            const title = await this.fetchPageTitle(url);

            if (bookmarkId) {
                try {
                    await db('bookmarks')
                        .where({ id: bookmarkId })
                        .update({ title, updated_at: db.fn.now() });
                } catch (error) {
                    logger.error('Error updating bookmark title', { error, bookmarkId });
                }
            }

            if (actionId) {
                try {
                    await db('bangs')
                        .where({ id: actionId })
                        .update({ name: title, updated_at: db.fn.now() });
                } catch (error) {
                    logger.error('Error updating action name', { error, actionId });
                }
            }

            if (reminderId) {
                try {
                    await db('reminders')
                        .where({ id: reminderId })
                        .update({ title, updated_at: db.fn.now() });
                } catch (error) {
                    logger.error('Error updating reminder title', { error, reminderId });
                }
            }
        },

        async generateUserDataExport(
            userId: number,
            options: {
                includeBookmarks?: boolean;
                includeActions?: boolean;
                includeNotes?: boolean;
                includeUserPreferences?: boolean;
                includeTabs?: boolean;
                includeReminders?: boolean;
            } = {},
        ): Promise<UserDataExport> {
            const {
                includeBookmarks = true,
                includeActions = true,
                includeNotes = true,
                includeUserPreferences = true,
                includeTabs = true,
                includeReminders = true,
            } = options;

            const exportData: UserDataExport = {
                exported_at: context.libs.dayjs().toISOString(),
                version: '1.0',
            };

            const fetchBookmarks = () =>
                includeBookmarks
                    ? db('bookmarks')
                          .where('user_id', userId)
                          .select('title', 'url', 'pinned', 'hidden', 'created_at')
                    : Promise.resolve([]);

            const fetchActions = () =>
                includeActions
                    ? db
                          .select(
                              'bangs.trigger',
                              'bangs.name',
                              'bangs.url',
                              'bangs.action_type',
                              'bangs.hidden',
                              'bangs.created_at',
                          )
                          .from('bangs')
                          .where('bangs.user_id', userId)
                    : Promise.resolve([]);

            const fetchNotes = () =>
                includeNotes
                    ? db('notes')
                          .where('user_id', userId)
                          .select('title', 'content', 'pinned', 'hidden', 'created_at')
                    : Promise.resolve([]);

            const fetchTabs = async () => {
                if (!includeTabs) {
                    return [];
                }

                const tabs = await db('tabs')
                    .where('user_id', userId)
                    .select('id', 'trigger', 'title', 'created_at', 'updated_at')
                    .orderBy('created_at', 'asc');

                const tabIds = tabs
                    .map((tab) => tab.id)
                    .filter((id): id is number => id !== undefined);

                if (tabIds.length === 0) {
                    return [];
                }

                const tabItems = await db('tab_items')
                    .whereIn('tab_id', tabIds)
                    .select('tab_id', 'title', 'url', 'created_at', 'updated_at')
                    .orderBy('created_at', 'asc');

                const itemsByTabId = tabItems.reduce<
                    Record<
                        number,
                        Array<{
                            title: string;
                            url: string;
                            created_at?: string;
                            updated_at?: string;
                        }>
                    >
                >((acc, item) => {
                    (acc[item.tab_id] ??= []).push({
                        title: item.title,
                        url: item.url,
                        created_at: item.created_at,
                        updated_at: item.updated_at,
                    });

                    return acc;
                }, {});

                return tabs.map((tab) => ({
                    trigger: tab.trigger,
                    title: tab.title,
                    created_at: tab.created_at,
                    updated_at: tab.updated_at,
                    items: tab.id === undefined ? [] : (itemsByTabId[tab.id] ?? []),
                }));
            };

            const fetchReminders = () =>
                includeReminders
                    ? db('reminders')
                          .where('user_id', userId)
                          .select(
                              'title',
                              'content',
                              'reminder_type',
                              'frequency',
                              'due_date',
                              'created_at',
                          )
                    : Promise.resolve([]);

            const fetchUserPreferences = () =>
                includeUserPreferences
                    ? db('users')
                          .where('id', userId)
                          .select(
                              'username',
                              'default_search_provider',
                              'autocomplete_search_on_homepage',
                              'column_preferences',
                              'timezone',
                              'theme',
                          )
                          .first()
                    : Promise.resolve(null);

            // A requested backup must be complete before callers can rely on it.
            const [bookmarks, actions, notes, userPrefs, tabs, reminders] = await Promise.all([
                fetchBookmarks(),
                fetchActions(),
                fetchNotes(),
                fetchUserPreferences(),
                fetchTabs(),
                fetchReminders(),
            ]);

            if (includeBookmarks) {
                exportData.bookmarks = bookmarks;
            }

            if (includeActions) {
                exportData.actions = actions;
            }

            if (includeNotes) {
                exportData.notes = notes;
            }

            if (includeTabs) {
                exportData.tabs = tabs;
            }

            if (includeReminders) {
                exportData.reminders = reminders;
            }

            if (includeUserPreferences && userPrefs) {
                userPrefs.column_preferences = this.parseColumnPreferences(
                    userPrefs.column_preferences,
                );
                exportData.user_preferences = userPrefs;
            }

            return exportData;
        },

        async generateBookmarkHtmlExport(userId: number): Promise<string> {
            const bookmarks = await db
                .select('url', 'title', db.raw("strftime('%s', created_at) as add_date"))
                .from('bookmarks')
                .where({ user_id: userId });

            return this.createBookmarkDocument(bookmarks);
        },

        async verifyCapToken(token: string): Promise<CapVerifyResponse> {
            try {
                const result = await fetch(`${config.cap.apiUrl}/siteverify`, {
                    method: 'POST',
                    headers: { 'content-type': 'application/json' },
                    body: JSON.stringify({ secret: config.cap.secretKey, response: token }),
                });

                const outcome = context.libs.z
                    .object({
                        success: context.libs.z.boolean(),
                        challenge_ts: context.libs.z.string().optional(),
                    })
                    .parse(await result.json());

                if (!outcome.success) {
                    throw new Error('Cap validation failed');
                }

                return outcome;
            } catch (error) {
                throw new Error(
                    `Failed to verify Cap token: ${error instanceof Error ? error.message : String(error)}`,
                    { cause: error },
                );
            }
        },

        async addToTabs(
            userId: number,
            tab_id: number,
            type: 'bookmarks' | 'bangs',
            id: number,
        ): Promise<void> {
            if (type !== 'bookmarks' && type !== 'bangs') {
                throw new errors.ValidationError({
                    type: 'Invalid type, must be either "bookmarks" or "bangs"',
                });
            }

            if (!id) {
                throw new errors.ValidationError({ id: 'Invalid id, must be a valid number' });
            }

            const tab = await db('tabs').where({ id: tab_id, user_id: userId }).first();

            if (!tab) {
                throw new errors.ValidationError({
                    tab_id: `Tab with ID ${tab_id} not found for user ${userId}`,
                });
            }

            const item = await db(type).where({ id, user_id: userId }).first();

            if (!item) {
                throw new errors.NotFoundError(`${type} not found`);
            }

            const title = 'title' in item ? item.title : item.name;

            await db('tab_items').insert({
                tab_id,
                title,
                url: item.url,
            });
        },
    };
}
