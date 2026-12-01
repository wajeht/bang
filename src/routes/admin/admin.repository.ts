import type { AppContext, Users } from '../../type.js';

export function createUsersRepository(ctx: AppContext): Users {
    return {
        read: async (id, credential) => {
            try {
                const match = credential
                    ? { id, api_key: credential.key, api_key_version: credential.version }
                    : { id };

                const user = await ctx.db('users').where(match).first();

                if (user) {
                    // Convert SQLite integer values to booleans
                    user.is_admin = Boolean(user.is_admin);
                    user.autocomplete_search_on_homepage = Boolean(
                        user.autocomplete_search_on_homepage,
                    );
                }

                return user;
            } catch {
                return null;
            }
        },
        readByEmail: async (email: string) => {
            try {
                const user = await ctx.db('users').where({ email }).first();

                if (user) {
                    // Convert SQLite integer values to booleans
                    user.is_admin = Boolean(user.is_admin);
                    user.autocomplete_search_on_homepage = Boolean(
                        user.autocomplete_search_on_homepage,
                    );
                }

                return user;
            } catch {
                return null;
            }
        },
    };
}
