import type { AppContext } from '../type.js';

const DATE_FORMAT_CACHE_SIZE = 512;

const TIMEZONE_FORMATTER_CACHE_SIZE = 32;

export function createDate(context: AppContext) {
    const formattedDates = new Map<string, FormatDateInTimezoneResult>();
    const timezoneFormatters = new Map<string, Intl.DateTimeFormat>();

    function formatWithIntl(timestamp: number, timezone: string) {
        let formatter = timezoneFormatters.get(timezone);

        if (!formatter) {
            formatter = new Intl.DateTimeFormat('en-US', {
                timeZone: timezone,
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
                hourCycle: 'h23',
            });

            if (timezoneFormatters.size >= TIMEZONE_FORMATTER_CACHE_SIZE) {
                const oldest = timezoneFormatters.keys().next().value;

                if (oldest != null) timezoneFormatters.delete(oldest);
            }

            timezoneFormatters.set(timezone, formatter);
        }

        const parts: Partial<Record<Intl.DateTimeFormatPartTypes, string>> = {};

        for (const { type, value } of formatter.formatToParts(timestamp)) {
            parts[type] = value;
        }

        const { year, month, day, hour, minute } = parts;
        const hours = Number(hour);
        const dateInputValue = `${year}-${month}-${day}`;
        const timeInputValue = `${hour}:${minute}`;
        const localClock = new Date(`${dateInputValue}T${timeInputValue}:00`);

        // Day.js reparses the wall time in the host timezone, which can skip times during DST.
        if (
            localClock.getHours() !== hours ||
            localClock.getMinutes() !== Number(minute) ||
            localClock.getDate() !== Number(day)
        ) {
            return;
        }

        const dateString = `${Number(month)}/${Number(day)}/${year}`;
        const timeString = `${hours % 12 || 12}:${minute} ${hours < 12 ? 'AM' : 'PM'}`;

        return {
            dateString,
            timeString,
            fullString: `${dateString}, ${timeString}`,
            dateInputValue,
            timeInputValue,
        };
    }

    return {
        formatDateInTimezone(
            utcDateString: string | Date,
            timezone: string = 'UTC',
        ): FormatDateInTimezoneResult {
            try {
                const cacheKey =
                    utcDateString instanceof Date ||
                    utcDateString.length > 64 ||
                    timezone?.length > 64
                        ? undefined
                        : JSON.stringify([utcDateString, timezone]);

                const cached = cacheKey == null ? undefined : formattedDates.get(cacheKey);

                if (cached) return { ...cached };

                let dayjsDate;

                if (!(utcDateString instanceof Date)) {
                    // Handle database format "2025-07-31 03:55:07" as UTC
                    if (!utcDateString.includes('T') && !utcDateString.endsWith('Z')) {
                        // Database format: "2025-07-31 03:55:07" -> treat as UTC
                        dayjsDate = context.libs.dayjs.utc(utcDateString.replace(' ', 'T'));
                    } else {
                        dayjsDate = context.libs.dayjs.utc(utcDateString);
                    }
                } else {
                    dayjsDate = context.libs.dayjs.utc(utcDateString);
                }

                const year = dayjsDate.year();

                // Historical offsets can have seconds, which Day.js handles differently.
                let result =
                    year >= 1973 && year <= 9998 && timezone
                        ? formatWithIntl(dayjsDate.valueOf(), timezone)
                        : undefined;

                if (!result) {
                    const localDate = dayjsDate.tz(timezone);
                    result = {
                        dateString: localDate.format('M/D/YYYY'),
                        timeString: localDate.format('h:mm A'),
                        fullString: localDate.format('M/D/YYYY, h:mm A'),
                        dateInputValue: localDate.format('YYYY-MM-DD'),
                        timeInputValue: localDate.format('HH:mm'),
                    };
                }

                if (cacheKey != null) {
                    if (formattedDates.size >= DATE_FORMAT_CACHE_SIZE) {
                        const oldest = formattedDates.keys().next().value;

                        if (oldest != null) formattedDates.delete(oldest);
                    }

                    formattedDates.set(cacheKey, { ...result });
                }

                return result;
            } catch {
                // Fallback to basic formatting
                const date = context.libs.dayjs(utcDateString);
                const jsDate = date.toDate();
                const dateString = jsDate.toLocaleDateString('en-US');

                const timeString = jsDate.toLocaleTimeString('en-US', {
                    hour: 'numeric',
                    minute: '2-digit',
                    hour12: true,
                });

                const fullString = `${dateString}, ${timeString}`;
                const dateInputValue = date.format('YYYY-MM-DD');
                const timeInputValue = date.format('HH:mm');

                return { dateString, timeString, fullString, dateInputValue, timeInputValue };
            }
        },
    };
}

interface FormatDateInTimezoneResult {
    dateString: string;
    timeString: string;
    fullString: string;
    dateInputValue: string;
    timeInputValue: string;
}
