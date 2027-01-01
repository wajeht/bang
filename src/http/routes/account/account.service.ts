import type {
    AccountChange,
    HiddenPasswordChange,
    PreferencesChange,
} from '../../../contracts/account.ts';
import { rejectConflict, rejectInvalid, rejectMissing } from '../../errors.ts';
import { toAccount } from '../users/account.ts';
import type { User, UsersRepository } from '../users/users.repository.ts';
import type { createAccountRepository } from './account.repository.ts';

async function requirePassword({ hiddenPasswordHash }: User, password: string | undefined) {
    if (!hiddenPasswordHash) return;
    if (!password || !(await Bun.password.verify(password, hiddenPasswordHash))) {
        rejectInvalid('The current password is wrong.');
    }
}

export function createAccountService({
    repository,
    users,
}: {
    repository: ReturnType<typeof createAccountRepository>;
    users: UsersRepository;
}) {
    function save(id: number, change: Parameters<UsersRepository['update']>[1]) {
        return toAccount(users.update(id, change) ?? rejectMissing('account'));
    }

    return {
        update(user: User, change: AccountChange) {
            const { username, email } = change;
            if (username && username !== user.username && users.findByUsername(username)) {
                rejectConflict('This username is taken.');
            }
            if (!email || email === user.email) return save(user.id, change);
            if (users.findByEmail(email)) rejectConflict('This email is taken.');
            return save(user.id, { ...change, verifiedAt: null });
        },
        updatePreferences: (user: User, change: PreferencesChange) =>
            save(user.id, { preferences: { ...user.preferences, ...change } }),
        async setHiddenPassword(user: User, { current, password }: HiddenPasswordChange) {
            await requirePassword(user, current);
            return save(user.id, { hiddenPasswordHash: await Bun.password.hash(password) });
        },
        async removeHiddenPassword(user: User, current: string) {
            if (!user.hiddenPasswordHash) rejectInvalid('There is no password to remove.');
            await requirePassword(user, current);
            return toAccount(repository.removeHiddenPassword(user.id) ?? rejectMissing('account'));
        },
    };
}
