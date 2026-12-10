# Anti-slop provenance

Installed on 2026-09-19 from the bundled assets in
`.agents/skills/install-anti-slop/assets/anti-slop/`.

- The local skill lock identifies the installer as `dmmulroy/anti-slop`. The supplied bundle contains no source revision.
- Recoverable pristine source: `UPSTREAM.snapshot.tar.gz` beside this file, containing all 38 copied files before any local edits.
- Snapshot SHA-256: `d324c1eec61e1d282c9860d2ef4b066e0734bf3bb609cf63786eb176c44ede32`.

## Nested upstream license

The copied ESLint Stylistic rule retains its original provenance and license in
`vendor/eslint-stylistic/UPSTREAM.md` and `vendor/eslint-stylistic/LICENSE`.
Its recorded source revision applies only to that nested rule, not this whole bundle.

## Updating

Extract the snapshot into a separate directory to recover this pristine base.
Compare that base, the installed files, and the incoming bundle; preserve intentional
local changes. Replace this snapshot and record the actual new source identity after
an update. Do not infer a revision from the current upstream HEAD.
