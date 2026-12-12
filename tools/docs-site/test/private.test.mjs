// These tests check what a visitor sees of a private repository: no broken badge, and a mark on each link that needs access.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from '../build.mjs';
import { buildDocs } from './fixture.mjs';

const CLI = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), 'build.mjs');
const ORG = 'https://github.com/Hexablock-Suite';
const API = {
  'src/main.ts': 'export {};\n',
  'README.md': [
    '# API', '',
    `[![CI](${ORG}/hexablock-api/actions/workflows/ci.yml/badge.svg?branch=main)](${ORG}/hexablock-api/actions/workflows/ci.yml)`,
    `[![App CI](https://img.shields.io/github/actions/workflow/status/Hexablock-Suite/hexablock-app/ci.yml?label=CI)](${ORG}/hexablock-app/actions)`,
    '[![License](https://img.shields.io/badge/license-MIT-blue)](#api)', '', '<a id="kept"></a>', '',
    `See [the source](src/main.ts), [the issue](${ORG}/hexablock-api/issues/90), [the app](${ORG}/hexablock-app#engine),`,
    `[the tools](${ORG}/.github/pull/1), [a sibling](${ORG}/hexablock-api-docs) and [marked](https://github.com/markedjs/marked).`, '',
  ].join('\n'),
  'docs/PLAIN.md': '# Plain\n\nText.\n',
};
const APP = { 'README.md': '# App\n\nText.\n' };

// linkOf gives the whole <a> element of one address.
const linkOf = (html, href) => html.match(new RegExp(`<a [^>]*href="${href.replace(/[.?#]/g, '\\$&')}"[^>]*>[\\s\\S]*?</a>`))?.[0];
const count = (html, text) => html.split(text).length - 1;

test('a CI badge of a private repository goes away with its link, and the other badges stay', async (t) => {
  const { read } = await buildDocs(t, { 'hexablock-api': API, 'hexablock-app': APP });
  const readme = read('hexablock-api/index.html');
  assert.doesNotMatch(readme, /badge\.svg|img\.shields\.io\/github/);
  assert.doesNotMatch(readme, /actions/, 'no empty link stays');
  assert.match(readme, /<a href="#api"><img src="https:\/\/img\.shields\.io\/badge\/license-MIT-blue"/);
  assert.match(readme, /<a id="kept"><\/a>/, 'a link that was empty before stays');
});

test('a link to a private repository stays a link and says that it needs access', async (t) => {
  const { read } = await buildDocs(t, { 'hexablock-api': API, 'hexablock-app': APP });
  const readme = read('hexablock-api/index.html');
  const blob = ORG + '/hexablock-api/blob/main/';
  for (const href of [blob + 'src/main.ts', ORG + '/hexablock-api/issues/90', ORG + '/hexablock-app#engine', blob + 'README.md']) {
    const a = linkOf(readme, href);
    assert.match(a, /^<a class="private-link" title="Private repository: you need access on GitHub" /, href);
    assert.match(a, /<span class="visually-hidden"> \(private repository, access needed\)<\/span><\/a>$/, href);
  }
  for (const href of [ORG + '/.github/pull/1', ORG + '/hexablock-api-docs', 'https://github.com/markedjs/marked', '#api']) {
    assert.doesNotMatch(linkOf(readme, href), /private/, href);
  }
});

test('a page with such links shows one note, also when only its foot has one', async (t) => {
  const { read } = await buildDocs(t, { 'hexablock-api': API, 'hexablock-app': APP });
  for (const page of ['hexablock-api/index.html', 'hexablock-api/docs/PLAIN.html']) {
    assert.equal(count(read(page), '<p class="private-note">'), 1, page);
  }
  assert.match(read('hexablock-api/index.html'), /<\/h1>\s*<p class="private-note">[^<]*dotted/);
  assert.match(read('hexablock-api/docs/PLAIN.html'), /<footer class="page-foot">[\s\S]*<p class="private-note">/);
  assert.equal(count(read('index.html'), 'private-note'), 0);
});

test('--public keeps the badge and the plain links of that repository only', async (t) => {
  const { read } = await buildDocs(t, { 'hexablock-api': API, 'hexablock-app': APP }, { publicRepos: ['hexablock-api'] });
  const readme = read('hexablock-api/index.html');
  assert.match(readme, /hexablock-api\/actions\/workflows\/ci\.yml\/badge\.svg/);
  assert.doesNotMatch(linkOf(readme, ORG + '/hexablock-api/issues/90'), /private/);
  assert.match(linkOf(readme, ORG + '/hexablock-app#engine'), /private-link/);
  assert.doesNotMatch(read('hexablock-api/docs/PLAIN.html'), /private/);
  assert.match(read('hexablock-app/index.html'), /private-link/);
});

test('--public is optional and repeatable, and a name that no --repo gives is a bad call', () => {
  const base = ['--repo', 'a=/x', '--repo', 'b=/y', '--out', '/z'];
  assert.deepEqual(parseArgs(base).publicRepos, []);
  assert.deepEqual(parseArgs(['--public', 'b', ...base, '--public', 'a']).publicRepos, ['b', 'a']);
  assert.equal(parseArgs([...base, '--public', 'c']), null);
  const bad = spawnSync(process.execPath, [CLI, ...base, '--public', 'c'], { encoding: 'utf8' });
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /^usage: .*\[--public <name>\]/);
});
