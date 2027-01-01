import { isWebUrl } from '../../../contracts/fields.ts';
import type { ListQuery } from '../../../contracts/list.ts';
import type {
    ReminderChange,
    ReminderInput,
    reminderSorts,
    Schedule,
} from '../../../contracts/reminders.ts';
import { rejectInvalid, rejectMissing } from '../../errors.ts';
import { escapeHtml } from '../../utils/html.ts';
import type { Logger } from '../../logger.ts';
import type { Mailer } from '../../clients/mailer.ts';
import type { PageTitles } from '../../clients/page-titles.ts';
import type { SiteService } from '../site/site.service.ts';
import type { User } from '../users/users.repository.ts';
import type { Reminder, RemindersRepository } from './reminders.repository.ts';
import { firstDue, followingDue } from './schedule.ts';

/** Reminders are checked this often, so they go out a little early instead of late. */
export const digestMinutes = 15;

function plan({ timezone, preferences }: User, schedule: Schedule) {
    return {
        frequency: 'frequency' in schedule ? schedule.frequency : null,
        dueAt: firstDue(schedule, Date.now(), preferences.reminders.time, timezone),
    };
}

interface Options {
    readonly repository: RemindersRepository;
    readonly site: SiteService;
    readonly mailer: Mailer;
    readonly titles: PageTitles;
    readonly logger: Logger;
}

export function createRemindersService({ repository, site, mailer, titles, logger }: Options) {
    async function sendDigest(user: User, reminders: readonly Reminder[], now: number) {
        const { name, url } = site.get();
        const date = new Intl.DateTimeFormat('en-US', {
            dateStyle: 'full',
            timeZone: user.timezone,
        }).format(now);
        const lines = reminders.map(({ title, content }, index) => {
            const detail = content && content !== title ? `\n   ${content}` : '';
            return `${index + 1}. ${title}${detail}`;
        });
        const items = reminders.map(({ title, content }) => {
            const link = [content, title].find(isWebUrl);
            if (link) return `<li><a href="${escapeHtml(link)}">${escapeHtml(title)}</a></li>`;
            const detail = content ? `<br>${escapeHtml(content)}` : '';
            return `<li>${escapeHtml(title)}${detail}</li>`;
        });
        await mailer.send({
            fromName: name,
            to: user.email,
            subject: `Reminders for ${date}`,
            text: `Hello ${user.username},

Here are your reminders for ${date}:

${lines.join('\n')}

Manage them at ${new URL('/reminders', url).href}

--
${name}
${url}`,
            html: `<p>Hello ${escapeHtml(user.username)},</p>
<p>Here are your reminders for ${date}:</p>
<ol>
${items.join('\n')}
</ol>
<p><a href="${escapeHtml(new URL('/reminders', url).href)}">Manage your reminders</a></p>
<p>--<br>${escapeHtml(name)}<br><a href="${escapeHtml(url)}">${escapeHtml(url)}</a></p>`,
        });
    }

    const create = (user: User, { schedule, ...value }: ReminderInput) =>
        repository.create({ ...value, ...plan(user, schedule), userId: user.id });

    return {
        list: (userId: number, query: ListQuery<(typeof reminderSorts)[number]>) =>
            repository.list(userId, query),
        get: (userId: number, id: number) =>
            repository.get(userId, id) ?? rejectMissing('reminder'),
        create,
        /** For a page without a title, which then takes the one of the page. */
        add(user: User, value: ReminderInput) {
            const { id, content } = create(user, value);
            void titles.find(content).then((title) => {
                if (title) repository.update(user.id, id, { title });
            });
        },
        update: (user: User, id: number, { schedule, ...change }: ReminderChange) =>
            repository.update(user.id, id, {
                ...change,
                ...(schedule && plan(user, schedule)),
            }) ?? rejectMissing('reminder'),
        remove: (userId: number, ids: number[]) => ({
            deleted: repository.remove(userId, ids) || rejectMissing('reminder'),
        }),
        /** Moves recurring reminders to the person's current usual time and timezone. */
        reschedule(user: User) {
            const reminders = repository.recurring(user.id);
            if (reminders.length === 0) rejectInvalid('None of your reminders repeat.');
            for (const { id, frequency } of reminders) {
                if (frequency) repository.update(user.id, id, plan(user, { frequency }));
            }
            return { count: reminders.length };
        },
        /** Everything due is one email per person. What can't be sent is tried again later. */
        async sendDue(now = Date.now()) {
            const due = repository.due(now + digestMinutes * 60_000);
            for (const rows of Map.groupBy(due, ({ user }) => user.id).values()) {
                const user = rows[0]?.user;
                if (!user) continue;
                const reminders = rows.map(({ reminder }) => reminder);
                try {
                    await sendDigest(user, reminders, now);
                } catch (error) {
                    logger.error('reminders.failed', { userId: user.id, reason: String(error) });
                    continue;
                }
                for (const { id, frequency, dueAt } of reminders) {
                    if (frequency) {
                        const next = followingDue(frequency, dueAt, now, user.timezone);
                        repository.update(user.id, id, { dueAt: next });
                    } else {
                        repository.remove(user.id, [id]);
                    }
                }
                logger.info('reminders.sent', { userId: user.id, count: reminders.length });
            }
        },
    };
}

export type RemindersService = ReturnType<typeof createRemindersService>;
