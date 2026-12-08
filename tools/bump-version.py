#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
BUMP THE CACHE-BUSTING VERSION ON EVERY SCRIPT AND STYLESHEET
=============================================================

    python tools/bump-version.py

GitHub Pages sends no cache headers of its own worth relying on, so a
browser that has already been to the site will happily keep yesterday's
assets/js/ui.js for as long as it likes. Every <script src> and
<link rel=stylesheet> in the HTML therefore carries a ?v= marker, and
changing it is what makes a visitor pick the new file up.

RUN THIS BEFORE EVERY COMMIT THAT TOUCHES A .js OR .css FILE. Forgetting
it does not break the build -- it just means people keep seeing the old
site, which is far harder to notice and far more annoying.

The marker is <date>.<n>: today's date, then a counter that starts at 1
each day and goes up every time this is run. So you can see at a glance
how old the deployed assets are.
"""

import datetime
import glob
import io
import os
import re
import sys

sys.stdout.reconfigure(encoding='utf-8')

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TODAY = datetime.date.today().isoformat()

# src="assets/js/ui.js?v=..."  /  href="assets/css/styles.css?v=..."
REF = re.compile(r'((?:src|href)="assets/(?:js|css)/[A-Za-z0-9_.-]+\.(?:js|css))(\?v=[^"]*)?"')


def current(files):
    """The highest version marker already in the HTML, as (date, n)."""
    best = ('', 0)
    for f in files:
        for d, n in re.findall(r'\?v=(\d{4}-\d{2}-\d{2})\.(\d+)', io.open(f, encoding='utf-8').read()):
            if (d, int(n)) > best:
                best = (d, int(n))
    return best


def main():
    files = sorted(glob.glob(os.path.join(HERE, '*.html')))
    if not files:
        print('no HTML files here -- run this from the repository')
        return 1

    day, n = current(files)
    version = '%s.%d' % (TODAY, n + 1 if day == TODAY else 1)

    touched = 0
    for f in files:
        src = io.open(f, encoding='utf-8').read()
        out, k = REF.subn(lambda m: '%s?v=%s"' % (m.group(1), version), src)
        if out != src:
            io.open(f, 'w', encoding='utf-8', newline='\n').write(out)
            touched += 1
        print('  %-20s %d refs' % (os.path.basename(f), k))

    print('\nversion %s  (was %s)  -- %d of %d files rewritten'
          % (version, ('%s.%d' % (day, n)) if day else 'none', touched, len(files)))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
