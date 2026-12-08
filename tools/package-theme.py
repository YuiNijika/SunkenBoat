# -*- coding: utf-8 -*-
r"""Package the SunkenBoat theme for a GitHub release.

`assets/dist` (including `assets/dist/.vite/manifest.json`) is runtime content:
`TTDF\Theme\Vite` resolves the hashed entry through that manifest, so pruning
`dist` or `.vite` here ships a theme with no JavaScript.

Usage: python tools/package-theme.py
"""

import json
import os
import pathlib
import re
import zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
VERSION = re.search(r'@version (\S+)', (ROOT / 'index.php').read_text(encoding='utf-8')).group(1)
OUT = ROOT / '.tmp' / ('SunkenBoat-v%s.zip' % VERSION)
PREFIX = 'SunkenBoat/'

TREES = ['app', 'assets', 'vite',
         'vendor/yuinijika/ttdf/core', 'vendor/yuinijika/ttdf/static', 'vendor/yuinijika/ttdf/bin']
FILES = ['functions.php', 'index.php', 'LICENSE', 'README.md', 'screenshot.jpg',
         'logs/.htaccess', 'logs/index.php',
         'vendor/yuinijika/ttdf/package.json', 'vendor/yuinijika/ttdf/README.md']

CACHE_NAMES = {'node_modules', '.git', '__pycache__', '.tmp', 'tests'}
PROJECT_CACHE = {'vite': {'node_modules', 'dist', '.vite'}}


def prune(rel: str, name: str) -> bool:
    if name in CACHE_NAMES:
        return True

    for prefix, names in PROJECT_CACHE.items():
        if rel == prefix or rel.startswith(prefix + '/'):
            if name in names:
                return True

    return False


def build() -> pathlib.Path:
    with zipfile.ZipFile(OUT, 'w', zipfile.ZIP_DEFLATED) as zf:
        for tree in TREES:
            for base, dirs, files in os.walk(ROOT / tree):
                rel = os.path.relpath(base, ROOT).replace(os.sep, '/')
                dirs[:] = sorted(d for d in dirs if not prune(rel, d))
                for name in sorted(files):
                    path = pathlib.Path(base) / name
                    arc = PREFIX + str(path.relative_to(ROOT)).replace(os.sep, '/')
                    zf.write(path, arc)
        for relative in FILES:
            zf.write(ROOT / relative, PREFIX + relative)

    return OUT


def verify() -> list[str]:
    names = set(zipfile.ZipFile(OUT).namelist())
    manifest = json.loads((ROOT / 'assets/dist/.vite/manifest.json').read_text(encoding='utf-8'))
    refs: set[str] = set()
    for entry in manifest.values():
        if not isinstance(entry, dict):
            continue
        for key in ('file', 'css'):
            value = entry.get(key)
            if isinstance(value, str):
                refs.add(value)
            elif isinstance(value, list):
                refs.update(item for item in value if isinstance(item, str))

    return [ref for ref in refs if PREFIX + 'assets/dist/' + ref not in names]


if __name__ == '__main__':
    path = build()
    missing = verify()
    print('version:', VERSION)
    print('package:', path, 'size:', os.path.getsize(path))
    print('missing manifest refs:', missing)
    if missing:
        raise SystemExit('package is missing build artifacts')