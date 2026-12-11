#!/usr/bin/env python3
"""Fail closed on foreign Supabase project references in native runtime sources."""
from pathlib import Path
import re
import sys
import tomllib
import unittest

AUTHORIZED = "jiltgrsdszzmnmfylkxe"
# Previously proposed foreign project; block even if its hostname is assembled dynamically.
BLOCKED_REF = "wfsnehebhvygwbtzteys"
ROOT = Path(__file__).resolve().parents[2]
CONFIG = ROOT / "android-direct/app/src/main/java/space/trendflux/winflux/agent/Config.kt"
HOST = re.compile(r"(?<![a-z0-9-])([a-z0-9-]+)\.supabase\.(?:co|in|net)\b", re.I)
TEXT_SUFFIXES = {".kt", ".java", ".xml", ".json", ".properties", ".gradle", ".kts", ".ts", ".tsx", ".js", ".mjs", ".toml"}

def verify(config: str, project_id: str) -> None:
    urls = re.findall(r'^\s*const\s+val\s+DATA_URL\s*=\s*"([^"]+)"\s*$', config, re.M)
    if urls != [f"https://{AUTHORIZED}.supabase.co"] or project_id != AUTHORIZED:
        raise ValueError("WinFlux backend project mismatch")

def verify_source(source: str) -> None:
    if BLOCKED_REF in source.lower():
        raise ValueError("Blocked backend reference")
    for ref in HOST.findall(source):
        if ref.lower() != AUTHORIZED:
            raise ValueError("Foreign Supabase hostname")

def verify_runtime_sources(root: Path) -> None:
    native = root / "android-direct/app/src"
    if not (native / "main").is_dir():
        raise ValueError("Native runtime sources missing")
    paths = []
    for source_set in native.iterdir():
        if source_set.is_dir() and not source_set.name.lower().startswith(("test", "androidtest")):
            paths.extend(source_set.rglob("*"))
    paths.extend((root / "supabase/functions").rglob("*"))
    paths.extend((root / "android-direct/app").glob("*.gradle*"))
    for path in sorted(set(paths)):
        if path.is_file() and path.suffix.lower() in TEXT_SUFFIXES:
            try:
                verify_source(path.read_text(encoding="utf-8"))
            except ValueError as error:
                # Never print source text or key values.
                raise ValueError(f"{error}: {path.relative_to(root)}") from None

class BoundaryTests(unittest.TestCase):
    def test_expected(self):
        verify(f'const val DATA_URL = "https://{AUTHORIZED}.supabase.co"', AUTHORIZED)

    def test_wrong_endpoint(self):
        with self.assertRaises(ValueError):
            verify('const val DATA_URL = "https://other.supabase.co"', AUTHORIZED)

    def test_wrong_project(self):
        with self.assertRaises(ValueError):
            verify(f'const val DATA_URL = "https://{AUTHORIZED}.supabase.co"', "other")

    def test_missing_or_duplicate(self):
        with self.assertRaises(ValueError):
            verify("", AUTHORIZED)
        with self.assertRaises(ValueError):
            verify(f'const val DATA_URL = "https://{AUTHORIZED}.supabase.co"\n' * 2, AUTHORIZED)

    def test_secondary_runtime_adapter(self):
        with self.assertRaises(ValueError):
            verify_source('const val DATA_URL = "https://other.supabase.co"')

    def test_blocked_bare_reference(self):
        with self.assertRaises(ValueError):
            verify_source(f'const PROJECT_REF = "{BLOCKED_REF}"')

    def test_authorized_runtime(self):
        verify_source(f'val url = "https://{AUTHORIZED}.supabase.co/rest/v1"')

    def test_case_insensitive_foreign_host(self):
        with self.assertRaises(ValueError):
            verify_source("https://OTHER.SUPABASE.CO")

if __name__ == "__main__":
    if not unittest.TextTestRunner().run(unittest.defaultTestLoader.loadTestsFromTestCase(BoundaryTests)).wasSuccessful():
        sys.exit(1)
    try:
        with (ROOT / "supabase/config.toml").open("rb") as file:
            project_id = tomllib.load(file).get("project_id", "")
        verify(CONFIG.read_text(encoding="utf-8"), project_id)
        verify_runtime_sources(ROOT)
    except (OSError, ValueError) as error:
        print(f"Backend guard failed: {error}", file=sys.stderr)
        sys.exit(1)
    print("WinFlux backend project boundary verified.")
