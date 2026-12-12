import { strict as assert } from 'node:assert';
import { readFileSync, globSync } from 'node:fs';
import { test } from 'node:test';
import { build } from 'esbuild';
import { filterDossiers, prepareDossiers } from '../src/lib/dossier-finder.ts';

// Exercise the same static endpoint as Astro, including each hash-checked
// registry loader, without downloading public data or requiring a site build.
const { outputFiles } = await build({
  entryPoints: ['src/pages/record/charity-dossiers/finder.json.ts'],
  platform: 'node', bundle: true, format: 'esm', write: false,
});
const { GET } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));
const rows = await GET().json();
const index = prepareDossiers(rows);
const find = (text, country = '', spending = false) => filterDossiers(index, text, country, spending);

test('every published dossier has its own path and period, including register names in non-Latin scripts', () => {
  const files = globSync('public/data/registry-wave1*/*-dossiers.json');
  const names = files.flatMap((file) => JSON.parse(readFileSync(file, 'utf8')).map((record) => record.name));
  assert.deepEqual(rows.map((row) => row.name).sort(), names.sort());
  assert.equal(new Set(rows.map((row) => row.country)).size, files.length);
  assert.equal(new Set(rows.map((row) => row.path)).size, names.length);
  for (const row of rows) {
    assert.match(row.path, /^\/record\/charity-dossiers\/[a-z0-9/-]+\/#(form-990|annual-returns|ais|t3010|figures)$/);
    assert.ok(row.id && row.period && row.incomingLabel && row.incoming);
    assert.ok(row.spending === null || row.spendingLabel);
  }
});

test('typed and pasted registration numbers keep leading zeros, punctuation and country boundaries', () => {
  const [ein] = find('EIN 01-0211494');
  assert.equal(ein.path, '/record/charity-dossiers/united-states/ein/010211494/#form-990');
  assert.deepEqual(find('010211494', 'United States'), [ein]);
  assert.deepEqual(find('010211494', 'Canada'), []);
  assert.equal(find('00068310945', 'Italy')[0].id, '00068310945');
  assert.equal(find('NIC 100004', 'Northern Ireland')[0].id, 'NIC100004');
  assert.deepEqual(find('...'), []);
});

test('accent folding and published alternate names do not collapse distinct entities', () => {
  const polish = find('lodz', 'Poland');
  assert.ok(polish.length);
  assert.deepEqual(find('Łódź', 'Poland'), polish);
  assert.ok(find('vsa', 'Scotland').some((row) => row.aliases?.includes('VSA')));
  const jp = rows.find((row) => row.country === 'Japan');
  assert.ok(find(jp.name).includes(jp));
  const duplicates = prepareDossiers([{ ...jp, name: 'same name' }, { ...jp, name: 'same name', id: 'other' }]);
  assert.equal(filterDossiers(duplicates, 'same name', '', false).length, 2);
});

test('a genuine reported zero is searchable while suppressed, ambiguous or incoming-only lines stay out', () => {
  const expenses = find('', '', true);
  assert.ok(expenses.some((row) => row.country === 'United States' && row.spending === '$0'));
  assert.ok(expenses.every((row) => row.spending && row.spending !== 'Not supplied'));
  const israel = JSON.parse(readFileSync('public/data/registry-wave1d/il-dossiers.json', 'utf8'));
  const ambiguous = israel.filter((row) => row.periods[0].expensesPublishedZero);
  assert.ok(ambiguous.length);
  const byId = new Map(find('', 'Israel').map((row) => [row.id, row]));
  for (const { id } of ambiguous) assert.equal(byId.get(id).spending, null);
  assert.equal(find('', 'Italy', true).length, 0);
  assert.equal(find('', 'Mexico', true)[0].spendingLabel, 'Domestic operating expenses');
});
