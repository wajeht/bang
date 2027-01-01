const dateTimes = new Map<string, Intl.DateTimeFormat>();
const number = new Intl.NumberFormat();

/** Creating a formatter is slow, and lists have hundreds of dates. */
function dateTimeFormat(timeZone: string) {
    let format = dateTimes.get(timeZone);
    if (!format) {
        format = new Intl.DateTimeFormat(undefined, {
            dateStyle: 'medium',
            timeStyle: 'short',
            timeZone,
        });
        dateTimes.set(timeZone, format);
    }
    return format;
}

export function dateTimeText(time: number, timeZone: string) {
    return dateTimeFormat(timeZone).format(time);
}

export function dateText(time: number, timeZone: string) {
    return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone }).format(time);
}

export function timeText(time: number, timeZone: string) {
    return new Intl.DateTimeFormat(undefined, { timeStyle: 'short', timeZone }).format(time);
}

/** A city and what its time is called, such as Chicago – Central Time. */
export function timezoneText(timeZone: string) {
    if (timeZone === 'UTC') return 'UTC';
    const name = new Intl.DateTimeFormat('en', { timeZone, timeZoneName: 'longGeneric' })
        .formatToParts()
        .find((part) => part.type === 'timeZoneName')?.value;
    return `${timeZone.split('/')[1]?.replace('_', ' ')} – ${name}`;
}

/** What date fields hold, such as 2026-12-31. */
export function dateInput(time: number, timeZone: string) {
    return new Intl.DateTimeFormat('en-CA', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        timeZone,
    }).format(time);
}

/** What time fields hold, such as 09:00. */
export function timeInput(time: number, timeZone: string) {
    return new Intl.DateTimeFormat('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone,
    }).format(time);
}

export function numberText(value: number) {
    return number.format(value);
}

export function countText(count: number, one: string, many = one + 's') {
    return `${numberText(count)} ${count === 1 ? one : many}`;
}
