# Contribution guide

Start with the [development guide](./development.md).

## Code organization

- Keep each feature and its tests together.
- In `src/http`, keep only what starts and connects the app. Code that talks to other services
  goes into [clients](../src/http/clients), and small helpers go into [utils](../src/http/utils).
- Pass dependencies into factory functions. Wire them in the
  [server context](../src/http/context.ts).
- Share request and response types through [contracts](../src/contracts).
- After changing the [schema](../src/http/db/schema.ts), run `bun run db:generate --name=what_changed`.

## Pull requests

Use a focused branch such as `feat/reminder-snooze`. Write conventional
commit messages and a matching PR title, such as `feat: add snoozing for reminders`.

Run `bun run check`, and `bun run test:browser` after changing the web app. Include relevant test
results in the PR description.

[Walker](https://walker.jaw.dev) runs these checks and the browser tests on every pull request.
Merging into `main` runs them again, then builds and deploys the image.
