import { createTransport, type SendMailOptions } from 'nodemailer';
import type { Logger } from '../logger.ts';

interface Options {
    readonly host: string;
    readonly port: number;
    readonly secure: boolean;
    readonly user: string;
    readonly password: string;
    readonly from: string;
    readonly proxy: string;
    readonly logger: Logger;
}

export interface Mail extends Pick<SendMailOptions, 'html' | 'attachments'> {
    readonly fromName: string;
    readonly to: string;
    readonly subject: string;
    readonly text: string;
}

export function createMailer({ host, port, secure, user, password, from, proxy, logger }: Options) {
    const transport =
        host &&
        createTransport({
            host,
            port,
            secure,
            auth: user ? { user, pass: password } : undefined,
            proxy: proxy || undefined,
        });
    return {
        /** Without a mail server the text is logged, so links still work during development. */
        async send({ fromName, ...mail }: Mail) {
            if (!transport) {
                logger.info('mail.disabled', { subject: mail.subject, text: mail.text });
                return;
            }
            await transport.sendMail({ ...mail, from: { name: fromName, address: from } });
            logger.info('mail.sent', { subject: mail.subject });
        },
    };
}

export type Mailer = ReturnType<typeof createMailer>;
