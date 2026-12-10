# Brand tools

These scripts build the HexaBlock brand assets and the two review boards.
`brand/DESIGN.md` cites them. Its generator paths are relative to this folder.
Each script prints its contrast and layout gates. A script stops when a gate fails.

The brand follows the look of the app: one light look, the colors of `theme.ts` in hexablock-app (commit 4b4ad8b0), and one face, Young Serif.
`theme_tokens.py` holds a copy of those colors, and `profile-assets/gen.py` takes every color from it.
`avatar-previews/`, `ds-rombo/` and `ds-componentes/` still draw the earlier look (cyan, Unbounded and Archivo). The avatar and the social previews need a follow-up.

## What each tool makes

| Tool | Makes | Published |
|---|---|---|
| `theme_tokens.py` | The colors of `theme.ts` in hexablock-app, with the source commit. The generators and the checks import it. | no |
| `textpath.py` | Text as one SVG path (HarfBuzz shapes it, fontTools draws it). Young Serif takes lining figures. The other generators import it. | no |
| `profile-assets/gen.py` | `profile/assets/`: the banner, the engine figure and the four game cards, as SVG, in one light look. With `--repo`, the README banner of `hexablock-app` or `hexablock-api` instead | yes |
| `tests/` | The checks of `brand/DESIGN.md`, `textpath.py` and `profile-assets/gen.py` (standard library `unittest`) | no |
| `avatar-previews/gen.py` | `brand/avatar.svg` and `brand/social/hexablock-app.svg`, `brand/social/hexablock-api.svg`, in the earlier look | yes |
| `avatar-previews/render.sh` | PNG renders of the avatar and the previews, with snap Chromium | no (input for `finish.py`) |
| `avatar-previews/finish.py` | `brand/avatar.png` (1024 × 1024) and `brand/social/*.png` (1280 × 640) from the renders | yes |
| `ds-rombo/gen.py` | `build/rombo.html`: the second-pass review board of the earlier Rombo direction | no |
| `ds-componentes/gen.py` | `build/componentes.html`: the components review board of the earlier look | no |
| `fetch_fonts.py` | `fonts/`: the font files that `textpath.py` reads | no |

The two board pages are review pages, not published assets. They go to `build/`, and git ignores that folder.

## Setup

Run every command from this folder (`brand/tools/`).

1. Make a virtual environment and install the packages:

   ```sh
   python3 -m venv .venv
   .venv/bin/pip install -r requirements.txt
   ```

   On Debian and Ubuntu, `python3 -m venv` needs the `python3-venv` package. With `uv`, these commands do the same:

   ```sh
   uv venv --python 3.12 .venv
   uv pip install --python .venv -r requirements.txt
   ```

   The published assets were built with Python 3.12.

   `requirements.txt` lists `fonttools`, `uharfbuzz` and Pillow. Only `finish.py` uses Pillow. The tools need no other third-party package.

2. Fetch the fonts:

   ```sh
   python3 fetch_fonts.py
   ```

   The script uses the standard library only. It saves these files in `fonts/`:

   - `YoungSerif-Regular.ttf` and its license, `YoungSerif-OFL.txt`. They come from the google/fonts repository at a fixed commit. The script checks the SHA-256 of each file. The bytes are the bytes of `assets/fonts/YoungSerif-Regular.ttf` in hexablock-app, so the documents and the app draw the same outlines. The Google Fonts CSS API serves a smaller subset of the face, so the script does not use it for Young Serif.
   - `Unbounded-800.ttf`, `Archivo-400.ttf`, `Archivo-500.ttf` and `Archivo-600.ttf`, from the Google Fonts CSS API. Only `avatar-previews/gen.py` reads them.

   Every family uses the SIL Open Font License. Git ignores `fonts/`, so the fonts are never committed.

The `.venv/` folder is also ignored.

## Rebuild the assets

Profile assets (writes `profile/assets/*.svg` in this repository):

```sh
.venv/bin/python profile-assets/gen.py
```

README banner of a repository (writes `docs/assets/banner-light.svg` in the checkout that `--root` names). The ribbon holds «APP» or «API», and the sign holds the role from the profile table. The script writes no dark banner. A README that still names `docs/assets/banner-dark.svg` needs an edit, and the old file can go:

```sh
.venv/bin/python profile-assets/gen.py --repo hexablock-app --root ~/path/to/hexablock-app
.venv/bin/python profile-assets/gen.py --repo hexablock-api --root ~/path/to/hexablock-api
```

Avatar and social previews. Snap Chromium cannot read the system temp folder or hidden folders in your home. So the preview folder must be a visible folder in your home, outside the repository, given as an absolute path:

```sh
mkdir -p ~/hexablock-preview
.venv/bin/python avatar-previews/gen.py ~/hexablock-preview
bash avatar-previews/render.sh ~/hexablock-preview
python3 -I avatar-previews/finish.py ~/hexablock-preview
```

`gen.py` writes the SVG files to `brand/` and copies them, with an HTML wrapper each, to the preview folder. `render.sh` renders the wrappers to PNG. `finish.py` saves the renders as RGB PNG files in `brand/` and writes two 40 px views of the avatar to the preview folder. The PNG bytes can change between Chromium versions.

To write somewhere other than this repository, give `--root <dir>` to `profile-assets/gen.py`, `avatar-previews/gen.py` or `avatar-previews/finish.py`. The files then go to `<dir>/profile/assets/` or `<dir>/brand/`.

Review boards (standard library only):

```sh
python3 ds-rombo/gen.py
python3 ds-componentes/gen.py
```

Each board takes an optional output path. Without it, the page goes to `build/`.

## Run the checks

```sh
.venv/bin/python -m unittest discover -s tests -t .
```

The checks fail when `brand/DESIGN.md` holds a hex color that is not in `theme_tokens.py`, when Young Serif does not draw lining figures, or when `profile-assets/gen.py` writes a dark file or a color that is not in `theme_tokens.py`. They need the fonts.

## Check a rebuild

The generators are deterministic. With the same fonts and package versions, they give the same SVG bytes. To check, write to another root and compare:

```sh
out=$(mktemp -d)
.venv/bin/python profile-assets/gen.py --root "$out"
for f in "$out"/profile/assets/*.svg; do cmp "$f" ../../profile/assets/"$(basename "$f")"; done
```
