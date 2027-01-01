import { expect, test } from 'bun:test';
import { createVisitors } from './visitors.ts';

test('visitors are warned every ten searches and slowed down after sixty', () => {
    const visitors = createVisitors();
    const notices = Array.from({ length: 80 }, () => visitors.count('1.1.1.1', 0));
    expect(notices.slice(0, 60).flatMap((notice, index) => (notice ? [index + 1] : []))).toEqual([
        10, 20, 30, 40, 50, 60,
    ]);
    expect(notices[9]).toMatchObject({ wait: 0, message: expect.stringContaining('10 of 60') });
    expect(notices[60]?.wait).toBe(5);
    expect(notices[61]?.wait).toBe(10);
    expect(notices[79]?.wait).toBe(60);
    expect(visitors.count('2.2.2.2', 0)).toBeUndefined();
    expect(visitors.count('1.1.1.1', 86_400_000)).toBeUndefined();
});
