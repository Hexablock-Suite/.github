#!/usr/bin/env node
// export.mjs writes one image of each extensibility scenario of a built site.
// Usage: node export.mjs <site-dir> <out-dir>
// It reads the repositories from the switch of the page and the scenarios from each <repo>.scenarios.json of the site.
// It serves the site on 127.0.0.1, because fetch does not read file:// addresses.
// It opens each scenario at its address #<repo key>~<scenario id> in a headless Chromium with a throwaway profile (cdp.mjs).
// The page fits the view to the groups that the scenario touches, and shows the scenario title and the legend.
// The window starts at 1440 by 900 CSS pixels. It grows, up to twice that size, until the class names read at the fit zoom.
// A map that is too wide for that gets a sheet: the page draws each group that the scenario names at the zoom 0.5, where the class names read,
// and the browser joins those pictures with the side panel and the legend into one image. A picture of one group is small, so Chromium paints it whole.
// The tab that joins the pictures loads no page, so the export gives it Young Serif from fonts/YoungSerif-Regular.ttf for the layer headings.
// A group picture that Chromium left blank, or a name that does not read, ends the export with an error.
// It writes <out-dir>/<repo key>-<scenario id>.png at scale 2, and prints one line per image with its window size, or with its number of groups for a sheet.
// With no scenario in the site, it needs no browser, writes nothing and says so.
// A missing Chromium or a page that fails gives one error line, writes no image and ends with exit code 1.
// It stops the browser and the server that it started, also after an error.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { findChrome, launch, serve } from './cdp.mjs';

const USAGE = 'usage: node export.mjs <site-dir> <out-dir>';
// The first window of an image in CSS pixels. Each side of the image has SCALE times as many pixels.
const WIDTH = 1440, HEIGHT = 900, SCALE = 2;
// The page shows the class names from the zoom 0.44 (LOD1 of app.js). The window grows until the fit zoom reaches MIN_K, up to MAX_GROW times its first size.
// A window of 4320 by 2700 at scale 2 is too large for Chromium: it leaves blank areas and exits with no error (Hexablock-Suite/.github#18). The limit keeps one picture under 21 million pixels.
const MIN_K = 0.5, MAX_GROW = 2;
// A sheet draws each group at TILE_K. The sheet puts the groups of a layer in rows of at most MAX_ROW pixels, with MARGIN and GAP between them.
// A name must be at least MIN_NAME_PX high on the screen. The page lists the names in exportNames.
const TILE_K = 0.5, MARGIN = 40, GAP = 24, HEAD = 56, MAX_ROW = 9000, MIN_NAME_PX = 8;
// The page has this time to load a scenario, in milliseconds.
const LOAD_MS = 30000;
// The export tries a scenario this many times when a web font does not load.
const FONT_TRIES = 4;
// The face of the layer headings of a sheet: the copy of the font file of the app.
const FACE_FILE = new URL('../fonts/YoungSerif-Regular.ttf', import.meta.url);

class InputError extends Error {}
// A FontError says that a web font of the page did not load. The export tries the scenario again, because a failed request is often a passing fault.
class FontError extends Error {}

// BLANK is the source of the check for a blank picture. A page of the browser runs it, because the browser decodes PNG files and node has no image module.
// Chromium paints a picture that it cannot raster as one plain color, white or the color of the page, and gives no error (Hexablock-Suite/.github#12 and #18).
// A real picture holds the tint of its bands, lines and text, so one color never fills more than 99.9 percent of it, and white never fills more than half of it.
const BLANK = `
  const load = (data, what) => new Promise((done, fail) => {
    const img = new Image();
    img.onload = () => done(img);
    img.onerror = () => fail(new Error('the picture of ' + what + ' did not decode'));
    img.src = 'data:image/png;base64,' + data;
  });
  const assertPainted = (img, what) => {
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    const count = new Map();
    let white = 0;
    for (let i = 0; i < d.length; i += 4) {
      const key = d[i] * 65536 + d[i + 1] * 256 + d[i + 2];
      count.set(key, (count.get(key) || 0) + 1);
      if (key === 16777215) white++;
    }
    const total = c.width * c.height;
    if (white / total > 0.5 || Math.max(...count.values()) / total > 0.999) throw new Error('the picture of ' + what + ' is blank: Chromium did not paint it');
  };
`;

// INSPECT fails when one picture of the list is blank. Each item is { name, data } with the PNG as base64.
export const INSPECT = `async (pictures) => {${BLANK}
  for (const p of pictures) assertPainted(await load(p.data, p.name), p.name);
  return true;
}`;

// COMPOSE joins the pictures of a sheet.
// The spec holds the sizes in pixels of the image, the colors of the page, the pictures of the groups (layer 4 first), the pictures of the side column
// and the bytes of Young Serif as base64.
// It refuses a group picture that is blank, and a face that does not load. It gives the PNG as base64, with its size.
export const COMPOSE = `async (spec) => {${BLANK}
  const tiles = [];
  for (const t of spec.tiles) {
    const img = await load(t.data, t.name);
    assertPainted(img, t.name);
    tiles.push(img);
  }
  const ui = [];
  for (const u of spec.ui) ui.push(await load(u.data, u.name));
  // The helper tab shows about:blank and loads no web font. Without this face, the canvas draws the headings in Georgia.
  const face = new FontFace('Young Serif', Uint8Array.from(atob(spec.face || ''), (c) => c.charCodeAt(0)));
  try {
    await face.load();
  } catch {
    throw new Error('the face Young Serif did not load in the sheet joiner');
  }
  document.fonts.add(face);
  const { margin, gap, head, maxRow, scale } = spec;
  // One header for each layer, then the pictures of its groups from the left to the right, in rows of at most maxRow pixels.
  const marks = [];
  let y = margin, x = margin, rowH = 0, right = margin, layer = null;
  spec.tiles.forEach((t, i) => {
    const img = tiles[i];
    if (t.layer !== layer) {
      if (layer !== null) y += rowH + gap * 2;
      layer = t.layer;
      marks.push({ label: t.label, x: margin, y });
      y += head; x = margin; rowH = 0;
    } else if (x > margin && x + img.naturalWidth > margin + maxRow) {
      y += rowH + gap; x = margin; rowH = 0;
    }
    marks.push({ img, x, y });
    right = Math.max(right, x + img.naturalWidth);
    x += img.naturalWidth + gap;
    rowH = Math.max(rowH, img.naturalHeight);
  });
  const sheetBottom = y + rowH;
  // The side panel and the legend stand in one column at the right of the sheet.
  const colX = right + margin * 2;
  let colY = margin, colW = 0;
  for (const img of ui) { marks.push({ img, x: colX, y: colY, plain: true }); colY += img.naturalHeight + gap; colW = Math.max(colW, img.naturalWidth); }
  const width = ui.length ? colX + colW + margin : right + margin;
  const height = Math.max(sheetBottom, ui.length ? colY - gap : 0) + margin;
  if (width > 16384 || height > 16384) throw new Error('the sheet is ' + width + ' by ' + height + ' pixels, more than Chromium draws');
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const g = canvas.getContext('2d');
  g.fillStyle = spec.bg;
  g.fillRect(0, 0, width, height);
  g.textBaseline = 'top';
  g.font = 13 * scale + 'px "Young Serif", Georgia, serif';
  g.lineWidth = scale;
  for (const m of marks) {
    if (m.label) {
      g.fillStyle = spec.ink;
      g.fillText(m.label.toUpperCase(), m.x, m.y + scale * 6);
      g.fillStyle = spec.rule;
      g.fillRect(m.x, m.y + head - gap, right - m.x, scale);
    } else {
      g.drawImage(m.img, m.x, m.y);
      if (!m.plain) { g.strokeStyle = spec.rule; g.strokeRect(m.x + scale / 2, m.y + scale / 2, m.img.naturalWidth - scale, m.img.naturalHeight - scale); }
    }
  }
  return { data: canvas.toDataURL('image/png').split(',')[1], width, height };
}`;


// siteScenarios gives the repository key, the id and the title of each scenario of the site, in the order of the page.
// The build writes one switch button per repository, with its key and its file name.
function siteScenarios(site) {
  const page = path.join(site, 'index.html');
  if (!existsSync(page)) throw new InputError(`${page} is missing: build the site first`);
  const html = readFileSync(page, 'utf8');
  const list = [];
  for (const [, key, file] of html.matchAll(/<button [^>]*data-r="([a-z0-9]+)" data-file="([^"]+)"/g)) {
    const name = path.join(site, `${file}.scenarios.json`);
    if (!existsSync(name)) continue;
    let data;
    try {
      data = JSON.parse(readFileSync(name, 'utf8'));
    } catch (e) {
      throw new InputError(`the scenario file ${name} is not JSON: ${String(e.message).split('\n')[0]}`);
    }
    for (const s of data.scenarios || []) list.push({ key, id: s.id, title: s.title });
  }
  return list;
}

// readable fails the export when the page does not show the name of a box that the scenario names, or shows it under MIN_NAME_PX high.
// It looks only at the boxes in the stage. A name that stays hidden is the fault of Hexablock-Suite/.github#12.
async function readable(page, fail, where) {
  const bad = (await page.eval('window.exportNames()')).filter((n) => n.inView && !(n.shown && n.px >= MIN_NAME_PX));
  if (bad.length) throw fail(`the name of ${bad[0].id} does not read ${where}`);
}

// settle waits until every web font that the page asked for has loaded and two frames have drawn, then waits ms more for the fades.
// It throws a FontError when the stylesheet of the fonts (it declares no font face) or a font did not load.
// The page links its fonts on Google Fonts. A font that fails leaves the fallback font, so the picture differs from the picture of a run where the font loads,
// and the same fixture gives two images (the flaky test of Hexablock-Suite/.github#25). The export draws with the web fonts or ends with an error.
async function settle(page, fail, ms = 450) {
  let state;
  for (let round = 0; round < 6; round++) {
    state = await page.eval(`(async () => {
      await document.fonts.ready;
      // A tab behind another tab draws no frame in Chrome, so the wait for two frames has its own deadline.
      await new Promise((done) => { setTimeout(done, 1000); requestAnimationFrame(() => requestAnimationFrame(done)); });
      const link = document.querySelector('link[href*="fonts.googleapis.com"]');
      const faces = [...document.fonts];
      return { sheet: !link || faces.length > 0, failed: faces.filter((f) => f.status === 'error').length, loading: faces.filter((f) => f.status === 'loading').length };
    })()`);
    if (!state.loading) break;
  }
  if (!state.sheet || state.failed || state.loading) throw new FontError(fail('the web fonts did not load').message);
  await page.sleep(ms);
}

// inspect fails the export when Chromium left the picture blank.
const checkers = new WeakMap();
async function inspect(browser, png, name, fail) {
  if (!checkers.has(browser)) checkers.set(browser, await browser.page());
  const checker = checkers.get(browser);
  try {
    await checker.eval(`(${INSPECT})(${JSON.stringify([{ name, data: png.toString('base64') }])})`);
  } catch (err) {
    throw fail(String(err.message).replace(/^eval: (Error: )?/, ''));
  }
}

// shoot opens one scenario and gives its image and a text about its size.
// It fails when the page does not show the scenario or throws an exception, or when a name does not read.
async function shoot(browser, page, base, s) {
  let grow = 1;
  await page.viewport(WIDTH, HEIGHT, false, SCALE);
  const hash = `#${s.key}~${s.id}`;
  const fail = (why) => new InputError(`the page ${hash} did not show its scenario: ${why}`);
  // A change of the hash alone loads no new page, so the page goes blank first.
  await page.go('about:blank');
  page.log.length = 0;
  await page.go(base + hash);
  try {
    await page.wait("document.documentElement.dataset.ready === '1' && !document.getElementById('stage').hasAttribute('aria-busy')", LOAD_MS);
  } catch {
    throw fail(page.log.join('; ') || 'the page did not load in time');
  }
  const shown = await page.eval('document.documentElement.dataset.scenario');
  if (shown !== s.id) throw fail(page.log.join('; ') || `it shows "${shown}"`);
  let view = await page.eval('window.exportScenario()');
  if (!view || view.title !== s.title) throw fail(`the page gives the title "${view && view.title}"`);
  // The panel and the legend keep their size, so the zoom grows slower than the window. A few steps reach MIN_K.
  for (let step = 0; view.k < MIN_K && grow < MAX_GROW && step < 4; step++) {
    grow = Math.min(MAX_GROW, Math.ceil(grow * (MIN_K / view.k) * 4) / 4);
    await page.viewport(Math.round(WIDTH * grow), Math.round(HEIGHT * grow), false, SCALE);
    view = await page.eval('window.exportScenario()');
  }
  // The fonts and the fades of the page end before the image.
  await settle(page, fail, 400);
  const errors = page.log.filter((l) => l.startsWith('exception:'));
  if (errors.length) throw fail(errors.join('; '));
  if (view.k < MIN_K) return sheet(browser, page, s, fail);
  await readable(page, fail, 'at the fit zoom');
  const png = await page.shot();
  await inspect(browser, png, 'the image of the whole window', fail);
  return { png, how: `window ${Math.round(WIDTH * grow)}x${Math.round(HEIGHT * grow)}` };
}

// sheet draws each group that the scenario names at TILE_K, in a window that holds the largest group, and joins the pictures with the side panel and the legend.
// A window has the size of a group, so Chromium paints each picture whole, whatever the size of the map.
async function sheet(browser, page, s, fail) {
  const regions = await page.eval('window.exportRegions()');
  if (!regions.length) throw fail('it names no group to draw');
  const edge = (side) => Math.ceil(Math.max(...regions.map((r) => r[side])) * TILE_K) + 2;
  await page.viewport(Math.max(WIDTH, edge('w')), Math.max(HEIGHT, edge('h')), false, SCALE);
  const tiles = [];
  for (const r of regions) {
    const box = await page.eval(`window.exportView(${JSON.stringify(r)}, ${TILE_K})`);
    await page.wait("document.getElementById('cv').classList.contains('lod1')", 5000);
    // The fonts and the fades of the page end before the picture.
    await settle(page, fail);
    await readable(page, fail, `in the picture of ${r.label}, ${r.title}`);
    const png = await page.shot(null, { x: box.x, y: box.y, w: Math.ceil(box.w), h: Math.ceil(box.h) });
    await inspect(browser, png, `the group ${r.title} of ${r.label}`, fail);
    tiles.push({ layer: r.layer, label: r.label, name: `the group ${r.title} of ${r.label}`, data: png.toString('base64') });
  }
  // The side column needs the full height of the panel and of the legend.
  // The text of the panel wraps again when a font arrives, so the window grows until two measures agree, each one taken after the fonts settle.
  let ui = await page.eval('window.exportUi()');
  let height = 0;
  for (let step = 0; step < 6; step++) {
    const need = Math.max(HEIGHT, Math.ceil(Math.max(ui.panel.y + ui.panel.h, ui.legend.h + 48)) + 8);
    if (need === height) break;
    height = need;
    await page.viewport(Math.max(WIDTH, 1000), height, false, SCALE);
    await settle(page, fail);
    ui = await page.eval('window.exportUi()');
  }
  const side = [];
  for (const [name, r] of [['the side panel', ui.panel], ['the legend', ui.legend]]) {
    const png = await page.shot(null, { x: r.x, y: r.y, w: Math.ceil(r.w), h: Math.ceil(r.h) });
    side.push({ name, data: png.toString('base64') });
  }
  const colors = await page.eval(`(() => { const c = getComputedStyle(document.documentElement); return { bg: getComputedStyle(document.body).backgroundColor, ink: c.getPropertyValue('--ink').trim(), rule: c.getPropertyValue('--rule').trim() }; })()`);
  const errors = page.log.filter((l) => l.startsWith('exception:'));
  if (errors.length) throw fail(errors.join('; '));
  if (!checkers.has(browser)) checkers.set(browser, await browser.page());
  const joiner = checkers.get(browser);
  const face = readFileSync(FACE_FILE).toString('base64');
  const spec = { ...colors, margin: MARGIN * SCALE, gap: GAP * SCALE, head: HEAD * SCALE, maxRow: MAX_ROW, scale: SCALE, face, tiles, ui: side };
  let joined;
  try {
    joined = await joiner.eval(`(${COMPOSE})(${JSON.stringify(spec)})`);
  } catch (err) {
    throw fail(String(err.message).replace(/^eval: (Error: )?/, ''));
  }
  return { png: Buffer.from(joined.data, 'base64'), how: `sheet of ${regions.length} groups` };
}

async function main(argv) {
  if (argv.length !== 2) throw new InputError(USAGE);
  const [site, out] = argv;
  const scenarios = siteScenarios(site);
  if (!scenarios.length) {
    console.log(`${site}: no scenario, no image written`);
    return 0;
  }
  if (!findChrome()) throw new InputError('no Chromium found: set CHROME_BIN');
  // All images are taken before the first write, so a failure leaves no partial set.
  const images = [];
  const server = await serve(site);
  let browser = null, page = null;
  // The helper tab that decodes pictures comes first and the page of the scenario comes last, and it comes to the front.
  // Chrome with windows draws no frame in a tab that stands behind another tab, so a page behind the helper tab would wait for ever for a frame.
  const start = async () => {
    browser = await launch();
    checkers.set(browser, await browser.page());
    page = await browser.page();
    await page.send('Page.bringToFront');
  };
  const stop = async () => {
    const closing = browser;
    browser = null;
    if (closing) await closing.close();
  };
  // A scenario that meets a web font that did not load starts again in a new browser.
  // A new browser starts from nothing, as a first run does.
  const shootWithFonts = async (s) => {
    let last;
    for (let attempt = 1; attempt <= FONT_TRIES; attempt++) {
      try {
        return await shoot(browser, page, server.base, s);
      } catch (err) {
        if (!(err instanceof FontError)) throw err;
        last = err;
        await stop();
        await start();
      }
    }
    throw new InputError(`${last.message} (${FONT_TRIES} tries)`);
  };
  try {
    await start();
    for (const s of scenarios) images.push({ file: path.join(out, `${s.key}-${s.id}.png`), title: s.title, ...(await shootWithFonts(s)) });
  } finally {
    // The server closes even when the browser does not close cleanly.
    try {
      await stop();
    } finally {
      server.close();
    }
  }
  mkdirSync(out, { recursive: true });
  for (const im of images) {
    writeFileSync(im.file, im.png);
    console.log(`${im.file}: ${im.title} (${im.how}, scale ${SCALE})`);
  }
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try {
    process.exitCode = await main(process.argv.slice(2));
  } catch (e) {
    console.error(`error: ${e.message}`);
    process.exitCode = 1;
  }
}
