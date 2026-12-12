// These tests run the scripts through their command line.
// Each test keeps its files in a fresh system temp directory.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { absBoxes, edgePolyline, labelText, parseXml, readPages } from '../check.mjs';
import { softFills, textWidth } from '../gen.mjs';
import { merge } from '../merge.mjs';
import { withoutPlanned } from './tiny-model.mjs';

const DIR = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const MINI = path.join(DIR, 'fixtures', 'mini.model.json');
const scratch = mkdtempSync(path.join(tmpdir(), 'drawio-clases-test-'));
after(() => rmSync(scratch, { recursive: true, force: true }));

let seq = 0;
const tmp = (name) => {
  seq += 1;
  return path.join(scratch, `${seq}-${name}`);
};
const run = (script, args) => spawnSync(process.execPath, [path.join(DIR, script), ...args], { cwd: DIR, encoding: 'utf8' });
const lines = (text) => text.split('\n').filter(Boolean);

// The cell ids of the mini model need no encoding, except "|" (_7c_) and "/" (_2f_) in group keys.
const ENGINE = ['Engine', 'Outcome', 'Phase', 'Rules'];
const ENGINE_GROUP = 'core|src/domain/engine';
const LAYER1_GROUPS = ['core|src/domain/engine', 'core|src/domain/rules', 'core|planned'];
const groupCell = (key) => `all-classes~group-${key.replace(/\|/g, '_7c_').replace(/\//g, '_2f_')}`;

function page1(file) {
  const page = readPages(parseXml(readFileSync(file, 'utf8')))[0];
  return { page, boxes: absBoxes(page) };
}

// orderOf returns the cell names sorted by row, then by column, as gen.mjs places them.
function orderOf(file, names, cellOf) {
  const { boxes } = page1(file);
  return [...names].sort((a, b) => {
    const p = boxes.get(cellOf(a));
    const q = boxes.get(cellOf(b));
    return p.y - q.y || p.x - q.x;
  });
}
const boxOrder = (file, ids) => orderOf(file, ids, (id) => `all-classes~type-${id}`);
const groupOrder = (file, keys) => orderOf(file, keys, groupCell);

function generate(args = []) {
  const out = tmp('out.drawio');
  const r = run('gen.mjs', [MINI, out, ...args]);
  assert.equal(r.status, 0, r.stderr);
  return { out, r };
}

function writeJson(name, value) {
  const file = tmp(name);
  writeFileSync(file, JSON.stringify(value, null, 2));
  return file;
}

// setGeometry moves one box of a .drawio text to x, y relative to its parent.
function setGeometry(xml, cellId, x, y) {
  const re = new RegExp(`(<object id="${cellId}"[^>]*><mxCell[^>]*><mxGeometry )x="-?\\d+" y="-?\\d+"`);
  assert.match(xml, re);
  return xml.replace(re, `$1x="${x}" y="${y}"`);
}

test('S1: a layout fixes the box order of a group, and check.mjs accepts the result', () => {
  const plain = generate();
  const reversed = boxOrder(plain.out, ENGINE).reverse();
  const layout = writeJson('layout.json', { pages: { 'all-classes': { 1: [{ group: ENGINE_GROUP, types: reversed }] } } });
  const fixed = generate(['--layout', layout]);
  assert.equal(fixed.r.stderr, '');
  assert.deepEqual(boxOrder(fixed.out, ENGINE), reversed);
  const c = run('check.mjs', [fixed.out, MINI]);
  assert.equal(c.status, 0, c.stdout);
});

test('S1: a layout fixes the group order of a band', () => {
  const plain = generate();
  const reversed = groupOrder(plain.out, LAYER1_GROUPS).reverse();
  const layout = writeJson('layout.json', { pages: { 'all-classes': { 1: reversed.map((group) => ({ group, types: [] })) } } });
  const fixed = generate(['--layout', layout]);
  assert.equal(fixed.r.stderr, '');
  assert.deepEqual(groupOrder(fixed.out, LAYER1_GROUPS), reversed);
});

test('S1: an unknown type or group gives one warning each, and an unlisted type comes after the fixed ones', () => {
  const layout = writeJson('layout.json', {
    pages: {
      'all-classes': {
        1: [
          { group: 'core|nowhere', types: ['Engine'] },
          { group: ENGINE_GROUP, types: ['Nope', 'Rules'] },
        ],
      },
    },
  });
  const { out, r } = generate(['--layout', layout]);
  const warnings = lines(r.stderr);
  assert.equal(warnings.length, 2, r.stderr);
  assert.match(warnings[0], /^warning: .*"core\|nowhere"/);
  assert.match(warnings[1], /^warning: .*"Nope"/);
  const order = boxOrder(out, ENGINE);
  assert.equal(order[0], 'Rules');
  assert.deepEqual([...order].sort(), [...ENGINE].sort());
});

test('S2: pin.mjs reads two swapped boxes, and gen.mjs keeps the swap', () => {
  const plain = generate();
  const before = boxOrder(plain.out, ENGINE);
  const [a, b] = before;
  const { page } = page1(plain.out);
  const ga = page.cells.get(`all-classes~type-${a}`).geo;
  const gb = page.cells.get(`all-classes~type-${b}`).geo;
  let xml = readFileSync(plain.out, 'utf8');
  xml = setGeometry(xml, `all-classes~type-${a}`, gb.x, gb.y);
  xml = setGeometry(xml, `all-classes~type-${b}`, ga.x, ga.y);
  const edited = tmp('edited.drawio');
  writeFileSync(edited, xml);
  const layout = tmp('layout.json');
  const p = run('pin.mjs', [edited, MINI, layout]);
  assert.equal(p.status, 0, p.stderr);
  assert.equal(p.stderr, '');
  const fixed = generate(['--layout', layout]);
  assert.deepEqual(boxOrder(fixed.out, ENGINE), [b, a, ...before.slice(2)]);
});

test('S2: a box moved out of its group stays in its model group, with one warning', () => {
  const plain = generate();
  const { page } = page1(plain.out);
  const label = page.cells.get(groupCell('core|src/domain/rules')).geo;
  const xml = setGeometry(readFileSync(plain.out, 'utf8'), 'all-classes~type-Outcome', label.x, Number(label.y) + 28);
  const edited = tmp('edited.drawio');
  writeFileSync(edited, xml);
  const layout = tmp('layout.json');
  const p = run('pin.mjs', [edited, MINI, layout]);
  assert.equal(p.status, 0, p.stderr);
  const warnings = lines(p.stderr);
  assert.equal(warnings.length, 1, p.stderr);
  assert.match(warnings[0], /^warning: .*"Outcome"/);
  const band1 = JSON.parse(readFileSync(layout, 'utf8')).pages['all-classes']['1'];
  assert.ok(band1.every((g) => !g.types.includes('Outcome')));
  const pinned = band1.find((g) => g.group === ENGINE_GROUP).types;
  const fixed = generate(['--layout', layout]);
  assert.deepEqual(boxOrder(fixed.out, ENGINE), [...pinned, 'Outcome']);
  const c = run('check.mjs', [fixed.out, MINI]);
  assert.equal(c.status, 0, c.stdout);
});

test('S2: pin.mjs of an unedited file, then gen.mjs --layout, gives the bytes of gen.mjs with no layout', () => {
  const plain = generate();
  const layout = tmp('layout.json');
  const p = run('pin.mjs', [plain.out, MINI, layout]);
  assert.equal(p.status, 0, p.stderr);
  assert.equal(p.stderr, '');
  const fixed = generate(['--layout', layout]);
  assert.equal(fixed.r.stderr, '');
  assert.ok(readFileSync(fixed.out).equals(readFileSync(plain.out)));
});

test('S4: gen.mjs with no layout writes the bytes of the expected file', () => {
  const { out } = generate();
  assert.ok(readFileSync(out).equals(readFileSync(path.join(DIR, 'fixtures', 'mini.expected.drawio'))));
});

test('#28: the legend row of a planned line names the stone tone, not grey', () => {
  const { out } = generate();
  const pages = readPages(parseXml(readFileSync(out, 'utf8')));
  // Every page of the mini model draws a planned line, so every legend has the row.
  for (const page of pages) {
    const rows = [...page.cells.values()].filter((c) => c.data.role === 'legend-line' && c.data.kind === 'planned');
    assert.deepEqual(rows.map((c) => labelText(c.label)), ['stone  planned line: the label says planned'], page.name);
  }
});

test('#28: the legend row of a reference box names the stone tone, not grey', () => {
  const { out } = generate();
  const pages = readPages(parseXml(readFileSync(out, 'utf8')));
  const rows = pages.flatMap((page) => [...page.cells.values()].filter((c) => c.data.role === 'legend-box' && c.data.kind === 'ref'));
  // The three part pages of the mini model draw reference boxes, so each legend has the row.
  assert.equal(rows.length, 3);
  for (const c of rows) assert.equal(labelText(c.label), '▒  stone box: a type that another page details');
});

test('the legend row of «module» tells a file of functions from a framework module', () => {
  const rowsOf = (ops) => {
    const model = JSON.parse(readFileSync(MINI, 'utf8'));
    Object.assign(model.types.find((t) => t.id === 'WebServer'), { ops, stereotypes: ['module'] });
    const out = tmp('module-row.drawio');
    assert.equal(run('gen.mjs', [writeJson('module-row.model.json', model), out]).status, 0);
    const [page] = readPages(parseXml(readFileSync(out, 'utf8')));
    return [...page.cells.values()].filter((c) => c.data.role === 'legend-box' && labelText(c.label).includes('«module»')).map((c) => labelText(c.label));
  };
  const build = { vis: '+', name: 'build', typeParams: [], params: [], ret: 'void', abstract: false, static: false };
  assert.deepEqual(rowsOf([build]), ['«»  «module»: a file of functions']);
  // Previous behavior: a module with no operation is a framework module.
  assert.deepEqual(rowsOf([]), ['«»  «module»: a framework module that only holds decorator metadata']);
});

test('previous behavior: merge.mjs --check and check.mjs keep their exit codes and the explicit config', () => {
  const m = run('merge.mjs', ['--check', 'fixtures/model-bad.json']);
  assert.equal(m.status, 1);
  assert.match(m.stdout, /fixtures\/model-bad\.json: 2 violation\(s\)/);
  const broken = run('check.mjs', ['fixtures/broken.drawio', 'fixtures/mini.model.json']);
  assert.equal(broken.status, 1);
  // The mini model has three parts. broken.drawio has no page for the part infrastructure, so check (d) counts one violation for it.
  assert.match(broken.stdout, /40 violation\(s\) in fixtures\/broken\.drawio/);
  // A code class with no operation needs a stereotype of the config (check (i)).
  const model = JSON.parse(readFileSync(MINI, 'utf8'));
  const server = model.types.find((t) => t.id === 'WebServer');
  server.ops = [];
  server.stereotypes = ['module'];
  const modelFile = writeJson('module.model.json', model);
  const out = tmp('module.drawio');
  assert.equal(run('gen.mjs', [modelFile, out]).status, 0);
  const config = writeJson('config.json', { stereotypeFor: { WebServer: 'module' } });
  const withConfig = run('check.mjs', [out, modelFile, config]);
  assert.equal(withConfig.status, 0, withConfig.stdout);
  const without = run('check.mjs', [out, modelFile]);
  assert.equal(without.status, 1);
  assert.match(without.stdout, /\[i\] .*"WebServer"/);
});

test('check.mjs accepts an operation with a destructured parameter that has a type', () => {
  const model = JSON.parse(readFileSync(MINI, 'utf8'));
  const play = model.types.find((t) => t.id === 'Engine').ops.find((op) => op.name === 'play');
  play.params = ['[from, to]: Move'];
  const modelFile = writeJson('destructured.model.json', model);
  const out = tmp('destructured.drawio');
  assert.equal(run('gen.mjs', [modelFile, out]).status, 0);
  const r = run('check.mjs', [out, modelFile]);
  assert.equal(r.status, 0, r.stdout);
  assert.match(r.stdout, /0 violations/);
});

// bigModel adds 14 classes of two views and one long type alias to the engine group of the mini model.
// The engine group then holds 19 boxes, so it is a large group.
// The view engine-overview draws 14 of the 19 boxes, more than half, so it is an overview and no home.
// extra adds that many small classes to a second large group, src/application/extra in layer 2.
function bigModel(extra = 0) {
  const model = JSON.parse(readFileSync(MINI, 'utf8'));
  const base = { abstract: false, status: 'code', sprint: null, stereotypes: [], layer: 1, part: 'core', line: 1, typeParams: [], attrs: [], values: [], alias: null, requirement: null };
  for (let k = 1; k <= 14; k += 1) {
    const ops = [{ vis: '+', name: 'value', typeParams: [], params: [], ret: 'number', abstract: false, static: false }];
    if (k === 1) {
      ops.push({ vis: '+', name: 'restore', typeParams: [], params: ['key: ProgressKey', 'highScore: Score | null', 'updatedAt: SyncInstant', 'results: readonly LevelResult[]', 'more: readonly LevelResult[]'], ret: 'PlayerProgress', abstract: false, static: false });
    }
    model.types.push({ ...base, id: `Cell${k}`, name: `Cell${k}`, kind: 'class', file: `src/domain/engine/cell${k}.ts`, ops, views: ['engine-overview', k % 2 ? 'engine-a' : 'engine-b'] });
  }
  const alias = `| ${Array.from({ length: 6 }, (_, k) => `{ readonly useCase: string; readonly outcome: 'failure-${k}'; readonly kind: string }`).join(' | ')}`;
  model.types.push({ ...base, id: 'LongEntry', name: 'LongEntry', kind: 'type', file: 'src/domain/engine/long-entry.ts', ops: [], alias, views: [] });
  for (let k = 1; k <= extra; k += 1) {
    const ops = [{ vis: '+', name: 'handle', typeParams: [], params: ['request: MoveRequest'], ret: 'void', abstract: false, static: false }];
    model.types.push({ ...base, id: `Extra${k}`, name: `Extra${k}`, kind: 'class', layer: 2, file: `src/application/extra/extra${k}.ts`, ops, views: [] });
  }
  model.edges.push({ from: 'Cell1', to: 'Engine', kind: 'use', label: 'run()', pattern: null, status: 'code', views: [] });
  model.edges.push({ from: 'Cell2', to: 'Cell1', kind: 'use', label: null, pattern: null, status: 'code', views: [] });
  return model;
}

function generateBig(extra = 0) {
  const modelFile = writeJson('big.model.json', bigModel(extra));
  const out = tmp('big.drawio');
  const r = run('gen.mjs', [modelFile, out]);
  assert.equal(r.status, 0, r.stderr);
  return { modelFile, out };
}

const inside = (b, r) => b.x >= r.x && b.y >= r.y && b.x + b.w <= r.x + r.w && b.y + b.h <= r.y + r.h;

test('S8: use lines recede into their own layer, and structure lines stay strong', () => {
  const { out } = generate();
  const { page } = page1(out);
  const layer = page.cells.get('all-classes~layer-use');
  assert.ok(layer, 'page 1 has a use layer');
  assert.equal(layer.parent, '0');
  assert.equal(layer.value, 'use lines');
  assert.equal(layer.vertex, undefined);
  const edges = [...page.cells.values()].filter((c) => c.edge === '1');
  const use = edges.filter((c) => c.id.endsWith('-use'));
  const structure = edges.filter((c) => /-(extends|implements|composition)$/.test(c.id));
  assert.ok(use.length && structure.length);
  for (const c of use) {
    assert.equal(c.parent, 'all-classes~layer-use', c.id);
    assert.equal(c.styleMap.strokeWidth, '1', c.id);
    assert.equal(c.styleMap.fontSize, '10', c.id);
    assert.notEqual(c.styleMap.strokeColor, '#2B2522', c.id);
    assert.notEqual(c.styleMap.dashed, '1', c.id);
  }
  for (const c of structure) {
    assert.equal(c.parent, '1', c.id);
    assert.equal(c.styleMap.strokeWidth, '2', c.id);
    assert.equal(c.styleMap.fontSize, '11', c.id);
  }
  const c = run('check.mjs', [out, MINI]);
  assert.equal(c.status, 0, c.stdout);
});

test('S8: a large group puts the boxes of one view in a frame with the view title', () => {
  const { modelFile, out } = generateBig();
  const { page, boxes } = page1(out);
  const frames = [...page.cells.values()].filter((c) => c.data.role === 'frame');
  const byView = new Map(frames.map((f) => [f.data.view, f]));
  assert.ok(byView.has('engine-a') && byView.has('engine-b'), frames.map((f) => f.data.view).join());
  assert.match(labelText(byView.get('engine-a').label), /engine-a/);
  for (let k = 1; k <= 14; k += 1) {
    const frame = byView.get(k % 2 ? 'engine-a' : 'engine-b');
    assert.ok(inside(boxes.get(`all-classes~type-Cell${k}`), boxes.get(frame.id)), `Cell${k} sits in its frame`);
  }
  // A small group gets no frame.
  assert.ok(frames.every((f) => f.parent === 'all-classes~band-1'));
  const c = run('check.mjs', [out, modelFile]);
  assert.equal(c.status, 0, c.stdout);
  // pin.mjs ignores the frames: the round trip keeps the bytes.
  const layout = tmp('layout.json');
  const p = run('pin.mjs', [out, modelFile, layout]);
  assert.equal(p.status, 0, p.stderr);
  assert.equal(p.stderr, '');
  const again = tmp('again.drawio');
  assert.equal(run('gen.mjs', [modelFile, again, '--layout', layout]).status, 0);
  assert.ok(readFileSync(again).equals(readFileSync(out)));
});

test('S8: a large group uses the width of its band and packs its boxes in columns', () => {
  // The 60 extra classes make the page wider than the engine group needs.
  const { out } = generateBig(60);
  const { boxes } = page1(out);
  const band = boxes.get('all-classes~band-1');
  for (const key of [ENGINE_GROUP, 'core|src/application/extra']) assert.equal(boxes.get(groupCell(key)).w, band.w - 2 * 48, key);
  const xs = new Set();
  for (let k = 1; k <= 14; k += 1) xs.add(boxes.get(`all-classes~type-Cell${k}`).x);
  assert.ok(xs.size >= 3, `the 14 boxes use ${xs.size} columns`);
});

test('S8: a long type alias and a long operation wrap, so the box stays narrow', () => {
  const { modelFile, out } = generateBig();
  const { boxes } = page1(out);
  assert.ok(boxes.get('all-classes~type-LongEntry').w <= 520, `LongEntry is ${boxes.get('all-classes~type-LongEntry').w} wide`);
  assert.ok(boxes.get('all-classes~type-Cell1').w <= 520, `Cell1 is ${boxes.get('all-classes~type-Cell1').w} wide`);
  // check (e) reads a wrapped operation as one operation.
  const c = run('check.mjs', [out, modelFile]);
  assert.equal(c.status, 0, c.stdout);
});

// A person types the layout path by hand. A wrong path or a wrong file gets one plain line, not a stack trace.
const oneErrorLine = (r) => {
  assert.equal(r.status, 1, r.stderr);
  assert.equal(lines(r.stderr).length, 1, r.stderr);
  assert.match(r.stderr, /^error: /);
};

test('S1: a layout file that does not exist stops gen.mjs with one error line, and gen.mjs writes no file', () => {
  const out = tmp('no-layout.drawio');
  const r = run('gen.mjs', [MINI, out, '--layout', tmp('missing.layout.json')]);
  oneErrorLine(r);
  assert.match(r.stderr, /missing\.layout\.json/);
  assert.throws(() => readFileSync(out), /ENOENT/);
});

test('S1: a layout file with another shape stops gen.mjs with one error line that names the wrong part', () => {
  for (const [text, part] of [
    ['{"pages":5}', /"pages"/],
    ['{"pages":{"all-classes":{"1":[{"types":["Engine"]}]}}}', /"group"/],
    ['not json', /JSON/],
  ]) {
    const layoutFile = tmp('bad.layout.json');
    writeFileSync(layoutFile, text);
    const out = tmp('bad-layout.drawio');
    const r = run('gen.mjs', [MINI, out, '--layout', layoutFile]);
    oneErrorLine(r);
    assert.match(r.stderr, part);
    assert.throws(() => readFileSync(out), /ENOENT/);
  }
});

test('S2: a .drawio file that does not exist stops pin.mjs with one error line, and pin.mjs writes no file', () => {
  const out = tmp('no-pin.layout.json');
  const r = run('pin.mjs', [tmp('missing.drawio'), MINI, out]);
  oneErrorLine(r);
  assert.match(r.stderr, /missing\.drawio/);
  assert.throws(() => readFileSync(out), /ENOENT/);
});

// notationModel runs merge() on code types of every kind and writes the model.
// The types sit in layer 2 of one part. Each type has the shape that extract() gives.
// change(model) edits the model before gen.mjs reads it.
function notationModel(change = () => {}) {
  const codeType = (name, kind, more = {}) => ({
    id: name, name, kind, abstract: false, exported: true, file: `src/${name}.ts`, line: 1,
    typeParams: [], attrs: [], ops: [], values: [], alias: null, ...more,
  });
  const attr = { vis: '+', name: 'level', type: 'number', static: false, readonly: true, optional: false };
  const code = {
    repo: 'mini',
    head: 'abc1234',
    types: [
      codeType('LevelProblem', 'union', { values: ["'too-many'", "'unknown'"] }),
      codeType('Color', 'enum', { values: ['Red', 'Blue'] }),
      codeType('Score', 'type', { alias: 'number' }),
      codeType('MoveRequest', 'interface', { attrs: [attr] }),
      codeType('MoveDto', 'class', { attrs: [attr] }),
    ],
    edges: [],
  };
  const cfg = { repo: 'mini', parts: [{ id: 'core', title: 'Core', layers: [1, 2, 3, 4] }], views: {}, folders: [{ path: 'src/', layer: 2, part: 'core' }], patterns: {} };
  const { model } = merge(code, [], cfg);
  change(model);
  const modelFile = writeJson('notation.model.json', model);
  const out = tmp('notation.drawio');
  const r = run('gen.mjs', [modelFile, out]);
  assert.equal(r.status, 0, r.stderr);
  return { modelFile, out };
}

// headOf gives the lines of the head compartment of one box on page 1: the stereotypes and the name.
function headOf(file, id) {
  const cell = page1(file).page.cells.get(`all-classes~type-${id}`);
  return labelText(cell.label.split(/<hr\b[^>]*>/i)[0]).split('\n').map((s) => s.trim()).filter(Boolean);
}

test('S5c: a union of literals prints «enumeration» and no «union»', () => {
  const { out } = notationModel();
  assert.deepEqual(headOf(out, 'LevelProblem'), ['«enumeration»', 'LevelProblem']);
});

test('S5c: a type alias prints no «type» word', () => {
  const { out } = notationModel();
  assert.deepEqual(headOf(out, 'Score'), ['Score']);
});

test('S5c: an interface with no operation prints «interface» alone, and check.mjs accepts it', () => {
  const { modelFile, out } = notationModel();
  assert.deepEqual(headOf(out, 'MoveRequest'), ['«interface»', 'MoveRequest']);
  const c = run('check.mjs', [out, modelFile]);
  assert.equal(c.status, 0, c.stdout);
});

test('previous behavior: check.mjs accepts a port with no operation, which prints «port» alone', () => {
  // merge() gives «port» to a layer-2 interface that an outer layer implements, and gen.mjs then adds no «interface».
  const { modelFile, out } = notationModel((model) => {
    model.types.find((t) => t.id === 'MoveRequest').stereotypes = ['port'];
  });
  assert.deepEqual(headOf(out, 'MoveRequest'), ['«port»', 'MoveRequest']);
  const c = run('check.mjs', [out, modelFile]);
  assert.equal(c.status, 0, c.stdout);
});

test('previous behavior: an enum prints «enumeration», and a class with no operation prints «dataType»', () => {
  const { out } = notationModel();
  assert.deepEqual(headOf(out, 'Color'), ['«enumeration»', 'Color']);
  assert.deepEqual(headOf(out, 'MoveDto'), ['«dataType»', 'MoveDto']);
});

test('#6: each band of page 1 names its Clean layer and its source folder', () => {
  const { out } = generate();
  const { page } = page1(out);
  const bands = [...page.cells.values()].filter((c) => c.data.role === 'band').map((c) => [c.data.layer, labelText(c.label)]);
  assert.deepEqual(bands, [
    ['4', 'LAYER 4 · FRAMEWORKS AND DRIVERS / INFRASTRUCTURE'],
    ['3', 'LAYER 3 · INTERFACE ADAPTERS / ADAPTERS'],
    ['2', 'LAYER 2 · USE CASES / APPLICATION'],
    ['1', 'LAYER 1 · ENTITIES / DOMAIN'],
  ]);
});

test('#6: check (g) fails on a cell id that appears twice on one page, and accepts one id on two pages', () => {
  const { out } = generate();
  const xml = readFileSync(out, 'utf8');
  // Every page has the cells 0 and 1, so the same id on two pages is the normal case.
  assert.ok(xml.split('<mxCell id="0"/>').length > 2, 'the file has one page only');
  const ok = run('check.mjs', [out, MINI]);
  assert.equal(ok.status, 0, ok.stdout);
  // A part over two layers gave its planned group one id in two bands. A copy of a group cell gives the same fault.
  const id = groupCell('core|planned');
  const cell = xml.split('\n').find((l) => l.includes(`<object id="${id}"`));
  assert.ok(cell, id);
  const twice = tmp('twice.drawio');
  writeFileSync(twice, xml.replace(cell, `${cell}\n${cell}`));
  const r = run('check.mjs', [twice, MINI]);
  assert.equal(r.status, 1, r.stdout);
  assert.deepEqual(lines(r.stdout), [`[g] page "All classes" has 2 cells with the id "${id}"`, `1 violation(s) in ${twice}`]);
});

test('A2: gen.mjs draws a component with «component» and its props, and check.mjs exempts it from check (i)', () => {
  const props = [
    { vis: '+', name: 'layout', type: 'BoardLayout', static: false, readonly: true, optional: false },
    { vis: '+', name: 'label', type: 'string', static: false, readonly: true, optional: false },
  ];
  const { modelFile, out } = notationModel((model) => {
    const dto = model.types.find((t) => t.id === 'MoveDto');
    model.types.push({ ...dto, id: 'BoardView', name: 'BoardView', kind: 'component', file: 'src/BoardView.tsx', stereotypes: ['component'], attrs: props, ops: [] });
  });
  assert.deepEqual(headOf(out, 'BoardView'), ['«component»', 'BoardView']);
  const cell = page1(out).page.cells.get('all-classes~type-BoardView');
  const attrs = labelText(cell.label.split(/<hr\b[^>]*>/i)[1]).split('\n').map((s) => s.trim()).filter(Boolean);
  assert.deepEqual(attrs, ['+ layout: BoardLayout', '+ label: string']);
  const c = run('check.mjs', [out, modelFile]);
  assert.equal(c.status, 0, c.stdout);
});

test('#182: a reference box of an aspect class carries «aspect» between its eyebrow and its name', () => {
  const model = JSON.parse(readFileSync(MINI, 'utf8'));
  model.types.find((t) => t.id === 'LoggingAspect').stereotypes = ['aspect'];
  // A line from the shell part puts LoggingAspect on the page of that part as a reference box.
  model.edges.push({ from: 'PlayController', to: 'LoggingAspect', kind: 'use', label: 'play()', pattern: null, status: 'code', views: [] });
  const file = writeJson('aspect.model.json', model);
  const out = tmp('aspect.drawio');
  const r = run('gen.mjs', [file, out]);
  assert.equal(r.status, 0, r.stderr);
  const refs = readPages(parseXml(readFileSync(out, 'utf8')))
    .flatMap((p) => [...p.cells.values()])
    .filter((cell) => cell.data.role === 'ref');
  const textOf = (cell) => lines(labelText(cell.label));
  const aspect = refs.filter((cell) => cell.data.typeId === 'LoggingAspect');
  assert.equal(aspect.length, 1);
  assert.deepEqual(textOf(aspect[0]), ['PAGE 2 · CORE', '«aspect»', 'LoggingAspect']);
  // Every other reference box keeps its eyebrow and its name only.
  const others = refs.filter((cell) => cell.data.typeId !== 'LoggingAspect');
  assert.ok(others.length > 0);
  for (const cell of others) assert.equal(textOf(cell).length, 2, cell.id);
  const c = run('check.mjs', [out, file]);
  assert.equal(c.status, 0, c.stdout);
});

// A copy of the mini model with one aggregate over two of the four types of the engine folder.
function aggregateModel() {
  const model = JSON.parse(readFileSync(MINI, 'utf8'));
  model.aggregates = [{ root: 'Engine', title: 'Aggregate · Engine · decision 2', members: ['Outcome'] }];
  const modelFile = writeJson('aggregate.model.json', model);
  const out = tmp('aggregate.drawio');
  const r = run('gen.mjs', [modelFile, out]);
  assert.equal(r.status, 0, r.stderr);
  return { modelFile, out };
}

test('api#362: gen.mjs draws a frame around the root and the members of an aggregate', () => {
  const { modelFile, out } = aggregateModel();
  for (const page of readPages(parseXml(readFileSync(out, 'utf8'))).slice(0, 2)) {
    const boxes = absBoxes(page);
    const cells = [...page.cells.values()];
    const frames = cells.filter((c) => c.data.aggregate);
    assert.deepEqual(frames.map((f) => [f.data.role, f.data.aggregate, labelText(f.label)]), [['group', 'Engine', 'Aggregate · Engine · decision 2']], page.name);
    const frame = boxes.get(frames[0].id);
    assert.equal(frames[0].styleMap.dashed, '1', page.name);
    const held = cells.filter((c) => c.data.role === 'class' && inside(boxes.get(c.id), frame)).map((c) => c.data.typeId);
    assert.deepEqual(held.sort(), ['Engine', 'Outcome'], page.name);
    assert.ok(cells.some((c) => c.data.role === 'legend-box' && c.data.kind === 'aggregate'), page.name);
  }
  const c = run('check.mjs', [out, modelFile]);
  assert.equal(c.status, 0, c.stdout);
  // pin.mjs reads the aggregate group, so the round trip keeps the bytes.
  const layout = tmp('aggregate.layout.json');
  const p = run('pin.mjs', [out, modelFile, layout]);
  assert.equal(p.status, 0, p.stderr);
  assert.equal(p.stderr, '');
  const again = tmp('aggregate-again.drawio');
  assert.equal(run('gen.mjs', [modelFile, again, '--layout', layout]).status, 0);
  assert.ok(readFileSync(again).equals(readFileSync(out)));
});

test('api#362: check.mjs fails when the legend omits the aggregate frame', () => {
  const { modelFile, out } = aggregateModel();
  const xml = readFileSync(out, 'utf8');
  const kept = xml.split('\n').filter((l) => !(l.includes('role="legend-box"') && l.includes('kind="aggregate"')));
  const broken = tmp('no-legend.drawio');
  writeFileSync(broken, kept.join('\n'));
  const r = run('check.mjs', [broken, modelFile]);
  assert.equal(r.status, 1, r.stdout);
  assert.match(r.stdout, /draws aggregate boxes but the legend omits them/);
});

test('S1, S2: no group of the .drawio file has a border, except the long dark dashes of an aggregate, and no view frame has one', () => {
  // The aggregate model has folder groups, planned groups, reference groups and one aggregate. The large model has view frames.
  const files = [aggregateModel().out, generateBig().out];
  const seen = { group: 0, aggregate: 0, frame: 0 };
  for (const file of files) {
    for (const page of readPages(parseXml(readFileSync(file, 'utf8')))) {
      for (const c of page.cells.values()) {
        const { strokeColor, dashed, dashPattern, strokeWidth, fillColor } = c.styleMap;
        if (c.data.role === 'group' && c.data.aggregate) {
          seen.aggregate += 1;
          assert.deepEqual([strokeColor, strokeWidth, dashed, dashPattern, fillColor], ['#2B2522', '2', '1', '12 6', 'none'], c.id);
        } else if (c.data.role === 'group' || c.data.role === 'frame') {
          seen[c.data.role] += 1;
          assert.deepEqual([strokeColor, dashed], ['none', undefined], c.id);
          // The soft fill is the one of the layer of its band.
          const { layer } = page.cells.get(c.parent).data;
          assert.equal(fillColor, softFills(layer)[c.data.role], c.id);
        }
      }
    }
  }
  assert.ok(seen.group && seen.aggregate && seen.frame, JSON.stringify(seen));
});

test('S3, S4: the type parameter boxes and the implements lines stay dashed, and a reference box has a solid gray border', () => {
  const { out } = generate();
  const cells = readPages(parseXml(readFileSync(out, 'utf8'))).flatMap((p) => [...p.cells.values()]);
  const refs = cells.filter((c) => c.data.role === 'ref');
  assert.ok(refs.length > 0);
  for (const c of refs) assert.deepEqual([c.styleMap.strokeColor, c.styleMap.dashed], ['#A99888', undefined], c.id);
  const tparams = cells.filter((c) => c.data.role === 'tparams');
  assert.ok(tparams.length > 0);
  for (const c of tparams) assert.equal(c.styleMap.dashed, '1', c.id);
  const implement = cells.filter((c) => c.edge === '1' && c.styleMap.endArrow === 'block' && c.styleMap.dashed === '1');
  assert.ok(implement.length > 0);
});

test('S5, S6: a model with no planned mark and no aggregate gives a .drawio file with neither word', () => {
  const clean = tmp('clean.drawio');
  assert.equal(run('gen.mjs', [writeJson('clean.model.json', withoutPlanned(JSON.parse(readFileSync(MINI, 'utf8')))), clean]).status, 0);
  // «aggregate root» is a stereotype of a type of the model, not a text of the tool.
  assert.equal(/planned|aggregate/i.test(readFileSync(clean, 'utf8').replaceAll('«aggregate root»', '')), false);
  // The mini model has planned marks, and the aggregate model has an aggregate, so their legends keep the rows.
  const kinds = (file) => new Set(readPages(parseXml(readFileSync(file, 'utf8'))).flatMap((p) => [...p.cells.values()]).filter((c) => /^legend-/.test(c.data.role ?? '')).map((c) => `${c.data.role} ${c.data.kind}`));
  const kept = kinds(aggregateModel().out);
  for (const row of ['legend-line planned', 'legend-box planned', 'legend-box aggregate']) assert.ok(kept.has(row), row);
});

// labelXOf gives the position of the label of one line on its edge: -1 at the source, 0 in the middle, 1 at the target.
function labelXOf(file, from, to, kind) {
  const xml = readFileSync(file, 'utf8');
  const m = new RegExp(`id="all-classes~edge-${from}-${to}-${kind}"[^>]*><mxGeometry x="(-?[0-9.]+)"`).exec(xml);
  assert.ok(m, `no label position for ${from} -> ${to} (${kind})`);
  return Number(m[1]);
}

// The mini model with the label of one use line changed.
function generateWithLabel(from, to, label) {
  const model = JSON.parse(readFileSync(MINI, 'utf8'));
  model.edges.find((e) => e.from === from && e.to === to && e.kind === 'use').label = label;
  const modelFile = writeJson('label.model.json', model);
  const out = tmp('label.drawio');
  const r = run('gen.mjs', [modelFile, out]);
  assert.equal(r.status, 0, r.stderr);
  return out;
}

test('api#377: gen.mjs puts the label of a use line that ends in a multiplicity near the target end', () => {
  const { out } = generate();
  // The label of an attribute use sits at 0.8 of the line, which is 0.6 on the scale of draw.io.
  assert.ok(labelXOf(out, 'PlayController', 'PlayGame', 'use') > 0.4);
  assert.ok(labelXOf(out, 'PlayGame', 'Engine', 'use') > 0.4);
  for (const label of ['items 0..*', 'items 1..*', 'items 0..1']) {
    const x = labelXOf(generateWithLabel('PlayController', 'PlayGame', label), 'PlayController', 'PlayGame', 'use');
    assert.ok(x > 0.4, `${label} at ${x}`);
  }
});

test('previous behavior: gen.mjs keeps the label of a use line that is only a verb or an operation near the middle', () => {
  const { out } = generate();
  assert.ok(Math.abs(labelXOf(out, 'PlayGame', 'MoveRequest', 'use')) < 0.2);
  for (const label of ['uses', 'execute()', '«create»']) {
    const x = labelXOf(generateWithLabel('PlayController', 'PlayGame', label), 'PlayController', 'PlayGame', 'use');
    assert.ok(Math.abs(x) < 0.2, `${label} at ${x}`);
  }
});

test('previous behavior: gen.mjs keeps the label and the place of a diamond line near the target end', () => {
  const { out } = generate();
  const xml = readFileSync(out, 'utf8');
  for (const [from, to, kind, label] of [['Engine', 'Rules', 'aggregation', 'rules 1'], ['Engine', 'Phase', 'composition', 'phase 1']]) {
    assert.match(xml, new RegExp(`id="all-classes~edge-${from}-${to}-${kind}" value="${label}"`));
    const x = labelXOf(out, from, to, kind);
    assert.ok(x > 0.4 && x < 0.8, `${from} -> ${to} at ${x}`);
  }
});

test('api#377: gen.mjs keeps the label of an attribute use clear of the arrowhead, on a short line too', () => {
  // Two boxes of one group sit in one row, and the gap between them is as short as the label allows.
  const model = JSON.parse(readFileSync(MINI, 'utf8'));
  model.types = model.types.filter((t) => t.id === 'Engine' || t.id === 'Phase');
  model.edges = [{ from: 'Engine', to: 'Phase', kind: 'use', label: 'phases 0..*', pattern: null, status: 'code', views: [] }];
  delete model.aggregates;
  const out = tmp('short.drawio');
  assert.equal(run('gen.mjs', [writeJson('short.model.json', model), out]).status, 0);
  const page = readPages(parseXml(readFileSync(out, 'utf8')))[0];
  const boxes = absBoxes(page);
  const tested = [];
  for (const cell of page.cells.values()) {
    const text = cell.edge === '1' && cell.styleMap.endArrow === 'open' ? labelText(cell.label) : '';
    if (!/ (1|0\.\.1|\d+\.\.(\d+|\*))$/.test(text) || cell.labelOffset.x || cell.labelOffset.y) continue;
    const { pts } = edgePolyline(cell, page, boxes);
    const lens = pts.slice(1).map((p, k) => Math.hypot(p.x - pts[k].x, p.y - pts[k].y));
    const total = lens.reduce((a, b) => a + b, 0);
    let at = ((Number(cell.geo.x) + 1) / 2) * total;
    const last = lens.length - 1;
    const k = lens.findIndex((len, i) => at <= len || i === last);
    for (let i = 0; i < k; i += 1) at -= lens[i];
    // Only a label on the last segment can reach the arrowhead. Half of its size along the segment plus the arrowhead must fit before the end.
    if (k !== last) continue;
    const flat = Math.abs(pts[k].y - pts[k + 1].y) < 1;
    const half = flat ? (textWidth(text, 11) + 8) / 2 : 8;
    tested.push(text);
    assert.ok(lens[k] - at >= half + 12, `${text}: ${Math.round(lens[k] - at)} before the end, needs ${Math.round(half + 12)}`);
  }
  assert.ok(tested.length > 0);
});

test('the look: each layer band takes the two colors of its layer, and every text cell names Young Serif', () => {
  const { out } = generate();
  const COLORS = { 1: ['#F9F4DC', '#B45309'], 2: ['#EFE7F8', '#7E22CE'], 3: ['#E2EBF8', '#1D4ED8'], 4: ['#CFDCF3', '#1E3A8A'] };
  const layers = new Set();
  for (const page of readPages(parseXml(readFileSync(out, 'utf8')))) {
    for (const c of page.cells.values()) {
      if (c.data.role === 'band') {
        assert.deepEqual([c.styleMap.fillColor, c.styleMap.strokeColor], COLORS[c.data.layer], c.id);
        layers.add(c.data.layer);
      }
      if ((c.vertex === '1' || c.edge === '1') && labelText(c.label).trim()) assert.equal(c.styleMap.fontFamily, 'Young Serif', c.id);
    }
  }
  assert.deepEqual([...layers].sort(), ['1', '2', '3', '4']);
});
