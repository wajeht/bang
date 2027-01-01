# Contribution guide

Start with the [development guide](./development.md).

## Code organization

- Keep each feature and its tests together.
- Pass dependencies into factory functions. Wire them in the
  [server context](../src/http/context.ts).

## Pull requests

Use a focused branch such as `feat/reminder-snooze`. Write conventional
commit messages and a matching PR title, such as `feat: add snoozing for reminders`.

Run `bun run check` and include relevant test results in the PR description.
