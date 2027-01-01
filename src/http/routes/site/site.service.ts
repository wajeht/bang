import type { SiteChange } from '../../../contracts/site.ts';
import type { Captcha } from '../../clients/captcha.ts';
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
    function get() {
        const { id: _, ...site } = repository.get();
        return { ...site, url: site.url || appUrl, captcha: captcha.endpoint };
    }
    return {
        get,
        update(change: SiteChange) {
            repository.update(change);
            return get();
        },
    };
}

export type SiteService = ReturnType<typeof createSiteService>;
