"""Generate the profile assets of Hexablock-Suite/.github in the look of the app.

The script writes six SVG files into profile/assets/:
- the banner (banner-light.svg): the scene of the app with the sticker logo, its ribbon and a wood sign;
- the engine figure (engine-light.svg);
- the four game cards (game-lines, game-fit, game-sort, game-merge).

The app has one light look, so each asset has one version. The file names keep the suffix
-light, so the README image paths stay the same.
Every color is a color of theme.ts in hexablock-app, from theme_tokens.py (brand/DESIGN.md, Colors).
The face is Young Serif, the one face of the app. The banner copies the Logo, Ribbon and
WoodSign of the app (logo.tsx, ribbon.tsx, wood.tsx at commit 4b4ad8b0).
The engine figure and the game cards keep the geometry of the earlier files.
Every piece of text is an SVG path from the shared helper textpath.py.

Usage: python profile-assets/gen.py [--root <dir>] [--repo <name>]
Run it from brand/tools/ with a Python that has the packages in requirements.txt.
By default the files go to profile/assets/ of this repository.
With --root, they go to <dir>/profile/assets/ instead.
With --repo, the script writes only the banner of that repository README into <dir>/docs/assets/.
--repo needs --root, the checkout of that repository.
The script prints every contrast and layout gate. It writes no file when a gate fails.
"""
import argparse
import math
import sys
from pathlib import Path
from xml.sax.saxutils import escape

TOOLS = Path(__file__).resolve().parent.parent  # brand/tools/
sys.path.insert(0, str(TOOLS))
from textpath import text_path, text_width  # noqa: E402
from theme_tokens import PALETTE as P, PIECES, TILES, WORLDS  # noqa: E402

REPO = TOOLS.parent.parent  # the repository root, two levels above brand/tools/
SQ3 = math.sqrt(3)
FACE = ('Young Serif', 400)  # the one face of the app, in its one weight
LIP_MD = 6  # lip.md in theme.ts: the lip below a sign or a stone
RADIUS_SM, RADIUS_MD = 8, 14  # radius.sm and radius.md in theme.ts

# ---------- WCAG 2.x contrast ----------


def rgb(c):
    c = c.lstrip('#')
    return tuple(int(c[i:i + 2], 16) / 255 for i in (0, 2, 4))


def lin(v):
    return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4


def lum(c):
    r, g, b = (lin(v) for v in rgb(c))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def cr(a, b):
    la, lb = lum(a), lum(b)
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)


TEXT_MIN = 4.5
LARGE_MIN = 3.0
CHECKS = []  # (label, value, minimum)


def gate(label, value, minimum):
    CHECKS.append((label, value, minimum))


def text_gate(label, fg, bg, px):
    """WCAG large text: 24 px and up may go to 3:1. Young Serif has no bold."""
    gate(f'{label} ({px:g} px)', cr(fg, bg), LARGE_MIN if px >= 24 else TEXT_MIN)


# ---------- Shapes ----------


def num(v):
    """One decimal, without a trailing .0."""
    s = f'{v:.1f}'
    s = s[:-2] if s.endswith('.0') else s
    return '0' if s == '-0' else s


def flat_hex(cx, cy, r):
    """Flat-top hexagon: the hexagon of the app (Hexagon in hex-stone.tsx)."""
    return ' '.join(f'{num(cx + r * math.cos(math.radians(60 * k)))},{num(cy + r * math.sin(math.radians(60 * k)))}'
                    for k in range(6))


def polygon(points, fill, extra=''):
    return f'<polygon points="{points}" fill="{fill}"{extra}/>'


def rect(x, y, w, h, fill, rx=0, extra=''):
    corner = f' rx="{num(rx)}"' if rx else ''
    return f'<rect x="{num(x)}" y="{num(y)}" width="{num(w)}" height="{num(h)}"{corner} fill="{fill}"{extra}/>'


def text(s, size, x, y, fill, anchor='start', extra=''):
    d, _ = text_path(s, *FACE, size, x, y, anchor=anchor)
    return f'<path d="{d}" fill="{fill}"{extra}/>'


def width(s, size):
    return text_width(s, *FACE, size)


def svg_open(w, h, label):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" '
            f'role="img" aria-label="{escape(label)}">\n<title>{escape(label)}</title>\n')


# ---------- Banner ----------

BANNER_LABEL = 'HexaBlock Suite: four hex puzzle games on one generic engine'
TAGLINE = ('Four hex puzzle games', 'on one generic engine')
# The repository READMEs use the same banner. The ribbon names the repository part.
# The sign holds the role before the colon in profile/README.md (the Repositories table).
# The label quotes the full description of the same line.
REPO_BANNERS = {
    'hexablock-app': ('APP', ('Mobile client',),
                      'HexaBlock App. Mobile client: the four games on one generic engine.'),
    'hexablock-api': ('API', ('REST backend',),
                      'HexaBlock API. REST backend: users, progress, leaderboards and level definitions, '
                      'with Drizzle and OpenAPI docs.'),
}
REPO_ASSETS = Path('docs') / 'assets'  # the banner folder inside a repository checkout
BANNER_W, BANNER_H = 1280, 320
INSET = 24  # the least room between two parts of the banner, and inside the sign panel

# The sticker logo (logo.tsx): sun-yellow letters, a woodDark outline 0.16 of the size wide,
# and a solid woodDark shadow 0.08 of the size below.
LOGO = dict(size=100, cx=360, base=150)
# The ribbon (ribbon.tsx): a band with white text and two folded tails in ribbonDeep.
# The app sets the text at 20 points. The banner sets it at 26 px, so it is large text.
RIBBON = dict(cx=360, top=172, band=44, tail=30, pad=24, size=26, turn=-3)
# The wood sign (wood.tsx): a wood frame with a lip and a panel inside it, on two posts.
# A sign with one line sets it larger (one_size).
SIGN = dict(x=790, y=64, w=430, h=124, frame=8, size=30, one_size=38, post=14)
STONES = [(910, 284), (970, 276), (1030, 284), (1090, 276)]  # stones in the four world tones, under the sign


def scenery():
    """Sky, clouds, hills and grass (scenery.tsx)."""
    return ''.join([
        rect(0, 0, BANNER_W, BANNER_H, P['sky']),
        rect(96, 34, 120, 26, P['cloud'], rx=13), rect(640, 30, 76, 22, P['cloud'], rx=11),
        rect(1110, 34, 92, 22, P['cloud'], rx=11),
        f'<ellipse cx="250" cy="330" rx="540" ry="110" fill="{P["hill"]}"/>',
        f'<ellipse cx="1080" cy="334" rx="560" ry="92" fill="{P["hill"]}"/>',
        f'<ellipse cx="640" cy="580" rx="1100" ry="316" fill="{P["grass"]}"/>',
        rect(0, 282, BANNER_W, 38, P['grassShade'], extra=' fill-opacity="0.35"'),
    ])


def stone(cx, cy, size, world):
    """A hex stone (hex-stone.tsx): the shade below, the stone in its tone and a light inner face."""
    w = WORLDS[world]
    r = size / 2
    return (polygon(flat_hex(cx, cy + LIP_MD, r), P['shade']) + polygon(flat_hex(cx, cy, r), w['tone'])
            + polygon(flat_hex(cx, cy - r * 0.06, r * 0.56), w['wash']))


def logo():
    k = LOGO
    d, w = text_path('HexaBlock', *FACE, k['size'], k['cx'], k['base'], anchor='middle')
    stroke = (f' stroke="{P["woodDark"]}" stroke-width="{num(k["size"] * 0.16)}" '
              f'stroke-linejoin="round"')
    return (f'<defs><path id="logo" d="{d}"/></defs>'
            f'<use href="#logo" y="{num(k["size"] * 0.08)}" fill="{P["woodDark"]}"{stroke}/>'
            f'<use href="#logo" fill="{P["woodDark"]}"{stroke}/>'
            f'<use href="#logo" fill="{P["sun"]}"/>'), w


def ribbon(label):
    k = RIBBON
    band_w = width(label, k['size']) + 2 * k['pad']
    x0, y0, t = k['cx'] - band_w / 2, k['top'], k['tail']
    b = k['band']
    left = f'{num(x0 - t + 10)},{num(y0 + 10)} {num(x0 + 10)},{num(y0 + 10)} {num(x0 + 10)},{num(y0 + 10 + b)} ' \
           f'{num(x0 - t + 10)},{num(y0 + 10 + b)} {num(x0 - t + 10 + t * 0.34)},{num(y0 + 10 + b / 2)}'
    right = f'{num(x0 + band_w - 10)},{num(y0 + 10)} {num(x0 + band_w - 10 + t)},{num(y0 + 10)} ' \
            f'{num(x0 + band_w - 10 + t * 0.66)},{num(y0 + 10 + b / 2)} {num(x0 + band_w - 10 + t)},{num(y0 + 10 + b)} ' \
            f'{num(x0 + band_w - 10)},{num(y0 + 10 + b)}'
    base = y0 + b / 2 + k['size'] * 0.36
    return (f'<g transform="rotate({k["turn"]} {k["cx"]} {num(y0 + b / 2)})">'
            + polygon(left, P['ribbonDeep']) + polygon(right, P['ribbonDeep'])
            + rect(x0, y0, band_w, b, P['ribbon'], rx=4)
            + text(label, k['size'], k['cx'], base, P['white'], anchor='middle') + '</g>'), band_w


def sign_size(lines):
    return SIGN['one_size'] if len(lines) == 1 else SIGN['size']


def sign(lines):
    k = SIGN
    x, y, w, h, f = k['x'], k['y'], k['w'], k['h'], k['frame']
    # The posts of a sign are wood, 14 px wide (the post style in signboard.tsx).
    posts = ''.join(rect(px - k['post'] / 2, y + h, k['post'], 300 - y - h, P['wood'])
                    for px in (x + 60, x + w - 60))
    parts = [posts, rect(x, y + LIP_MD, w, h, P['woodDark'], rx=RADIUS_MD), rect(x, y, w, h, P['wood'], rx=RADIUS_MD),
             rect(x + f, y + f, w - 2 * f, h - 2 * f, P['panel'], rx=RADIUS_SM)]
    # lineFor() in theme.ts: a line of Young Serif is 1.412 times the size. The ascent is 1.046 of it.
    size = sign_size(lines)
    line = math.ceil(size * 1.412)
    first = y + f + (h - 2 * f - line * len(lines)) / 2 + size * 1.046
    for i, s in enumerate(lines):
        parts.append(text(s, size, x + w / 2, round(first + i * line, 1), P['ink'], anchor='middle'))
    return ''.join(parts)


def banner(second='SUITE', lines=TAGLINE, label=BANNER_LABEL):
    logo_svg, _ = logo()
    ribbon_svg, _ = ribbon(second)
    stones = ''.join(stone(x, y, 52, world) for (x, y), world in zip(STONES, WORLDS))
    return (svg_open(BANNER_W, BANNER_H, label) + scenery() + '\n' + stones + '\n' + sign(lines) + '\n'
            + logo_svg + '\n' + ribbon_svg + '\n</svg>\n')


def banner_gates(second='SUITE', lines=TAGLINE, where='banner'):
    k = LOGO
    text_gate(f'{where}: title sun on its woodDark outline', P['sun'], P['woodDark'], k['size'])
    text_gate(f'{where}: title outline woodDark on sky', P['woodDark'], P['sky'], k['size'])
    text_gate(f'{where}: ribbon {second} white on ribbon', P['white'], P['ribbon'], RIBBON['size'])
    # The sign text is large, but the gate holds it to the normal-text floor.
    gate(f'{where}: sign text ink on panel ({sign_size(lines)} px, held to the text floor)', cr(P['ink'], P['panel']),
         TEXT_MIN)
    _, logo_w = logo()
    logo_end = k['cx'] + logo_w / 2 + k['size'] * 0.08
    room = SIGN['x'] - logo_end
    print(f'{where}: the title ends at x = {logo_end:.1f}; the sign starts at x = {SIGN["x"]}; room {room:.1f} px')
    gate(f'{where}: room between the title and the sign, minus {INSET} px (must be >= 0)', room - INSET, 0)
    inner = SIGN['w'] - 2 * SIGN['frame'] - 2 * INSET
    for s in lines:
        gate(f'{where}: sign line "{s}" fits the panel with {INSET} px each side (room, must be >= 0)',
             inner - width(s, sign_size(lines)), 0)


# ---------- Game cells: engine figure and game cards ----------
# The geometry is the geometry of the earlier files. Each game takes the tone of its world on the
# map of the app (the order of the registry: Lines, Fit, Sort, Merge), and its pieces take the
# piece colors. An empty cell is a sunken slot (stoneSlot).

GAME_WORLD = {'Hexa Lines': 'orange', 'Hexa Fit': 'green', 'Hexa Sort': 'pink', 'Hexa Merge': 'blue'}
SMALL_R, SMALL_STEP = 13, 15  # small cells of the Lines and Fit groups
SMALL = [(0, 0), (0, -2), (0, 2), (1, -1), (1, 1), (-1, -1), (-1, 1)]  # (column, half row)
LINES_FILL = ['blue', 'blue', 'blue', None, None, None, None]  # a full line of three
FIT_FILL = ['purple', 'purple', 'orange', 'purple', None, 'orange', 'orange']  # two pieces and one empty cell
SORT_LAYERS = [(26, 'teal'), (13, 'teal'), (0, 'purple'), (-13, 'purple')]  # bottom to top
# Two tiles of 8 merge into one tile of 16. The faces and the number colors are TILE_TONES of theme.ts.
TILE = {n: (face, ink) for n, face, ink in TILES}
MERGE_TILES = [(-21.5, -22.7, 15, 8, 19, -15.7), (-21.5, 6.7, 15, 8, 19, 13.7),
               (19.8, 17.1, 24, 16, 26, 26.4)]  # cx, cy, r, value, size, baseline


def small_cells(fills):
    out = []
    for (c, hr), f in zip(SMALL, fills):
        cx = c * 1.5 * SMALL_STEP
        cy = hr * SQ3 * SMALL_STEP / 2
        out.append(polygon(flat_hex(cx, cy, SMALL_R), P['stoneSlot'] if f is None else PIECES[f]))
    return ''.join(out)


def sort_layer(cy, fill):
    """One tile of the stack: a side band under the shade, then the top face."""
    band = (f'34,{num(cy)} 17,{num(cy + 14.7)} -17,{num(cy + 14.7)} -34,{num(cy)} -34,{num(cy + 9)} '
            f'-17,{num(cy + 23.7)} 17,{num(cy + 23.7)} 34,{num(cy + 9)}')
    top = f'34,{num(cy)} 17,{num(cy + 14.7)} -17,{num(cy + 14.7)} -34,{num(cy)} -17,{num(cy - 14.7)} 17,{num(cy - 14.7)}'
    return polygon(band, fill) + polygon(band, P['shade']) + polygon(top, fill)


def merge_tiles():
    out = []
    for cx, cy, r, value, size, base in MERGE_TILES:
        face, ink = TILE[value]
        out.append(polygon(flat_hex(cx, cy, r), face))
        out.append(text(str(value), size, cx, base, ink, anchor='middle'))
    return ''.join(out)


def game_group(game):
    if game == 'Hexa Lines':
        return small_cells(LINES_FILL)
    if game == 'Hexa Fit':
        return small_cells(FIT_FILL)
    if game == 'Hexa Sort':
        return ''.join(sort_layer(cy, PIECES[c]) for cy, c in SORT_LAYERS)
    return merge_tiles()


def merge_gates(where, scale):
    for _, _, _, value, size, _ in MERGE_TILES:
        face, ink = TILE[value]
        text_gate(f'{where}: number {value} on its tile', ink, face, round(size * scale, 2))


# ---------- Engine figure ----------

ENGINE_LABEL = ('Conceptual view: one generic engine at the center, with Hexa Lines, Hexa Fit, '
                'Hexa Sort and Hexa Merge on the cells around it')
ENGINE_W, ENGINE_H = 960, 600
CELL_R, CELL_STEP = 121, 128
GAMES = {(-1, -0.5): ('Hexa Sort', 'Cell: a tile stack'), (-1, 0.5): ('Hexa Merge', 'Cell: a power of 2'),
         (1, -0.5): ('Hexa Lines', 'Cell: a color'), (1, 0.5): ('Hexa Fit', 'Cell: a piece id')}
ENGINE_LINES = [('Generic engine', 26, 274), ('one board', 18, 306), ('one rules contract', 18, 331),
                ('one turn cycle', 18, 356)]


def engine_cells():
    """Columns -2 to 2; odd columns shift half a row. The order: column by column, top to bottom."""
    for c in range(-2, 3):
        rows = [-1, 0, 1] if c % 2 == 0 else [-1.5, -0.5, 0.5, 1.5]
        for row in rows:
            yield c, row, 480 + 1.5 * CELL_STEP * c, 300 + SQ3 * CELL_STEP * row


def engine():
    """The page is the panel. Empty cells are the stone top. The engine is a sun-yellow stone
    over its sunDeep lip, with sunInk type: the main button of the app (wood.tsx). Each game cell
    is the wash of its world over a lip in its tone, with ink type."""
    out = [svg_open(ENGINE_W, ENGINE_H, ENGINE_LABEL), rect(0, 0, ENGINE_W, ENGINE_H, P['panel']) + '\n']
    for c, row, x, y in engine_cells():
        if (c, row) == (0, 0):
            out.append(polygon(flat_hex(x, y + LIP_MD, CELL_R), P['sunDeep']) + polygon(flat_hex(x, y, CELL_R), P['sun']))
            for s, size, base in ENGINE_LINES:
                out.append(text(s, size, 480, base, P['sunInk'], anchor='middle'))
        elif (c, row) in GAMES:
            game, desc = GAMES[(c, row)]
            w = WORLDS[GAME_WORLD[game]]
            out.append(polygon(flat_hex(x, y + LIP_MD, CELL_R), w['tone']) + polygon(flat_hex(x, y, CELL_R), w['wash']))
            out.append(f'<g transform="translate({num(x)} {num(y - 38)}) scale(0.92)">{game_group(game)}</g>')
            out.append(text(game, 24, x, round(y + 30, 1), P['ink'], anchor='middle'))
            out.append(text(desc, 18, x, round(y + 60, 1), P['ink'], anchor='middle'))
        else:
            out.append(polygon(flat_hex(x, y, CELL_R), P['stoneTop']))
        out.append('\n')
    out.append('</svg>\n')
    return ''.join(out)


def engine_gates():
    for s, size, _ in ENGINE_LINES:
        text_gate(f'engine: "{s}" sunInk on sun', P['sunInk'], P['sun'], size)
    for game, _ in GAMES.values():
        wash = WORLDS[GAME_WORLD[game]]['wash']
        text_gate(f'engine: {game} name ink on its wash', P['ink'], wash, 24)
        text_gate(f'engine: {game} cell line ink on its wash', P['ink'], wash, 18)
    merge_gates('engine', 0.92)


# ---------- Game cards ----------
# One 120 x 120 badge per game: the wash of its world with a line in its tone, the pieces inside.

CARDS = {'lines': 'Hexa Lines', 'fit': 'Hexa Fit', 'sort': 'Hexa Sort', 'merge': 'Hexa Merge'}


def card(game):
    w = WORLDS[GAME_WORLD[game]]
    badge = polygon(flat_hex(60, 60, 55), w['wash'], f' stroke="{w["tone"]}" stroke-width="5" stroke-linejoin="round"')
    return (svg_open(120, 120, f'{game} icon') + badge
            + f'<g transform="translate(60 60)">{game_group(game)}</g>\n</svg>\n')


# ---------- README badges ----------
# shields.io draws white text on the label color and on the message color.

BADGE_MESSAGE = ('7E5649', 'woodDark')
BADGE_LABEL = ('2B2522', 'ink')


def badge_gates():
    for hexv, token in (BADGE_MESSAGE, BADGE_LABEL):
        gate(f'README badge: white text on #{hexv} ({token})', cr(P['white'], '#' + hexv), TEXT_MIN)


def main():
    parser = argparse.ArgumentParser(description='Write the profile assets as SVG.')
    parser.add_argument('--root', type=Path,
                        help='write to <root>/profile/assets/ (default: this repository)')
    parser.add_argument('--repo', choices=sorted(REPO_BANNERS),
                        help='write only the README banner of this repository, to <root>/docs/assets/')
    args = parser.parse_args()
    if args.repo:
        if args.root is None:
            parser.error('--repo needs --root <dir>, the checkout of that repository')
        assets = args.root / REPO_ASSETS
        second, lines, label = REPO_BANNERS[args.repo]
        banner_gates(second, lines, f'banner {args.repo}')
        files = {'banner-light.svg': banner(second, lines, label)}
    else:
        assets = (args.root or REPO) / 'profile' / 'assets'
        banner_gates()
        engine_gates()
        files = {'banner-light.svg': banner(), 'engine-light.svg': engine()}
        for key, game in CARDS.items():
            files[f'game-{key}.svg'] = card(game)
        merge_gates('card', 1.0)
        badge_gates()
    failed = [c for c in CHECKS if c[1] < c[2]]
    for label, value, minimum in CHECKS:
        print(f'{"PASS" if value >= minimum else "FAIL"}  {label}: {value:.2f} (minimum {minimum:g})')
    if failed:
        print(f'{len(failed)} gate(s) failed; no file written.')
        return 1
    for name, content in files.items():
        if '<text' in content:
            print(f'{name} still holds a <text> element; no file written.')
            return 1
    assets.mkdir(parents=True, exist_ok=True)
    for name, content in files.items():
        (assets / name).write_text(content, encoding='utf-8')
        print(f'wrote {name}: {len(content.encode("utf-8"))} bytes')
    return 0


if __name__ == '__main__':
    sys.exit(main())
