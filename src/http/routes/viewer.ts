import { rejectInvalid, rejectLocked } from '../errors.ts';
import type { User } from './users/users.repository.ts';

/** Who is asking, and whether they entered the password for hidden items. */
export interface Viewer {
    readonly user: User;
    readonly unlocked: boolean;
}

/** Hidden items look different from missing ones, as they belong to the person asking. */
export function requireVisible<T extends { hidden: boolean }>(item: T, { unlocked }: Viewer) {
    return item.hidden && !unlocked ? rejectLocked() : item;
}

/** A list leaves hidden items out unless they are asked for. */
export function requireUnlocked(hidden: boolean, { unlocked }: Viewer) {
    if (hidden && !unlocked) rejectLocked();
}

/** Without a password nobody could ever see the item again. */
export function requireHiddenPassword(hidden: boolean | undefined, { user }: Pick<Viewer, 'user'>) {
    if (hidden && !user.hiddenPasswordHash) {
        rejectInvalid('Set a password for hidden items in the settings first.');
    }
}
