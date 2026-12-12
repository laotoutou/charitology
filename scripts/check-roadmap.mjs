// Keep the owner's original brief intact and validate public directory records.
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => JSON.parse(readFileSync(join(root,path),'utf8'));
const roadmap = read('src/data/roadmap.json');
assert.equal(roadmap.entries.length,66,'Preserve all 66 original items');
const seen = new Set();
for(const collection of ['programs','tools','record']) {
  const expected={programs:26,tools:19,record:21}[collection];
  const originals=roadmap.entries.filter(item=>item.collection===collection);
  assert.equal(originals.length,expected,`Missing original ${collection}`);
  const current=read(`dist/api/v1/${collection}.json`).data;
  for(const item of originals){
    const key=`${collection}/${item.id}`;assert.ok(!seen.has(key),`Duplicate ${key}`);seen.add(key);
    assert.ok(item.originalTitle&&item.originalBrief&&item.adaptation,`Incomplete mapping ${key}`);
    assert.ok(current.some(page=>page.id===item.id),`Missing current page ${key}`);
    assert.ok(existsSync(join(root,'dist',key,'index.html')),`Unbuilt roadmap page ${key}`);
  }
}
for(const kind of ['tools','benefits']) {
  const entries=read(`src/data/nonprofit-${kind}.json`), ids=new Set();
  assert.ok(entries.length>=15,`Incomplete ${kind} directory`);
  for(const entry of entries){
    assert.ok(!ids.has(entry.id),`Duplicate directory id ${entry.id}`);ids.add(entry.id);
    for(const field of ['id','name','category','summary','costType','cost','eligibility','limits','checked'])assert.ok(typeof entry[field]==='string'&&entry[field].trim(),`${entry.id}: missing ${field}`);
    assert.ok(['draft','reviewed'].includes(entry.review),`${entry.id}: missing review status`);
    assert.match(entry.checked,/^\d{4}-\d{2}-\d{2}$/);
    assert.equal(new URL(entry.url).protocol,'https:');
    assert.ok(entry.sources.length>0,`${entry.id}: missing sources`);
    for(const source of entry.sources){assert.ok(source.label);assert.equal(new URL(source.url).protocol,'https:');}
  }
}
for(const path of ['tools/charity-os','for-charities','for-charities/tools','for-charities/benefits','contribute/review','roadmap'])assert.ok(existsSync(join(root,'dist',path,'index.html')),`Missing new page ${path}`);
const page = (route) => readFileSync(join(root, 'dist', route, 'index.html'), 'utf8');
const finder = page('roadmap');
const projects = new Set([...seen, 'tools/charity-os']);
const saves = Array.from(finder.matchAll(/data-save-project="([^"]+)"/g), m => m[1]);
assert.equal(saves.length, projects.size);
assert.deepEqual(new Set(saves), projects, 'Finder and project pages must offer the same set of projects');
const taskNames = new Set(Array.from(finder.matchAll(/data-task="([^"]+)"/g), m => m[1]));
const sets = Array.from(finder.matchAll(/data-tasks="([^"]*)"/g), m => m[1].split(' '));
assert.equal(sets.length, projects.size);
assert.deepEqual(new Set(sets.flat()), taskNames, 'Each visible task must lead to a project and every project needs a task');
assert.equal(taskNames.size, 6);
for (const key of projects) {
  const html = page(key);
  assert.ok(html.includes('data-save-project="' + key + '"'), key + ': bookmark must point to this project');
  assert.ok(html.includes('Try this first'), key + ': missing first step');
  assert.ok(html.includes('#item-' + key.replace('/', '-')), key + ': missing project return link');
}
for (const route of ['tools/charity-lookup', 'record/charity-dossiers', 'roadmap', 'search', 'newsletter']) {
  assert.match(page(route), /<meta name="referrer" content="no-referrer"/, route + ': keep searches out of referral URLs');
  assert.doesNotMatch(page(route), /<script[^>]* src="(?:https?:)?\/\//, route + ': keep searches and form input away from external scripts');
}
const feed = readFileSync(join(root, 'dist/registry-updates.xml'), 'utf8');
const panels = read('dist/api/v1/charity-index.json').data.jurisdictions;
const items = feed.split('<item>').slice(1);
assert.equal(items.length, panels.length);
for (const panel of panels) {
  const item = items.find(i => i.includes('/coverage/#' + panel.id + '</link>'));
  assert.ok(item?.includes('charitology:registry:' + panel.id + ':'), panel.id + ': missing stable edition ID');
  assert.ok(page('record/charity-index/coverage').includes('id="' + panel.id + '"'), panel.id + ': missing feed destination');
}
console.log('✓ All original projects plus Charity OS have reciprocal bookmarks and first steps. Registry RSS, lookup privacy and directories validated.');
