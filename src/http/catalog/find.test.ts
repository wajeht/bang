import { expect, test } from 'bun:test';
import { bangUrl, findBang } from './find.ts';

test('finds built-in triggers and their aliases', () => {
    expect(findBang('g')?.d).toBe('www.google.com');
    expect(findBang('G')?.d).toBe('www.google.com');
    expect(findBang('mojo')?.d).toBe('boxofficemojo.com');
    expect(findBang('constructor')).toBeUndefined();
});

test('puts the search into the address', () => {
    const bang = { u: 'https://a.test/?q={{{s}}}&again={{{s}}}', d: 'a.test' };
    expect(bangUrl(bang, 'C++ & $& more')).toBe(
        'https://a.test/?q=C%2B%2B%20%26%20%24%26%20more&again=C%2B%2B%20%26%20%24%26%20more',
    );
    expect(bangUrl(bang, '')).toBe('https://a.test');
    expect(bangUrl({ u: '/search?q={{{s}}}+site:x.test', d: 'kagi.com' }, 'cats')).toBe(
        'https://kagi.com/search?q=cats+site:x.test',
    );
});
