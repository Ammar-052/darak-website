#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Is the domain actually wired up? Say which step is missing, not just no.

    python -I tools/check-domain.py darakmadinaty.com

Run it after each step in DOMAIN.md. Every check prints what it looked
at and what it saw, because "failed" on its own sends somebody to change
DNS records that were already right.

A domain move fails in about six ways and they all look the same from a
browser -- a page that does not load. These are in the order the request
travels, so the FIRST failure is the real one and everything under it is
a consequence. Fix from the top.
"""

import io
import os
import re
import socket
import ssl
import subprocess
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

GH_A = {'185.199.108.153', '185.199.109.153', '185.199.110.153', '185.199.111.153'}
PAGES_HOST = 'ammar-052.github.io'

OK, BAD, MEH = '  ok  ', ' FAIL ', ' note '
problems = []


def say(mark, what, detail=''):
    print('[%s] %s' % (mark, what))
    if detail:
        for line in str(detail).rstrip().split('\n'):
            print('         ' + line)
    if mark == BAD:
        problems.append(what)


def resolve(name, kind='A'):
    """Resolve without a DNS library -- nslookup is on every machine and
    adding a dependency to a zero-dependency project to read four numbers
    would be a poor trade."""
    try:
        out = subprocess.run(['nslookup', '-type=' + kind, name],
                             capture_output=True, text=True, timeout=25).stdout
    except Exception as e:                                   # noqa: BLE001
        return [], str(e)
    # Skip the resolver's own address, which appears first.
    body = out.split('Non-authoritative answer:')[-1]
    if kind == 'A':
        found = re.findall(r'Address(?:es)?:\s*([0-9.]+)', body)
        found += re.findall(r'^\s+([0-9]{1,3}(?:\.[0-9]{1,3}){3})\s*$', body, re.M)
    elif kind == 'CNAME':
        found = re.findall(r'canonical name = ([^\s]+)', body)
    else:
        found = re.findall(r'([0-9a-f:]{6,})', body)
    return [f.rstrip('.') for f in dict.fromkeys(found)], out


def http(url, host=None):
    try:
        out = subprocess.run(
            ['curl', '-s', '-o', os.devnull, '-w', '%{http_code} %{redirect_url}',
             '--max-time', '20', '-L', url],
            capture_output=True, text=True, timeout=40).stdout.strip()
        return out
    except Exception as e:                                   # noqa: BLE001
        return 'err ' + str(e)


def main():
    if len(sys.argv) < 2:
        print('usage: python -I tools/check-domain.py <domain>')
        return 2
    d = re.sub(r'^https?://', '', sys.argv[1].strip().lower()).strip('/')
    if d.startswith('www.'):
        d = d[4:]

    print('Checking ' + d)
    print('-' * 58)

    # ---- 1. the repository half, which is entirely in our hands --------
    cname_path = os.path.join(ROOT, 'CNAME')
    if not os.path.exists(cname_path):
        say(BAD, 'CNAME file missing',
            'GitHub Pages reads this file and only this file to learn the\n'
            'domain. Run: python -I tools/set-domain.py ' + d)
    else:
        got = io.open(cname_path, encoding='utf-8').read().strip()
        if got == d:
            say(OK, 'CNAME file says ' + got)
        else:
            say(BAD, 'CNAME file says "%s", not "%s"' % (got, d))

    index = io.open(os.path.join(ROOT, 'index.html'), encoding='utf-8').read()
    m = re.search(r'<link rel="canonical" href="(https://[^"]+?/)"', index)
    if m and m.group(1) == 'https://' + d + '/':
        say(OK, 'pages point at https://%s/' % d)
    else:
        say(BAD, 'pages still point at ' + (m.group(1) if m else '(not found)'),
            'Run: python -I tools/set-domain.py ' + d)

    stale = []
    for root, dirs, names in os.walk(ROOT):
        dirs[:] = [x for x in dirs if x not in ('.git', 'node_modules', 'data', 'desc')]
        for nm in names:
            if not nm.endswith(('.html', '.xml', '.txt')):
                continue
            p = os.path.join(root, nm)
            try:
                if 'ammar-052.github.io/darak-website' in io.open(p, encoding='utf-8').read():
                    stale.append(os.path.relpath(p, ROOT).replace(os.sep, '/'))
            except (UnicodeDecodeError, OSError):
                pass
    if stale:
        say(BAD, '%d file(s) still carry the old address' % len(stale),
            '\n'.join(stale[:8]))
    else:
        say(OK, 'no page still carries the old address')

    # ---- 2. DNS -------------------------------------------------------
    a, raw = resolve(d, 'A')
    hit = GH_A.intersection(a)
    if not a:
        say(BAD, 'the domain does not resolve at all',
            'Either it is not registered yet, or the A records are not in,\n'
            'or they have not spread yet. DOMAIN.md step 1.')
    elif len(hit) == 4:
        say(OK, 'all four GitHub A records are in place')
    elif hit:
        say(MEH, 'only %d of the 4 GitHub A records resolve' % len(hit),
            'found: ' + ', '.join(sorted(a)) + '\n'
            'It will work, but loses a load balancer. Add the missing ones.')
    else:
        say(BAD, 'resolves somewhere that is not GitHub Pages',
            'found: ' + ', '.join(sorted(a)) + '\n'
            'Probably the registrar parking page. Delete those records\n'
            'and put in the four from DOMAIN.md.')

    cn, _ = resolve('www.' + d, 'CNAME')
    if any(PAGES_HOST in c for c in cn):
        say(OK, 'www points at ' + PAGES_HOST)
    elif cn:
        say(MEH, 'www points at ' + ', '.join(cn) + ', not ' + PAGES_HOST)
    else:
        say(MEH, 'www has no CNAME',
            'The bare domain will work; www.' + d + ' will not.')

    # ---- 3. the certificate -------------------------------------------
    try:
        ctx = ssl.create_default_context()
        with socket.create_connection((d, 443), timeout=15) as raw_sock:
            with ctx.wrap_socket(raw_sock, server_hostname=d) as ss:
                cert = ss.getpeercert()
        names = {v for k, v in cert.get('subjectAltName', ()) if k == 'DNS'}
        if d in names or any(n.startswith('*.') and d.endswith(n[1:]) for n in names):
            say(OK, 'HTTPS certificate is valid for ' + d,
                'expires ' + str(cert.get('notAfter', '?')))
        else:
            say(BAD, 'certificate does not cover ' + d, 'covers: ' + ', '.join(sorted(names)))
    except ssl.SSLCertVerificationError as e:
        say(BAD, 'certificate not valid yet', str(e) + '\n'
            'Normal for the first minutes after setting the custom domain.\n'
            'GitHub is allowed up to 24 hours. Nothing to do but wait.')
    except OSError as e:
        say(MEH, 'nothing answering on HTTPS yet', str(e))

    # ---- 4. does it actually serve the site ----------------------------
    code = http('https://' + d + '/')
    if code.startswith('200'):
        say(OK, 'https://%s/ serves the site' % d)
    elif code.startswith('404'):
        say(BAD, 'https://%s/ answers 404' % d,
            'DNS is right and GitHub is answering, but it does not know\n'
            'this domain belongs to the repository. Either CNAME is not\n'
            'pushed, or Settings -> Pages -> Custom domain is not set.')
    else:
        say(MEH, 'https://%s/ -> %s' % (d, code))

    wcode = http('https://www.' + d + '/')
    if wcode.startswith('200'):
        say(OK, 'www redirects and serves')
    else:
        say(MEH, 'www.%s -> %s' % (d, wcode))

    print('-' * 58)
    if problems:
        print('%d thing(s) to fix. Work down from the first one: the rest\n'
              'are usually consequences of it.' % len(problems))
        return 1
    print('All good. The site is live on ' + d + '.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
