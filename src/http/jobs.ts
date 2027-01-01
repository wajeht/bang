import type { AppContext } from './context.ts';

/** When things happen on their own, in UTC. */
export function createJobs({
    auth,
    logger,
    previews,
    reminders,
}: Pick<AppContext, 'auth' | 'logger' | 'previews' | 'reminders'>) {
    const jobs = {
        reminders: { schedule: '*/15 * * * *', run: () => reminders.sendDue() },
        verification: { schedule: '0 9 * * 1', run: () => auth.remindUnverified() },
        previews: { schedule: '0 3 * * *', run: () => previews.prepareRecent() },
    } as const;

    async function run(name: keyof typeof jobs) {
        const start = performance.now();
        try {
            await jobs[name].run();
            const elapsedMs = Math.round(performance.now() - start);
            logger.info('job.finished', { name, elapsedMs });
        } catch (error) {
            logger.error('job.failed', { name, reason: String(error) });
        }
    }

    let running: Disposable[] = [];
    return {
        run,
        start() {
            running = (Object.keys(jobs) as (keyof typeof jobs)[]).map((name) =>
                Bun.cron(jobs[name].schedule, () => run(name)),
            );
        },
        stop() {
            for (const job of running) job[Symbol.dispose]();
        },
    };
}
