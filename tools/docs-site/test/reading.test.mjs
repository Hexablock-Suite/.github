// These tests check the reading face of the long text (brand/DESIGN.md, Typography).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { buildDocs, tinyApp } from './fixture.mjs';

test('the build publishes only the latin files of the reading face, with their ranges and the license', async (t) => {
  const { out, read } = await buildDocs(t, { 'hexablock-app': tinyApp() });
  const css = read('assets/site.css');
  const faces = [...css.matchAll(/@font-face \{[^}]*Source Sans 3 Variable[^}]*\}/g)].map((m) => m[0]);
  assert.deepEqual(faces.map((f) => f.match(/url\(([^)]+)\)/)[1]).sort(), [
    'fonts/source-sans-3-latin-ext-wght-italic.woff2', 'fonts/source-sans-3-latin-ext-wght-normal.woff2',
    'fonts/source-sans-3-latin-wght-italic.woff2', 'fonts/source-sans-3-latin-wght-normal.woff2',
  ]);
  for (const face of faces) {
    assert.match(face, /unicode-range: U\+/);
    assert.match(face, /font-weight: 200 900;/);
    assert.equal(readFileSync(path.join(out, 'assets', face.match(/url\(([^)]+)\)/)[1])).toString('latin1', 0, 4), 'wOF2');
  }
  assert.ok(existsSync(path.join(out, 'assets/fonts/SourceSans3-LICENSE.txt')));
  assert.match(read('assets/fonts/SourceSans3-LICENSE.txt'), /SIL Open Font License/i);
  assert.match(read('hexablock-app/index.html'), /<link rel="preload" href="\.\.\/assets\/fonts\/source-sans-3-latin-wght-normal\.woff2" as="font" type="font\/woff2" crossorigin>/);
});

test('strong and em take the real bold and italic of the reading face, and a heading keeps its one weight', async (t) => {
  const { read } = await buildDocs(t, { 'hexablock-app': tinyApp() });
  const css = read('assets/site.css');
  assert.ok(!css.includes('linear-gradient'), 'no highlighter under a strong');
  assert.ok(!/\.prose (?:strong|em)[^{]*\{/.test(css), 'no rule replaces the bold or the italic of the text');
  assert.ok(/\.prose[^{]*\{[^}]*font-family: var\(--reading\);/.test(css), 'the long text takes the reading face');
  assert.ok(css.includes('.prose :is(h1, h2, h3, h4, h5, h6, th) :is(strong, b, em, i) { font-weight: inherit; font-style: inherit; }'), 'no fake bold');
  assert.ok(css.includes('font-synthesis: none;'));
});
