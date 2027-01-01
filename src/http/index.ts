import { join } from 'path';
import { createAlerts } from './clients/alerts.ts';
import { createCaptcha } from './clients/captcha.ts';
import { devApiPort, serverConfig } from './config.ts';
import { createContext } from './context.ts';
import { createLogger } from './logger.ts';
import { createMailer } from './clients/mailer.ts';
import { createPageTitles } from './clients/page-titles.ts';
import { createPreviews } from './clients/previews.ts';
import { createHttpServer } from './server.ts';

// The image has nothing else in it that could ask whether the server works.
if (process.argv[2] === 'healthcheck') {
    const response = await fetch('http://127.0.0.1/healthz').catch(() => undefined);
    process.exit(response?.ok ? 0 : 1);
}

process.umask(0o077);
const logger = createLogger();
const parsed = serverConfig.safeParse(Bun.env);
if (!parsed.success) {
    logger.error('server.configuration.invalid', {
        fields: parsed.error.issues.map((issue) => issue.path.join('.')).join(','),
    });
    process.exit(1);
}
const config = parsed.data;
const production = Bun.env.NODE_ENV === 'production';
const server = createHttpServer({
    context: createContext({
        databaseFile: config.DATABASE_FILE,
        appUrl: config.APP_URL,
        adminEmail: config.APP_ADMIN_EMAIL,
        mailer: createMailer({
            host: config.EMAIL_HOST,
            port: config.EMAIL_PORT,
            secure: config.EMAIL_SECURE,
            user: config.EMAIL_USER,
            password: config.EMAIL_PASSWORD,
            from: config.EMAIL_FROM,
            proxy: config.SMTP_PROXY,
            logger,
        }),
        alerts: createAlerts({
            url: config.NTFY_URL,
            topic: config.NTFY_TOPIC,
            token: config.NTFY_TOKEN,
            logger,
        }),
        captcha: createCaptcha({
            url: config.CAP_API_URL,
            siteKey: config.CAP_SITE_KEY,
            secret: config.CAP_SECRET,
        }),
        titles: createPageTitles({ proxy: config.PAGE_TITLE_PROXY_URL }),
        previews: createPreviews(),
        logger,
    }),
    logger,
    hostname: config.HOST,
    port: production ? 80 : devApiPort,
    clientDirectory: production ? join(import.meta.dirname, '../../dist/client') : undefined,
});
server.start();

async function stopServer() {
    await server.stop();
}

process.once('SIGINT', stopServer);
process.once('SIGTERM', stopServer);
