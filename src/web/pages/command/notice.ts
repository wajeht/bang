import { noticeCookie, notice as noticeSchema, type Notice } from '../../../contracts/command.ts';

/** Reads why the search box stopped. It is only said once. */
export function takeNotice(): Notice | undefined {
    const cookie = document.cookie.split('; ').find((part) => part.startsWith(noticeCookie + '='));
    if (!cookie) return;
    document.cookie = `${noticeCookie}=; path=/command; max-age=0`;
    return noticeSchema.parse(
        JSON.parse(decodeURIComponent(cookie.slice(noticeCookie.length + 1))),
    );
}
