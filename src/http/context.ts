import { createLogger, type Logger } from './logger.ts';
import { createHealthService } from './routes/health/index.ts';

interface ContextOptions {
    readonly logger?: Logger;
}

export function createContext({ logger = createLogger() }: ContextOptions = {}) {
    return { logger, health: createHealthService(), close() {} };
}

export type AppContext = ReturnType<typeof createContext>;
