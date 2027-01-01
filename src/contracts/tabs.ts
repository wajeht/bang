import { z } from 'zod';
import { hasChange, title, trigger, webUrl } from './fields.ts';
import { listQuery } from './list.ts';

export const tabSorts = ['createdAt', 'title', 'trigger', 'itemCount'] as const;
export const tabsQuery = listQuery(tabSorts);

export const tabInput = z.strictObject({ title, trigger });
export type TabInput = z.infer<typeof tabInput>;
export const tabChange = tabInput.partial().refine(hasChange, 'Nothing changed.');

export const tabItemInput = z.strictObject({ title, url: webUrl });
export type TabItemInput = z.infer<typeof tabItemInput>;
export const tabItemChange = tabItemInput.partial().refine(hasChange, 'Nothing changed.');
