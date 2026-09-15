#!/usr/bin/env python3
"""Build the single-file standalone version: J.A.R.V.I.S.html (repo root).

Run after editing any source file:
    python3 tools/build.py

The in-app Download button (assets/js/download.js) also assembles this
same file on the fly, so users always get a fresh build.
"""
import pathlib
import re
from urllib.parse import quote

ROOT = pathlib.Path(__file__).resolve().parent.parent
JS_FILES = ['visuals', 'speech', 'skills', 'engine', 'download', 'app']


def read(rel):
    return (ROOT / rel).read_text(encoding='utf-8')


def build():
    html = read('index.html')
    css = read('assets/css/style.css')
    js = '\n'.join(read(f'assets/js/{f}.js') for f in JS_FILES)
    favicon = read('assets/img/favicon.svg')
    favicon_uri = 'data:image/svg+xml;utf8,' + quote(favicon)

    # sanity guards: nothing inlined may close its container early
    assert '</style' not in css, 'CSS contains "</style" — cannot inline'
    assert '</script' not in js, 'JS contains "</script" — cannot inline'

    # inline the stylesheet
    html = re.sub(
        r'<link rel="stylesheet"[^>]*>\s*',
        '<style id="jarvis-style">{}</style>\n'.format(css),
        html, count=1)
    # inline the favicon as a data URI
    html = re.sub(
        r'<link rel="icon"[^>]*>',
        '<link rel="icon" type="image/svg+xml" id="jarvis-favicon" href="{}">'.format(favicon_uri),
        html, count=1)
    # flag the file as a standalone build
    html = re.sub(
        r'(<title>[^<]*</title>)',
        r'\1\n<script>window.__STANDALONE__ = true;</script>',
        html, count=1)
    # drop the external script tags…
    html = re.sub(r'\s*<script src="assets/js/[^"]+"></script>', '', html)
    assert '<script src=' not in html, 'an external script tag survived'
    # …and append the combined inline bundle
    html = html.replace('</body>', '<script id="jarvis-js">{}</script>\n</body>'.format(js), 1)

    out = ROOT / 'J.A.R.V.I.S.html'
    out.write_text(html, encoding='utf-8')
    print('Built {} ({:.1f} KB)'.format(out.relative_to(ROOT), out.stat().st_size / 1024))


if __name__ == '__main__':
    build()
