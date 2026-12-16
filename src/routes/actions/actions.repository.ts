import { filterCollection, pickUpdateFields } from '../../db/collection-query.js';
import type { Knex } from 'knex';
import type {
    Action,
    ActionTypes,
    Actions,
    ActionsQueryParams,
    AppContext,
} from '../../type.js';

export function createActionsRepository(ctx: AppContext): Actions {
    const ALLOWED_SORT_KEYS = new Set([
        'name',
        'trigger',
        'url',
        'created_at',
        'action_type',
        'last_read_at',
        'usage_count',
        'hidden',
    ]);

    const ALLOWED_UPDATE_FIELDS = new Set(['name', 'trigger', 'url', 'actionType', 'hidden']);
    const VALID_ACTION_TYPES = new Set(['search', 'redirect']);

    return {
        all: async ({
            user,
            perPage,
            page,
            search,
            sortKey,
            direction,
            excludeHidden = false,
            isLengthAware = true,
        }: ActionsQueryParams) => {
            const query = ctx.db.select(
                'bangs.id',
                'bangs.user_id',
                'bangs.action_type',
                'bangs.created_at',
                'bangs.updated_at',
                'bangs.last_read_at',
                'bangs.usage_count',
                'bangs.hidden',
                'bangs.name',
                'bangs.trigger',
                'bangs.url',
            );

            query.from('bangs').where('bangs.user_id', user.id);

            // Exclude hidden redirect actions if requested
            if (excludeHidden) {
                query.where((q: Knex.QueryBuilder) => {
                    q.where((subQ: Knex.QueryBuilder) => {
                        // Include all non-redirect actions
                        subQ.whereNot('bangs.action_type', 'redirect')
                            // Or redirect actions that are not hidden
                            .orWhere((innerQ: Knex.QueryBuilder) => {
                                innerQ
                                    .where('bangs.action_type', 'redirect')
                                    .where((hiddenQ: Knex.QueryBuilder) => {
                                        hiddenQ
                                            .where('bangs.hidden', false)
                                            .orWhereNull('bangs.hidden');
                                    });
                            });
                    });
                });
            }

            if (search) {filterCollection(ctx, query, search, 'bangs', ['name', 'trigger', 'url']);}

            if (ALLOWED_SORT_KEYS.has(sortKey)) {
                query.orderBy(`bangs.${sortKey}`, direction);
            } else {
                query.orderBy('bangs.created_at', 'desc');
            }

            return ctx.database.paginate(query, { perPage, currentPage: page, isLengthAware });
        },

        create: async (action: Action & { actionType: ActionTypes }) => {
            if (
                !action.name ||
                !action.trigger ||
                !action.url ||
                !action.actionType ||
                !action.user_id
            ) {
                throw new Error('Missing required fields to create an action');
            }

            if (!VALID_ACTION_TYPES.has(action.actionType)) {
                throw new Error('Invalid action type');
            }

            const { actionType, ...rest } = action;
            const actionData = { ...rest, action_type: actionType };

            const [createdAction] = await ctx.db('bangs').insert(actionData).returning('*');

            if (!createdAction) {
                throw new Error('Action creation failed');
            }

            return createdAction;
        },

        read: async (id: number, userId: number) => {
            const action = await ctx.db
                .select(
                    'bangs.id',
                    'bangs.user_id',
                    'bangs.name',
                    'bangs.trigger',
                    'bangs.url',
                    'bangs.action_type',
                    'bangs.created_at',
                    'bangs.last_read_at',
                    'bangs.hidden',
                )
                .from('bangs')
                .where({ id, user_id: userId })
                .first();

            return action ?? null;
        },
        update: async (
            id: number,
            userId: number,
            updates: Partial<Action> & { actionType: ActionTypes },
        ) => {
            const updateData = pickUpdateFields(updates, ALLOWED_UPDATE_FIELDS);

            if (!VALID_ACTION_TYPES.has(updates.actionType)) {
                throw new Error('Invalid action type');
            }

            const action_type = ctx.libs.z.enum(['search', 'redirect']).parse(updates.actionType);

            const { actionType: _actionType, ...rest } = updateData;

            const [updatedAction] = await ctx
                .db('bangs')
                .where({ id, user_id: userId })
                .update({ ...rest, action_type })
                .returning('*');

            return updatedAction ?? null;
        },

        delete: async (ids: Array<number>, userId: number) => {
            return ctx.db('bangs').whereIn('id', ids).where('user_id', userId).delete();
        },
    };
}
