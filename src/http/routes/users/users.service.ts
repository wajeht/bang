import type { ListQuery } from '../../../contracts/list.ts';
import type { userSorts } from '../../../contracts/users.ts';
import { rejectMissing } from '../../errors.ts';
import { toAccount } from './account.ts';
import type { UsersRepository } from './users.repository.ts';

export function createUsersService({ repository }: { repository: UsersRepository }) {
    return {
        list(query: ListQuery<(typeof userSorts)[number]>) {
            const { rows, ...page } = repository.list(query);
            return { ...page, rows: rows.map(toAccount) };
        },
        /** Admins stay, which includes the one asking. */
        remove: (ids: number[]) => ({
            deleted: repository.removeMembers(ids) || rejectMissing('user'),
        }),
    };
}
