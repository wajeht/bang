import { rejectMissing } from '../../errors.ts';
import { createToken, hashToken } from '../auth/auth.service.ts';
import type { createApiKeysRepository } from './api-keys.repository.ts';

export function createApiKeysService({
    repository,
}: {
    repository: ReturnType<typeof createApiKeysRepository>;
}) {
    return {
        list: repository.list,
        /** The key itself is only ever shown here. */
        create(userId: number, name: string) {
            const key = 'bang_' + createToken();
            const row = repository.create({
                userId,
                name,
                keyHash: hashToken(key),
                ending: key.slice(-4),
            });
            return { ...row, key };
        },
        remove: (userId: number, id: number) =>
            repository.remove(userId, id) ?? rejectMissing('key'),
    };
}
