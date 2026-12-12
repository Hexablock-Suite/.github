// These tests check the search: the index that the build writes, the ranking, and the markup of the dialog.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { parts, prepare, search, snippet, wordsOf } from '../src/rank.js';
import { buildDocs, tinyApi, tinyApp } from './fixture.mjs';

const LOG = '# AI Usage Log\n\nHow to read the log.\n\n| Date | Task |\n|---|---|\n| 2026-01-01 | rowsecret |\n\n## Notes\n\nA note below the table.\n';
const trees = () => ({ 'hexablock-api': { ...tinyApi(), 'docs/ai-usage-log.md': LOG }, 'hexablock-app': tinyApp() });

test('the index holds one entry for each section of a published page, and each address resolves', async (t) => {
  const { out, read } = await buildDocs(t, trees());
  const index = JSON.parse(read('assets/search-index.json'));
  assert.deepEqual(index.find((e) => e.url === 'hexablock-app/docs/web/index.html#the-screenshots'),
    { page: 'The web build', repo: 'hexablock-app', heading: 'The screenshots', url: 'hexablock-app/docs/web/index.html#the-screenshots', text: '' });
  assert.deepEqual(index.find((e) => e.url === 'hexablock-api/docs/DEPLOY.html'),
    { page: 'Deploy', repo: 'hexablock-api', heading: 'Deploy', url: 'hexablock-api/docs/DEPLOY.html', text: 'Back to the README.' });
  assert.ok(index.some((e) => e.url === 'hexablock-api/index.html#architecture-1' && e.text === 'The second section with the same name.'));
  for (const e of index) {
    const [file, id] = e.url.split('#');
    assert.ok(existsSync(path.join(out, file)), e.url);
    if (id) assert.ok(read(file).includes(`id="${decodeURIComponent(id)}"`), e.url);
  }
  const pages = readdirSync(out, { recursive: true }).filter((f) => f.startsWith('hexablock-') && f.endsWith('.html') && !f.includes('/views/'));
  assert.deepEqual([...new Set(index.map((e) => e.url.split('#')[0]))].sort(), pages.sort(), 'every published page, and no other file');
  const architecture = index.find((e) => e.url === 'hexablock-api/index.html#architecture').text;
  assert.match(architecture, /const x = "<b>"; a b 1 2/, 'code and cells are plain text');
  assert.doesNotMatch(architecture, /flowchart/, 'the source of a drawing is not text');
});

test('the text above the title joins the entry of the title, and a second H1 keeps its anchor', async (t) => {
  const { read } = await buildDocs(t, { r: { 'README.md': 'Above.\n\n# One\n\nBelow.\n\n# Two\n\nLast.\n' } });
  assert.deepEqual(JSON.parse(read('assets/search-index.json')).map((e) => [e.heading, e.url, e.text]),
    [['One', 'r/index.html', 'Above. Below.'], ['Two', 'r/index.html#two', 'Last.']]);
});

test('the index holds the log of AI usage without its table rows', async (t) => {
  const { read } = await buildDocs(t, trees());
  const log = JSON.parse(read('assets/search-index.json')).filter((e) => e.page === 'AI Usage Log');
  assert.deepEqual(log.map((e) => [e.heading, e.text]), [['AI Usage Log', 'How to read the log.'], ['Notes', 'A note below the table.']]);
});

test('every docs page has the search button and the dialog, and no page loads the index by itself', async (t) => {
  const { read } = await buildDocs(t, trees());
  for (const [page, up] of [['index.html', ''], ['hexablock-api/index.html', '../'], ['hexablock-api/docs/architecture/layers.html', '../../../']]) {
    const html = read(page);
    assert.match(html, /<button class="search-button" type="button" aria-haspopup="dialog" aria-keyshortcuts="\/ Control\+K Meta\+K">/);
    assert.match(html, /<dialog class="search" id="search" aria-label="Search the docs">/);
    assert.match(html, /<p class="search-status" role="status">/);
    assert.ok(html.includes(`<script src="${up}assets/search.js" type="module"></script>`), page);
    assert.doesNotMatch(html, /search-index/, page);
  }
  const css = read('assets/site.css');
  assert.ok(/\n\.search-button \{[^}]*display: none;/.test(css), 'with no script the button does not show');
  assert.ok(/\.js \.search-button \{[^}]*display: inline-flex;/.test(css));
  for (const f of ['assets/search.js', 'assets/rank.js']) assert.doesNotMatch(read(f), /innerHTML|insertAdjacentHTML|outerHTML/, f);
});

const ENTRIES = prepare([
  { page: 'Guide', repo: 'r', heading: 'Intro', url: 'a', text: 'The board rotates a piece many times: rotate, rotate, rotate.' },
  { page: 'Guide', repo: 'r', heading: 'How to rotate', url: 'b', text: 'Nothing else.' },
  { page: 'Rotate', repo: 'r', heading: 'Other', url: 'c', text: 'A técnica of the board.' },
]);
const urls = (query, cap) => search(ENTRIES, query, cap).results.map((e) => e.url);

test('a match in a heading or a title ranks above a match in the body', () => {
  assert.deepEqual(urls('rotate'), ['b', 'c', 'a']);
});

test('a page that the diagram tool generates comes after every page that a person writes', async (t) => {
  const { read } = await buildDocs(t, { r: {
    'README.md': '# One\n\nThe progress of a player.\n',
    'docs/architecture/classes/text/domain.md': '# Progress\n\nProgress use GameId.\n',
  } });
  const entries = prepare(JSON.parse(read('assets/search-index.json')));
  assert.deepEqual(search(entries, 'progress').results.map((e) => e.url), ['r/index.html', 'r/docs/architecture/classes/text/domain.html']);
});

test('every word of the query must match, and case and diacritics do not matter', () => {
  assert.deepEqual(urls('ROTATE board'), ['c', 'a']);
  assert.deepEqual(urls('tecnica'), ['c']);
  assert.deepEqual(urls('te\u0301cnica'), ['c']);
  assert.deepEqual(urls('rotate nowhere'), []);
  assert.deepEqual(urls('   '), []);
  assert.deepEqual(urls('.*'), [], 'a query is text, not a pattern');
});

test('the search caps the results and still gives the full count', () => {
  const r = search(ENTRIES, 'rotate', 2);
  assert.equal(r.results.length, 2);
  assert.equal(r.total, 3);
});

test('the parts of a text mark each match and join to the same text', () => {
  const text = 'Técnica <b>, e\u0301te\u0301 and TECNICA';
  const p = parts(text, wordsOf('tecnica ete'));
  assert.equal(p.map(([s]) => s).join(''), text);
  assert.deepEqual(p.filter(([, hit]) => hit).map(([s]) => s), ['Técnica', 'e\u0301te\u0301', 'TECNICA']);
});

test('a snippet shows the first match with the words around it', () => {
  const text = 'start ' + 'alpha '.repeat(100) + 'needle ' + 'omega '.repeat(100);
  const s = snippet(text, ['needle']);
  assert.match(s, /^… (?:alpha )+needle (?:omega )+…$/);
  assert.ok(s.length < 200);
  assert.equal(snippet('Short text.', ['absent']), 'Short text.');
});
