// Marks what a visitor cannot open. The product repositories are private, and this site is public (README, «Private repositories»).
import { TAG, tagName } from '../check-links.mjs';
import { GITHUB, attrsOf } from './links.mjs';

const TITLE = 'Private repository: you need access on GitHub';
const HIDDEN = '<span class="visually-hidden"> (private repository, access needed)</span>';

// The note of a page that has marked links. It explains the dotted line.
export const PRIVATE_NOTE = '<p class="private-note">A link with a dotted line opens a private repository. You need access to it on GitHub.</p>';

// DROPPED holds the place of a dropped image until its link goes too. No HTML text holds this character.
const DROPPED = '\0';
const A_BLANK = /<a\s(?:[^<>"']|"[^"]*"|'[^']*')*>[\s\0]*<\/a>/gi;
const TAG_OR_END = new RegExp(TAG.source + '|</a\\s*>', 'gi');

// pathOf gives the address with no query and no hash, in lowercase, with a slash at its end.
const pathOf = (url) => url.split(/[?#]/)[0].toLowerCase() + '/';

// markPrivate works on one HTML fragment. names holds the private repositories.
// It drops each image that GitHub serves from one of them, or that shields.io reads from one of them, and the link that would stay empty.
// It marks each link to one of them, and gives the new HTML and the count of the marked links.
export function markPrivate(html, names) {
  const roots = names.map((n) => `${GITHUB}/${n}/`.toLowerCase());
  const isPrivate = (url) => roots.some((r) => pathOf(url).startsWith(r));
  const badge = (url) => pathOf(url).startsWith('https://img.shields.io/github/') && roots.some((r) => pathOf(url).includes(r.slice('https://github.com'.length)));
  let marked = 0;
  let open = false;
  const out = html
    .replace(TAG, (tag) => {
      const src = tagName(tag) === 'img' ? attrsOf(tag).get('src') : undefined;
      return src && (isPrivate(src) || badge(src)) ? DROPPED : tag;
    })
    .replace(A_BLANK, (a) => (a.includes(DROPPED) ? '' : a))
    .replaceAll(DROPPED, '')
    .replace(TAG_OR_END, (tag) => {
      if (tag.startsWith('</')) {
        const end = open ? HIDDEN + tag : tag;
        open = false;
        return end;
      }
      if (tagName(tag) !== 'a') return tag;
      const attrs = attrsOf(tag);
      open = isPrivate(attrs.get('href') ?? '');
      if (!open) return tag;
      marked++;
      // The first of two equal attributes wins, so this class replaces one of the page.
      return '<a class="private-link"' + (attrs.has('title') ? '' : ` title="${TITLE}"`) + tag.slice(2);
    });
  return { html: out, marked };
}
