import { expect, test } from 'bun:test';
import { isPublicAddress } from './addresses.ts';

test.each(['1.1.1.1', '93.184.216.34', '2606:4700:4700::1111'])('%s is public', (address) => {
    expect(isPublicAddress(address)).toBe(true);
});

test.each([
    '127.0.0.1',
    '10.1.2.3',
    '172.16.0.1',
    '192.168.4.1',
    '169.254.169.254',
    '100.64.0.1',
    '0.0.0.0',
    '224.0.0.1',
    '::1',
    '::ffff:127.0.0.1',
    'fe80::1',
    'fd00::1',
    '2001:db8::1',
    'example.com',
    '',
])('%s is not public', (address) => {
    expect(isPublicAddress(address)).toBe(false);
});
