// These tests check that the style files of the tool use only the colors of theme.ts of hexablock-app.
// theme-tokens.json holds a copy of those colors (README.md, «Look»). A test is not a style file.
// views.mjs is not a style file either: it reads the colors of the product views, old and new.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

// The files that give the page, the .drawio file and the PNG files their look.
const STYLE_FILES = [
  'page/src/page.css', 'page/src/head.html', 'page/src/body.html', 'page/src/app.js', 'page/src/box-text.js', 'page/src/view.js',
  'page/src/scenario.js', 'page/src/use-cases.js', 'page/build.mjs', 'page/export.mjs', 'page/layout.mjs',
  'gen.mjs', 'render.mjs', 'check.mjs', 'd2.mjs', 'd2-site.mjs',
];

// A hex color: #rgb, #rgba, #rrggbb or #rrggbbaa. An HTML entity such as &#123; is no color.
const HEX = /(?<![&\w])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])/gi;
// An rgb() or rgba() color with numbers. A color with var() inside is no literal.
const RGB = /rgba?\(\s*[\d.]+%?(?:\s*,\s*|\s+)[\d.]+%?(?:\s*,\s*|\s+)[\d.]+%?(?:\s*[,/]\s*[\d.]+%?)?\s*\)/gi;

// normalize gives one spelling of a color: #rrggbb, or rgba(r,g,b,a) when the color is not opaque.
export function normalize(color) {
  const c = color.toLowerCase();
  if (c.startsWith('#')) {
    const h = c.length <= 5 ? [...c.slice(1)].map((d) => d + d).join('') : c.slice(1);
    if (h.length === 6 || h.endsWith('ff')) return '#' + h.slice(0, 6);
    return normalize('rgba(' + [0, 2, 4].map((k) => parseInt(h.slice(k, k + 2), 16)).join(',') + ',' + parseInt(h.slice(6), 16) / 255 + ')');
  }
  const parts = c.slice(c.indexOf('(') + 1, -1).split(/[\s,/]+/).filter(Boolean);
  const rgb = parts.slice(0, 3).map((p) => (p.endsWith('%') ? Math.round(parseFloat(p) * 2.55) : Number(p)));
  const a = parts[3] === undefined ? 1 : parts[3].endsWith('%') ? parseFloat(parts[3]) / 100 : Number(parts[3]);
  if (a === 1) return '#' + rgb.map((v) => v.toString(16).padStart(2, '0')).join('');
  return 'rgba(' + rgb.join(',') + ',' + Math.round(a * 1000) / 1000 + ')';
}

// strays gives each color literal of a text that is not a token, with its line number.
export function strays(text, tokens) {
  const out = [];
  text.split('\n').forEach((line, i) => {
    for (const m of [...line.matchAll(HEX), ...line.matchAll(RGB)]) if (!tokens.has(normalize(m[0]))) out.push(`${i + 1}: ${m[0]}`);
  });
  return out;
}

// tokenSet gives the normalized colors of theme-tokens.json.
function tokenSet() {
  const doc = JSON.parse(readFileSync(path.join(DIR, 'theme-tokens.json'), 'utf8'));
  const set = new Set();
  const walk = (v) => {
    if (typeof v === 'string' && (v.startsWith('#') || v.startsWith('rgb'))) set.add(normalize(v));
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(doc);
  return set;
}

test('the token copy names its source and holds the 56 distinct color literals of theme.ts', () => {
  const doc = JSON.parse(readFileSync(path.join(DIR, 'theme-tokens.json'), 'utf8'));
  assert.match(doc.source, /src\/infrastructure\/ui\/theme\.ts$/);
  assert.match(doc.commit, /^4b4ad8b0/);
  assert.equal(doc.worldTones.length, 4);
  const literals = [];
  const walk = (v) => {
    if (typeof v === 'string' && (v.startsWith('#') || v.startsWith('rgb'))) literals.push(v);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(doc);
  assert.equal(new Set(literals).size, 56);
});

test('S7: the check finds one stray color among tokens, in every spelling', () => {
  const tokens = tokenSet();
  const css = [
    ':root { --ink: #2B2522; --surface: #fff; --shadow: rgba(0, 0, 0, 0.22); --sheen: rgb(255 255 255 / .35); }',
    '.a { color: #2b2522; fill: var(--ink); background: rgb(var(--x)); content: "&#123;"; }',
    '.b { color: #17212a; }',
  ].join('\n');
  assert.deepEqual(strays(css, tokens), ['3: #17212a']);
  assert.deepEqual(strays('#123 #abcd rgba(1, 2, 3, 0.5) #0f6f74ff', tokens), ['1: #123', '1: #abcd', '1: #0f6f74ff', '1: rgba(1, 2, 3, 0.5)']);
});

test('S7: every color of the style files is a token of theme.ts', () => {
  const tokens = tokenSet();
  const found = STYLE_FILES.flatMap((f) => strays(readFileSync(path.join(DIR, f), 'utf8'), tokens).map((s) => `${f}:${s}`));
  assert.deepEqual(found, []);
});
