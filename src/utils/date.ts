import type { AppContext } from '../type.js';

const DATE_FORMAT_CACHE_SIZE = 512;

export function createDate(context: AppContext) {
    const formattedDates = new Map<string, FormatDateInTimezoneResult>();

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

                // Convert to target timezone
                const localDate = dayjsDate.tz(timezone);

                const dateString = localDate.format('M/D/YYYY');
                const timeString = localDate.format('h:mm A');
                const fullString = localDate.format('M/D/YYYY, h:mm A');
                const dateInputValue = localDate.format('YYYY-MM-DD');
                const timeInputValue = localDate.format('HH:mm');

                const result = {
                    dateString,
                    timeString,
                    fullString,
                    dateInputValue,
                    timeInputValue,
                };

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
