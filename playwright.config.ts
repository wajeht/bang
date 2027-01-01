import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4173';

export default defineConfig({
    testDir: './src/web',
    use: { baseURL },
    workers: 4,
    projects: [
        {
            name: 'app',
            testMatch: '**/*.browser.test.ts',
            testIgnore: '**/Admin.browser.test.ts',
        },
        {
            // Mutates global site settings (name, footer), so run after the parallel suite.
            name: 'admin',
            testMatch: '**/Admin.browser.test.ts',
            dependencies: ['app'],
        },
    ],
    webServer: { command: 'dist/test-server', url: baseURL + '/healthz' },
});
