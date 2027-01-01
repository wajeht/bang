import { z } from 'zod';

export const devApiPort = 8080;

const required = z.string().trim().min(1);
const optional = z.string().trim().default('');

export const serverConfig = z.object({
    HOST: required.default('127.0.0.1'),
    DATABASE_FILE: required.default('./data/db.sqlite'),
    APP_URL: z.url({ protocol: /^https?$/ }).default('http://localhost'),
    APP_ADMIN_EMAIL: optional.pipe(z.string().toLowerCase()),
    EMAIL_HOST: optional,
    EMAIL_PORT: z.coerce.number().int().positive().default(587),
    EMAIL_SECURE: z.stringbool().default(false),
    EMAIL_USER: optional,
    EMAIL_PASSWORD: z.string().default(''),
    EMAIL_FROM: required.default('bang@localhost'),
    SMTP_PROXY: optional,
    PAGE_TITLE_PROXY_URL: optional,
    CAP_API_URL: z.url().default('https://cap.jaw.dev'),
    CAP_SITE_KEY: optional,
    CAP_SECRET: optional,
    /** Without an address nobody is told about errors. */
    NTFY_URL: z.literal('').or(z.url()).default(''),
    NTFY_TOPIC: required.default('bang'),
    NTFY_TOKEN: optional,
});
