export const loginCookie = 'login';

/** Browsers only take `__Host-` cookies over HTTPS. */
export function cookiePrefix(secure: boolean) {
    return secure ? ('host' as const) : undefined;
}
