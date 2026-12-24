import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const project = createRequire(import.meta.url);
const vitePlus = createRequire(project.resolve('vite-plus/package.json'));

// The plugin API must match the Oxlint version bundled with Vite+.
assert.equal(
    project('../package.json').devDependencies['@oxlint/plugins'],
    vitePlus('oxlint/package.json').version,
);
