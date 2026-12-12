#!/usr/bin/env node
// Builds the /docs part of the HexaBlock site from the README.md and the docs/ folder of each product repository.
// usage: node build.mjs --repo <name>=<checkout> [--repo ...] --out <dir> [--public <name>]...
// A repository is private unless --public names it, see lib/private.mjs.
// The output folder must be absent or empty. The build reads nothing else of a checkout (S6), see lib/publish.mjs.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TAG, tagName } from './check-links.mjs';
import { FONT_FILES, READING_CSS, packageDir } from './lib/fonts.mjs';
import { attrsOf, rewriteHtml } from './lib/links.mjs';
import { homeHtml, pageHtml } from './lib/layout.mjs';
import { renderMarkdown, sectionsOf, textOf } from './lib/markdown.mjs';
import { classify, inside, listPages, outPath } from './lib/publish.mjs';
import { searchEntries } from './lib/search.mjs';
import { diagramTheme, readTokens, tokenCss } from './lib/theme.mjs';

const DIR = path.dirname(fileURLToPath(import.meta.url));
// The icon of the landing page. Each docs page names the same file as its icon.
const ICON = path.join(DIR, '..', '..', 'profile', 'assets', 'game-lines.svg');
const USAGE = 'usage: node build.mjs --repo <name>=<checkout> [--repo ...] --out <dir> [--public <name>]...';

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
// A src that does not decode, such as "100%.png", stays as it is, so the link check reports it.
function sizeImages(html, checkout, page) {
  return html.replace(TAG, (tag) => {
    if (tagName(tag) !== 'img') return tag;
    const attrs = attrsOf(tag);
    let extra = '';
    const src = attrs.get('src');
    if (src && !attrs.has('width') && !/^[a-z][a-z0-9+.-]*:|^\/\//i.test(src)) {
      const bare = src.split(/[?#]/)[0];
      let decoded;
      try {
        decoded = decodeURI(bare);
      } catch {
        decoded = bare;
      }
      const rel = path.posix.normalize(path.posix.join(path.posix.dirname(outPath(page)), decoded));
      const file = path.join(checkout, rel);
      const size = classify(rel) === 'asset' && rel.toLowerCase().endsWith('.png') && inside(checkout, rel) ? pngSize(file) : null;
      if (size) extra += ` width="${size[0]}" height="${size[1]}"`;
    }
    if (!attrs.has('loading')) extra += ' loading="lazy" decoding="async"';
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

// The most characters of the description of a card, before the cut at a sentence end.
const DESCRIPTION = 300;

// descriptionOf gives the first paragraph of the section "Description" of a README, in whole sentences.
// A README with no such section gives its first paragraph.
function descriptionOf(html) {
  const section = sectionsOf(html).find((s) => s.text?.toLowerCase() === 'description');
  const text = section ? taglineOf(section.html) : '';
  if (!text) return taglineOf(html);
  let cut = '';
  for (const { segment } of new Intl.Segmenter('en', { granularity: 'sentence' }).segment(text)) {
    if (cut && (cut + segment).trim().length > DESCRIPTION) break;
    cut += segment;
  }
  return cut.trim();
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
  return { name, pages, assets, github, mermaid, tagline: descriptionOf(readme.html) };
}

// writeFile writes one file of the site and makes its folder.
function writeFile(out, rel, data) {
  const file = path.join(out, rel);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, data);
}

// The files that the build writes from its own sources, not from a repository.
const SCRIPTS = ['site.js', 'search.js', 'rank.js'];
const OWN_FILES = ['index.html', 'assets/site.css', ...SCRIPTS.map((f) => 'assets/' + f), 'assets/search-index.json', 'assets/mermaid.min.js',
  ...[...FONT_FILES.keys()].map((f) => 'assets/fonts/' + f), 'assets/game-lines.svg'];

// claimFiles maps each site file to its one source. Two sources of one site file stop the build,
// because the later write would replace the earlier one with no notice.
function claimFiles(built, copies) {
  const sources = new Map();
  const claim = (file, source) => {
    if (sources.has(file)) throw new Error(`two sources write ${file}: ${sources.get(file)} and ${source}`);
    sources.set(file, source);
  };
  for (const [i, repo] of built.entries()) {
    for (const page of repo.pages) claim(page.out, `${repo.name}/${page.rel}`);
    for (const rel of copies[i]) claim(`${repo.name}/${rel}`, `${repo.name}/${rel}`);
  }
  for (const f of OWN_FILES) claim(f, 'docs-site/' + f);
}

// build builds the site of the given repositories into the folder out, and gives counts of what it wrote.
// It checks every output path before it writes a file. publicRepos names the repositories that every visitor can open on GitHub.
export async function build({ repos, out, tokensFile, publicRepos = [] }) {
  if (existsSync(out) && readdirSync(out).length) throw new Error(`${out} is not empty`);
  const tokens = readTokens(tokensFile);
  const theme = diagramTheme(tokens);
  const privateRepos = repos.map((r) => r.name).filter((n) => !publicRepos.includes(n));
  const built = repos.map((r) => renderRepo(r.name, r.dir));
  const copies = built.map((repo, i) => [...repo.assets].sort().filter((rel) => classify(rel) === 'asset' && inside(repos[i].dir, rel)));
  claimFiles(built, copies);
  mkdirSync(out, { recursive: true });
  let files = 0;
  for (const [i, repo] of built.entries()) {
    for (const page of repo.pages) writeFile(out, page.out, pageHtml({ repos: built, repo, page, theme, privateRepos }));
    for (const rel of copies[i]) {
      mkdirSync(path.dirname(path.join(out, repo.name, rel)), { recursive: true });
      copyFileSync(path.join(repos[i].dir, rel), path.join(out, repo.name, rel));
      files++;
    }
  }
  writeFile(out, 'index.html', homeHtml({ repos: built }));
  const css = tokenCss(tokens) + READING_CSS + readFileSync(path.join(DIR, 'src', 'site.css'), 'utf8');
  writeFile(out, 'assets/site.css', css);
  for (const f of SCRIPTS) writeFile(out, 'assets/' + f, readFileSync(path.join(DIR, 'src', f)));
  writeFile(out, 'assets/search-index.json', JSON.stringify(searchEntries(built)));
  writeFile(out, 'assets/mermaid.min.js', readFileSync(path.join(packageDir('mermaid'), 'dist', 'mermaid.min.js')));
  for (const [f, source] of FONT_FILES) writeFile(out, 'assets/fonts/' + f, readFileSync(source));
  writeFile(out, 'assets/game-lines.svg', readFileSync(ICON));
  const sum = (k) => built.reduce((n, r) => n + (typeof r[k] === 'number' ? r[k] : r[k].length), 0);
  return { repositories: built.length, pages: sum('pages'), files, github: sum('github'), mermaid: sum('mermaid') };
}

// parseArgs reads the command line. It gives null for a bad call.
export function parseArgs(args) {
  const repos = [];
  const publicRepos = [];
  let out = null;
  for (let i = 0; i < args.length; i++) {
    const [flag, value] = [args[i], args[i + 1]];
    if (value === undefined) return null;
    i++;
    if (flag === '--out') out = path.resolve(value);
    else if (flag === '--public') publicRepos.push(value);
    else if (flag === '--repo') {
      const eq = value.indexOf('=');
      if (eq < 1 || eq === value.length - 1) return null;
      repos.push({ name: value.slice(0, eq), dir: path.resolve(value.slice(eq + 1)) });
    } else return null;
  }
  if (!publicRepos.every((name) => repos.some((r) => r.name === name))) return null;
  return repos.length && out ? { repos, out, publicRepos } : null;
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

// The command runs only when node starts this file, also through a symbolic link.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
