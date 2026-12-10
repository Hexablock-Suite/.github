#!/usr/bin/env node
// Checks the links of one assembled site (S7).
// It reads every .html file of the site folder and each href and src in it.
// A link with a scheme (http, https, mailto, data, tel), a protocol-relative link and a bare hash need no file.
// Each other link resolves against its page, with no query and no hash. It must name a file of the site,
// or a folder of the site that holds an index.html. A root path such as /docs/ fails, because the site lives under /.github/.
// The command prints one line per broken link, "<page>: <target>", and ends with exit 1. A clean site ends with exit 0.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// The links that need no file of the site.
const EXTERNAL = /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i;

// htmlFiles gives the site-relative path of each .html file under dir, in a stable order.
export function htmlFiles(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.html'))
    .map((e) => path.relative(dir, path.join(e.parentPath, e.name)).split(path.sep).join('/'))
    .sort();
}

// decode turns the HTML entities of an attribute value back into text.
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
export function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

// linksOf gives each href and src value of the tags of one page.
// It skips comments, and the text inside script and style elements, because that text holds no tag.
export function linksOf(html) {
  const text = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/(<script\b[^>]*>)[\s\S]*?(<\/script>)/gi, '$1$2')
    .replace(/(<style\b[^>]*>)[\s\S]*?(<\/style>)/gi, '$1$2');
  const out = [];
  for (const tag of text.matchAll(/<[a-z][^<>]*>/gi)) {
    for (const a of tag[0].matchAll(/\s(?:xlink:)?(?:href|src)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) {
      out.push(decodeEntities(a[1] ?? a[2] ?? a[3]));
    }
  }
  return out;
}

// resolves tells whether one link of a page names a file of the site.
function resolves(dir, page, target) {
  const bare = target.split(/[?#]/)[0];
  if (bare === '') return true;
  if (bare.startsWith('/')) return false;
  let rel;
  try {
    rel = decodeURIComponent(bare);
  } catch {
    rel = bare;
  }
  const file = path.resolve(dir, path.dirname(page), rel);
  if (file !== dir && !file.startsWith(dir + path.sep)) return false;
  try {
    const st = statSync(file);
    if (st.isFile()) return true;
    return st.isDirectory() && statSync(path.join(file, 'index.html')).isFile();
  } catch {
    return false;
  }
}

// checkSite checks every page of one site folder.
// It gives the count of pages, the count of links that need a file, and the broken links in page order.
export function checkSite(siteDir) {
  const dir = path.resolve(siteDir);
  const pages = htmlFiles(dir);
  const broken = [];
  let links = 0;
  for (const page of pages) {
    const seen = new Set();
    for (const target of linksOf(readFileSync(path.join(dir, page), 'utf8'))) {
      if (EXTERNAL.test(target) || seen.has(target)) continue;
      seen.add(target);
      links++;
      if (!resolves(dir, page, target)) broken.push({ page, target });
    }
  }
  broken.sort((a, b) => (a.page === b.page ? (a.target < b.target ? -1 : 1) : a.page < b.page ? -1 : 1));
  return { pages: pages.length, links, broken };
}

function main(args) {
  const [dir] = args;
  let ok = false;
  try {
    ok = args.length === 1 && statSync(dir).isDirectory();
  } catch {
    ok = false;
  }
  if (!ok) {
    process.stderr.write('usage: node check-links.mjs <site-dir>\n');
    return 2;
  }
  const { pages, links, broken } = checkSite(dir);
  for (const b of broken) process.stderr.write(`${b.page}: ${b.target}\n`);
  process.stdout.write(`check-links: ${pages} pages, ${links} site links, ${broken.length} broken\n`);
  return broken.length ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
