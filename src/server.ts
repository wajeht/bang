import { createLogger, flushStdoutLogs } from './utils/logger.js';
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
    }, 10000).unref();

    let exitCode = 0;

    try {
        await closeServer(serverInfo);
    } catch (error) {
        logger.error('Error during shutdown', { error });
        exitCode = 1;
    }

    await flushStdoutLogs();
    process.exit(exitCode);
}

function handleWarning(warning: any) {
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

    process.on('SIGINT', () => gracefulShutdown('SIGINT', serverInfo));
    process.on('SIGTERM', () => gracefulShutdown('SIGTERM', serverInfo));
    process.on('SIGQUIT', () => gracefulShutdown('SIGQUIT', serverInfo));

    process.on('warning', handleWarning);
    process.on('uncaughtException', handleUncaughtException);
    process.on('unhandledRejection', handleUnhandledRejection);
}

main().catch((error: Error) => {
    logger.error('Failed to start server', { error });
    process.exit(1);
});
