import { expect, test } from 'bun:test';
import { parseQuery, parseReminder, parseWhen, takeHide, takeUrl } from './parse.ts';

// A Thursday, 06:00 in Chicago.
const clock = {
    now: Date.parse('2026-01-15T12:00:00Z'),
    timezone: 'America/Chicago',
    time: '09:00',
};

test('a query starts with a trigger or doesn’t have one', () => {
    expect(parseQuery(' !g  two  words ')).toEqual({ trigger: '!g', rest: 'two  words' });
    expect(parseQuery('@notes')).toEqual({ trigger: '@notes', rest: '' });
    expect(parseQuery('hello !g')).toEqual({ trigger: undefined, rest: 'hello !g' });
    expect(parseQuery('! hi')).toEqual({ trigger: undefined, rest: '! hi' });
});

test('addresses are found with and without https', () => {
    expect(takeUrl('My page https://a.test/?q=b now')).toEqual({
        url: 'https://a.test/?q=b',
        rest: 'My page now',
    });
    expect(takeUrl('a.co https://b.test')).toEqual({ url: 'https://b.test', rest: 'a.co' });
    expect(takeUrl('Docs example.com/a')).toEqual({ url: 'https://example.com/a', rest: 'Docs' });
    expect(takeUrl('localhost')).toEqual({ rest: 'localhost' });
    expect(takeUrl('version 2.0')).toEqual({ rest: 'version 2.0' });
});

test('--hide is only a word of its own', () => {
    expect(takeHide('a --hide b')).toEqual({ hidden: true, rest: 'a  b' });
    expect(takeHide('--hide')).toEqual({ hidden: true, rest: '' });
    expect(takeHide('a --hidden')).toEqual({ hidden: false, rest: 'a --hidden' });
});

test('dates come in several formats', () => {
    expect(parseWhen('Weekly', clock)).toEqual({ frequency: 'weekly' });
    expect(parseWhen('2026-3-5', clock)).toEqual({ date: '2026-03-05' });
    expect(parseWhen('3/5/2026', clock)).toEqual({ date: '2026-03-05' });
    expect(parseWhen('Mar-5', clock)).toEqual({ date: '2026-03-05' });
    expect(parseWhen('jan-15', clock)).toEqual({ date: '2026-01-15' });
    expect(parseWhen('jan-14', clock)).toEqual({ date: '2027-01-14' });
    for (const word of ['tomorrow', 'abc-12', '12', '']) {
        expect(parseWhen(word, clock)).toBeUndefined();
    }
    expect(() => parseWhen('2026-02-31', clock)).toThrow('There is no 2026-02-31.');
});

test('a reminder may say when, and may have a page or more text', () => {
    const parse = (text: string) => parseReminder(text, { ...clock, frequency: 'monthly' });
    const daily = { frequency: 'daily' } as const;
    const monthly = { frequency: 'monthly' } as const;
    expect(parse('daily take out trash')).toEqual({
        title: 'take out trash',
        content: undefined,
        schedule: daily,
    });
    expect(parse('take out trash')).toMatchObject({ title: 'take out trash', schedule: monthly });
    for (const text of ['daily pay rent | bank | now', 'daily | pay rent | bank | now']) {
        expect(parse(text)).toEqual({ title: 'pay rent', content: 'bank | now', schedule: daily });
    }
    expect(parse('pay rent | bank')).toMatchObject({ content: 'bank', schedule: monthly });
    expect(parse('daily read https://a.test')).toMatchObject({
        title: 'read',
        content: 'https://a.test',
    });
    expect(parse('a.test')).toEqual({
        title: undefined,
        content: 'https://a.test',
        schedule: monthly,
    });
    expect(parse('daily')).toMatchObject({ title: undefined, content: undefined });
});
