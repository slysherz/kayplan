import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryStore } from '../src/store-memory.js';
import { load, check } from '../src/engine.js';
import { singlePage } from '../tools/single-page.mjs';

test('the memory store lists, reads, writes and removes, and refuses a stale write', async () => {
  const store = memoryStore({ 'season.txt': 'start: 2026-01-05\nweeks: 12\n' });
  assert.deepEqual(await store.list(), ['season.txt']);
  const first = await store.read('season.txt'), stamp = await store.stamp();
  const rev = await store.write('season.txt', 'start: 2026-01-05\nweeks: 13\n', first.rev);
  assert.equal(rev, (await store.read('season.txt')).rev);
  assert.notEqual(await store.stamp(), stamp);
  await assert.rejects(store.write('season.txt', 'x', first.rev), { code: 'conflict' });
  await assert.rejects(store.write('season.txt', 'x', null), { code: 'conflict' });
  await store.write('plans/a/plan.txt', 'name: A\nbands: a\n', null);
  await store.remove('plans/a/plan.txt', (await store.read('plans/a/plan.txt')).rev);
  assert.equal(await store.read('plans/a/plan.txt'), null);
});

test('the single page carries every file of the season and every module but the disk store and the GitHub store', async () => {
  const html = await singlePage({ dir: new URL('./page-season', import.meta.url).pathname, asof: '2026-03-02', lang: 'pt' });
  const carried = JSON.parse(/window\.KAYPLAN_SEASON = (.*);<\/script>/.exec(html)[1]);
  assert.equal(carried.asof, '2026-03-02');
  assert.equal(carried.lang, 'pt');
  assert.ok(carried.files['season.txt']);
  const data = await load(memoryStore(carried.files));
  assert.deepEqual(check(data, carried.asof).filter(p => p.level === 'error'), []);
  assert.ok(html.includes('"page.js"') && html.includes('"engine.js"') && !html.includes('"store-disk.js"'));
  assert.equal(html.match(/<\/script/gi).length, 2, 'no closing tag inside the two scripts');
  assert.ok(!html.includes('api.github.com'), 'no GitHub');
});
