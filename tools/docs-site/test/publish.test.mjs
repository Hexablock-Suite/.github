// These tests check the publish filter (S6): the site holds only README.md, docs/ and the files that a page links to.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classify, listPages, outPath } from '../lib/publish.mjs';
import { scratch, tinyApi, writeTree } from './fixture.mjs';

test('README.md and the .md files under docs/ are pages; linked image, view and PDF types under docs/ are files', () => {
  assert.equal(classify('README.md'), 'page');
  assert.equal(classify('docs/README.md'), 'page');
  assert.equal(classify('docs/architecture/layers.md'), 'page');
  for (const ext of ['png', 'svg', 'jpg', 'jpeg', 'gif', 'webp', 'html', 'pdf', 'PNG']) assert.equal(classify('docs/a/b.' + ext), 'asset', ext);
});

test('a dotfile, an env file, a file outside README.md and docs/, and another type are refused', () => {
  for (const rel of [
    '.env', 'docs/.env', 'docs/.env.local', 'docs/a/.secret.png', 'docs/.hidden/note.md', '.github/x.md',
    'AGENTS.md', 'src/README.md', 'src/main.ts', 'package.json', 'docs/architecture/classes.drawio',
    'docs/scenarios.json', 'docs/a.d2', 'docs', '../x/docs/a.md', 'docs/../.env', 'readme.md',
  ]) assert.equal(classify(rel), null, rel);
});

test('a README.md becomes the index.html of its folder; another page takes .html; a file keeps its path', () => {
  assert.equal(outPath('README.md'), 'index.html');
  assert.equal(outPath('docs/README.md'), 'docs/index.html');
  assert.equal(outPath('docs/web/README.md'), 'docs/web/index.html');
  assert.equal(outPath('docs/architecture/layers.md'), 'docs/architecture/layers.html');
  assert.equal(outPath('docs/a/b.png'), 'docs/a/b.png');
});

test('listPages gives README.md and every docs/ page, and never a dotfile or a link out of docs/', (t) => {
  const repo = writeTree(scratch(t), tinyApi());
  assert.deepEqual(listPages(repo), [
    'README.md', 'docs/DEPLOY.md', 'docs/EXTENSIBILITY.md', 'docs/README.md', 'docs/architecture/layers.md',
  ]);
});

test('listPages refuses a README.md that is a link to a file outside the repository', (t) => {
  const dir = scratch(t);
  writeTree(dir, { 'outside.md': '# Outside\n', 'repo/README.md': '->../outside.md', 'repo/docs/a.md': '# A\n' });
  assert.deepEqual(listPages(dir + '/repo'), ['docs/a.md']);
});
