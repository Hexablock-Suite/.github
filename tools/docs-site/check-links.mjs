#!/usr/bin/env node
// Checks the links of one assembled site (S7).
// It reads every .html file of the site folder and each link of its tags: href, src, xlink:href, poster,
// each URL of a srcset (also on <source>), and the data of an <object>.
// A link with a scheme (http, https, mailto, data, tel), a protocol-relative link and a bare hash need no file.
// Each other link resolves against its page, with no query and no hash. It must name a file of the site,
// or a folder of the site that holds an index.html. A root path such as /docs/ fails, because the site lives under /.github/.
// The command prints one line per broken link, "<page>: <target>", and ends with exit 1. A clean site ends with exit 0.
import { readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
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

// TAG matches one start tag. A quoted attribute value can hold "<" and ">".
export const TAG = /<[a-z](?:[^<>"']|"[^"]*"|'[^']*')*>/gi;

// ATTR matches one attribute of a tag: its name, then its value in double quotes, in single quotes or with no quotes.
// A match consumes a whole quoted value, so text inside a value never reads as an attribute.
export const ATTR = /\s([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

// tagName gives the lowercase name of one start tag.
export function tagName(tag) {
  return /^<([a-z][^\s/>]*)/i.exec(tag)[1].toLowerCase();
}

// linkKind tells how one attribute of a tag holds links: "url" (one address), "srcset" (a list) or null (no link).
export function linkKind(tag, attr) {
  const a = attr.toLowerCase();
  if (a === 'href' || a === 'src' || a === 'xlink:href' || a === 'poster') return 'url';
  if (a === 'data' && tag === 'object') return 'url';
  return a === 'srcset' ? 'srcset' : null;
}

// srcsetUrls gives the start and the end of each URL of a srcset value.
// A URL runs to the next white space. Commas at its end separate it from the next candidate.
// The descriptors after a URL run to the next comma.
export function srcsetUrls(value) {
  const out = [];
  let i = 0;
  while (i < value.length) {
    while (i < value.length && /[\s,]/.test(value[i])) i++;
    if (i === value.length) break;
    const start = i;
    while (i < value.length && !/\s/.test(value[i])) i++;
    let end = i;
    while (end > start && value[end - 1] === ',') end--;
    if (end > start) out.push([start, end]);
    if (end < i) continue;
    while (i < value.length && value[i] !== ',') i++;
  }
  return out;
}

// linksOf gives each link of the tags of one page, see linkKind.
// It skips comments, and the text inside script and style elements, because that text holds no tag.
export function linksOf(html) {
  const text = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/(<script\b[^>]*>)[\s\S]*?(<\/script>)/gi, '$1$2')
    .replace(/(<style\b[^>]*>)[\s\S]*?(<\/style>)/gi, '$1$2');
  const out = [];
  for (const [tag] of text.matchAll(TAG)) {
    const name = tagName(tag);
    for (const a of tag.matchAll(ATTR)) {
      const raw = a[2] ?? a[3] ?? a[4];
      const kind = raw === undefined ? null : linkKind(name, a[1]);
      if (!kind) continue;
      const value = decodeEntities(raw);
      if (kind === 'url') out.push(value);
      else for (const [s, e] of srcsetUrls(value)) out.push(value.slice(s, e));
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

// The command runs only when node starts this file, also through a symbolic link.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
