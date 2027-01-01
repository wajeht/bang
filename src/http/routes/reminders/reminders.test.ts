import { expect, onTestFinished, setSystemTime, test } from 'bun:test';
import { setupApp } from '../../../test/helpers/app.ts';

const daily = { title: 'Stretch', schedule: { frequency: 'daily' } };
const once = {
    title: 'Call <Mom>',
    content: 'https://meet.test/?a=1&b=2',
    schedule: { date: '2026-01-16', time: '08:00' },
};

function setTime(time: string) {
    setSystemTime(new Date(time));
    onTestFinished(() => {
        setSystemTime();
    });
}

test('a reminder is created, changed and deleted', async () => {
    setTime('2026-01-15T12:00:00Z');
    const { signIn } = setupApp();
    const client = await signIn();
    const created = await client.post('reminders', daily);
    expect(created).toMatchObject({ title: 'Stretch', content: '', frequency: 'daily' });
    expect(created.dueAt).toBe(Date.parse('2026-01-16T09:00:00Z'));

    const path = 'reminders/' + created.id;
    expect(await client.patch(path, { title: 'Run' })).toMatchObject({
        frequency: 'daily',
        dueAt: created.dueAt,
    });
    await client.patch(path, { schedule: once.schedule });
    expect(await client.get(path)).toMatchObject({
        title: 'Run',
        frequency: null,
        dueAt: Date.parse('2026-01-16T08:00:00Z'),
    });
    expect(await (await signIn('ben')).status(path)).toBe(404);
    expect(await client.remove('reminders', { ids: [created.id] })).toEqual({ deleted: 1 });
    expect(await client.status(path)).toBe(404);
});

test('mistakes are explained', async () => {
    const client = await setupApp().signIn();
    const error = (schedule: object) => client.error('reminders', 'POST', { ...daily, schedule });
    expect(await error({ date: '2020-01-01' })).toBe('Choose a time that is still to come.');
    for (const schedule of [
        {},
        { date: '2026-02-31' },
        { frequency: 'yearly' },
        { frequency: 'daily', time: '25:00' },
    ]) {
        expect(await error(schedule)).toBe('Check the schedule.');
    }
});

test('the list starts with what is due next', async () => {
    setTime('2026-01-15T12:00:00Z');
    const client = await setupApp().signIn();
    await client.post('reminders', daily);
    await client.post('reminders', once);
    const titles = async (query: string) =>
        (await client.get('reminders?' + query)).rows.map((row: { title: string }) => row.title);
    expect(await titles('')).toEqual(['Call <Mom>', 'Stretch']);
    expect(await titles('q=daily')).toEqual(['Stretch']);
    expect(await titles('q=meet.test')).toEqual(['Call <Mom>']);
    expect(await titles('sort=title&direction=desc')).toEqual(['Stretch', 'Call <Mom>']);
});

test('due reminders arrive in one email', async () => {
    setTime('2026-01-15T12:00:00Z');
    const { signIn, context, mails } = setupApp();
    const client = await signIn();
    await client.post('reminders', daily);
    await client.post('reminders', once);
    await client.post('reminders', { ...daily, title: 'Rent', schedule: { frequency: 'monthly' } });
    mails.length = 0;

    await context.reminders.sendDue(Date.parse('2026-01-16T07:44:00Z'));
    expect(mails).toEqual([]);
    await context.reminders.sendDue(Date.parse('2026-01-16T09:00:00Z'));
    expect(mails).toHaveLength(1);
    expect(mails[0]).toMatchObject({
        to: 'ana@example.com',
        subject: 'Reminders for Friday, January 16, 2026',
    });
    expect(mails[0]?.text).toContain('1. Stretch\n2. Call <Mom>\n   https://meet.test/?a=1&b=2');
    expect(mails[0]?.html).toContain(
        '<li><a href="https://meet.test/?a=1&amp;b=2">Call &lt;Mom&gt;</a></li>',
    );

    const { rows } = await client.get('reminders');
    expect(rows.map((row: { title: string }) => row.title)).toEqual(['Stretch', 'Rent']);
    expect(rows[0].dueAt).toBe(Date.parse('2026-01-17T09:00:00Z'));
});

test('a failed email is sent again later', async () => {
    setTime('2026-01-15T12:00:00Z');
    const { signIn, context, mailer, logger } = setupApp();
    const client = await signIn();
    await client.post('reminders', once);
    const now = Date.parse('2026-01-16T08:00:00Z');
    mailer.send.mockRejectedValueOnce(new Error('offline'));
    await context.reminders.sendDue(now);
    expect(logger.error).toHaveBeenCalledWith('reminders.failed', {
        userId: client.user.id,
        reason: 'Error: offline',
    });
    expect((await client.get('reminders')).total).toBe(1);
    await context.reminders.sendDue(now);
    expect((await client.get('reminders')).total).toBe(0);
});

test('recurring reminders can move to the usual time', async () => {
    setTime('2026-01-15T12:00:00Z');
    const client = await setupApp().signIn();
    expect(await client.error('reminders/reschedule', 'POST')).toBe(
        'None of your reminders repeat.',
    );
    const schedule = { frequency: 'weekly', time: '18:00' };
    const { id } = await client.post('reminders', { ...daily, schedule });
    await client.post('reminders', once);
    expect(await client.post('reminders/reschedule')).toEqual({ count: 1 });
    expect((await client.get('reminders/' + id)).dueAt).toBe(Date.parse('2026-01-17T09:00:00Z'));
});
