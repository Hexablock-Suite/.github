// Rewrites the links of one rendered page.
// A link to a published page takes its .html. A linked file of a published type under docs/ stays relative and is copied.
// A link to another file of the repository goes to GitHub. An external link, a bare anchor and a link that leaves the repository stay.
import path from 'node:path';
import { decodeEntities } from '../check-links.mjs';
import { classify, outPath } from './publish.mjs';

export const GITHUB = 'https://github.com/Hexablock-Suite';

// escapeAttr escapes one attribute value.
export function escapeAttr(s) {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// relative gives the link from the site file "from" to the site file "to".
function relative(from, to) {
  const r = path.posix.relative(path.posix.dirname(from), to);
  return r === '' ? path.posix.basename(to) : r;
}

// rewriteUrl gives the new address of one link and its kind: external, kept, site, asset or github.
// ctx holds repo (the repository name), page (the repository path of the page),
// stat(rel) ('file', 'dir' or null) and inside(rel) (true when the real file lies in README.md or docs/).
export function rewriteUrl(url, ctx) {
  if (url === '' || url.startsWith('#') || url.startsWith('//') || /^[a-z][a-z0-9+.-]*:/i.test(url)) return { url, kind: 'external' };
  const [, rawPath, query = '', hash = ''] = url.match(/^([^?#]*)(\?[^#]*)?(#.*)?$/);
  if (rawPath === '') return { url, kind: 'kept' };
  let decoded;
  try {
    decoded = decodeURIComponent(rawPath);
  } catch {
    decoded = rawPath;
  }
  const base = decoded.startsWith('/') ? '' : path.posix.dirname(ctx.page);
  const rel = path.posix.normalize(path.posix.join(base, decoded.replace(/^\/+/, ''))).replace(/\/+$/, '') || '.';
  if (rel === '..' || rel.startsWith('../')) return { url, kind: 'kept' };
  const kind = ctx.stat(rel);
  const from = outPath(ctx.page);
  if (kind === 'dir') {
    const readme = rel === '.' ? 'README.md' : rel + '/README.md';
    if (classify(readme) === 'page' && ctx.stat(readme) === 'file' && ctx.inside(readme)) {
      const dir = path.posix.dirname(outPath(readme));
      const link = path.posix.relative(path.posix.dirname(from), dir);
      return { url: (link === '' ? './' : link + '/') + query + hash, kind: 'site' };
    }
    return { url: `${GITHUB}/${ctx.repo}/tree/main/${encodeURI(rel === '.' ? '' : rel)}${query}${hash}`, kind: 'github' };
  }
  if (kind !== 'file') return { url, kind: 'kept' };
  const type = ctx.inside(rel) ? classify(rel) : null;
  if (type === 'page') return { url: encodeURI(relative(from, outPath(rel))) + query + hash, kind: 'site' };
  if (type === 'asset') return { url: encodeURI(relative(from, rel)) + query + hash, kind: 'asset', asset: rel };
  return { url: `${GITHUB}/${ctx.repo}/blob/main/${encodeURI(rel)}${query}${hash}`, kind: 'github' };
}

// rewriteHtml rewrites the href and src of every tag of one page.
// It gives the new HTML, the repository paths of the files to copy, and the count of links that now go to GitHub.
// Code is escaped text, so a link inside a code block is not a tag and stays as it is.
export function rewriteHtml(html, ctx) {
  const assets = new Set();
  let github = 0;
  const out = html.replace(/<[a-z][^<>]*>/gi, (tag) =>
    tag.replace(/(\s(?:href|src)\s*=\s*)(?:"([^"]*)"|'([^']*)')/gi, (m, head, dq, sq) => {
      const r = rewriteUrl(decodeEntities(dq ?? sq), ctx);
      if (r.kind === 'asset') assets.add(r.asset);
      if (r.kind === 'github') github++;
      if (r.kind === 'external' || r.kind === 'kept') return m;
      return head + '"' + escapeAttr(r.url) + '"';
    }),
  );
  return { html: out, assets, github };
}
