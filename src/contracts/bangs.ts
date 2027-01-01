import { listQuery } from './list.ts';

export const bangSorts = [
    'popularity',
    'trigger',
    'name',
    'domain',
    'category',
    'subcategory',
] as const;
export const bangsQuery = listQuery(bangSorts);
