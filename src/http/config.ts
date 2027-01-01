import { z } from 'zod';

export const devApiPort = 8080;

const required = z.string().trim().min(1);

export const serverConfig = z.object({
    HOST: required.default('127.0.0.1'),
    DATABASE_FILE: required.default('./data/db.sqlite'),
});
