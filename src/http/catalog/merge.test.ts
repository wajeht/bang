import { expect, test } from 'bun:test';
import { bangFile, mergeBangs } from './merge.ts';

const bang = { t: 'a', s: 'A', d: 'a.test', u: 'https://a.test/?q={{{s}}}' };

test('the later list wins and broken entries are left out', () => {
    const bangs = mergeBangs([
        [bang, { ...bang, t: ' b ' }],
        [{ ...bang, s: 'Better' }, { t: 'broken' }, { ...bang, t: '' }, null],
    ]);
    expect(Array.from(bangs.keys())).toEqual(['a', 'b']);
    expect(bangs.get('a')?.s).toBe('Better');
    expect(bangFile(bangs)).toContain('    ["b"]: {"t":"b","s":"A",');
});
