import { expect, test } from 'bun:test';
import { firstDue, followingDue, nextDue } from './schedule.ts';

const chicago = 'America/Chicago';
const at = (text: string) => Date.parse(text);
const iso = (time: number) => new Date(time).toISOString();
// A Thursday, 06:00 in Chicago.
const now = at('2026-01-15T12:00:00Z');
const first = (schedule: Parameters<typeof firstDue>[0]) =>
    iso(firstDue(schedule, now, '09:00', chicago));

test('recurring reminders start tomorrow, on Saturday or on the first', () => {
    expect(first({ frequency: 'daily' })).toBe('2026-01-16T15:00:00.000Z');
    expect(first({ frequency: 'daily', time: '05:00' })).toBe('2026-01-16T11:00:00.000Z');
    expect(first({ frequency: 'weekly' })).toBe('2026-01-17T15:00:00.000Z');
    expect(first({ frequency: 'monthly', time: '18:30' })).toBe('2026-02-02T00:30:00.000Z');
});

test('a Saturday or first that is not over yet still counts', () => {
    const saturday = at('2026-01-17T12:00:00Z');
    expect(iso(nextDue('weekly', saturday, '09:00', chicago))).toBe('2026-01-17T15:00:00.000Z');
    expect(iso(nextDue('weekly', saturday, '05:00', chicago))).toBe('2026-01-24T11:00:00.000Z');
    const firstOfMonth = at('2026-02-01T12:00:00Z');
    expect(iso(nextDue('monthly', firstOfMonth, '09:00', chicago))).toBe(
        '2026-02-01T15:00:00.000Z',
    );
});

test('a date has to be in the future', () => {
    expect(first({ date: '2026-01-15', time: '06:30' })).toBe('2026-01-15T12:30:00.000Z');
    expect(first({ date: '2026-07-01' })).toBe('2026-07-01T14:00:00.000Z');
    for (const date of ['2026-01-14', '2020-01-01']) {
        expect(() => first({ date })).toThrow('Choose a time that is still to come.');
    }
});

test('the next one keeps its time when the clocks change', () => {
    const before = at('2026-03-07T15:00:00Z');
    expect(iso(followingDue('daily', before, before, chicago))).toBe('2026-03-08T14:00:00.000Z');
    expect(iso(followingDue('weekly', before, before, chicago))).toBe('2026-03-14T14:00:00.000Z');
    expect(iso(followingDue('monthly', before, before, chicago))).toBe('2026-04-01T14:00:00.000Z');
});

test('missed ones are skipped', () => {
    const dueAt = at('2026-01-01T15:00:00Z');
    expect(iso(followingDue('daily', dueAt, now, chicago))).toBe('2026-01-15T15:00:00.000Z');
    // Reminders go out a little early, which must not repeat them.
    const soon = at('2026-01-15T15:00:00Z');
    expect(iso(followingDue('daily', soon, soon - 600_000, chicago))).toBe(
        '2026-01-16T15:00:00.000Z',
    );
});
