// focus-page.test.mjs checks the focus view in the built page: what it draws, how the reader enters and leaves it, and what it keeps.
// The layout itself has its tests in focus.test.mjs. The build needs no browser, so these tests skip on a machine with no Chromium.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findChrome, launch, serve } from '../cdp.mjs';

const DIR = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const MINI = path.join(DIR, '..', 'fixtures', 'mini.model.json');
const SCENARIO_REPO = path.join(DIR, '..', 'fixtures', 'mini-repo');
const skip = findChrome() ? false : 'no Chromium on this machine';

const type = (id, layer, stereotypes = [], ops = 1) => ({
  id, name: id, kind: 'class', abstract: false, status: 'code', sprint: null, stereotypes, layer, part: 'core',
  file: `src/layer${layer}/${id.toLowerCase()}.ts`, line: 1, typeParams: [], attrs: [],
  ops: Array.from({ length: ops }, (_, i) => ({ vis: '+', name: 'operation' + i, typeParams: [], params: ['first: Argument', 'second: Argument'].slice(0, i % 3), ret: 'Promise<void>', abstract: false, static: false })),
  values: [], alias: null, views: [], requirement: null,
});
const edge = (from, to, kind = 'use', label = null) => ({ from, to, kind, label, pattern: null, status: 'code', views: [] });

// The flow of Checkout has eight types. Its order is not the order of the names: SqlOrders comes before OrderController, Checkout before Audit, and Zone before Amount.
// Amount uses Zone, but the flow does not cross that edge. Extra uses Zone, and Lonely has no line: both are out of the flow.
// BulkImport uses 60 types of different sizes.
const BULK = Array.from({ length: 60 }, (_, i) => 'Item' + String(i).padStart(2, '0'));
function shopModel() {
  const types = [
    type('Server', 4), type('OrderController', 3, [], 4), type('SqlOrders', 3, ['adapter'], 3),
    type('Checkout', 2, ['use case'], 2), type('Audit', 2, ['aspect']), type('OrderPort', 2, ['port'], 3), type('Extra', 2), type('BulkImport', 2, ['use case']),
    type('Zone', 1, [], 5), type('Amount', 1), type('Lonely', 1),
    ...BULK.map((id, i) => type(id, 1, [], 1 + (i * 7) % 12)),
  ];
  for (const t of types) if (['Extra', 'Zone', 'Amount', 'Lonely'].includes(t.id)) t.views = ['classes-shop'];
  const edges = [
    edge('Server', 'OrderController', 'use', 'controller 1'), edge('OrderController', 'Checkout', 'use', 'checkout 1'), edge('SqlOrders', 'OrderPort', 'implements'),
    edge('Checkout', 'Audit', 'use', 'run()'), edge('Checkout', 'OrderPort', 'use', 'orders 1'), edge('Checkout', 'Zone', 'composition', 'zone 1'),
    edge('OrderPort', 'Amount', 'use', 'total()'), edge('Amount', 'Zone', 'use', 'zone 1'), edge('Extra', 'Zone', 'use', 'zone 1'),
    ...BULK.map((id, i) => edge('BulkImport', id, 'use', i % 2 ? 'run()' : 'item 1')),
  ];
  edges[3].pattern = 'Decorator';
  edges.sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to));
  return { repo: 'hexablock-shop', head: '0000000', parts: [{ id: 'core', title: 'Core' }], types, edges };
}
// FLOW is the flow of Checkout in the order of the focus: layer 4 to layer 1, then the order of the walk.
const FLOW = ['Server', 'SqlOrders', 'OrderController', 'Checkout', 'Audit', 'OrderPort', 'Zone', 'Amount'];
const FLOW_EDGES = ['Checkout>Audit', 'Checkout>OrderPort', 'Checkout>Zone', 'OrderController>Checkout', 'OrderPort>Amount', 'Server>OrderController', 'SqlOrders>OrderPort'];

let scratch, server, browser, page, phone, base;
before(async () => {
  if (skip) return;
  scratch = mkdtempSync(path.join(tmpdir(), 'drawio-clases-focus-test-'));
  const models = path.join(scratch, 'models');
  mkdirSync(models);
  // The mini model has the checked fixture scenarios next to it, as the workflow leaves them.
  const mini = path.join(models, 'mini.model.json'), shop = path.join(models, 'shop.model.json');
  copyFileSync(MINI, mini);
  const s = spawnSync(process.execPath, [path.join(DIR, '..', 'scenarios.mjs'), path.join(SCENARIO_REPO, 'docs', 'architecture', 'scenarios.json'), MINI, SCENARIO_REPO, models], { encoding: 'utf8' });
  assert.equal(s.status, 0, s.stdout + s.stderr);
  writeFileSync(shop, JSON.stringify(shopModel()));
  const r = spawnSync(process.execPath, [path.join(DIR, 'build.mjs'), shop, mini, '--out', scratch], { cwd: DIR, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  server = await serve(scratch);
  base = server.base;
  browser = await launch();
  page = await browser.page();
  await page.viewport(1440, 900);
  phone = await browser.page();
  await phone.viewport(390, 844, true, 1);
});
after(async () => {
  if (browser) await browser.close();
  if (server) server.close();
  if (scratch) rmSync(scratch, { recursive: true, force: true });
});

// open loads the page at one address. A tab behind another tab draws no frame, so the tab comes to the front first.
async function open(hash = '#shop', p = page) {
  await p.send('Page.bringToFront');
  await p.go('about:blank');
  await p.go(base + hash);
  await p.wait("document.documentElement.dataset.ready === '1' && !document.getElementById('stage').hasAttribute('aria-busy')");
  p.log.length = 0;
}
const click = (sel, p = page) => p.eval(`document.querySelector(${JSON.stringify(sel)}).click()`);
// light lights one set through the highlight menu.
async function light(key, p = page) {
  if (await p.eval("document.getElementById('hl-menu').hidden")) await click('#hl-btn', p);
  await click('.hl-tabs button[data-tab="' + key.split(':')[0] + '"]', p);
  await click('#hl-opts [data-hl="' + key + '"]', p);
  if (!(await p.eval("document.getElementById('hl-menu').hidden"))) await click('#hl-btn', p);
}
// focusOn lights a set, waits for the view to rest, and starts the focus.
async function focusOn(key, p = page) {
  await light(key, p);
  await p.sleep(450);
  await click('#hl-focus', p);
}
const settle = (p = page) => p.sleep(500);

// STATE reads what the canvas shows. The boxes come in the order of the canvas, each with its rectangle on the screen.
const STATE = `(() => {
  const at = (el) => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
  const shown = (el) => { let o = 1; for (let n = el; n && n.nodeType === 1; n = n.parentElement) o *= +getComputedStyle(n).opacity; return getComputedStyle(el).visibility === 'hidden' ? 0 : o; };
  const [tx, ty, k] = document.getElementById('vp').getAttribute('transform').match(/-?[\\d.]+/g).map(Number);
  const stage = at(document.getElementById('stage')), panel = document.getElementById('panel'), btn = document.getElementById('hl-focus');
  const pr = at(panel), side = !panel.hidden && pr.w < stage.w - 2;
  return {
    ids: [...document.querySelectorAll('#boxes .box')].map((g) => g.dataset.id),
    boxes: Object.fromEntries([...document.querySelectorAll('#boxes .box')].map((g) => [g.dataset.id, at(g.querySelector('.bx'))])),
    mem: Math.min(1, ...[...document.querySelectorAll('#boxes .mem')].map(shown)),
    text: Math.min(99, ...[...document.querySelectorAll('#boxes .t-m')].map((t) => parseFloat(getComputedStyle(t).fontSize) * k)),
    opacity: Object.fromEntries([...document.querySelectorAll('#boxes .box')].map((g) => [g.dataset.id, shown(g)])),
    lines: [...document.querySelectorAll('#lines .e')].map((g) => +g.dataset.i),
    bands: [...document.querySelectorAll('#bands .band-r')].map((b) => ({ layer: +b.parentNode.getAttribute('class').slice(1), ...at(b) })),
    frames: document.querySelectorAll('#frames *').length,
    lod: document.getElementById('cv').getAttribute('class').match(/lod\\d/)[0], k, tx, ty,
    right: side ? pr.l : stage.r, stage,
    chip: document.getElementById('hl-chip').hidden ? null : document.getElementById('hl-what').textContent,
    control: !btn || document.getElementById('hl-chip').hidden || btn.hidden ? null : btn.textContent.trim(),
    panel: panel.hidden ? null : document.getElementById('p-name').textContent,
    sel: [...document.querySelectorAll('#boxes .box.sel')].map((g) => g.dataset.id).join(),
    hash: location.hash,
  };
})()`;
const state = (p = page) => p.eval(STATE);
const BACK = 'Back to the full diagram';
const ALL = shopModel().types.length;
const names = (m, lines) => lines.map((i) => m.edges[i].from + '>' + m.edges[i].to).sort();
// inWidth tells that the bands and the boxes lie in the part of the stage that the panel leaves free.
function inWidth(s, what) {
  for (const r of [...s.bands, ...Object.values(s.boxes)]) assert.ok(r.l >= s.stage.l - 0.5 && r.r <= s.right + 0.5, `${what}: from ${r.l} to ${r.r}, the stage ends at ${s.right}`);
}

test('S1, S3, S4: «Focus» draws only the lit types and the lit lines of a use case, by layer and then in flow order, with the members', { skip }, async () => {
  await open();
  await light('uc:Checkout');
  const full = await state();
  assert.equal(full.control, 'Focus');
  assert.equal(full.ids.length, ALL);
  await page.sleep(450);
  await click('#hl-focus');
  await settle();
  const s = await state();
  assert.deepEqual(s.ids, FLOW);
  assert.deepEqual(names(shopModel(), s.lines), FLOW_EDGES);
  assert.deepEqual(s.bands.map((b) => b.layer), [4, 3, 2, 1]);
  assert.equal(s.frames, 0);
  assert.equal(s.lod, 'lod2');
  assert.equal(s.mem, 1);
  assert.ok(s.text >= 8, 'a member is ' + s.text + ' pixels high');
  assert.equal(s.control, BACK);
  assert.equal(s.chip, full.chip);
  // The view starts at the top of the layout, under the chip.
  const chip = await page.eval("document.getElementById('hl-chip').getBoundingClientRect().bottom");
  assert.ok(s.bands[0].t >= chip && s.bands[0].t < chip + 40, 'the first band starts at ' + s.bands[0].t);
  inWidth(s, 'Checkout');
  assert.deepEqual(page.log.filter((l) => l.startsWith('exception')), []);
});

test('S4: a large use case fits the stage beside the open panel, at the level that shows the members', { skip }, async () => {
  await open();
  await focusOn('uc:BulkImport');
  await settle();
  const s = await state();
  assert.equal(s.panel, 'BulkImport');
  assert.ok(s.right < s.stage.r, 'the panel is not open');
  assert.equal(s.ids.length, 61);
  assert.equal(s.lod, 'lod2');
  inWidth(s, 'BulkImport');
  assert.ok(s.bands[1].b > s.stage.b, 'the band of 60 boxes has more rows than the stage shows');
});

test('S2: «Back to the full diagram» gives back the boxes, the view and the highlight', { skip }, async () => {
  await open();
  await light('uc:Checkout');
  await page.eval("document.getElementById('zin').click()");
  await settle();
  const before = await state();
  await click('#hl-focus');
  await settle();
  // A pan and a zoom in the focus do not change the view of the full diagram.
  await click('#zin');
  await settle();
  await click('#hl-focus');
  await settle();
  const after = await state();
  for (const key of Object.keys(before)) assert.deepEqual(after[key], before[key], key);
  assert.equal(before.control, 'Focus');
});

test('S8: the address does not tell the focus', { skip }, async () => {
  await open();
  await light('uc:Checkout');
  const hash = (await state()).hash;
  await page.sleep(450);
  await click('#hl-focus');
  assert.equal((await state()).hash, hash);
});

test('S8: a type of the focus is chosen by a click, the panel and the search, with the fades among the boxes of the focus', { skip }, async () => {
  await open();
  await focusOn('uc:Checkout');
  await settle();
  const at = (await state()).boxes.SqlOrders;
  await page.click(at.l + at.w / 2, at.t + 20);
  await settle();
  let s = await state();
  assert.equal(s.sel, 'SqlOrders');
  assert.deepEqual(s.ids, FLOW);
  assert.equal(s.panel, 'SqlOrders');
  assert.equal(s.hash, '#shop-SqlOrders');
  assert.equal(s.opacity.OrderPort, 1);
  for (const id of ['Server', 'Audit', 'Amount']) assert.ok(s.opacity[id] < 0.6 && s.opacity[id] >= 0.35, id + ' has the opacity ' + s.opacity[id]);
  await click('#p-body .rels [data-go="OrderPort"]');
  await settle();
  await click('#p-body .rels [data-go="Checkout"]');
  await settle();
  s = await state();
  assert.deepEqual([s.sel, s.control, s.ids.length], ['Checkout', BACK, FLOW.length]);
  assert.ok(s.boxes.Checkout.t >= s.stage.t && s.boxes.Checkout.b <= s.stage.b, 'Checkout is out of the stage');
  // The four lit lines of Checkout show, also the one that only the choice draws on the full diagram. Each one has its label.
  assert.equal(await page.eval("document.querySelectorAll('#lines .e.on').length"), 4);
  assert.equal(await page.eval("document.querySelectorAll('#others .e').length"), 0);
  assert.equal(await page.eval("document.querySelectorAll('#labels .lb').length"), 4);
  await page.eval("(() => { const q = document.getElementById('q'); q.focus(); q.value = 'Amount'; q.dispatchEvent(new Event('input')); })()");
  await page.key('Enter', 'Enter', 13);
  await settle();
  s = await state();
  assert.deepEqual([s.sel, s.control, s.ids.length], ['Amount', BACK, FLOW.length]);
  // The line from Amount to Zone is not lit, so the focus does not draw it, and Zone fades with the rest.
  assert.equal(s.opacity.OrderPort, 1);
  assert.ok(s.opacity.Zone < 0.6, 'Zone has the opacity ' + s.opacity.Zone);
  // Clearing the choice shows the flow again, in the focus.
  await click('#p-close');
  await settle();
  s = await state();
  assert.deepEqual([s.sel, s.panel, s.control, s.ids.length], ['', 'Checkout', BACK, FLOW.length]);
  assert.deepEqual(page.log.filter((l) => l.startsWith('exception')), []);
});

test('S8: a type that is not in the focus leaves it: from the panel, the search and a link, with the highlight still on', { skip }, async () => {
  const ways = {
    panel: async () => { await click('#p-body [data-go="Zone"]'); await settle(); await click('#p-body .rels [data-go="Extra"]'); },
    search: async () => { await page.eval("(() => { const q = document.getElementById('q'); q.focus(); q.value = 'Extra'; q.dispatchEvent(new Event('input')); })()"); await page.key('Enter', 'Enter', 13); },
    link: () => page.eval("location.hash = '#shop-Extra'"),
  };
  for (const [way, go] of Object.entries(ways)) {
    await open();
    await focusOn('uc:Checkout');
    await settle();
    await go();
    await settle();
    const s = await state();
    assert.deepEqual([s.sel, s.ids.length, s.control], ['Extra', ALL, 'Focus'], way);
    assert.match(s.chip, /^Flow of Checkout/, way);
    assert.ok(s.boxes.Extra.l >= s.stage.l && s.boxes.Extra.r <= s.right && s.boxes.Extra.t >= s.stage.t && s.boxes.Extra.b <= s.stage.b, way + ': Extra is out of the stage');
  }
});

test('S8: a new highlight draws the focus of the new set, and clearing the highlight leaves the focus', { skip }, async () => {
  await open();
  await light('uc:Checkout');
  await settle();
  const before = await state();
  await click('#hl-focus');
  await light('l:3');
  await settle();
  let s = await state();
  assert.deepEqual(s.ids, ['OrderController', 'SqlOrders']);
  assert.equal(s.control, BACK);
  // The layer set has no panel, so the focus takes the width that the panel leaves.
  assert.equal(s.panel, null);
  inWidth(s, 'layer 3');
  assert.ok(s.bands[0].w > before.right - before.stage.l, 'the band is ' + s.bands[0].w + ' wide');
  await click('#hl-clear');
  await settle();
  s = await state();
  assert.deepEqual([s.ids.length, s.control, s.chip], [ALL, null, null]);
  assert.deepEqual([s.k, s.tx, s.ty], [before.k, before.tx, before.ty]);
});

test('S8: another repository leaves the focus', { skip }, async () => {
  await open();
  await focusOn('uc:Checkout');
  await click('#repo button[data-r="mini"]');
  await page.wait("document.documentElement.dataset.repo === 'mini'");
  await settle();
  const s = await state();
  assert.equal(s.ids.length, 18);
  assert.equal(s.control, null);
  assert.equal(await page.eval("document.querySelector('#dens button').disabled"), false);
});

test('S5: the focus works for a view, a stereotype, a layer and a pattern, in layer order and then in name order', { skip }, async () => {
  const sets = {
    'v:classes-shop': [['Extra', 'Amount', 'Lonely', 'Zone'], ['Amount>Zone', 'Extra>Zone']],
    'st:use case': [['BulkImport', 'Checkout'], []],
    'l:2': [['Audit', 'BulkImport', 'Checkout', 'Extra', 'OrderPort'], ['Checkout>Audit', 'Checkout>OrderPort']],
    'p:Decorator': [['Audit', 'Checkout'], ['Checkout>Audit']],
  };
  for (const [key, [ids, lines]] of Object.entries(sets)) {
    await open();
    await focusOn(key);
    await settle();
    const s = await state();
    assert.deepEqual([s.ids, names(shopModel(), s.lines), s.lod], [ids, lines, 'lod2'], key);
    inWidth(s, key);
  }
});

test('S5: a scenario has the control too, and its focus draws the types that it names, with its marks', { skip }, async () => {
  await open('#mini~square-rules');
  const full = await state();
  assert.equal(full.control, 'Focus');
  await settle();
  const before = await state();
  await click('#hl-focus');
  await settle();
  const s = await state();
  // WebServer sits in the edited file. Rules and BaseRules are the extension points, and SquareRules is new.
  assert.deepEqual(s.ids, ['WebServer', 'BaseRules', 'Rules', 'SquareRules']);
  assert.equal(s.lines.length, 2);
  assert.equal(s.control, BACK);
  assert.deepEqual(Object.values(s.opacity), [1, 1, 1, 1]);
  inWidth(s, 'square-rules');
  const marks = `(() => { const b = (id) => document.querySelector('#boxes [data-id="' + id + '"]'), sw = (id) => parseFloat(getComputedStyle(b(id).querySelector('.bx')).strokeWidth);
    return { edited: !!b('WebServer').querySelector('.mk'), point: sw('Rules') > sw('WebServer') + 1, added: getComputedStyle(b('SquareRules').querySelector('.bx')).strokeDasharray !== 'none' }; })()`;
  assert.deepEqual(await page.eval(marks), { edited: true, point: true, added: true });
  await click('#hl-focus');
  await settle();
  assert.deepEqual(await state(), before);
  // With a highlight and a scenario, the highlight is the set, and the marks of the scenario stay.
  await focusOn('l:1');
  await settle();
  const both = await state();
  assert.deepEqual(both.ids, ['BaseRules', 'Color', 'Engine', 'LinesRules', 'MoveHistory', 'Outcome', 'Phase', 'Rules', 'SquareRules']);
  // A faded group says that the scenario leaves it unchanged. In the focus each box is in the set, so no box fades.
  assert.equal(Math.min(...Object.values(both.opacity)), 1);
  assert.equal(await page.eval("(() => { const sw = (id) => parseFloat(getComputedStyle(document.querySelector('#boxes [data-id=\"' + id + '\"] .bx')).strokeWidth); return sw('Rules') > sw('Color') + 1; })()"), true);
});

test('S8: another scenario and «No scenario» leave the focus', { skip }, async () => {
  const pick = async (id) => {
    await page.eval(`(() => { const s = document.getElementById('sc'); s.value = '${id}'; s.dispatchEvent(new Event('change')); })()`);
    await page.wait(`document.documentElement.dataset.scenario === '${id}'`);
    await settle();
  };
  await open('#mini~square-rules');
  await click('#hl-focus');
  await pick('file-store');
  let s = await state();
  assert.deepEqual([s.ids.length, s.control], [19, 'Focus']);
  await click('#hl-focus');
  assert.equal((await state()).control, BACK);
  await pick('');
  s = await state();
  assert.deepEqual([s.ids.length, s.control], [18, null]);
});

test('S8: «Fit» and the zoom buttons act on the focus, and the density is disabled while the focus is on', { skip }, async () => {
  await open();
  await focusOn('uc:BulkImport');
  await settle();
  const start = await state();
  await click('#zin');
  await settle();
  const near = await state();
  assert.ok(Math.abs(near.k / start.k - 1.4) < 0.01, `the zoom went from ${start.k} to ${near.k}`);
  await click('#fit');
  await settle();
  const fit = await state();
  for (const b of fit.bands) assert.ok(b.l >= fit.stage.l && b.r <= fit.right && b.t >= fit.stage.t && b.b <= fit.stage.b, '«Fit» leaves a part of the focus out');
  assert.equal(fit.ids.length, 61);
  const dens = "[...document.querySelectorAll('#dens button')].map((b) => [b.disabled, b.getAttribute('aria-checked')])";
  assert.deepEqual(await page.eval(dens), [[true, 'true'], [true, 'false']]);
  await click('#hl-focus');
  assert.deepEqual(await page.eval(dens), [[false, 'true'], [false, 'false']]);
});

test('S8: a change of the stage width wraps the rows again, for the window and for the side panel', { skip }, async () => {
  await open();
  await focusOn('uc:BulkImport');
  await settle();
  const perRow = (s) => new Set(Object.values(s.boxes).map((b) => Math.round(b.t))).size;
  const withPanel = await state();
  await click('#p-close');
  await settle();
  const alone = await state();
  assert.equal(alone.panel, null);
  assert.ok(perRow(alone) < perRow(withPanel), `${perRow(withPanel)} rows with the panel, ${perRow(alone)} with no panel`);
  inWidth(alone, 'no panel');
  assert.ok(alone.bands[0].w > withPanel.bands[0].w);
  // A choice opens the panel again. The chosen box keeps its height on the screen, so it does not jump away from the pointer.
  const at = alone.boxes.Item01;
  await page.click(at.l + at.w / 2, at.t + 20);
  await settle();
  const chosen = await state();
  assert.equal(chosen.sel, 'Item01');
  inWidth(chosen, 'a chosen box');
  assert.ok(Math.abs(chosen.boxes.Item01.t - at.t) < 2, `the box went from ${at.t} to ${chosen.boxes.Item01.t}`);
  try {
    await page.viewport(1000, 900);
    await settle();
    const small = await state();
    assert.equal(small.ids.length, 61);
    assert.equal(small.sel, 'Item01');
    assert.equal(small.lod, 'lod2');
    inWidth(small, 'a window of 1000 pixels');
  } finally {
    await page.viewport(1440, 900);
  }
});

test('S8: a higher window shows the label of each band that it uncovers, with no pan', { skip }, async () => {
  const tags = "[...document.querySelectorAll('#tags .tag')].filter((t) => !t.hidden).length";
  try {
    await page.viewport(1440, 450);
    await open();
    await focusOn('uc:Checkout');
    await settle();
    assert.ok(await page.eval(tags) < 4);
    await page.viewport(1440, 2000);
    await settle();
    assert.equal(await page.eval(tags), 4);
  } finally {
    await page.viewport(1440, 900);
  }
});

test('S9: the image of a scenario never shows the focus control, and it shows the full diagram also when the focus was on', { skip }, async () => {
  const shown = "document.getElementById('hl-focus').getClientRects().length";
  await open('#mini~square-rules');
  assert.equal(await page.eval(shown), 1);
  const want = await page.eval('window.exportScenario()');
  assert.equal(await page.eval(shown), 0);
  const full = await state();
  await open('#mini~square-rules');
  await click('#hl-focus');
  assert.deepEqual(await page.eval('window.exportScenario()'), want);
  const s = await state();
  assert.deepEqual([s.ids, s.k, s.tx, s.ty], [full.ids, full.k, full.tx, full.ty]);
});

test('S10: the control works with the keyboard, keeps the focus ring, and says what it did', { skip }, async () => {
  await open();
  await light('uc:Checkout');
  await page.eval("document.getElementById('hl-clear').focus()");
  await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: 8 });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: 8 });
  const active = "(() => { const a = document.activeElement, c = getComputedStyle(a); return [a.id, c.outlineStyle, parseFloat(c.outlineWidth)]; })()";
  assert.deepEqual(await page.eval(active), ['hl-focus', 'solid', 2]);
  await page.key('Enter', 'Enter', 13, '\r');
  await settle();
  assert.equal((await state()).control, BACK);
  assert.equal(await page.eval("document.getElementById('status').textContent"), 'Focus on 8 types: Flow of Checkout · computed.');
  assert.deepEqual(await page.eval(active), ['hl-focus', 'solid', 2]);
  await page.key('Enter', 'Enter', 13, '\r');
  await settle();
  assert.equal((await state()).control, 'Focus');
  assert.equal(await page.eval("document.getElementById('status').textContent"), 'Full diagram shown.');
});

test('S10: the Tab key reaches the control before the boxes of the diagram', { skip }, async () => {
  await open();
  await light('uc:Checkout');
  await page.eval("document.getElementById('hl-btn').focus()");
  let presses = 0;
  while (presses < 10 && await page.eval('document.activeElement.id') !== 'hl-focus') { await page.key('Tab', 'Tab', 9); presses++; }
  assert.equal(await page.eval('document.activeElement.id'), 'hl-focus', `not reached after ${presses} presses`);
});

test('S2: on the way back, a type chosen in the focus and a set lit in the focus come into view', { skip }, async () => {
  const onScreen = (s, id) => { const r = s.boxes[id]; return r.r > s.stage.l && r.l < s.right && r.b > s.stage.t && r.t < s.stage.b; };
  // The view before the focus shows Server in layer 4 at a near zoom, so layer 1 lies off the screen.
  const nearServer = async () => {
    await open('#shop-Server');
    await page.eval("document.getElementById('p-close').click()");
    await settle();
  };
  await nearServer();
  await focusOn('uc:Checkout');
  await click('#p-body [data-go="Amount"]');
  await settle();
  assert.equal((await state()).sel, 'Amount');
  await click('#hl-focus');
  await settle();
  const chosen = await state();
  assert.equal(chosen.control, 'Focus');
  assert.equal(chosen.sel, 'Amount');
  assert.ok(onScreen(chosen, 'Amount'), JSON.stringify(chosen.boxes.Amount));
  await nearServer();
  await focusOn('l:4');
  await light('v:classes-shop');
  await click('#hl-focus');
  await settle();
  const lit = await state();
  assert.ok(['Extra', 'Zone', 'Amount', 'Lonely'].some((id) => onScreen(lit, id)), 'no lit box is on the screen');
});

test('S4, S10 phone: the control has a target of 44 pixels and lies on the screen, and the focus fits the width', { skip }, async () => {
  const targets = "[...document.querySelectorAll('#hl-chip .btn')].map((b) => { const r = b.getBoundingClientRect(); return { l: r.left, r: r.right, w: r.width, h: r.height, cut: b.scrollWidth > b.clientWidth }; })";
  const check = async (what) => {
    for (const b of await phone.eval(targets)) {
      assert.ok(b.h >= 44 && b.w >= 44, `${what}: a target of ${b.w} by ${b.h}`);
      assert.ok(b.l >= 0 && b.r <= 390 && !b.cut, `${what}: the button goes from ${b.l} to ${b.r}`);
    }
  };
  await open('#shop', phone);
  await light('uc:BulkImport', phone);
  await phone.sleep(450);
  await check('full diagram');
  await click('#hl-focus', phone);
  await settle(phone);
  await check('focus');
  const s = await state(phone);
  assert.equal(s.ids.length, 61);
  assert.equal(s.lod, 'lod2');
  assert.equal(s.control, BACK);
  inWidth(s, 'phone');
  await open('#mini~square-rules', phone);
  assert.equal((await state(phone)).control, 'Focus');
});

test('S9: the «Lines» menu works in the focus, and the full diagram keeps its curves for other uses', { skip }, async () => {
  await open();
  await focusOn('uc:Checkout');
  const shown = "[...document.querySelectorAll('#lines .e')].filter((g) => g.getClientRects().length).length";
  assert.equal(await page.eval(shown), 7);
  await click('.kinds input[data-k="o"]');
  assert.equal(await page.eval(shown), 5);
  await click('.kinds input[data-k="o"]');
  await click('#hl-focus');
  await click('#p-body [data-go="Checkout"]');
  await settle();
  // On the full diagram, the other uses of a chosen class are curves beside the routed lines.
  assert.equal(await page.eval("document.querySelectorAll('#others .e').length"), 1);
  assert.equal(await page.eval("document.querySelectorAll('#lines .e.o').length"), 0);
});
