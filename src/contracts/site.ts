import { z } from 'zod';
import { hasChange, webUrl } from './fields.ts';

export const siteChange = z
    .strictObject({
        name: z.string().trim().min(1).max(50),
        /** Left empty, the configured address counts. */
        url: z.literal('').or(webUrl),
        showFooter: z.boolean(),
        showSearch: z.boolean(),
        showAbout: z.boolean(),
    })
    .partial()
    .refine(hasChange, 'Nothing changed.');
export type SiteChange = z.infer<typeof siteChange>;
