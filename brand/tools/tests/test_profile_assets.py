"""Tests of profile-assets/gen.py: one light look, colors of theme.ts only."""
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

TOOLS = Path(__file__).resolve().parent.parent  # brand/tools/
sys.path.insert(0, str(TOOLS))
from theme_tokens import COLORS  # noqa: E402

GEN = TOOLS / 'profile-assets' / 'gen.py'
PROFILE_FILES = {'banner-light.svg', 'engine-light.svg', 'game-fit.svg', 'game-lines.svg',
                 'game-merge.svg', 'game-sort.svg'}
PAINT = re.compile(r'(?:fill|stroke)="([^"]+)"')


def run(*args):
    return subprocess.run([sys.executable, str(GEN), *args], capture_output=True, text=True, check=False)


def stray_colors(folder):
    """Each paint in the SVG files of folder that is not a color of theme.ts."""
    tokens = {c.upper() for c in COLORS.values()}
    stray = {}
    for svg in sorted(folder.glob('*.svg')):
        for paint in PAINT.findall(svg.read_text(encoding='utf-8')):
            if paint != 'none' and paint.upper() not in tokens:
                stray.setdefault(svg.name, set()).add(paint)
    return stray


class ProfileAssets(unittest.TestCase):
    def test_the_profile_gets_one_light_set_in_theme_colors(self):
        with tempfile.TemporaryDirectory() as root:
            result = run('--root', root)
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            self.assertNotIn('FAIL', result.stdout)
            assets = Path(root) / 'profile' / 'assets'
            self.assertEqual({p.name for p in assets.iterdir()}, PROFILE_FILES)
            self.assertEqual(stray_colors(assets), {})
            for svg in assets.glob('*.svg'):
                self.assertNotIn('<text', svg.read_text(encoding='utf-8'), svg.name)

    def test_a_repository_gets_one_light_banner_in_theme_colors(self):
        for repo in ('hexablock-app', 'hexablock-api'):
            with self.subTest(repo=repo), tempfile.TemporaryDirectory() as root:
                result = run('--repo', repo, '--root', root)
                self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
                assets = Path(root) / 'docs' / 'assets'
                self.assertEqual({p.name for p in assets.iterdir()}, {'banner-light.svg'})
                self.assertEqual(stray_colors(assets), {})


if __name__ == '__main__':
    unittest.main()
