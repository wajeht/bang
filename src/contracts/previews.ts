import { z } from 'zod';

export const previewRequest = z.strictObject({
    section: z.enum(['actions', 'bookmarks', 'tabs', 'reminders']),
});
