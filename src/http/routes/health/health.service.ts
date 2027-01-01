import type { Logger } from '../../logger.ts';
import type { createHealthRepository } from './health.repository.ts';

export function createHealthService({
    repository,
    logger,
}: {
    repository: ReturnType<typeof createHealthRepository>;
    logger: Pick<Logger, 'error'>;
}) {
    return {
        isReady() {
            try {
                return !!repository.check();
            } catch {
                logger.error('health.database.failed');
                return false;
            }
        },
    };
}
