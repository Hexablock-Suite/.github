// Renders one Markdown page to HTML with GitHub heading ids.
// A mermaid block becomes a <pre class="mermaid"> that the browser draws. Other code blocks stay plain text.
import { Marked, Renderer } from 'marked';
import { decodeEntities } from '../check-links.mjs';
import { escapeAttr } from './links.mjs';

// escapeHtml escapes text for an element.
export function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// The characters that a GitHub heading id drops: all but letters, marks, numbers, connector punctuation, space and hyphen.
const DROP = /[^\p{L}\p{M}\p{N}\p{Pc} -]/gu;

// slugger gives a function that turns heading text into a GitHub heading id.
// A repeated id takes -1, -2 and so on, as on GitHub, so the anchors of the Markdown keep working.
export function slugger() {
  const seen = new Map();
  return (text) => {
    const base = text.toLowerCase().replace(DROP, '').replace(/ /g, '-');
    let slug = base;
    while (seen.has(slug)) {
      seen.set(base, seen.get(base) + 1);
      slug = `${base}-${seen.get(base)}`;
    }
    seen.set(slug, 0);
    return slug;
  };
}

// textOf gives the plain text of an HTML fragment.
export function textOf(html) {
  return decodeEntities(html.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim();
}

// sectionsOf cuts the HTML of one page at each heading that has an id. Each section holds the HTML up to the next heading.
// The HTML before the first heading is a section with no id and no text.
export function sectionsOf(html) {
  const marks = [...html.matchAll(/<h([1-6]) id="([^"]*)">([\s\S]*?)<\/h\1>/g)];
  return [
    { depth: 0, id: null, text: null, html: html.slice(0, marks[0]?.index) },
    ...marks.map((m, i) => ({
      depth: Number(m[1]), id: decodeEntities(m[2]), text: textOf(m[3]), html: html.slice(m.index + m[0].length, marks[i + 1]?.index),
    })),
  ];
}

// renderMarkdown gives the HTML of one page, its title (the text of the first H1, or null),
// its headings with their ids, and the count of its mermaid blocks.
export function renderMarkdown(md) {
  const slug = slugger();
  const headings = [];
  let mermaid = 0;
  const marked = new Marked({
    gfm: true,
    renderer: {
      heading({ tokens, depth }) {
        const inner = this.parser.parseInline(tokens);
        const text = textOf(inner);
        const id = slug(text);
        headings.push({ depth, id, text });
        return `<h${depth} id="${escapeAttr(id)}">${inner}</h${depth}>\n`;
      },
      code({ text, lang }) {
        const name = (lang ?? '').trim().split(/\s+/)[0];
        if (name.toLowerCase() === 'mermaid') {
          mermaid++;
          return `<div class="diagram"><pre class="mermaid">${escapeHtml(text)}</pre></div>\n`;
        }
        const label = name ? ` data-lang="${escapeAttr(name)}"` : '';
        return `<pre class="code"${label}><code>${escapeHtml(text)}</code></pre>\n`;
      },
      table(token) {
        const names = token.header.map((c) => c.text.replace(/[\`*_]/g, '').trim()).filter(Boolean).join(', ');
        const label = names.length > 80 ? names.slice(0, 77) + '...' : names;
        const table = Renderer.prototype.table.call(this, token);
        return `<div class="table-wrap" role="region" tabindex="0" aria-label="${escapeAttr('Table: ' + label)}">${table}</div>\n`;
      },
    },
  });
  const html = marked.parse(md);
  const h1 = headings.find((h) => h.depth === 1);
  return { html, title: h1 ? h1.text : null, headings, mermaid };
}
