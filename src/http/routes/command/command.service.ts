import type { z } from 'zod';
import { title as titleField, trigger as triggerField, webUrl } from '../../../contracts/fields.ts';
import { noteInput } from '../../../contracts/notes.ts';
import type { SearchProvider } from '../../../contracts/preferences.ts';
import { bangUrl, findBang } from '../../catalog/find.ts';
import { rejectInvalid, rejectLocked } from '../../errors.ts';
import { shortUrl } from '../../clients/page-titles.ts';
import type { ActionsService } from '../actions/actions.service.ts';
import type { BookmarksService } from '../bookmarks/bookmarks.service.ts';
import type { NotesService } from '../notes/notes.service.ts';
import type { RemindersService } from '../reminders/reminders.service.ts';
import type { TabsService } from '../tabs/tabs.service.ts';
import type { Triggers } from '../triggers.ts';
import type { Viewer } from '../viewer.ts';
import { parseQuery, parseReminder, takeHide, takeUrl } from './parse.ts';

const providers: Record<SearchProvider, string> = {
    duckduckgo: 'https://duckduckgo.com/?q=',
    google: 'https://www.google.com/search?q=',
    yahoo: 'https://search.yahoo.com/search?p=',
    bing: 'https://www.bing.com/search?q=',
};

const pages: Record<string, string> = {
    '@a': '/actions',
    '@action': '/actions',
    '@actions': '/actions',
    '@am': '/settings/users',
    '@admin': '/settings/users',
    '@api': '/api-docs',
    '@b': '/bangs',
    '@bang': '/bangs',
    '@bangs': '/bangs',
    '@bgh': 'https://github.com/wajeht/bang',
    '@bm': '/bookmarks',
    '@bookmark': '/bookmarks',
    '@bookmarks': '/bookmarks',
    '@d': '/settings/data',
    '@data': '/settings/data',
    '@n': '/notes',
    '@note': '/notes',
    '@notes': '/notes',
    '@r': '/reminders',
    '@remind': '/reminders',
    '@reminder': '/reminders',
    '@reminders': '/reminders',
    '@s': '/settings',
    '@settings': '/settings',
    '@t': '/tabs',
    '@tab': '/tabs',
    '@tabs': '/tabs',
    '@u': '/settings/users',
    '@user': '/settings/users',
    '@users': '/settings/users',
};
const lists = new Set([
    '/actions',
    '/bangs',
    '/bookmarks',
    '/notes',
    '/reminders',
    '/tabs',
    '/settings/users',
]);

/** Where to go next. Nowhere means back to where the person came from. */
export interface Destination {
    readonly to: string | null;
}

function read<T>(schema: z.ZodType<T>, value: unknown, otherwise: string) {
    const { data, error } = schema.safeParse(value);
    if (data !== undefined) return data;
    const issue = error?.issues[0];
    return rejectInvalid(issue?.code === 'custom' ? issue.message : otherwise);
}

interface Options {
    readonly triggers: Triggers;
    readonly actions: ActionsService;
    readonly bookmarks: BookmarksService;
    readonly notes: NotesService;
    readonly reminders: RemindersService;
    readonly tabs: TabsService;
}

export function createCommandService({
    triggers,
    actions,
    bookmarks,
    notes,
    reminders,
    tabs,
}: Options) {
    const back: Destination = { to: null };

    const commands: Record<string, (viewer: Viewer, rest: string) => Destination> = {
        '!bm'(viewer, text) {
            const { hidden, rest } = takeHide(text);
            const { url, rest: title } = takeUrl(rest);
            if (!url) rejectInvalid('Add the address of the page: !bm [title] https://example.com');
            bookmarks.create(viewer, {
                url,
                title: title ? read(titleField, title, 'This title is too long.') : undefined,
                hidden,
            });
            return { to: url };
        },
        '!add'(viewer, text) {
            const { hidden, rest } = takeHide(text);
            const [name = '', ...words] = rest.split(/\s+/);
            const { url } = takeUrl(words.join(' '));
            if (!name || !url) {
                rejectInvalid('Add a trigger and an address: !add !trigger https://example.com');
            }
            const trigger = read(triggerField, name, 'This trigger doesn’t work.');
            actions.add(viewer, { trigger, url, hidden });
            return back;
        },
        '!del'(viewer, text) {
            if (!text) rejectInvalid('Say what to delete: !del !trigger');
            const trigger = read(triggerField, text, 'This trigger doesn’t work.');
            const { action, tab } = triggers.find(viewer.user.id, trigger);
            if (!action && !tab) rejectInvalid(`You don’t have ${trigger}.`);
            if (action) actions.remove(viewer, [action.id]);
            if (tab) tabs.remove(viewer.user.id, [tab.id]);
            return back;
        },
        '!edit'(viewer, text) {
            const [name = '', ...words] = text.split(/\s+/);
            const next = words[0]?.startsWith('!') ? words.shift() : undefined;
            const address = words.join(' ');
            if (!name || (!next && !address)) {
                rejectInvalid('Say what to change: !edit !trigger [!new] [https://example.com]');
            }
            const old = read(triggerField, name, 'This trigger doesn’t work.');
            const change = {
                trigger: next && read(triggerField, next, 'This trigger doesn’t work.'),
                url: address ? read(webUrl, address, 'This address doesn’t work.') : undefined,
            };
            const { action, tab } = triggers.find(viewer.user.id, old);
            if (action) {
                actions.change(viewer, action.id, change);
            } else if (tab) {
                if (!change.trigger) rejectInvalid('A tab group doesn’t have an address.');
                tabs.update(viewer.user.id, tab.id, { trigger: change.trigger });
            } else {
                rejectInvalid(`You don’t have ${old}.`);
            }
            return back;
        },
        '!note'(viewer, text) {
            const { hidden, rest } = takeHide(text);
            const pipe = rest.indexOf('|');
            const title = pipe < 0 ? '' : rest.slice(0, pipe).trim();
            const content = rest.slice(pipe + 1).trim();
            if (!content) rejectInvalid('Write something: !note [title |] text');
            const note = { title: title || 'Untitled', content, hidden };
            notes.create(viewer, read(noteInput, note, 'This title is too long.'));
            return back;
        },
        '!remind'(viewer, text) {
            const { timezone, preferences } = viewer.user;
            const { title, ...reminder } = parseReminder(text, {
                ...preferences.reminders,
                timezone,
                now: Date.now(),
            });
            const name = title ?? (reminder.content && shortUrl(reminder.content));
            if (!name) rejectInvalid('Say what to remember: !remind [when] text');
            const value = {
                ...reminder,
                title: read(titleField, name, 'This title is too long.'),
            };
            if (title) reminders.create(viewer.user, value);
            else reminders.add(viewer.user, value);
            return back;
        },
        '!find'(_viewer, text) {
            if (!text) rejectInvalid('Say what to look for: !find text');
            return { to: '/search?q=' + encodeURIComponent(text) };
        },
    };

    function openPage(trigger: string, rest: string): Destination | undefined {
        const page = Object.hasOwn(pages, trigger) ? pages[trigger] : undefined;
        if (!page) return;
        if (!rest) return { to: page };
        if (lists.has(page)) return { to: `${page}?q=${encodeURIComponent(rest)}` };
    }

    function openOwn({ user, unlocked }: Viewer, name: string, rest: string) {
        const { action, tab } = triggers.find(user.id, name);
        if (tab) return { to: `/tabs/${tab.id}/launch` };
        if (!action) return;
        if (action.hidden && !unlocked) rejectLocked();
        actions.markUsed(action.id);
        if (action.type === 'redirect') return { to: action.url };
        return {
            to: action.url.replace(/\{query\}|\{\{\{s\}\}\}/g, () => encodeURIComponent(rest)),
        };
    }

    return {
        /** Does what the search box says. Visitors can only search. */
        run(q: string, viewer?: Viewer): Destination {
            const { trigger, rest } = parseQuery(q);
            const name = trigger?.toLowerCase() ?? '';
            if (viewer) {
                const command = Object.hasOwn(commands, name) ? commands[name] : undefined;
                if (command) return command(viewer, rest);
                const own = openPage(name, rest) ?? openOwn(viewer, name, rest);
                if (own) return own;
            }
            if (trigger?.startsWith('!')) {
                const bang = findBang(trigger.slice(1));
                if (bang) return { to: bangUrl(bang, rest) };
            }
            // An unknown bang still says what someone is looking for, and @names are words.
            const words = trigger?.startsWith('!') ? rest || trigger.slice(1) || q : q.trim();
            const provider = providers[viewer?.user.searchProvider ?? 'duckduckgo'];
            return { to: provider + encodeURIComponent(words) };
        },
        /** These change something for good, so links on other websites can’t run them. */
        needsConsent: (q: string) => /^!(?:del|edit)$/i.test(parseQuery(q).trigger ?? ''),
    };
}

export type CommandService = ReturnType<typeof createCommandService>;
