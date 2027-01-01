import type { Router } from 'vue-router';

/** Opens a page of Bang or of another site. The search box answers from the server. */
export function openAddress(router: Router, to: string) {
    if (to.startsWith('/') && !to.startsWith('/?')) void router.push(to);
    else location.assign(to);
}
