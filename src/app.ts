import { config } from './config.js';
import { Server } from 'node:http';
import { brotliCompress, brotliCompressSync, constants, gzip, gzipSync } from 'node:zlib';
import { promisify } from 'node:util';
import type { NextFunction, Request, Response } from 'express';
import { createContext } from './context.js';
import type { AppContext } from './type.js';
import { createRouter } from './routes/routes.js';
import { Socket } from 'node:net';
import { expressJSDocSwaggerHandler } from './utils/swagger.js';

export const activeSockets = new Set<Socket>();

const LARGE_RESPONSE_BYTES = 1024 * 1024;

const BUFFERED_RESPONSE_LIMIT = 128 * 1024;

const BUFFERED_HTML_GZIP_LEVEL_THRESHOLD = 96 * 1024;

const BUFFERED_HTML_MAX_PENDING_REQUESTS = 6;

const HTML_RESPONSE_CACHE_LIMIT = 256;

// Leave room for more small pages while bounding the bytes retained by large pages.
const HTML_RESPONSE_CACHE_BYTES = 16 * 1024 * 1024;

const HTML_SEEN_LIMIT = 1024;

const PREPARED_HTML_CACHE_LIMIT = 256;

const PREPARED_HTML_CACHE_BYTES = 8 * 1024 * 1024;

const RESPONSE_CAPTURE_LIMIT = 64;

const JSON_CACHE_LIMIT = 16;

const LARGE_JSON_CACHE_LIMIT = 8;

const LARGE_JSON_CAPTURE_LIMIT = 4;

const gzipAsync = promisify(gzip);

const brotliAsync = promisify(brotliCompress);

const REGEX_NO_TRANSFORM = /(?:^|,)\s*no-transform\s*(?:,|$)/i;

const REGEX_NO_STORE = /(?:^|,)\s*no-store\s*(?:,|$)/i;

// Leave weighted and uncommon Accept-Encoding values to compression's negotiation.
const BUFFERED_ENCODINGS = new Map([
    ['gzip', 'gzip'],
    ['gzip, deflate', 'gzip'],
    ['br', 'br'],
    ['gzip, deflate, br', 'br'],
    ['gzip, deflate, br, zstd', 'br'],
]);

type ResponseBody = Uint8Array | string | (() => void) | null;

type WriteCallback = (error: Error | null | undefined) => void;

interface CachedBody {
    readonly body?: Buffer;
    readonly compressed?: Buffer;
}

interface CompressionJob {
    readonly body: Buffer;
    readonly compressed: Promise<Buffer | undefined>;
}

interface PreparedHtml {
    readonly text: string;
    readonly bytes: Buffer;
    readonly etag: string;
}

function createResponseCache<T>(
    limit: number,
    getBodyBytes?: (entry: T) => number,
    byteLimit = Infinity,
) {
    const entries = new Map<string, T>();
    let bytes = 0;

    function getEntryBytes(key: string, entry: T) {
        return getBodyBytes ? key.length * 2 + getBodyBytes(entry) : 0;
    }

    return {
        get(key: string) {
            return entries.get(key);
        },
        set(key: string, entry: T) {
            const previous = entries.get(key);

            if (getBodyBytes && previous !== undefined) {
                bytes -= getEntryBytes(key, previous);
                entries.delete(key);
            }

            entries.set(key, entry);
            bytes += getEntryBytes(key, entry);

            while (entries.size > limit || bytes > byteLimit) {
                const oldest = entries.entries().next().value;

                if (!oldest) break;

                entries.delete(oldest[0]);
                bytes -= getEntryBytes(...oldest);
            }
        },
    };
}

function reusePreparedHtml(response: Response, preparedBytes: WeakSet<Buffer>) {
    const preparedPages = createResponseCache<PreparedHtml | null>(
        PREPARED_HTML_CACHE_LIMIT,
        (page) => (page ? page.bytes.length + page.text.length * 2 : 0),
        PREPARED_HTML_CACHE_BYTES,
    );

    const defaultEtag: (bytes: Buffer) => string = response.app.get('etag fn');
    const send = response.send;

    response.send = function sendPreparedHtml(body) {
        const { req } = this;

        if (
            // oxlint-disable-next-line anti-slop/no-runtime-typeof -- Express send() accepts strings and non-HTML bodies.
            typeof body !== 'string' ||
            body.length < 1024 ||
            body.length > BUFFERED_RESPONSE_LIMIT ||
            req.method !== 'GET' ||
            !req.sessionID ||
            this.statusCode !== 200 ||
            this.headersSent ||
            this.app.get('etag fn') !== defaultEtag ||
            this.hasHeader('Content-Type') ||
            this.hasHeader('Content-Encoding') ||
            this.hasHeader('Content-Disposition') ||
            this.hasHeader('ETag') ||
            REGEX_NO_STORE.test(this.get('Cache-Control') ?? '')
        ) {
            return send.call(this, body);
        }

        const key = `${req.sessionID}:${req.originalUrl}`;
        let page = preparedPages.get(key);

        if (page === undefined) {
            preparedPages.set(key, null);

            return send.call(this, body);
        }

        if (page?.text !== body) {
            const bytes = Buffer.from(body);

            page = { text: body, bytes, etag: defaultEtag(bytes) };

            if (bytes.length <= BUFFERED_RESPONSE_LIMIT) {
                preparedBytes.add(bytes);
                preparedPages.set(key, page);
            }
        }

        this.type('html');
        this.set('ETag', page.etag);

        return send.call(this, page.bytes);
    };
}

function createBufferedCompression(response: Response, preparedBytes: WeakSet<Buffer>) {
    let pending = 0;

    const cachedHtml = createResponseCache<CachedBody>(
        HTML_RESPONSE_CACHE_LIMIT,
        (entry) => (entry.body?.length ?? 0) + (entry.compressed?.length ?? 0),
        HTML_RESPONSE_CACHE_BYTES,
    );

    // First requests only need a key to qualify a later response for capture.
    const seenHtml = createResponseCache<true>(HTML_SEEN_LIMIT);

    const cachedJson = createResponseCache<CachedBody>(JSON_CACHE_LIMIT);

    // A few large JSON responses should not evict frequently used smaller bodies.
    const cachedLargeJson = createResponseCache<CachedBody>(LARGE_JSON_CACHE_LIMIT);
    const largeJobs = new Map<string, CompressionJob>();

    const capturedChunks = new WeakMap<Response, Buffer[]>();

    const capturing = new Set<string>();

    function retainBody(body: Buffer) {
        // Prepared HTML bytes are app-owned. Other buffers can be mutated by their callers.
        return preparedBytes.has(body) ? body : Buffer.from(body);
    }

    function capture(
        res: Response,
        key: string,
        encoding: string,
        body: Buffer,
        cache: ReturnType<typeof createResponseCache<CachedBody>>,
    ) {
        const chunks: Buffer[] = [];

        capturing.add(key);
        capturedChunks.set(res, chunks);

        res.once('finish', () => {
            if (chunks.length && res.get('Content-Encoding') === encoding) {
                cache.set(key, { body, compressed: Buffer.concat(chunks) });
            }
        });
        res.once('close', () => {
            capturedChunks.delete(res);
            capturing.delete(key);
        });
    }

    function compressLargeBody(key: string, encoding: string, input: Buffer) {
        const job = largeJobs.get(key);

        if (job) return job.body.equals(input) ? job : undefined;

        // Stream an isolated response so a single reader can receive the first bytes sooner.
        if (
            pending <= 1 ||
            capturing.has(key) ||
            largeJobs.size + capturing.size >= LARGE_JSON_CAPTURE_LIMIT
        ) {
            return undefined;
        }

        const body = Buffer.from(input);

        const result =
            encoding === 'gzip'
                ? gzipAsync(body, { level: body.length >= LARGE_RESPONSE_BYTES ? 4 : undefined })
                : brotliAsync(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } });

        const compressed = result
            .then(
                (bytes) => {
                    cachedLargeJson.set(key, { body, compressed: bytes });

                    return bytes;
                },
                () => undefined,
            )
            .finally(() => {
                largeJobs.delete(key);
            });

        const started = { body, compressed };

        largeJobs.set(key, started);

        return started;
    }

    // compression streams its encoded output through the original write method.
    const write = response.write;

    response.write = function writeCompressedBody(
        ...args: [
            chunk: Uint8Array | string,
            encoding?: BufferEncoding | WriteCallback,
            callback?: WriteCallback,
        ]
    ) {
        const chunks = capturedChunks.get(this);

        if (chunks && Buffer.isBuffer(args[0])) chunks.push(args[0]);

        // oxlint-disable-next-line anti-slop/no-reflect-apply -- Forward Node's overloaded write() unchanged.
        return Reflect.apply(write, this, args);
    };

    function track(_req: Request, res: Response, next: NextFunction) {
        pending++;

        res.once('close', () => {
            pending--;
        });

        next();
    }

    function compress(req: Request, res: Response, next: NextFunction) {
        const encoding = BUFFERED_ENCODINGS.get(req.get('Accept-Encoding') ?? '');

        if (req.method !== 'GET' || !encoding) return next();

        const end = res.end.bind(res);
        let ending = false;

        res.end = function endBufferedBody(
            body?: ResponseBody,
            bodyEncoding?: BufferEncoding | (() => void),
            callback?: () => void,
        ) {
            if (ending) return res;

            function finish(output: ResponseBody | undefined) {
                // oxlint-disable-next-line anti-slop/no-runtime-typeof -- Preserve Node's end() overloads.
                return typeof bodyEncoding === 'string'
                    ? end(output, bodyEncoding, callback)
                    : end(output, bodyEncoding);
            }

            const input = body;

            const isBuffered =
                !res.headersSent &&
                res.statusCode === 200 &&
                Buffer.isBuffer(input) &&
                input.length >= 1024 &&
                input.length <= LARGE_RESPONSE_BYTES;

            const type = isBuffered ? res.get('Content-Type') : undefined;
            const isHtml = type?.startsWith('text/html;');
            const isLarge = isBuffered && input.length > BUFFERED_RESPONSE_LIMIT;

            if (
                isBuffered &&
                ((isHtml && !isLarge) || type?.startsWith('application/json;')) &&
                !res.hasHeader('Content-Encoding') &&
                !res.hasHeader('Content-Disposition') &&
                !res.hasHeader('Content-Range') &&
                Number(res.getHeader('Content-Length')) === input.length &&
                !REGEX_NO_TRANSFORM.test(res.get('Cache-Control') ?? '')
            ) {
                const etag = res.get('ETag');

                // Keep one large response per URL as edits change its ETag.
                const resource = isLarge ? req.originalUrl : etag;

                const key =
                    etag && req.sessionID && !REGEX_NO_STORE.test(res.get('Cache-Control') ?? '')
                        ? `${encoding}:${req.sessionID}:${resource}`
                        : undefined;

                let cache = cachedJson;

                if (isHtml) {
                    cache = cachedHtml;
                } else if (isLarge) {
                    cache = cachedLargeJson;
                }

                const cached = key ? cache.get(key) : undefined;
                const match = cached?.body?.equals(input) ? cached : undefined;
                let compressed = match?.compressed;

                if (!compressed && isHtml && pending <= BUFFERED_HTML_MAX_PENDING_REQUESTS) {
                    let level = input.length >= BUFFERED_HTML_GZIP_LEVEL_THRESHOLD ? 5 : 1;

                    // On a repeat gzip response, use the streaming level so the bytes suit busy requests too.
                    if (match) level = 6;

                    compressed =
                        encoding === 'gzip'
                            ? gzipSync(input, { level })
                            : brotliCompressSync(input, {
                                  params: {
                                      [constants.BROTLI_PARAM_QUALITY]: 4,
                                      [constants.BROTLI_PARAM_SIZE_HINT]: input.length,
                                  },
                              });

                    if (key) {
                        cachedHtml.set(key, {
                            body: match?.body ?? retainBody(input),
                            compressed: encoding === 'br' || level === 6 ? compressed : undefined,
                        });
                    }
                }

                if (compressed) {
                    res.setHeader('Content-Encoding', encoding);
                    res.removeHeader('Content-Length');
                    body = compressed;
                } else if (key && !res.destroyed) {
                    const job = isLarge ? compressLargeBody(key, encoding, input) : undefined;

                    if (job) {
                        ending = true;

                        void job.compressed
                            .then((bytes) => {
                                if (bytes && !res.headersSent && !res.destroyed) {
                                    res.setHeader('Content-Encoding', encoding);
                                    res.removeHeader('Content-Length');

                                    finish(bytes);

                                    return;
                                }

                                finish(job.body);
                            })
                            .catch(next);

                        return res;
                    }

                    const captureLimit = isLarge
                        ? LARGE_JSON_CAPTURE_LIMIT - largeJobs.size
                        : RESPONSE_CAPTURE_LIMIT;

                    if (!cached && !isLarge && !(isHtml && seenHtml.get(key))) {
                        if (isHtml) seenHtml.set(key, true);
                        else cache.set(key, {});
                    } else if (
                        !capturing.has(key) &&
                        !largeJobs.has(key) &&
                        capturing.size < captureLimit
                    ) {
                        capture(res, key, encoding, match?.body ?? retainBody(input), cache);
                    }
                }
            }

            return finish(body);
        };

        next();
    }

    return { track, compress };
}

export async function createApp() {
    const ctx = await createContext();

    const app = ctx.libs.express();
    const preparedBytes = new WeakSet<Buffer>();
    const bufferedResponses = createBufferedCompression(app.response, preparedBytes);

    reusePreparedHtml(app.response, preparedBytes);

    if (ctx.config.app.env === 'production') {
        app.enable('view cache');

        try {
            await ctx.database.inittializeDatabase();
        } catch (error) {
            ctx.logger.error('Database connection or migration error', { error });
            throw error;
        }
    }

    if (ctx.config.app.env === 'development') {
        try {
            const { expressTemplatesReload } = await import('@wajeht/express-templates-reload');
            expressTemplatesReload({
                app,
                watch: [
                    { path: './public', extensions: ['.css', '.js'] },
                    { path: './src/routes', extensions: ['.html'] },
                ],
                options: { quiet: false },
            });
        } catch {
            ctx.logger.warn('Express templates reload not available in production');
        }
    }

    app.set('trust proxy', 1)
        .use(ctx.middleware.requestLogger)
        .use(bufferedResponses.track)
        .use((req, res, next) =>
            ctx.libs.compression({
                get level() {
                    // zlib reads the level when the response length is known.
                    return Number(res.getHeader('Content-Length')) >= LARGE_RESPONSE_BYTES
                        ? 4
                        : undefined;
                },
            })(req, res, next),
        )
        .use(ctx.libs.cors())
        .use(ctx.middleware.helmet)
        .use(ctx.middleware.speculationRules)
        .use(ctx.middleware.rateLimit)
        .use(ctx.middleware.staticAssets)
        .use(ctx.middleware.session)
        .use(bufferedResponses.compress)
        .use(ctx.libs.flash())
        .use(ctx.libs.express.json({ limit: '10mb' }))
        .use(ctx.libs.express.urlencoded({ extended: true, limit: '10mb' }))
        .engine('html', ctx.utils.template.engine)
        .set('view engine', 'html')
        .set('views', './src/routes')
        .use(ctx.middleware.layout)
        .use(...ctx.middleware.csrf)
        .use(ctx.middleware.appLocalState)
        .use(createRouter(ctx));

    try {
        await expressJSDocSwaggerHandler(app, ctx);
    } catch (error) {
        ctx.logger.error('Error initializing Swagger', { error });
    }

    app.use(ctx.middleware.notFound);
    app.use(ctx.middleware.errorHandler);

    return { app, ctx };
}

export async function createServer() {
    const { app, ctx } = await createApp();

    const server: Server = app.listen(config.app.port);

    server.timeout = 120000; // 2 minutes
    server.keepAliveTimeout = 65000; // 65 seconds
    server.headersTimeout = 66000; // slightly higher than keepAliveTimeout
    server.requestTimeout = 120000; // same as timeout

    server.on('connection', (socket: Socket) => {
        activeSockets.add(socket);
        socket.on('close', () => activeSockets.delete(socket));
    });

    server.on('listening', async () => {
        const addr = server.address();

        if (!addr) throw new Error('Server has no listening address');
        const pipe = ctx.libs.z.string().safeParse(addr);

        const bind = pipe.success
            ? `pipe ${pipe.data}`
            : `port ${ctx.libs.z.object({ port: ctx.libs.z.number() }).parse(addr).port}`;

        ctx.logger.info('Server is listening', { bind });

        await ctx.services.crons.start();
    });

    server.on('error', (error: NodeJS.ErrnoException) => {
        if (error.syscall !== 'listen') {
            throw error;
        }

        const bind: string = 'Port ' + config.app.port;

        switch (error.code) {
            case 'EACCES':
                ctx.logger.error('Port requires elevated privileges', { bind });
                process.exit(1);
            // eslint-disable-next-line no-fallthrough
            case 'EADDRINUSE':
                ctx.logger.error('Port is already in use', { bind });
                process.exit(1);
            // eslint-disable-next-line no-fallthrough
            default:
                throw error;
        }
    });

    return { app, server, ctx };
}

export async function closeServer({ server, ctx }: { server: Server; ctx: AppContext }) {
    ctx.logger.info('Shutting down server gracefully');

    try {
        ctx.services.crons.stop();
        ctx.logger.info('Cron service stopped');

        await ctx.db.destroy();
        ctx.logger.info('Database connection closed');

        ctx.logger.info('Closing active connections', { count: activeSockets.size });

        for (const socket of activeSockets) {
            socket.destroy();
        }

        activeSockets.clear();

        await new Promise<void>((resolve, reject) => {
            const shutdownTimeout = setTimeout(() => {
                ctx.logger.error('Could not close connections in time, forcefully shutting down');
                reject(new Error('Server close timeout'));
            }, 5000);

            server.close((error) => {
                clearTimeout(shutdownTimeout);

                if (error) {
                    ctx.logger.error('Error closing HTTP server', { error });
                    reject(error);
                } else {
                    ctx.logger.info('HTTP server closed');
                    resolve();
                }
            });
        });

        ctx.logger.info('Server shutdown complete');
    } catch (error) {
        ctx.logger.error('Error during graceful shutdown', { error });
        throw error;
    }
}
