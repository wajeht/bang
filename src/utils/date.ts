import type { AppContext } from '../type.js';

export function createDate(context: AppContext) {
    // Rows on a page share one time zone. Keep only the most recent formatter.
    let formatter: Intl.DateTimeFormat | undefined;
    let lastTimezone: string | undefined;

    return {
        formatDateInTimezone(
            utcDateString: string | Date,
            timezone: string = 'UTC',
        ): FormatDateInTimezoneResult {
            try {
                const date = context.libs.dayjs.utc(utcDateString);

                if (!formatter || lastTimezone !== timezone) {
                    formatter = new Intl.DateTimeFormat('en-US', {
                        timeZone: timezone,
                        year: 'numeric',
                        month: '2-digit',
                        day: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                        hourCycle: 'h23',
                    });
                    lastTimezone = timezone;
                }

                const parts: Partial<Record<Intl.DateTimeFormatPartTypes, string>> = {};

                for (const { type, value } of formatter.formatToParts(date.valueOf())) {
                    parts[type] = value;
                }

                const { month, day, year, hour, minute } = parts;
                const hours = Number(hour);
                const dateString = `${Number(month)}/${Number(day)}/${year}`;
                const timeString = `${hours % 12 || 12}:${minute} ${hours < 12 ? 'AM' : 'PM'}`;

                return {
                    dateString,
                    timeString,
                    fullString: `${dateString}, ${timeString}`,
                    dateInputValue: `${year}-${month}-${day}`,
                    timeInputValue: `${hour}:${minute}`,
                };
            } catch {
                // Preserve local formatting for unsupported zones and invalid dates.
                const date = context.libs.dayjs(utcDateString);

                return {
                    dateString: date.format('M/D/YYYY'),
                    timeString: date.format('h:mm A'),
                    fullString: date.format('M/D/YYYY, h:mm A'),
                    dateInputValue: date.format('YYYY-MM-DD'),
                    timeInputValue: date.format('HH:mm'),
                };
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
