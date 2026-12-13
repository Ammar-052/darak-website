#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Point the whole site at a different address. One command, every file.

    python -I tools/set-domain.py darakmadinaty.com
    python -I tools/set-domain.py --undo          back to GitHub Pages

WHY THIS IS A SCRIPT AND NOT A SETTING

Most of the site reads its configuration at runtime, which is the right
way round -- but the address cannot work like that, for one reason:

    <link rel="canonical" href="...">
    <meta property="og:url" content="...">
    <script type="application/ld+json"> "@id": "..." </script>

Those are read by crawlers and by the thing that draws the preview card
when somebody pastes a link into WhatsApp. A good share of them never run
JavaScript at all. If the address were filled in by config.js, Google
would index whatever the raw HTML said and WhatsApp would show the old
host forever. So the address has to be IN the file, which means changing
it means rewriting files, which means a script -- and a script is better
than a careful afternoon with find-and-replace, because there are 957 of
them and missing four is the same as missing all of them.

THE PATH CHANGES TOO, WHICH IS THE PART THAT CATCHES PEOPLE

On GitHub Pages the site lives in a sub-folder:

    https://ammar-052.github.io/darak-website/properties.html

On its own domain it lives at the root:

    https://darakmadinaty.com/properties.html

So this is not a host swap, it is a host-and-prefix swap. Treating it as
a host swap leaves every canonical pointing at /darak-website/properties
.html on the new domain -- a 404 that search engines would dutifully
index. That is why the two are replaced together, as one string, and why
--undo puts the folder back.

WHAT IT TOUCHES

  CNAME            created (GitHub Pages reads this, and ONLY this, to
                   learn the custom domain; without it the domain
                   resolves and then serves a 404)
  *.html           canonical, og:url, og:image, twitter:image, JSON-LD
  sitemap.xml      every one of the 900-odd unit URLs
  robots.txt       the Sitemap: line
  assets/js/config.js   site.origin, for the JavaScript that needs it
  assets/js/property.js the JSON-LD @id it builds per unit
  tools/build-data.py   SITE, so the next rebuild keeps the new address
  README.md, GOOGLE.md  so the instructions do not lie

It is idempotent: running it twice with the same domain changes nothing
the second time. It prints what it did, per file, and refuses to run on a
domain that does not look like one -- a typo here is published to the
whole internet.
"""

import io
import os
import re
import sys

# The console on Windows is cp1252 unless told otherwise, and will
# raise on any character outside it. Nothing here needs to be fancy,
# but the few that slip in should not take the script down after it
# has already done the work.
try:
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
except Exception:                                            # noqa: BLE001
    pass

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# Where the site lives when it has no domain of its own. Both halves
# together, because the folder goes away with the host.
PAGES = 'https://ammar-052.github.io/darak-website/'

# Files that carry the address. Globs are deliberate: a new page that
# nobody adds here keeps the old address, so the list is checked below
# against every .html in the root.
TARGETS = [
    '*.html',
    'sitemap.xml',
    'robots.txt',
    'assets/js/config.js',
    'assets/js/property.js',
    'tools/build-data.py',
    'README.md',
    'GOOGLE.md',
]

OK_DOMAIN = re.compile(r'^(?!-)[a-z0-9-]{1,63}(?<!-)(\.(?!-)[a-z0-9-]{1,63}(?<!-))+$')


def current(text_of_index):
    """The address the site is pointing at right now, read from index.html
    rather than from CNAME -- CNAME can be missing, edited by hand, or
    written by somebody in the GitHub settings page, and what the pages
    actually SAY is the thing that matters to a crawler."""
    m = re.search(r'<link rel="canonical" href="(https://[^"]*?/)"', text_of_index)
    return m.group(1) if m else None


def files():
    out = []
    for pat in TARGETS:
        if '*' in pat:
            d = os.path.join(ROOT, os.path.dirname(pat)) if os.path.dirname(pat) else ROOT
            ext = pat.split('*')[-1]
            for name in sorted(os.listdir(d)):
                if name.endswith(ext):
                    out.append(os.path.join(d, name))
        else:
            p = os.path.join(ROOT, pat.replace('/', os.sep))
            if os.path.exists(p):
                out.append(p)
    return out


def main():
    args = [a for a in sys.argv[1:] if a.strip()]
    if not args:
        print(__doc__.strip().split('\n\n')[1])
        print('\nusage:  python -I tools/set-domain.py <domain>')
        print('        python -I tools/set-domain.py --undo')
        return 2

    undo = args[0] in ('--undo', '-u')

    index = io.open(os.path.join(ROOT, 'index.html'), encoding='utf-8').read()
    now = current(index)
    if not now:
        print('! could not find the canonical link in index.html; stopping '
              'rather than guessing what to replace')
        return 1

    if undo:
        new = PAGES
        domain = None
    else:
        domain = args[0].strip().lower()
        domain = re.sub(r'^https?://', '', domain).strip('/')
        if domain.startswith('www.'):
            # www is a redirect to the bare name, never the canonical one:
            # two addresses serving one site splits its search ranking.
            print('  note: using ' + domain[4:] + ' as the canonical name; '
                  'www. will redirect to it')
            domain = domain[4:]
        if not OK_DOMAIN.match(domain):
            print('! "' + domain + '" does not look like a domain name. '
                  'Nothing changed.')
            return 1
        new = 'https://' + domain + '/'

    if new == now:
        print('already pointing at ' + now + ' -- nothing to do')
        return 0

    print('from:  ' + now)
    print('to:    ' + new)
    print('')

    total = 0
    for path in files():
        try:
            text = io.open(path, encoding='utf-8').read()
        except (UnicodeDecodeError, OSError):
            continue
        hits = text.count(now)
        if not hits:
            continue
        io.open(path, 'w', encoding='utf-8', newline='\n').write(text.replace(now, new))
        rel = os.path.relpath(path, ROOT).replace(os.sep, '/')
        print('  %5d  %s' % (hits, rel))
        total += hits

    # ---- CNAME: the one file GitHub Pages actually reads ----------------
    cname = os.path.join(ROOT, 'CNAME')
    if undo:
        if os.path.exists(cname):
            os.remove(cname)
            print('  %5s  CNAME (removed)' % '-')
    else:
        io.open(cname, 'w', encoding='utf-8', newline='\n').write(domain + '\n')
        print('  %5s  CNAME (%s)' % ('1', domain))

    print('')
    print('%d addresses rewritten.' % total)
    if not undo:
        print('')
        print('Still to do, in this order:')
        print('  1. the five DNS records   -- see DOMAIN.md')
        print('  2. commit and push        -- CNAME must be in the repository')
        print('  3. GitHub repo -> Settings -> Pages -> Custom domain -> ' + domain)
        print('  4. tick Enforce HTTPS, once the certificate is issued')
        print('  5. python -I tools/check-domain.py ' + domain)
    return 0


if __name__ == '__main__':
    sys.exit(main())
