import { openDatabase } from './db/index.ts';
import { createLogger, type Logger } from './logger.ts';
import { createHealthRepository, createHealthService } from './routes/health/index.ts';

interface ContextOptions {
    readonly databaseFile: string;
    readonly logger?: Logger;
}

export function createContext({ databaseFile, logger = createLogger() }: ContextOptions) {
    const db = openDatabase(databaseFile);
    return {
        logger,
        health: createHealthService({ repository: createHealthRepository(db), logger }),
        close: () => db.$client.close(),
    };
}

export type AppContext = ReturnType<typeof createContext>;
