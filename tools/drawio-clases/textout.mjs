// textout.mjs holds what the text outputs share. The text outputs are mermaid.mjs and d2.mjs.
// It gives the content of one class view, one plain id for each type, and the marks of a type and of a member.
// It also holds the command that writes or checks the files of one output.
import fs from 'node:fs';
import path from 'node:path';
import { readJson, stereotypeMarks } from './gen.mjs';

// The Clean layers, from the outer layer to the inner layer. A text output draws them in this order.
export const LAYER_ORDER = [4, 3, 2, 1];
export const LAYER_TITLES = { 4: 'Frameworks and drivers', 3: 'Interface adapters', 2: 'Use cases', 1: 'Entities' };

export const clean = (s) => String(s).replace(/\s+/g, ' ').trim();
export const plural = (n, one, many = one + 's') => n + ' ' + (n === 1 ? one : many);

// plainIds gives each type one id of letters, digits and "_" only. Mermaid reads no other id.
// d2.mjs puts the same id in quotes. D2 needs no plain id, but a type then has one id in both outputs.
export function plainIds(types) {
  const ids = new Map();
  const taken = new Set();
  for (const t of types) {
    let base = t.id.replace(/[^A-Za-z0-9_]/g, '_');
    if (!/^[A-Za-z_]/.test(base)) base = 'T_' + base;
    let id = base;
    for (let n = 2; taken.has(id); n += 1) id = base + '_' + n;
    taken.add(id);
    ids.set(t.id, id);
  }
  return ids;
}

export const typeParamsText = (t) =>
  t.typeParams?.length
    ? '<' + t.typeParams.map((p) => p.name + (p.constraint ? ' extends ' + p.constraint : '') + (p.default ? ' = ' + p.default : '')).join(', ') + '>'
    : '';

// A planned member starts with its «Sprint N» or «planned», as in gen.mjs.
export const planMark = (m) => (m.planned ? '«' + (m.sprint ?? 'planned') + '» ' : '');

// hasPlanned tells if the model has a planned type, a planned member or a planned line.
// An index explains the planned marks only then.
export const hasPlanned = (model) =>
  model.types.some((t) => t.status === 'planned' || [...(t.attrs ?? []), ...(t.ops ?? [])].some((m) => m.planned)) || model.edges.some((e) => e.status === 'planned');

// marksOf gives the stereotypes of gen.mjs. A text output has no italic class name, so an abstract class also gets «abstract».
export function marksOf(t) {
  const marks = stereotypeMarks(t);
  if (t.abstract && !marks.includes('abstract')) marks.push('abstract');
  return marks;
}

// viewIdsOf lists the class views that draw a type or a line.
export const viewIdsOf = (model) => [...new Set([...model.types.flatMap((t) => t.views), ...model.edges.flatMap((e) => e.views)])].sort();

// viewContent gives what one class view draws: its types, the ends of its lines and the lines that the view draws.
export function viewContent(view, model) {
  const edges = model.edges.filter((e) => e.views.includes(view));
  const shown = new Set(model.types.filter((t) => t.views.includes(view)).map((t) => t.id));
  for (const e of edges) shown.add(e.from).add(e.to);
  return { types: model.types.filter((t) => shown.has(t.id)), edges };
}

// generatedIn lists the files of a directory that one text output wrote.
// markers maps a file extension to the first line of a generated file with that extension.
function generatedIn(dir, markers) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((name) => {
      const marker = markers[path.extname(name)];
      return marker !== undefined && fs.readFileSync(path.join(dir, name), 'utf8').startsWith(marker + '\n');
    })
    .sort();
}

// exportCommand runs one text output: <model.json> <out-dir> [--check].
// render gives the files of a model: a map from file name to text.
// The export removes only a stale file that starts with its marker. --check writes nothing.
export function exportCommand(argv, { usage, render, markers }) {
  const args = argv.filter((a) => a !== '--check');
  const check = args.length !== argv.length;
  if (args.length !== 2 || args.some((a) => a.startsWith('--'))) {
    console.error(usage);
    return 2;
  }
  const [modelPath, outDir] = args;
  let files;
  try {
    files = render(readJson(modelPath));
  } catch (e) {
    console.error('error: ' + e.message.split('\n')[0]);
    return 1;
  }
  const names = [...files.keys()].sort();
  const stale = generatedIn(outDir, markers).filter((name) => !files.has(name));
  if (check) {
    const problems = [];
    for (const name of names) {
      const file = path.join(outDir, name);
      if (!fs.existsSync(file)) problems.push(name + ' is missing');
      else if (fs.readFileSync(file, 'utf8') !== files.get(name)) problems.push(name + ' differs');
    }
    for (const name of stale) problems.push(name + ' is extra');
    for (const p of problems.sort()) console.error('stale: ' + p);
    if (problems.length) {
      console.error('error: ' + plural(problems.length, 'file does', 'files do') + ' not match the model; run the export again');
      return 1;
    }
    console.log('ok: ' + plural(names.length, 'file matches', 'files match') + ' the model');
    return 0;
  }
  fs.mkdirSync(outDir, { recursive: true });
  for (const name of stale) fs.rmSync(path.join(outDir, name));
  for (const name of names) fs.writeFileSync(path.join(outDir, name), files.get(name));
  console.log(outDir + ': ' + plural(names.length, 'file') + (stale.length ? ', ' + plural(stale.length, 'stale file') + ' removed' : ''));
  return 0;
}
