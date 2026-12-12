// focus.test.mjs checks the layout of the focus view: the order of the types, the rows of boxes and the routes of the lines.
// It needs no browser. focus-page.test.mjs checks the focus view in the page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { focusLayout, focusOrder, focusZoom } from '../focus.mjs';
import { checkGeometry } from '../geom.mjs';

const type = (id, layer) => ({ id, name: id, layer });
const box = (id, layer, w = 200, h = 100) => ({ id, layer, w, h });
const line = (i, from, to, style = 'a', lw = 0) => ({ i, from, to, style, lw });
// geometry runs the checks of geom.mjs on one focus layout.
const geometry = (P, edges) => checkGeometry({ edges: edges.map((e) => ({ from: e.from, to: e.to })) }, P);
// rows gives the ids of each row of boxes, from the top, left to right.
function rows(P) {
  const byY = new Map();
  for (const [id, [x, y]] of Object.entries(P.boxes)) (byY.get(y) || byY.set(y, []).get(y)).push([x, id]);
  return [...byY].sort((a, b) => a[0] - b[0]).map(([, r]) => r.sort((a, b) => a[0] - b[0]).map(([, id]) => id));
}

test('S3: the types of a use case go from layer 4 to layer 1, and keep the order of the flow inside a layer', () => {
  const types = [type('Amount', 1), type('Zone', 1), type('Api', 4), type('Buy', 2), type('Aspect', 2), type('Store', 3)];
  const steps = ['Buy', 'Zone', 'Aspect', 'Store', 'Amount', 'Api'].map((id) => ({ id }));
  assert.deepEqual(focusOrder(types, steps).map((t) => t.id), ['Api', 'Store', 'Buy', 'Aspect', 'Zone', 'Amount']);
});

test('S3: the types of any other set go from layer 4 to layer 1, then by name', () => {
  const types = [type('Zone', 1), type('Amount', 1), type('Store', 3), type('Buy', 2), type('Aspect', 2), type('Api', 4)];
  assert.deepEqual(focusOrder(types, null).map((t) => t.id), ['Api', 'Store', 'Aspect', 'Buy', 'Amount', 'Zone']);
});

test('S3: the bands go 4, 3, 2, 1 from the top, each band holds its boxes, and a layer with no lit type has no band', () => {
  const P = focusLayout({ boxes: [box('A', 4), box('B', 2), box('C', 2), box('D', 1)], edges: [], width: 900 });
  assert.deepEqual(P.bands.map((b) => b.layer), [4, 2, 1]);
  for (const [i, b] of P.bands.entries()) if (i) assert.ok(b.y >= P.bands[i - 1].y + P.bands[i - 1].h, 'a band overlaps the one above it');
  const bandOf = (id) => P.bands.find((b) => {
    const [x, y, w, h] = P.boxes[id];
    return x >= b.x && y >= b.y && x + w <= b.x + b.w && y + h <= b.y + b.h;
  });
  assert.deepEqual(['A', 'B', 'C', 'D'].map((id) => bandOf(id)?.layer), [4, 2, 2, 1]);
  assert.deepEqual(rows(P), [['A'], ['B', 'C'], ['D']]);
});

test('S4: a band wraps its boxes into more rows at the width, in order, and the layout is not wider than the width', () => {
  const boxes = ['A', 'B', 'C', 'D', 'E'].map((id) => box(id, 1));
  const wide = focusLayout({ boxes, edges: [], width: 1300 });
  assert.deepEqual(rows(wide), [['A', 'B', 'C', 'D', 'E']]);
  assert.equal(wide.w, 1300);
  const middle = focusLayout({ boxes, edges: [], width: 760 });
  assert.deepEqual(rows(middle), [['A', 'B', 'C'], ['D', 'E']]);
  assert.equal(middle.w, 760);
  const phone = focusLayout({ boxes, edges: [], width: 260 });
  assert.deepEqual(rows(phone), [['A'], ['B'], ['C'], ['D'], ['E']]);
  assert.equal(phone.w, 260);
});

test('S4: a box wider than the width is the one case that makes the layout wider', () => {
  const P = focusLayout({ boxes: [box('A', 1), box('Wide', 1, 500), box('B', 1)], edges: [], width: 390 });
  assert.ok(P.w > 500 && P.w < 560, 'the layout is ' + P.w + ' wide');
  const [x, , w] = P.boxes.Wide;
  assert.ok(x >= P.bands[0].x && x + w <= P.bands[0].x + P.bands[0].w);
});

test('S4: a box wider than the width makes only its own band wider, so every other box still needs no pan to the side', () => {
  const boxes = [box('Up', 2), box('A', 1), box('Wide', 1, 500), box('B', 1), box('C', 1), box('D', 1)];
  const P = focusLayout({ boxes, edges: [line(0, 'Up', 'D'), line(1, 'A', 'D'), line(2, 'B', 'Up')], width: 390 });
  assert.ok(P.bands[0].x + P.bands[0].w <= 390, 'the band of layer 2 ends at ' + (P.bands[0].x + P.bands[0].w));
  assert.ok(P.bands[1].w > 500);
  assert.deepEqual(rows(P), [['Up'], ['A'], ['Wide'], ['B'], ['C'], ['D']]);
  for (const id of ['Up', 'A', 'B', 'C', 'D']) assert.ok(P.boxes[id][0] + P.boxes[id][2] <= 390, id + ' ends at ' + (P.boxes[id][0] + P.boxes[id][2]));
});

test('S1: an arrowhead keeps clear of the template box at the top of a box and of the mark «edited» at its bottom', () => {
  // over and under give the width that the plate takes at the right end of each side.
  const boxes = [box('A', 4), box('B', 4), box('C', 4), { ...box('T', 3), over: 150 }, box('D', 2), { ...box('M', 4, 200), under: 90 }];
  boxes.sort((a, b) => b.layer - a.layer);
  const P = focusLayout({ boxes, edges: [line(0, 'C', 'T'), line(1, 'A', 'T', 'implements'), line(2, 'D', 'M')], width: 900 });
  for (const [i, id, plate] of [[0, 'T', 150], [1, 'T', 150], [2, 'M', 90]]) {
    const x = P.lines[i].p.at(-1)[0], [bx, , w] = P.boxes[id];
    assert.ok(x >= bx && x + 7 <= bx + w - plate, 'line ' + i + ' ends at ' + (x - bx) + ' of ' + w + ', under the plate');
  }
});

test('S1: each lit line starts at the border of its first box and ends at the border of its second box, up, down and in one row', () => {
  const boxes = [box('A', 4), box('B', 3), box('C', 3), box('D', 2), box('E', 1)];
  const edges = [line(3, 'A', 'E'), line(5, 'E', 'B'), line(7, 'B', 'C'), line(8, 'D', 'E'), line(9, 'A', 'B')];
  const model = []; for (const e of edges) model[e.i] = e;
  const P = focusLayout({ boxes, edges, width: 900 });
  assert.deepEqual(P.lines.map((l) => l.i), [3, 5, 7, 8, 9]);
  const g = checkGeometry({ edges: model }, P);
  assert.equal(g.badEnds, 0);
  assert.equal(g.crossings, 0, g.crossList.join(' '));
  for (const l of P.lines) for (let k = 1; k < l.p.length; k++) {
    assert.ok(l.p[k][0] === l.p[k - 1][0] || l.p[k][1] === l.p[k - 1][1], 'line ' + l.i + ' has a run that is not horizontal or vertical');
  }
});

test('S1: lines in one gutter take separate tracks, and the gutter grows with the number of its tracks', () => {
  const boxes = [box('A1', 4), box('A2', 4), box('A3', 4), box('B1', 3), box('B2', 3), box('B3', 3)];
  // The three lines cross the same middle part of the gutter.
  const edges = [line(0, 'A1', 'B3'), line(1, 'A3', 'B1'), line(2, 'A2', 'B3', 'implements')];
  const ys = (P) => P.lines.map((l) => l.p.find((q, k) => k && q[1] === l.p[k - 1][1])?.[1]);
  const gutter = (P) => P.boxes.B1[1] - (P.boxes.A1[1] + P.boxes.A1[3]);
  const P = focusLayout({ boxes, edges, width: 900 });
  assert.equal(new Set(ys(P)).size, 3, 'the tracks are ' + ys(P));
  assert.ok(gutter(P) > gutter(focusLayout({ boxes, edges: [], width: 900 })));
});

test('S1: the lines of one kind to one type share a trunk, and a line of another kind does not', () => {
  const boxes = [box('A', 4), box('B', 4), box('C', 4), box('M1', 3, 400), box('M2', 3, 400), box('T', 1)];
  const at = (P) => P.lines.map((l) => l.p[l.p.length - 1].join());
  const same = focusLayout({ boxes, edges: [line(0, 'A', 'T'), line(1, 'B', 'T')], width: 900 });
  assert.equal(new Set(at(same)).size, 1);
  const other = focusLayout({ boxes, edges: [line(0, 'A', 'T'), line(1, 'B', 'T', 'implements')], width: 900 });
  assert.equal(new Set(at(other)).size, 2);
});

test('S1: the label of a line covers no box and no other label', () => {
  const boxes = [box('A', 4), box('B', 4), box('C', 3), box('D', 1)];
  const edges = [line(0, 'A', 'C', 'a', 70), line(1, 'B', 'C', 'a', 70), line(2, 'A', 'D', 'a', 70), line(3, 'C', 'D', 'a', 70), line(4, 'A', 'B', 'a', 0)];
  const P = focusLayout({ boxes, edges, width: 900 });
  assert.equal(P.lines[4].lb, undefined);
  // The page draws the label plate from 4 units left of the point and 9 units over it. It is 13 units high.
  const plates = P.lines.slice(0, 4).map((l) => [l.lb[0] - 4, l.lb[1] - 9, 70, 13]);
  const hits = (a, b) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];
  for (const [i, a] of plates.entries()) {
    for (const [id, b] of Object.entries(P.boxes)) assert.ok(!hits(a, b), 'the label of line ' + i + ' covers ' + id);
    for (const b of plates.slice(i + 1)) assert.ok(!hits(a, b), 'the label of line ' + i + ' covers another label');
  }
});

// bigSet gives n boxes of different sizes in four layers, and m lines between them. A fixed generator makes it the same on each run.
function bigSet(n, m) {
  let seed = 7;
  const next = (k) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % k; };
  const boxes = Array.from({ length: n }, (_, i) => box('T' + i, 4 - Math.floor(i * 4 / n), 168 + 4 * next(59), 56 + 8 * next(100)));
  const edges = [];
  while (edges.length < m) {
    const a = next(n), b = next(n);
    if (a !== b) edges.push(line(edges.length, 'T' + a, 'T' + b, ['a', 'o', 'implements'][next(3)], 60));
  }
  return { boxes, edges };
}

test('S4: with 80 boxes of different sizes, no two boxes overlap and no line crosses a box that it does not join, at a desktop and a phone width', () => {
  const { boxes, edges } = bigSet(80, 160);
  for (const width of [1200, 866, 430]) {
    const P = focusLayout({ boxes, edges, width });
    const g = geometry(P, edges);
    assert.equal(g.boxes, 80);
    assert.equal(g.lines, 160);
    assert.equal(g.overlaps, 0, width + ': ' + g.overlapList.join(' '));
    assert.equal(g.crossings, 0, width + ': ' + g.crossList.join(' '));
    assert.equal(g.badEnds, 0, 'line ends off their box at ' + width);
    assert.equal(P.w, width);
    for (const l of P.lines) for (const [x] of l.p) assert.ok(x >= P.bands[0].x && x <= P.bands[0].x + P.bands[0].w, 'line ' + l.i + ' leaves the band at ' + width);
    assert.deepEqual(rows(P).flat(), boxes.map((b) => b.id), 'the boxes lose their order at ' + width);
  }
});

test('S4: on a desktop width, two lines to different types never share a run', () => {
  const { boxes, edges } = bigSet(80, 160);
  for (const width of [1200, 1000, 866]) {
    const g = geometry(focusLayout({ boxes, edges, width }), edges);
    assert.equal(g.lines, 160);
    assert.equal(g.sharedRuns - g.sharedSameTarget, 0, 'at ' + width);
  }
});

test('S4: the same set gives the same layout', () => {
  const set = { ...bigSet(40, 60), width: 866 };
  assert.equal(focusLayout(set).lines.length, 60);
  assert.deepEqual(focusLayout(set), focusLayout(set));
});

test('S4: the zoom of the focus is larger on a wide stage, goes down for a wide box on a phone, and never goes under the level that shows the members', () => {
  assert.ok(focusZoom(1040, 400) > 1);
  assert.ok(focusZoom(390, 280) > 0.9);
  assert.equal(focusZoom(390, 400), 0.9);
  assert.equal(focusZoom(390, 900), 0.9);
});
