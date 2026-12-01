const REGEX_LIKE_SPECIAL_CHARACTERS = /[\\%_]/g;

// Pair this with an explicit backslash ESCAPE clause. SQLite LIKE folds ASCII case,
// and casting the source to TEXT includes older values stored as BLOBs.
export function escapeLikePattern(value: string): string {
    return value.replace(REGEX_LIKE_SPECIAL_CHARACTERS, '\\$&');
}
