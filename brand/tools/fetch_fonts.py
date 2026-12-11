#!/usr/bin/env python3
"""Download the brand fonts as static TTF files into brand/tools/fonts/.

Usage: python3 fetch_fonts.py

textpath.py draws text as outlines, so it needs the font files.
The brand face is Young Serif, the one face of the app (theme.ts of hexablock-app).
The script takes it from the google/fonts repository at a fixed commit.
Those bytes are the bytes of assets/fonts/YoungSerif-Regular.ttf in hexablock-app.
The script checks the SHA-256 of each file, so a changed file stops it.
It saves YoungSerif-Regular.ttf and its license text, YoungSerif-OFL.txt.
Every generator draws its text in Young Serif, so the script fetches no other face.
Young Serif uses the SIL Open Font License. The files are not committed.
Standard library only.
"""

import hashlib
import sys
import urllib.request
from pathlib import Path

FONT_DIR = Path(__file__).resolve().parent / 'fonts'

# Young Serif: the google/fonts commit that last changed the files, and the SHA-256 of each file.
GOOGLE_FONTS = ('https://raw.githubusercontent.com/google/fonts/'
                '447b80922b0da6c69353c337337590dd8e24217a/ofl/youngserif/')
BRAND_FILES = [
    ('YoungSerif-Regular.ttf', 'YoungSerif-Regular.ttf',
     '42bb2602364b28569fdce5eeb6ab3d81cf8090ba81b211f1229ed69f33155523'),
    ('OFL.txt', 'YoungSerif-OFL.txt',
     '737d8d343b674c6894f373de71a044b6782c130f2aebf180933d63ddf7a3dc19'),
]


def get(url):
    with urllib.request.urlopen(url, timeout=30) as resp:
        return resp.read()


def fetch_brand():
    for name, out_name, sha in BRAND_FILES:
        data = get(GOOGLE_FONTS + name)
        if hashlib.sha256(data).hexdigest() != sha:
            raise SystemExit(f'FAIL {name} does not have the expected SHA-256')
        out = FONT_DIR / out_name
        out.write_bytes(data)
        print(f'{out.name}: {len(data)} bytes')


def main():
    FONT_DIR.mkdir(parents=True, exist_ok=True)
    fetch_brand()
    return 0


if __name__ == '__main__':
    sys.exit(main())
