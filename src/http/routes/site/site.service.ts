import type { Captcha } from '../../captcha.ts';
import type { createSiteRepository } from './site.repository.ts';

export function createSiteService({
    repository,
    captcha,
    appUrl,
}: {
    repository: ReturnType<typeof createSiteRepository>;
    captcha: Pick<Captcha, 'endpoint'>;
    appUrl: string;
}) {
    return {
        get() {
            const { id: _, ...site } = repository.get();
            return { ...site, url: site.url || appUrl, captcha: captcha.endpoint };
        },
    };
}

export type SiteService = ReturnType<typeof createSiteService>;
