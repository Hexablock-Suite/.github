// These tests check that the look takes every color from the tokens of hexablock-app theme.ts (S5).
// tools/drawio-clases/theme-tokens.json holds those tokens. The style files of this tool hold no color literal:
// they use the custom properties that the build writes from that file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tokenCss } from '../lib/theme.mjs';

const DIR = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const STYLE_FILES = ['src/site.css', 'src/site.js', 'src/search.js', 'src/rank.js', 'lib/layout.mjs', 'lib/theme.mjs', 'lib/markdown.mjs', 'lib/fonts.mjs',
  'lib/private.mjs', 'lib/search.mjs', 'build.mjs'];
const LITERAL = /(?<![&\w])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])|rgba?\(\s*\d|hsla?\(\s*\d|oklch\(\s*\d/gi;

test('the style files hold no color literal', () => {
  for (const f of STYLE_FILES) {
    const hits = readFileSync(path.join(DIR, f), 'utf8').split('\n').flatMap((l, i) => [...l.matchAll(LITERAL)].map((m) => `${f}:${i + 1}: ${m[0]}`));
    assert.deepEqual(hits, []);
  }
});

test('the token sheet names its source and gives each token of theme-tokens.json a custom property', () => {
  const tokens = JSON.parse(readFileSync(path.join(DIR, '../drawio-clases/theme-tokens.json'), 'utf8'));
  const css = tokenCss(tokens);
  assert.match(css, /hexablock-app src\/infrastructure\/ui\/theme\.ts/);
  assert.match(css, new RegExp(tokens.commit));
  assert.match(css, /--ink: #2B2522;/);
  assert.match(css, /--ink-muted: #6A5D57;/);
  assert.match(css, /--ribbon-deep: #B03A24;/);
  assert.match(css, /--scrim: rgba\(43, 37, 34, 0\.6\);/);
  assert.match(css, /--world-1-tone: #F57A2A;/);
  assert.match(css, /--world-4-wash: #CBE4F8;/);
  assert.match(css, /--piece-teal: #2EC4B6;/);
  assert.match(css, /--shadow-soft: rgba\(0, 0, 0, 0\.14\);/);
  const site = readFileSync(path.join(DIR, 'src/site.css'), 'utf8');
  for (const v of new Set([...site.matchAll(/var\((--[a-z0-9-]+)/g)].map((m) => m[1]))) {
    assert.ok(css.includes(v + ':') || site.includes(v + ':'), `${v} has no value`);
  }
});
