// tiny-model.mjs gives the smallest type and line that the tests of the text outputs put in a model.
// It also gives a model with no planned mark.
export const type = (id, extra = {}) => ({
  id,
  name: id,
  kind: 'class',
  abstract: false,
  status: 'code',
  sprint: null,
  stereotypes: [],
  layer: 1,
  part: 'core',
  file: 'src/domain/' + id + '.ts',
  line: 7,
  typeParams: [],
  attrs: [],
  ops: [],
  values: [],
  alias: null,
  views: [],
  requirement: null,
  ...extra,
});
export const edge = (from, to, kind, label = null, extra = {}) => ({ from, to, kind, label, pattern: null, status: 'code', views: [], ...extra });

// withoutPlanned gives a copy of a model with no planned type, no planned member and no planned line.
export function withoutPlanned(model) {
  const types = model.types.filter((t) => t.status !== 'planned').map((t) => ({ ...t, attrs: t.attrs.filter((m) => !m.planned), ops: t.ops.filter((m) => !m.planned) }));
  const ids = new Set(types.map((t) => t.id));
  return { ...model, types, edges: model.edges.filter((e) => e.status !== 'planned' && ids.has(e.from) && ids.has(e.to)) };
}
