import { AsyncLocalStorage } from 'async_hooks';

type Fields = Record<string, string | number | boolean | null | undefined>;

export interface Logger {
    info(event: string, fields?: Fields): void;
    error(event: string, fields?: Fields): void;
    request?(id: string, run: () => Promise<void>): Promise<void>;
}

export function createLogger(output: Pick<Console, 'info' | 'error'> = console): Logger {
    const requests = new AsyncLocalStorage<string>();
    function write(level: 'info' | 'error', event: string, fields?: Fields) {
        output[level](
            JSON.stringify({
                time: new Date().toISOString(),
                level,
                service: 'bang',
                event,
                requestId: requests.getStore(),
                ...fields,
            }),
        );
    }
    return {
        info: (event, fields) => write('info', event, fields),
        error: (event, fields) => write('error', event, fields),
        request: (id, run) => requests.run(id, run),
    };
}
