// Turns the tokens of hexablock-app theme.ts into the custom properties of the site and the theme of the mermaid drawings (S5).
// The tokens come from tools/drawio-clases/theme-tokens.json. This file adds no color: it only names, mixes and copies tokens.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const TOKENS_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'drawio-clases', 'theme-tokens.json');

export function readTokens(file = TOKENS_FILE) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

// kebab turns a camelCase token name into a custom property name.
const kebab = (s) => s.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());

// tokenCss gives one :root rule with a custom property for each token, and a comment that names the source.
export function tokenCss(tokens) {
  const lines = [];
  for (const [k, v] of Object.entries(tokens.palette)) lines.push(`--${kebab(k)}: ${v};`);
  for (const [k, v] of Object.entries(tokens.pieceColors)) lines.push(`--piece-${kebab(k)}: ${v};`);
  tokens.worldTones.forEach((w, i) => lines.push(`--world-${i + 1}-tone: ${w.tone};`, `--world-${i + 1}-wash: ${w.wash};`));
  for (const [k, v] of Object.entries(tokens.shadow)) lines.push(`--shadow-${kebab(k)}: ${v};`);
  tokens.tileFaces.forEach((v, i) => lines.push(`--tile-${i + 1}: ${v};`));
  return [
    `/* The tokens of ${tokens.source} at commit ${tokens.commit}. */`,
    '/* The build writes this rule from tools/drawio-clases/theme-tokens.json. Do not edit it here. */',
    ':root {',
    ...lines.map((l) => '  ' + l),
    '}',
    '',
  ].join('\n');
}

// mix gives the hex color of a weight of the token a over the token b, as CSS color-mix(in srgb) does.
export function mix(a, b, weight) {
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [rgb(a), rgb(b)];
  return '#' + x.map((v, i) => Math.round(v * weight + y[i] * (1 - weight)).toString(16).padStart(2, '0')).join('').toUpperCase();
}

// diagramTheme gives the theme variables of mermaid, theme "base". Mermaid needs plain colors, so a mix is computed here.
export function diagramTheme(tokens) {
  const p = tokens.palette;
  const clusterFill = mix(p.panelTan, p.white, 0.35);
  return {
    fontFamily: 'Young Serif',
    fontSize: '15px',
    background: p.white,
    primaryColor: p.white,
    primaryTextColor: p.ink,
    primaryBorderColor: p.wood,
    secondaryColor: p.stoneTop,
    secondaryTextColor: p.ink,
    secondaryBorderColor: p.stoneSide,
    tertiaryColor: clusterFill,
    tertiaryTextColor: p.ink,
    tertiaryBorderColor: p.stoneSide,
    mainBkg: p.white,
    nodeBorder: p.wood,
    nodeTextColor: p.ink,
    textColor: p.ink,
    titleColor: p.ink,
    lineColor: p.inkMuted,
    clusterBkg: clusterFill,
    clusterBorder: p.stoneSide,
    edgeLabelBackground: p.panel,
    noteBkgColor: mix(p.sun, p.white, 0.25),
    noteTextColor: p.ink,
    noteBorderColor: p.sunDeep,
    actorBkg: p.white,
    actorBorder: p.wood,
    actorTextColor: p.ink,
    actorLineColor: p.stoneSide,
    signalColor: p.ink,
    signalTextColor: p.ink,
    labelBoxBkgColor: p.panelTan,
    labelBoxBorderColor: p.wood,
    labelTextColor: p.ink,
    loopTextColor: p.ink,
    activationBkgColor: p.stoneTop,
    activationBorderColor: p.stoneSide,
    sequenceNumberColor: p.white,
    classText: p.ink,
    errorBkgColor: p.ribbonDeep,
    errorTextColor: p.white,
  };
}
