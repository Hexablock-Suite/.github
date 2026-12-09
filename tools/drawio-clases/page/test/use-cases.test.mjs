// use-cases.test.mjs checks the use cases that reach a chosen class: the walk, and the section of the side panel.
// The walk tests need no browser. The page test skips on a machine with no Chromium.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findChrome, launch, serve } from '../cdp.mjs';
import { useCasePaths } from '../use-cases.mjs';

const DIR = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const skip = findChrome() ? false : 'no Chromium on this machine';

const type = (id, layer, stereotypes = [], kind = 'class') => ({
  id, name: id, kind, abstract: false, status: 'code', sprint: null, stereotypes, layer, part: 'core',
  file: `src/${id.toLowerCase()}.ts`, line: 1, typeParams: [], attrs: [],
  ops: [{ vis: '+', name: 'run', typeParams: [], params: [], ret: 'void', abstract: false, static: false }],
  values: [], alias: null, views: [], requirement: null,
});
const edge = (from, to, kind) => ({ from, to, kind, label: null, pattern: null, status: 'code', views: [] });

// ucModel has a port with two adapters, one of them through a base class, and two use cases of the port.
// Another use case uses the first one. Two owners hold a slot, and each owner has its use case.
function ucModel() {
  const types = [
    type('DrizzleRepo', 3), type('BaseRepo', 3), type('OtherRepo', 3), type('ProgressRepository', 2, ['port'], 'interface'),
    type('GetProgressUseCase', 2, ['use case']), type('SyncProgressUseCase', 2, ['use case']), type('ReportUseCase', 2, ['use case']),
    type('Entity', 1), type('Holder', 1), type('Crate', 1), type('Slot', 1), type('Lonely', 1),
  ];
  const edges = [
    edge('DrizzleRepo', 'BaseRepo', 'extends'), edge('BaseRepo', 'ProgressRepository', 'implements'), edge('OtherRepo', 'ProgressRepository', 'implements'),
    edge('GetProgressUseCase', 'ProgressRepository', 'use'), edge('SyncProgressUseCase', 'ProgressRepository', 'use'),
    edge('ReportUseCase', 'SyncProgressUseCase', 'use'),
    edge('GetProgressUseCase', 'Entity', 'use'), edge('ProgressRepository', 'Entity', 'use'),
    edge('Holder', 'Slot', 'aggregation'), edge('Crate', 'Slot', 'composition'),
    edge('SyncProgressUseCase', 'Holder', 'use'), edge('GetProgressUseCase', 'Crate', 'use'),
  ];
  edges.sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to));
  return { repo: 'hexablock-uc', head: '0000000', parts: [{ id: 'core', title: 'Core' }], types, edges };
}

const walk = (id) => useCasePaths(ucModel(), id).map((u) => [u.id, u.path]);
const GET = 'GetProgressUseCase', SYNC = 'SyncProgressUseCase';

test('S8: an adapter reaches the use cases of its port, through its implements and extends edges', () => {
  assert.deepEqual(walk('DrizzleRepo'), [
    [GET, ['DrizzleRepo', 'BaseRepo', 'ProgressRepository', GET]],
    [SYNC, ['DrizzleRepo', 'BaseRepo', 'ProgressRepository', SYNC]],
  ]);
  assert.deepEqual(walk('OtherRepo'), [[GET, ['OtherRepo', 'ProgressRepository', GET]], [SYNC, ['OtherRepo', 'ProgressRepository', SYNC]]]);
});

test('S8: the walk does not cross an implements edge backwards, so a port gives no adapter', () => {
  assert.deepEqual(walk('ProgressRepository'), [[GET, ['ProgressRepository', GET]], [SYNC, ['ProgressRepository', SYNC]]]);
});

test('S8: a use case ends the walk, and a use case that uses another one does not reach the class', () => {
  assert.ok(!walk('ProgressRepository').some(([id]) => id === 'ReportUseCase'));
  assert.deepEqual(walk('SyncProgressUseCase'), []);
});

test('S8: each use case has its shortest path, and the list goes by path length, then by name', () => {
  assert.deepEqual(walk('Entity'), [[GET, ['Entity', GET]], [SYNC, ['Entity', 'ProgressRepository', SYNC]]]);
});

test('S8: the walk goes up through aggregation and composition edges', () => {
  assert.deepEqual(walk('Slot'), [[GET, ['Slot', 'Crate', GET]], [SYNC, ['Slot', 'Holder', SYNC]]]);
});

test('S8: a class that no use case reaches gives an empty list', () => {
  assert.deepEqual(walk('Lonely'), []);
});

let scratch, server, browser, page, base;
before(async () => {
  if (skip) return;
  scratch = mkdtempSync(path.join(tmpdir(), 'drawio-clases-uc-test-'));
  const models = path.join(scratch, 'models');
  mkdirSync(models);
  const file = path.join(models, 'uc.model.json');
  writeFileSync(file, JSON.stringify(ucModel()));
  const r = spawnSync(process.execPath, [path.join(DIR, 'build.mjs'), file, '--out', scratch], { cwd: DIR, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  server = await serve(scratch);
  base = server.base;
  browser = await launch();
  page = await browser.page();
  await page.viewport(1200, 800);
});
after(async () => {
  if (browser) await browser.close();
  if (server) server.close();
  if (scratch) rmSync(scratch, { recursive: true, force: true });
});

// openAt opens the page with one class chosen, by its link.
async function openAt(id) {
  await page.go('about:blank');
  await page.go(base + '#uc-' + id);
  await page.wait("!document.getElementById('panel').hidden && document.getElementById('p-name').textContent === '" + id + "'");
}
const headings = () => page.eval("[...document.querySelectorAll('#p-body h3')].map((h) => h.textContent.trim())");
// paths gives the buttons of each path of the section, after the chosen class.
const paths = () => page.eval("[...document.querySelectorAll('#p-body .ucs > li')].map((li) => [...li.querySelectorAll('[data-go]')].map((b) => b.dataset.go))");

test('S8: choosing a class shows the section «Use cases» first, with each path as buttons, and the other sections stay', { skip }, async () => {
  await openAt('DrizzleRepo');
  const h = await headings();
  assert.equal(h[0], 'Use cases 2');
  assert.ok(h.includes('Depends on 1') && h.includes('Used by 0'), h.join('|'));
  assert.deepEqual(await paths(), [['BaseRepo', 'ProgressRepository', GET], ['BaseRepo', 'ProgressRepository', SYNC]]);
  // The path starts at the chosen class, as plain text.
  assert.equal(await page.eval("document.querySelector('#p-body .ucs > li .here').textContent"), 'DrizzleRepo');
});

test('S8: a step of a path chooses that class, and the section follows the new choice', { skip }, async () => {
  await openAt('DrizzleRepo');
  await page.eval("document.querySelector('#p-body .ucs [data-go=\"ProgressRepository\"]').click()");
  await page.wait("document.getElementById('p-name').textContent === 'ProgressRepository'");
  assert.equal((await headings())[0], 'Use cases 2');
  assert.deepEqual(await paths(), [[GET], [SYNC]]);
});

test('S8: a use case says that it is one, and a class that no use case reaches says none', { skip }, async () => {
  await openAt(GET);
  assert.equal((await headings())[0], 'Use cases 0');
  assert.equal(await page.eval("document.querySelector('#p-body .ucs-note').textContent"), 'This class is a use case.');
  await openAt('Lonely');
  assert.equal((await headings())[0], 'Use cases 0');
  assert.equal(await page.eval("document.querySelector('#p-body .ucs-note').textContent"), 'None.');
});
