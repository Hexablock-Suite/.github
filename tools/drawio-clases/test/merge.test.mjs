// These tests call merge() and extract() of the generator on small inputs.
// Each test keeps its files in a fresh system temp directory.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extract } from '../extract.mjs';
import { checkModel, merge, report } from '../merge.mjs';
import { parseView } from '../views.mjs';

const MERGE = fileURLToPath(new URL('../merge.mjs', import.meta.url));
const scratch = mkdtempSync(path.join(tmpdir(), 'drawio-clases-merge-'));
after(() => rmSync(scratch, { recursive: true, force: true }));

let seq = 0;
const tmp = (name) => {
  seq += 1;
  return path.join(scratch, `${seq}-${name}`);
};

// The config puts every file of src/ in layer 2 of one part.
const config = (patterns = {}) => ({
  repo: 'mini',
  parts: [{ id: 'core', title: 'Core', layers: [1, 2, 3, 4] }],
  views: {},
  folders: [{ path: 'src/', layer: 2, part: 'core' }],
  patterns,
});

// A code type in the shape that extract() gives.
const codeType = (name, kind = 'class') => ({
  id: name,
  name,
  kind,
  abstract: false,
  exported: true,
  file: `src/${name}.ts`,
  line: 1,
  typeParams: [],
  attrs: [],
  ops: [],
  values: [],
  alias: null,
});
const code = (types, edges) => ({ repo: 'mini', head: 'abc1234', types, edges });

// The zone fill of each Clean layer in the earlier look, as views.mjs reads it.
const ZONE_FILL = { 1: '#f9f4dc', 2: '#efe7f8', 3: '#e2ebf8', 4: '#cfdcf3' };
// The zone fill of each Clean layer in the look of the app: the wash of its world tone (theme-tokens.json).
const WASH_FILL = { 1: '#FFD9BC', 2: '#C9EEDD', 3: '#F7C3C7', 4: '#CBE4F8' };

// A view with two boxes in one layer zone and one line between them. The zone is layer 2 unless layer names another one.
// The holder box sits on the left and the target box on the right.
// A diamond line has its marker at the holder. A use line has its arrowhead at the target.
// The texts sit just above the line, so they label it.
function viewHtml(from, to, kind, texts = [], layer = 2) {
  const box = (n, x) => `<!-- Class: ${n} -->\n<rect x="${x}" y="100" width="120" height="60" fill="#ffffff"/>\n<text x="${x + 60}" y="118" font-weight="600">${n}</text>`;
  const marker =
    kind === 'use'
      ? 'marker-end="url(#m-open)"'
      : kind === 'implements'
        ? 'marker-end="url(#m-triangle)" stroke-dasharray="5,4"'
        : `marker-start="url(#m-${kind === 'aggregation' ? 'diamond-hollow' : 'diamond-filled'})"`;
  const labels = texts.map((t, i) => `<text x="${200 + i * 50}" y="126">${t}</text>`).join('\n');
  return [
    '<svg><defs></defs>',
    `<!-- Layer zone ${layer} -->`,
    `<rect x="-20" y="80" width="480" height="100" fill="${ZONE_FILL[layer]}"/>`,
    box(from, 0),
    box(to, 300),
    `<!-- ${from} to ${to} -->`,
    `<line x1="120" y1="130" x2="300" y2="130" stroke="#333333" ${marker}/>`,
    labels,
    '</svg>',
  ].join('\n');
}
function view(name, from, to, kind, texts = [], layer = 2) {
  const dir = tmp('views');
  mkdirSync(dir);
  const file = path.join(dir, `${name}.html`);
  writeFileSync(file, viewHtml(from, to, kind, texts, layer));
  return parseView(file);
}

const edgesOf = (model, from, to) => model.edges.filter((e) => e.from === from && e.to === to);
const pick = ({ kind, label, pattern, status }) => ({ kind, label, pattern, status });

test('S3: a hollow diamond between a decorator and the interface that it implements gives the label decorate and the multiplicity', () => {
  // LoggingAspect holds the interface in the code. AuditAspect and RetryAspect hold it only in a view.
  // The view of AuditAspect prints the multiplicity in the label text, and the view of RetryAspect prints it alone.
  const c = code(
    [codeType('UseCase', 'interface'), codeType('LoggingAspect'), codeType('AuditAspect'), codeType('RetryAspect')],
    [
      { from: 'LoggingAspect', to: 'UseCase', kind: 'implements', label: null, viaAttr: false },
      { from: 'LoggingAspect', to: 'UseCase', kind: 'use', label: 'inner 1', viaAttr: true, multiplicity: '1' },
      { from: 'AuditAspect', to: 'UseCase', kind: 'implements', label: null, viaAttr: false },
      { from: 'RetryAspect', to: 'UseCase', kind: 'implements', label: null, viaAttr: false },
    ],
  );
  const views = [
    view('uc-1-contract', 'LoggingAspect', 'UseCase', 'aggregation', ['decorate', '1']),
    view('uc-2-audit', 'AuditAspect', 'UseCase', 'aggregation', ['wraps 1']),
    view('uc-3-retry', 'RetryAspect', 'UseCase', 'aggregation', ['wraps', '1']),
  ];
  const cfg = config({ 'LoggingAspect->UseCase': 'Decorator', 'AuditAspect->UseCase': 'Decorator', 'RetryAspect->UseCase': 'Decorator' });
  const { model } = merge(c, views, cfg);
  assert.deepEqual(edgesOf(model, 'LoggingAspect', 'UseCase').map(pick), [
    { kind: 'aggregation', label: 'decorate 1', pattern: 'Decorator', status: 'code' },
    { kind: 'implements', label: null, pattern: null, status: 'code' },
  ]);
  for (const from of ['AuditAspect', 'RetryAspect']) {
    assert.deepEqual(edgesOf(model, from, 'UseCase').map(pick), [
      { kind: 'aggregation', label: 'decorate 1', pattern: 'Decorator', status: 'planned' },
      { kind: 'implements', label: null, pattern: null, status: 'code' },
    ]);
  }
});

// extract() loads the TypeScript compiler from the node_modules of the repository, or from NODE_PATH.
const hasTypeScript = (() => {
  try {
    createRequire(path.join(scratch, 'package.json')).resolve('typescript');
    return true;
  } catch {
    return false;
  }
})();

test(
  'S3: an attribute typed by a type parameter with a constraint gives an attribute edge to the constraint',
  { skip: hasTypeScript ? false : 'TypeScript does not resolve; set NODE_PATH to a node_modules folder that holds it' },
  () => {
    const repo = tmp('repo');
    mkdirSync(path.join(repo, 'src'), { recursive: true });
    writeFileSync(path.join(repo, 'package.json'), '{ "name": "mini", "private": true }\n');
    writeFileSync(path.join(repo, 'tsconfig.json'), '{ "compilerOptions": { "strict": true, "target": "ES2022" }, "include": ["src"] }\n');
    writeFileSync(
      path.join(repo, 'src', 'scoring.ts'),
      [
        'export interface IScoringPolicy {',
        '  score(n: number): number;',
        '}',
        'export class ScoringDecorator<TInner extends IScoringPolicy> implements IScoringPolicy {',
        '  constructor(private readonly inner: TInner) {}',
        '  score(n: number): number {',
        '    return this.inner.score(n) + 1;',
        '  }',
        '}',
        'export class Holder<T> {',
        '  constructor(private readonly item: T) {}',
        '}',
        '',
      ].join('\n'),
    );
    const git = (...args) => execFileSync('git', ['-C', repo, '-c', 'user.name=test', '-c', 'user.email=test@example.invalid', ...args], { stdio: 'ignore' });
    git('init', '-q');
    git('remote', 'add', 'origin', 'https://example.invalid/mini.git');
    git('add', '.');
    git('commit', '-q', '-m', 'mini');

    const c = extract(repo);
    const uses = c.edges.filter((e) => e.kind === 'use').map(({ from, to, label, viaAttr, multiplicity }) => ({ from, to, label, viaAttr, multiplicity }));
    assert.deepEqual(uses, [{ from: 'ScoringDecorator', to: 'IScoringPolicy', label: 'inner 1', viaAttr: true, multiplicity: '1' }]);
    assert.equal(c.edges.filter((e) => e.from === 'Holder').length, 0);

    // The diamond of the view now joins a pair that the code holds.
    const views = [view('engine-4-sources', 'ScoringDecorator', 'IScoringPolicy', 'aggregation', ['decorate', '1'])];
    const { model } = merge(c, views, config({ 'ScoringDecorator->IScoringPolicy': 'Decorator' }));
    assert.deepEqual(edgesOf(model, 'ScoringDecorator', 'IScoringPolicy').map(pick), [
      { kind: 'aggregation', label: 'decorate 1', pattern: 'Decorator', status: 'code' },
      { kind: 'implements', label: null, pattern: null, status: 'code' },
    ]);
  },
);

test('previous behavior: a use line of a view next to implements on the same pair leaves no use edge', () => {
  const c = code(
    [codeType('Repo', 'interface'), codeType('Store')],
    [
      { from: 'Store', to: 'Repo', kind: 'implements', label: null, viaAttr: false },
      { from: 'Store', to: 'Repo', kind: 'use', label: 'inner 1', viaAttr: true, multiplicity: '1' },
    ],
  );
  const views = [view('store', 'Store', 'Repo', 'use', ['save()'])];
  const { model, notes } = merge(c, views, config({ 'Store->Repo': 'Decorator' }));
  assert.deepEqual(edgesOf(model, 'Store', 'Repo').map(pick), [{ kind: 'implements', label: null, pattern: null, status: 'code' }]);
  assert.deepEqual(notes.heritageUses, ['Store -> Repo: implements hides the code use "inner 1"']);
});

test('previous behavior: a diamond line with no entry in patterns stays a use and writes its note', () => {
  const c = code([codeType('Cache'), codeType('Clock')], [{ from: 'Cache', to: 'Clock', kind: 'use', label: 'clock 1', viaAttr: true, multiplicity: '1' }]);
  const views = [view('cache', 'Cache', 'Clock', 'aggregation', ['decorate', '1'])];
  const { model, notes } = merge(c, views, config());
  assert.deepEqual(edgesOf(model, 'Cache', 'Clock').map(pick), [{ kind: 'use', label: 'clock 1', pattern: null, status: 'code' }]);
  assert.deepEqual(notes.diamonds, ['Cache -> Clock (aggregation, cache): the config names no pattern; the line stays a use']);
});

test('previous behavior: an aggregation of another pattern and a composition keep the label of the code', () => {
  const c = code(
    [codeType('Engine'), codeType('Rules', 'interface'), codeType('Phase')],
    [
      { from: 'Engine', to: 'Phase', kind: 'use', label: 'phase 1', viaAttr: true, multiplicity: '1' },
      { from: 'Engine', to: 'Rules', kind: 'use', label: 'rules 1', viaAttr: true, multiplicity: '1' },
    ],
  );
  const views = [view('engine-rules', 'Engine', 'Rules', 'aggregation', ['rules', '1']), view('engine-phase', 'Engine', 'Phase', 'composition', ['phase', '1'])];
  const { model } = merge(c, views, config({ 'Engine->Rules': 'Strategy', 'Engine->Phase': 'Decorator' }));
  assert.deepEqual(model.edges.map(pick), [
    { kind: 'composition', label: 'phase 1', pattern: 'Decorator', status: 'code' },
    { kind: 'aggregation', label: 'rules 1', pattern: 'Strategy', status: 'code' },
  ]);
});

const stereotypesOf = (model, id) => model.types.find((t) => t.id === id).stereotypes;

test('S5c: a code interface with no operation keeps «interface» alone, with no «dataType»', () => {
  const { model, notes } = merge(code([codeType('MoveRequest', 'interface')], []), [], config());
  assert.deepEqual(stereotypesOf(model, 'MoveRequest'), ['interface']);
  assert.deepEqual(notes.noOps, []);
});

test('S5c: a union of literals gets the stereotype «enumeration»', () => {
  const union = { ...codeType('LevelProblem', 'union'), values: ["'too-many'", "'unknown'"] };
  const { model } = merge(code([union], []), [], config());
  assert.deepEqual(stereotypesOf(model, 'LevelProblem'), ['enumeration']);
});

test('previous behavior: a code class with no operation still gets «dataType»', () => {
  const { model, notes } = merge(code([codeType('MoveDto')], []), [], config());
  assert.deepEqual(stereotypesOf(model, 'MoveDto'), ['dataType']);
  assert.deepEqual(notes.noOps.map(({ type, mark }) => [type.id, mark]), [['MoveDto', 'dataType']]);
});

const withOp = (name) => ({ ...codeType(name), ops: [{ vis: '+', name: 'equals', params: [`other: ${name}`], ret: 'boolean', abstract: false, static: false }] });

test('#15: the stereotypes map of the config gives its stereotype to a code class with operations', () => {
  const { model, notes } = merge(code([withOp('Rank')], []), [], { ...config(), stereotypes: { Rank: 'value object' } });
  assert.deepEqual(stereotypesOf(model, 'Rank'), ['value object']);
  assert.deepEqual(notes.stereotypeIgnored, []);
});

test('#15: a name of the stereotypes map with no code class with operations is listed as not applied', () => {
  const { model, notes } = merge(code([codeType('MoveDto')], []), [], { ...config(), stereotypes: { MoveDto: 'value object', Gone: 'value object' } });
  assert.deepEqual(stereotypesOf(model, 'MoveDto'), ['dataType']);
  assert.deepEqual(notes.stereotypeIgnored, ['MoveDto: no code class with operations has this name', 'Gone: no code class with operations has this name']);
});

test('previous behavior: stereotypeFor still marks only a code class with no operation', () => {
  const { model, notes } = merge(code([withOp('AppModule')], []), [], { ...config(), stereotypeFor: { AppModule: 'module' } });
  assert.deepEqual(stereotypesOf(model, 'AppModule'), []);
  assert.deepEqual(notes.stereotypeIgnored, ['AppModule: no code class with no operation has this name']);
});

// The options of a test that calls extract(). It skips when TypeScript does not resolve.
const needsTypeScript = { skip: hasTypeScript ? false : 'TypeScript does not resolve; set NODE_PATH to a node_modules folder that holds it' };

// Write a small repository with these files and commit it, so extract() reads it at HEAD.
// The keys are repository-relative paths. The tsconfig reads src/ and app/ and keeps JSX as it is.
function miniRepo(files) {
  const repo = tmp('repo');
  mkdirSync(repo, { recursive: true });
  writeFileSync(path.join(repo, 'package.json'), '{ "name": "mini", "private": true }\n');
  writeFileSync(
    path.join(repo, 'tsconfig.json'),
    '{ "compilerOptions": { "strict": true, "target": "ES2022", "jsx": "preserve" }, "include": ["src", "app"] }\n',
  );
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(repo, rel)), { recursive: true });
    writeFileSync(path.join(repo, rel), text);
  }
  const git = (...args) => execFileSync('git', ['-C', repo, '-c', 'user.name=test', '-c', 'user.email=test@example.invalid', ...args], { stdio: 'ignore' });
  git('init', '-q');
  git('remote', 'add', 'origin', 'https://example.invalid/mini.git');
  git('add', '.');
  git('commit', '-q', '-m', 'mini');
  return repo;
}

const usesFrom = (c, from) =>
  c.edges.filter((e) => e.from === from && e.kind === 'use').map(({ to, label, viaAttr, multiplicity }) => ({ to, label, viaAttr, multiplicity }));

test('A1: a use inside a module function or an arrow const of the same file counts for the member that calls it', needsTypeScript, () => {
  const repo = miniRepo({
    'src/domain/level-status.ts': 'export class LevelStatus {\n  static ofEach(n: number): number[] {\n    return [n];\n  }\n}\n',
    'src/domain/tally.ts': 'export class Tally {\n  constructor(readonly n: number) {}\n}\n',
    'src/domain/achievement-goal.ts': [
      "import { LevelStatus } from './level-status';",
      "import { Tally } from './tally';",
      '',
      '// The recursive call checks that the walk stops.',
      'function wonCountOf(n: number): number {',
      '  if (n > 9) return wonCountOf(n - 1);',
      '  return LevelStatus.ofEach(n).length;',
      '}',
      'const tallyOf = (n: number) => new Tally(n);',
      '',
      'export class LevelsWon {',
      '  isReachedBy(n: number): boolean {',
      '    return wonCountOf(n) > 0;',
      '  }',
      '  count(n: number): number {',
      '    return tallyOf(n).n;',
      '  }',
      '}',
      '',
    ].join('\n'),
  });
  const c = extract(repo);
  assert.deepEqual(usesFrom(c, 'LevelsWon'), [
    { to: 'LevelStatus', label: 'isReachedBy()', viaAttr: false, multiplicity: null },
    { to: 'Tally', label: '«create»', viaAttr: false, multiplicity: null },
  ]);
  assert.deepEqual(c.types.map((t) => t.id).sort(), ['LevelStatus', 'LevelsWon', 'Tally']);
});

test('previous behavior: a function of another file stays unread, through a named import or a namespace import', needsTypeScript, () => {
  const repo = miniRepo({
    'src/domain/hidden.ts': 'export class Hidden {\n  static of(n: number): number {\n    return n;\n  }\n}\n',
    'src/domain/helpers.ts': "import { Hidden } from './hidden';\n\nexport function helperOf(n: number): number {\n  return Hidden.of(n);\n}\n",
    'src/domain/caller.ts': [
      "import { helperOf } from './helpers';",
      "import * as helpers from './helpers';",
      '',
      'export class Caller {',
      '  run(n: number): number {',
      '    return helperOf(n);',
      '  }',
      '  runAll(n: number): number {',
      '    return helpers.helperOf(n);',
      '  }',
      '}',
      '',
    ].join('\n'),
  });
  const c = extract(repo);
  assert.deepEqual(c.edges.filter((e) => e.from === 'Caller'), []);
});

// The files of a directory, by repository-relative path.
const filesOf = (dir, base = dir) =>
  Object.fromEntries(
    readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const full = path.join(dir, e.name);
      return e.isDirectory() ? Object.entries(filesOf(full, base)) : [[path.relative(base, full).split(path.sep).join('/'), readFileSync(full, 'utf8')]];
    }),
  );
const MINI_REPO = fileURLToPath(new URL('../fixtures/mini-repo', import.meta.url));

test('#196: a helper of another file that gives a receiver object uses its receiver interface for the caller', needsTypeScript, () => {
  const c = extract(miniRepo(filesOf(MINI_REPO)));
  // The member of a const object reaches both receivers through receiveProgressOf() and receiveKeyOf().
  // Stamp and the parameter types of the helpers give no use.
  assert.deepEqual(usesFrom(c, 'ProgressRowMapper'), [
    { to: 'KeyReceiver', label: 'toRow()', viaAttr: false, multiplicity: null },
    { to: 'Progress', label: 'toRow()', viaAttr: false, multiplicity: null },
    { to: 'ProgressReceiver', label: 'toRow()', viaAttr: false, multiplicity: null },
  ]);
  // find() reaches the helper through readRow() of its own file. scoreOf() gives its own receiver object.
  assert.deepEqual(usesFrom(c, 'ProgressStore'), [
    { to: 'KeyReceiver', label: 'find(), lock()', viaAttr: false, multiplicity: null },
    { to: 'Progress', label: 'scoreOf()', viaAttr: false, multiplicity: null },
    { to: 'ProgressKey', label: 'find(), lock()', viaAttr: false, multiplicity: null },
    { to: 'ProgressReceiver', label: 'scoreOf()', viaAttr: false, multiplicity: null },
  ]);
});

// The type of the model with this id.
const typeOf = (c, id) => c.types.find((t) => t.id === id);

test('api#362: a union of literals and aliases of literal unions lists every value, in the order of the source', needsTypeScript, () => {
  // The fixture has the shape of LevelProblem: a client code alias, then literals.
  const c = extract(miniRepo(filesOf(MINI_REPO)));
  const t = typeOf(c, 'ProgressProblem');
  assert.equal(t.kind, 'union');
  assert.deepEqual(t.values, ["'invalid-score'", "'invalid-key'", "'unknown-user'", "'invalid-stamp'", "'invalid-total'"]);
  assert.equal(t.alias, null);
});

test('api#362: a union member that is an alias, a nested alias, an imported alias or an indexed access of an as const array expands in place', needsTypeScript, () => {
  const c = extract(
    miniRepo({
      'src/domain/colors.ts': "export type Primary = 'red' | 'blue';\n",
      'src/domain/mix.ts': [
        "import type { Primary } from './colors';",
        '',
        "const SIZES = [1, 2, -3] as const;",
        "const NAMES = ['ann', 'bob'] as const satisfies readonly string[];",
        "type Warm = 'orange' | Primary;",
        "type One = 'single';",
        '',
        "export type Mix = 'first' | Warm | (typeof SIZES)[number] | (One) | (typeof NAMES)[number] | Primary | 'last';",
        '',
      ].join('\n'),
    }),
  );
  const t = typeOf(c, 'Mix');
  assert.equal(t.kind, 'union');
  // The values of the source order. A value that two members share shows once.
  assert.deepEqual(t.values, ["'first'", "'orange'", "'red'", "'blue'", '1', '2', '-3', "'single'", "'ann'", "'bob'", "'last'"]);
  assert.equal(t.alias, null);
  // The use lines of the aliases stay as they were before the union expanded.
  assert.deepEqual(usesFrom(c, 'Mix'), [
    { to: 'One', label: 'uses', viaAttr: false, multiplicity: null },
    { to: 'Primary', label: 'uses', viaAttr: false, multiplicity: null },
    { to: 'Warm', label: 'uses', viaAttr: false, multiplicity: null },
  ]);
});

test('previous behavior: a union with a member that is no literal union stays a type alias with its uses', needsTypeScript, () => {
  const c = extract(
    miniRepo({
      'src/domain/holder.ts': 'export interface Holder {\n  readonly n: number;\n}\n',
      'src/domain/odd.ts': [
        "import type { Holder } from './holder';",
        '',
        "const LOOSE = ['a', 'b'];",
        "const MIXED = ['a', String(1)] as const;",
        "type Wide = string;",
        "type Boxed<T> = T | 'x';",
        "enum Kind { A, B }",
        "type Cycle = Back | 'c';",
        "type Back = Cycle | 'd';",
        '',
        "export type WithInterface = 'a' | Holder;",
        "export type WithString = 'a' | Wide;",
        "export type WithLoose = 'a' | (typeof LOOSE)[number];",
        "export type WithMixed = 'a' | (typeof MIXED)[number];",
        "export type WithGeneric = 'a' | Boxed<'y'>;",
        "export type WithEnum = 'a' | Kind;",
        "export type WithCycle = 'a' | Cycle;",
        "export type Plain = 'p' | 'q' | 'p';",
        '',
      ].join('\n'),
    }),
  );
  const shape = (id) => {
    const { kind, values, alias } = typeOf(c, id);
    return { kind, values, alias };
  };
  assert.deepEqual(shape('WithInterface'), { kind: 'type', values: [], alias: "'a' | Holder" });
  assert.deepEqual(shape('WithString'), { kind: 'type', values: [], alias: "'a' | Wide" });
  assert.deepEqual(shape('WithLoose'), { kind: 'type', values: [], alias: "'a' | (typeof LOOSE)[number]" });
  assert.deepEqual(shape('WithMixed'), { kind: 'type', values: [], alias: "'a' | (typeof MIXED)[number]" });
  assert.deepEqual(shape('WithGeneric'), { kind: 'type', values: [], alias: "'a' | Boxed<'y'>" });
  assert.deepEqual(shape('WithEnum'), { kind: 'type', values: [], alias: "'a' | Kind" });
  assert.deepEqual(shape('WithCycle'), { kind: 'type', values: [], alias: "'a' | Cycle" });
  // A union of literals only keeps its values as written.
  assert.deepEqual(shape('Plain'), { kind: 'union', values: ["'p'", "'q'", "'p'"], alias: null });
  assert.deepEqual(usesFrom(c, 'WithInterface'), [{ to: 'Holder', label: 'uses', viaAttr: false, multiplicity: null }]);
});

// The files copy the credential limits of hexablock-api (#224 there): a Range of CharacterCount in a top-level const.
const rangeFiles = {
  'src/domain/shared/ordered.ts': 'export interface Ordered<T> {\n  isAfter(other: T): boolean;\n}\n',
  'src/domain/shared/range.ts': [
    "import type { Ordered } from './ordered';",
    '',
    'export class Range<T extends Ordered<T>> {',
    '  private constructor(private readonly min: T, private readonly max: T) {}',
    '  static of<T extends Ordered<T>>(min: T, max: T): Range<T> {',
    '    return new Range(min, max);',
    '  }',
    '  contains(value: T): boolean {',
    '    return !this.min.isAfter(value) && !value.isAfter(this.max);',
    '  }',
    '  isExceededBy(value: T): boolean {',
    '    return value.isAfter(this.max);',
    '  }',
    '}',
    '',
  ].join('\n'),
  'src/domain/user/character-count.ts': [
    "import type { Ordered } from '../shared/ordered';",
    '',
    'export class CharacterCount implements Ordered<CharacterCount> {',
    '  private constructor(private readonly n: number) {}',
    '  static ofText(text: string): CharacterCount {',
    '    return new CharacterCount([...text].length);',
    '  }',
    '  isAfter(other: CharacterCount): boolean {',
    '    return this.n > other.n;',
    '  }',
    '}',
    '',
  ].join('\n'),
};

test('#224: a value use of a top-level const, of the same file or imported, uses the model types of its value', needsTypeScript, () => {
  const repo = miniRepo({
    ...rangeFiles,
    'src/domain/user/password.ts': [
      "import { Range } from '../shared/range';",
      "import { CharacterCount } from './character-count';",
      '',
      "export const PASSWORD_LENGTH = Range.of(CharacterCount.ofText('12345678'), CharacterCount.ofText('x'.repeat(128)));",
      '',
      'export class Password {',
      '  private constructor(private readonly text: string) {}',
      '  static create(raw: string): Password | null {',
      '    return PASSWORD_LENGTH.contains(CharacterCount.ofText(raw)) ? new Password(raw) : null;',
      '  }',
      '}',
      '',
    ].join('\n'),
    'src/domain/user/password-attempt.ts': [
      "import { CharacterCount } from './character-count';",
      "import { PASSWORD_LENGTH } from './password';",
      "import * as limits from './password';",
      '',
      'export class PasswordAttempt {',
      '  constructor(private readonly typed: string) {}',
      '  isLongerThanAnyPassword(): boolean {',
      '    return PASSWORD_LENGTH.isExceededBy(CharacterCount.ofText(this.typed));',
      '  }',
      '  fits(): boolean {',
      '    return limits.PASSWORD_LENGTH.contains(CharacterCount.ofText(this.typed));',
      '  }',
      '}',
      '',
    ].join('\n'),
  });
  const c = extract(repo);
  // The Range line comes from the const. The CharacterCount line was there before.
  assert.deepEqual(usesFrom(c, 'Password'), [
    { to: 'CharacterCount', label: 'create()', viaAttr: false, multiplicity: null },
    { to: 'Range', label: 'create()', viaAttr: false, multiplicity: null },
  ]);
  assert.deepEqual(usesFrom(c, 'PasswordAttempt'), [
    { to: 'CharacterCount', label: 'isLongerThanAnyPassword(), fits()', viaAttr: false, multiplicity: null },
    { to: 'Range', label: 'isLongerThanAnyPassword(), fits()', viaAttr: false, multiplicity: null },
  ]);
  // A const that holds no object literal stays no model type.
  assert.deepEqual(c.types.map((t) => t.id).sort(), ['CharacterCount', 'Ordered', 'Password', 'PasswordAttempt', 'Range']);
});

test('previous behavior: an imported const that holds a function stays unread, and a typeof query of a const draws no line', needsTypeScript, () => {
  const repo = miniRepo({
    ...rangeFiles,
    'src/domain/user/limits.ts': [
      "import { Range } from '../shared/range';",
      "import { CharacterCount } from './character-count';",
      '',
      "export const lengthOf = (text: string) => Range.of(CharacterCount.ofText(text), CharacterCount.ofText(text));",
      "export const NAME_LENGTH = Range.of(CharacterCount.ofText('abc'), CharacterCount.ofText('abcdef'));",
      '',
    ].join('\n'),
    'src/domain/user/checker.ts': [
      "import { lengthOf, NAME_LENGTH } from './limits';",
      '',
      'export class Checker {',
      '  run(text: string): boolean {',
      '    return lengthOf(text) !== null;',
      '  }',
      '  same(other: typeof NAME_LENGTH): boolean {',
      '    return other !== null;',
      '  }',
      '}',
      '',
    ].join('\n'),
  });
  const c = extract(repo);
  assert.deepEqual(c.edges.filter((e) => e.from === 'Checker'), []);
});

test('A2: an exported function component of a .tsx file of src/ is a code type of kind component, with its props as attributes', needsTypeScript, () => {
  const repo = miniRepo({
    'src/infrastructure/board-layout.ts': 'export interface BoardLayout {\n  cellSize(): number;\n}\n',
    'src/infrastructure/cell-shape.ts': 'export class CellShape {\n  static of(n: number): string {\n    return String(n);\n  }\n}\n',
    'src/infrastructure/count.ts': 'export class Count {\n  constructor(readonly value: number) {}\n}\n',
    'src/infrastructure/plain.ts': 'export function Plain(): number {\n  return 1;\n}\n',
    'src/infrastructure/board-view.tsx': [
      "import type { BoardLayout } from './board-layout';",
      "import { CellShape } from './cell-shape';",
      "import type { Count } from './count';",
      '',
      'export interface BoardViewProps {',
      '  readonly layout: BoardLayout;',
      '  readonly label: string;',
      '  readonly onPress?: () => void;',
      '}',
      '',
      '// A component of the same file that is not exported: its JSX tag is a call.',
      'function Cell({ size }: { readonly size: number }) {',
      '  return <i>{CellShape.of(size)}</i>;',
      '}',
      '',
      'export function BoardView({ layout, label }: BoardViewProps) {',
      '  return <b title={label}><Cell size={layout.cellSize()} /></b>;',
      '}',
      '',
      'export const Badge = ({ count }: { readonly count: Count }) => <i>{count.value}</i>;',
      '',
      'export function useBoard(): number {',
      '  return 1;',
      '}',
      '',
    ].join('\n'),
  });
  const c = extract(repo);
  const components = c.types.filter((t) => t.kind === 'component');
  assert.deepEqual(
    components.map(({ id, file, line, attrs, ops }) => ({ id, file, line, attrs, ops })),
    [
      {
        id: 'BoardView',
        file: 'src/infrastructure/board-view.tsx',
        line: 16,
        attrs: [
          { vis: '+', name: 'layout', type: 'BoardLayout', static: false, readonly: true, optional: false },
          { vis: '+', name: 'label', type: 'string', static: false, readonly: true, optional: false },
          { vis: '+', name: 'onPress', type: '() => void', static: false, readonly: true, optional: true },
        ],
        ops: [],
      },
      {
        id: 'Badge',
        file: 'src/infrastructure/board-view.tsx',
        line: 20,
        attrs: [{ vis: '+', name: 'count', type: 'Count', static: false, readonly: true, optional: false }],
        ops: [],
      },
    ],
  );
  assert.equal(c.types.some((t) => ['Cell', 'useBoard', 'Plain'].includes(t.id)), false);
  assert.deepEqual(usesFrom(c, 'BoardView'), [
    { to: 'BoardLayout', label: 'layout 1', viaAttr: true, multiplicity: '1' },
    { to: 'BoardViewProps', label: null, viaAttr: false, multiplicity: null },
    { to: 'CellShape', label: null, viaAttr: false, multiplicity: null },
  ]);
  assert.deepEqual(usesFrom(c, 'Badge'), [{ to: 'Count', label: 'count 1', viaAttr: true, multiplicity: '1' }]);

  // A view that draws the component makes it a code type with «component». A component that no view draws stays out.
  const views = [view('ad-1-board', 'BoardView', 'BoardLayout', 'use', ['layout 1'])];
  const { model } = merge(c, views, config());
  const board = model.types.find((t) => t.id === 'BoardView');
  assert.deepEqual([board.kind, board.status, board.stereotypes], ['component', 'code', ['component']]);
  assert.deepEqual(edgesOf(model, 'BoardView', 'BoardLayout').map(pick), [{ kind: 'use', label: 'layout 1', pattern: null, status: 'code' }]);
  assert.equal(model.types.some((t) => t.id === 'Badge'), false);
});

// Two routes of app/ and one component of src/ for the route tests.
const routeFiles = {
  'src/adapters/game-presenter.ts': 'export class GamePresenter {\n  static create(): GamePresenter {\n    return new GamePresenter();\n  }\n}\n',
  'src/infrastructure/board-view.tsx': 'export function BoardView({ label }: { readonly label: string }) {\n  return <b>{label}</b>;\n}\n',
  'app/game/[gameId].tsx': [
    "import { GamePresenter } from '../../src/adapters/game-presenter';",
    "import { BoardView } from '../../src/infrastructure/board-view';",
    '',
    'export default function GameScreen() {',
    '  return <Game />;',
    '}',
    '',
    'function Game() {',
    '  const presenter = GamePresenter.create();',
    '  return <BoardView label={String(presenter)} />;',
    '}',
    '',
    'export function generateStaticParams(): { gameId: string }[] {',
    '  return [];',
    '}',
    '',
  ].join('\n'),
  'app/index.tsx': 'function HomeScreen() {\n  return <b />;\n}\n\nexport default HomeScreen;\n',
};

test('A2: the default export of each route of app/ is a code type of kind component', needsTypeScript, () => {
  const repo = miniRepo(routeFiles);
  const c = extract(repo);
  assert.deepEqual(
    c.types.filter((t) => t.kind === 'component').map(({ id, file, line }) => ({ id, file, line })),
    [
      { id: 'GameScreen', file: 'app/game/[gameId].tsx', line: 4 },
      { id: 'HomeScreen', file: 'app/index.tsx', line: 1 },
      { id: 'BoardView', file: 'src/infrastructure/board-view.tsx', line: 1 },
    ],
  );
  assert.equal(c.types.some((t) => t.id === 'generateStaticParams'), false);
  // The JSX tag of Game, a component of the same file, brings the uses of Game to GameScreen.
  assert.deepEqual(usesFrom(c, 'GameScreen'), [
    { to: 'BoardView', label: null, viaAttr: false, multiplicity: null },
    { to: 'GamePresenter', label: null, viaAttr: false, multiplicity: null },
  ]);

  const cfg = config();
  cfg.folders.push({ path: 'app/', layer: 4, part: 'core' });
  const { model } = merge(c, [view('ad-1-game', 'GameScreen', 'GamePresenter', 'use', ['presenter'])], cfg);
  const screen = model.types.find((t) => t.id === 'GameScreen');
  assert.deepEqual([screen.kind, screen.status, screen.layer, screen.file], ['component', 'code', 4, 'app/game/[gameId].tsx']);
  assert.deepEqual(edgesOf(model, 'GameScreen', 'GamePresenter').map(pick), [{ kind: 'use', label: null, pattern: null, status: 'code' }]);

  // The model comes from HEAD, so an uncommitted change in app/ stops extract().
  writeFileSync(path.join(repo, 'app', 'index.tsx'), 'export default function HomeScreen() {\n  return null;\n}\n');
  assert.throws(() => extract(repo), /\/app has uncommitted changes; the model must come from HEAD/);
});

test('extract reads an uncommitted change when the caller asks for the working tree, and the head then says dirty', needsTypeScript, () => {
  const repo = miniRepo(routeFiles);
  // A clean tree keeps the plain head.
  assert.match(extract(repo, { workingTree: true }).head, /^[0-9a-f]{7}$/);
  writeFileSync(path.join(repo, 'app', 'index.tsx'), 'export default function StartScreen() {\n  return null;\n}\n');
  const c = extract(repo, { workingTree: true });
  assert.equal(c.types.some((t) => t.id === 'StartScreen'), true);
  assert.match(c.head, /^[0-9a-f]{7}-dirty$/);
});

test('A2: each exported or drawn declaration of app/ with no folder in the config prints one warning line, its view box stays a planned type, and the run does not fail', needsTypeScript, () => {
  // GameScreen and RouteParams have a view box. HomeScreen has none, but a route is exported.
  // STONE is a private object of a route file that no view draws, so it gives no warning.
  const repo = miniRepo({
    ...routeFiles,
    'app/route-params.ts': [
      "import { GamePresenter } from '../src/adapters/game-presenter';",
      '',
      'const STONE = { size: 1 };',
      '',
      'export class RouteParams {',
      '  presenter(): GamePresenter {',
      '    return GamePresenter.create() + STONE.size;',
      '  }',
      '}',
      '',
    ].join('\n'),
    'docs/architecture/classes.config.json': JSON.stringify(config()) + '\n',
    'docs/architecture/classes/views/ad-1-game.html': viewHtml('GameScreen', 'GamePresenter', 'use', ['presenter']),
    'docs/architecture/classes/views/ad-2-params.html': viewHtml('RouteParams', 'GamePresenter', 'use', ['asks']),
  });
  const out = tmp('out');
  const run = spawnSync(process.execPath, [MERGE, repo, out], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  const warnings = run.stderr.split('\n').filter((l) => l.startsWith('warning:'));
  const tail = 'no folder of the config holds this declaration of app/; a view box of its name stays planned';
  assert.deepEqual(warnings, [
    `warning: GameScreen (app/game/[gameId].tsx): ${tail}`,
    `warning: HomeScreen (app/index.tsx): ${tail}`,
    `warning: RouteParams (app/route-params.ts): ${tail}`,
  ]);
  // The model keeps each view box as a planned type with its view line, as before app/ was read.
  const model = JSON.parse(readFileSync(path.join(out, 'mini.model.json'), 'utf8'));
  const shape = (name) => model.types.filter((t) => t.name === name).map(({ kind, status, file }) => ({ kind, status, file }));
  assert.deepEqual(shape('GameScreen'), [{ kind: 'class', status: 'planned', file: null }]);
  assert.deepEqual(shape('RouteParams'), [{ kind: 'class', status: 'planned', file: null }]);
  assert.deepEqual(shape('HomeScreen'), []);
  assert.deepEqual(edgesOf(model, 'GameScreen', 'GamePresenter').map(pick), [{ kind: 'use', label: 'presenter', pattern: null, status: 'planned' }]);
  assert.deepEqual(edgesOf(model, 'RouteParams', 'GamePresenter').map(pick), [{ kind: 'use', label: 'asks', pattern: null, status: 'planned' }]);
  assert.match(run.stdout, / 0 violation\(s\)$/m);
});

test('A1: a typeof type query reads no function, and a shorthand property reads its function', needsTypeScript, () => {
  const repo = miniRepo({
    'src/domain/widget.ts': 'export class Widget {\n  static create(): number {\n    return 1;\n  }\n}\n',
    'src/domain/gadget.ts': 'export class Gadget {\n  static of(): number {\n    return 2;\n  }\n}\n',
    'src/domain/holder.ts': [
      "import { Gadget } from './gadget';",
      "import { Widget } from './widget';",
      '',
      'function makeThing() {',
      '  return Widget.create();',
      '}',
      'const helper = () => Gadget.of();',
      'function apply(o: { helper: () => number }): number {',
      '  return o.helper();',
      '}',
      '',
      'export class Holder {',
      '  readonly made: ReturnType<typeof makeThing> = 0;',
      '  run(): number {',
      '    return apply({ helper });',
      '  }',
      '}',
      '',
    ].join('\n'),
  });
  const c = extract(repo);
  assert.deepEqual(usesFrom(c, 'Holder'), [{ to: 'Gadget', label: 'run()', viaAttr: false, multiplicity: null }]);
});

test('A2: a prop in method syntax is an attribute, and the defaults of the props are uses', needsTypeScript, () => {
  const repo = miniRepo({
    'src/ui/coord.ts': 'export class Coord {\n  constructor(readonly q: number) {}\n}\n',
    'src/ui/size.ts': 'export class Size {\n  static small(): number {\n    return 1;\n  }\n}\n',
    'src/ui/glow.ts': 'export class Glow {\n  static base(): number {\n    return 2;\n  }\n}\n',
    'src/ui/tile.tsx': [
      "import type { Coord } from './coord';",
      "import { Glow } from './glow';",
      "import { Size } from './size';",
      '',
      'export function Tile({ size = Size.small() }: { readonly size?: number; onPick(at: Coord): void }) {',
      '  return <i>{size}</i>;',
      '}',
      '',
      'export function Halo(props: { readonly n: number } = { n: Glow.base() }) {',
      '  return <i>{props.n}</i>;',
      '}',
      '',
    ].join('\n'),
  });
  const c = extract(repo);
  assert.deepEqual(c.types.find((t) => t.id === 'Tile').attrs, [
    { vis: '+', name: 'size', type: 'number', static: false, readonly: true, optional: true },
    { vis: '+', name: 'onPick', type: '(at: Coord) => void', static: false, readonly: false, optional: false },
  ]);
  assert.deepEqual(usesFrom(c, 'Tile'), [
    { to: 'Coord', label: 'onPick 1', viaAttr: true, multiplicity: '1' },
    { to: 'Size', label: null, viaAttr: false, multiplicity: null },
  ]);
  assert.deepEqual(usesFrom(c, 'Halo'), [{ to: 'Glow', label: null, viaAttr: false, multiplicity: null }]);
});

test('A2: a component of src/ that export default or an export list exports is a component', needsTypeScript, () => {
  const repo = miniRepo({
    'src/ui/panel.tsx': [
      'function Panel() {',
      '  return <b />;',
      '}',
      'function Frame() {',
      '  return <i />;',
      '}',
      'function Hidden() {',
      '  return <s />;',
      '}',
      'export default Panel;',
      'export { Frame };',
      '',
    ].join('\n'),
  });
  const c = extract(repo);
  assert.deepEqual(c.types.filter((t) => t.kind === 'component').map((t) => t.id), ['Panel', 'Frame']);
});

// splitConfig has the two parts of the split of Hexablock-Suite/hexablock-app#394 and Hexablock-Suite/hexablock-api#198.
// The part adapters holds layer 3 and the part infrastructure holds layer 4.
// The views map keeps the prefix ad- and the view map-4-adapters on the part adapters, as both product configs do.
const splitConfig = () => ({
  repo: 'mini',
  parts: [
    { id: 'adapters', title: 'Adapters', layers: [3] },
    { id: 'infrastructure', title: 'Infrastructure', layers: [4] },
  ],
  views: { 'ad-': 'adapters', 'map-4-adapters': 'adapters' },
  folders: [
    { path: 'src/adapters/', layer: 3, part: 'adapters' },
    { path: 'src/infrastructure/', layer: 4, part: 'infrastructure' },
  ],
  patterns: {},
});

test('#6: a planned layer 4 type of a view mapped to a layer 3 part goes to the part of layer 4', () => {
  const repo = { ...codeType('HttpRepo'), file: 'src/adapters/http-repo.ts' };
  const views = [
    view('ad-1-storage', 'LocalStore', 'HttpRepo', 'use', ['save()'], 4),
    view('map-4-adapters', 'SystemClock', 'HttpRepo', 'use', ['now()'], 4),
    view('ad-2-http', 'HttpGateway', 'HttpRepo', 'use', ['send()'], 3),
  ];
  const { model } = merge(code([repo], []), views, splitConfig());
  const where = (id) => {
    const t = model.types.find((x) => x.id === id);
    return t && { layer: t.layer, part: t.part, status: t.status };
  };
  assert.deepEqual(where('LocalStore'), { layer: 4, part: 'infrastructure', status: 'planned' });
  assert.deepEqual(where('SystemClock'), { layer: 4, part: 'infrastructure', status: 'planned' });
  // A planned layer 3 type of a view of the same prefix keeps the part adapters.
  assert.deepEqual(where('HttpGateway'), { layer: 3, part: 'adapters', status: 'planned' });
  // A code type takes its part from its folder.
  assert.deepEqual(where('HttpRepo'), { layer: 3, part: 'adapters', status: 'code' });
});

const aliasRepo = () =>
  miniRepo({
    'src/use-case.ts': 'export interface UseCase<TIn, TOut> {\n  execute(request: TIn): TOut;\n}\n',
    'src/session.ts': [
      "import type { UseCase } from './use-case';",
      'export type SessionUseCase<TIn> = UseCase<TIn, string>;',
      'export type ProtectedSync = SessionUseCase<number>;',
      'export type EitherPort = SessionUseCase<number> | null;',
      'export class SessionAspect<TIn> implements SessionUseCase<TIn> {',
      '  execute(request: TIn): string {',
      '    return String(request);',
      '  }',
      '}',
      'export class TextOnly implements SessionUseCase<string> {',
      '  execute(request: string): string {',
      '    return request;',
      '  }',
      '}',
      '',
    ].join('\n'),
  });

test('api#362: a view realization of an alias of the interface that a generic class implements is in the code', needsTypeScript, () => {
  const views = [
    view('flow-1', 'SessionAspect', 'ProtectedSync', 'implements'),
    // The class binds a concrete type, so it implements no other binding of the interface.
    view('flow-2', 'TextOnly', 'ProtectedSync', 'implements'),
    // A union is no binding of one interface.
    view('flow-3', 'SessionAspect', 'EitherPort', 'implements'),
  ];
  const { model } = merge(extract(aliasRepo()), views, config());
  assert.deepEqual(edgesOf(model, 'SessionAspect', 'ProtectedSync').map(pick), [{ kind: 'implements', label: null, pattern: null, status: 'code' }]);
  assert.deepEqual(edgesOf(model, 'TextOnly', 'ProtectedSync').map(pick), [{ kind: 'implements', label: null, pattern: null, status: 'planned' }]);
  assert.deepEqual(edgesOf(model, 'SessionAspect', 'EitherPort').map(pick), [{ kind: 'implements', label: null, pattern: null, status: 'planned' }]);
  // With no view, the code draws no line to the alias.
  assert.deepEqual(edgesOf(merge(extract(aliasRepo()), [], config()).model, 'SessionAspect', 'ProtectedSync'), []);
});

const callRepo = () =>
  miniRepo({
    'src/attempt.ts': 'export class Attempt {\n  read(): string {\n    return "a";\n  }\n}\n',
    'src/other.ts': 'export class Other {\n  read(): string {\n    return "o";\n  }\n}\n',
    'src/request.ts': "import type { Attempt } from './attempt';\nimport type { Other } from './other';\nexport interface Request {\n  readonly username: Attempt;\n  readonly other: Other;\n}\n",
    'src/login.ts': "import type { Request } from './request';\nexport class Login {\n  execute(request: Request): void {\n    request.username.read();\n    void request.other;\n  }\n}\n",
  });

test('api#362: a view use line is in the code when a member calls an operation of the type through a member of another object', needsTypeScript, () => {
  const views = [view('flow-1', 'Login', 'Attempt', 'use', ['asks']), view('flow-2', 'Login', 'Other', 'use', ['asks'])];
  const { model } = merge(extract(callRepo()), views, config());
  assert.deepEqual(edgesOf(model, 'Login', 'Attempt').map(pick), [{ kind: 'use', label: 'execute()', pattern: null, status: 'code' }]);
  // Login reads the member of type Other and calls none of its operations.
  assert.deepEqual(edgesOf(model, 'Login', 'Other').map(pick), [{ kind: 'use', label: 'asks', pattern: null, status: 'planned' }]);
  // With no view, such a call draws no line.
  assert.deepEqual(edgesOf(merge(extract(callRepo()), [], config()).model, 'Login', 'Attempt'), []);
});

const wrapperRepo = () =>
  miniRepo({
    'src/port.ts': 'export interface Port<T> {\n  run(): T;\n}\n',
    'src/outcome.ts': 'export class Outcome<T> {\n  constructor(readonly value: T) {}\n}\n',
    'src/aspect.ts': [
      "import type { Port } from './port';",
      "import type { Outcome } from './outcome';",
      'export class Aspect<T> {',
      '  constructor(private readonly inner: Port<Outcome<T>>) {}',
      '  run(): Outcome<T> {',
      '    return this.inner.run();',
      '  }',
      '}',
      '',
    ].join('\n'),
  });

test('api#362: a type argument of the wrapped type of a decorator is no attribute of the decorator', needsTypeScript, () => {
  const views = [view('uc-1-contract', 'Aspect', 'Port', 'aggregation', ['decorate', '1'])];
  const { model } = merge(extract(wrapperRepo()), views, config({ 'Aspect->Port': 'Decorator' }));
  assert.deepEqual(edgesOf(model, 'Aspect', 'Port').map(pick), [{ kind: 'aggregation', label: 'decorate 1', pattern: 'Decorator', status: 'code' }]);
  // The use that stays carries the operation that names the type argument.
  assert.deepEqual(edgesOf(model, 'Aspect', 'Outcome').map(pick), [{ kind: 'use', label: 'run()', pattern: null, status: 'code' }]);
});

test('previous behavior: a type argument keeps the attribute label when the holder is no decorator of the wrapping type', needsTypeScript, () => {
  const { model } = merge(extract(wrapperRepo()), [], config());
  assert.deepEqual(edgesOf(model, 'Aspect', 'Outcome').map(pick), [{ kind: 'use', label: 'inner 1', pattern: null, status: 'code' }]);
});

const aggregateConfig = (aggregates) => ({
  repo: 'mini',
  parts: [{ id: 'core', title: 'Core', layers: [1, 2] }],
  views: {},
  folders: [
    { path: 'src/domain/', layer: 1, part: 'core' },
    { path: 'src/', layer: 2, part: 'core' },
  ],
  patterns: {},
  aggregates,
});
const aggregateCode = () => {
  const at = (name, file) => ({ ...codeType(name), file });
  return code([at('Basket', 'src/domain/basket/basket.ts'), at('Item', 'src/domain/shared/item.ts'), at('Order', 'src/domain/order/order.ts'), at('Checkout', 'src/checkout.ts')], []);
};

test('api#362: merge keeps the aggregates of the config in the model', () => {
  const aggregates = [{ root: 'Basket', title: 'Aggregate · Basket', members: ['Item'] }];
  const { model } = merge(aggregateCode(), [], aggregateConfig(aggregates));
  assert.deepEqual(model.aggregates, aggregates);
  assert.deepEqual(checkModel(model), []);
  // A config with no aggregates gives a model with no such key.
  assert.equal('aggregates' in merge(aggregateCode(), [], config()).model, false);
});

test('api#362: an aggregate of the config that names an unknown type, another layer or a type of another aggregate is a violation', () => {
  const violationsOf = (aggregates) => checkModel(merge(aggregateCode(), [], aggregateConfig(aggregates)).model);
  const basket = (members) => ({ root: 'Basket', title: 'Aggregate · Basket', members });
  assert.deepEqual(violationsOf([basket(['Ghost'])]), ['invariant 6: aggregate Basket: "Ghost" is not a type']);
  assert.deepEqual(violationsOf([basket(['Checkout'])]), ['invariant 6: aggregate Basket: "Checkout" is not in the layer and part of the root']);
  assert.deepEqual(violationsOf([basket(['Item']), { root: 'Order', title: 'Aggregate · Order', members: ['Item'] }]), [
    'invariant 6: aggregate Order: "Item" is already in the aggregate Basket',
  ]);
});

// A repository where a view draws the functions of a file as one box. extract.mjs reads no type there, so the box and its lines are planned.
const confirmedConfig = (confirmed) => ({
  repo: 'mini',
  parts: [
    { id: 'core', title: 'Core', layers: [2] },
    { id: 'wiring', title: 'Wiring', layers: [4] },
  ],
  views: {},
  folders: [
    { path: 'src/infrastructure/', layer: 4, part: 'wiring' },
    { path: 'src/', layer: 2, part: 'core' },
  ],
  patterns: {},
  ...(confirmed ? { confirmed } : {}),
});
// The box «gameUseCases» has one operation with a sprint of its own. It sits in the zone of layer 2, and its file sits in layer 4.
const confirmedViews = () => {
  const dir = tmp('views');
  mkdirSync(dir);
  const file = path.join(dir, 'ad-1-wiring.html');
  const operation = '<text x="304" y="144" fill="#2b2522">+ build(): string «Sprint 4»</text>';
  writeFileSync(file, viewHtml('Root', 'gameUseCases', 'use', ['reads']).replace('>gameUseCases</text>', `>gameUseCases</text>\n${operation}`));
  return [parseView(file), view('ad-2-store', 'Root', 'Store', 'use', ['saves'])];
};
const confirmedCode = () => code([codeType('Root'), codeType('Store')], []);
const GOOD_TYPE = { name: 'gameUseCases', file: 'src/infrastructure/game-use-cases.ts', reason: 'a file of functions' };
const GOOD_LINE = { from: 'Root', kind: 'use', to: 'gameUseCases', reason: 'the root calls the function' };
const confirmedRun = (confirmed, fileExists = () => true) => merge(confirmedCode(), confirmedViews(), confirmedConfig(confirmed), fileExists);

test('A1: a confirmed type and a confirmed line of the config are in the code, with the layer and the part of the file', () => {
  const { model, notes, unresolved, violations } = confirmedRun({ types: [GOOD_TYPE], lines: [GOOD_LINE] });
  assert.deepEqual(violations, []);
  assert.deepEqual(checkModel(model), []);
  const t = model.types.find((x) => x.id === 'gameUseCases');
  assert.deepEqual([t.status, t.sprint, t.file, t.line, t.layer, t.part], ['code', null, GOOD_TYPE.file, null, 4, 'wiring']);
  // Its members lose the planned mark too.
  assert.deepEqual(t.ops.map((o) => [o.name, 'planned' in o, 'sprint' in o]), [['build', false, false]]);
  assert.deepEqual(edgesOf(model, 'Root', 'gameUseCases').map(pick), [{ kind: 'use', label: 'reads', pattern: null, status: 'code' }]);
  // The line with no entry stays planned.
  assert.deepEqual(edgesOf(model, 'Root', 'Store').map(pick), [{ kind: 'use', label: 'saves', pattern: null, status: 'planned' }]);
  // The report counts no planned type, and it says why the two marks are in the code.
  const text = report(model, notes, unresolved);
  assert.match(text, /## Planned types \(0\)/);
  assert.match(text, /## Planned lines \(1\)/);
  assert.match(text, /## Confirmed by the config \(2\)/);
  assert.match(text, /\| gameUseCases \| src\/infrastructure\/game-use-cases\.ts \| a file of functions \|/);
  assert.match(text, /\| Root -> gameUseCases \(use\) \|  \| the root calls the function \|/);
  assert.equal(text.includes(':null'), false);
});

test('A1: a confirmed entry with no file, no reason, no planned mark or a second entry is a violation and changes no mark', () => {
  const violationsOf = (confirmed, fileExists) => confirmedRun(confirmed, fileExists).violations;
  const statusOf = (confirmed, fileExists) => confirmedRun(confirmed, fileExists).model.types.find((t) => t.id === 'gameUseCases').status;
  const missing = { types: [GOOD_TYPE] };
  assert.deepEqual(violationsOf(missing, () => false), ['confirmed type gameUseCases: the file "src/infrastructure/game-use-cases.ts" does not exist in the repository']);
  assert.equal(statusOf(missing, () => false), 'planned');
  assert.deepEqual(violationsOf({ types: [{ ...GOOD_TYPE, file: 'lib/x.ts' }] }), ['confirmed type gameUseCases: no folder of the config holds the file "lib/x.ts"']);
  for (const reason of ['', '  ', undefined]) {
    assert.deepEqual(violationsOf({ types: [{ ...GOOD_TYPE, reason }], lines: [{ ...GOOD_LINE, reason }] }), [
      'confirmed type gameUseCases: the reason is empty',
      'confirmed line Root -> gameUseCases (use): the reason is empty',
    ]);
  }
  assert.deepEqual(violationsOf({ types: [GOOD_TYPE, GOOD_TYPE], lines: [GOOD_LINE, GOOD_LINE] }), [
    'confirmed type gameUseCases: the config lists it twice',
    'confirmed line Root -> gameUseCases (use): the config lists it twice',
  ]);
  assert.equal(statusOf({ types: [GOOD_TYPE, GOOD_TYPE] }), 'planned');
  assert.deepEqual(edgesOf(confirmedRun({ types: [GOOD_TYPE], lines: [GOOD_LINE, GOOD_LINE] }).model, 'Root', 'gameUseCases').map((e) => e.status), ['planned']);
  // This path starts in the folder of layer 2 and names a file of layer 4, so its text gives the wrong layer.
  const detour = 'src/domain/../infrastructure/game-use-cases.ts';
  assert.deepEqual(violationsOf({ types: [{ ...GOOD_TYPE, file: detour }] }), [`confirmed type gameUseCases: write the file "${detour}" as "src/infrastructure/game-use-cases.ts"`]);
  // Store is a type of the code, Ghost is in no view, and the view draws a use and no extends.
  assert.deepEqual(violationsOf({ types: [{ ...GOOD_TYPE, name: 'Store' }, { ...GOOD_TYPE, name: 'Ghost' }], lines: [{ ...GOOD_LINE, kind: 'extends' }] }), [
    'confirmed type Store: no view draws this planned type',
    'confirmed type Ghost: no view draws this planned type',
    'confirmed line Root -> gameUseCases (extends): no view draws this planned line',
  ]);
});

test('A1: a config with no key confirmed gives the planned marks of before', () => {
  const { model, notes, unresolved, violations } = confirmedRun(undefined);
  assert.deepEqual(violations, []);
  const t = model.types.find((x) => x.id === 'gameUseCases');
  assert.deepEqual([t.status, t.file, t.layer, t.part], ['planned', null, 2, 'core']);
  assert.deepEqual(t.ops.map((o) => [o.name, o.planned, o.sprint]), [['build', true, 'Sprint 4']]);
  assert.deepEqual(edgesOf(model, 'Root', 'gameUseCases').map((e) => e.status), ['planned']);
  assert.equal(report(model, notes, unresolved).includes('Confirmed by the config'), false);
});

test('A1: merge.mjs reads the key confirmed, prints each violation and exits 1, and the other scripts accept a confirmed type and line', needsTypeScript, () => {
  const repo = miniRepo({
    'src/root.ts': 'export class Root {\n  run(): void {}\n}\n',
    'src/infrastructure/game-use-cases.ts': 'export function build(): string {\n  return "game";\n}\n',
  });
  const views = path.join(repo, 'docs', 'architecture', 'classes', 'views');
  mkdirSync(views, { recursive: true });
  writeFileSync(path.join(views, 'ad-1-wiring.html'), viewHtml('Root', 'gameUseCases', 'use', ['reads']));
  const configFile = path.join(repo, 'docs', 'architecture', 'classes.config.json');
  const runMerge = (confirmed) => {
    writeFileSync(configFile, JSON.stringify(confirmedConfig(confirmed)));
    const out = tmp('out');
    return { out, r: spawnSync(process.execPath, [MERGE, repo, out], { encoding: 'utf8' }) };
  };
  const bad = runMerge({ types: [{ ...GOOD_TYPE, file: 'src/infrastructure/gone.ts' }] });
  assert.equal(bad.r.status, 1, bad.r.stderr);
  assert.match(bad.r.stdout, /^confirmed type gameUseCases: the file "src\/infrastructure\/gone\.ts" does not exist in the repository$/m);
  assert.match(bad.r.stdout, /1 violation\(s\)/);
  const { out, r } = runMerge({ types: [GOOD_TYPE], lines: [GOOD_LINE] });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /planned 0\), 1 lines/);
  const model = path.join(out, 'mini.model.json');
  const script = (name, ...args) => {
    const done = spawnSync(process.execPath, [path.join(path.dirname(MERGE), name), ...args], { encoding: 'utf8' });
    assert.equal(done.status, 0, `${name}: ${done.stdout}${done.stderr}`);
  };
  const drawio = path.join(out, 'classes.drawio');
  script('gen.mjs', model, drawio);
  script('check.mjs', drawio, model, configFile);
  script('pin.mjs', drawio, model, path.join(out, 'layout.json'));
  script('mermaid.mjs', model, path.join(out, 'text'));
  script('d2.mjs', model, path.join(out, 'd2'));
  const scenarios = path.join(out, 'scenarios.json');
  writeFileSync(scenarios, JSON.stringify({ scenarios: [{ id: 'more', title: 'More', source: 'README.md', extensionPoints: ['gameUseCases'], adds: [], edits: [{ file: GOOD_TYPE.file, change: 'one function' }], unchanged: ['Root'] }] }));
  script('scenarios.mjs', scenarios, model, repo, out);
  const drawn = readFileSync(drawio, 'utf8');
  assert.match(drawn, /Wiring · src\/infrastructure/);
  for (const file of [drawio, ...['text', 'd2'].flatMap((d) => readdirSync(path.join(out, d)).map((n) => path.join(out, d, n)))]) {
    assert.equal(/planned/i.test(readFileSync(file, 'utf8')), false, file);
  }
});

test('api#377: a use line that comes only from a type alias gets the label uses', needsTypeScript, () => {
  const c = extract(
    miniRepo({
      'src/domain/item.ts': 'export class Item {\n  constructor(readonly n: number) {}\n}\n',
      'src/domain/aliases.ts': [
        "import { Item } from './item';",
        '',
        "type Primary = 'red' | 'blue';",
        '',
        // A non-literal union keeps its aliased text.
        'export type ItemList = readonly Item[];',
        // A union of aliases expands, and its use lines stay.
        "export type Mix = 'first' | Primary;",
        '',
      ].join('\n'),
    }),
  );
  assert.deepEqual(usesFrom(c, 'ItemList'), [{ to: 'Item', label: 'uses', viaAttr: false, multiplicity: null }]);
  assert.deepEqual(usesFrom(c, 'Mix'), [{ to: 'Primary', label: 'uses', viaAttr: false, multiplicity: null }]);
});

test('api#377: a collection attribute has the multiplicity 0..*, never a bare *', needsTypeScript, () => {
  const c = extract(
    miniRepo({
      'src/domain/item.ts': 'export class Item {\n  constructor(readonly n: number) {}\n}\n',
      'src/domain/shelf.ts': [
        "import { Item } from './item';",
        '',
        'export class Shelf {',
        '  readonly list: Item[] = [];',
        '  readonly pair: readonly [Item, Item] = [new Item(1), new Item(2)];',
        '  private readonly byKey = new Map<string, Item>();',
        '}',
        '',
      ].join('\n'),
    }),
  );
  assert.deepEqual(usesFrom(c, 'Shelf'), [{ to: 'Item', label: 'list 0..*, pair 0..*, byKey 0..*', viaAttr: true, multiplicity: '0..*' }]);
});

test('previous behavior: an attribute that is no collection keeps the multiplicity 1 or 0..1', needsTypeScript, () => {
  const c = extract(
    miniRepo({
      'src/domain/item.ts': 'export class Item {\n  constructor(readonly n: number) {}\n}\n',
      'src/domain/desk.ts': [
        "import { Item } from './item';",
        '',
        'export class Desk {',
        '  constructor(readonly first: Item, readonly spare?: Item, readonly last: Item | null = null) {}',
        '}',
        '',
      ].join('\n'),
    }),
  );
  assert.deepEqual(usesFrom(c, 'Desk'), [{ to: 'Item', label: 'first 1, spare 0..1, last 0..1', viaAttr: true, multiplicity: null }]);
});

// A code line of a collection attribute, and one use line that a view draws on the same pair.
const manyCode = (label = 'figure 0..*', multiplicity = '0..*') =>
  code([codeType('FitSection'), codeType('Figure')], [{ from: 'FitSection', to: 'Figure', kind: 'use', label, viaAttr: true, multiplicity }]);

test('api#377: a view that draws 1..* for a collection that the code holds gives the model 1..*', () => {
  // The view prints the multiplicity as its own text, or as the last word of the label.
  for (const texts of [['figure', '1..*'], ['figure 1..*']]) {
    const { model } = merge(manyCode(), [view('fit-1-section', 'FitSection', 'Figure', 'use', texts)], config());
    assert.deepEqual(edgesOf(model, 'FitSection', 'Figure').map(pick), [{ kind: 'use', label: 'figure 1..*', pattern: null, status: 'code' }], texts.join(' '));
  }
  // A diamond with a role keeps the role and takes the multiplicity.
  const decorated = merge(manyCode('inner 0..*'), [view('fit-2-deco', 'FitSection', 'Figure', 'aggregation', ['inner 1..*'])], config({ 'FitSection->Figure': 'Decorator' }));
  assert.deepEqual(edgesOf(decorated.model, 'FitSection', 'Figure').map(pick), [{ kind: 'aggregation', label: 'decorate 1..*', pattern: 'Decorator', status: 'code' }]);
  // Only the attribute that the view names takes 1..*.
  const two = merge(manyCode('figure 0..*, spare 0..*', '0..*'), [view('fit-3-two', 'FitSection', 'Figure', 'use', ['spare 1..*'])], config());
  assert.deepEqual(edgesOf(two.model, 'FitSection', 'Figure').map(pick), [{ kind: 'use', label: 'figure 0..*, spare 1..*', pattern: null, status: 'code' }]);
});

test('previous behavior: a view never widens a multiplicity of the code, and the code keeps 0..* against a view that draws 0..* or *', () => {
  const draw = (c, texts) => edgesOf(merge(c, [view('fit-4-keep', 'FitSection', 'Figure', 'use', texts)], config()).model, 'FitSection', 'Figure').map(pick);
  assert.deepEqual(draw(manyCode('figure 1', '1'), ['figure', '1..*']), [{ kind: 'use', label: 'figure 1', pattern: null, status: 'code' }]);
  assert.deepEqual(draw(manyCode('figure 0..1', '0..1'), ['figure', '1..*']), [{ kind: 'use', label: 'figure 0..1', pattern: null, status: 'code' }]);
  assert.deepEqual(draw(manyCode(), ['figure', '0..*']), [{ kind: 'use', label: 'figure 0..*', pattern: null, status: 'code' }]);
  assert.deepEqual(draw(manyCode(), ['figure', '*']), [{ kind: 'use', label: 'figure 0..*', pattern: null, status: 'code' }]);
});

test('api#377: a use line that a view draws with no label gets uses, and the use line of a component stays empty', () => {
  const planned = (holderKind) =>
    edgesOf(merge(code([codeType('FitSection', holderKind), codeType('Figure')], []), [view('fit-6-bare', 'FitSection', 'Figure', 'use', [])], config()).model, 'FitSection', 'Figure').map(pick);
  assert.deepEqual(planned('class'), [{ kind: 'use', label: 'uses', pattern: null, status: 'planned' }]);
  assert.deepEqual(planned('component'), [{ kind: 'use', label: null, pattern: null, status: 'planned' }]);
});

test('api#377: a planned line that a view draws with a bare * gets 0..*', () => {
  const planned = (texts) => edgesOf(merge(code([codeType('FitSection'), codeType('Figure')], []), [view('fit-5-planned', 'FitSection', 'Figure', 'use', texts)], config()).model, 'FitSection', 'Figure').map(pick);
  assert.deepEqual(planned(['cells', '*']), [{ kind: 'use', label: 'cells 0..*', pattern: null, status: 'planned' }]);
  assert.deepEqual(planned(['cells 1..*']), [{ kind: 'use', label: 'cells 1..*', pattern: null, status: 'planned' }]);
});

test('app-look: views.mjs reads the layer of a zone and a muted note in the look of the app and in the earlier look', () => {
  const looks = [
    { fills: WASH_FILL, muted: '#6A5D57' },
    { fills: ZONE_FILL, muted: '#5b6873' },
  ];
  for (const { fills, muted } of looks) {
    for (const layer of [1, 2, 3, 4]) {
      const file = path.join(tmp('views'), 'look.html');
      mkdirSync(path.dirname(file));
      writeFileSync(file, [
        '<svg><defs></defs>',
        `<!-- Layer zone ${layer} -->`,
        `<rect x="-20" y="80" width="480" height="100" fill="${fills[layer]}"/>`,
        '<!-- Class: Store -->',
        '<rect x="0" y="100" width="120" height="60" fill="#FFFFFF"/>',
        '<text x="60" y="118">Store</text>',
        '<line x1="0" y1="124" x2="120" y2="124"/>',
        '<text x="8" y="140">+ save(): void</text>',
        `<text x="8" y="152" fill="${muted}">a note</text>`,
        '</svg>',
      ].join('\n'));
      const [box] = parseView(file).boxes;
      assert.equal(box.layer, layer, fills[layer]);
      assert.deepEqual(box.ops.map((o) => o.name), ['save'], muted);
      assert.deepEqual(box.values, [], muted);
    }
  }
});

// #27: NestJS wires each adapter through a provider of @Module, so the module draws a use line labeled provides to it.
const NEST_CLASSES = {
  'src/clock.ts': 'export interface Clock {\n  now(): number;\n}\nexport const CLOCK = Symbol("Clock");\n',
  'src/system-clock.ts': "import type { Clock } from './clock';\nexport class SystemClock implements Clock {\n  now(): number {\n    return 0;\n  }\n}\n",
  'src/store.ts': 'export class Store {\n  constructor(readonly clock: unknown) {}\n}\nexport const STORE = Symbol("Store");\n',
};

test('#27: a module with one useClass provider and one useFactory provider gives the two provides lines', needsTypeScript, () => {
  const c = extract(
    miniRepo({
      ...NEST_CLASSES,
      'src/app.module.ts': [
        "import { Module } from '@nestjs/common';",
        "import { CLOCK } from './clock';",
        "import { SystemClock } from './system-clock';",
        "import { STORE, Store } from './store';",
        '',
        '@Module({',
        '  providers: [',
        '    { provide: CLOCK, useClass: SystemClock },',
        '    { provide: STORE, inject: [CLOCK], useFactory: (clock: unknown) => new Store(clock) },',
        '  ],',
        '})',
        'export class AppModule {}',
        '',
      ].join('\n'),
    }),
  );
  assert.deepEqual(usesFrom(c, 'AppModule'), [
    { to: 'Store', label: 'provides', viaAttr: false, multiplicity: null },
    { to: 'SystemClock', label: 'provides', viaAttr: false, multiplicity: null },
  ]);
});

test('#27: a bare class, useExisting, a class token and each class that a factory creates or returns are provided', needsTypeScript, () => {
  const c = extract(
    miniRepo({
      ...NEST_CLASSES,
      'src/logged.ts': 'export class Logged {\n  constructor(readonly inner: unknown) {}\n}\n',
      'src/registry.ts': 'export class Registry {\n  static of(): Registry {\n    return new Registry();\n  }\n}\n',
      'src/reader.ts': 'export class Reader {}\nexport const READER = Symbol("Reader");\n',
      'src/app.module.ts': [
        "import { Module as NestModule } from '@nestjs/common';",
        "import { CLOCK } from './clock';",
        "import { Logged } from './logged';",
        "import { READER, Reader } from './reader';",
        "import { Registry } from './registry';",
        "import { STORE, Store } from './store';",
        "import { SystemClock } from './system-clock';",
        '',
        'function registry(): Registry {',
        '  return Registry.of();',
        '}',
        '',
        '@NestModule({',
        '  providers: [',
        '    SystemClock,',
        '    { provide: STORE, useFactory: () => new Logged(new Store(CLOCK)) },',
        '    { provide: Reader, useFactory: () => ({}) },',
        '    { provide: READER, useExisting: Reader },',
        '    { provide: CLOCK, useFactory: (): Registry => registry() },',
        '  ],',
        '})',
        'export class AppModule {}',
        '',
      ].join('\n'),
    }),
  );
  assert.deepEqual(
    usesFrom(c, 'AppModule').map((e) => [e.to, e.label]),
    [['Logged', 'provides'], ['Reader', 'provides'], ['Registry', 'provides'], ['Store', 'provides'], ['SystemClock', 'provides']],
  );
});

test('previous behavior: a decorator that is not Module of @nestjs/common draws no line', needsTypeScript, () => {
  const c = extract(
    miniRepo({
      ...NEST_CLASSES,
      'src/meta.ts': 'export function Module(meta: { providers: unknown[] }) {\n  return (target: unknown) => target;\n}\n',
      'src/app.module.ts': [
        "import { Injectable } from '@nestjs/common';",
        "import { Module } from './meta';",
        "import { SystemClock } from './system-clock';",
        '',
        '@Module({ providers: [SystemClock] })',
        'export class LocalModule {}',
        '',
        '@Injectable({ providers: [SystemClock] })',
        'export class Service {}',
        '',
      ].join('\n'),
    }),
  );
  assert.deepEqual(usesFrom(c, 'LocalModule'), []);
  assert.deepEqual(usesFrom(c, 'Service'), []);
});
