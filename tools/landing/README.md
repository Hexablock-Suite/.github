# landing

`build.mjs` builds the landing page of the HexaBlock Suite site: the scroll page at the site root, `https://hexablock-suite.github.io/.github/`. The docs live at `docs/` and the class diagram page lives at `diagram/`. Other tools build those two folders.

The page is a scroll experience built with the skill `nateherk-design:scroll-craft`. `BRIEF.md` holds its brief: the audience, the message, the sections, the media, the look and the constraints.

## Languages

The page speaks English and Spanish. A selector in the bar, «ES / EN», switches the language.

- `src/copy.mjs` holds every text of the page in one structure, `COPY.en` and `COPY.es`, with the same keys. English is the base.
- `src/page.html` marks each text with its key: `data-i18n="<key>"` on an empty element, or `data-i18n-alt`, `data-i18n-aria-label` and `data-i18n-content` for an attribute. The build writes the English texts into `index.html`, and stops when the page names a key that the copy does not hold.
- `landing/lang.js` holds the copy of both languages and `src/lang.js`. It shows the stored choice of the reader (`localStorage`, key `hb-lang`). With no choice, it shows the first browser language that the page has, and English otherwise. A press on «ES» or «EN» stores the choice, so it survives a reload, and sets the `lang` attribute of `<html>`.
- The names of the games and of their worlds stay as the app writes them, in both languages.
- `test/copy.test.mjs` fails when a key is missing or empty in one language. To add a text, add its key to both languages.
- The Spanish copy went through the skill `unslop-es` and the English copy through the skill `no-ai-slop`. Pass a new text through the same skill.

## Build

```sh
node tools/landing/build.mjs --app <hexablock-app checkout> --out <site root>
```

In CI: `node tools/landing/build.mjs --app "$GITHUB_WORKSPACE/hexablock-app" --out "$RUNNER_TEMP/site"`.

It writes `<out>/index.html` and the folder `<out>/landing/`:

| File | Source |
|---|---|
| `scrollcraft.js`, `scrollcraft.css` | `engine/`, the engine of scroll-craft (see «Engine») |
| `page.js`, `page.css` | `src/` |
| `lang.js` | written from `src/copy.mjs` and `src/lang.js` (see «Languages») |
| `tokens.css` | written from `tools/drawio-clases/theme-tokens.json` |
| `fonts/YoungSerif-Regular.ttf`, `fonts/OFL.txt` | `tools/drawio-clases/fonts/` |
| `art/*.svg` | `profile/assets/`: the engine figure and the four game cards |
| `screens/*.png` | `<app>/docs/web/screenshots/`: only the screens that the page shows |

The build replaces `<out>/landing/` and `<out>/index.html`. It leaves every other file of `<out>` alone, so it can run before or after the builds of `docs/` and `diagram/`. It needs no browser and no network. The page fetches only its own files at run time.

It stops with exit code 1 and writes nothing when an argument is missing, when `<app>/docs/web/screenshots/` has no PNG file, or when the page knows none of the screenshots.

## Media

No screenshot is committed here. The build copies them from the app checkout, so a new screenshot on `main` of hexablock-app reaches the site at the next build.

- The hero shows `home-phone.png`.
- The walk of the four worlds shows `game-hexa-lines-phone.png`, `game-hexa-fit-phone.png`, `game-hexa-sort-phone.png` and `game-hexa-merge-phone.png`.
- The hero shows the home screen first. The four game screens and the engine figure load lazily.
- The rail shows every `*-desktop.png` except the home screen, the four games and the exclude list of `build.mjs` (`account`, `leaderboard`: on the web build they show only a notice). `map` and `achievements` come first, then any new screen by name. The span of the rail grows with the number of screens.

A screenshot that the app does not have drops out of the page. Its img tag gets the width and height of the PNG file.
The build reads only the real files inside `docs/web/screenshots/`: it skips a symbolic link that leads out of that folder. The caption of a new screen comes from its name: `shop-items-desktop.png` gives «Shop Items», and an empty part, as in `a--b-desktop.png`, gives no empty word. That caption is the same in both languages. The known screens (`map`, `achievements`) take their title and caption from `src/copy.mjs`, under `screens.<name>`.

## Look

Every color of the page is a token of `theme-tokens.json` (the colors of `theme.ts` of hexablock-app). `tokens.css` names them `--hb-<name>`, the world tones `--hb-tone-1` to `--hb-tone-4` with `--hb-wash-1` to `--hb-wash-4`, and the shadows `--hb-shadow-sign-color` and `--hb-shadow-soft-color`. `page.css` maps them onto the `--sc-*` tokens of the engine and uses only `var(--hb-*)` or a `color-mix` of two tokens. A test fails when `src/page.css`, `src/page.html`, `src/page.js` or `src/lang.js` holds a color literal. The face is Young Serif 400 with lining figures. `brand/DESIGN.md` is the guide.

## Old addresses of the class diagram page

The class diagram page lived at the site root, and docs still link `/.github/#api~<scenario>`, `/.github/#app-<Type>` and bare type names. A small inline script at the top of `index.html` sends those addresses to `diagram/` with the same query and hash, before the page draws.

The rule is `diagramTarget` in `src/redirect.mjs`. It follows `readHash` of `tools/drawio-clases/page/src/app.js`:

| Address | Result |
|---|---|
| `#api~database-engine` | `diagram/#api~database-engine` |
| `#app`, `#api-PlayerProgress`, `#app-GameEngine~fifth-variant`, `#GameEngine` | `diagram/` with the same hash |
| a hash with a hyphen or a `~` whose first part is not a repository key, such as `#docs-site` or `#foo~x` | no redirect |
| `?from=x#api` | `diagram/?from=x#api` |
| no hash, or only a query | no redirect: the class page reads no query |
| an id of the landing page, such as `#games` | no redirect |
| any other hash | no redirect |

Only the repository keys `api` and `app` take the forms `#<repo>-<Type>` and `#<repo>~<id>`. `build.mjs` passes them as the constant `REPO_KEYS`: `tools/drawio-clases/page/build.mjs` derives each key from the repository name without its `hexablock-` prefix. A new product repository needs its key in that constant. A bare name with letters and digits only, such as `#GameEngine`, is the bare type form of the class page.

The build reads the ids of the page and passes them to the script, so a new section id never redirects. The paths `d2/` and `scenarios/` are folders of the site and need no script.

## Engine

`engine/scrollcraft.js` and `engine/scrollcraft.css` are copies of the engine of scroll-craft 0.3.1, unchanged except for one header line that names the source and the license, (plugin `nateherk-design`, https://github.com/nateherkai/scroll-craft, MIT license as its plugin.json states). Do not edit them: the page styles its own markup and drives its own behavior from `--sc-p` in `src/page.js`. To update the engine, copy the two files of a new release and run the tests and the visual check.

## Tests

```sh
node --test 'tools/landing/test/*.test.mjs'
```

- `redirect.test.mjs`: the redirect rule.
- `copy.test.mjs`: both languages of `src/copy.mjs` hold the same keys, and no text is empty.
- `build.test.mjs`: a build over a fixture app with two screenshots (page written, screenshots copied with their size, links to `docs/`, `diagram/` and both repositories, every other local link a written file), the copied assets, the tokens, the inline redirect script run in a sandbox, the English texts of the page and the language script run in a sandbox (browser language, stored choice, reload), a screenshot link that leaves the folder, a name with a double hyphen, the command through a symbolic link, and the errors.

## Visual check

The skill's harness walks the page and writes a contact sheet. It needs `playwright-core` in the folder it runs from, so run it outside this repository:

```sh
node <scroll-craft>/scripts/serve.mjs --root <site root> --port 4517
node <scroll-craft>/scripts/shoot.mjs --url http://localhost:4517 --out <dir>/desk
node <scroll-craft>/scripts/shoot.mjs --url http://localhost:4517 --out <dir>/mobile --width 390 --height 844
node <scroll-craft>/scripts/shoot.mjs --url http://localhost:4517 --out <dir>/reduced --reduced-motion
```

Read each `sheet.png`. A green run does not cover a real phone.
