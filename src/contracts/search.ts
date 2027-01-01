import { z } from 'zod';

export const searchQuery = z.object({ q: z.string().trim().min(1).max(200) });

/** Something of one's own that the search box offers while typing. */
export interface Suggestion {
    readonly kind: 'action' | 'bookmark' | 'note' | 'tab' | 'reminder';
    readonly id: number;
    readonly title: string;
    readonly detail: string;
    readonly pinned: boolean;
    /** What to type to open it. */
    readonly trigger: string | null;
    readonly to: string;
}
