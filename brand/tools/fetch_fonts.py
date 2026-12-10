#!/usr/bin/env python3
"""Download the brand fonts as static TTF files into brand/tools/fonts/.

Usage: python3 fetch_fonts.py

textpath.py draws text as outlines, so it needs the font files.
The brand face is Young Serif, the one face of the app (theme.ts of hexablock-app).
The script takes it from the google/fonts repository at a fixed commit.
Those bytes are the bytes of assets/fonts/YoungSerif-Regular.ttf in hexablock-app.
The script checks the SHA-256 of each file, so a changed file stops it.
It saves YoungSerif-Regular.ttf and its license text, YoungSerif-OFL.txt.

avatar-previews/gen.py still draws the earlier look, so the script also saves
Unbounded-800.ttf, Archivo-400.ttf, Archivo-500.ttf and Archivo-600.ttf for it.
The Google Fonts CSS API returns .ttf URLs for them when the user agent is not a modern browser.
All the families use the SIL Open Font License. The files are not committed.
Standard library only.
"""

import hashlib
import re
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

# The faces of the earlier look, for avatar-previews/gen.py only.
CSS_URL = ('https://fonts.googleapis.com/css2?family=Unbounded:wght@800'
           '&family=Archivo:wght@400;500;600&display=swap')
# An old user agent makes the CSS API return TrueType URLs instead of WOFF2.
USER_AGENT = 'Mozilla/4.0'
FONT_HOST = 'https://fonts.gstatic.com/'
WANTED = [('Unbounded', 800), ('Archivo', 400), ('Archivo', 500), ('Archivo', 600)]

FACE = re.compile(r'@font-face\s*\{(.*?)\}', re.S)
FAMILY = re.compile(r"font-family:\s*'([^']+)'")
WEIGHT = re.compile(r'font-weight:\s*(\d+)')
SRC = re.compile(r"src:\s*url\(([^)]+)\)\s*format\('truetype'\)")


def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': USER_AGENT})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return resp.read()


def font_urls(css):
    """Map (family, weight) to the TTF URL of each @font-face block."""
    urls = {}
    for block in FACE.findall(css):
        family, weight, src = FAMILY.search(block), WEIGHT.search(block), SRC.search(block)
        if family and weight and src:
            urls[(family.group(1), int(weight.group(1)))] = src.group(1)
    return urls


def fetch_brand():
    for name, out_name, sha in BRAND_FILES:
        data = get(GOOGLE_FONTS + name)
        if hashlib.sha256(data).hexdigest() != sha:
            raise SystemExit(f'FAIL {name} does not have the expected SHA-256')
        out = FONT_DIR / out_name
        out.write_bytes(data)
        print(f'{out.name}: {len(data)} bytes')


def fetch_earlier():
    urls = font_urls(get(CSS_URL).decode('utf-8'))
    missing = [w for w in WANTED if w not in urls]
    if missing:
        raise SystemExit(f'FAIL the CSS API gave no TTF URL for {missing}')
    for family, weight in WANTED:
        url = urls[(family, weight)]
        # Download only from the Google Fonts file host.
        if not url.startswith(FONT_HOST):
            raise SystemExit(f'FAIL unexpected font host: {url}')
        data = get(url)
        # A TrueType file starts with the version 0x00010000.
        if data[:4] != b'\x00\x01\x00\x00':
            raise SystemExit(f'FAIL {url} is not a TrueType file')
        out = FONT_DIR / f'{family}-{weight}.ttf'
        out.write_bytes(data)
        print(f'{out.name}: {len(data)} bytes')


def main():
    FONT_DIR.mkdir(parents=True, exist_ok=True)
    fetch_brand()
    fetch_earlier()
    return 0


if __name__ == '__main__':
    sys.exit(main())
