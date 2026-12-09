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

// useCaseFlow gives the types and the edges that the use case `id` reaches when it runs.
// The walk starts at the use case.
// It goes down through the use, aggregation and composition edges, from the `from` end to the `to` end.
// A port, an interface or a base class does no work itself.
// So the walk also takes each type that implements or extends a type that it reaches, and it goes on from that type.
// Another use case ends the walk: the flow has it, but the walk does not go on from it.
// A step is one type with the edge that reached it first. The step of the use case comes first and has no edge.
// The steps come in walk order, and the next types of one step come by name.
// The edges are all the edges that the walk crosses, also an edge to a type that the flow already has.
// An id that is not a use case gives no steps and no edges.
function useCaseFlow(model, id) {
  const byId = new Map(model.types.map((t) => [t.id, t]));
  const start = byId.get(id);
  if (!start || !isUseCase(start)) return { steps: [], edges: [] };
  const next = new Map();
  const add = (from, to, i) => (next.get(from) || next.set(from, []).get(from)).push({ to, i });
  model.edges.forEach((e, i) => {
    if (!byId.has(e.from) || !byId.has(e.to)) return;
    if (UP_KINDS.includes(e.kind)) add(e.from, e.to, i);
    else if (FORWARD_KINDS.includes(e.kind)) add(e.to, e.from, i);
  });
  const byName = (a, b) => byId.get(a.to).name.localeCompare(byId.get(b.to).name) || a.i - b.i;
  const steps = [{ id, edge: null }], seen = new Set([id]), edges = new Set();
  for (let k = 0; k < steps.length; k++) {
    const here = steps[k].id;
    if (k > 0 && isUseCase(byId.get(here))) continue;
    for (const n of (next.get(here) || []).sort(byName)) {
      edges.add(n.i);
      if (seen.has(n.to)) continue;
      seen.add(n.to);
      steps.push({ id: n.to, edge: n.i });
    }
  }
  return { steps, edges: [...edges].sort((a, b) => a - b) };
}
