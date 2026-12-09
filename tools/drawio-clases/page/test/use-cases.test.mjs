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
// One adapter uses a domain class. The sync use case has a drawn flow view, a seq view and one other view.
// The flow view draws three edges, and it draws a fourth edge between two of its types only in another view.
// Both use cases implement the interface UseCase. An aspect of the get use case uses that interface.
// A controller in layer 3 calls the get use case, and a server in layer 4 calls the controller. A facade in layer 2 also calls it.
function ucModel() {
  const types = [
    type('DrizzleRepo', 3), type('BaseRepo', 3), type('OtherRepo', 3), type('ProgressRepository', 2, ['port'], 'interface'),
    type('GetProgressUseCase', 2, ['use case']), type('SyncProgressUseCase', 2, ['use case']), type('ReportUseCase', 2, ['use case']),
    type('Entity', 1), type('Holder', 1), type('Crate', 1), type('Slot', 1), type('Lonely', 1), type('Score', 1),
    type('UseCase', 2, [], 'interface'), type('Aspect', 2), type('Facade', 2), type('ProgressController', 3), type('Server', 4),
  ];
  const views = { SyncProgressUseCase: ['classes-sync', 'flow-sync', 'seq-sync'], ProgressRepository: ['flow-sync'], OtherRepo: ['flow-sync'], Score: ['flow-sync'], Entity: ['flow-sync'] };
  for (const t of types) t.views = views[t.id] || [];
  const drawn = (e) => ({ ...e, views: ['flow-sync'] });
  const edges = [
    edge('DrizzleRepo', 'BaseRepo', 'extends'), edge('BaseRepo', 'ProgressRepository', 'implements'), edge('OtherRepo', 'ProgressRepository', 'implements'),
    edge('GetProgressUseCase', 'ProgressRepository', 'use'), edge('SyncProgressUseCase', 'ProgressRepository', 'use'),
    edge('ReportUseCase', 'SyncProgressUseCase', 'use'),
    edge('GetProgressUseCase', 'Entity', 'use'), edge('ProgressRepository', 'Entity', 'use'),
    edge('Holder', 'Slot', 'aggregation'), edge('Crate', 'Slot', 'composition'),
    edge('SyncProgressUseCase', 'Holder', 'use'), edge('GetProgressUseCase', 'Crate', 'use'),
    edge('SyncProgressUseCase', 'UseCase', 'implements'), edge('GetProgressUseCase', 'UseCase', 'implements'),
    edge('GetProgressUseCase', 'Aspect', 'use'), edge('Aspect', 'UseCase', 'use'),
    edge('ProgressController', 'GetProgressUseCase', 'use'), edge('Server', 'ProgressController', 'use'), edge('Facade', 'GetProgressUseCase', 'use'),
  ].map((e) => (e.to === 'Score' || (e.from === 'OtherRepo' && e.to === 'ProgressRepository') || (e.from === 'SyncProgressUseCase' && e.to === 'ProgressRepository') ? drawn(e) : e));
  edges.push(drawn(edge('OtherRepo', 'Score', 'use')));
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

// flow gives the source of the flow, the lit ids by name, and each lit edge as «from kind to».
const flow = (id, m = ucModel()) => {
  const f = useCaseFlow(m, id);
  return { source: f.source, ids: f.steps.map((s) => s.id).sort(), edges: f.edges.map((i) => m.edges[i]).map((e) => e.from + ' ' + e.kind + ' ' + e.to).sort() };
};
const GET_FLOW = ['Aspect', 'BaseRepo', 'Crate', 'Entity', GET, 'OtherRepo', 'ProgressController', 'ProgressRepository', 'Score', 'Server', 'UseCase'];

test('S8 flow: a use case with a flow- view lights the types and the edges of that view, and no other edge', () => {
  assert.deepEqual(flow(SYNC), {
    source: 'drawn',
    ids: ['Entity', 'OtherRepo', 'ProgressRepository', 'Score', SYNC],
    edges: ['OtherRepo implements ProgressRepository', 'OtherRepo use Score', SYNC + ' use ProgressRepository'],
  });
  const f = useCaseFlow(ucModel(), SYNC);
  assert.deepEqual(f.views, ['flow-sync']);
  // The use case comes first, then the other types by name, and no step has an edge.
  assert.deepEqual(f.steps.map((s) => [s.id, s.edge]), [[SYNC, null], ['Entity', null], ['OtherRepo', null], ['ProgressRepository', null], ['Score', null]]);
});

test('S8 flow: a use case with two flow- views lights the union of their types', () => {
  const m = {
    types: [type('Play', 2, ['use case']), type('A', 1), type('B', 3), type('C', 1)],
    edges: [edge('Play', 'C', 'use'), { ...edge('B', 'A', 'use'), views: ['flow-b'] }],
  };
  m.types[0].views = ['flow-a', 'flow-b', 'seq-a'];
  m.types[1].views = ['flow-a'];
  m.types[2].views = ['flow-b', 'classes'];
  assert.deepEqual(flow('Play', m), { source: 'drawn', ids: ['A', 'B', 'Play'], edges: ['B use A'] });
  assert.deepEqual(useCaseFlow(m, 'Play').views, ['flow-a', 'flow-b']);
});

test('S8 flow: a use case with no flow- view has a computed flow, down to its ports and up to its callers', () => {
  assert.deepEqual(flow(GET), {
    source: 'computed',
    ids: GET_FLOW,
    edges: [
      'Aspect use UseCase', 'BaseRepo implements ProgressRepository', GET + ' use Aspect', GET + ' use Crate', GET + ' use Entity', GET + ' use ProgressRepository',
      'OtherRepo implements ProgressRepository', 'OtherRepo use Score', 'ProgressController use ' + GET, 'ProgressRepository use Entity', 'Server use ProgressController',
    ],
  });
  assert.deepEqual(useCaseFlow(ucModel(), GET).views, []);
});

// via gives the edge that reached a type of a computed flow first, as «from kind to».
const via = (useCase, id) => {
  const m = ucModel(), s = useCaseFlow(m, useCase).steps.find((x) => x.id === id);
  if (!s) return null;
  const e = m.edges[s.edge];
  return e ? e.from + ' ' + e.kind + ' ' + e.to : 'start';
};

test('S8 flow, computed: a layer 2 port brings its adapters, and the walk goes on from them', () => {
  assert.equal(via(GET, GET), 'start');
  assert.equal(via(GET, 'OtherRepo'), 'OtherRepo implements ProgressRepository');
  assert.equal(via(GET, 'BaseRepo'), 'BaseRepo implements ProgressRepository');
  assert.equal(via(GET, 'Score'), 'OtherRepo use Score');
  // BaseRepo is in layer 3, so the walk does not take its subclass.
  assert.equal(via(GET, 'DrizzleRepo'), null);
});

test('S8 flow, computed: a layer 1 type lights, but the walk does not go on from it', () => {
  assert.equal(via(GET, 'Crate'), GET + ' use Crate');
  assert.equal(via(GET, 'Slot'), null);
});

test('S8 flow, computed: an interface that the use case implements lights, but it does not bring the other use cases', () => {
  assert.equal(via(GET, 'UseCase'), 'Aspect use UseCase');
  assert.equal(via(GET, SYNC), null);
});

test('S8 flow, computed: the callers in layers 3 and 4 light, up to layer 4, and a caller in layer 2 does not', () => {
  assert.equal(via(GET, 'ProgressController'), 'ProgressController use ' + GET);
  assert.equal(via(GET, 'Server'), 'Server use ProgressController');
  assert.equal(via(GET, 'Facade'), null);
});

test('S8 flow, computed: a use case that another one calls lights, and the walk does not go on from it', () => {
  assert.deepEqual(flow('ReportUseCase'), { source: 'computed', ids: ['ReportUseCase', SYNC], edges: ['ReportUseCase use ' + SYNC] });
});

test('S8 flow: a type that is not a use case has no flow', () => {
  const none = { source: null, views: [], steps: [], edges: [] };
  assert.deepEqual(useCaseFlow(ucModel(), 'ProgressRepository'), none);
  assert.deepEqual(useCaseFlow(ucModel(), 'Missing'), none);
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

// openFlowTab opens the page with no class chosen, opens the highlight menu, and shows its «Use case» tab.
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

const text = (sel) => page.eval("document.querySelector('" + sel + "').textContent");
// pickFlow lights the flow of one use case from the open tab, and waits for its panel.
async function pickFlow(id) {
  await page.eval("document.querySelector('#hl-opts [data-hl=\"uc:" + id + "\"]').click()");
  await page.wait("!document.getElementById('panel').hidden && document.getElementById('p-name').textContent === '" + id + "'");
}

test('S8 flow: the «Use case» tab lists each use case by name, with the count of the types it lights', { skip }, async () => {
  await openFlowTab();
  assert.equal(await page.eval("document.querySelector('.hl-tabs button[data-tab=\"uc\"]').textContent"), 'Use case');
  assert.deepEqual(await page.eval("[...document.querySelectorAll('#hl-opts .opt')].map((b) => [b.children[0].textContent, +b.children[1].textContent])"),
    [[GET, 11], ['ReportUseCase', 2], [SYNC, 5]]);
});

test('S8 flow: a use case with a drawn view lights that view, and the chip and the panel say so', { skip }, async () => {
  await openFlowTab();
  await pickFlow(SYNC);
  assert.equal(await text('#hl-what'), 'Flow of ' + SYNC + ' · drawn view flow-sync');
  assert.equal(await text('#hl-n'), '5 of 18 types · 3 lines');
  assert.equal(await page.eval("document.querySelectorAll('#cv .box.lit').length"), 5);
  assert.equal(await text('#p-st'), 'Use case flow');
  assert.match(await text('#p-where'), /drawn view flow-sync5 types3 lines$/);
  assert.equal(await text('#p-body .flow-src'), 'The team drew this flow in flow-sync. The types of that view light.');
  assert.equal((await headings())[0], 'Views 2');
  // Only the seq- and flow- views show, each with what it draws.
  assert.deepEqual(await page.eval("[...document.querySelectorAll('#p-body .flow-views li')].map((li) => [li.querySelector('a').textContent, li.querySelector('a').getAttribute('href').split('/').pop(), li.querySelector('small').textContent])"),
    [['flow-sync', 'flow-sync.png', 'classes of the flow'], ['seq-sync', 'seq-sync.png', 'order of calls']]);
  // The layers go from 4 to 1, each with its count. A layer with no lit type has no section.
  assert.deepEqual(await layerLists(), [['Layer 3 1', ['OtherRepo']], ['Layer 2 2', [SYNC, 'ProgressRepository']], ['Layer 1 2', ['Entity', 'Score']]]);
  assert.equal(await text('#p-body [data-go="Score"] small'), 'in flow-sync');
});

test('S8 flow: a use case with no drawn view lights its computed flow, and the chip and the panel say «computed»', { skip }, async () => {
  await openFlowTab();
  await pickFlow(GET);
  assert.equal(await text('#hl-what'), 'Flow of ' + GET + ' · computed');
  assert.equal(await text('#hl-n'), '11 of 18 types · 11 lines');
  assert.match(await text('#p-where'), /computed11 types11 lines$/);
  assert.match(await text('#p-body .flow-src'), /^Computed: no flow- view draws this use case\./);
  assert.equal((await headings())[0], 'Views 0');
  // The types keep the order of the walk: down first, then up to the callers.
  assert.deepEqual(await layerLists(), [
    ['Layer 4 1', ['Server']],
    ['Layer 3 3', ['BaseRepo', 'OtherRepo', 'ProgressController']],
    ['Layer 2 4', [GET, 'Aspect', 'ProgressRepository', 'UseCase']],
    ['Layer 1 3', ['Crate', 'Entity', 'Score']],
  ]);
  assert.equal(await text('#p-body [data-go="Server"] small'), 'uses ProgressController');
  assert.equal(await text('#p-body [data-go="OtherRepo"] small'), 'implements ProgressRepository');
  assert.equal(await text('#p-body [data-go="Score"] small'), 'from OtherRepo');
});

test('S8 flow: a class of the flow is chosen as before, and clearing the choice and the highlight restores the panel', { skip }, async () => {
  await openFlowTab();
  await pickFlow(SYNC);
  await page.eval("document.querySelector('#p-body [data-go=\"OtherRepo\"]').click()");
  await page.wait("document.getElementById('p-name').textContent === 'OtherRepo'");
  assert.equal((await headings())[0], 'Use cases 2');
  await page.eval("document.getElementById('p-close').click()");
  await page.wait("document.getElementById('p-name').textContent === '" + SYNC + "'");
  assert.equal(await text('#p-st'), 'Use case flow');
  await page.eval("document.getElementById('hl-clear').click()");
  await page.wait("document.getElementById('panel').hidden");
  assert.equal(await page.eval("document.getElementById('hl-chip').hidden"), true);
});

test('S8 flow: a highlight of another kind leaves the side panel closed, as before', { skip }, async () => {
  await openFlowTab();
  await page.eval("document.querySelector('.hl-tabs button[data-tab=\"l\"]').click()");
  await page.eval("document.querySelector('#hl-opts [data-hl=\"l:1\"]').click()");
  await page.wait("!document.getElementById('hl-chip').hidden");
  assert.equal(await text('#hl-n'), '6 of 18 types');
  assert.equal(await panelName(), null);
  // A layer highlight that replaces a flow highlight closes the flow panel.
  await page.eval("document.querySelector('.hl-tabs button[data-tab=\"uc\"]').click()");
  await pickFlow('ReportUseCase');
  await page.eval("document.querySelector('.hl-tabs button[data-tab=\"l\"]').click()");
  await page.eval("document.querySelector('#hl-opts [data-hl=\"l:1\"]').click()");
  await page.wait("document.getElementById('panel').hidden");
});
