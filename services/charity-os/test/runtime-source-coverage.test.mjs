// Check the actual source bytes locally before either isolated database journey.
// Reading immutable file data neither starts a database nor authorizes a profile.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { realpathSync } from 'node:fs';
import test from 'node:test';
import { checkedRecurrenceCi17RuntimeManifest } from '../test-db/fixtures/participation-recurrence-runtime.mjs';
import { readReminderRuntimeSource } from '../test-db/fixtures/participation-reminder-binding.mjs';

test('recurrence and reminder manifests cover the current OS handler and all its local imports', async () => {
  const root = realpathSync(fileURLToPath(new URL('../../../', import.meta.url)));
  const source = await readReminderRuntimeSource(root);
  const file = new URL('../test-db/fixtures/participation-recurrence-runtime-manifest-v7.json', import.meta.url);
  const recurrence = checkedRecurrenceCi17RuntimeManifest(JSON.parse(await readFile(file, 'utf8')));
  assert.deepEqual(recurrence.files, source.files);
  const names = new Set(source.files.map(f => f.name));
  const checked = new Set();
  async function check(name) {
    if (checked.has(name)) return;
    checked.add(name);
    assert(names.has(name), 'Include ' + name + ' in both runtime manifests before exercising the database');
    if (!name.endsWith('.mjs')) return;
    const code = await readFile(new URL('../lib/' + name, import.meta.url), 'utf8');
    for (const match of code.matchAll(/(?:\bfrom\s*|\bimport\s*(?:\(\s*)?)["']\.\/([\w.-]+\.(?:mjs|json))["']/g)) {
      await check(match[1]);
    }
  }
  await check('handler.mjs');
  assert(checked.has('dashboard-handoffs.mjs'));
});
