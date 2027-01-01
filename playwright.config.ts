import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4173';

export default defineConfig({
    testDir: './src/web',
    testMatch: '**/*.browser.test.ts',
    use: { baseURL },
    workers: 1,
    webServer: { command: 'bun src/test/server.ts', url: baseURL + '/healthz' },
});
