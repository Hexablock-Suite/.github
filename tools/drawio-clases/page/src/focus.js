// focus.js lays out the focus view: the lit types only, in rows, one band per layer.
// It gives the shape of one density of the positions file, so the page draws the focus with the code that draws the full diagram.
// It is a plain script with no DOM access and no module syntax.
// The build puts it into the page as it is, and the tests run it with its own scope.
//
// A row is one line of boxes. A gutter is the room between two rows, and a gap is the room between two boxes of a row.
// A trunk is the shared path of the lines of one kind into one side of one type, as in the full diagram.
// A trunk crosses a row in one gap, and it changes its place in a gutter, on a track of its own.

const FOCUS = {
  // The default zoom goes up to maxK. minK is the lowest zoom that shows the members (LOD2 of app.js).
  minK: 0.9, maxK: 1.2,
  // margin is the room around the bands, and side is the room between a band and its boxes. A narrow stage uses the smaller values.
  margin: 14, side: 18, smallMargin: 5, smallSide: 9,
  // gap is the least room between two boxes, and bandGap the room between two bands.
  gap: 28, bandGap: 14,
  // pad is the room between a row and the first track. It holds an arrowhead or a diamond, and the mark or the tab of a box.
  pad: 24,
  // Two tracks of a gutter keep track units between them, and two trunks that cross a row keep lane units.
  // Many lines move closer, so they take at most maxGutter in height and maxCross of the width.
  track: 7, lane: 5, maxGutter: 260, maxCross: 0.3,
  // clear is the room between a line and a box beside it.
  clear: 6,
};

// focusOrder puts the types in drawing order: layer 4 first, then the order of the flow, then the name.
// steps is the flow of a use case. Another set has no flow.
function focusOrder(types, steps) {
  const at = new Map((steps || []).map((s, i) => [s.id, i]));
  const rank = (t) => (at.has(t.id) ? at.get(t.id) : at.size);
  return types.slice().sort((a, b) => b.layer - a.layer || rank(a) - rank(b) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

// focusZoom gives the default zoom for a stage width in pixels. widest is the width of the widest box.
// A phone takes a lower zoom, so a wide box fits. The zoom never hides the members.
function focusZoom(stageWidth, widest) {
  return Math.min(FOCUS.maxK, Math.max(FOCUS.minK, stageWidth / (widest + 64)));
}

// spread gives a place to each item of a list in [lo, hi], near the place that it wants, in the same order.
// Two places keep dist between them, or less when the room is too small.
function spread(wants, lo, hi, dist) {
  const n = wants.length;
  const d = n > 1 ? Math.min(dist, Math.max(0, hi - lo) / (n - 1)) : 0;
  const out = [];
  wants.forEach((w, i) => out.push(Math.max(i ? out[i - 1] + d : lo, w)));
  for (let i = n - 1; i >= 0; i--) out[i] = Math.min(out[i], i === n - 1 ? hi : out[i + 1] - d);
  return out;
}

// dodge moves the place x a little when another line already takes it. taken holds the places of the other lines.
function dodge(x, lo, hi, taken) {
  const half = FOCUS.lane / 2, near = taken.filter((z) => Math.abs(z - x) < 4 * FOCUS.lane);
  const room = (v) => Math.min(half, ...near.map((z) => Math.abs(z - v)));
  let best = x;
  for (const d of [1, -1, 2, -2, 3, -3]) {
    if (room(best) >= half) break;
    const v = Math.min(hi, Math.max(lo, x + d * half));
    if (room(v) > room(best) + 0.1) best = v;
  }
  return best;
}

const meanOf = (list) => list.reduce((s, x) => s + x, 0) / list.length;
const halfUnit = (x) => Math.round(x * 2) / 2;

// trunksOf groups the edges into trunks. A trunk holds the edges of one kind that reach one type from one side.
// lo and hi are the first and the last place of its types in the drawing order.
function trunksOf(boxes, edges) {
  const at = new Map(boxes.map((b, i) => [b.id, i]));
  const trunks = new Map();
  for (const e of edges) {
    if (e.from === e.to || !at.has(e.from) || !at.has(e.to)) continue;
    const a = at.get(e.from), b = at.get(e.to), key = e.to + '|' + e.style + '|' + (a < b);
    if (!trunks.has(key)) trunks.set(key, { to: e.to, edges: [], lo: b, hi: b });
    const t = trunks.get(key);
    t.edges.push(e);
    t.lo = Math.min(t.lo, a);
    t.hi = Math.max(t.hi, a);
  }
  return [...trunks.values()];
}

// wrapRows cuts the boxes into rows of the width inner. A layer starts a new row.
// A row keeps room for the trunks that cross it: the trunks with one end before the row and one end after it.
// step is the room of one such trunk. It shrinks when many trunks cross the row.
// A box that is wider than inner makes its own row wider. w is the width of the row.
function wrapRows(boxes, trunks, inner) {
  const rows = [];
  for (let s = 0; s < boxes.length;) {
    let end = s, step = 0, w = inner;
    for (let t = s, sum = 0; t < boxes.length && boxes[t].layer === boxes[s].layer; t++) {
      sum += boxes[t].w + (t > s ? FOCUS.gap : 0);
      if (t > s && sum > inner) break;
      const cross = trunks.filter((x) => x.lo < s && x.hi > t).length;
      const want = Math.min(FOCUS.lane, inner * FOCUS.maxCross / cross);
      // A longer row can fit when a shorter one does not, because its last box can end a trunk.
      const fits = !cross || sum + cross * want + 2 * FOCUS.clear <= inner;
      if (t > s && !fits) continue;
      end = t;
      if (sum > inner) w = sum + (cross ? cross * want + 2 * FOCUS.clear : 0);
      step = !cross ? 0 : fits || sum > inner ? want : Math.max(0, (inner - sum - 2 * FOCUS.clear) / cross);
    }
    const own = boxes.slice(s, end + 1);
    rows.push({ layer: boxes[s].layer, boxes: own, step, w, h: Math.max(...own.map((b) => b.h)), first: !s || boxes[s - 1].layer !== boxes[s].layer });
    s = end + 1;
  }
  return rows;
}

// planTrunks gives each trunk the gutters that it uses, and the ports where its lines leave and enter the boxes.
// Gutter g is over row g. A line between two boxes of one row turns over that row.
// In the first row of a band it turns under the row, because the band label is over it.
// g0 and g1 are the first and the last gutter of the trunk. The trunk crosses each row between them.
// One part of the trunk sits in each gutter. above and below hold the places where the trunk comes in from the rows on both sides.
function planTrunks(trunks, rows, rowOf, middle) {
  const plan = { gutters: Array.from({ length: rows.length + 1 }, () => []), crossing: rows.map(() => []), ports: new Map() };
  for (const r of rows) for (const b of r.boxes) plan.ports.set(b.id, { over: [], under: [] });
  for (const t of trunks) {
    const end = rowOf.get(t.to), from = t.edges.map((e) => rowOf.get(e.from));
    const first = Math.min(...from), last = Math.max(...from);
    // A trunk that enters its type from below goes up.
    t.up = last > end || (first === end && rows[end].first);
    t.g0 = t.up ? end + 1 : Math.min(first + 1, end);
    t.g1 = t.up ? Math.max(last, end + 1) : end;
    t.parts = new Map();
    t.cross = new Map();
    for (let g = t.g0; g <= t.g1; g++) {
      const part = { above: [], below: [], x0: 0, x1: 0, track: 0, y: 0 };
      t.parts.set(g, part);
      plan.gutters[g].push(part);
      if (g < t.g1) plan.crossing[g].push(t);
    }
    const sources = meanOf(t.edges.map((e) => middle.get(e.from))), target = middle.get(t.to);
    // aim is the place that the trunk goes to, from the top down.
    t.aim = t.up ? sources : target;
    t.port = { t, aim: sources, x: 0 };
    plan.ports.get(t.to)[t.up ? 'under' : 'over'].push(t.port);
    t.starts = new Map();
    for (const e of t.edges) {
      const r = rowOf.get(e.from), under = r === end ? t.up : r < end;
      const start = { t, aim: target, x: 0, g: under ? r + 1 : r, under };
      plan.ports.get(e.from)[under ? 'under' : 'over'].push(start);
      t.starts.set(e, start);
    }
  }
  return plan;
}

// placeRow gives each box of row i its place from the left, and puts the crossing trunks and the ports of the row.
// The rows come from the top down, so a trunk keeps its place from the row above when it can.
function placeRow(row, i, plan, middle, place, left, side) {
  const n = row.boxes.length, right = left + row.w;
  const comesAt = (t) => { const a = t.parts.get(i).above; return a.length ? meanOf(a) : t.aim; };
  // A slot is a gap, or the room at one end of the row. A trunk takes the slot that makes its way the shortest.
  const slots = Array.from({ length: n + 1 }, () => []);
  for (const t of plan.crossing[i]) {
    const now = comesAt(t);
    let best = 0, low = Infinity;
    for (let j = 0; j <= n; j++) {
      const a = j ? middle.get(row.boxes[j - 1].id) + row.boxes[j - 1].w / 2 : left, b = j < n ? middle.get(row.boxes[j].id) - row.boxes[j].w / 2 : right;
      const x = Math.min(b, Math.max(a, now)), cost = Math.abs(x - now) + Math.abs(x - t.aim) / 2;
      if (cost < low) { low = cost; best = j; }
    }
    slots[best].push({ t, now });
  }
  // A line from above and another line to this row can stand at one place in the gutter. Then the second one moves a little.
  const inGutter = plan.gutters[i].flatMap((p) => p.above.map((v) => [p, v]));
  // places holds the wanted places of one list, and m is the place of this trunk in it.
  const free = (t, places, m, lo, hi) => {
    const own = t.parts.get(i), x = dodge(places[m], lo, hi, [...inGutter.filter(([p]) => p !== own).map((z) => z[1]), ...places.filter((_, j) => j > m)]);
    inGutter.push([null, x]);
    return x;
  };
  // The side of the band is a part of the slot at each end.
  const ends = [];
  let x = left;
  row.boxes.forEach((b, j) => {
    const need = slots[j].length ? slots[j].length * row.step + 2 * FOCUS.clear : 0;
    const at = Math.round(x + (j ? Math.max(FOCUS.gap, need) : Math.max(0, need - side)));
    ends.push([j ? x : left - side, at]);
    place.set(b.id, at);
    x = at + b.w;
  });
  ends.push([x, right + side]);
  slots.forEach((list, j) => {
    const [a, b] = ends[j], c = Math.min(FOCUS.clear, (b - a) / 3);
    list.sort((p, q) => p.now - q.now || p.t.aim - q.t.aim);
    spread(list.map((l) => l.now), a + c, b - c, FOCUS.lane).forEach((_, m, places) => {
      const t = list[m].t, v = free(t, places, m, a + c, b - c);
      t.cross.set(i, v);
      t.parts.get(i).below.push(v);
      t.parts.get(i + 1).above.push(v);
    });
  });
  for (const b of row.boxes) {
    const edge = Math.min(20, b.w / 4), x0 = place.get(b.id);
    for (const under of [false, true]) {
      // The ports keep clear of a plate at the right end of the side, while the rest of the side holds them.
      const plate = (under ? b.under : b.over) || 0, count = plan.ports.get(b.id)[under ? 'under' : 'over'].length;
      const tight = plate && b.w - plate - 16 >= FOCUS.track * (count - 1);
      // A choice puts the tab «dependency» at the left end of the top, so a port also keeps clear of that end when it can.
      const tab = !under && !tight && b.w - 80 - edge >= 18 * (count - 1);
      const lo = x0 + (tight ? 8 : tab ? 80 : edge), hi = x0 + b.w - (tight ? plate + 8 : edge);
      const list = plan.ports.get(b.id)[under ? 'under' : 'over'].map((p) => ({ p, now: under || !p.t.parts.get(i).above.length ? p.aim : comesAt(p.t) }));
      list.sort((p, q) => p.now - q.now);
      spread(list.map((l) => l.now), lo, hi, 18).forEach((wish, m, places) => {
        const { p } = list[m], v = under ? wish : free(p.t, places, m, lo, hi);
        p.x = v;
        p.t.parts.get(under ? i + 1 : i)[under ? 'above' : 'below'].push(v);
      });
    }
  }
}

// giveTracks puts the parts of one gutter on tracks, in an order that gives few crossings. It gives the count of the tracks.
// A trunk that goes straight down needs no track.
function giveTracks(parts) {
  for (const p of parts) { p.x0 = Math.min(...p.above, ...p.below); p.x1 = Math.max(...p.above, ...p.below); }
  const turns = parts.filter((p) => p.x1 - p.x0 > 0.5);
  // cost counts the crossings when a is over b. Two vertical runs at one place would lie on each other, so that costs more.
  const cost = (a, b) => b.above.filter((x) => x > a.x0 && x < a.x1).length + a.below.filter((x) => x > b.x0 && x < b.x1).length +
    (b.above.some((x) => a.below.some((z) => Math.abs(x - z) < 3)) ? 8 : 0);
  for (let pass = 0, moved = true; moved && pass < 20; pass++) {
    moved = false;
    for (let i = 1; i < turns.length; i++) {
      if (cost(turns[i], turns[i - 1]) >= cost(turns[i - 1], turns[i])) continue;
      [turns[i - 1], turns[i]] = [turns[i], turns[i - 1]];
      moved = true;
    }
  }
  turns.forEach((p, i) => {
    for (const q of turns.slice(0, i)) if (q.x0 < p.x1 + FOCUS.track && p.x0 < q.x1 + FOCUS.track) p.track = Math.max(p.track, q.track + 1);
  });
  return turns.length ? Math.max(...turns.map((p) => p.track)) + 1 : 0;
}

// pathOf gives the points of one line: from its first box, along the trunk, to its second box.
function pathOf(t, e, boxes) {
  const start = t.starts.get(e), a = boxes[e.from], b = boxes[e.to];
  // A line of a trunk that goes up walks the gutters from the bottom.
  const way = t.up ? -1 : 1, goal = t.up ? t.g0 : t.g1;
  const p = [[start.x, start.under ? a[1] + a[3] : a[1]]];
  for (let g = start.g; ; g += way) {
    const next = g === goal ? t.port.x : t.cross.get(t.up ? g - 1 : g);
    p.push([p[p.length - 1][0], t.parts.get(g).y], [next, t.parts.get(g).y]);
    if (g === goal) break;
  }
  p.push([t.port.x, t.up ? b[1] + b[3] : b[1]]);
  // A point in the middle of a straight run goes away.
  const out = [];
  for (const q of p.map((z) => z.map(halfUnit))) {
    const n = out.length;
    if (n && out[n - 1][0] === q[0] && out[n - 1][1] === q[1]) continue;
    if (n > 1 && ((out[n - 2][0] === out[n - 1][0] && out[n - 1][0] === q[0]) || (out[n - 2][1] === out[n - 1][1] && out[n - 1][1] === q[1]))) out[n - 1] = q;
    else out.push(q);
  }
  return out;
}

// placeLabels gives each line with a label the point lb of that label, as the page draws it.
// A label sits on its line near the arrowhead. A line of a shared trunk keeps its label on its own first runs, so the label names one line.
// The first place that covers no box and no other label wins.
const PLATE = { h: 13, dx: 4, dy: 9 };
function placeLabels(lines, boxes) {
  const hits = (a, b) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];
  const plates = [];
  for (const l of lines) {
    if (!l.lw) continue;
    const runs = l.p.slice(1).map((q, k) => [l.p[k], q]);
    const spots = [];
    for (const [[ax, ay], [bx, by]] of l.shared ? runs.slice(0, 3) : runs.reverse()) {
      const flat = ay === by, len = Math.abs(bx - ax) + Math.abs(by - ay);
      for (const f of flat ? [0.5, 0.25, 0.75, 0, 1] : [1 - Math.min(0.5, 24 / len), 0.5, Math.min(0.5, 24 / len)]) {
        spots.push([ax + (bx - ax) * f - l.lw / 2, ay + (by - ay) * f - PLATE.h / 2, l.lw, PLATE.h, flat]);
      }
    }
    // A label reads best on a horizontal run.
    spots.sort((a, b) => b[4] - a[4]);
    const free = spots.filter((s) => !boxes.some((b) => hits(s, b)));
    const best = free.find((s) => !plates.some((q) => hits(s, q))) || free[0] || spots[0];
    plates.push(best);
    l.lb = [halfUnit(best[0] + PLATE.dx), halfUnit(best[1] + PLATE.dy)];
  }
}

// focusLayout gives the rectangles of the bands and the boxes, and the path of each line.
// boxes holds the lit types in drawing order, each with its id, its layer and its size.
// over and under give the width of a plate at the right end of the top and of the bottom: the template box and the mark of a scenario.
// edges holds the lit edges. i is the edge index, style separates the kinds that look different, and lw is the width of the label plate.
// width is the width of the stage in units of the layout. tag is the height of the room for a band label.
function focusLayout({ boxes, edges, width, tag = 28 }) {
  const widest = Math.max(0, ...boxes.map((b) => b.w));
  const roomy = width >= widest + 2 * (FOCUS.margin + FOCUS.side);
  const margin = roomy ? FOCUS.margin : FOCUS.smallMargin, side = roomy ? FOCUS.side : FOCUS.smallSide;
  // Only a box that is wider than the stage makes its band, and so the layout, wider.
  const left = margin + side, trunks = trunksOf(boxes, edges), rows = wrapRows(boxes, trunks, width - 2 * left);
  const bandW = (layer) => Math.max(...rows.filter((r) => r.layer === layer).map((r) => r.w)) + 2 * side;
  // middle gives the middle of each box in a row with no trunk. It tells a trunk which way to go before the last places are known.
  const rowOf = new Map(), middle = new Map(), place = new Map();
  rows.forEach((r, i) => r.boxes.reduce((x, b) => {
    rowOf.set(b.id, i);
    middle.set(b.id, x + b.w / 2);
    return x + b.w + FOCUS.gap;
  }, left));
  const plan = planTrunks(trunks, rows, rowOf, middle);
  rows.forEach((r, i) => placeRow(r, i, plan, middle, place, left, side));

  // The tracks give the height of each gutter, and the gutters give the height of each band.
  const bands = [], out = {};
  let y = margin;
  rows.forEach((r, i) => {
    if (r.first) {
      bands.push({ layer: r.layer, x: margin, y, w: bandW(r.layer), h: 0, lb: [margin, y, bandW(r.layer), tag] });
      // An arrowhead under the band label stays visible.
      y += tag + 14;
    }
    for (const b of r.boxes) out[b.id] = [place.get(b.id), y, b.w, b.h];
    y += r.h;
    const parts = plan.gutters[i + 1], count = giveTracks(parts), last = i === rows.length - 1 || rows[i + 1].first;
    const step = Math.min(FOCUS.track, FOCUS.maxGutter / Math.max(1, count));
    for (const p of parts) p.y = y + FOCUS.pad + p.track * step;
    const tail = last ? FOCUS.bandGap : FOCUS.pad;
    y = halfUnit(y + FOCUS.pad + (count ? (count - 1) * step + tail : last ? 0 : FOCUS.pad / 2));
    if (!last) return;
    const band = bands[bands.length - 1];
    band.h = y - band.y;
    y += FOCUS.bandGap;
  });

  const lines = trunks.flatMap((t) => t.edges.map((e) => ({ i: e.i, p: pathOf(t, e, out), lw: e.lw, shared: t.edges.length > 1 }))).sort((a, b) => a.i - b.i);
  placeLabels(lines, Object.values(out));
  return { w: Math.max(...bands.map((b) => b.w)) + 2 * margin, h: y - FOCUS.bandGap + margin, bands, frames: [], boxes: out, lines: lines.map(({ i, p, lb }) => (lb ? { i, p, lb } : { i, p })) };
}
