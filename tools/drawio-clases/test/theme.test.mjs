// These tests check that the style files of the tool use only the colors of theme.ts of hexablock-app.
// theme-tokens.json holds a copy of those colors (README.md, «Look»). A test is not a style file.
// The layer colors are the one exception: they follow the convention of the course. A test pins their values and their files.
// views.mjs is not a style file either: it reads the colors of the product views, old and new.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LAYERS, softFills } from '../gen.mjs';

const DIR = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

// The files that give the page, the .drawio file and the PNG files their look.
const STYLE_FILES = [
  'page/src/page.css', 'page/src/head.html', 'page/src/body.html', 'page/src/app.js', 'page/src/box-text.js', 'page/src/view.js',
  'page/src/scenario.js', 'page/src/use-cases.js', 'page/src/focus.js', 'page/build.mjs', 'page/export.mjs', 'page/layout.mjs',
  'gen.mjs', 'render.mjs', 'check.mjs', 'd2.mjs', 'd2-site.mjs',
];

// The colors of the four layers: the domain is yellow, the application is purple, and the two infrastructure layers are blue in two tones.
// They are no token of theme.ts (decision of Hexablock-Suite/.github#28, 2026-12-11).
const LAYER_COLORS = {
  1: { fill: '#f9f4dc', stroke: '#b45309' },
  2: { fill: '#efe7f8', stroke: '#7e22ce' },
  3: { fill: '#e2ebf8', stroke: '#1d4ed8' },
  4: { fill: '#cfdcf3', stroke: '#1e3a8a' },
};
// Only the two files that define the layers can hold those colors.
const LAYER_FILES = ['gen.mjs', 'page/src/page.css'];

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

test('S7: every color of the style files is a token of theme.ts, except the layer colors in the two files that define them', () => {
  const tokens = tokenSet();
  const withLayers = new Set([...tokens, ...Object.values(LAYER_COLORS).flatMap((c) => [c.fill, c.stroke])]);
  const found = STYLE_FILES.flatMap((f) => strays(readFileSync(path.join(DIR, f), 'utf8'), LAYER_FILES.includes(f) ? withLayers : tokens).map((s) => `${f}:${s}`));
  assert.deepEqual(found, []);
});

// cssVar gives the color that page.css sets for one custom property of :root.
function cssVar(name) {
  const m = new RegExp(`${name}:\\s*(#[0-9a-f]+);`, 'i').exec(readFileSync(path.join(DIR, 'page/src/page.css'), 'utf8'));
  assert.ok(m, `page.css sets no color for ${name}`);
  return normalize(m[1]);
}

test('#28: each layer has the fill and the line color of the course, in the drawio export and in the page', () => {
  for (const [layer, { fill, stroke }] of Object.entries(LAYER_COLORS)) {
    assert.deepEqual([normalize(LAYERS[layer].fill), normalize(LAYERS[layer].stroke)], [fill, stroke], `gen.mjs, layer ${layer}`);
    assert.deepEqual([cssVar(`--l${layer}`), cssVar(`--l${layer}-a`)], [fill, stroke], `page.css, layer ${layer}`);
  }
});

// contrast gives the WCAG contrast ratio of two #rrggbb colors.
function contrast(a, b) {
  const luminance = (hex) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

test('#28: a ghost line has a contrast of 3:1 or more on the fill of each layer', () => {
  for (const [layer, { fill }] of Object.entries(LAYER_COLORS)) {
    const ratio = contrast(cssVar('--ghost'), fill);
    assert.ok(ratio >= 3, `layer ${layer}: ${ratio.toFixed(2)}:1`);
  }
});

// A folder frame and a view frame have no border, so the step between two fills is what a reader sees.
// The floor is for a projector: 1.12:1 between a band and a folder, and between a folder and a view frame.
test('S1: each soft fill reads on the fill under it, and a ghost line keeps 3:1 or more on it', () => {
  for (const [layer, { fill }] of Object.entries(LAYER_COLORS)) {
    const { group, frame } = softFills(layer);
    for (const [name, step] of Object.entries({ 'folder on band': contrast(group, fill), 'view on folder': contrast(frame, group) })) {
      assert.ok(step >= 1.12, `layer ${layer}, ${name}: ${step.toFixed(3)}:1`);
    }
    for (const soft of [group, frame]) assert.ok(contrast(cssVar('--ghost'), soft) >= 3, `layer ${layer}: ${contrast(cssVar('--ghost'), soft).toFixed(2)}:1 on ${soft}`);
  }
});
