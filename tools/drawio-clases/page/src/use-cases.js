// use-cases.js finds the use cases that reach one class of the model.
// It is a plain script with no DOM access and no module syntax.
// The build puts it into the page as it is, and the tests run it with its own scope.

const USE_CASE = 'use case';
// The walk goes up through these edges: the `from` end depends on the `to` end.
const UP_KINDS = ['use', 'aggregation', 'composition'];
// The walk goes forward through these edges, only before it goes up.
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
