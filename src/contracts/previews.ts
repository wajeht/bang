import { z } from 'zod';

const sections = ['actions', 'bookmarks', 'tabs', 'reminders'] as const;
export type PreviewSection = (typeof sections)[number];

export const previewRequest = z.strictObject({ section: z.enum(sections) });
