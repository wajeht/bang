import { listQuery } from './list.ts';

export const userSorts = ['createdAt', 'username', 'email', 'isAdmin', 'verifiedAt'] as const;
export const usersQuery = listQuery(userSorts);
