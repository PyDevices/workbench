import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

SCRIPT = Path(__file__).resolve().parents[2] / 'tools' / 'bump_version.py'
PACKAGE = '{\n  "name": "workbench",\n  "version": "1.2.3",\n  "other": {"version": "unchanged"}\n}\n'
LOCK = '{\n  "name": "workbench",\n  "version": "1.2.3",\n  "packages": {\n    "": {\n      "name": "workbench",\n      "version": "1.2.3",\n      "other": "preserved"\n    },\n    "node_modules/example": {"version": "1.2.3"}\n  }\n}\n'


class BumpVersionTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.directory = Path(self.tmp.name)
        (self.directory / 'package.json').write_text(PACKAGE)
        (self.directory / 'package-lock.json').write_text(LOCK)

    def run_script(self, *args):
        return subprocess.run([sys.executable, str(SCRIPT), *args], cwd=self.directory,
                              capture_output=True, text=True, timeout=10)

    def test_versions_preserve_other_bytes(self):
        for version in ('0.7.6.dev99', '1.2.3rc2', '2.0.0'):
            with self.subTest(version=version):
                (self.directory / 'package.json').write_text(PACKAGE)
                (self.directory / 'package-lock.json').write_text(LOCK)
                result = self.run_script(version)
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertEqual((self.directory / 'package.json').read_text(),
                                 PACKAGE.replace('  "version": "1.2.3",', f'  "version": "{version}",', 1))
                expected = LOCK.replace('  "version": "1.2.3",', f'  "version": "{version}",', 1)
                expected = expected.replace('      "version": "1.2.3",', f'      "version": "{version}",', 1)
                self.assertEqual((self.directory / 'package-lock.json').read_text(), expected)
                self.assertEqual(self.run_script('--check', version).returncode, 0)

    def test_invalid_version_does_not_modify_files(self):
        self.assertNotEqual(self.run_script('1.2.3-beta').returncode, 0)
        self.assertEqual((self.directory / 'package.json').read_text(), PACKAGE)
        self.assertEqual((self.directory / 'package-lock.json').read_text(), LOCK)

    def test_missing_or_malformed_root_package(self):
        for root in (None, [], {}):
            with self.subTest(root=root):
                data = json.loads(LOCK)
                if root is None:
                    del data['packages']['']
                else:
                    data['packages'][''] = root
                lock = json.dumps(data, indent=2) + '\n'
                (self.directory / 'package-lock.json').write_text(lock)
                self.assertNotEqual(self.run_script('2.0.0').returncode, 0)
                self.assertEqual((self.directory / 'package.json').read_text(), PACKAGE)
                self.assertEqual((self.directory / 'package-lock.json').read_text(), lock)


if __name__ == '__main__':
    unittest.main()
