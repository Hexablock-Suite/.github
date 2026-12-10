// These tests check check-links.mjs (S7): a site-relative link to a file that the site does not hold fails the check.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { symlinkSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkSite } from '../check-links.mjs';
import { scratch, writeTree } from './fixture.mjs';

const CLI = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), 'check-links.mjs');

// site gives a small site. The page b.html links to a missing image when broken is true.
function site(t, broken) {
  return writeTree(scratch(t), {
    'index.html': '<a href="docs/">Docs</a> <a href="https://example.org/x">Out</a> <a href="mailto:a@b.c">Mail</a> <a href="#top">Top</a>',
    'docs/index.html': '<a href="a/b.html?x=1#part">B</a> <a href="../index.html">Up</a> <img src="a/pic.png" alt="">'
      + '<script>const s = \'<img src="nothing.png">\';</script><!-- <a href="gone.html">old</a> -->',
    'docs/a/b.html': broken ? '<img src="missing.png" alt=""><a href="../../diagram/">Diagram</a>' : '<img src="pic.png" alt="">',
    'docs/a/pic.png': 'png',
    ...(broken ? {} : {}),
  });
}

test('a site with one broken link fails and names the page and the target', (t) => {
  const dir = site(t, true);
  const result = checkSite(dir);
  assert.deepEqual(result.broken, [
    { page: 'docs/a/b.html', target: '../../diagram/' },
    { page: 'docs/a/b.html', target: 'missing.png' },
  ]);
  const cli = spawnSync(process.execPath, [CLI, dir], { encoding: 'utf8' });
  assert.equal(cli.status, 1);
  assert.match(cli.stderr, /^docs\/a\/b\.html: missing\.png$/m);
  assert.match(cli.stderr, /^docs\/a\/b\.html: \.\.\/\.\.\/diagram\/$/m);
});

test('the fixed site passes: a folder resolves through its index.html, query and hash are ignored', (t) => {
  const dir = site(t, false);
  const result = checkSite(dir);
  assert.deepEqual(result.broken, []);
  assert.equal(result.pages, 3);
  const cli = spawnSync(process.execPath, [CLI, dir], { encoding: 'utf8' });
  assert.equal(cli.status, 0, cli.stderr);
  assert.match(cli.stdout, /3 pages/);
});

test('a link that leaves the site, a root path and a folder with no index.html are broken', (t) => {
  const dir = writeTree(scratch(t), {
    'index.html': '<a href="../outside.html">x</a> <a href="/docs/">y</a> <a href="empty/">z</a> <a href="pic%20one.png">p</a>',
    'empty/readme.txt': 'no index',
    'pic one.png': 'png',
  });
  assert.deepEqual(checkSite(dir).broken.map((b) => b.target), ['../outside.html', '/docs/', 'empty/']);
});

test('srcset, source srcset, poster and object data are links too, and a quoted ">" does not end the tag', (t) => {
  const dir = writeTree(scratch(t), {
    'index.html': '<img srcset="a.png 1x, missing-2x.png 2x" src="a.png" alt="">'
      + '<a title="a > b" href="missing.html">x</a>'
      + '<a title="see href=fake.html" href="a.png">y</a>'
      + '<picture><source srcset="gone.webp 600w,a.png 300w"></picture>'
      + '<video poster="poster.png"></video><object data="obj.svg"></object><div data="not-a-link.svg"></div>',
    'a.png': 'png',
  });
  assert.deepEqual(checkSite(dir).broken.map((b) => b.target), ['gone.webp', 'missing-2x.png', 'missing.html', 'obj.svg', 'poster.png']);
});

test('the command runs through a symbolic link to its folder', (t) => {
  const dir = scratch(t);
  const link = path.join(dir, 'tool');
  symlinkSync(path.dirname(CLI), link);
  const broken = writeTree(path.join(dir, 'site'), { 'index.html': '<a href="missing.html">x</a>' });
  const cli = spawnSync(process.execPath, [path.join(link, 'check-links.mjs'), broken], { encoding: 'utf8' });
  assert.equal(cli.status, 1, cli.stdout + cli.stderr);
  assert.match(cli.stderr, /^index\.html: missing\.html$/m);
});

test('the command needs one existing folder', (t) => {
  const none = spawnSync(process.execPath, [CLI], { encoding: 'utf8' });
  assert.equal(none.status, 2);
  assert.match(none.stderr, /usage: node check-links\.mjs <site-dir>/);
  const missing = spawnSync(process.execPath, [CLI, path.join(scratch(t), 'nope')], { encoding: 'utf8' });
  assert.equal(missing.status, 2);
});
