#!/usr/bin/env node
// Builds the /docs part of the HexaBlock site from the README.md and the docs/ folder of each product repository.
// usage: node build.mjs --repo <name>=<checkout> [--repo ...] --out <dir>
// The output folder must be absent or empty. The build reads nothing else of a checkout (S6), see lib/publish.mjs.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rewriteHtml } from './lib/links.mjs';
import { homeHtml, pageHtml } from './lib/layout.mjs';
import { renderMarkdown, textOf } from './lib/markdown.mjs';
import { classify, inside, listPages, outPath } from './lib/publish.mjs';
import { diagramTheme, readTokens, tokenCss } from './lib/theme.mjs';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const FONTS = path.join(DIR, '..', 'drawio-clases', 'fonts');
const USAGE = 'usage: node build.mjs --repo <name>=<checkout> [--repo ...] --out <dir>';

// statOf gives "file", "dir" or null for one repository path. It reads only the file system entry.
function statOf(checkout, rel) {
  const st = statSync(path.join(checkout, rel), { throwIfNoEntry: false });
  return st?.isFile() ? 'file' : st?.isDirectory() ? 'dir' : null;
}

// pngSize gives the width and height of a PNG file, or null for another file.
function pngSize(file) {
  const b = readFileSync(file);
  if (b.length < 24 || b.toString('latin1', 1, 4) !== 'PNG' || b.toString('latin1', 12, 16) !== 'IHDR') return null;
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

// sizeImages gives each image the loading hints, and a PNG under docs/ its width and height, so the page does not jump.
function sizeImages(html, checkout, page) {
  return html.replace(/<img\b[^>]*>/gi, (tag) => {
    let extra = '';
    const src = tag.match(/\ssrc="([^"]*)"/i)?.[1];
    if (src && !/\swidth=/i.test(tag) && !/^[a-z][a-z0-9+.-]*:|^\/\//i.test(src)) {
      const rel = path.posix.normalize(path.posix.join(path.posix.dirname(outPath(page)), decodeURI(src.split(/[?#]/)[0])));
      const file = path.join(checkout, rel);
      const size = classify(rel) === 'asset' && rel.toLowerCase().endsWith('.png') && inside(checkout, rel) ? pngSize(file) : null;
      if (size) extra += ` width="${size[0]}" height="${size[1]}"`;
    }
    if (!/\sloading=/i.test(tag)) extra += ' loading="lazy" decoding="async"';
    return tag.replace(/\s*\/?>$/, (end) => extra + (end.includes('/') ? ' />' : '>'));
  });
}

// taglineOf gives the text of the first paragraph of a page that holds text, not only images.
function taglineOf(html) {
  for (const m of html.matchAll(/<p>([\s\S]*?)<\/p>/g)) {
    const text = textOf(m[1]);
    if (text) return text;
  }
  return '';
}

// renderRepo renders every page of one checkout and collects the files that the pages link to.
function renderRepo(name, checkout) {
  const pages = [];
  const assets = new Set();
  let github = 0;
  let mermaid = 0;
  for (const rel of listPages(checkout)) {
    const md = readFileSync(path.join(checkout, rel), 'utf8');
    const page = renderMarkdown(md);
    const ctx = { repo: name, page: rel, stat: (r) => statOf(checkout, r), inside: (r) => inside(checkout, r) };
    const linked = rewriteHtml(page.html, ctx);
    linked.assets.forEach((a) => assets.add(a));
    github += linked.github;
    mermaid += page.mermaid;
    pages.push({
      rel,
      out: `${name}/${outPath(rel)}`,
      title: page.title ?? path.posix.basename(rel, '.md'),
      headings: page.headings,
      mermaid: page.mermaid,
      html: sizeImages(linked.html, checkout, rel),
    });
  }
  const readme = pages.find((p) => p.rel === 'README.md');
  if (!readme) throw new Error(`${name}: no README.md in ${checkout}`);
  return { name, pages, assets, github, mermaid, tagline: taglineOf(readme.html) };
}

// writeFile writes one file of the site and makes its folder.
function writeFile(out, rel, data) {
  const file = path.join(out, rel);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, data);
}

// build builds the site of the given repositories into the folder out, and gives counts of what it wrote.
export async function build({ repos, out, tokensFile }) {
  if (existsSync(out) && readdirSync(out).length) throw new Error(`${out} is not empty`);
  const tokens = readTokens(tokensFile);
  const theme = diagramTheme(tokens);
  const built = repos.map((r) => renderRepo(r.name, r.dir));
  mkdirSync(out, { recursive: true });
  let files = 0;
  for (const [i, repo] of built.entries()) {
    for (const page of repo.pages) writeFile(out, page.out, pageHtml({ repos: built, repo, page, theme }));
    for (const rel of [...repo.assets].sort()) {
      if (classify(rel) !== 'asset' || !inside(repos[i].dir, rel)) continue;
      mkdirSync(path.dirname(path.join(out, repo.name, rel)), { recursive: true });
      copyFileSync(path.join(repos[i].dir, rel), path.join(out, repo.name, rel));
      files++;
    }
  }
  writeFile(out, 'index.html', homeHtml({ repos: built }));
  const css = tokenCss(tokens) + readFileSync(path.join(DIR, 'src', 'site.css'), 'utf8');
  writeFile(out, 'assets/site.css', css);
  writeFile(out, 'assets/site.js', readFileSync(path.join(DIR, 'src', 'site.js')));
  const mermaidJs = path.join(path.dirname(createRequire(import.meta.url).resolve('mermaid/package.json')), 'dist', 'mermaid.min.js');
  writeFile(out, 'assets/mermaid.min.js', readFileSync(mermaidJs));
  for (const f of ['YoungSerif-Regular.ttf', 'OFL.txt']) writeFile(out, 'assets/fonts/' + f, readFileSync(path.join(FONTS, f)));
  const sum = (k) => built.reduce((n, r) => n + (typeof r[k] === 'number' ? r[k] : r[k].length), 0);
  return { repositories: built.length, pages: sum('pages'), files, github: sum('github'), mermaid: sum('mermaid') };
}

// parseArgs reads the command line. It gives null for a bad call.
export function parseArgs(args) {
  const repos = [];
  let out = null;
  for (let i = 0; i < args.length; i++) {
    const [flag, value] = [args[i], args[i + 1]];
    if (value === undefined) return null;
    i++;
    if (flag === '--out') out = path.resolve(value);
    else if (flag === '--repo') {
      const eq = value.indexOf('=');
      if (eq < 1 || eq === value.length - 1) return null;
      repos.push({ name: value.slice(0, eq), dir: path.resolve(value.slice(eq + 1)) });
    } else return null;
  }
  return repos.length && out ? { repos, out } : null;
}

async function main(args) {
  const opts = parseArgs(args);
  if (!opts) {
    process.stderr.write(USAGE + '\n');
    return 2;
  }
  try {
    const s = await build(opts);
    process.stdout.write(
      `docs-site: ${s.repositories} repositories, ${s.pages} pages, ${s.files} files, ${s.github} GitHub links, ${s.mermaid} mermaid blocks\n`,
    );
    return 0;
  } catch (err) {
    process.stderr.write(`docs-site: ${err.message}\n`);
    return 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
