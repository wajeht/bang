import tailwindcss from '@tailwindcss/vite';
import vue from '@vitejs/plugin-vue';
import { resolve } from 'node:path';
import { defineConfig, loadEnv } from 'vite-plus';
import { devApiPort, serverConfig } from './src/http/config.ts';

export default defineConfig(({ mode }) => {
    const config = serverConfig.parse(loadEnv(mode, process.cwd(), ['HOST']));
    const apiHost = config.HOST === '0.0.0.0' ? '127.0.0.1' : config.HOST;
    const target = `http://${apiHost}:${devApiPort}`;

    return {
        root: 'src/web',
        plugins: [
            vue({
                template: { compilerOptions: { isCustomElement: (tag) => tag === 'cap-widget' } },
            }),
            tailwindcss(),
        ],
        publicDir: '../../public',
        // The server replaces it on every request.
        html: { cspNonce: 'PAGE_NONCE' },
        resolve: { alias: { '@': resolve('src/web') } },
        server: {
            host: config.HOST,
            port: 80,
            strictPort: true,
            fs: {
                deny: [
                    '.env',
                    '.env.*',
                    '*.{crt,pem,key}',
                    '**/.git/**',
                    '**/data/**',
                    '**/*.sqlite*',
                ],
            },
            proxy: { '/healthz': target, '^/api(/|$)': target, '^/\\?': target },
        },
        build: { outDir: '../../dist/client', emptyOutDir: true },
        lint: {
            plugins: ['oxc', 'typescript', 'vue', 'import', 'unicorn'],
            rules: {
                'typescript/consistent-type-imports': 'error',
                'typescript/no-explicit-any': 'error',
                'typescript/no-non-null-assertion': 'error',
                'import/first': 'error',
            },
            // The components in `ui` come from shadcn-vue as they are.
            ignorePatterns: [
                'dist/**',
                'src/http/catalog/bangs.ts',
                'src/http/db/migrations/**',
                'src/web/components/ui/**',
            ],
        },
        fmt: {
            tabWidth: 4,
            singleQuote: true,
            printWidth: 100,
            ignorePatterns: [
                'dist/**',
                'src/http/catalog/bangs.ts',
                'src/http/db/migrations/**',
                'bun.lock',
            ],
        },
    };
});
