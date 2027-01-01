import { defineConfig } from 'drizzle-kit';

export default defineConfig({
    dialect: 'sqlite',
    schema: './src/http/db/schema.ts',
    out: './src/http/db/migrations',
});
