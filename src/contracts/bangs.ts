import { listQuery } from './list.ts';

export const bangSorts = [
    'trigger',
    'name',
    'domain',
    'category',
    'subcategory',
    'popularity',
] as const;
export const bangsQuery = listQuery(bangSorts, 'asc');
