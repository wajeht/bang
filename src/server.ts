import { createLogger } from './utils/logger.js';
import { createServer, closeServer } from './app.js';

const logger = createLogger({ service: 'server' });

async function gracefulShutdown(
    signal: string,
    serverInfo: Awaited<ReturnType<typeof createServer>>,
) {
    logger.info('shutting down gracefully', { signal });

    setTimeout(() => {
        logger.error('Could not close connections in time, forcefully shutting down');
        process.exit(1);
    }, 10_000).unref();

    try {
        await closeServer(serverInfo);
        process.exit(0);
    } catch (error) {
        logger.error('Error during shutdown', { error });
        process.exit(1);
    }
}

function handleWarning(warning: Error): void {
    logger.warn('Process warning', { name: warning.name, message: warning.message });
}

function handleUncaughtException(error: Error, origin: string) {
    logger.error('Uncaught Exception', { error, origin });
    process.exit(1);
}

function handleUnhandledRejection(cause: unknown, _promise: Promise<unknown>) {
    logger.error('Unhandled Rejection', { cause });
    process.exit(1);
}

async function main() {
    const serverInfo = await createServer();
    process.title = 'bang';

    process.on('SIGINT', () => {
        void gracefulShutdown('SIGINT', serverInfo);
    });
    process.on('SIGTERM', () => {
        void gracefulShutdown('SIGTERM', serverInfo);
    });
    process.on('SIGQUIT', () => {
        void gracefulShutdown('SIGQUIT', serverInfo);
    });

    process.on('warning', handleWarning);
    process.on('uncaughtException', handleUncaughtException);
    process.on('unhandledRejection', handleUnhandledRejection);
}

function handleStartupFailure(error: Error): void {
    logger.error('Failed to start server', { error });
    process.exit(1);
}

main().catch(handleStartupFailure);
