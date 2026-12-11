// These tests build the site of two tiny fixture repositories and read the result.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../build.mjs';
import { checkSite } from '../check-links.mjs';
import { PNG, SECRETS, scratch, tinyApi, tinyApp, writeTree } from './fixture.mjs';

const CLI = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), 'build.mjs');
// The icon of the landing page. The docs pages show the same file.
const ICON = path.join(path.dirname(CLI), '..', '..', 'profile', 'assets', 'game-lines.svg');

// fixture writes both repositories and builds their site into <tmp>/site/docs.
// The site folder also gets the stubs of the landing, the class diagram page and the D2 drawings.
async function fixture(t) {
  const dir = scratch(t);
  const api = writeTree(path.join(dir, 'hexablock-api'), tinyApi());
  const app = writeTree(path.join(dir, 'hexablock-app'), tinyApp());
  const site = path.join(dir, 'site');
  writeTree(site, { 'index.html': 'landing', 'diagram/index.html': 'diagram', 'd2/index.html': 'd2' });
  const out = path.join(site, 'docs');
  const stats = await build({ repos: [{ name: 'hexablock-api', dir: api }, { name: 'hexablock-app', dir: app }], out });
  const read = (rel) => readFileSync(path.join(out, rel), 'utf8');
  return { dir, site, out, stats, read };
}

function allFiles(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => path.relative(dir, path.join(e.parentPath, e.name)).split(path.sep).join('/'))
    .sort();
}

test('the build writes the docs home, one page per Markdown page and only the linked files', async (t) => {
  const { out, stats } = await fixture(t);
  const files = allFiles(out);
  const pages = files.filter((f) => f.endsWith('.html') && !f.includes('/views/'));
  assert.deepEqual(pages, [
    'hexablock-api/docs/DEPLOY.html', 'hexablock-api/docs/EXTENSIBILITY.html', 'hexablock-api/docs/architecture/layers.html',
    'hexablock-api/docs/index.html', 'hexablock-api/index.html',
    'hexablock-app/docs/REVIEW-DEMO.html', 'hexablock-app/docs/web/index.html', 'hexablock-app/index.html',
    'index.html',
  ]);
  for (const f of [
    'hexablock-api/docs/assets/banner.svg', 'hexablock-api/docs/architecture/layers/views/rings.png',
    'hexablock-api/docs/architecture/layers/views/rings.html', 'hexablock-app/docs/web/screenshots/home.png',
    'assets/site.css', 'assets/site.js', 'assets/mermaid.min.js', 'assets/fonts/YoungSerif-Regular.ttf', 'assets/fonts/OFL.txt',
  ]) assert.ok(files.includes(f), f);
  assert.ok(!files.includes('hexablock-api/docs/unused.png'), 'a file that no page links to stays out');
  assert.deepEqual(
    { pages: stats.pages, files: stats.files, github: stats.github, mermaid: stats.mermaid },
    { pages: 8, files: 4, github: 5, mermaid: 1 },
  );
});

test('no dotfile, no env file and no secret value reaches the output', async (t) => {
  const { out } = await fixture(t);
  const files = allFiles(out);
  assert.deepEqual(files.filter((f) => f.split('/').some((s) => s.startsWith('.'))), []);
  assert.deepEqual(files.filter((f) => /leak|hidden/.test(f)), []);
  for (const f of files) {
    const body = readFileSync(path.join(out, f), 'latin1');
    for (const s of SECRETS) assert.ok(!body.includes(s), `${f} holds ${s}`);
  }
});

test('the links of a page are rewritten: pages to .html, repository files to GitHub, the site links stay', async (t) => {
  const { read } = await fixture(t);
  const readme = read('hexablock-api/index.html');
  for (const href of [
    'docs/architecture/layers.html#the-rings', 'docs/DEPLOY.html',
    'https://github.com/Hexablock-Suite/hexablock-api/blob/main/src/main.ts#L1',
    'https://github.com/Hexablock-Suite/hexablock-api/tree/main/test',
    'https://github.com/Hexablock-Suite/hexablock-api/blob/main/AGENTS.md',
    'https://hexablock-suite.github.io/.github/diagram/#api~User',
    '../.env',
  ]) assert.ok(readme.includes(`href="${href}"`), href);
  assert.match(readme, /<img src="docs\/assets\/banner\.svg" alt="Tiny API banner"/);
  assert.match(readme, /<h2 id="architecture">/);
  assert.match(readme, /<h2 id="architecture-1">/);
  assert.match(readme, /<h2 id="project-title--badges">/);
  const layers = read('hexablock-api/docs/architecture/layers.html');
  assert.match(layers, /<img src="layers\/views\/rings\.png" alt="The rings" width="1" height="1" loading="lazy" decoding="async">/);
  assert.ok(layers.includes('href="../../index.html#architecture"'));
  assert.ok(layers.includes('href="https://github.com/Hexablock-Suite/hexablock-api/blob/main/docs/.env"'));
  assert.ok(layers.includes('href="https://github.com/Hexablock-Suite/hexablock-api/blob/main/docs/architecture/classes.drawio"'));
  assert.ok(read('hexablock-app/index.html').includes('href="docs/web/index.html#the-screenshots"'));
});

test('a page with a mermaid block loads mermaid from the site and the token theme; a page with none does not', async (t) => {
  const { read } = await fixture(t);
  const readme = read('hexablock-api/index.html');
  assert.match(readme, /<pre class="mermaid">flowchart LR\n {2}A\[&quot;a &lt;b&gt;&quot;\] --&gt; B<\/pre>/);
  assert.match(readme, /<script src="\.\.\/assets\/mermaid\.min\.js" defer><\/script>\n<script src="\.\.\/assets\/site\.js" defer><\/script>/,
    'mermaid loads first, so site.js finds it and turns its start on load off');
  const theme = JSON.parse(readme.match(/<script type="application\/json" id="diagram-theme">([^<]*)<\/script>/)[1]);
  assert.equal(theme.fontFamily, 'Young Serif');
  assert.equal(theme.primaryTextColor, '#2B2522');
  assert.doesNotMatch(read('hexablock-api/docs/DEPLOY.html'), /mermaid/);
});

test('the navigation reaches both repositories, the topic groups, the diagrams and the landing', async (t) => {
  const { read } = await fixture(t);
  const home = read('index.html');
  for (const href of ['hexablock-api/index.html', 'hexablock-app/index.html', '../diagram/', '../d2/', '../']) {
    assert.ok(home.includes(`href="${href}"`), href);
  }
  assert.match(home, /Tiny backend for the tests\./);
  assert.match(home, /Mobile client for the tests\./);
  const page = read('hexablock-api/docs/architecture/layers.html');
  for (const href of ['../../../index.html', '../../../../diagram/', '../../../../d2/', '../../../../', '../../index.html#architecture',
    '../DEPLOY.html', '../../../hexablock-app/index.html', '../../../assets/site.css']) {
    assert.ok(page.includes(`href="${href}"`), href);
  }
  for (const group of ['Overview', 'Architecture', 'Project', 'Diagrams']) assert.match(page, new RegExp(`>${group}<`));
  assert.match(page, /<a href="layers\.html" aria-current="page">Layers<\/a>/);
  assert.match(page, /<a class="skip" href="#main">/);
  assert.match(read('hexablock-app/index.html'), /href="docs\/REVIEW-DEMO\.html">Review demo</);
});

test('every docs page names the icon of the landing page, and the build publishes that file', async (t) => {
  const { out, read } = await fixture(t);
  const pages = allFiles(out).filter((f) => f.endsWith('.html') && !f.includes('/views/'));
  assert.equal(pages.length, 9);
  for (const page of pages) {
    const m = read(page).match(/<link rel="icon" href="([^"]+)" type="image\/svg\+xml">/);
    assert.ok(m, `${page} names no icon`);
    const file = path.join(out, path.posix.normalize(path.posix.join(path.posix.dirname(page), m[1])));
    assert.ok(existsSync(file), `${page}: the build does not publish ${m[1]}`);
    assert.deepEqual(readFileSync(file), readFileSync(ICON), `${page}: ${m[1]} is not the icon of the landing page`);
  }
});

test('the link check passes on the built site except the README link that leaves the repository', async (t) => {
  const { site } = await fixture(t);
  assert.deepEqual(checkSite(site).broken, [{ page: 'docs/hexablock-api/index.html', target: '../.env' }]);
});

test('the command line builds the site, and refuses a bad call or a folder that is not empty', (t) => {
  const dir = scratch(t);
  const app = writeTree(path.join(dir, 'hexablock-app'), tinyApp());
  const out = path.join(dir, 'out');
  const ok = spawnSync(process.execPath, [CLI, '--repo', 'hexablock-app=' + app, '--out', out], { encoding: 'utf8' });
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /docs-site: 1 repositories, 3 pages, 1 files, 0 GitHub links, 0 mermaid blocks/);
  assert.ok(existsSync(path.join(out, 'hexablock-app/index.html')));
  const again = spawnSync(process.execPath, [CLI, '--repo', 'hexablock-app=' + app, '--out', out], { encoding: 'utf8' });
  assert.equal(again.status, 1);
  assert.match(again.stderr, /is not empty/);
  const bad = spawnSync(process.execPath, [CLI, '--repo', 'hexablock-app', '--out', path.join(dir, 'x')], { encoding: 'utf8' });
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /usage: node build\.mjs --repo <name>=<checkout> \[--repo \.\.\.\] --out <dir>/);
  const noReadme = path.join(dir, 'empty');
  mkdirSync(noReadme);
  writeFileSync(path.join(noReadme, 'x.txt'), '');
  const none = spawnSync(process.execPath, [CLI, '--repo', 'empty=' + noReadme, '--out', path.join(dir, 'y')], { encoding: 'utf8' });
  assert.equal(none.status, 1);
  assert.match(none.stderr, /empty: no README\.md/);
});

test('an img src with a lone "%" builds, and the link check reports the missing file', async (t) => {
  const dir = scratch(t);
  const app = writeTree(path.join(dir, 'hexablock-app'), { 'README.md': '# App\n\n<img src="100%.png" alt="x">\n' });
  const site = writeTree(path.join(dir, 'site'), { 'index.html': 'landing', 'diagram/index.html': 'diagram', 'd2/index.html': 'd2' });
  await build({ repos: [{ name: 'hexablock-app', dir: app }], out: path.join(site, 'docs') });
  assert.match(readFileSync(path.join(site, 'docs/hexablock-app/index.html'), 'utf8'), /<img src="100%\.png" alt="x" loading="lazy" decoding="async">/);
  assert.deepEqual(checkSite(site).broken, [{ page: 'docs/hexablock-app/index.html', target: '100%.png' }]);
});

test('two sources that write one site file stop the build with one line that names both', async (t) => {
  const dir = scratch(t);
  const cases = [
    [{ 'README.md': '# A\n', 'docs/x.md': '# X\n\n[view](x.html)\n', 'docs/x.html': '<p>x</p>' },
      'two sources write hexablock-app/docs/x.html: hexablock-app/docs/x.md and hexablock-app/docs/x.html'],
    [{ 'README.md': '# A\n', 'docs/README.md': '# Docs\n', 'docs/index.md': '# Index\n' },
      'two sources write hexablock-app/docs/index.html: hexablock-app/docs/README.md and hexablock-app/docs/index.md'],
  ];
  for (const [i, [files, line]] of cases.entries()) {
    const app = writeTree(path.join(dir, 'app' + i), files);
    const out = path.join(dir, 'out' + i);
    const cli = spawnSync(process.execPath, [CLI, '--repo', 'hexablock-app=' + app, '--out', out], { encoding: 'utf8' });
    assert.equal(cli.status, 1, cli.stdout + cli.stderr);
    assert.equal(cli.stderr, 'docs-site: ' + line + '\n');
    assert.equal(existsSync(out), false, 'the build writes nothing');
  }
});

test('the command runs through a symbolic link to its folder', (t) => {
  const dir = scratch(t);
  const link = path.join(dir, 'tool');
  symlinkSync(path.dirname(CLI), link);
  const bad = spawnSync(process.execPath, [path.join(link, 'build.mjs'), '--repo', 'x'], { encoding: 'utf8' });
  assert.equal(bad.status, 2, bad.stdout + bad.stderr);
  assert.match(bad.stderr, /usage: node build\.mjs/);
});
