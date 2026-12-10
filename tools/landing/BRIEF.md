# BRIEF: the landing page of the HexaBlock Suite site

The landing page is the root of `https://hexablock-suite.github.io/.github/`. The docs live at `docs/` and the class diagram page lives at `diagram/`.
Its facts come from the READMEs of hexablock-app and hexablock-api, `brand/DESIGN.md` and the screenshots of hexablock-app `docs/web/screenshots/`.

## Audience

A person who opens the address of the suite, on a phone or on a desktop, to learn what HexaBlock Suite is before reading its docs or its class diagram.
Both product repositories are private, so this page and the docs are what an outside reader can see.
A reader who follows an old address of the class diagram page lands on `diagram/` (see `README.md`, «Old addresses»).

## Message

HexaBlock Suite is four puzzle games on one generic engine: the app and the API, built with Clean Architecture, design patterns and aspects.
The reader leaves with two ways in: read the docs, or explore the classes.

Tell-someone sentence: it's the site where you walk the map of the game and one phone turns into each of the four games.

## Sections

The page is a **map walk**: it walks the game selector map of the app, from a scene to a sign at the end of a stone path.

| Act | Beat | What the reader sees | Device | Span |
|---|---|---|---|---|
| 1 | Recognition | The home screen of the app in its own sky, the phone standing on the hill | flow + parallax | 1 screen |
| 2 | Turn (peak) | One engine, four games: one phone holds still while the board turns into each game and the sky takes each world's color | pin + walk | 4.2 |
| 3 | Range | The other screens of the web build slide past sideways | pan | 1 + 0.6 per screen |
| 4 | Substance | Plain signs on the grass name the layers, the patterns and the aspects of both repositories | flow + in + reveal | flow |
| 5 | Commitment | The path ends at a signboard on two posts with the two calls to action, and the page holds | pin, greet and hold | 1.2 |

- The navigation is a row of panel pills (the side buttons of the app), a «Classes» pill to `diagram/`, the language selector «ES / EN» and one sun button, «Docs». The section pills show from 1200 px, the «Classes» pill from 761 px. Once the page scrolls, a panel band backs the bar, so no text runs under it.
- The page speaks English and Spanish (README, «Languages»). The Spanish copy is neutral and professional, with no regional slang.
- The peak is act 2 (`src/page.js`): the scroll walks a stone path past four game stones. The sky takes the wash of the world in view, the stone of that world lifts, the walked part of the path fills with sun, and a press on a stone jumps to that world.
- The page is about 11.4 viewport heights on a desktop. No device family comes twice in a row.

## Media

- The screenshots of the web build in hexablock-app `docs/web/screenshots/`, at phone size (430x932) and desktop size (1280x800). The build copies them at build time; `README.md`, «Media», names which screen goes where.
- The brand art of `profile/assets/`: the engine figure and the four game cards.
- No video and no generated image: the page builds from the supplied media alone.

## Look

- A calm, playful walk across the app's own world: sky, hills, wood signs, sun buttons. One light look with no dark set, as `brand/DESIGN.md` asks.
- Every color is a token of `tools/drawio-clases/theme-tokens.json` (the colors of `theme.ts` of hexablock-app). The four world tones carry act 2.
- The face is Young Serif (`tools/drawio-clases/fonts/`).
- Each text sits on its own panel, with no scrim.

## Constraints

- The page uses the scroll-craft engine alone (`engine/`), with no other design skill.
- No scrub (there is no footage), no kinetic type, no spotlight, no magnet, no dark ground.
- The page fetches only its own files at run time: no font, script or image from another host.
- The page follows the reduced-motion setting of the reader (`prefers-reduced-motion`).
- The page links `docs/` and `diagram/` with relative links, so it works under the base path `/.github/`.
