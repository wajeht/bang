import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';
import { extractReadmeUsage } from './extract-readme.js';

describe('generated README usage', () => {
    const usage = '# Outside help\n\n<!-- starts -->\n\nUse `!find`.\n\n<!-- ends -->\n';
    const oldTime = new Date('2021-01-01T00:00:00Z');
    const newTime = new Date('2021-01-02T00:00:00Z');
    let directory: string;
    let readme: string;
    let output: string;

    beforeEach(async () => {
        directory = await fs.mkdtemp(path.join(os.tmpdir(), 'bang-readme-'));
        readme = path.join(directory, 'README.md');
        output = path.join(directory, 'readme-usage.html');
        await fs.writeFile(readme, usage);
        await fs.utimes(readme, oldTime, oldTime);
    });

    afterEach(async () => {
        await fs.rm(directory, { recursive: true, force: true });
    });

    it.each([oldTime, newTime])('rebuilds stale HTML with output mtime %s', async (outputTime) => {
        await fs.writeFile(output, '<p>Stale fixture</p>');
        await fs.utimes(output, outputTime, outputTime);

        expect(await extractReadmeUsage(readme, output)).toMatchObject({ success: true });
        const html = await fs.readFile(output, 'utf8');
        expect(html).toContain('<p>Use <code>!find</code>.</p>');
        expect(html).not.toContain('Outside help');
    });

    it('leaves identical output untouched', async () => {
        await extractReadmeUsage(readme, output);
        await fs.utimes(readme, newTime, newTime);
        await fs.utimes(output, oldTime, oldTime);
        const before = await fs.stat(output);

        expect(await extractReadmeUsage(readme, output)).toMatchObject({ success: true });
        expect((await fs.stat(output)).mtimeMs).toBe(before.mtimeMs);
    });

    it.each(['<!-- starts -->', '<!-- ends --><!-- starts -->'])(
        'preserves output when the markers are invalid (%s)',
        async (markers) => {
            await fs.writeFile(readme, markers);
            await fs.writeFile(output, 'previous output');
            await fs.utimes(readme, oldTime, oldTime);
            await fs.utimes(output, newTime, newTime);

            expect(await extractReadmeUsage(readme, output)).toMatchObject({ success: false });
            expect(await fs.readFile(output, 'utf8')).toBe('previous output');
            expect((await fs.stat(output)).mtimeMs).toBe(newTime.getTime());
        },
    );
});
