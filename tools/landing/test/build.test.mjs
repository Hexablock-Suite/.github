// These tests run build.mjs through its command line over a fixture app folder.
// Each test keeps its files in a fresh system temp directory.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { crc32, deflateSync } from 'node:zlib';

const DIR = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const TOKENS = path.join(DIR, '..', 'drawio-clases', 'theme-tokens.json');
const scratch = mkdtempSync(path.join(tmpdir(), 'landing-test-'));
after(() => rmSync(scratch, { recursive: true, force: true }));

let seq = 0;
const tmp = (name) => {
  seq += 1;
  return path.join(scratch, `${seq}-${name}`);
};
const run = (args) => spawnSync(process.execPath, [path.join(DIR, 'build.mjs'), ...args], { encoding: 'utf8' });

// png gives the bytes of a valid PNG of one gray color.
function png(width, height) {
  const chunk = (type, data) => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(data.length, 0);
    head.write(type, 4, 'ascii');
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, 'ascii'), data])), 0);
    return Buffer.concat([head, data, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 0;
  const rows = Buffer.alloc((width + 1) * height, 0x80);
  for (let y = 0; y < height; y++) rows[y * (width + 1)] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// fixtureApp writes an app folder with the given screenshots and gives its path.
function fixtureApp(shots) {
  const app = tmp('app');
  const dir = path.join(app, 'docs', 'web', 'screenshots');
  mkdirSync(dir, { recursive: true });
  for (const [name, [w, h]] of Object.entries(shots)) writeFileSync(path.join(dir, name), png(w, h));
  return app;
}

// localRefs gives every href and src of a page that is not an external address or an anchor.
function localRefs(html) {
  const refs = [...html.matchAll(/\s(?:href|src)="([^"]*)"/g)].map((m) => m[1]);
  return refs.filter((r) => !/^(?:[a-z]+:|#|\/\/)/i.test(r));
}

const TWO = { 'game-hexa-lines-phone.png': [43, 93], 'map-desktop.png': [128, 80] };

test('a build over an app with two screenshots writes the page, its assets and the two screenshots', () => {
  const app = fixtureApp(TWO);
  const out = tmp('site');
  const r = run(['--app', app, '--out', out]);
  assert.equal(r.status, 0, r.stderr);
  const html = readFileSync(path.join(out, 'index.html'), 'utf8');

  // Each screenshot is a copy of the bytes of the app, with its own size on the img tag.
  for (const name of Object.keys(TWO)) {
    const copy = path.join(out, 'landing', 'screens', name);
    assert.ok(existsSync(copy), name + ' is copied');
    assert.deepEqual(readFileSync(copy), readFileSync(path.join(app, 'docs', 'web', 'screenshots', name)));
  }
  assert.match(html, /<img[^>]*src="landing\/screens\/game-hexa-lines-phone\.png"[^>]*width="43" height="93"/);
  assert.match(html, /<img[^>]*src="landing\/screens\/map-desktop\.png"[^>]*width="128" height="80"/);
  assert.deepEqual(readdirSync(path.join(out, 'landing', 'screens')).sort(), Object.keys(TWO).sort());

  // The calls to action link the docs and the class diagram page, and both private repositories.
  assert.match(html, /href="docs\/"/);
  assert.match(html, /href="diagram\/"/);
  assert.match(html, /href="https:\/\/github\.com\/Hexablock-Suite\/hexablock-app"/);
  assert.match(html, /href="https:\/\/github\.com\/Hexablock-Suite\/hexablock-api"/);
  assert.match(html, /private/i);

  // Every other local link of the page is a file that the build wrote.
  const missing = localRefs(html).filter((r) => r !== 'docs/' && r !== 'diagram/' && !existsSync(path.join(out, r)));
  assert.deepEqual(missing, []);
  // The page names no screenshot that the app does not have.
  assert.doesNotMatch(html, /home-phone\.png/);
  // The page fetches nothing from another host at run time.
  assert.doesNotMatch(html, /<(?:script|link|img)[^>]*(?:src|href)="(?:https?:)?\/\//);
});

test('the rail leaves out the screens of the exclude list', () => {
  const app = fixtureApp({ ...TWO, 'account-desktop.png': [128, 80], 'leaderboard-desktop.png': [128, 80], 'shop-desktop.png': [128, 80] });
  const out = tmp('site');
  const r = run(['--app', app, '--out', out]);
  assert.equal(r.status, 0, r.stderr);
  const html = readFileSync(path.join(out, 'index.html'), 'utf8');
  assert.doesNotMatch(html, /account-desktop\.png|leaderboard-desktop\.png/);
  // A new screen still joins the rail by its name.
  assert.match(html, /src="landing\/screens\/shop-desktop\.png"/);
  assert.deepEqual(readdirSync(path.join(out, 'landing', 'screens')).sort(), [...Object.keys(TWO), 'shop-desktop.png'].sort());
});

test('the build copies the engine, the face, its license and the brand art', () => {
  const out = tmp('site');
  const r = run(['--app', fixtureApp(TWO), '--out', out]);
  assert.equal(r.status, 0, r.stderr);
  const files = ['scrollcraft.js', 'scrollcraft.css', 'page.css', 'page.js', 'tokens.css', 'fonts/YoungSerif-Regular.ttf', 'fonts/OFL.txt', 'art/engine-light.svg'];
  for (const f of files) assert.ok(existsSync(path.join(out, 'landing', f)), f + ' is written');
  assert.deepEqual(readFileSync(path.join(out, 'landing', 'scrollcraft.js')), readFileSync(path.join(DIR, 'engine', 'scrollcraft.js')));
});

test('the colors of the page come from theme-tokens.json', () => {
  const out = tmp('site');
  const r = run(['--app', fixtureApp(TWO), '--out', out]);
  assert.equal(r.status, 0, r.stderr);
  const css = readFileSync(path.join(out, 'landing', 'tokens.css'), 'utf8');
  const tokens = JSON.parse(readFileSync(TOKENS, 'utf8'));
  for (const [name, value] of Object.entries(tokens.palette)) assert.ok(css.includes(`--hb-${name}: ${value};`), name);
  tokens.worldTones.forEach((w, i) => {
    assert.ok(css.includes(`--hb-tone-${i + 1}: ${w.tone};`), 'tone ' + (i + 1));
    assert.ok(css.includes(`--hb-wash-${i + 1}: ${w.wash};`), 'wash ' + (i + 1));
  });
  // The page sources name no color of their own: each color is a token.
  for (const f of ['src/page.css', 'src/page.html', 'src/page.js']) {
    const text = readFileSync(path.join(DIR, f), 'utf8');
    assert.doesNotMatch(text, /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/, f + ' holds a color literal');
  }
});

test('the inline script of the page sends a class page hash to diagram/ and keeps a landing anchor', () => {
  const out = tmp('site');
  const r = run(['--app', fixtureApp(TWO), '--out', out]);
  assert.equal(r.status, 0, r.stderr);
  const html = readFileSync(path.join(out, 'index.html'), 'utf8');
  const head = html.slice(0, html.indexOf('<link'));
  const m = /<script>([\s\S]*?)<\/script>/.exec(head);
  assert.ok(m, 'an inline script comes before the first stylesheet');
  assert.match(html, /\sid="games"/);
  const visit = (hash, search) => {
    const sent = [];
    const location = { hash, search, replace: (u) => sent.push(u) };
    vm.runInNewContext(m[1], { location });
    return sent;
  };
  assert.deepEqual(visit('#api~database-engine', ''), ['diagram/#api~database-engine']);
  assert.deepEqual(visit('#app-GameEngine', '?a=1'), ['diagram/?a=1#app-GameEngine']);
  assert.deepEqual(visit('', ''), []);
  assert.deepEqual(visit('#games', ''), []);
  assert.deepEqual(visit('#docs-site', ''), []);
  assert.deepEqual(visit('#foo~x', ''), []);
  assert.deepEqual(visit('#api-GameEngine', ''), ['diagram/#api-GameEngine']);
});

test('a screenshot that is a symbolic link out of the screenshot folder stays out of the site', () => {
  const app = fixtureApp(TWO);
  const outside = tmp('secret.png');
  writeFileSync(outside, png(12, 12));
  symlinkSync(outside, path.join(app, 'docs', 'web', 'screenshots', 'secret-desktop.png'));
  symlinkSync('map-desktop.png', path.join(app, 'docs', 'web', 'screenshots', 'inner-desktop.png'));
  const out = tmp('site');
  const r = run(['--app', app, '--out', out]);
  assert.equal(r.status, 0, r.stderr);
  const html = readFileSync(path.join(out, 'index.html'), 'utf8');
  assert.doesNotMatch(html, /secret-desktop\.png/);
  assert.equal(existsSync(path.join(out, 'landing', 'screens', 'secret-desktop.png')), false);
  // A link that stays inside the folder is a screenshot like any other.
  assert.match(html, /src="landing\/screens\/inner-desktop\.png"/);
});

test('a screen name with a double hyphen gives a caption with no empty word', () => {
  const app = fixtureApp({ ...TWO, 'a--b-desktop.png': [128, 80] });
  const out = tmp('site');
  const r = run(['--app', app, '--out', out]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(readFileSync(path.join(out, 'index.html'), 'utf8'), /<figcaption><b>A B<\/b><\/figcaption>/);
});

test('the command runs through a symbolic link to its folder', () => {
  const link = tmp('tool');
  symlinkSync(DIR, link);
  const r = spawnSync(process.execPath, [path.join(link, 'build.mjs'), '--app', fixtureApp(TWO)], { encoding: 'utf8' });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stderr, /usage: node build\.mjs --app <dir> --out <dir>/);
});

test('an app with no screenshot folder stops the build and writes no page', () => {
  const app = tmp('empty-app');
  mkdirSync(app);
  const out = tmp('site');
  const r = run(['--app', app, '--out', out]);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /docs\/web\/screenshots/);
  assert.equal(existsSync(path.join(out, 'index.html')), false);
});

test('a missing option prints the usage and exits with 1', () => {
  const r = run(['--app', fixtureApp(TWO)]);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /usage: node build\.mjs --app <dir> --out <dir>/);
});
