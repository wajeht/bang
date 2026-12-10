# Bang performance benchmarks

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

## Browser address-bar search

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

- Handwritten application and build source fell from **23,522 to 22,820 lines (3.0%)**. This counts TypeScript, JavaScript, HTML, CSS and JSON under `src`, `public` and `scripts`, excluding tests, the benchmark, generated README markup and catalog data.
- Including the generated catalog, the same count fell from **140,753 to 36,833 lines (73.8%)**. The generator writes one complete record per shortcut. The catalog source shrank from 3.22 MB to 2.48 MB. Both production builds emitted the same 2,162,576-byte catalog module (SHA-256 `b17d2432d73af2dd26250e12f72557887f967720d7f7afba9aa963593af1618f`).
- Both production builds returned identical catalog keys, order and values. Rendered table bodies also matched byte for byte in 56 comparisons across seven sort keys, both directions, pages one and two, and an empty or Google search.

## Reproduce

Use a disposable copy of each revision. The production build minifies templates and public assets in place. Install the Node version in `.nvmrc` and the npm version in `package.json`. Copy this revision's `scripts/benchmark.mjs` into the baseline **after** building.

```sh
npm ci
npm rebuild bcrypt better-sqlite3 esbuild --ignore-scripts=false
npm run build:prod
node --env-file=.env.ci --import=tsx scripts/benchmark.mjs
```

Each invocation starts a fresh production app on loopback with an in-memory SQLite database. It discards three warm-up rounds and reports the next 13 samples per request. The parser uses batches of 1,000 calls. We ran five processes per revision, alternating which revision went first, and pooled the 65 samples for the median and nearest-rank p95.
