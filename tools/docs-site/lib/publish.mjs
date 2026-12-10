// The publish filter (S6). The site holds only README.md, the pages of docs/ and the files that a page links to.
// No dotfile and no file outside README.md and docs/ reaches it, also not through a symbolic link.
import { readdirSync, realpathSync, statSync } from 'node:fs';
import path from 'node:path';

// The file types under docs/ that the build copies when a page links to them.
export const FILE_TYPES = new Set(['.png', '.svg', '.jpg', '.jpeg', '.gif', '.webp', '.html', '.pdf']);

// classify tells what the site does with one repository-relative path: "page", "asset" or null (refused).
export function classify(rel) {
  const parts = rel.split('/');
  if (parts.some((p) => p === '' || p === '.' || p === '..' || p.startsWith('.'))) return null;
  if (rel === 'README.md') return 'page';
  if (parts[0] !== 'docs' || parts.length < 2) return null;
  const ext = path.posix.extname(rel).toLowerCase();
  if (ext === '.md') return 'page';
  return FILE_TYPES.has(ext) ? 'asset' : null;
}

// outPath gives the site path of a page or a file. A README.md becomes the index.html of its folder.
export function outPath(rel) {
  if (classify(rel) !== 'page') return rel;
  if (path.posix.basename(rel) === 'README.md') return path.posix.join(path.posix.dirname(rel), 'index.html');
  return rel.slice(0, -3) + '.html';
}

// inside tells whether the real file of a path, after each symbolic link, is README.md or lies under docs/ of the checkout.
export function inside(checkout, rel) {
  try {
    const root = realpathSync(checkout);
    const real = realpathSync(path.join(checkout, rel));
    return real === path.join(root, 'README.md') || real.startsWith(path.join(root, 'docs') + path.sep);
  } catch {
    return false;
  }
}

// listPages gives the pages of one checkout: README.md and each .md file under docs/, in a stable order.
export function listPages(checkout) {
  const found = [];
  const docs = path.join(checkout, 'docs');
  try {
    for (const e of readdirSync(docs, { recursive: true, withFileTypes: true })) {
      const rel = path.relative(checkout, path.join(e.parentPath, e.name)).split(path.sep).join('/');
      if (!e.isFile() && !e.isSymbolicLink()) continue;
      if (classify(rel) === 'page' && statSync(path.join(checkout, rel), { throwIfNoEntry: false })?.isFile()) found.push(rel);
    }
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
  const pages = found.filter((rel) => inside(checkout, rel)).sort((a, b) => (a < b ? -1 : 1));
  return inside(checkout, 'README.md') ? ['README.md', ...pages] : pages;
}
