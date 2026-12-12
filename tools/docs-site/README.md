# docs-site

This tool builds the `/docs` part of the HexaBlock site, `https://hexablock-suite.github.io/.github/docs/`.
It reads the `README.md` and the `docs/` folder of each product repository and writes one static HTML site.
No page copies product text by hand: every page comes from the Markdown of `main` at build time.

The site has:

- a docs home, `index.html`, with a card for each repository: what it is, its entries by intent, and its other pages;
- for each repository, the README as one page with a table of contents, and one page for each `.md` file under `docs/`;
- a navigation with the groups Overview, Architecture, Diagrams and Project, a switch between the repositories,
  and links to the class diagram explorer (`../diagram/`), the D2 drawings (`../d2/`) and the landing page (`../`);
- a search over every page, with no server.

Every link inside the site is relative, so the site works under the base path `/.github/`.

## Command

You need Node 24. Install the pinned dependencies once in this folder.

```sh
cd tools/docs-site
npm ci --ignore-scripts
node build.mjs --repo hexablock-api=<api-checkout> --repo hexablock-app=<app-checkout> --out <site>/docs
node check-links.mjs <site>
```

- `--repo <name>=<checkout>` names one repository and its checkout. Give it once for each repository, in the order of the docs home.
  The name is the name of the repository on GitHub, because the links to its other files go to `https://github.com/Hexablock-Suite/<name>`.
- `--out <dir>` is the docs folder of the site. It must be absent or empty.
- `--public <name>` says that every visitor can open this repository on GitHub. Give it once for each public repository.
  The name must be the name of a `--repo`, or the call is a bad call. A repository with no `--public` is private, see «Private repositories».
- The build prints one line, for example `docs-site: 2 repositories, 90 pages, 111 files, 709 GitHub links, 128 mermaid blocks`.
- Exit 0 means the site is written. Exit 1 means an error, such as a checkout with no `README.md`, an output folder that is not empty,
  or two sources that write one site file. Exit 2 means a bad call.
- Two sources write one site file when, for example, `docs/x.md` sits next to a linked `docs/x.html`, or `docs/index.md` next to `docs/README.md`.
  The build checks every output path before it writes, and stops with one line that names both sources:
  `docs-site: two sources write hexablock-app/docs/x.html: hexablock-app/docs/x.md and hexablock-app/docs/x.html`.

In CI the workflow checks out both repositories next to this one:

```sh
node build.mjs --repo hexablock-api=$GITHUB_WORKSPACE/hexablock-api --repo hexablock-app=$GITHUB_WORKSPACE/hexablock-app --out $RUNNER_TEMP/site/docs
```

## What the site publishes and what it refuses

The filter is in `lib/publish.mjs`.

| Published | Refused |
|---|---|
| `README.md` at the root of the checkout | every other file outside `docs/`: `src/`, `test/`, `AGENTS.md`, `package.json`, ... |
| each `.md` file under `docs/` | each path with a part that starts with a dot: `.env`, `.env.local`, `docs/.env`, `docs/.hidden/` |
| a file under `docs/` that a published page links to, of the types png, svg, jpg, jpeg, gif, webp, html, pdf | a file of another type, such as `.drawio`, `.json` or `.d2` |
| | a file under `docs/` that no page links to |
| | a symbolic link whose real file lies outside `README.md` and `docs/` |

The build copies a linked file as it is. It reads no other part of a checkout.

## Trust of the product content

The build publishes the raw HTML of the product Markdown as it is, and copies each linked `.html`, `.svg` and `.pdf` file under `docs/` as it is.
It runs no sanitizer. This is safe only because both product repositories are trusted: the same team writes hexablock-api, hexablock-app and this site.

The risk: a script in that content runs on the shared origin `https://hexablock-suite.github.io`, the origin of every Pages site of the organization.
Such a script can read and change what any page of that origin keeps in the browser, such as the stored repository of the class diagram page,
and it can act as any page of that origin.

When a person outside the team can write the docs of a product, for example through a pull request from a fork, a future change must add a sanitizer to the build.
The sanitizer removes scripts, event handler attributes and `javascript:` links from the raw HTML, and it sanitizes or refuses each linked `.html` and `.svg` file.

## Links

`lib/links.mjs` rewrites each link of a page, also in raw HTML: `href`, `src`, `xlink:href`, `poster`, each URL of a `srcset` (also on `<source>`),
and the `data` of an `<object>`. A quoted attribute value can hold `>`; the tag does not end there.

| A link to | Becomes |
|---|---|
| a published page, such as `docs/architecture/layers.md#the-rings` | its `.html`, with the same anchor: `docs/architecture/layers.html#the-rings`. A `README.md` becomes the `index.html` of its folder |
| a folder with a published `README.md` | that folder, `docs/web/` |
| a published file under `docs/` | the same relative path; the build copies the file |
| another file of the repository | `https://github.com/Hexablock-Suite/<repo>/blob/main/<path>` |
| another folder of the repository | `https://github.com/Hexablock-Suite/<repo>/tree/main/<path>` |
| an address with a scheme, such as `https://hexablock-suite.github.io/.github/...`, or a bare anchor | no change |
| a path that leaves the repository, such as `../.env`, or a file that does not exist | no change, so the link check reports it |

The heading ids follow the rule of GitHub (`Project Title & Badges` gives `project-title--badges`, a repeated heading takes `-1`), so the anchors of the Markdown keep working.

## Private repositories

The site is public, and the product repositories are private. GitHub answers 404 to a visitor for each of their files, issues and badges.
So `lib/private.mjs` changes the pages for each repository with no `--public`:

- An image that GitHub serves from the repository, such as the CI badge, goes away. So does a shields.io badge that reads the repository from GitHub.
  Their link goes with them when it would stay empty. The other badges stay.
- A link to `https://github.com/Hexablock-Suite/<name>` stays a link. It takes a dotted underline, a title, and a hidden text that says the repository is private.
  This covers the links of the Markdown, the rewritten ones and the «Built from» link, in the pages of every repository.
- A page with such a link shows one note that explains the dotted line: under its title, or in its foot when only the foot has such a link.

Links to `Hexablock-Suite/.github` and to other sites do not change. When a product becomes public, add `--public <name>` to the command.

## Docs home

The card of a repository takes its text from the README at build time.

- The description is the first paragraph of the section «Description», in whole sentences and at most about 300 characters.
  A README with no such section gives its first paragraph.
- Three entries by intent come first: «Understand the architecture», «Run it» and «Extend it». `INTENTS` in `lib/layout.mjs` names their pages and README sections.
  The home skips each one that the repository does not have.
- «Other pages» holds the README and every other page, so a page that a product adds later shows there with no change of the tool.
  A folder of diagrams shows its `README.md` page, which links to the rest of the folder.

## Search

The button in the top bar, `/`, `Ctrl+K` and `Cmd+K` open the search. The arrow keys move through the results, Enter opens one, and Escape closes the dialog.
With no script the button does not show.

- `lib/search.mjs` writes `assets/search-index.json`: one entry for each section of each published page, with the page title, the repository, the heading, the address and the plain text.
  It reads only the pages that the site publishes.
- Two things stay out of the index: the source of the mermaid drawings, and the table rows of `docs/ai-usage-log.md`.
  That log holds 60,000 to 80,000 words in each repository. Its title, its headings and its text outside the table are in the index.
- The index of both products is about 1.8 MB, and 0.5 MB with gzip. The browser reads it when the dialog opens for the first time, never with the page.
- `src/rank.js` ranks the results. Every word of the query must match. Case and diacritics do not matter.
  A match in a heading ranks above a match in a page title, and that one above a match in the text.
  The generated pages of the Diagrams group come after every other page.
- `src/search.js` shows the first 30 results and the full count. It builds each result from text nodes, so no text of the index or of the query becomes HTML.

## Diagrams and code

A `mermaid` code block becomes a `<pre class="mermaid">` with its source.
In the browser, `src/site.js` draws each one with mermaid when it comes near the window, with the theme of the tokens.
The site serves `mermaid.min.js` itself, from the npm package; it uses no CDN.
A diagram that is wider than its box gets a «Full size» button. A diagram that does not draw keeps its source and gets a note.
Other code blocks are plain text with no highlighter.

## Look

The look follows `brand/DESIGN.md`: one light look on the warm panel, and Young Serif for the headings, the navigation, the table headers, the buttons and the diagrams.
The long text takes Source Sans 3, the one exception of the guide, because Young Serif has no bold and no italic. Code takes the mono face of the system.

- The colors come from `tools/drawio-clases/theme-tokens.json`, the tokens of hexablock-app `theme.ts`.
  `lib/theme.mjs` writes them as custom properties at the top of `assets/site.css`, and gives mermaid its theme.
  `src/site.css` holds no color literal, only those properties and `color-mix()` of two of them. A test checks this.
- The four world tones show only in the mark of the site, one hexagon for each game.
- The build copies `tools/drawio-clases/fonts/YoungSerif-Regular.ttf` and its `OFL.txt` into `assets/fonts/`.
- `lib/fonts.mjs` copies the latin and latin-ext files of Source Sans 3, upright and italic, and their license from the npm package into `assets/fonts/`.
  This repository holds no file of that face.
- The build copies `profile/assets/game-lines.svg`, the icon of the landing page, into `assets/`, and each page names it as its icon.
- A phone gets the navigation in a drawer. Each page has a skip link and a visible keyboard focus.

## Link check

`check-links.mjs <site-dir>` reads every `.html` file of the whole assembled site: the landing page, `docs/`, `diagram/` and `d2/`.
A link with a scheme (http, https, mailto, data, tel), a protocol-relative link and a bare anchor need no file.
It reads the same links as the rewrite: `href`, `src`, `xlink:href`, `poster`, each URL of a `srcset` and the `data` of an `<object>`.
Each other link, with no query and no hash, must name a file of the site, or a folder with an `index.html`.
A root path such as `/docs/` fails, because the site lives under `/.github/`.
The command prints one line for each broken link, `<page>: <target>`, and ends with exit 1. A clean site ends with exit 0.
Both commands also run through a symbolic link to this folder.

To check the docs alone, put stubs next to them:

```sh
mkdir -p <site>/diagram <site>/d2
echo stub > <site>/index.html; echo stub > <site>/diagram/index.html; echo stub > <site>/d2/index.html
node check-links.mjs <site>
```

## Tests

```sh
cd tools/docs-site
node --test 'test/*.test.mjs'
```

The tests build two tiny repositories in a temp folder. They cover the publish filter, the link rewriting,
the Markdown rendering, the link check, the build and its command line, the docs home, the private repositories,
the search index and its ranking, the reading face, and the colors of the style files.

## Dependencies

| Package | Version | Why |
|---|---|---|
| `@fontsource-variable/source-sans-3` | 5.3.2 | Holds the reading face, Source Sans 3 variable, under the SIL Open Font License 1.1. A web font gives the same reading on every machine; a system font does not. |
| `marked` | 18.4.1 | Renders GitHub Markdown: tables, task lists, raw HTML. Node has no Markdown parser, and a parser of our own would miss cases of GitHub Markdown. |
| `mermaid` | 12.4.1 | Draws the 128 mermaid blocks of both repositories in the browser. The site serves its `dist/mermaid.min.js`. |

`package-lock.json` pins every package. `node_modules/` stays out of git.
