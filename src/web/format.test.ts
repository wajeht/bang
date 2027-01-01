import { expect, test } from 'bun:test';
import { dateInput, timeInput, timezoneText } from './format.ts';

test('fields get dates and times of the chosen timezone', () => {
    const time = Date.UTC(2027, 0, 1, 5, 5);
    expect(dateInput(time, 'America/Chicago')).toBe('2026-12-31');
    expect(timeInput(time, 'America/Chicago')).toBe('23:05');
    expect(dateInput(time, 'Asia/Tokyo')).toBe('2027-01-01');
    expect(timeInput(Date.UTC(2027, 0, 1), 'UTC')).toBe('00:00');
});

test('timezones are named after their city', () => {
    expect(timezoneText('UTC')).toBe('UTC');
    expect(timezoneText('America/New_York')).toBe('New York – Eastern Time');
});
