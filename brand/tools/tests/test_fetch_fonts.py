"""Tests of fetch_fonts.py: a font file reaches the disk only after its SHA-256 check."""
import hashlib
import io
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from unittest import mock

TOOLS = Path(__file__).resolve().parent.parent  # brand/tools/
sys.path.insert(0, str(TOOLS))
import fetch_fonts  # noqa: E402

FONT = b'\x00\x01\x00\x00 the bytes of a font'
LICENSE = b'SIL Open Font License'
FILES = [
    ('Face-Regular.ttf', 'Face-Regular.ttf', hashlib.sha256(FONT).hexdigest()),
    ('OFL.txt', 'Face-OFL.txt', hashlib.sha256(LICENSE).hexdigest()),
]


class FetchBrand(unittest.TestCase):
    def setUp(self):
        # FONT_DIR points at a temp dir, so the test never writes brand/tools/fonts/.
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = Path(tmp.name)
        for name, value in (('FONT_DIR', self.dir), ('BRAND_FILES', FILES)):
            patch = mock.patch.object(fetch_fonts, name, value)
            patch.start()
            self.addCleanup(patch.stop)

    def fetch(self, answers):
        with mock.patch.object(fetch_fonts, 'get', side_effect=answers), redirect_stdout(io.StringIO()):
            fetch_fonts.fetch_brand()

    def test_a_file_with_another_sha256_stops_the_script_and_writes_no_file(self):
        with self.assertRaises(SystemExit) as stop:
            self.fetch(lambda url: b'changed bytes')
        self.assertNotIn(stop.exception.code, (None, 0))
        self.assertIn('SHA-256', str(stop.exception.code))
        self.assertEqual(list(self.dir.iterdir()), [])

    def test_the_script_fetches_only_young_serif_and_its_license(self):
        # Each URL outside the google/fonts commit raises KeyError, so a fetch of another face fails.
        answers = {fetch_fonts.GOOGLE_FONTS + 'Face-Regular.ttf': FONT, fetch_fonts.GOOGLE_FONTS + 'OFL.txt': LICENSE}
        with mock.patch.object(fetch_fonts, 'get', side_effect=answers.__getitem__), redirect_stdout(io.StringIO()):
            self.assertEqual(fetch_fonts.main(), 0)
        self.assertEqual(sorted(p.name for p in self.dir.iterdir()), ['Face-OFL.txt', 'Face-Regular.ttf'])

    def test_files_with_the_expected_sha256_are_written(self):
        answers = {fetch_fonts.GOOGLE_FONTS + 'Face-Regular.ttf': FONT, fetch_fonts.GOOGLE_FONTS + 'OFL.txt': LICENSE}
        self.fetch(answers.__getitem__)
        self.assertEqual((self.dir / 'Face-Regular.ttf').read_bytes(), FONT)
        self.assertEqual((self.dir / 'Face-OFL.txt').read_bytes(), LICENSE)
        self.assertEqual(sorted(p.name for p in self.dir.iterdir()), ['Face-OFL.txt', 'Face-Regular.ttf'])


if __name__ == '__main__':
    unittest.main()
