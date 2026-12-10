# Bang performance benchmarks

Measured December 10, 2026 against main commit `39100864` on an Apple M4 Max using Node 26.15.0 and the same dependency lockfile. Times include the HTTP response body over loopback. Each build served a signed-in fixture user with one bookmark and the full 14,011-entry catalog.

| Request                                              | Main median (ms) | PR median (ms) | Speedup | Main / PR p95 (ms) |
| ---------------------------------------------------- | ---------------: | -------------: | ------: | -----------------: |
| Health check                                         |            0.545 |          0.521 |   1.05× |      0.734 / 0.666 |
| Built-in Google redirect                             |            0.506 |          0.491 |   1.03× |      0.688 / 0.621 |
| Catalog, default 100 rows                            |            4.407 |          1.574 |   2.80× |      4.685 / 1.829 |
| Catalog, page 2 sorted by domain descending, 25 rows |            6.820 |          1.071 |   6.37× |      7.043 / 1.278 |
| Catalog, search for Google, 25 rows                  |            2.198 |          2.057 |   1.07× |      2.798 / 2.961 |
| Collections API                                      |            1.121 |          0.781 |   1.43× |      1.322 / 0.971 |

The pagination parser took **6.62 µs → 0.149 µs per call (44.5×)** with default parameters. That timing covers the helper alone. The HTTP measurements cover warmed requests at concurrency one. A first visit to a sort order still pays the sorting cost. The cache holds at most 14 arrays of references to the shared catalog.

## Source size and behavior

- Handwritten application and build source fell from **23,522 to 22,860 lines (2.8%)**. This counts TypeScript, JavaScript, HTML, CSS and JSON under `src`, `public` and `scripts`, excluding tests, the benchmark, generated README markup and catalog data.
- Including the generated catalog, the same count fell from **140,753 to 36,873 lines (73.8%)**. The generator writes one complete record per shortcut. The catalog source shrank from 3.22 MB to 2.48 MB. Both production builds emitted the same 2,162,576-byte catalog module (SHA-256 `b17d2432d73af2dd26250e12f72557887f967720d7f7afba9aa963593af1618f`).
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
