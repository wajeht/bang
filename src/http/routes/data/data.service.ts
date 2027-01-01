import { isSystemTrigger } from '../../../contracts/command.ts';
import type {
    AccountRemoval,
    DataFile,
    DataSection,
    RemovableSection,
} from '../../../contracts/data.ts';
import { dataSections } from '../../../contracts/data.ts';
import type { Mailer } from '../../clients/mailer.ts';
import type { BookmarksService } from '../bookmarks/bookmarks.service.ts';
import { fileName } from '../../utils/download.ts';
import type { SiteService } from '../site/site.service.ts';
import type { User } from '../users/users.repository.ts';
import { requireHiddenPassword } from '../viewer.ts';
import type { createDataRepository } from './data.repository.ts';

const iso = (time: number) => new Date(time).toISOString();
const dates = ({ createdAt, updatedAt }: { createdAt: number; updatedAt: number }) => ({
    createdAt: iso(createdAt),
    updatedAt: iso(updatedAt),
});

interface Options {
    readonly repository: ReturnType<typeof createDataRepository>;
    readonly bookmarks: BookmarksService;
    readonly site: SiteService;
    readonly mailer: Mailer;
}

export function createDataService({ repository, bookmarks, site, mailer }: Options) {
    const read = {
        bookmarks: ({ id }: User) =>
            repository.bookmarks(id).map(({ title, url, pinned, hidden, ...row }) => ({
                title,
                url,
                pinned,
                hidden,
                ...dates(row),
            })),
        actions: ({ id }: User) =>
            repository.actions(id).map((row) => ({
                name: row.name,
                trigger: row.trigger,
                url: row.url,
                type: row.type,
                hidden: row.hidden,
                usageCount: row.usageCount,
                lastUsedAt: row.lastUsedAt && iso(row.lastUsedAt),
                ...dates(row),
            })),
        notes: ({ id }: User) =>
            repository.notes(id).map(({ title, content, pinned, hidden, ...row }) => ({
                title,
                content,
                pinned,
                hidden,
                ...dates(row),
            })),
        tabs: ({ id }: User) =>
            repository.tabs(id).map(({ title, trigger, items, ...row }) => ({
                title,
                trigger,
                items: items.map((item) => ({ title: item.title, url: item.url, ...dates(item) })),
                ...dates(row),
            })),
        reminders: ({ id }: User) =>
            repository.reminders(id).map(({ title, content, frequency, dueAt, ...row }) => ({
                title,
                content,
                frequency,
                dueAt: iso(dueAt),
                ...dates(row),
            })),
        preferences: (user: User) => ({
            username: user.username,
            searchProvider: user.searchProvider,
            autocomplete: user.autocomplete,
            timezone: user.timezone,
            theme: user.theme,
            lists: user.preferences,
        }),
    };

    /** The file can be imported again. */
    function exportData(user: User, sections: readonly DataSection[]) {
        return {
            version: 2,
            exportedAt: iso(Date.now()),
            ...Object.fromEntries(sections.map((section) => [section, read[section](user)])),
        };
    }

    async function sendExports({ email, username }: User, attachments: Attachment[]) {
        const { name, url } = site.get();
        await mailer.send({
            fromName: name,
            to: email,
            subject: `Your ${name} data`,
            text: `Hello ${username},

Your ${name} account is being deleted. Attached is what you asked to keep:

${attachments.map(({ filename }) => '- ' + filename).join('\n')}

--
${name}
${url}`,
            attachments,
        });
    }

    return {
        exportData,
        importData(user: User, data: DataFile) {
            const { bookmarks: pages = [], actions = [], notes = [] } = data;
            const hasHidden = [...pages, ...actions, ...notes].some((item) => item.hidden);
            requireHiddenPassword(hasHidden, { user });
            return repository.add(user.id, data, isSystemTrigger);
        },
        removeData: (user: User, sections: readonly RemovableSection[]) =>
            repository.remove(user.id, sections),
        /** An account whose exports can't be sent stays. */
        async removeAccount(user: User, { exports }: AccountRemoval) {
            const attachments: Attachment[] = [];
            if (exports.includes('json')) {
                attachments.push({
                    filename: fileName('bang', 'json'),
                    content: JSON.stringify(exportData(user, dataSections), null, 2),
                });
            }
            if (exports.includes('html')) {
                attachments.push({
                    filename: fileName('bookmarks', 'html'),
                    content: bookmarks.exportHtml(user.id),
                });
            }
            if (attachments.length > 0) await sendExports(user, attachments);
            repository.removeAccount(user.id);
        },
    };
}

interface Attachment {
    readonly filename: string;
    readonly content: string;
}
