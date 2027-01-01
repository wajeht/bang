import { Hono } from 'hono';

const megabytes = (bytes: number) => Math.round(bytes / 1024 / 1024);

/** How the server is doing. Only for admins. */
export function createMetricsRoutes() {
    return new Hono().get('/', (c) => {
        const { rss, heapTotal, heapUsed, external, arrayBuffers } = process.memoryUsage();
        const { user, system } = process.cpuUsage();
        return c.json({
            memoryMb: {
                rss: megabytes(rss),
                heapTotal: megabytes(heapTotal),
                heapUsed: megabytes(heapUsed),
                external: megabytes(external),
                arrayBuffers: megabytes(arrayBuffers),
            },
            cpuMs: { user: Math.round(user / 1000), system: Math.round(system / 1000) },
            uptimeSeconds: Math.round(process.uptime()),
            bun: Bun.version,
            platform: process.platform,
            arch: process.arch,
        });
    });
}
