// sheet.test.mjs checks the export of a scenario whose map is too wide to read in one window (Hexablock-Suite/.github#12 and #18).
// The page hides the class names under the zoom 0.44, and the fit zoom of the whole map is far under it.
// So export.mjs draws each group that the scenario names at a zoom where the names read, and joins the pictures into one sheet.
// These tests need a headless Chromium, so they skip on a machine with no Chromium.
// Each test keeps its files in a fresh system temp directory.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findChrome, launch, serve } from '../cdp.mjs';
import { COMPOSE, INSPECT } from '../export.mjs';

const DIR = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const MINI = path.join(DIR, '..', 'fixtures', 'mini.model.json');
const SCENARIO_REPO = path.join(DIR, '..', 'fixtures', 'mini-repo');
const SCENARIOS = path.join(SCENARIO_REPO, 'docs', 'architecture', 'scenarios.json');
const skip = findChrome() ? false : 'no Chromium on this machine';

// widened gives the mini model with 14 folders of 3 classes in each layer.
// Its canvas is wide: the fit zoom of the scenario `square-rules` stays under 0.5 in a window twice the first size.
function widened() {
  const model = JSON.parse(readFileSync(MINI, 'utf8'));
  for (const layer of [4, 3, 2, 1]) {
    for (let p = 0; p < 14; p++) {
      const part = `filler-${layer}-${p}`;
      model.parts.push({ id: part, title: part });
      for (let i = 0; i < 3; i++) {
        const id = `Filler${layer}x${p}x${i}`;
        model.types.push({
          id, name: id, kind: 'class', abstract: false, status: 'code', sprint: null, stereotypes: [], layer, part,
          file: `src/filler/${id}.ts`, line: 1, typeParams: [], attrs: [], ops: [], values: [], alias: null, views: [], requirement: null,
        });
      }
    }
  }
  return model;
}

let scratch, site, server, browser, page, base;
before(async () => {
  if (skip) return;
  scratch = mkdtempSync(path.join(tmpdir(), 'drawio-clases-sheet-test-'));
  const models = path.join(scratch, 'models');
  mkdirSync(models);
  const wide = path.join(models, 'mini.model.json');
  writeFileSync(wide, JSON.stringify(widened()));
  const s = spawnSync(process.execPath, [path.join(DIR, '..', 'scenarios.mjs'), SCENARIOS, wide, SCENARIO_REPO, models], { encoding: 'utf8' });
  assert.equal(s.status, 0, s.stdout + s.stderr);
  site = path.join(scratch, 'site');
  const b = spawnSync(process.execPath, [path.join(DIR, 'build.mjs'), wide, '--out', site], { cwd: DIR, encoding: 'utf8' });
  assert.equal(b.status, 0, b.stderr);
  server = await serve(site);
  base = server.base;
  browser = await launch();
  page = await browser.page();
  await page.viewport(2880, 1800, false, 1);
});
after(async () => {
  if (browser) await browser.close();
  if (server) server.close();
  if (scratch) rmSync(scratch, { recursive: true, force: true });
});

// open loads one scenario and waits for its boxes.
async function open(id) {
  await page.go('about:blank');
  await page.go(`${base}#mini~${id}`);
  await page.wait("document.documentElement.dataset.ready === '1' && !document.getElementById('stage').hasAttribute('aria-busy')", 60000);
}

test('#12: at the fit zoom of a wide map the page hides the names of the boxes of the scenario, and a view of one group at the zoom 0.5 shows each name at 8 pixels or more', { skip }, async () => {
  await open('square-rules');
  const fit = await page.eval('window.exportScenario()');
  assert.ok(fit.k < 0.44, `the fit zoom ${fit.k} is under the zoom where the page shows names`);
  const hidden = await page.eval('window.exportNames()');
  assert.deepEqual(hidden.map((n) => n.id).sort(), ['BaseRules', 'Rules', 'SquareRules', 'WebServer']);
  assert.ok(hidden.every((n) => !n.shown), JSON.stringify(hidden));
  const regions = await page.eval('window.exportRegions()');
  assert.ok(regions.length >= 3, JSON.stringify(regions));
  // The regions go from layer 4 down to layer 1, and every region has a size.
  assert.deepEqual(regions.map((r) => r.layer), [...regions.map((r) => r.layer)].sort((a, b) => b - a));
  for (const r of regions) assert.ok(r.w > 0 && r.h > 0 && /^Layer \d · /.test(r.label), JSON.stringify(r));
  for (const r of regions) {
    const box = await page.eval(`window.exportView(${JSON.stringify(r)}, 0.5)`);
    assert.ok(Math.abs(box.w - r.w * 0.5) < 1 && Math.abs(box.h - r.h * 0.5) < 1, JSON.stringify(box));
    await page.sleep(500);
    const names = await page.eval('window.exportNames()');
    const inside = names.filter((n) => n.inView);
    assert.ok(inside.length >= 1, JSON.stringify(r));
    for (const n of inside) assert.ok(n.shown && n.px >= 8, JSON.stringify(n));
  }
});

// difference decodes two PNG files in the browser and counts the pixels that differ and the largest difference of one channel.
async function difference(a, b) {
  const checker = await browser.page();
  return checker.eval(`(async (a, b) => {
    const load = (data) => new Promise((done, fail) => {
      const img = new Image();
      img.onload = () => done(img);
      img.onerror = () => fail(new Error('a picture did not decode'));
      img.src = 'data:image/png;base64,' + data;
    });
    const pixels = (img) => {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(img, 0, 0);
      return x.getImageData(0, 0, c.width, c.height).data;
    };
    const [ia, ib] = [await load(a), await load(b)];
    if (ia.naturalWidth !== ib.naturalWidth || ia.naturalHeight !== ib.naturalHeight) return { sameSize: false };
    const [pa, pb] = [pixels(ia), pixels(ib)];
    let differing = 0, max = 0;
    for (let i = 0; i < pa.length; i += 4) {
      const d = Math.max(Math.abs(pa[i] - pb[i]), Math.abs(pa[i + 1] - pb[i + 1]), Math.abs(pa[i + 2] - pb[i + 2]));
      if (d) { differing++; if (d > max) max = d; }
    }
    return { sameSize: true, differing, max, total: pa.length / 4 };
  })(${JSON.stringify(a.toString('base64'))}, ${JSON.stringify(b.toString('base64'))})`);
}

test('#12: export.mjs joins the groups that a wide scenario names into one sheet that holds the side panel, and two exports give the same picture', { skip }, async () => {
  const run = (out) => spawnSync(process.execPath, [path.join(DIR, 'export.mjs'), site, out], { cwd: DIR, encoding: 'utf8', timeout: 170000 });
  const one = path.join(scratch, 'one'), two = path.join(scratch, 'two');
  const a = run(one);
  assert.equal(a.status, 0, a.stdout + a.stderr);
  assert.equal(a.stderr, '');
  const printed = a.stdout.split('\n').filter(Boolean);
  assert.equal(printed.length, 2, a.stdout);
  assert.match(printed[0], /mini-square-rules\.png: A third rule set: Square Rules \(sheet of \d+ groups, scale 2\)$/);
  const png = readFileSync(path.join(one, 'mini-square-rules.png'));
  assert.equal(png.toString('latin1', 12, 16), 'IHDR');
  const [w, h] = [png.readUInt32BE(16), png.readUInt32BE(20)];
  // Chromium draws a side of 16384 pixels or less. The sheet is much smaller than a window that reads the whole map.
  assert.ok(w > 2000 && w < 12000 && h > 1000 && h < 12000, `${w}x${h}`);
  const b = run(two);
  assert.equal(b.status, 0, b.stdout + b.stderr);
  // Chromium draws the bold text of the web fonts a little heavier or lighter in a rare run, so the pictures may differ at the edge of that text and nowhere else.
  for (const name of ['mini-square-rules.png', 'mini-file-store.png']) {
    const d = await difference(readFileSync(path.join(one, name)), readFileSync(path.join(two, name)));
    assert.equal(d.sameSize, true, name);
    assert.ok(d.differing <= d.total * 0.005 && d.max <= 96, `${name}: ${JSON.stringify(d)}`);
  }
});

test('#18: the sheet joiner refuses a picture that Chromium left blank, white or in one plain color, so the export fails and writes no image', { skip }, async () => {
  const checker = await browser.page();
  const plain = (color) => checker.eval(`(() => { const c = document.createElement('canvas'); c.width = 600; c.height = 400; const x = c.getContext('2d'); x.fillStyle = '${color}'; x.fillRect(0, 0, 600, 400); return c.toDataURL('image/png').split(',')[1]; })()`);
  for (const color of ['#FFFFFF', '#F6F2EE']) {
    const spec = { bg: '#F6F2EE', ink: '#2B2522', rule: '#DCCBBE', margin: 40, gap: 24, head: 56, maxRow: 4000, scale: 2, tiles: [{ layer: 4, label: 'Layer 4 · Test', w: 600, h: 400, data: await plain(color), name: 'infrastructure' }], ui: [] };
    await assert.rejects(checker.eval(`(${COMPOSE})(${JSON.stringify(spec)})`), /infrastructure.*blank/, color);
    await assert.rejects(checker.eval(`(${INSPECT})(${JSON.stringify([{ name: 'the window', data: spec.tiles[0].data }])})`), /the window.*blank/, color);
  }
});

// FONT is the file of Young Serif that the export gives to the sheet joiner.
const FONT = path.join(DIR, '..', 'fonts', 'YoungSerif-Regular.ttf');

// sheetSpec gives a sheet of one striped group under the heading of layer 1, with the face as base64.
async function sheetSpec(tab, face) {
  const tile = await tab.eval(`(() => { const c = document.createElement('canvas'); c.width = 600; c.height = 400; const x = c.getContext('2d'); for (let i = 0; i < 600; i += 40) { x.fillStyle = i % 80 ? '#FFD9BC' : '#F57A2A'; x.fillRect(i, 0, 40, 400); } return c.toDataURL('image/png').split(',')[1]; })()`);
  return { bg: '#F6F2EE', ink: '#2B2522', rule: '#DCCBBE', margin: 80, gap: 48, head: 112, maxRow: 9000, scale: 2, face, tiles: [{ layer: 1, label: 'Layer 1 · Entities / Domain', data: tile, name: 'domain' }], ui: [] };
}

test('the sheet joiner draws the layer headings in Young Serif: a fresh helper tab gives the picture of a tab that already holds the face', { skip }, async () => {
  const face = readFileSync(FONT).toString('base64');
  const fresh = await browser.page();
  const ready = await browser.page();
  // The second tab loads the face before the sheet, so its picture is the reference.
  const status = await ready.eval(`(async () => { const f = new FontFace('Young Serif', Uint8Array.from(atob(${JSON.stringify(face)}), (c) => c.charCodeAt(0))); await f.load(); document.fonts.add(f); return f.status; })()`);
  assert.equal(status, 'loaded');
  const spec = JSON.stringify(await sheetSpec(fresh, face));
  const a = await fresh.eval(`(${COMPOSE})(${spec})`);
  const b = await ready.eval(`(${COMPOSE})(${spec})`);
  const d = await difference(Buffer.from(a.data, 'base64'), Buffer.from(b.data, 'base64'));
  assert.equal(d.sameSize, true);
  assert.equal(d.differing, 0, JSON.stringify(d));
});

test('the sheet joiner refuses a face that does not load, so the heading never falls back to Georgia', { skip }, async () => {
  const tab = await browser.page();
  const spec = await sheetSpec(tab, Buffer.from('not a font').toString('base64'));
  await assert.rejects(tab.eval(`(${COMPOSE})(${JSON.stringify(spec)})`), /the face Young Serif did not load/);
});
