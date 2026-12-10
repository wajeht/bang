# Bang performance benchmarks

## Full address-bar profile

Compared with the previous draft PR head (`b7500b24`), a signed-in plain-text request fell from **0.332 to 0.274 ms**. Reusing prepared SQLite statements saves work in the session read, session expiry update and personal shortcut lookup. Each statement still runs against the current database row on the existing Knex connection pool.

| Request                            | Before (ms) | After (ms) | Speedup | p95 before → after (ms) |
| ---------------------------------- | ----------: | ---------: | ------: | ----------------------: |
| Plain text                         |       0.332 |      0.274 |   1.21× |           0.547 → 0.406 |
| Repeat `!g everyday`               |       0.332 |      0.272 |   1.22× |           0.563 → 0.422 |
| Every built-in, shortcut only      |       0.187 |      0.147 |   1.27× |           0.326 → 0.235 |
| Every built-in, with a search term |       0.189 |      0.147 |   1.28× |           0.332 → 0.234 |

Each of the **14,011 built-ins** was requested with and without a search term in six fresh processes per revision. All **28,022 distinct inputs** matched the baseline on status, redirect destination, response body, content type, cache control and Vary. Across the per-shortcut medians rounded to 0.0001 ms, 13,892 bare shortcuts and 13,908 shortcuts with terms were faster. Individual rows have six samples per form and build. [Download every shortcut’s timings](benchmarks/address-bar.csv).

### Where the time goes

| Timed stage                                            | Plain before → after (µs) | Google before → after (µs) | Custom redirect before → after (µs) |
| ------------------------------------------------------ | ------------------------: | -------------------------: | ----------------------------------: |
| HTTP client and loopback outside the server timing     |               98.0 → 81.7 |                98.5 → 83.6 |                         99.9 → 88.4 |
| Read session from SQLite                               |               29.3 → 13.6 |                28.6 → 13.5 |                         29.3 → 13.6 |
| Remaining incoming middleware and routing              |               28.4 → 30.3 |                28.2 → 30.3 |                         28.3 → 30.2 |
| Resolve search up to redirect                          |               13.8 → 12.8 |                13.3 → 12.1 |                         36.0 → 22.3 |
| Build and finish response, excluding the session touch |               32.9 → 30.1 |                32.7 → 29.7 |                         33.7 → 31.5 |
| Extend session expiry, including queue wait            |               32.3 → 18.4 |                31.5 → 17.6 |                         81.9 → 84.9 |
| Complete profiled request                              |             233.1 → 184.7 |              232.7 → 185.9 |                       310.4 → 274.0 |

With the changes, resolving a warm Google search takes about **12 µs**. For perspective, a minimal Node HTTP server returning a fixed 302 on the same machine took **145 µs** end to end with the same client. A 1,000× improvement over the earlier 0.332 ms plain request would require roughly 0.33 µs for the entire exchange.

The stage profile is a separate run with timing hooks and a different warm-up sequence. The client interval includes request delivery, response receipt, body consumption and any finish listeners after the server marker. The session touch interval spans the store callback, so it can include header writes and, for a personal redirect, time queued behind the usage update. Each column reports independently calculated medians. Timings exclude DNS, TLS, internet latency and loading the destination site.

### Reserved commands

| Request   | Before (ms) | After (ms) | Speedup | p95 before → after (ms) |
| --------- | ----------: | ---------: | ------: | ----------------------: |
| `!add`    |       0.559 |      0.546 |   1.02× |           1.012 → 0.903 |
| `!edit`   |       0.518 |      0.493 |   1.05× |           0.818 → 0.782 |
| `!del`    |       0.451 |      0.408 |   1.10× |           0.825 → 0.634 |
| `!bm`     |       0.471 |      0.437 |   1.08× |           0.783 → 0.686 |
| `!note`   |       0.399 |      0.353 |   1.13× |           0.796 → 0.579 |
| `!remind` |       0.564 |      0.517 |   1.09× |           1.000 → 0.739 |
| `!find`   |       0.332 |      0.287 |   1.16× |           0.622 → 0.445 |

These runs created, renamed and deleted real fixture shortcuts, added bookmarks, notes and reminders, and checked the global search destination. The harness verified persisted counts and measured 480 requests per command per revision. It stubbed external page titles and screenshot/favicon prefetch for this write workload.

### Reproduce the full profile

Use two disposable production builds on the same machine. Copy this revision’s `scripts/benchmark-*.mjs` into both after building. Each invocation uses a fresh file-backed SQLite database in WAL mode, production middleware, INFO logging, a signed-in fixture account and a loopback HTTP client that reads the full body. The app’s rate limiter runs normally against groups of 80 fixture requests per simulated client.

Run the following in each build. Use a separate results directory for each revision. For the published numbers, we alternated which build ran first for each pair. The command and profile runs dropped their warm-ups. The catalog runs alternated trigger order and which of the two forms came first. The daily repeat samples precede the catalog sweep, which warms the runtime further.

```sh
mkdir -p results
for run in 0 1 2 3 4 5; do
    order=""
    if [ "$((run % 2))" = 1 ]; then order="--reverse"; fi
    node --env-file=.env.ci --import=tsx scripts/benchmark-search.mjs --all-bangs $order > "results/catalog-$run.log"
    node --env-file=.env.ci --import=tsx scripts/benchmark-search.mjs > "results/stages-$run.log"
    node --env-file=.env.ci --import=tsx scripts/benchmark-search.mjs --commands > "results/commands-$run.log"
done
node scripts/benchmark-compare.mjs /path/to/before/results /path/to/after/results > address-bar.csv
```

## Initial catalog and API benchmarks

The initial PR commit `205634bd` was measured December 10, 2026 against main commit `39100864` on an Apple M4 Max using Node 26.15.0 and the same dependency lockfile. Times include the HTTP response body over loopback. Each build served a signed-in fixture user with one bookmark and the full 14,011-entry catalog.

| Request                                              | Main median (ms) | PR median (ms) | Speedup | Main / PR p95 (ms) |
| ---------------------------------------------------- | ---------------: | -------------: | ------: | -----------------: |
| Health check                                         |            0.545 |          0.521 |   1.05× |      0.734 / 0.666 |
| Built-in Google redirect                             |            0.506 |          0.491 |   1.03× |      0.688 / 0.621 |
| Catalog, default 100 rows                            |            4.407 |          1.574 |   2.80× |      4.685 / 1.829 |
| Catalog, page 2 sorted by domain descending, 25 rows |            6.820 |          1.071 |   6.37× |      7.043 / 1.278 |
| Catalog, search for Google, 25 rows                  |            2.198 |          2.057 |   1.07× |      2.798 / 2.961 |
| Collections API                                      |            1.121 |          0.781 |   1.43× |      1.322 / 0.971 |

The pagination parser took **6.62 µs → 0.149 µs per call (44.5×)** with default parameters. That timing covers the helper alone. The HTTP measurements cover warmed requests at concurrency one. A first visit to a sort order still pays the sorting cost. The cache holds at most 14 arrays of references to the shared catalog.

## Earlier address-bar benchmarks

The README’s custom search engine sends `GET /?q=%s`. These measurements compare the previous PR head (`205634bd`) with the indexed lookup. A small account had one personal search shortcut and one tab. The large account also had 10,000 personal shortcuts. Each request used the same Express middleware and SQLite-backed sessions as the app.

| Browser input                  | Small account median (ms) | Large account median (ms) | Large account p95 (ms) |
| ------------------------------ | ------------------------: | ------------------------: | ---------------------: |
| `plain words`                  |             0.454 → 0.378 |             0.455 → 0.387 |          0.646 → 0.633 |
| `!g warm`                      |             0.419 → 0.369 |             0.417 → 0.362 |          0.572 → 0.575 |
| `!custom two words`            |             0.537 → 0.469 |             0.565 → 0.475 |          0.714 → 0.615 |
| `!group`                       |             0.470 → 0.424 |             0.472 → 0.424 |          0.564 → 0.579 |
| `@notes two words`             |             0.426 → 0.374 |             0.435 → 0.366 |          0.566 → 0.505 |
| `!find two words`              |             0.425 → 0.362 |             0.420 → 0.365 |          0.548 → 0.444 |
| `!unknownfixture`              |             0.414 → 0.384 |             0.409 → 0.401 |          0.589 → 0.530 |
| `!g cold (after invalidation)` |             0.440 → 0.402 |             1.798 → 0.390 |          2.486 → 0.477 |
| `!g guest (signed out)`        |             0.459 → 0.376 |             0.473 → 0.382 |          0.747 → 0.594 |

Cold Google redirects on the large account improved **4.61×**. On the small account, a repeat Google search improved **1.13×**. Its p95 increased from 0.626 to 0.662 ms. A 1,000× end-to-end improvement was not observed. Timings span the local HTTP request through the redirect body. Internet latency, TLS and the destination page load are outside the measurement.

To reproduce, build each revision as described below and run each command in a fresh process. Ten processes per build and account size ran in alternating revision order. Each process discarded three warm-ups and timed nine rounds. For guests, the same session cookie was reused and the eleventh request was checked for the required quota warning, giving eight timed redirects per process. Every timed request asserted the exact status and destination.

```sh
node --env-file=.env.ci --import=tsx scripts/benchmark.mjs --address-bar
BENCH_SHORTCUTS=10000 node --env-file=.env.ci --import=tsx scripts/benchmark.mjs --address-bar
```

The two parsers also produced identical results for 140,240 inputs covering the built-in catalog, write commands, whitespace, Unicode and URLs. Chromium followed a personal Google override with `café & tea` and displayed the exact decoded text on the destination page.

## Source size and behavior

- Handwritten application and build source fell from **23,522 to 22,911 lines (2.6%)**. This counts TypeScript, JavaScript, HTML, CSS and JSON under `src`, `public` and `scripts`, excluding tests, the benchmark, generated README markup and catalog data.
- Including the generated catalog, the same count fell from **140,753 to 36,924 lines (73.8%)**. The generator writes one complete record per shortcut. The catalog source shrank from 3.22 MB to 2.48 MB. Both production builds emitted the same 2,162,576-byte catalog module (SHA-256 `b17d2432d73af2dd26250e12f72557887f967720d7f7afba9aa963593af1618f`).
- Both production builds returned identical catalog keys, order and values. Rendered table bodies also matched byte for byte in 56 comparisons across seven sort keys, both directions, pages one and two, and an empty or Google search.

## Reproduce

Use a disposable copy of each revision. The production build minifies templates and public assets in place. Install the Node version in `.nvmrc` and the npm version in `package.json`. Copy this revision's `scripts/benchmark.mjs` and `scripts/benchmark-app.mjs` into the baseline **after** building.

```sh
npm ci
npm rebuild bcrypt better-sqlite3 esbuild --ignore-scripts=false
npm run build:prod
node --env-file=.env.ci --import=tsx scripts/benchmark.mjs
```

Each invocation starts a fresh production app on loopback with an in-memory SQLite database. It discards three warm-up rounds and reports the next 13 samples per request. The parser uses batches of 1,000 calls. We ran five processes per revision, alternating which revision went first, and pooled the 65 samples for the median and nearest-rank p95.
