// These tests check the docs home: the description of each repository and its entries by intent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDocs, tinyApi, tinyApp } from './fixture.mjs';

const README = [
  '# Tiny API', '', '## Project Title & Badges', '', 'Course line that both repositories share.', '',
  '## Description', '', 'The API stores [the progress](docs/DEPLOY.md) & the levels. It runs on Node 26.1 only.',
  'Third sentence ' + 'long '.repeat(60) + 'end.', '', 'Second paragraph.', '',
  '## Getting Started', '', 'Text.', '', '## Running Tests', '', 'Text.', '',
].join('\n');

// card gives the HTML of the card of one repository.
const card = (home, name) => home.match(new RegExp(`<section class="repo" aria-labelledby="repo-${name}">[\\s\\S]*?</section>`))[0];

// group gives the links of one list of a card, as [address, text].
function group(html, title) {
  const m = html.match(new RegExp(`<h3[^>]*>${title}</h3>\\s*<ul[^>]*>([\\s\\S]*?)</ul>`));
  return m && [...m[1].matchAll(/<a href="([^"]+)">([^<]*)<\/a>/g)].map((a) => [a[1], a[2]]);
}

test('a card takes its description from the section Description, cut at a sentence end', async (t) => {
  const { read } = await buildDocs(t, { 'hexablock-api': { ...tinyApi(), 'README.md': README }, 'hexablock-app': tinyApp() });
  const home = read('index.html');
  assert.match(card(home, 'hexablock-api'), /<p class="repo-tagline">The API stores the progress &amp; the levels\. It runs on Node 26\.1 only\.<\/p>/);
  assert.doesNotMatch(home, /Course line/);
  assert.match(card(home, 'hexablock-app'), /<p class="repo-tagline">Mobile client for the tests\.<\/p>/, 'a README with no such section keeps its first paragraph');
});

test('a card gives three entries by intent and skips a page or a section that does not exist', async (t) => {
  const { read } = await buildDocs(t, {
    'hexablock-api': { ...tinyApi(), 'README.md': README, 'docs/architecture/flows.md': '# Flows\n', 'docs/architecture/extensibility.md': '# Axes\n' },
    'hexablock-app': tinyApp(),
  });
  const api = card(read('index.html'), 'hexablock-api');
  assert.deepEqual(group(api, 'Understand the architecture'), [
    ['hexablock-api/docs/architecture/layers.html', 'Layers'], ['hexablock-api/docs/architecture/flows.html', 'Flows'],
  ]);
  assert.deepEqual(group(api, 'Run it'), [
    ['hexablock-api/index.html#getting-started', 'Getting Started'], ['hexablock-api/index.html#running-tests', 'Running Tests'],
    ['hexablock-api/docs/DEPLOY.html', 'Deploy'],
  ]);
  assert.deepEqual(group(api, 'Extend it'), [
    ['hexablock-api/docs/EXTENSIBILITY.html', 'Extending the API'], ['hexablock-api/docs/architecture/extensibility.html', 'Axes'],
  ]);
  const app = card(read('index.html'), 'hexablock-app');
  for (const title of ['Understand the architecture', 'Run it', 'Extend it']) assert.equal(group(app, title), null, title);
});

test('every other page stays on the home, also a page or a diagram folder that a product adds later', async (t) => {
  const { read } = await buildDocs(t, {
    'hexablock-api': {
      ...tinyApi(), 'README.md': README, 'docs/NEW.md': '# A new page\n', 'docs/architecture/new/deep.md': '# Deep\n',
      'docs/architecture/views/README.md': '# Views\n', 'docs/architecture/views/one.md': '# One\n',
    },
  });
  const api = card(read('index.html'), 'hexablock-api');
  assert.deepEqual(group(api, 'Other pages').map((l) => l[0]), [
    'hexablock-api/index.html', 'hexablock-api/docs/index.html', 'hexablock-api/docs/architecture/new/deep.html',
    'hexablock-api/docs/architecture/views/index.html', 'hexablock-api/docs/NEW.html',
  ]);
  assert.doesNotMatch(api, /project-title--badges/, 'the README link covers the other sections of the README');
});
