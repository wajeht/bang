import type { User } from './users.repository.ts';

/** What people get to see of their own account. */
export function toAccount({ hiddenPasswordHash, ...user }: User) {
    return { ...user, hasHiddenPassword: !!hiddenPasswordHash };
}
