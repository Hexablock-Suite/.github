"""Tests of textpath.py: the brand face draws lining figures."""
import re
import sys
import unittest
from pathlib import Path

TOOLS = Path(__file__).resolve().parent.parent  # brand/tools/
sys.path.insert(0, str(TOOLS))
from textpath import text_path  # noqa: E402

TOKEN = re.compile(r'[MLHVQCZ]|-?\d+(?:\.\d+)?')


def y_values(d):
    """The y of every point of an SVG path from SVGPathPen (absolute M, L, H, V, Q, C and Z)."""
    ys, cmd, args = [], None, []
    for tok in TOKEN.findall(d):
        if tok.isalpha():
            cmd, args = tok, []
            continue
        args.append(float(tok))
        if cmd == 'V':
            ys.append(args.pop())
        elif cmd == 'H':
            args.pop()
        elif len(args) == 2:
            ys.append(args[1])
            args = []
    return ys


class LiningFigures(unittest.TestCase):
    def test_every_digit_stands_on_the_baseline_with_one_top(self):
        # theme.ts: Young Serif draws old-style figures without lnum, so «8192» looks like another face.
        tops, bottoms = {}, {}
        for digit in '0123456789':
            d, _ = text_path(digit, 'Young Serif', 400, 100, 0, 100)
            ys = y_values(d)
            tops[digit], bottoms[digit] = min(ys), max(ys)
        # Old-style figures differ by about 22 px at 100 px: 0, 1 and 2 stop at the x-height.
        # Lining figures differ by less than 10 px: only the flag of 5 rises 5 px above the rest.
        self.assertLess(max(tops.values()) - min(tops.values()), 10, tops)
        self.assertLessEqual(max(bottoms.values()), 102, bottoms)


if __name__ == '__main__':
    unittest.main()
