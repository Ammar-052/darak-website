#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Stamp a version on every CSS/JS link in the HTML pages.

    python bump-version.py          # stamp with today's date + a counter
    python bump-version.py 2026-12-08.3   # or stamp an exact version

WHY THIS EXISTS
---------------
GitHub Pages tells browsers to cache assets for ten minutes. That is fine
until a release changes two files that depend on each other: a visitor can
end up running the NEW properties.js against a CACHED ui.js, and the page
dies on a function that does not exist yet. It is not theoretical — it
happened on the first deploy of the rebuilt filter, and the only reason it
was caught is that the live site was opened straight after pushing.

Adding ?v=... to every asset URL makes each release a different URL, so a
new page can never pull an old script.

RUN THIS BEFORE EVERY COMMIT THAT TOUCHES assets/js OR assets/css.
"""
import datetime
import io
import os
import re
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
# The `../` is for the pages in tests/, which link up one level. Without it
# they kept whatever version string happened to be typed into them and went
# on serving a stale stylesheet after every change -- the one kind of bug
# this script exists to prevent.
# Any LOCAL stylesheet or script: assets/..., ../assets/..., and a bare
# sibling such as tests/filter-check.html's `src="filter-check.js"`. That
# last one was missed for a long time, which meant the two check pages went
# on running whatever copy of the checker the browser had cached -- a test
# suite quietly testing an old version of itself is worse than none.
# An absolute URL (https://fonts.googleapis.com/...) has a ':' or '//' in
# it before the extension and is deliberately not matched.
ASSET = re.compile(
    r'(?P<attr>(?:src|href)=")'
    r'(?P<path>(?!https?:|//)[A-Za-z0-9_\-./]+\.(?:js|css))'
    r'(?:\?v=[^"]*)?'
    r'(?P<close>")'
)


def next_version(pages):
    """Today's date, plus a counter if we already stamped today."""
    today = datetime.date.today().isoformat()
    highest = 0
    for p in pages:
        for m in re.finditer(r'\?v=' + re.escape(today) + r'(?:\.(\d+))?', io.open(p, encoding='utf-8').read()):
            highest = max(highest, int(m.group(1) or 1))
    return today if highest == 0 else '%s.%d' % (today, highest + 1)


def main():
    pages = sorted(
        os.path.join(ROOT, f) for f in os.listdir(ROOT) if f.endswith('.html')
    )
    tests = os.path.join(ROOT, 'tests')
    if os.path.isdir(tests):
        pages += sorted(os.path.join(tests, f) for f in os.listdir(tests) if f.endswith('.html'))

    if not pages:
        print('no HTML pages found', file=sys.stderr)
        return 1

    version = sys.argv[1] if len(sys.argv) > 1 else next_version(pages)

    total = 0
    for p in pages:
        s = io.open(p, encoding='utf-8').read()
        s, n = ASSET.subn(
            lambda m: m.group('attr') + m.group('path') + '?v=' + version + m.group('close'), s)
        if n:
            io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
            total += n
            print('  %-24s %2d assets' % (os.path.relpath(p, ROOT), n))

    print('stamped %d asset links with ?v=%s' % (total, version))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
