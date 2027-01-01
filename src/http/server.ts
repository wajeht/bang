import { createApp } from './app.ts';
import type { AppContext } from './context.ts';
import type { Logger } from './logger.ts';

interface Options {
    context: AppContext;
    logger: Logger;
    hostname: string;
    port: number;
    clientDirectory?: string;
}

export function createHttpServer({ context, logger, hostname, port, clientDirectory }: Options) {
    const app = createApp(context, clientDirectory);
    let server: ReturnType<typeof Bun.serve> | undefined;
    return {
        start() {
            server = Bun.serve({ fetch: app.fetch, hostname, port, idleTimeout: 120 });
            logger.info('server.listening', { address: server.hostname, port: server.port });
            return server;
        },
        async stop() {
            logger.info('server.stopping');
            await server?.stop();
            context.close();
            logger.info('server.stopped');
        },
    };
}
