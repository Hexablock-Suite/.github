// frames.test.mjs checks the frames, the marks of a scenario and the legend of the built page in a headless Chromium.
// The build needs no browser, so these tests skip on a machine with no Chromium.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { softFills } from '../../gen.mjs';
import { edge, type, withoutPlanned } from '../../test/tiny-model.mjs';
import { findChrome, launch, serve } from '../cdp.mjs';

const DIR = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const MINI = path.join(DIR, '..', 'fixtures', 'mini.model.json');
const SCENARIO_REPO = path.join(DIR, '..', 'fixtures', 'mini-repo');
const SCENARIOS = path.join(SCENARIO_REPO, 'docs', 'architecture', 'scenarios.json');
const skip = findChrome() ? false : 'no Chromium on this machine';
const model = (repo, types, edges = [], extra = {}) => ({ repo, head: '0000000', parts: [{ id: 'core', title: 'Core' }], types, edges, ...extra });

// nestedModel has one folder in each layer. The folders of the layers 1 and 2 have 54 types in three views, so their view frames are zones.
// Each other folder has 14 types in two views, so it has two plain view frames.
function nestedModel() {
  const types = [];
  for (const layer of [4, 3, 2, 1]) {
    const views = layer <= 2 ? 3 : 2;
    for (let i = 0; i < (layer <= 2 ? 54 : 14); i++) types.push(type(`L${layer}T${i}`, { layer, file: `src/layer${layer}/folder/t${i}.ts`, views: [`view-${layer}-${i % views}`] }));
  }
  return model('nested', types);
}
// wholeModel has one composition. It has no planned mark. Order has a file and no line, as a confirmed type has.
const wholeModel = (repo, extra) => model(repo, [type('Order', { line: null }), type('Line')], [edge('Order', 'Line', 'composition', 'lines 1..*', { pattern: 'Composite' })], extra);
const later = { vis: '+', name: 'later', typeParams: [], params: [], ret: 'void', abstract: false, static: false, planned: true, sprint: 'Sprint 3' };

let scratch, server, browser, page;
before(async () => {
  if (skip) return;
  scratch = mkdtempSync(path.join(tmpdir(), 'drawio-clases-frames-test-'));
  const models = path.join(scratch, 'models');
  mkdirSync(models);
  const mini = path.join(models, 'mini.model.json');
  copyFileSync(MINI, mini);
  const s = spawnSync(process.execPath, [path.join(DIR, '..', 'scenarios.mjs'), SCENARIOS, MINI, SCENARIO_REPO, models], { encoding: 'utf8' });
  assert.equal(s.status, 0, s.stdout + s.stderr);
  const more = [
    nestedModel(),
    { ...withoutPlanned(JSON.parse(readFileSync(MINI, 'utf8'))), repo: 'clean' },
    wholeModel('whole'),
    wholeModel('rooted', { aggregates: [{ root: 'Order', title: 'Aggregate · Order', members: ['Line'] }] }),
    model('member', [type('Order', { ops: [later] })]),
  ].map((m) => {
    const file = path.join(models, `${m.repo}.model.json`);
    writeFileSync(file, JSON.stringify(m));
    return file;
  });
  // The scenario of the nested model leaves a folder with two zones and a folder with two plain view frames unchanged.
  const still = { id: 'still', title: 'Still', source: 'docs/still.md', edits: [], adds: [], extensionPoints: ['L2T0'], unchanged: ['L1T0', 'L3T0'] };
  writeFileSync(path.join(models, 'nested.scenarios.json'), JSON.stringify({ scenarios: [still] }));
  const r = spawnSync(process.execPath, [path.join(DIR, 'build.mjs'), mini, ...more, '--out', scratch], { cwd: DIR, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  // The page reads its data files with fetch, and Chromium allows no fetch from a file URL.
  server = await serve(scratch);
  browser = await launch();
  page = await browser.page();
  await page.viewport(1200, 800);
});
after(async () => {
  if (browser) await browser.close();
  if (server) server.close();
  if (scratch) rmSync(scratch, { recursive: true, force: true });
});

// open loads one repository, with an optional scenario, and turns the fades off, so a style has its end value at once.
async function open(key, scenario = '') {
  await page.go('about:blank');
  await page.go(server.base + '#' + key + (scenario && '~' + scenario));
  await page.wait(`document.documentElement.dataset.ready === '1' && document.documentElement.dataset.repo === '${key}' && document.documentElement.dataset.scenario === '${scenario}'`);
  await page.eval("(() => { const s = document.createElement('style'); s.textContent = '* { transition: none !important; }'; document.head.append(s); })()");
  await page.sleep(400);
}

// FRAMES reads each frame, each far label plate and each title plate, with the layer, the paint and the opacity that a reader sees.
// It sets each zoom level on the canvas by its class, and puts the class of the canvas back at the end.
const FRAMES = `(() => {
  const cv = document.getElementById('cv'), was = cv.getAttribute('class'), out = [];
  const opacity = (el) => { let o = 1; for (let n = el; n && n.nodeType === 1; n = n.parentElement) o *= +getComputedStyle(n).opacity; return o; };
  // A canvas gives the bytes of any CSS color.
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const hex = (color) => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = color; ctx.fillRect(0, 0, 1, 1); return [...ctx.getImageData(0, 0, 1, 1).data]; };
  for (const lod of ['lod0', 'lod1', 'lod2']) {
    cv.classList.remove('lod0', 'lod1', 'lod2');
    cv.classList.add(lod);
    for (const el of document.querySelectorAll('#frames rect, #titles .zl-p, #titles .ttl rect')) {
      const cs = getComputedStyle(el), shown = cs.visibility !== 'hidden' && cs.display !== 'none';
      out.push({ lod, cls: el.getAttribute('class') || 'plate', layer: +/L(\\d)/.exec(el.closest('[class*="L"]').getAttribute('class'))[1],
        zone: !!el.closest('.zv'), stroke: cs.stroke, dash: cs.strokeDasharray, fill: hex(cs.fill), opacity: shown ? opacity(el) : null });
    }
  }
  cv.setAttribute('class', was);
  return out;
})()`;
const bytes = (color) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
const close = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= 2);

test('S1: no frame of the page has a border or a dash, and each one is the soft fill of its layer at every zoom level', { skip }, async () => {
  await open('nested');
  const all = await page.eval(FRAMES);
  for (const f of all) assert.deepEqual([f.stroke, f.dash], ['none', 'none'], JSON.stringify(f));
  const frames = all.filter((f) => /fr-/.test(f.cls));
  for (const kind of ['fr-g', 'fr-v', 'fr-z']) {
    for (const lod of ['lod0', 'lod1', 'lod2']) assert.ok(frames.some((f) => f.cls.includes(kind) && f.lod === lod), `${kind} at ${lod}`);
  }
  for (const f of frames) {
    const want = softFills(f.layer)[f.cls.includes('fr-g') ? 'group' : 'frame'];
    assert.ok(close(f.fill.slice(0, 3), bytes(want)) && f.fill[3] === 255, `${JSON.stringify(f)}, expected ${want}`);
    assert.equal(f.opacity, 1, JSON.stringify(f));
  }
});

test('previous behavior: a click on a folder zooms to it, the keyboard focus shows on its label, and a scenario fades the folders of its unchanged types', { skip }, async () => {
  await open('nested');
  const scale = async () => +/scale\(([\d.]+)\)/.exec(await page.eval("document.getElementById('vp').getAttribute('transform')"))[1];
  const before = await scale();
  assert.equal(await page.eval("getComputedStyle(document.querySelector('#frames .fr-g')).cursor"), 'zoom-in');
  // The point sits at the right end of the label room of the folder, so no box and no zone lies under it.
  const [x, y] = await page.eval("(() => { const r = [...document.querySelectorAll('#frames .fr-g')].pop().getBoundingClientRect(); return [r.right - 3, r.top + 3]; })()");
  assert.equal(await page.eval(`document.elementFromPoint(${x}, ${y}).getAttribute('class')`), 'L1 fr-g');
  await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
  await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  await page.sleep(700);
  assert.ok(await scale() > before * 1.12, `the scale went from ${before} to ${await scale()}`);
  await open('nested');
  await page.key('Tab', 'Tab', 9);
  const ring = await page.eval("(() => { const f = document.querySelector('#titles .fold'); f.focus(); const cs = getComputedStyle(f.querySelector('.zl-p')); return [cs.stroke, cs.strokeWidth]; })()");
  assert.deepEqual(ring, ['rgb(176, 58, 36)', '2px']);
  await open('mini', 'square-rules');
  const dim = (await page.eval(FRAMES)).filter((f) => f.cls.includes('sc-dim'));
  assert.ok(dim.length > 0);
  for (const f of dim) assert.ok(f.opacity < 1, JSON.stringify(f));
});

test('a scenario fades each view frame of an unchanged folder with the folder, and no frame of another folder', { skip }, async () => {
  await open('nested', 'still');
  const frames = (await page.eval(FRAMES)).filter((f) => f.opacity !== null);
  for (const f of frames) {
    const unchanged = f.layer === 1 || f.layer === 3;
    assert.equal(f.opacity < 1, unchanged, JSON.stringify(f));
  }
  for (const layer of [1, 3]) assert.ok(frames.some((f) => f.layer === layer && f.cls.includes('fr-v')), `a view frame in layer ${layer}`);
});

test('S1: the quiet text of each far label keeps 6:1 or more on its plate', { skip }, async () => {
  await open('nested');
  const pairs = await page.eval(`(() => {
    const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const rgb = (el) => { ctx.fillStyle = getComputedStyle(el).fill; ctx.fillRect(0, 0, 1, 1); return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3); };
    return [...document.querySelectorAll('#titles .zl')].map((g) => [rgb(g.querySelector('.zl-p')), rgb(g.querySelector('.zl-c')), g.parentNode.getAttribute('class')]);
  })()`);
  const luminance = (c) => c.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  assert.ok(pairs.some(([, , cls]) => cls.includes('zv')));
  for (const [plate, text, cls] of pairs) {
    const ratio = (luminance(plate) + 0.05) / (luminance(text) + 0.05);
    assert.ok(ratio >= 6, `${cls}: ${ratio.toFixed(2)}:1`);
  }
});

// legend gives the text of each row of the legend.
const legend = () => page.eval("[...document.querySelectorAll('#legend-list li')].map((li) => li.lastChild.textContent)");

test('S5: the legend speaks of planned marks only when the model has one', { skip }, async () => {
  await open('clean');
  assert.deepEqual((await legend()).filter((t) => /planned/i.test(t)), []);
  await open('mini');
  const rows = (await legend()).filter((t) => /planned/i.test(t));
  assert.equal(rows.length, 2);
  assert.equal(rows[0], 'Planned class. Dashed border and the mark «Sprint 3» or «planned». A planned member has the same mark.');
  assert.match(rows[1], /^The «planned» zone of a part\./);
  // A model with a planned member and no planned class has no dashed box and no planned zone.
  await open('member');
  assert.deepEqual((await legend()).filter((t) => /planned|Sprint/i.test(t)), ['Planned member. It has the mark «Sprint 3».']);
});

test('S6: the legend puts the diamond at the root of the aggregate only when the model has aggregates', { skip }, async () => {
  const composition = async () => (await legend()).filter((t) => t.startsWith('Composition.'));
  await open('whole');
  assert.deepEqual(await composition(), ['Composition. Filled diamond at the whole. The label gives the role and the multiplicity.']);
  assert.equal(/aggregate/i.test((await legend()).join(' ')), false);
  await open('rooted');
  assert.deepEqual(await composition(), ['Composition. Filled diamond at the root of the aggregate. The label gives the role and the multiplicity.']);
});

test('A1: a type with a file and no line, as a confirmed type has, links to the file with no line number', { skip }, async () => {
  const link = () => page.eval("(() => { const a = document.querySelector('#p-body .src'); return [a.textContent, a.getAttribute('href')]; })()");
  await page.go('about:blank');
  await page.go(server.base + '#whole-Order');
  await page.wait("!document.getElementById('panel').hidden");
  assert.deepEqual(await link(), ['View Order.ts on GitHub', 'https://github.com/Hexablock-Suite/whole/blob/0000000/src/domain/Order.ts']);
  // A type that the generator reads keeps its line.
  await page.go('about:blank');
  await page.go(server.base + '#whole-Line');
  await page.wait("!document.getElementById('panel').hidden");
  assert.deepEqual(await link(), ['View Line.ts on GitHub, line 7', 'https://github.com/Hexablock-Suite/whole/blob/0000000/src/domain/Line.ts#L7']);
});

test('A2: an added box has a solid border in the focal color and the mark «new», and its line keeps the style of its kind', { skip }, async () => {
  const look = (id) => page.eval(`(() => {
    const g = document.querySelector('#boxes [data-id="${id}"]'), cs = getComputedStyle(g.querySelector('.bx')), mk = g.querySelector('.mk');
    const r = (el) => { const b = el.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; };
    const box = r(g.querySelector('.bx')), plate = mk && r(mk.querySelector('rect'));
    return { stroke: cs.stroke, dash: cs.strokeDasharray, mark: mk && mk.textContent, fill: mk && getComputedStyle(mk.querySelector('rect')).fill,
      onEdge: mk && plate[1] < box[3] && plate[3] > box[3] && plate[0] >= box[0] && plate[2] <= box[2] };
  })()`);
  const lineDash = () => page.eval("[...document.querySelectorAll('#lines .sc-add .ln')].map((el) => getComputedStyle(el).strokeDasharray)");
  const focal = 'rgb(176, 58, 36)';
  // SquareRules extends BaseRules, and FileStore implements a port.
  for (const [scenario, id, dashed] of [['square-rules', 'SquareRules', false], ['file-store', 'FileStore', true]]) {
    await open('mini', scenario);
    for (const lod of ['lod0', 'lod1', 'lod2']) {
      await page.eval(`(() => { const c = document.getElementById('cv').classList; c.remove('lod0', 'lod1', 'lod2'); c.add('${lod}'); })()`);
      assert.deepEqual(await look(id), { stroke: focal, dash: 'none', mark: 'new', fill: focal, onEdge: true }, `${id} at ${lod}`);
      assert.deepEqual((await lineDash()).map((d) => d !== 'none'), [dashed], `${id} at ${lod}`);
    }
    assert.deepEqual(await look('WebServer').then((b) => [b.mark, b.dash]), ['edited', 'none']);
    const row = (await legend()).filter((t) => t.startsWith('Box that the scenario adds.'));
    assert.deepEqual(row, ['Box that the scenario adds. Solid border in the accent color and the mark new, with its line to the type that it implements or extends.']);
  }
});

test('S3: the type parameter box of the page stays dashed', { skip }, async () => {
  await open('mini');
  const dashes = await page.eval("[...document.querySelectorAll('#boxes .tp')].map((el) => getComputedStyle(el).strokeDasharray)");
  assert.ok(dashes.length > 0);
  for (const d of dashes) assert.notEqual(d, 'none');
});
