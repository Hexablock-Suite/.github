"""Tests of avatar-previews/gen.py: one light look, colors of theme.ts only, one face."""
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

TOOLS = Path(__file__).resolve().parent.parent  # brand/tools/
sys.path.insert(0, str(TOOLS))
from theme_tokens import COLORS  # noqa: E402

GEN = TOOLS / 'avatar-previews' / 'gen.py'
BRAND_FILES = {'avatar.svg', 'social/hexablock-app.svg', 'social/hexablock-api.svg'}
HEX = re.compile(r'#[0-9A-Fa-f]{6}\b|#[0-9A-Fa-f]{3}\b')
EARLIER_FACES = ('Unbounded', 'Archivo')


def run(root, preview):
    return subprocess.run([sys.executable, str(GEN), '--root', str(root), str(preview)],
                          capture_output=True, text=True, check=False)


def stray_colors(files):
    """Each hex color in the SVG files that is not a color of theme.ts."""
    tokens = {c.upper() for c in COLORS.values() if c.startswith('#')}
    stray = {}
    for svg in files:
        for color in HEX.findall(svg.read_text(encoding='utf-8')):
            if color.upper() not in tokens:
                stray.setdefault(svg.name, set()).add(color)
    return stray


class AvatarPreviews(unittest.TestCase):
    def test_the_avatar_and_the_previews_get_one_light_set_in_theme_colors(self):
        with tempfile.TemporaryDirectory() as root, tempfile.TemporaryDirectory() as preview:
            result = run(root, preview)
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            self.assertNotIn('FAIL', result.stdout)
            brand = Path(root) / 'brand'
            written = {p.relative_to(brand).as_posix() for p in brand.rglob('*') if p.is_file()}
            self.assertEqual(written, BRAND_FILES)
            svgs = sorted(brand.rglob('*.svg')) + sorted(Path(preview).glob('*.svg'))
            self.assertEqual(stray_colors(svgs), {})
            for svg in svgs:
                content = svg.read_text(encoding='utf-8')
                self.assertNotIn('<text', content, svg.name)
                for face in EARLIER_FACES:
                    self.assertNotIn(face, content, svg.name)
            every_file = [p for p in Path(root).rglob('*')] + [p for p in Path(preview).rglob('*')]
            self.assertEqual([p.name for p in every_file if 'dark' in p.name.lower()], [])


if __name__ == '__main__':
    unittest.main()
