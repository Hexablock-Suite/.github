#!/usr/bin/env python3
"""Build the HexaBlock avatar and the two social previews as SVG, in the look of the app.

Usage: python avatar-previews/gen.py [--root <dir>] <preview dir>

Run it from brand/tools/ with a Python that has the packages in requirements.txt.
By default the SVG files go to brand/ of this repository.
With --root, they go to <dir>/brand/ instead.

The look is the look of the app (brand/DESIGN.md): one light look, one face.
Every color is a color of theme.ts in hexablock-app, from theme_tokens.py.
The face is Young Serif. Every piece of text is an SVG path from textpath.py.
The script takes its motifs from profile-assets/gen.py: the scene, the sticker logo,
the ribbon, the wood sign and the hex stones. So the previews are in the family of the
README banners.

- The avatar is a sign crest (signboard.tsx): a flat-top hexagon in wood, trim and panel.
  It holds a sticker «H» in the style of the logo (logo.tsx). It sits on the scene.
- Each social preview is the scene with the logo, its ribbon («APP» or «API»),
  and a wood sign that holds the repository name and its description.

The script writes the SVG files to the brand dir and copies them, with an HTML
wrapper each, to the preview dir. Snap Chromium renders the wrappers (render.sh).
The script prints every contrast and layout gate. It writes no file when a gate fails.
"""

import argparse
import importlib.util
import math
import re
import sys
from html import escape
from pathlib import Path

TOOLS = Path(__file__).resolve().parent.parent  # brand/tools/
sys.path.insert(0, str(TOOLS))
from textpath import text_path, text_width  # noqa: E402
from theme_tokens import PALETTE as P, WORLDS  # noqa: E402

REPO = TOOLS.parent.parent  # the repository root, two levels above brand/tools/


def load_profile_assets():
    """Load profile-assets/gen.py as a module. Its folder name has a hyphen, so a plain import fails."""
    spec = importlib.util.spec_from_file_location('profile_assets_gen', TOOLS / 'profile-assets' / 'gen.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


PA = load_profile_assets()
cr, num, flat_hex, polygon, rect = PA.cr, PA.num, PA.flat_hex, PA.polygon, PA.rect
FACE = PA.FACE  # Young Serif 400, the one face of the app
TEXT_MIN, LARGE_MIN = PA.TEXT_MIN, PA.LARGE_MIN
GRAPHIC_MIN = 3.0  # WCAG 2.x non-text contrast
SQ3 = math.sqrt(3)

# ---------- Gates ----------

CHECKS = []  # (label, value, minimum)


def gate(label, value, minimum):
    CHECKS.append((label, value, minimum))


def text_gate(label, fg, bg, px):
    """WCAG large text: 24 px and up may go to 3:1. Young Serif has no bold."""
    gate(f'{label} ({px:g} px)', cr(fg, bg), LARGE_MIN if px >= 24 else TEXT_MIN)


def path_bbox(d):
    """Bounding box of a path from textpath.py. Control points count, so the box is a little large.

    SVGPathPen writes absolute commands only: M, L, Q, C, H, V and Z.
    H carries one x value and V carries one y value. The other commands carry x, y pairs.
    """
    xs, ys = [], []
    x = y = 0.0
    for cmd, args in re.findall(r'([MLQCHVZ])([^MLQCHVZ]*)', d):
        nums = [float(v) for v in re.findall(r'-?\d+(?:\.\d+)?(?:e-?\d+)?', args)]
        if cmd == 'H':
            for x in nums:
                xs.append(x)
                ys.append(y)
        elif cmd == 'V':
            for y in nums:
                xs.append(x)
                ys.append(y)
        elif cmd != 'Z':
            for x, y in zip(nums[0::2], nums[1::2]):
                xs.append(x)
                ys.append(y)
    return min(xs), min(ys), max(xs), max(ys)


def cap_height(size):
    """Height of a capital H of Young Serif at size px, measured from its outline."""
    d, _ = text_path('H', *FACE, size, 0, 0)
    _, y0, _, y1 = path_bbox(d)
    return y1 - y0


def sticker(d, size, ident):
    """The sticker style of the logo (logo.tsx): sun-yellow letters, a woodDark outline
    0.16 of the size wide with round joins, and a solid woodDark shadow 0.08 of the size below."""
    stroke = (f' stroke="{P["woodDark"]}" stroke-width="{num(size * 0.16)}" '
              f'stroke-linejoin="round"')
    return (f'<defs><path id="{ident}" d="{d}"/></defs>'
            f'<use href="#{ident}" y="{num(size * 0.08)}" fill="{P["woodDark"]}"{stroke}/>'
            f'<use href="#{ident}" fill="{P["woodDark"]}"{stroke}/>'
            f'<use href="#{ident}" fill="{P["sun"]}"/>')


def inside_flat_hex(x, y, cx, cy, r):
    """Room in px from the point to the nearest edge of a flat-top hexagon. Negative is outside."""
    dx, dy = abs(x - cx), abs(y - cy)
    half_h = r * SQ3 / 2
    return min(half_h - dy, (SQ3 * (r - dx) - dy) / 2)


# ---------- Avatar ----------

AVATAR = 1024
AVATAR_LABEL = 'HexaBlock Suite: a sun-yellow H on a wood hexagon over the sky and the grass'
# The crest of a sign (signboard.tsx): a flat-top hexagon in wood, a trim rim and a panel face.
# The crest sits on a woodDark lip, as a sign sits on its lip (wood.tsx).
CREST = dict(cx=512, cy=480, r=440, lip=28, frame=40, trim=14)
# The sticker «H». The size keeps the letter inside the panel with INSET px of room.
LETTER = dict(text='H', size=430)
INSET = 24


def avatar_scene():
    """Sky, two hills and the grass (scenery.tsx), on the square of the avatar."""
    return ''.join([
        rect(0, 0, AVATAR, AVATAR, P['sky']),
        f'<ellipse cx="150" cy="980" rx="460" ry="190" fill="{P["hill"]}"/>',
        f'<ellipse cx="900" cy="990" rx="440" ry="170" fill="{P["hill"]}"/>',
        f'<ellipse cx="512" cy="1480" rx="1060" ry="560" fill="{P["grass"]}"/>',
        rect(0, 974, AVATAR, 50, P['grassShade'], extra=' fill-opacity="0.35"'),
    ])


def avatar_svg():
    k = CREST
    cx, cy, r = k['cx'], k['cy'], k['r']
    trim_r = r - k['frame']
    panel_r = trim_r - k['trim']
    size = LETTER['size']
    base = cy + cap_height(size) / 2
    d, _ = text_path(LETTER['text'], *FACE, size, cx, base, anchor='middle')

    # Contrast gates. The lip and the outline draw the edges that read at 40 px.
    gate('avatar: crest lip woodDark on sky', cr(P['woodDark'], P['sky']), GRAPHIC_MIN)
    gate('avatar: letter outline woodDark on panel', cr(P['woodDark'], P['panel']), GRAPHIC_MIN)
    text_gate('avatar: letter sun on its woodDark outline', P['sun'], P['woodDark'], size)
    # Layout gate: the letter with its outline and its shadow stays in the panel, with INSET px of room.
    x0, y0, x1, y1 = path_bbox(d)
    half = size * 0.16 / 2
    x0, y0, x1, y1 = x0 - half, y0 - half, x1 + half, y1 + half + size * 0.08
    room = min(inside_flat_hex(x, y, cx, cy, panel_r) for x in (x0, x1) for y in (y0, y1))
    gate(f'avatar: the letter keeps {INSET} px from the panel edge (room minus {INSET}, must be >= 0)',
         room - INSET, 0)

    out = [
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {AVATAR} {AVATAR}" width="{AVATAR}" '
        f'height="{AVATAR}" role="img" aria-label="{escape(AVATAR_LABEL)}">',
        f'<title>{escape(AVATAR_LABEL)}</title>',
        avatar_scene(),
        polygon(flat_hex(cx, cy + k['lip'], r), P['woodDark']),
        polygon(flat_hex(cx, cy, r), P['wood']),
        polygon(flat_hex(cx, cy, trim_r), P['trim']),
        polygon(flat_hex(cx, cy, panel_r), P['panel']),
        sticker(d, size, 'letter'),
        '</svg>',
    ]
    return '\n'.join(out) + '\n'


# ---------- Social preview ----------

W, H = 1280, 640
SAFE_X = 40  # other sites crop a 2:1 preview to about 1.91:1. Every part keeps 40 px from each side.

# Descriptions quote profile/README.md, the Repositories table. The ribbon text comes from
# the README banners in profile-assets/gen.py.
REPOS = [
    ('hexablock-app', 'Mobile client: the four games on one generic engine.'),
    ('hexablock-api', 'REST backend: users, progress, leaderboards and level definitions, '
                      'with Drizzle and OpenAPI docs.'),
]

# The logo and its ribbon are the lockup of the README banner (profile-assets/gen.py),
# scaled by LOCKUP['scale'] around the logo center and moved down by LOCKUP['dy'].
LOCKUP = dict(scale=1.1, dy=150)
# The wood sign (wood.tsx): a wood frame with a lip and a panel inside it, on two wood posts.
# A panelTan pill at the top of the panel holds the repository name (the header pill of signboard.tsx).
SIGN = dict(x=700, y=150, w=540, h=352, frame=8, post=14, post_in=70, pad=16)
NAME_SIZE = 52
DESC_SIZE = 28
GRASS_TOP = 560  # the top of the grass at the center of the preview
STONE_Y, STONE_SIZE, STONE_GAP = 580, 58, 72  # the four stones in the world tones, under the sign


def line_for(size):
    """lineFor() in theme.ts: a line of Young Serif is 1.412 times the size."""
    return math.ceil(size * 1.412)


def wrap(words, size, room):
    """Greedy wrap: each line takes words while its width stays within room px."""
    lines = []
    for word in words.split():
        if lines and text_width(f'{lines[-1]} {word}', *FACE, size) <= room:
            lines[-1] = f'{lines[-1]} {word}'
        else:
            lines.append(word)
    return lines


def preview_scene():
    """Sky, clouds, hills and grass (scenery.tsx), on the 2:1 preview."""
    return ''.join([
        rect(0, 0, W, H, P['sky']),
        rect(96, 64, 150, 32, P['cloud'], rx=16), rect(560, 46, 96, 26, P['cloud'], rx=13),
        rect(1090, 60, 120, 30, P['cloud'], rx=15),
        f'<ellipse cx="250" cy="650" rx="620" ry="210" fill="{P["hill"]}"/>',
        f'<ellipse cx="1080" cy="660" rx="640" ry="180" fill="{P["hill"]}"/>',
        f'<ellipse cx="640" cy="{GRASS_TOP + 560}" rx="1180" ry="560" fill="{P["grass"]}"/>',
        rect(0, 592, W, 48, P['grassShade'], extra=' fill-opacity="0.35"'),
    ])


def lockup(label):
    """The logo and the ribbon of the README banner, scaled and moved down."""
    k, s = PA.LOGO, LOCKUP['scale']
    logo_svg, logo_w = PA.logo()
    ribbon_svg, band_w = PA.ribbon(label)
    tx = k['cx'] - k['cx'] * s
    group = f'<g transform="translate({num(tx)} {num(LOCKUP["dy"])}) scale({s:g})">{logo_svg}{ribbon_svg}</g>'
    # The visible extent of the logo, with its outline: the gates use it.
    half = (logo_w / 2 + k['size'] * 0.08) * s
    return group, (k['cx'] - half, k['cx'] + half)


def sign(name, lines):
    k = SIGN
    x, y, w, h, f, pad = k['x'], k['y'], k['w'], k['h'], k['frame'], k['pad']
    posts = ''.join(rect(px - k['post'] / 2, y + h, k['post'], STONE_Y - y - h, P['wood'])
                    for px in (x + k['post_in'], x + w - k['post_in']))
    parts = [posts,
             rect(x, y + PA.LIP_MD, w, h, P['woodDark'], rx=PA.RADIUS_MD),
             rect(x, y, w, h, P['wood'], rx=PA.RADIUS_MD),
             rect(x + f, y + f, w - 2 * f, h - 2 * f, P['panel'], rx=PA.RADIUS_SM)]
    # The header pill: the repository name, centered on one line.
    pill_y, pill_h = y + f + pad, line_for(NAME_SIZE) + 12
    parts.append(rect(x + f + pad, pill_y, w - 2 * (f + pad), pill_h, P['panelTan'], rx=pill_h / 2))
    name_base = pill_y + pill_h / 2 + cap_height(NAME_SIZE) / 2
    parts.append(PA.text(name, NAME_SIZE, x + w / 2, round(name_base, 1), P['ink'], anchor='middle'))
    # The description: centered lines in the room below the pill.
    line = line_for(DESC_SIZE)
    top, bottom = pill_y + pill_h, y + h - f
    first = top + (bottom - top - line * len(lines)) / 2 + DESC_SIZE * 1.046
    for i, s in enumerate(lines):
        parts.append(PA.text(s, DESC_SIZE, x + w / 2, round(first + i * line, 1), P['ink'], anchor='middle'))
    return ''.join(parts), (top, bottom, line * len(lines))


def stones():
    k = SIGN
    mid = k['x'] + k['w'] / 2
    xs = [mid + (i - 1.5) * STONE_GAP for i in range(4)]
    return ''.join(PA.stone(sx, STONE_Y + (8 if i % 2 == 0 else 0), STONE_SIZE, world)
                   for i, (sx, world) in enumerate(zip(xs, WORLDS)))


def preview_svg(name, desc):
    label = f'{name}. {desc}'
    ribbon_label = PA.REPO_BANNERS[name][0]
    k = SIGN
    pill_inner = k['w'] - 2 * (k['frame'] + k['pad']) - 2 * INSET
    desc_room = k['w'] - 2 * k['frame'] - 2 * INSET
    lines = wrap(desc, DESC_SIZE, desc_room)
    lockup_svg, (logo_left, logo_right) = lockup(ribbon_label)
    sign_svg, (top, bottom, block) = sign(name, lines)

    # Contrast gates. Each text sits on one flat color.
    size = PA.LOGO['size'] * LOCKUP['scale']
    text_gate(f'{name}: logo sun on its woodDark outline', P['sun'], P['woodDark'], size)
    text_gate(f'{name}: logo outline woodDark on sky', P['woodDark'], P['sky'], size)
    text_gate(f'{name}: ribbon {ribbon_label} white on ribbon', P['white'], P['ribbon'],
              PA.RIBBON['size'] * LOCKUP['scale'])
    gate(f'{name}: name ink on panelTan ({NAME_SIZE} px, held to the text floor)',
         cr(P['ink'], P['panelTan']), TEXT_MIN)
    gate(f'{name}: description ink on panel ({DESC_SIZE} px, held to the text floor)',
         cr(P['ink'], P['panel']), TEXT_MIN)

    # Layout gates. A value of 0 or more passes.
    gate(f'{name}: the logo keeps {SAFE_X} px from the left edge (room minus {SAFE_X})', logo_left - SAFE_X, 0)
    gate(f'{name}: the sign keeps {SAFE_X} px from the right edge (room minus {SAFE_X})',
         W - (k['x'] + k['w']) - SAFE_X, 0)
    gate(f'{name}: room between the logo and the sign, minus {INSET} px', k['x'] - logo_right - INSET, 0)
    gate(f'{name}: the name fits the pill with {INSET} px each side', pill_inner - PA.width(name, NAME_SIZE), 0)
    for s in lines:
        gate(f'{name}: description line "{s}" fits the panel with {INSET} px each side',
             desc_room - PA.width(s, DESC_SIZE), 0)
    gate(f'{name}: the description block fits under the pill with {INSET} px above and below',
         (bottom - top) - block - 2 * INSET, 0)

    out = [
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" '
        f'role="img" aria-label="{escape(label)}">',
        f'<title>{escape(label)}</title>',
        preview_scene(),
        stones(),
        sign_svg,
        lockup_svg,
        '</svg>',
    ]
    return '\n'.join(out) + '\n', lines


# ---------- Output ----------

WRAPPER = ('<!doctype html><meta charset="utf-8"><style>html,body{{margin:0;padding:0;overflow:hidden;'
           'background:' + P['panel'] + '}}img{{display:block}}</style>'
           '<img src="{src}" width="{w}" height="{h}" alt="">\n')


def write(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding='utf-8')


def main():
    parser = argparse.ArgumentParser(description='Write the avatar and the social previews as SVG.')
    parser.add_argument('--root', type=Path, default=REPO,
                        help='write to <root>/brand/ (default: this repository)')
    parser.add_argument('preview', type=Path, help='folder for the preview copies and the HTML wrappers')
    args = parser.parse_args()
    brand, preview = args.root / 'brand', args.preview
    outputs = [('avatar.svg', avatar_svg(), AVATAR, AVATAR)]
    for name, desc in REPOS:
        svg, lines = preview_svg(name, desc)
        print(f'{name}: the description takes {len(lines)} line(s)')
        outputs.append((f'social/{name}.svg', svg, W, H))
    failed = [c for c in CHECKS if c[1] < c[2]]
    for label, value, minimum in CHECKS:
        print(f'{"PASS" if value >= minimum else "FAIL"}  {label}: {value:.2f} (minimum {minimum:g})')
    if failed:
        print(f'{len(failed)} gate(s) failed; no file written.')
        return 1
    for rel, svg, w, h in outputs:
        if '<text' in svg:
            print(f'{rel} still holds a <text> element; no file written.')
            return 1
    for rel, svg, w, h in outputs:
        write(brand / rel, svg)
        flat = rel.replace('/', '-')
        write(preview / flat, svg)
        write(preview / flat.replace('.svg', '.html'), WRAPPER.format(src=flat, w=w, h=h))
        print(f'wrote {rel}: {len(svg.encode("utf-8"))} bytes')
    # The avatar at the smallest size GitHub shows it.
    write(preview / 'avatar-40.html', WRAPPER.format(src='avatar.svg', w=40, h=40))
    print(f'{len(CHECKS)} gates pass')
    return 0


if __name__ == '__main__':
    sys.exit(main())
