// These tests run d2-site.mjs through its command line, with a stand-in for the program d2.
// Each test keeps its files in a fresh system temp directory.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const scratch = mkdtempSync(path.join(tmpdir(), 'drawio-clases-d2-site-'));
after(() => rmSync(scratch, { recursive: true, force: true }));

let seq = 0;
const tmp = (name) => {
  seq += 1;
  return path.join(scratch, seq + '-' + name);
};
const run = (args, bin) => spawnSync(process.execPath, [path.join(DIR, 'd2-site.mjs'), ...args], { cwd: DIR, encoding: 'utf8', env: { ...process.env, D2_BIN: bin } });
const read = (...parts) => readFileSync(path.join(...parts), 'utf8');
// standIn writes a program that takes the two arguments of d2: the D2 file and the SVG file.
function standIn(body) {
  const file = tmp('d2');
  writeFileSync(file, '#!/bin/sh\n' + body + '\n');
  chmodSync(file, 0o755);
  return file;
}
// DRAWS writes an SVG that names its D2 file. FAILS_ON_BAD ends with 1 for a file named view-bad.d2.
const DRAWS = 'printf "<svg>%s</svg>" "$(basename "$1")" > "$2"';
const FAILS_ON_BAD = 'case "$1" in *view-bad.d2) echo "err: failed to compile view-bad.d2: 3:1: unexpected text" >&2; exit 1;; esac\n' + DRAWS;
// textDir writes the folder of one repository, as d2.mjs writes it.
function textDir(repo, views) {
  const dir = path.join(tmp('text'), repo);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, 'README.md'), '<!-- index -->\n');
  for (const view of views) writeFileSync(path.join(dir, 'view-' + view + '.d2'), '# ' + repo + ' ' + view + '\n');
  return dir;
}

test('the site gets the D2 text and the drawing of each view, and one index with a link to each', () => {
  const site = tmp('site');
  const r = run([site, textDir('hexablock-api', ['b-2', 'a-1']), textDir('hexablock-app', ['c<3'])], standIn(DRAWS));
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, path.join(site, 'd2') + ': 3 drawings\n');
  assert.deepEqual(readdirSync(path.join(site, 'd2')).sort(), ['hexablock-api', 'hexablock-app', 'index.html']);
  assert.deepEqual(readdirSync(path.join(site, 'd2', 'hexablock-api')).sort(), ['view-a-1.d2', 'view-a-1.svg', 'view-b-2.d2', 'view-b-2.svg']);
  assert.equal(read(site, 'd2', 'hexablock-api', 'view-a-1.d2'), '# hexablock-api a-1\n');
  assert.equal(read(site, 'd2', 'hexablock-api', 'view-a-1.svg'), '<svg>view-a-1.d2</svg>');
  const index = read(site, 'd2', 'index.html');
  assert.ok(index.indexOf('<h2>hexablock-api</h2>') < index.indexOf('<h2>hexablock-app</h2>'));
  assert.ok(index.indexOf('hexablock-api/view-a-1.svg') < index.indexOf('hexablock-api/view-b-2.svg'));
  assert.ok(index.includes('<a href="hexablock-api/view-a-1.svg">a-1</a>'));
  // The class diagram page lives under diagram/ of the site, next to d2/ (Hexablock-Suite/.github#29).
  assert.ok(index.includes('<a href="../diagram/">The class diagram page</a>'));
  assert.ok(index.includes('<a href="hexablock-api/view-a-1.d2">D2 text</a>'));
  // The name of a view is text in the page, and a path in the link.
  assert.ok(index.includes('<a href="hexablock-app/view-c%3C3.svg">c&lt;3</a>'));
});

test('a file that d2 cannot draw stops the script with 1 and one error line that names the file', () => {
  const site = tmp('site');
  const r = run([site, textDir('hexablock-api', ['a-1', 'bad'])], standIn(FAILS_ON_BAD));
  assert.equal(r.status, 1);
  assert.equal(r.stderr, 'error: d2 cannot draw hexablock-api/view-bad.d2: err: failed to compile view-bad.d2: 3:1: unexpected text\n');
  assert.ok(!existsSync(path.join(site, 'd2', 'index.html')));
});

test('a program d2 that does not exist stops the script with 1 and says how to name the program', () => {
  const r = run([tmp('site'), textDir('hexablock-api', ['a-1'])], path.join(scratch, 'no-d2'));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /^error: cannot run the program .*no-d2\. Set D2_BIN to the program d2, or put d2 on PATH\.\n$/);
});

test('a folder with no D2 file stops the script with 1', () => {
  const dir = path.join(tmp('text'), 'hexablock-api');
  mkdirSync(dir, { recursive: true });
  const r = run([tmp('site'), dir], standIn(DRAWS));
  assert.equal(r.status, 1);
  assert.equal(r.stderr, 'error: ' + dir + ' holds no D2 file. Run d2.mjs on the model first.\n');
});

test('two folders with one name stop the script with 1, because one would write over the other', () => {
  const site = tmp('site');
  const r = run([site, textDir('hexablock-api', ['a-1']), textDir('hexablock-api', ['b-2'])], standIn(DRAWS));
  assert.equal(r.status, 1);
  assert.equal(r.stderr, 'error: two folders have the name hexablock-api. Give each repository its own folder name.\n');
  assert.ok(!existsSync(path.join(site, 'd2')));
});

test('a wrong call ends with 2', () => {
  const r = run([tmp('site')], standIn(DRAWS));
  assert.equal(r.status, 2);
  assert.equal(r.stderr, 'usage: node d2-site.mjs <site-dir> <d2-dir>...\n');
});
