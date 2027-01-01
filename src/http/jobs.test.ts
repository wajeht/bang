import { expect, test } from 'bun:test';
import { setupApp } from '../test/helpers/app.ts';
import { users } from './db/schema.ts';
import { createJobs } from './jobs.ts';

const day = 86_400_000;

test('people who never opened their link get another one after a week', async () => {
    const { context, createClient, signIn, mails, readLink } = setupApp();
    await signIn();
    const client = createClient();
    await client.post('auth/login', { email: 'new@example.com' });
    const jobs = createJobs(context);
    const sent = mails.length;
    await jobs.run('verification');
    expect(mails).toHaveLength(sent);

    context.db
        .update(users)
        .set({ createdAt: Date.now() - 8 * day })
        .run();
    await jobs.run('verification');
    expect(mails).toHaveLength(sent + 1);
    expect(mails.at(-1)).toMatchObject({
        to: 'new@example.com',
        subject: 'Verify your Bang account',
    });
    await client.post('auth/login/confirm', { token: readLink() });
    expect((await client.get('auth/me')).user.verifiedAt).not.toBeNull();
});

test('pages that changed lately get their previews at night', async () => {
    const { context, signIn, previews } = setupApp();
    const ana = await signIn();
    const ben = await signIn('ben');
    await ana.post('bookmarks', { title: 'A', url: 'https://a.test' });
    await ben.post('bookmarks', { title: 'A', url: 'https://a.test' });
    await ben.post('reminders', { title: 'https://r.test', schedule: { frequency: 'daily' } });
    await createJobs(context).run('previews');
    expect(previews.prepareAll).toHaveBeenCalledWith(['https://a.test', 'https://r.test'], 2000);
});

test('a job that fails is only logged', async () => {
    const { context, logger } = setupApp();
    context.close();
    await createJobs(context).run('reminders');
    expect(logger.error).toHaveBeenCalledWith('job.failed', {
        name: 'reminders',
        reason: expect.any(String),
    });
});
