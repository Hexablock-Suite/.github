#!/usr/bin/env node
// build.mjs builds the landing page of the site: the scroll page at the site root.
// Usage: node build.mjs --app <hexablock-app checkout> --out <site root>
// It writes <out>/index.html and the folder <out>/landing/ with the assets of the page:
// the scrollcraft engine, the page script and styles, the color tokens, the Young Serif face and its license,
// the brand art of profile/assets, the screenshots that the page shows, and lang.js with the copy of both languages.
// The page holds the English texts of src/copy.mjs. lang.js swaps them for the Spanish texts when the reader picks Spanish.
// The screenshots come from <app>/docs/web/screenshots/ at build time, so a new screenshot on main reaches the site.
// The build replaces <out>/landing/ and <out>/index.html. It leaves every other file of <out> alone.
// It needs no browser and no network. The same inputs always give the same bytes.
import { copyFileSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { COPY } from './src/copy.mjs';
import { diagramTarget } from './src/redirect.mjs';

const USAGE = 'usage: node build.mjs --app <dir> --out <dir>';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.join(HERE, '..', '..');
const TOKENS = path.join(HERE, '..', 'drawio-clases', 'theme-tokens.json');
const FONTS = path.join(HERE, '..', 'drawio-clases', 'fonts');
const ART = path.join(REPO, 'profile', 'assets');
const ART_FILES = ['engine-light.svg', 'game-lines.svg', 'game-fit.svg', 'game-sort.svg', 'game-merge.svg'];
const SHOTS = path.join('docs', 'web', 'screenshots');
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
// The repository keys of the class diagram page. tools/drawio-clases/page/build.mjs derives each key from the repository name
// without its hexablock- prefix: hexablock-api gives "api" and hexablock-app gives "app".
const REPO_KEYS = ['api', 'app'];

// The rail shows the desktop screens that the rest of the page does not show.
// The hero shows the home screen and the walk shows the four games, both at phone size.
const RAIL_SKIP = /^(?:home|game-hexa-[a-z]+)-desktop\.png$/;
// The rail also leaves out these screens. On the web build they show only the notice that the web build has no accounts.
const RAIL_EXCLUDE = ['account', 'leaderboard'];
// The known screens come first, in this order. Each has a title and a caption in src/copy.mjs, under screens.<name>.
// A new screen follows, by name.
const RAIL_KNOWN = ['map', 'achievements'];
// The attributes that the page translates. Each one has its mark: data-i18n-<attribute>.
const I18N_ATTRS = ['alt', 'aria-label', 'content'];

class InputError extends Error {}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// parseArgs gives the app folder and the output folder.
function parseArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a !== '--app' && a !== '--out') throw new InputError(`unknown argument ${a} (${USAGE})`);
    const v = argv[i + 1];
    if (v === undefined || v.startsWith('--')) throw new InputError(`${a} needs a directory (${USAGE})`);
    opts[a.slice(2)] = v;
    i++;
  }
  if (!opts.app || !opts.out) throw new InputError(USAGE);
  return opts;
}

// pngSize gives the width and the height of a PNG file from its header.
function pngSize(file) {
  const head = readFileSync(file).subarray(0, 24);
  if (head.length < 24 || !head.subarray(0, 8).equals(PNG_SIGNATURE) || head.toString('ascii', 12, 16) !== 'IHDR') {
    throw new InputError(`${file} is not a PNG file`);
  }
  return { width: head.readUInt32BE(16), height: head.readUInt32BE(20) };
}

// insideShots tells whether the real file of one screenshot is a file inside the real screenshot folder.
// It is false for a symbolic link that leaves the folder, a broken link and a folder.
function insideShots(realDir, file) {
  try {
    const real = realpathSync(file);
    return real.startsWith(realDir + path.sep) && statSync(real).isFile();
  } catch {
    return false;
  }
}

// readShots gives the PNG screenshots of the app by name, with their path and their size.
// It skips each name whose real file is not inside the screenshot folder.
function readShots(app) {
  const dir = path.join(app, SHOTS);
  let names;
  try {
    const realDir = realpathSync(dir);
    names = readdirSync(dir).filter((n) => n.endsWith('.png') && insideShots(realDir, path.join(dir, n))).sort();
  } catch (e) {
    throw new InputError(`cannot read the screenshots of the app in ${dir}: ${e.code || e.message}`);
  }
  if (!names.length) throw new InputError(`the folder ${dir} holds no PNG screenshot`);
  return new Map(names.map((n) => [n, { file: path.join(dir, n), ...pngSize(path.join(dir, n)) }]));
}

// tokensCss writes the colors of theme-tokens.json as custom properties.
function tokensCss(tokens) {
  const lines = [
    '/* tokens.css: build.mjs writes this file from tools/drawio-clases/theme-tokens.json. Do not edit it. */',
    `/* Source: ${tokens.source} at ${tokens.commit}. */`,
    ':root {',
  ];
  for (const [name, value] of Object.entries(tokens.palette)) lines.push(`  --hb-${name}: ${value};`);
  tokens.worldTones.forEach((w, i) => {
    lines.push(`  --hb-tone-${i + 1}: ${w.tone};`);
    lines.push(`  --hb-wash-${i + 1}: ${w.wash};`);
  });
  for (const [name, value] of Object.entries(tokens.shadow)) lines.push(`  --hb-shadow-${name}-color: ${value};`);
  lines.push('}', '');
  return lines.join('\n');
}

// railCards gives the markup of the desktop screens of the rail, the names of their files,
// and the alt text of each screen in each language.
function railCards(shots) {
  const key = (n) => n.replace(/-desktop\.png$/, '');
  const names = [...shots.keys()].filter((n) => n.endsWith('-desktop.png') && !RAIL_SKIP.test(n) && !RAIL_EXCLUDE.includes(key(n)));
  const known = RAIL_KNOWN;
  names.sort((a, b) => {
    const ia = known.indexOf(key(a));
    const ib = known.indexOf(key(b));
    return (ia === -1 ? known.length : ia) - (ib === -1 ? known.length : ib) || a.localeCompare(b);
  });
  const alts = Object.fromEntries(Object.keys(COPY).map((lang) => [lang, {}]));
  const cards = names.map((n) => {
    const s = shots.get(n);
    const k = key(n);
    const isKnown = known.includes(k);
    // A new screen takes its title from its name, the same in each language.
    const plain = k.split('-').filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
    const altKey = `screens.${k}.alt`;
    for (const [lang, texts] of Object.entries(COPY)) alts[lang][altKey] = texts['screens.alt'].replace('{title}', isKnown ? texts[`screens.${k}`] : plain);
    const title = isKnown ? `<b data-i18n="screens.${k}"></b> <span data-i18n="screens.${k}.caption"></span>` : `<b>${esc(plain)}</b>`;
    return `        <figure class="hb-shot">
          <div class="hb-shot__frame"><img src="landing/screens/${esc(n)}" width="${s.width}" height="${s.height}" loading="lazy" data-i18n-alt="${esc(altKey)}"></div>
          <figcaption>${title}</figcaption>
        </figure>`;
  });
  return { html: cards.join('\n'), used: names, alts };
}

// fillCopy writes the texts of one language into the marks of the page.
// A text mark is an empty element with data-i18n="<key>". An attribute mark is data-i18n-<attribute>="<key>".
function fillCopy(html, texts) {
  const text = (k) => {
    if (typeof texts[k] !== 'string') throw new Error(`the page names the key ${k}, which src/copy.mjs does not hold`);
    return esc(texts[k]);
  };
  html = html.replace(/(<([a-z0-9]+)\b[^>]*\sdata-i18n="([^"]+)"[^>]*>)(<\/\2>)/g, (_, open, tag, k, close) => open + text(k) + close);
  for (const attr of I18N_ATTRS) {
    html = html.replace(new RegExp(`\\sdata-i18n-${attr}="([^"]+)"`, 'g'), (m, k) => `${m} ${attr}="${text(k)}"`);
  }
  return html;
}

// redirectScript gives the inline script that sends an old address of the class page to diagram/.
// It runs before the page draws. It inlines the source of diagramTarget, the ids of the page and the repository keys.
function redirectScript(anchors) {
  const args = [JSON.stringify(anchors), JSON.stringify(REPO_KEYS)].join(',');
  return `<script>(function(){var t=(${diagramTarget.toString()})(location.hash,location.search,${args});if(t)location.replace(t);})();</script>`;
}

// renderPage fills the template with the screenshots of the app and the redirect script.
function renderPage(template, shots) {
  const used = new Set();
  let html = template.replace(/<img data-screen="([a-z0-9-]+)"([^>]*)>/g, (_, name, rest) => {
    const file = name + '.png';
    const s = shots.get(file);
    if (!s) return '';
    used.add(file);
    return `<img src="landing/screens/${file}" width="${s.width}" height="${s.height}"${rest}>`;
  });
  const rail = railCards(shots);
  for (const n of rail.used) used.add(n);
  const span = Math.max(1.6, 1 + 0.6 * rail.used.length).toFixed(1);
  html = html.replace('<!--rail-->', () => rail.html).replace('{{rail_span}}', span);
  // The copy of the page: the texts of src/copy.mjs and the alt texts of the screens of the rail.
  const copy = Object.fromEntries(Object.entries(COPY).map(([lang, texts]) => [lang, { ...texts, ...rail.alts[lang] }]));
  html = fillCopy(html, copy[Object.keys(copy)[0]]);
  const anchors = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  html = html.replace('<!--redirect-->', () => redirectScript(anchors));
  const left = /\{\{[a-z_]+\}\}|<!--(?:rail|redirect)-->|data-screen=|data-i18n="[^"]*"[^>]*><\//.exec(html);
  if (left) throw new Error(`the template keeps an unfilled mark: ${left[0]}`);
  return { html, used: [...used].sort(), copy };
}

// langScript gives lang.js: the copy of both languages, then the script that shows one of them.
function langScript(copy) {
  const head = '// lang.js: build.mjs writes this file from src/copy.mjs and src/lang.js. Do not edit it.\n';
  return head + `self.HB_COPY = ${JSON.stringify(copy)};\n` + readFileSync(path.join(HERE, 'src', 'lang.js'), 'utf8');
}

function build({ app, out }) {
  const shots = readShots(app);
  const tokens = JSON.parse(readFileSync(TOKENS, 'utf8'));
  const template = readFileSync(path.join(HERE, 'src', 'page.html'), 'utf8');
  const page = renderPage(template, shots);
  if (!page.used.length) throw new InputError(`the page shows no screenshot of ${path.join(app, SHOTS)}: none has a name that the page knows`);

  const dir = path.join(out, 'landing');
  rmSync(dir, { recursive: true, force: true });
  for (const sub of ['fonts', 'art', 'screens']) mkdirSync(path.join(dir, sub), { recursive: true });
  for (const f of ['scrollcraft.js', 'scrollcraft.css']) copyFileSync(path.join(HERE, 'engine', f), path.join(dir, f));
  for (const f of ['page.css', 'page.js']) copyFileSync(path.join(HERE, 'src', f), path.join(dir, f));
  writeFileSync(path.join(dir, 'lang.js'), langScript(page.copy));
  writeFileSync(path.join(dir, 'tokens.css'), tokensCss(tokens));
  for (const f of ['YoungSerif-Regular.ttf', 'OFL.txt']) copyFileSync(path.join(FONTS, f), path.join(dir, 'fonts', f));
  for (const f of ART_FILES) copyFileSync(path.join(ART, f), path.join(dir, 'art', f));
  for (const n of page.used) copyFileSync(shots.get(n).file, path.join(dir, 'screens', n));
  writeFileSync(path.join(out, 'index.html'), page.html);
  return page.used;
}

// The command runs only when node starts this file, also through a symbolic link.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const opts = parseArgs(process.argv.slice(2));
    const used = build(opts);
    console.log(`wrote ${path.join(opts.out, 'index.html')} with ${used.length} screenshots`);
  } catch (e) {
    console.error(e instanceof InputError ? e.message : e.stack || String(e));
    process.exit(1);
  }
}
