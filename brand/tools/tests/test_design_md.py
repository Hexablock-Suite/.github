"""Tests of brand/DESIGN.md: theme.ts is its one source of color."""
import re
import sys
import unittest
from pathlib import Path

TOOLS = Path(__file__).resolve().parent.parent  # brand/tools/
sys.path.insert(0, str(TOOLS))
from theme_tokens import COLORS, SOURCE  # noqa: E402

DESIGN = TOOLS.parent / 'DESIGN.md'
HEX = re.compile(r'#[0-9A-Fa-f]{6}\b|#[0-9A-Fa-f]{3}\b')


class DesignGuide(unittest.TestCase):
    def setUp(self):
        self.text = DESIGN.read_text(encoding='utf-8')

    def test_every_hex_color_is_a_color_of_theme_ts(self):
        tokens = {c.upper() for c in COLORS.values()}
        stray = sorted({h for h in HEX.findall(self.text) if h.upper() not in tokens})
        self.assertEqual(stray, [])

    def test_the_guide_names_its_source_and_no_missing_checker(self):
        self.assertIn(SOURCE, self.text)
        self.assertNotIn('check_design.py', self.text)


if __name__ == '__main__':
    unittest.main()
