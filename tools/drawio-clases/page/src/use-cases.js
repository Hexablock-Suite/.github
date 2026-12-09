// use-cases.js finds the use cases that reach one class of the model, and the flow of one use case.
// It is a plain script with no DOM access and no module syntax.
// The build puts it into the page as it is, and the tests run it with its own scope.

const USE_CASE = 'use case';
// The walk goes up through these edges: the `from` end depends on the `to` end.
// The flow of a use case goes down through the same edges.
const UP_KINDS = ['use', 'aggregation', 'composition'];
// The walk goes forward through these edges, only before it goes up.
// The flow of a use case crosses them backwards, from the port to its adapter.
const FORWARD_KINDS = ['implements', 'extends'];

function isUseCase(type) {
  return type.stereotypes.includes(USE_CASE);
}

// useCasePaths gives the use cases that reach the type `id`, each with its shortest path.
// A path lists type ids, from the chosen type to the use case.
// The walk first crosses the implements and extends edges of the chosen type, because nobody uses an adapter directly.
// Then it goes up to the types that depend on the one it stands on.
// It never crosses an implements or extends edge backwards, because that leads to a sibling adapter.
// A use case ends the walk: it is listed, and the walk does not go up from it.
// A chosen use case has no list.
// The list goes by path length, then by name.
function useCasePaths(model, id) {
  const byId = new Map(model.types.map((t) => [t.id, t]));
  const start = byId.get(id);
  if (!start || isUseCase(start)) return [];
  const forward = new Map(), up = new Map();
  for (const e of model.edges) {
    if (FORWARD_KINDS.includes(e.kind)) (forward.get(e.from) || forward.set(e.from, []).get(e.from)).push(e.to);
    else if (UP_KINDS.includes(e.kind)) (up.get(e.to) || up.set(e.to, []).get(e.to)).push(e.from);
  }
  const named = (ids) => (ids || []).filter((x) => byId.has(x)).sort((a, b) => byId.get(a).name.localeCompare(byId.get(b).name));
  // A step is a type in one phase: `high` is false while the walk only crossed implements and extends edges.
  const seen = new Set([id + '/low']);
  const queue = [{ id, high: false, prev: null }];
  const found = new Map();
  const pathOf = (step) => {
    const path = [];
    for (let s = step; s; s = s.prev) path.unshift(s.id);
    return path;
  };
  for (let i = 0; i < queue.length; i++) {
    const step = queue[i];
    if (step.prev && isUseCase(byId.get(step.id))) {
      if (!found.has(step.id)) found.set(step.id, pathOf(step));
      continue;
    }
    const visit = (to, high) => {
      const key = to + (high ? '/high' : '/low');
      if (seen.has(key)) return;
      seen.add(key);
      queue.push({ id: to, high, prev: step });
    };
    if (!step.high) for (const to of named(forward.get(step.id))) visit(to, false);
    for (const from of named(up.get(step.id))) visit(from, true);
  }
  return [...found].map(([useCase, path]) => ({ id: useCase, path }))
    .sort((a, b) => a.path.length - b.path.length || byId.get(a.id).name.localeCompare(byId.get(b.id).name));
}

// useCaseFlow gives the flow of the use case `id`: its source, its drawn views, its steps and its edges.
// A use case with one or more views whose name starts with «flow-» has a drawn flow (drawnFlow).
// A use case with no such view has a computed flow (computedFlow).
// A step is one type with the edge that reached it first. The step of the use case comes first and has no edge.
// The edges are indexes into model.edges.
// An id that is not a use case gives no flow.
const FLOW_VIEW = 'flow-';
function useCaseFlow(model, id) {
  const byId = new Map(model.types.map((t) => [t.id, t]));
  const start = byId.get(id);
  if (!start || !isUseCase(start)) return { source: null, views: [], steps: [], edges: [] };
  const views = start.views.filter((v) => v.startsWith(FLOW_VIEW));
  return views.length ? drawnFlow(model, start, views) : computedFlow(model, byId, start);
}

// drawnFlow gives the flow that the team drew.
// The flow has the use case and every type that one of its flow- views draws.
// The edges are the edges that one of these views draws.
// The use case comes first, then the other types by name. No step has an edge.
function drawnFlow(model, start, views) {
  const drawn = (x) => x.views.some((v) => views.includes(v));
  const others = model.types.filter((t) => t !== start && drawn(t)).sort((a, b) => a.name.localeCompare(b.name));
  const ids = new Set([start.id, ...others.map((t) => t.id)]);
  const edges = [];
  model.edges.forEach((e, i) => { if (drawn(e) && ids.has(e.from) && ids.has(e.to)) edges.push(i); });
  return { source: 'drawn', views, steps: [start, ...others].map((t) => ({ id: t.id, edge: null })), edges };
}

// computedFlow gives a strict flow from the edges, for a use case that has no drawn flow.
// Down: the walk starts at the use case.
// It goes through the use, aggregation and composition edges, from the `from` end to the `to` end.
// A layer 2 type is a port. The walk also takes each type that implements or extends a port, and it goes on from that type.
// The walk takes no implementations of a type in another layer.
// The walk takes no implementations of an interface or a base class of the use case itself, because they are other use cases.
// A layer 1 type is in the flow, but the walk does not go on from it.
// Another use case is in the flow, but the walk does not go on from it.
// Up: the flow also has the callers of the use case, the `from` end of each use, aggregation or composition edge to it.
// The walk takes a caller only in layer 3 or 4, and it goes on up from that caller. It never takes another use case.
// The steps come in walk order, down first and then up. The next types of one step come by name.
// The edges are all the edges that the walk crosses, also an edge to a type that the flow already has.
function computedFlow(model, byId, start) {
  const down = new Map(), sub = new Map(), up = new Map();
  const add = (map, key, to, i) => (map.get(key) || map.set(key, []).get(key)).push({ to, i });
  model.edges.forEach((e, i) => {
    if (!byId.has(e.from) || !byId.has(e.to)) return;
    if (UP_KINDS.includes(e.kind)) { add(down, e.from, e.to, i); add(up, e.to, e.from, i); }
    else if (FORWARD_KINDS.includes(e.kind)) add(sub, e.to, e.from, i);
  });
  const own = new Set(model.edges.filter((e) => e.from === start.id && FORWARD_KINDS.includes(e.kind)).map((e) => e.to));
  const byName = (a, b) => byId.get(a.to).name.localeCompare(byId.get(b.to).name) || a.i - b.i;
  const steps = [{ id: start.id, edge: null }], seen = new Set([start.id]), edges = new Set();
  const take = (n) => {
    edges.add(n.i);
    if (seen.has(n.to)) return;
    seen.add(n.to);
    steps.push({ id: n.to, edge: n.i });
  };
  for (let k = 0; k < steps.length; k++) {
    const here = byId.get(steps[k].id);
    if (k > 0 && (isUseCase(here) || here.layer === 1)) continue;
    const next = (down.get(here.id) || []).slice();
    if (k > 0 && here.layer === 2 && !own.has(here.id)) next.push(...(sub.get(here.id) || []));
    for (const n of next.sort(byName)) take(n);
  }
  const callers = [start.id], climbed = new Set(callers);
  for (let k = 0; k < callers.length; k++) {
    for (const n of (up.get(callers[k]) || []).slice().sort(byName)) {
      const t = byId.get(n.to);
      if (isUseCase(t) || t.layer < 3) continue;
      take(n);
      if (climbed.has(n.to)) continue;
      climbed.add(n.to);
      callers.push(n.to);
    }
  }
  return { source: 'computed', views: [], steps, edges: [...edges].sort((a, b) => a - b) };
}
