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
  for (const f of ['src/page.css', 'src/page.html', 'src/page.js', 'src/lang.js']) {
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

// fakeDocument gives a small document for the language script: the elements of the page that carry a data-i18n mark or a language button.
function fakeDocument(html) {
  const els = [...html.matchAll(/<([a-z0-9]+)\b([^>]*)>/g)]
    .filter((m) => /\sdata-(?:i18n|hb-lang)/.test(m[2]))
    .map((m) => {
      const attrs = Object.fromEntries([...m[2].matchAll(/([a-z0-9-]+)="([^"]*)"/g)].map((a) => [a[1], a[2]]));
      const handlers = {};
      return {
        tag: m[1], attrs, handlers, textContent: '',
        getAttribute: (n) => (n in attrs ? attrs[n] : null),
        setAttribute: (n, v) => { attrs[n] = String(v); },
        addEventListener: (type, fn) => { handlers[type] = fn; },
      };
    });
  const root = { lang: /<html lang="([a-z]+)"/.exec(html)[1] };
  return {
    els, documentElement: root,
    querySelectorAll: (sel) => {
      const name = /^\[([a-z0-9-]+)\]$/.exec(sel)[1];
      return els.filter((e) => name in e.attrs);
    },
  };
}

// visitPage runs the language script of a built site on a fake document, with the given browser languages and storage.
function visitPage(out, languages, store) {
  const html = readFileSync(path.join(out, 'index.html'), 'utf8');
  const doc = fakeDocument(html);
  const localStorage = {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
  };
  const ctx = { document: doc, localStorage, navigator: { languages, language: languages[0] } };
  ctx.self = ctx;
  vm.runInNewContext(readFileSync(path.join(out, 'landing', 'lang.js'), 'utf8'), ctx);
  const text = (key) => doc.els.find((e) => e.attrs['data-i18n'] === key).textContent;
  const button = (lang) => doc.els.find((e) => e.attrs['data-hb-lang'] === lang);
  return { doc, text, button };
}

test('the page holds every text in English, and the language script holds both languages', async () => {
  const { COPY } = await import('../src/copy.mjs');
  const out = tmp('site');
  const r = run(['--app', fixtureApp(TWO), '--out', out]);
  assert.equal(r.status, 0, r.stderr);
  const html = readFileSync(path.join(out, 'index.html'), 'utf8');
  assert.match(html, /<html lang="en">/);
  // Each text mark of the page holds the English text of its key.
  const marks = [...html.matchAll(/<([a-z0-9]+)\b[^>]*\sdata-i18n="([^"]+)"[^>]*>([^<]*)<\/\1>/g)];
  assert.ok(marks.length > 20, 'the page marks its texts');
  for (const [, , key, text] of marks) {
    assert.ok(key in COPY.en, key + ' is a key of the copy');
    assert.equal(text.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>'), COPY.en[key], key);
  }
  // Each attribute mark holds the English text too.
  for (const [, attr, key] of html.matchAll(/\sdata-i18n-(alt|aria-label|content)="([^"]+)"/g)) {
    assert.ok(new RegExp('\\sdata-i18n-' + attr + '="' + key.replace(/\./g, '\\.') + '"[^>]*\\s' + attr + '="[^"]+"').test(html), key + ' fills ' + attr);
  }
  assert.doesNotMatch(html, /data-i18n="[^"]+"[^>]*><\//, 'no text mark stays empty');
  // The language selector offers both languages.
  assert.match(html, /data-hb-lang="es"/);
  assert.match(html, /data-hb-lang="en"/);
  assert.ok(existsSync(path.join(out, 'landing', 'lang.js')), 'lang.js is written');
});

test('the language script follows the browser language when the reader has made no choice', () => {
  const out = tmp('site');
  const r = run(['--app', fixtureApp(TWO), '--out', out]);
  assert.equal(r.status, 0, r.stderr);
  const es = visitPage(out, ['es-VE', 'en'], {});
  assert.equal(es.doc.documentElement.lang, 'es');
  assert.equal(es.text('cta.docs'), 'Leer la documentación');
  assert.equal(es.button('es').attrs['aria-pressed'], 'true');
  assert.equal(es.button('en').attrs['aria-pressed'], 'false');
  const en = visitPage(out, ['fr-FR', 'en-US'], {});
  assert.equal(en.doc.documentElement.lang, 'en');
  assert.equal(en.text('cta.docs'), 'Read the docs');
  // A browser with no language of the page gets English, the base.
  assert.equal(visitPage(out, ['de'], {}).doc.documentElement.lang, 'en');
});

test('a choice of language survives a reload and wins over the browser language', () => {
  const out = tmp('site');
  const r = run(['--app', fixtureApp(TWO), '--out', out]);
  assert.equal(r.status, 0, r.stderr);
  const store = {};
  const first = visitPage(out, ['en-US'], store);
  assert.equal(first.doc.documentElement.lang, 'en');
  first.button('es').handlers.click();
  assert.equal(first.doc.documentElement.lang, 'es');
  assert.equal(first.text('hero.tagline'), 'Cuatro juegos de rompecabezas hexagonales sobre un mismo motor genérico.');
  const alt = first.doc.els.find((e) => e.attrs['data-i18n-alt']);
  assert.ok(alt && alt.attrs.alt && alt.attrs.alt !== '', 'an image gets its Spanish alt text');
  // The reload reads the stored choice.
  const again = visitPage(out, ['en-US'], store);
  assert.equal(again.doc.documentElement.lang, 'es');
  assert.equal(again.text('cta.docs'), 'Leer la documentación');
  again.button('en').handlers.click();
  assert.equal(visitPage(out, ['es'], store).doc.documentElement.lang, 'en');
  // A stored value that is no language of the page gives way to the browser language.
  assert.equal(visitPage(out, ['es'], { 'hb-lang': 'xx' }).doc.documentElement.lang, 'es');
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
