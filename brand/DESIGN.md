---
version: alpha
name: "HexaBlock Suite"
description: "Four hex puzzle games on one generic engine. The look of the app governs every document: one light look, one face."
colors:
  sky: "#9AD0F0"
  cloud: "#F6F2EE"
  hill: "#5C7A93"
  grass: "#7DBA5A"
  grassShade: "#5E9A40"
  ink: "#2B2522"
  inkMuted: "#6A5D57"
  panel: "#F6F2EE"
  trim: "#DCD2E0"
  wood: "#A6786A"
  woodLight: "#C4917F"
  woodDark: "#7E5649"
  sun: "#FDC22E"
  sunDeep: "#DE9512"
  sunInk: "#5A3100"
  ribbon: "#DD5136"
  ribbonDeep: "#B03A24"
  white: "#FFFFFF"
  panelTan: "#DCCBBE"
  starOn: "#FFC93C"
  starOff: "#A9A6AD"
  disabled: "#D8D0CB"
  disabledInk: "#5E534D"
  stoneTop: "#D8CCBF"
  stoneSlot: "#C7B8A9"
  stoneSide: "#A99888"
  piece-red: "#EF5B5B"
  piece-orange: "#F7953A"
  piece-yellow: "#FFC93C"
  piece-green: "#5CC86F"
  piece-teal: "#2EC4B6"
  piece-blue: "#4C8DF0"
  piece-purple: "#9B6CF0"
  piece-pink: "#F06FB0"
  orange-tone: "#F57A2A"
  orange-wash: "#FFD9BC"
  green-tone: "#36B587"
  green-wash: "#C9EEDD"
  pink-tone: "#E8708A"
  pink-wash: "#F7C3C7"
  blue-tone: "#4C9BE0"
  blue-wash: "#CBE4F8"
  tile-2: "#F4EFE9"
  tile-4: "#EDE1C9"
  tile-8: "#FFD08A"
  tile-16: "#FFB061"
  tile-32: "#F7854A"
  tile-64: "#E2504F"
  tile-128: "#D94F8F"
  tile-256: "#A65FE0"
  tile-512: "#6F62E0"
  tile-1024: "#3F7FE0"
  tile-2048: "#FFC93C"
typography:
  display:
    fontFamily: "Young Serif"
    fontWeight: 400
    fontVariant: "lining-nums"
  sign-title:
    fontFamily: "Young Serif"
    fontSize: 34px
    fontWeight: 400
    lineHeight: 1.412
  button:
    fontFamily: "Young Serif"
    fontSize: 22px
    fontWeight: 400
    lineHeight: 1.412
  button-small:
    fontFamily: "Young Serif"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.412
  ribbon:
    fontFamily: "Young Serif"
    fontSize: 20px
    fontWeight: 400
    lineHeight: 1.412
  banner-ribbon:
    fontFamily: "Young Serif"
    fontSize: 26px
    fontWeight: 400
    lineHeight: 1.412
  banner-sign:
    fontFamily: "Young Serif"
    fontSize: 30px
    fontWeight: 400
    lineHeight: 1.412
rounded:
  sm: 8px
  md: 14px
  lg: 22px
  pill: 999px
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  xxl: 32px
  xxxl: 48px
  content-width: 560px
components:
  sign-panel:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
  sign-panel-muted:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.inkMuted}"
  surface:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
  button-sun:
    backgroundColor: "{colors.sun}"
    textColor: "{colors.sunInk}"
    typography: "{typography.button}"
    height: 52px
  button-panel:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.woodDark}"
    typography: "{typography.button-small}"
  ribbon-label:
    backgroundColor: "{colors.ribbon}"
    textColor: "{colors.white}"
    typography: "{typography.banner-ribbon}"
  focal:
    backgroundColor: "{colors.ribbonDeep}"
    textColor: "{colors.white}"
  locked-tile:
    backgroundColor: "{colors.disabled}"
    textColor: "{colors.disabledInk}"
  merge-number-32:
    backgroundColor: "{colors.tile-32}"
    textColor: "{colors.ink}"
  merge-number-512:
    backgroundColor: "{colors.tile-512}"
    textColor: "{colors.white}"
---
# HexaBlock Suite

The look of the app governs every document (issue #28). This guide copies it from one source: **`hexablock-app src/infrastructure/ui/theme.ts at commit 4b4ad8b0`**. Every color, the face, the radii, the lips, the shadows and the motion tokens below come from that file. The other facts come from the app components at the same commit, and each one names its file. A missing value is a `TODO`.

The app has one light look, so this guide has one light look. It adds no new palette.

| Who reads it | What to use |
|---|---|
| A person who makes a banner, a figure or a card | Colors, Typography, Components |
| A person who changes a generator | `brand/tools/README.md` and `brand/tools/theme_tokens.py` |
| The class diagram tool | The same tokens (`tools/drawio-clases`, issue #28), see Components |

**Checks.** `brand/tools/tests/` holds the checks of this guide and of the generators. Run them from `brand/tools/`: `.venv/bin/python -m unittest discover -s tests -t .`. One check fails when this file holds a hex color that is not a color of `theme.ts`. `profile-assets/gen.py` prints a contrast gate for each text pair it draws, and it writes no file when a gate fails.

**When `theme.ts` changes.** Copy the new values into `brand/tools/theme_tokens.py` and into this file, change the commit above, run the checks, and run the generators again.

## Overview
HexaBlock Suite is a course project: one mobile app with four puzzle games (Hexa Lines, Hexa Fit, Hexa Sort, Hexa Merge) on hexagonal boards, on one generic engine, and one REST API behind it.

The look copies the team prototype, https://prototipo-hexablock.vercel.app/ (`theme.ts`, its first comment): a scene of sky, hills and grass, wood signs, and sun-yellow buttons with a lip below them. Each world of the map has its own tone. Every text is Young Serif.

These documents use this look:

| Document | Generator |
|---|---|
| The org profile banner, the engine figure and the four game cards (`profile/assets/`) | `brand/tools/profile-assets/gen.py` |
| The README banner of `hexablock-app` and `hexablock-api` (`docs/assets/banner-light.svg` in each) | `profile-assets/gen.py --repo` |
| The class diagrams and their PNG views | `tools/drawio-clases` |
| The org avatar (`brand/avatar.svg`, `brand/avatar.png`): a wood hexagon with a sticker «H» on the scene | `brand/tools/avatar-previews/gen.py` |
| The social previews of `hexablock-app` and `hexablock-api` (`brand/social/`): the scene with the logo, its ribbon and a wood sign with the repository name | `avatar-previews/gen.py` |

The generators do not publish the avatar and the social previews. A person uploads them by hand: the avatar in the settings of the organization, and each social preview in the settings of its repository.

## Colors
Each color has its name in `theme.ts`. The scene keeps its colors when the phone is in dark mode, and each text sits on its own panel (`scenery.tsx`).

**Scene** (`palette` in `theme.ts`)

| Token | Hex | Use |
|---|---|---|
| sky | `#9AD0F0` | the sky behind the home screen and the map |
| cloud | `#F6F2EE` | the clouds |
| hill | `#5C7A93` | the hills |
| grass | `#7DBA5A` | the grass |
| grassShade | `#5E9A40` | the band at the foot of the grass, at 35 % opacity |

**Text and panels**

| Token | Hex | Use |
|---|---|---|
| ink | `#2B2522` | every text on a light panel |
| inkMuted | `#6A5D57` | secondary text on a panel or on white |
| panel | `#F6F2EE` | the light panel of a sign; the page of a document |
| white | `#FFFFFF` | surfaces; text on the ribbon and on the darker tiles |
| trim | `#DCD2E0` | the lilac rim of a sign crest, a tray and a side button |
| panelTan | `#DCCBBE` | the header pill inside a sign; the stones of the map path |

**Wood, sun and ribbon**

| Token | Hex | Use |
|---|---|---|
| wood | `#A6786A` | the frame and the posts of a sign |
| woodLight | `#C4917F` | the lip of a side button |
| woodDark | `#7E5649` | the outline and shadow of the logo; the text of a side button |
| sun | `#FDC22E` | the face of the main button; the letters of the logo |
| sunDeep | `#DE9512` | the lip of the main button |
| sunInk | `#5A3100` | the text of the main button |
| ribbon | `#DD5136` | the band of the ribbon |
| ribbonDeep | `#B03A24` | the folded tails of the ribbon |

**Stars, locked levels and the stone board**

| Token | Hex | Use |
|---|---|---|
| starOn | `#FFC93C` | a won star |
| starOff | `#A9A6AD` | a star still to win |
| disabled | `#D8D0CB` | a locked level tile |
| disabledInk | `#5E534D` | the text of a locked level tile |
| stoneTop | `#D8CCBF` | the top face of the stone platform under the board |
| stoneSlot | `#C7B8A9` | the light part of a sunken slot: an empty cell |
| stoneSide | `#A99888` | the thickness of the platform and the rim of each slot |

**Colors with alpha.** They are not hex, so they stay out of the front matter.

| Token | Value | Use |
|---|---|---|
| shade | `rgba(0, 0, 0, 0.22)` | the shade below a stone (`hex-stone.tsx`) |
| glass | `rgba(46, 68, 88, 0.7)` | the counter that floats on the scene |
| scrim | `rgba(43, 37, 34, 0.6)` | the veil behind a prompt over the game screen |
| sheen | `rgba(255, 255, 255, 0.35)` | the light zone at the top of a piece; the shine of a button |

**World tones** (`WORLD_TONES`). Each world of the map has a tone and its light wash. The order is the order of the game registry (`registered-games.ts`). A fifth world takes the first tone again.

| World | Game | Tone | Wash |
|---|---|---|---|
| orange | Hexa Lines | `#F57A2A` | `#FFD9BC` |
| green | Hexa Fit | `#36B587` | `#C9EEDD` |
| pink | Hexa Sort | `#E8708A` | `#F7C3C7` |
| blue | Hexa Merge | `#4C9BE0` | `#CBE4F8` |

**Piece colors** (`pieceColors`). Eight flat colors. Two of them also differ in lightness, not only in hue.

| red | orange | yellow | green | teal | blue | purple | pink |
|---|---|---|---|---|---|---|---|
| `#EF5B5B` | `#F7953A` | `#FFC93C` | `#5CC86F` | `#2EC4B6` | `#4C8DF0` | `#9B6CF0` | `#F06FB0` |

**Merge tiles** (`TILE_TONES`). One face for each doubling, from cream to warm. The tile of 2048, the target, takes the gold of a won star. The number is ink up to 32 and on 2048, and white from 64 to 1024. The ratio is the WCAG 2.x contrast of the number on its face.

| Tile | Face | Number | Ratio |
|---|---|---|---|
| 2 | `#F4EFE9` | ink | 13.21:1 |
| 4 | `#EDE1C9` | ink | 11.66:1 |
| 8 | `#FFD08A` | ink | 10.53:1 |
| 16 | `#FFB061` | ink | 8.37:1 |
| 32 | `#F7854A` | ink | 6.05:1 |
| 64 | `#E2504F` | white | 3.82:1 |
| 128 | `#D94F8F` | white | 3.84:1 |
| 256 | `#A65FE0` | white | 3.94:1 |
| 512 | `#6F62E0` | white | 4.67:1 |
| 1024 | `#3F7FE0` | white | 3.94:1 |
| 2048 | `#FFC93C` | ink | 9.83:1 |

The white numbers on 64, 128, 256 and 1024 pass only the 3:1 floor of large text. A document that shows them sets the number at 24 px or more.

**Text pairs.** Each pair is a component in the front matter. Ratios are WCAG 2.x.

| Text on background | Ratio | Floor |
|---|---|---|
| ink on panel | 13.56:1 | 4.5:1 |
| ink on white | 15.10:1 | 4.5:1 |
| inkMuted on panel | 5.69:1 | 4.5:1 |
| inkMuted on white | 6.33:1 | 4.5:1 |
| sunInk on sun | 6.90:1 | 4.5:1 |
| woodDark on panel | 5.69:1 | 4.5:1 |
| white on ribbonDeep | 6.04:1 | 4.5:1 |
| disabledInk on disabled | 4.89:1 | 4.5:1 |
| white on ribbon | 3.96:1 | 3:1, large text only |
| ink on each wash | 9.77:1 (pink) to 12.05:1 (green) | 4.5:1 |
| inkMuted on each wash | 4.10:1 (pink) to 5.05:1 (green) | 4.5:1: fails on the pink wash |

**A tone is a line or a fill, never small text.** Each tone measures 1.91:1 (pink) to 2.26:1 (blue) on its wash, and 2.32:1 to 2.67:1 on the panel.

## Typography
**One face: Young Serif** (`FONT_FAMILY` and `display` in `theme.ts`). It has one weight, 400, and no italic. No style asks for bold or italic, because the system would fake them.

**One exception: the long text of the docs site.** The pages of `/docs` (`tools/docs-site`) set their paragraphs, lists, table cells, quotes, short descriptions and search snippets in Source Sans 3 (variable, SIL Open Font License 1.1). Those pages are long, and their bold and italic carry meaning that Young Serif cannot draw. The headings, the brand, the navigation, the table headers, the buttons and the diagrams of the site stay in Young Serif 400, and code stays in a mono face. No other document takes this exception.

- **Lining figures.** Every text takes `lining-nums`. Without them the face draws old-style figures that rise and drop from the line, so «8192» looks like another face.
- **Tabular figures.** A number that changes in place, as a score, also takes `tabular-nums`, so it does not shake.
- **Line height.** `lineFor(size)` = ceil(size × 1.412): the ascent and the descent of the face, 1046 and 366 units of its 1000. A shorter line cuts the top of the figures on iOS and on the web.
- **File and license.** `assets/fonts/YoungSerif-Regular.ttf` of the app, from google/fonts (`ofl/youngserif/`), under the SIL Open Font License 1.1. `brand/tools/fetch_fonts.py` downloads the same bytes and checks their SHA-256.
- **SVG text.** A README shows an SVG as an image, and an image cannot load a web font. So the generators draw each text as an outline (`brand/tools/textpath.py`).

**Sizes in the app**

| Role | Size | Source |
|---|---|---|
| Sign title, on an arch | 34 px; 26 px for a title longer than 11 characters | `signboard.tsx` |
| Main button | 22 px capitals, button 52 px high | `wood.tsx` |
| Small side button | 16 px capitals, touch area 44 px | `wood.tsx` |
| Ribbon label | 20 px, white | `ribbon.tsx` |
| Logo | the logo width ÷ 5.4 | `logo.tsx` |

**Sizes in the documents**

| Role | Size |
|---|---|
| Banner logo «HexaBlock» | 100 px |
| Banner ribbon label | 26 px: large text, so white on ribbon passes 3:1 |
| Banner sign | 30 px for two lines, 38 px for one line |
| Engine figure | 26 px for «Generic engine», 24 px for a game name, 18 px for the other lines |

TODO: a type scale for running text. `theme.ts` sets the face, not a scale.

## Layout
**Spacing** (`space` in `theme.ts`): 4, 8, 12, 16, 24, 32 and 48 px (xs to xxxl).

**Content column.** The content of a screen is at most 560 px wide (`CONTENT_WIDTH`) and centered. On a phone it fills the screen. The scenery still fills the window.

**Document sizes**

| Document | Size |
|---|---|
| Profile and README banner | 1280 × 320 |
| Engine figure | 960 × 600 |
| Game card | 120 × 120, shown at 56 px in the profile README |

**Banner layout.** The scene fills the banner. The logo and its ribbon sit on the left, centered on x = 360. A wood sign on two posts sits on the right, from x = 790 to x = 1220, and holds the tagline or the role of the repository. Four stones in the world tones sit on the grass under the sign. The gates keep 24 px or more between the logo and the sign, and 24 px or more on each side of a sign line.

## Elevation & Depth
Depth comes from a lip and a soft shadow, as in the prototype.

- **Lip** (`lip`): 3, 6 or 9 px below a button, a sign or a stone. A pressed button sinks by its lip, and its bounds do not change (`wood.tsx`).
- **Shade:** a stone sits on a copy of its shape in shade, one lip below (`hex-stone.tsx`).
- **Shadow** (`shadow`): sign `0 18px 28px rgba(0, 0, 0, 0.18)`; soft `0 8px 14px rgba(0, 0, 0, 0.14)`.
- **Sheen:** the light zone at the top of a piece and the shine of a button.

## Shapes
- **Radius** (`radius`): sm 8 px, md 14 px, lg 22 px, pill 999 px. The ribbon band has a 4 px radius (`ribbon.tsx`).
- **Hexagon:** flat-top (`Hexagon` in `hex-stone.tsx`). A stone has a light inner face 0.56 of its size.
- **Sign crest:** half a hexagon on top of a sign, in wood, trim and panel (`signboard.tsx`).
- **Ribbon:** a band with two folded tails, each cut in a notch on its outer end (`ribbon.tsx`).

## Components
- **Logo** (`logo.tsx`): «HexaBlock» in sun-yellow Young Serif, a woodDark outline 0.16 of the size wide with round joins, and a solid woodDark shadow 0.08 of the size below. A red ribbon «SUITE» sits under it, turned −3 degrees.
- **Ribbon** (`ribbon.tsx`): a ribbon band with white text and two ribbonDeep tails. The README banners of the repositories write «APP» or «API» on it.
- **Wood sign** (`wood.tsx`): a wood frame with a lip, and a panel inside it that carries the text in ink. The panel keeps the contrast of the text on any part of the scene. The posts of a sign are wood, 14 px wide (`signboard.tsx`).
- **Signboard** (`signboard.tsx`): a wood sign with a crest and an arched title. It enters with a fall and the bounce curve. With reduced motion it shows at once.
- **Buttons** (`wood.tsx`): the main button is a sun face over a sunDeep lip with sunInk text. The side button is a panel face over a woodLight lip, with woodDark text and a trim border.
- **Hex stone** (`hex-stone.tsx`): a stone in a world tone, its wash as the inner face, and the shade below.
- **Board** (`stone-platform.tsx`, `cell-outline.tsx`): a stone platform with a stoneTop face and a stoneSide thickness. An empty cell is a slot in stoneSlot with a stoneSide rim. Pieces take the piece colors, and Merge tiles take the tile faces.
- **Engine figure** (`profile/assets/engine-light.svg`): the page is the panel and the empty cells are stoneTop. The engine is a sun stone over a sunDeep lip with sunInk text. Each game cell is the wash of its world over a lip in its tone, with ink text.
- **Game card** (`profile/assets/game-*.svg`): a hexagon in the wash of its world with a 5 px line in its tone, and the pieces of the game inside. Empty cells are stoneSlot.
- **Class diagrams** (`tools/drawio-clases`, issue #28): the tool takes the same tokens, except for the four layers. The layers follow the convention of the course: Domain yellow, Application purple, Adapters blue, Infrastructure dark blue. `tools/drawio-clases/README.md` («Colors») holds their values. Text in a layer is ink or a mix of ink and the fill. The canvas is the panel, the surfaces are white, and the focal mark is ribbonDeep with white text.
- **README badges** (`profile/README.md`): shields.io draws white text, so the label is ink (15.10:1) and the message is woodDark (6.34:1).

**Motion** (`duration` and `curve` in `theme.ts`)

| Token | Value |
|---|---|
| tap | 90 ms |
| fast | 160 ms |
| base | 280 ms |
| sign | 560 ms |
| slow | 900 ms |
| bounce | cubic-bezier(0.34, 1.56, 0.64, 1): what enters bounces |
| out | cubic-bezier(0.22, 1, 0.36, 1) |
| in | cubic-bezier(0.55, 0, 1, 0.45): what leaves speeds up |

## Do's and Don'ts
- Do take every color from `theme.ts`. Don't add a color, a tint or a mix that `theme.ts` does not hold. A document may lay a token with alpha, such as shade, over another token.
- Do keep one light look. Don't make a dark set: the app has none, and no reader need keeps one.
- Do set every text in Young Serif 400 with lining figures. Don't ask for bold or italic. The one exception is the long text of the docs site, in Source Sans 3 (see Typography).
- Do keep text at 4.5:1 or more. Text of 24 px and more may go to 3:1.
- Do use a tone as a line or a fill. Don't set small text in a tone: no tone reaches 3:1 on its wash.
- Don't set inkMuted on the pink wash: it measures 4.10:1. Use ink there.
- Don't set white text on the ribbon under 24 px: it measures 3.96:1.
- Do put each text in the scene on its own panel or sign. Don't set ink straight on the grass or the hills.

## Iconography
- **Set** (`icon-button.tsx`): the app draws its own icons on a 24-unit box with a rounded stroke 2.6 wide, in the color of the button that holds them. Some icons, as the star and the lock, also have a filled shape under the stroke.
- An icon never stands alone: it sits in a button whose accessible name comes from the text catalog.
- **Game icons:** the four game cards in `profile/assets/` (see Components).
- TODO: a logo file in this look. The app draws its logo as text (see Components).

## Voice
The tone words and the banned words are the owner's picks on the components board of the earlier look. They do not depend on the look, so they stay.

**Tone words:** Preciso / Precise, Vivo / Lively, Claro / Clear.

**Banned words**, in Spanish or English copy:

| Spanish | English |
|---|---|
| solución | solution |
| optimizar | optimize |
| ¡súper! | super! |
| ¡yupi! | yay! |
| amiguito | buddy |

Lines the brand already uses (`profile/README.md` and `profile/assets/`):
- «Four hex puzzle games on one generic engine»
- «one board», «one rules contract», «one turn cycle»
