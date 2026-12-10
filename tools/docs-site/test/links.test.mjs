// These tests check the link rewriting of one page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rewriteHtml, rewriteUrl } from '../lib/links.mjs';

const FILES = new Set([
  'README.md', 'AGENTS.md', 'package.json', 'src/main.ts', 'src/application/README.md', 'docs/README.md', 'docs/DEPLOY.md',
  'docs/.env', 'docs/architecture/layers.md', 'docs/architecture/classes.drawio', 'docs/architecture/layers/views/rings.png',
  'docs/architecture/layers/views/rings.html', 'docs/web/README.md', 'docs/guide.pdf',
]);
const DIRS = new Set(['.', 'src', 'src/application', 'test', 'docs', 'docs/architecture', 'docs/web']);

// ctx gives the context of one page of the repository "hexablock-api".
function ctx(page) {
  return {
    repo: 'hexablock-api',
    page,
    stat: (rel) => (FILES.has(rel) ? 'file' : DIRS.has(rel) ? 'dir' : null),
    inside: () => true,
  };
}

const BLOB = 'https://github.com/Hexablock-Suite/hexablock-api/blob/main/';
const TREE = 'https://github.com/Hexablock-Suite/hexablock-api/tree/main/';

test('a link to a published page becomes its .html and keeps its anchor', () => {
  const r = ctx('README.md');
  assert.equal(rewriteUrl('docs/architecture/layers.md#the-rings', r).url, 'docs/architecture/layers.html#the-rings');
  assert.equal(rewriteUrl('docs/README.md', r).url, 'docs/index.html');
  assert.equal(rewriteUrl('docs/', r).url, 'docs/');
  assert.equal(rewriteUrl('./docs/web/README.md#the-screenshots', r).url, 'docs/web/index.html#the-screenshots');
  const l = ctx('docs/architecture/layers.md');
  assert.equal(rewriteUrl('../../README.md#architecture', l).url, '../../index.html#architecture');
  assert.equal(rewriteUrl('../DEPLOY.md', l).url, '../DEPLOY.html');
  assert.equal(rewriteUrl('../web/', l).url, '../web/');
});

test('a link to a file under docs/ of a published type stays relative and asks for a copy', () => {
  const l = ctx('docs/architecture/layers.md');
  assert.deepEqual(rewriteUrl('layers/views/rings.png', l), { url: 'layers/views/rings.png', kind: 'asset', asset: 'docs/architecture/layers/views/rings.png' });
  assert.equal(rewriteUrl('layers/views/rings.html', l).asset, 'docs/architecture/layers/views/rings.html');
  assert.equal(rewriteUrl('../guide.pdf', l).asset, 'docs/guide.pdf');
});

test('a link to a repository file outside README.md and docs/ becomes a GitHub address', () => {
  const r = ctx('README.md');
  assert.equal(rewriteUrl('src/main.ts#L1', r).url, BLOB + 'src/main.ts#L1');
  assert.equal(rewriteUrl('AGENTS.md', r).url, BLOB + 'AGENTS.md');
  assert.equal(rewriteUrl('src/application/README.md', r).url, BLOB + 'src/application/README.md');
  assert.equal(rewriteUrl('test/', r).url, TREE + 'test');
  assert.equal(rewriteUrl('src', r).url, TREE + 'src');
  assert.equal(rewriteUrl('/package.json', r).url, BLOB + 'package.json');
  assert.equal(rewriteUrl('docs/architecture/', r).url, TREE + 'docs/architecture');
  const l = ctx('docs/architecture/layers.md');
  assert.equal(rewriteUrl('../../src/main.ts', l).url, BLOB + 'src/main.ts');
  assert.equal(rewriteUrl('classes.drawio', l).url, BLOB + 'docs/architecture/classes.drawio');
  assert.equal(rewriteUrl('../.env', l).url, BLOB + 'docs/.env', 'a refused file under docs/ is never copied');
  assert.equal(rewriteUrl('../.env', l).kind, 'github');
});

test('an external link, a bare anchor, and a link that leaves the repository stay as they are', () => {
  const r = ctx('README.md');
  for (const url of [
    'https://hexablock-suite.github.io/.github/diagram/#api~User', 'https://github.com/x', 'mailto:a@b.c', '#running-tests', '../.env',
    'missing.md', '//cdn.example.org/x.js',
  ]) assert.equal(rewriteUrl(url, r).url, url, url);
  assert.equal(rewriteUrl('../.env', r).kind, 'kept');
});

test('rewriteHtml rewrites href and src of every tag, collects the files and counts the GitHub links', () => {
  const html = '<p><a href="docs/DEPLOY.md">d</a> <img src="docs/architecture/layers/views/rings.png" alt="r"> <a href="src/main.ts?plain=1&amp;x=2">m</a></p>'
    + '<pre><code>&lt;a href=&quot;src/main.ts&quot;&gt;</code></pre>';
  const out = rewriteHtml(html, ctx('README.md'));
  assert.equal(out.html, '<p><a href="docs/DEPLOY.html">d</a> <img src="docs/architecture/layers/views/rings.png" alt="r"> '
    + '<a href="' + BLOB + 'src/main.ts?plain=1&amp;x=2">m</a></p><pre><code>&lt;a href=&quot;src/main.ts&quot;&gt;</code></pre>');
  assert.deepEqual([...out.assets], ['docs/architecture/layers/views/rings.png']);
  assert.equal(out.github, 1);
});

test('rewriteHtml also rewrites srcset, poster and object data, and reads past a quoted ">"', () => {
  const html = '<a title="a > b" href="docs/DEPLOY.md">d</a>'
    + '<img srcset="docs/architecture/layers/views/rings.png 2x, https://example.org/x.png 1x" alt="">'
    + '<video poster="docs/architecture/layers/views/rings.html"></video><object data="docs/guide.pdf"></object>'
    + '<div data="docs/guide.pdf"></div>';
  const out = rewriteHtml(html, ctx('README.md'));
  assert.equal(out.html, '<a title="a > b" href="docs/DEPLOY.html">d</a>'
    + '<img srcset="docs/architecture/layers/views/rings.png 2x, https://example.org/x.png 1x" alt="">'
    + '<video poster="docs/architecture/layers/views/rings.html"></video><object data="docs/guide.pdf"></object>'
    + '<div data="docs/guide.pdf"></div>');
  assert.deepEqual([...out.assets].sort(), ['docs/architecture/layers/views/rings.html', 'docs/architecture/layers/views/rings.png', 'docs/guide.pdf']);
  const l = rewriteHtml('<picture><source srcset="layers/views/rings.png 600w, ../../src/main.ts 300w"></picture>', ctx('docs/architecture/layers.md'));
  assert.equal(l.html, '<picture><source srcset="layers/views/rings.png 600w, ' + BLOB + 'src/main.ts 300w"></picture>');
  assert.equal(l.github, 1);
});
