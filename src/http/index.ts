import { join } from 'path';
import { devApiPort, serverConfig } from './config.ts';
import { createContext } from './context.ts';
import { createLogger } from './logger.ts';
import { createHttpServer } from './server.ts';

process.umask(0o077);
const logger = createLogger();
const parsed = serverConfig.safeParse(Bun.env);
if (!parsed.success) {
    logger.error('server.configuration.invalid', {
        fields: parsed.error.issues.map((issue) => issue.path.join('.')).join(','),
    });
    process.exit(1);
}
const config = parsed.data;
const production = Bun.env.NODE_ENV === 'production';
const server = createHttpServer({
    context: createContext({ databaseFile: config.DATABASE_FILE, logger }),
    logger,
    hostname: config.HOST,
    port: production ? 80 : devApiPort,
    clientDirectory: production ? join(import.meta.dirname, '../client') : undefined,
});
server.start();

async function stopServer() {
    await server.stop();
}

process.once('SIGINT', stopServer);
process.once('SIGTERM', stopServer);
