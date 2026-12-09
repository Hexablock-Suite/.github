// use-cases.test.mjs checks the use cases that reach a chosen class: the walk, and the section of the side panel.
// It also checks the flow of a use case: its walk, the «Use case» tab of the highlight menu, and its side panel.
// The walk tests need no browser. The page test skips on a machine with no Chromium.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findChrome, launch, serve } from '../cdp.mjs';
import { useCaseFlow, useCasePaths } from '../use-cases.mjs';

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
// One adapter uses a domain class. The sync use case has two flow views and one other view.
function ucModel() {
  const types = [
    type('DrizzleRepo', 3), type('BaseRepo', 3), type('OtherRepo', 3), type('ProgressRepository', 2, ['port'], 'interface'),
    type('GetProgressUseCase', 2, ['use case']), type('SyncProgressUseCase', 2, ['use case']), type('ReportUseCase', 2, ['use case']),
    type('Entity', 1), type('Holder', 1), type('Crate', 1), type('Slot', 1), type('Lonely', 1), type('Score', 1),
  ];
  types.find((t) => t.id === 'SyncProgressUseCase').views = ['classes-sync', 'flow-sync', 'seq-sync'];
  const edges = [
    edge('DrizzleRepo', 'BaseRepo', 'extends'), edge('BaseRepo', 'ProgressRepository', 'implements'), edge('OtherRepo', 'ProgressRepository', 'implements'),
    edge('GetProgressUseCase', 'ProgressRepository', 'use'), edge('SyncProgressUseCase', 'ProgressRepository', 'use'),
    edge('ReportUseCase', 'SyncProgressUseCase', 'use'),
    edge('GetProgressUseCase', 'Entity', 'use'), edge('ProgressRepository', 'Entity', 'use'),
    edge('Holder', 'Slot', 'aggregation'), edge('Crate', 'Slot', 'composition'),
    edge('SyncProgressUseCase', 'Holder', 'use'), edge('GetProgressUseCase', 'Crate', 'use'),
    edge('OtherRepo', 'Score', 'use'),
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

// flow gives the lit ids by name, and each lit edge as «from kind to».
const flow = (id) => {
  const m = ucModel(), f = useCaseFlow(m, id);
  return { ids: f.steps.map((s) => s.id).sort(), edges: f.edges.map((i) => m.edges[i]).map((e) => e.from + ' ' + e.kind + ' ' + e.to).sort() };
};

test('S8 flow: a use case lights its ports, the adapters of each port, and what they use', () => {
  assert.deepEqual(flow(SYNC), {
    ids: ['BaseRepo', 'DrizzleRepo', 'Entity', 'Holder', 'OtherRepo', 'ProgressRepository', 'Score', 'Slot', SYNC],
    edges: [
      'BaseRepo implements ProgressRepository', 'DrizzleRepo extends BaseRepo', 'Holder aggregation Slot', 'OtherRepo implements ProgressRepository',
      'OtherRepo use Score', 'ProgressRepository use Entity', SYNC + ' use Holder', SYNC + ' use ProgressRepository',
    ],
  });
});

test('S8 flow: each step keeps the edge that reached its type first, and the use case comes first with no edge', () => {
  const m = ucModel(), steps = useCaseFlow(m, SYNC).steps;
  assert.deepEqual(steps[0], { id: SYNC, edge: null });
  const via = (id) => { const e = m.edges[steps.find((s) => s.id === id).edge]; return e.from + ' ' + e.kind + ' ' + e.to; };
  assert.equal(via('OtherRepo'), 'OtherRepo implements ProgressRepository');
  assert.equal(via('Score'), 'OtherRepo use Score');
});

test('S8 flow: a use case that another one calls lights, and the walk does not go on from it', () => {
  assert.deepEqual(flow('ReportUseCase'), { ids: ['ReportUseCase', SYNC], edges: ['ReportUseCase use ' + SYNC] });
});

test('S8 flow: a type that is not a use case has no flow', () => {
  assert.deepEqual(useCaseFlow(ucModel(), 'ProgressRepository'), { steps: [], edges: [] });
  assert.deepEqual(useCaseFlow(ucModel(), 'Missing'), { steps: [], edges: [] });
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

// pickFlow opens the page with no class chosen, opens the highlight menu, and shows its «Use case» tab.
async function openFlowTab() {
  await page.go('about:blank');
  await page.go(base + '#uc');
  await page.wait("document.documentElement.dataset.ready === '1'");
  await page.eval("document.getElementById('hl-btn').click()");
  await page.eval("document.querySelector('.hl-tabs button[data-tab=\"uc\"]').click()");
}
const panelName = () => page.eval("document.getElementById('panel').hidden ? null : document.getElementById('p-name').textContent");
// layerLists gives each layer section of the flow panel: its heading and the buttons under it.
const layerLists = () => page.eval("[...document.querySelectorAll('#p-body h3')].filter((h) => h.textContent.startsWith('Layer')).map((h) => [h.textContent.replace(/ · .* (\\d+)$/, ' $1'), [...h.nextElementSibling.querySelectorAll('[data-go]')].map((b) => b.dataset.go)])");

test('S8 flow: the «Use case» tab lists each use case by name, with the count of the types it lights', { skip }, async () => {
  await openFlowTab();
  assert.equal(await page.eval("document.querySelector('.hl-tabs button[data-tab=\"uc\"]').textContent"), 'Use case');
  assert.deepEqual(await page.eval("[...document.querySelectorAll('#hl-opts .opt')].map((b) => [b.children[0].textContent, +b.children[1].textContent])"),
    [[GET, 9], ['ReportUseCase', 2], [SYNC, 9]]);
});

test('S8 flow: a chosen use case lights its flow, and the side panel shows its views and its types by layer', { skip }, async () => {
  await openFlowTab();
  await page.eval("document.querySelector('#hl-opts [data-hl=\"uc:SyncProgressUseCase\"]').click()");
  await page.wait("!document.getElementById('hl-chip').hidden");
  assert.equal(await page.eval("document.getElementById('hl-what').textContent"), 'Flow of ' + SYNC);
  assert.equal(await page.eval("document.getElementById('hl-n').textContent"), '9 of 13 types · 8 lines');
  assert.equal(await page.eval("document.querySelectorAll('#cv .box.lit').length"), 9);
  assert.equal(await panelName(), SYNC);
  assert.equal(await page.eval("document.getElementById('p-st').textContent"), 'Use case flow');
  const h = await headings();
  assert.equal(h[0], 'Views 2');
  // Only the seq- and flow- views show, each with what it draws.
  assert.deepEqual(await page.eval("[...document.querySelectorAll('#p-body .flow-views li')].map((li) => [li.querySelector('a').textContent, li.querySelector('a').getAttribute('href').split('/').pop(), li.querySelector('small').textContent])"),
    [['flow-sync', 'flow-sync.png', 'classes of the flow'], ['seq-sync', 'seq-sync.png', 'order of calls']]);
  // The layers go from 4 to 1, each with its count. A layer with no lit type has no section. The types keep the order of the walk.
  assert.deepEqual(await layerLists(), [
    ['Layer 3 3', ['BaseRepo', 'OtherRepo', 'DrizzleRepo']],
    ['Layer 2 2', [SYNC, 'ProgressRepository']],
    ['Layer 1 4', ['Holder', 'Slot', 'Entity', 'Score']],
  ]);
});

test('S8 flow: a class of the flow is chosen as before, and clearing the choice and the highlight restores the panel', { skip }, async () => {
  await openFlowTab();
  await page.eval("document.querySelector('#hl-opts [data-hl=\"uc:SyncProgressUseCase\"]').click()");
  await page.wait("!document.getElementById('panel').hidden");
  await page.eval("document.querySelector('#p-body [data-go=\"Holder\"]').click()");
  await page.wait("document.getElementById('p-name').textContent === 'Holder'");
  assert.equal((await headings())[0], 'Use cases 1');
  await page.eval("document.getElementById('p-close').click()");
  await page.wait("document.getElementById('p-name').textContent === '" + SYNC + "'");
  assert.equal(await page.eval("document.getElementById('p-st').textContent"), 'Use case flow');
  await page.eval("document.getElementById('hl-clear').click()");
  await page.wait("document.getElementById('panel').hidden");
  assert.equal(await page.eval("document.getElementById('hl-chip').hidden"), true);
});

test('S8 flow: a highlight of another kind leaves the side panel closed, as before', { skip }, async () => {
  await openFlowTab();
  await page.eval("document.querySelector('.hl-tabs button[data-tab=\"l\"]').click()");
  await page.eval("document.querySelector('#hl-opts [data-hl=\"l:1\"]').click()");
  await page.wait("!document.getElementById('hl-chip').hidden");
  assert.equal(await page.eval("document.getElementById('hl-n').textContent"), '6 of 13 types');
  assert.equal(await panelName(), null);
  // A layer highlight that replaces a flow highlight closes the flow panel.
  await page.eval("document.querySelector('.hl-tabs button[data-tab=\"uc\"]').click()");
  await page.eval("document.querySelector('#hl-opts [data-hl=\"uc:ReportUseCase\"]').click()");
  await page.wait("!document.getElementById('panel').hidden");
  assert.equal(await panelName(), 'ReportUseCase');
  await page.eval("document.querySelector('.hl-tabs button[data-tab=\"l\"]').click()");
  await page.eval("document.querySelector('#hl-opts [data-hl=\"l:1\"]').click()");
  await page.wait("document.getElementById('panel').hidden");
});
