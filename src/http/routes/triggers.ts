import { and, eq, ne } from 'drizzle-orm';
import { systemTriggers } from '../../contracts/command.ts';
import type { Database } from '../db/index.ts';
import { actions, tabs } from '../db/schema.ts';
import { rejectConflict } from '../errors.ts';

/** Actions and tab groups share their triggers, as the search box can only open one of them. */
export function createTriggers(db: Database) {
    return {
        find: (userId: number, trigger: string) => ({
            action: db
                .select()
                .from(actions)
                .where(and(eq(actions.userId, userId), eq(actions.trigger, trigger)))
                .get(),
            tab: db
                .select()
                .from(tabs)
                .where(and(eq(tabs.userId, userId), eq(tabs.trigger, trigger)))
                .get(),
        }),
        requireFree(
            userId: number,
            trigger: string | undefined,
            except: { actionId?: number; tabId?: number } = {},
        ) {
            if (!trigger) return;
            if (systemTriggers.some((reserved) => reserved === trigger)) {
                rejectConflict(`${trigger} is a command of its own.`);
            }
            const { actionId = 0, tabId = 0 } = except;
            const action = db
                .select({ name: actions.name })
                .from(actions)
                .where(
                    and(
                        eq(actions.userId, userId),
                        eq(actions.trigger, trigger),
                        ne(actions.id, actionId),
                    ),
                )
                .get();
            if (action) rejectConflict(`${trigger} already opens “${action.name}”.`);
            const tab = db
                .select({ title: tabs.title })
                .from(tabs)
                .where(and(eq(tabs.userId, userId), eq(tabs.trigger, trigger), ne(tabs.id, tabId)))
                .get();
            if (tab) rejectConflict(`${trigger} already opens the tab group “${tab.title}”.`);
        },
    };
}

export type Triggers = ReturnType<typeof createTriggers>;
