// Writes the search index: one entry for each section of each page that the site publishes.
import { groupOf } from './layout.mjs';
import { sectionsOf, textOf } from './markdown.mjs';

// The log of AI usage is one table of tens of thousands of words. Its rows stay out of the index.
const LOG = 'docs/ai-usage-log.md';

// plain gives the text of one section. Comments and the source of the drawings are not text of the page.
function plain(html, rel) {
  let shown = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<pre class="mermaid">[\s\S]*?<\/pre>/g, '');
  if (rel === LOG) shown = shown.replace(/<table>[\s\S]*?<\/table>/g, '');
  return textOf(shown.replace(/<br/gi, ' <br'));
}

// searchEntries gives the entries of the index in page order.
// An entry of the diagram folders takes generated: a tool writes those pages, so the ranking puts them last.
// The first H1 is the title of the page. Its entry opens at the top of the page and also holds the text above the title.
export function searchEntries(repos) {
  const entries = [];
  for (const repo of repos) {
    for (const page of repo.pages) {
      const url = encodeURI(page.out);
      const title = page.headings.find((h) => h.depth === 1)?.id ?? null;
      let top = null;
      for (const s of sectionsOf(page.html)) {
        const text = plain(s.html, page.rel);
        const isTop = s.id === null || s.id === title;
        if (s.id === null && !text) continue;
        if (isTop && top) {
          top.text = `${top.text} ${text}`.trim();
          continue;
        }
        const entry = { page: page.title, repo: repo.name, heading: s.text ?? page.title, url: isTop ? url : `${url}#${encodeURIComponent(s.id)}`, text };
        if (groupOf(page.rel) === 'Diagrams') entry.generated = true;
        if (isTop) top = entry;
        entries.push(entry);
      }
    }
  }
  return entries;
}
