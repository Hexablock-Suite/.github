// The HTML shell of the docs pages and of the docs home.
// Every address is relative, so the site works under any base path, such as /.github/.
// The texts here are the labels of the site. Every product text comes from the Markdown at build time.
import path from 'node:path';
import { escapeAttr } from './links.mjs';
import { escapeHtml } from './markdown.mjs';
import { PRIVATE_NOTE, markPrivate } from './private.mjs';

// The order of the groups of the navigation, and the order of known pages and folders inside a group.
export const GROUPS = ['Overview', 'Architecture', 'Diagrams', 'Project'];
const ORDER = [
  'README', 'layers', 'classes', 'flows', 'extensibility', 'EXTENSIBILITY', 'REQUIREMENTS', 'ROADMAP', 'DEPLOY', 'REVIEW-DEMO',
  'level-format', 'web', 'DEPENDENCIES', 'ASSETS', 'ai-usage-log',
];

// The entries by intent of a repository on the docs home. Each one names pages, or sections of the README.
// The home skips an entry that the repository does not have.
const INTENTS = [
  ['Understand the architecture', ['docs/architecture/layers.md', 'docs/architecture/classes.md', 'docs/architecture/flows.md']],
  ['Run it', ['README.md#getting-started', 'README.md#running-tests', 'docs/DEPLOY.md']],
  ['Extend it', ['docs/EXTENSIBILITY.md', 'docs/architecture/extensibility.md']],
];

// groupOf gives the navigation group of one page.
export function groupOf(rel) {
  const parts = rel.split('/');
  if (rel === 'README.md' || rel === 'docs/README.md') return 'Overview';
  if (parts[1] === 'architecture') return parts.length === 3 ? 'Architecture' : 'Diagrams';
  if (/extensib/i.test(parts.at(-1))) return 'Architecture';
  return 'Project';
}

// rank gives the sort key of a page: its place in ORDER, then its title.
function rank(page) {
  const parts = page.rel.split('/');
  const name = parts.at(-1) === 'README.md' && parts.length > 2 ? parts.at(-2) : parts.at(-1).replace(/\.md$/, '');
  const i = page.rel === 'README.md' ? -1 : ORDER.indexOf(name);
  return [i < 0 ? ORDER.length : i, page.title.toLowerCase()];
}
const byRank = (a, b) => {
  const [x, y] = [rank(a), rank(b)];
  return x[0] - y[0] || (x[1] < y[1] ? -1 : x[1] > y[1] ? 1 : 0);
};

// link gives the relative address from the site file "from" to the site file or folder "to".
export function link(from, to) {
  const folder = to.endsWith('/');
  const r = path.posix.relative(path.posix.dirname(from), to.replace(/\/$/, '') || '.');
  if (folder) return (r === '' ? '.' : r) + '/';
  return r === '' ? path.posix.basename(to) : r;
}

// siteLinks gives the addresses of the parts of the site outside /docs, from one docs file.
// The docs folder is one folder below the site root.
export function siteLinks(from) {
  const up = '../'.repeat(from.split('/').length);
  return { landing: up, diagram: up + 'diagram/', d2: up + 'd2/' };
}

// shortName gives the label of a repository in the switch: "API" for hexablock-api.
export function shortName(name) {
  const short = name.replace(/^hexablock-/i, '');
  return short === name ? name : short.toUpperCase();
}

// Small drawn icons, on a 24-unit box with a rounded stroke 2.6 wide, as the icons of the app.
const ICON_MENU = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
const ICON_CLOSE = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const ICON_SEARCH = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M10.5 4a6.5 6.5 0 1 1 0 13a6.5 6.5 0 1 1 0-13M15.5 15.5L20 20"/></svg>';
const ICON_OUT = '<svg class="icon icon-small" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M14 5h5v5M19 5l-8 8M17 14v5H5V7h5"/></svg>';

// The mark of the site: four flat-top hexagons in the four world tones, one for each game.
function hexPath(cx, cy, r) {
  const h = (r * Math.sqrt(3)) / 2;
  const pts = [[r, 0], [r / 2, h], [-r / 2, h], [-r, 0], [-r / 2, -h], [r / 2, -h]];
  return 'M' + pts.map(([x, y]) => `${+(cx + x).toFixed(2)} ${+(cy + y).toFixed(2)}`).join('L') + 'Z';
}
const MARK = (() => {
  const r = 5.4;
  const h = (r * Math.sqrt(3)) / 2;
  const centers = [[r + 0.6, 12], [2.5 * r + 1.2, 12 - h - 0.6], [2.5 * r + 1.2, 12 + h + 0.6], [4 * r + 1.8, 12]];
  return '<svg class="mark" viewBox="0 0 28 24" aria-hidden="true" focusable="false">'
    + centers.map(([x, y], i) => `<path class="world-${i + 1}" d="${hexPath(x, y, r)}"/>`).join('') + '</svg>';
})();

// head gives the head of one page.
function head({ from, title, description, mermaid, theme }) {
  const assets = link(from, 'assets/');
  return [
    '<!doctype html>',
    '<html lang="en" class="no-js">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${escapeHtml(title)}</title>`,
    description ? `<meta name="description" content="${escapeAttr(description)}">` : '',
    `<link rel="icon" href="${assets}game-lines.svg" type="image/svg+xml">`,
    `<link rel="preload" href="${assets}fonts/YoungSerif-Regular.ttf" as="font" type="font/ttf" crossorigin>`,
    `<link rel="preload" href="${assets}fonts/source-sans-3-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>`,
    `<link rel="stylesheet" href="${assets}site.css">`,
    "<script>document.documentElement.classList.replace('no-js', 'js');</script>",
    mermaid ? `<script src="${assets}mermaid.min.js" defer></script>` : '',
    `<script src="${assets}site.js" defer></script>`,
    `<script src="${assets}search.js" type="module"></script>`,
    mermaid ? `<script type="application/json" id="diagram-theme">${JSON.stringify(theme).replace(/</g, '\\u003c')}</script>` : '',
    '</head>',
  ].filter(Boolean).join('\n');
}

// topbar gives the bar at the top of each page: the menu button, the mark and the links of the site.
function topbar(from, current) {
  const s = siteLinks(from);
  const home = link(from, 'index.html');
  return `<header class="topbar">
<button class="menu-button" type="button" aria-expanded="false" aria-controls="sidebar"><span class="when-closed">${ICON_MENU}</span><span class="when-open">${ICON_CLOSE}</span><span class="visually-hidden">Menu</span></button>
<a class="brand" href="${home}">${MARK}<span class="brand-name">HexaBlock</span><span class="brand-part">docs</span></a>
<button class="search-button" type="button" aria-haspopup="dialog" aria-keyshortcuts="/ Control+K Meta+K">${ICON_SEARCH}<span>Search</span><kbd aria-hidden="true">/</kbd></button>
<nav class="site-links" aria-label="Site">
<a href="${s.landing}">Home</a>
<a href="${home}"${current === 'home' ? ' aria-current="page"' : ''}>Docs</a>
<a href="${s.diagram}">Class diagram</a>
<a href="${s.d2}">D2 drawings</a>
</nav>
</header>`;
}

// siteGroup gives the links of the site for the drawer of a phone.
function siteGroup(from) {
  const s = siteLinks(from);
  return `<section class="nav-group nav-site" aria-labelledby="nav-site">
<h2 class="nav-title" id="nav-site">Site</h2>
<ul>
<li><a href="${s.landing}">Home</a></li>
<li><a href="${link(from, 'index.html')}">Docs home</a></li>
<li><a href="${s.diagram}">Class diagram explorer</a></li>
<li><a href="${s.d2}">D2 drawings</a></li>
</ul>
</section>`;
}

// repoSwitch gives the links to the README of each repository.
function repoSwitch(from, repos, current) {
  if (repos.length < 2) return '';
  return '<div class="repo-switch">' + repos.map((r) => {
    const cur = r.name === current ? ' aria-current="true"' : '';
    return `<a href="${link(from, r.name + '/index.html')}"${cur}><span class="visually-hidden">Repository </span>${escapeHtml(shortName(r.name))}</a>`;
  }).join('') + '</div>';
}

// label escapes a navigation label and lets a long path break after each slash.
const label = (text) => escapeHtml(text).replace(/\//g, '/<wbr>');

// navItem gives one link of the navigation. The current page takes aria-current.
function navItem(from, page, text = page.title) {
  const href = link(from, page.out);
  const cur = page.out === from ? ' aria-current="page"' : '';
  return `<a href="${href}"${cur}>${label(text)}</a>`;
}

// groupPages gives the pages of one repository by navigation group, each group in its order.
export function groupPages(repo) {
  const groups = new Map(GROUPS.map((g) => [g, []]));
  for (const page of repo.pages) groups.get(groupOf(page.rel)).push(page);
  for (const list of groups.values()) list.sort(byRank);
  return groups;
}

// diagramTree gives the folders of the Diagrams group: each folder with its README page and its other pages.
function diagramTree(pages) {
  const folders = new Map();
  for (const p of pages) {
    const dir = path.posix.dirname(p.rel);
    if (!folders.has(dir)) folders.set(dir, { dir, index: null, pages: [] });
    if (p.rel.endsWith('/README.md')) folders.get(dir).index = p;
    else folders.get(dir).pages.push(p);
  }
  return [...folders.values()].sort((a, b) => (a.dir < b.dir ? -1 : 1));
}

// sidebar gives the navigation of one repository page.
function sidebar(from, repos, repo) {
  const groups = groupPages(repo);
  const s = siteLinks(from);
  const parts = [repoSwitch(from, repos, repo.name)];
  for (const [name, pages] of groups) {
    const items = [];
    if (name === 'Overview') {
      for (const p of pages) {
        if (p.rel !== 'README.md') { items.push(`<li>${navItem(from, p)}</li>`); continue; }
        const subs = p.headings.filter((h) => h.depth === 2)
          .map((h) => `<li><a href="${link(from, p.out)}#${escapeAttr(h.id)}">${label(h.text)}</a></li>`).join('');
        items.push(`<li>${navItem(from, p, 'README')}${subs ? `<ul class="nav-sub">${subs}</ul>` : ''}</li>`);
      }
    } else if (name === 'Diagrams') {
      items.push(`<li><a href="${s.diagram}">Class diagram explorer</a></li>`, `<li><a href="${s.d2}">D2 drawings</a></li>`);
      for (const f of diagramTree(pages)) {
        const open = f.pages.some((p) => p.out === from) || f.index?.out === from ? ' open' : '';
        const name = f.index ? f.index.title : f.dir.split('/').slice(2).join('/');
        const list = [f.index, ...f.pages].filter(Boolean).map((p) => `<li>${navItem(from, p, p === f.index ? 'Index' : p.title)}</li>`).join('');
        items.push(`<li><details${open}><summary>${label(name)}</summary><ul class="nav-sub">${list}</ul></details></li>`);
      }
    } else {
      for (const p of pages) items.push(`<li>${navItem(from, p)}</li>`);
    }
    if (!items.length) continue;
    const id = `nav-${name.toLowerCase()}`;
    parts.push(`<section class="nav-group" aria-labelledby="${id}"><h2 class="nav-title" id="${id}">${name}</h2><ul>${items.join('')}</ul></section>`);
  }
  parts.push(siteGroup(from));
  return parts.join('\n');
}

// toc gives the list of the H2 and H3 sections of one page, or nothing when the page has fewer than two.
function toc(page, cls) {
  const hs = page.headings.filter((h) => h.depth === 2 || h.depth === 3);
  if (hs.length < 2) return '';
  const items = hs.map((h) => `<li class="toc-${h.depth}"><a href="#${escapeAttr(h.id)}">${label(h.text)}</a></li>`).join('');
  if (cls === 'inline') return `<details class="toc-inline"><summary>On this page</summary><ul>${items}</ul></details>`;
  return `<nav class="toc" aria-labelledby="toc-title"><h2 class="toc-title" id="toc-title">On this page</h2><ul>${items}</ul></nav>`;
}

// The dialog of the search. src/search.js opens it and fills its list.
const SEARCH = `<dialog class="search" id="search" aria-label="Search the docs">
<div class="search-box">
<form class="search-form" role="search">
<label class="visually-hidden" for="search-input">Search the docs</label>
<input id="search-input" type="text" placeholder="Search the docs" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="go">
<button class="search-close" type="button">Close</button>
</form>
<p class="search-status" role="status"></p>
<ol class="search-results" aria-label="Results"></ol>
</div>
</dialog>`;

// shell gives the body around the main content.
function shell({ from, repos, current, nav, main, aside = '' }) {
  return `<body>
<a class="skip" href="#main">Skip to content</a>
${topbar(from, current)}
<div class="scrim" hidden></div>
<div class="layout${aside ? ' has-toc' : ''}">
<aside class="sidebar" id="sidebar" aria-label="Documents">
<nav class="sidebar-nav" aria-label="Documents of the site">
${nav}
</nav>
</aside>
<main id="main" tabindex="-1">
${main}
</main>
${aside}
</div>
${SEARCH}
</body>
</html>
`;
}

// pageHtml gives one docs page. privateRepos names the repositories that a visitor cannot open.
export function pageHtml({ repos, repo, page, theme, privateRepos }) {
  const from = page.out;
  const source = `https://github.com/Hexablock-Suite/${repo.name}/blob/main/${encodeURI(page.rel)}`;
  const body = markPrivate(page.html, privateRepos);
  const foot = markPrivate(`<p>Built from <a href="${escapeAttr(source)}">${escapeHtml(repo.name + '/' + page.rel)}${ICON_OUT}</a> on main.</p>`, privateRepos);
  // The note sits under the title, before the first dotted line. A page with a mark only in its foot has the note there.
  const at = body.html.indexOf('</h1>') + 1 && body.html.indexOf('</h1>') + '</h1>'.length;
  const text = body.marked ? body.html.slice(0, at) + PRIVATE_NOTE + body.html.slice(at) : body.html;
  const main = `<article class="prose">
${toc(page, 'inline')}
${text}
</article>
<footer class="page-foot">
${foot.html}${foot.marked && !body.marked ? PRIVATE_NOTE : ''}
</footer>`;
  return head({ from, title: `${page.title} · ${repo.name} · HexaBlock docs`, mermaid: page.mermaid > 0, theme })
    + '\n' + shell({ from, repos, current: repo.name, nav: sidebar(from, repos, repo), main, aside: toc(page) });
}

// intentLink gives the link of one entry by intent, or nothing when the repository has no such page or section.
function intentLink(from, repo, target) {
  const [rel, id] = target.split('#');
  const page = repo.pages.find((p) => p.rel === rel);
  if (!page || !id) return page ? navItem(from, page) : '';
  const heading = page.headings.find((h) => h.id === id);
  return heading ? `<a href="${link(from, page.out)}#${escapeAttr(id)}">${escapeHtml(heading.text)}</a>` : '';
}

// homeHtml gives the docs home: each repository with its entries by intent and its other pages, and the diagrams.
export function homeHtml({ repos }) {
  const from = 'index.html';
  const s = siteLinks(from);
  const sections = repos.map((repo) => {
    const groups = groupPages(repo);
    const readme = repo.pages.find((p) => p.rel === 'README.md');
    const id = 'repo-' + repo.name;
    const list = (title, cls, links) => (links.length ? `<h3>${title}</h3><ul class="${cls}">${links.map((l) => `<li>${l}</li>`).join('')}</ul>` : '');
    const lists = INTENTS.map(([title, targets]) => list(title, 'intent', targets.map((x) => intentLink(from, repo, x)).filter(Boolean)));
    // Every other page has a link here, so a page that the repository adds later shows with no change of this tool.
    // A folder of diagrams shows its README page, which links to the rest of the folder.
    const taken = INTENTS.flatMap(([, targets]) => targets);
    const others = [...groups].flatMap(([name, pages]) => (name === 'Diagrams' ? diagramTree(pages).flatMap((f) => f.index ?? f.pages) : pages))
      .filter((p) => p !== readme && !taken.includes(p.rel));
    lists.push(list('Other pages', 'others', [...(readme ? [navItem(from, readme, 'README')] : []), ...others.map((p) => navItem(from, p))]));
    const title = readme ? readme.title : repo.name;
    return `<section class="repo" aria-labelledby="${escapeAttr(id)}">
<h2 id="${escapeAttr(id)}"><a href="${link(from, repo.name + '/index.html')}">${escapeHtml(title)}</a></h2>
<p class="repo-name"><code>${escapeHtml(repo.name)}</code> · ${repo.pages.length} pages</p>
${repo.tagline ? `<p class="repo-tagline">${escapeHtml(repo.tagline)}</p>` : ''}
${lists.filter(Boolean).join('\n')}
</section>`;
  }).join('\n');
  const nav = [
    `<section class="nav-group" aria-labelledby="nav-repos"><h2 class="nav-title" id="nav-repos">Repositories</h2><ul>${repos
      .map((r) => `<li><a href="${link(from, r.name + '/index.html')}">${escapeHtml(r.name)}</a></li>`).join('')}</ul></section>`,
    siteGroup(from),
  ].join('\n');
  const main = `<div class="home">
<h1>HexaBlock Suite documentation</h1>
<p class="lede">The README and the docs folder of each repository, read from main at build time.</p>
<div class="repos">
${sections}
</div>
<section class="more" aria-labelledby="more-title">
<h2 id="more-title">Diagrams</h2>
<ul class="more-links">
<li><a href="${s.diagram}">Class diagram explorer</a><span>Every class of both repositories, by layer, with its members and lines.</span></li>
<li><a href="${s.d2}">D2 drawings</a><span>The class views, drawn with D2.</span></li>
<li><a href="${s.landing}">Home</a><span>The landing page of the suite.</span></li>
</ul>
</section>
</div>`;
  return head({ from, title: 'HexaBlock Suite documentation', description: `The documents of ${repos.map((r) => r.name).join(' and ')}.` })
    + '\n' + shell({ from, repos, current: 'home', nav, main });
}
