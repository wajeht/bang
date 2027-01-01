# Development guide

## Run locally

Open [localhost](http://localhost) after starting the app.

- **Docker** — `make up` to start, `make check` to test, `make down` to stop.
- **[Bun](../.bun-version)** — `bun install --frozen-lockfile` then `bun run dev`.
  Linux only lets root use port 80, so use Docker there.

## Check your changes

| Command                | What it does                                                  |
| ---------------------- | ------------------------------------------------------------- |
| `bun run check`        | Check types, lint, formatting and unit and integration tests. |
| `bun run test:browser` | Build the app and run Playwright against it.                  |

Before the first browser run, install Chromium with
`bun run playwright install --only-shell chromium`.
