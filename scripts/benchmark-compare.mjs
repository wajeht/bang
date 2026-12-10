import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const [beforeDir, afterDir] = process.argv.slice(2);
assert.ok(beforeDir && afterDir, 'Usage: node scripts/benchmark-compare.mjs BEFORE_DIR AFTER_DIR');

function median(values) {
    const ordered = values.toSorted((a, b) => a - b);
    const middle = Math.floor(ordered.length / 2);
    return ordered.length % 2 ? ordered[middle] : (ordered[middle - 1] + ordered[middle]) / 2;
}

function summary(values) {
    const sorted = values.toSorted((a, b) => a - b);
    return {
        samples: sorted.length,
        medianMs: median(sorted),
        p95Ms: sorted[Math.ceil(sorted.length * 0.95) - 1],
    };
}

async function readResults(directory) {
    const catalog = new Map();
    const groups = new Map();
    const files = (await readdir(directory)).filter((name) => /^catalog-\d+\.log$/.test(name));
    assert.ok(files.length, 'No catalog sweeps in ' + directory);
    for (const file of files) {
        const seen = new Set();
        for (const line of (await readFile(join(directory, file), 'utf8')).split('\n')) {
            if (!line.startsWith('{"q":')) continue;
            const { q, ms, workload, digest } = JSON.parse(line);
            if (workload === 'warm') {
                if (!groups.has(q)) groups.set(q, []);
                groups.get(q).push(ms);
                continue;
            }
            assert.ok(!seen.has(q), 'Duplicate input: ' + q);
            seen.add(q);
            const item = catalog.get(q) ?? { samples: [], digest };
            assert.equal(item.digest, digest, q);
            item.samples.push(ms);
            catalog.set(q, item);
        }
    }
    for (const [q, item] of catalog) {
        assert.equal(item.samples.length, files.length, q);
        const group = q.endsWith(' orchid') ? 'Catalog with terms' : 'Bare catalog';
        if (!groups.has(group)) groups.set(group, []);
        for (const sample of item.samples) groups.get(group).push(sample);
    }
    assert.ok(catalog.size);
    return { catalog, groups, runs: files.length };
}

const before = await readResults(beforeDir);
const after = await readResults(afterDir);
assert.equal(before.runs, after.runs);
assert.deepEqual([...before.catalog.keys()].sort(), [...after.catalog.keys()].sort());
console.log('bang,bare_before_ms,bare_after_ms,with_terms_before_ms,with_terms_after_ms');
for (const q of [...before.catalog.keys()].sort()) {
    assert.equal(before.catalog.get(q).digest, after.catalog.get(q).digest, q);
    if (q.endsWith(' orchid')) continue;
    const columns = ['"' + q.replaceAll('"', '""') + '"'];
    for (const key of [q, q + ' orchid']) {
        for (const run of [before, after])
            columns.push(median(run.catalog.get(key).samples).toFixed(4));
    }
    console.log(columns.join(','));
}
for (const [name, values] of before.groups) {
    console.error(
        JSON.stringify({ name, before: summary(values), after: summary(after.groups.get(name)) }),
    );
}

for (const kind of ['stages', 'commands']) {
    const metrics = new Map();
    for (const [side, directory] of [
        ['before', beforeDir],
        ['after', afterDir],
    ]) {
        const files = (await readdir(directory)).filter(
            (name) => name.startsWith(kind + '-') && name.endsWith('.log'),
        );
        for (const file of files) {
            for (const line of (await readFile(join(directory, file), 'utf8')).split('\n')) {
                if (!line.startsWith('{"q":')) continue;
                const { q, ms, times } = JSON.parse(line);
                for (const [stage, value] of Object.entries(times ?? { total: ms })) {
                    const name = [kind, q, stage].join('/');
                    const group = metrics.get(name) ?? { before: [], after: [] };
                    group[side].push(value);
                    metrics.set(name, group);
                }
            }
        }
    }
    for (const [name, { before, after }] of metrics) {
        assert.equal(before.length, after.length, name);
        console.error(JSON.stringify({ name, before: summary(before), after: summary(after) }));
    }
}
