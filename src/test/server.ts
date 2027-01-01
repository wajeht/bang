import { createApp } from '../http/app.ts';
import { createTestContext } from './helpers/app.ts';

const app = createApp(createTestContext().context, './dist/client');
Bun.serve({ hostname: '127.0.0.1', port: 4173, fetch: app.fetch });
