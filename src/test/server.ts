import { createApp } from '../http/app.ts';
import { createContext } from '../http/context.ts';

const app = createApp(createContext({ databaseFile: ':memory:' }), './dist/client');
Bun.serve({ hostname: '127.0.0.1', port: 4173, fetch: app.fetch });
