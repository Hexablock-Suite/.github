// tiny-model.mjs gives the smallest type and line that the tests of the text outputs put in a model.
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
