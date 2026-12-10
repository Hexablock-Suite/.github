"""The colors of the app theme, copied from hexablock-app.

Source: src/infrastructure/ui/theme.ts of hexablock-app at commit 4b4ad8b0.
brand/DESIGN.md and profile-assets/gen.py take every color from here.
The keys are the names in theme.ts. Copy a new value here when theme.ts changes.
Standard library only.
"""

SOURCE = 'hexablock-app src/infrastructure/ui/theme.ts at commit 4b4ad8b0'

# palette in theme.ts.
PALETTE = {
    'sky': '#9AD0F0',
    'cloud': '#F6F2EE',
    'hill': '#5C7A93',
    'grass': '#7DBA5A',
    'grassShade': '#5E9A40',
    'ink': '#2B2522',
    'inkMuted': '#6A5D57',
    'panel': '#F6F2EE',
    'trim': '#DCD2E0',
    'wood': '#A6786A',
    'woodLight': '#C4917F',
    'woodDark': '#7E5649',
    'sun': '#FDC22E',
    'sunDeep': '#DE9512',
    'sunInk': '#5A3100',
    'ribbon': '#DD5136',
    'ribbonDeep': '#B03A24',
    'white': '#FFFFFF',
    'shade': 'rgba(0, 0, 0, 0.22)',
    'panelTan': '#DCCBBE',
    'glass': 'rgba(46, 68, 88, 0.7)',
    'starOn': '#FFC93C',
    'starOff': '#A9A6AD',
    'disabled': '#D8D0CB',
    'disabledInk': '#5E534D',
    'scrim': 'rgba(43, 37, 34, 0.6)',
    'sheen': 'rgba(255, 255, 255, 0.35)',
    'stoneTop': '#D8CCBF',
    'stoneSlot': '#C7B8A9',
    'stoneSide': '#A99888',
}

# pieceColors in theme.ts: the eight piece colors.
PIECES = {
    'red': '#EF5B5B',
    'orange': '#F7953A',
    'yellow': '#FFC93C',
    'green': '#5CC86F',
    'teal': '#2EC4B6',
    'blue': '#4C8DF0',
    'purple': '#9B6CF0',
    'pink': '#F06FB0',
}

# WORLD_TONES in theme.ts, in the order of the game registry: Lines, Fit, Sort, Merge.
WORLDS = {
    'orange': {'tone': '#F57A2A', 'wash': '#FFD9BC'},
    'green': {'tone': '#36B587', 'wash': '#C9EEDD'},
    'pink': {'tone': '#E8708A', 'wash': '#F7C3C7'},
    'blue': {'tone': '#4C9BE0', 'wash': '#CBE4F8'},
}

# TILE_TONES in theme.ts: the face and the number color of each Merge tile, from 2 to 2048.
TILES = [
    (2, '#F4EFE9', PALETTE['ink']),
    (4, '#EDE1C9', PALETTE['ink']),
    (8, '#FFD08A', PALETTE['ink']),
    (16, '#FFB061', PALETTE['ink']),
    (32, '#F7854A', PALETTE['ink']),
    (64, '#E2504F', PALETTE['white']),
    (128, '#D94F8F', PALETTE['white']),
    (256, '#A65FE0', PALETTE['white']),
    (512, '#6F62E0', PALETTE['white']),
    (1024, '#3F7FE0', PALETTE['white']),
    (2048, '#FFC93C', PALETTE['ink']),
]

# Every color above, by a flat name: palette names, piece-<name>, <world>-tone, <world>-wash, tile-<n>.
COLORS = {
    **PALETTE,
    **{f'piece-{k}': v for k, v in PIECES.items()},
    **{f'{k}-{part}': v for k, w in WORLDS.items() for part, v in w.items()},
    **{f'tile-{n}': face for n, face, _ in TILES},
}
