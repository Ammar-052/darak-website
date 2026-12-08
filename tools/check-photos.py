# -*- coding: utf-8 -*-
"""Prove the generated photo URLs actually resolve.

    python tools/check-photos.py [sample-size]

Reads assets/js/data.js the way the browser does, rebuilds each URL exactly as
DARAK.photoUrl() would, and HEADs it. Deliberately over-samples the listings
whose CDN segment differs from their broker reference, because that is the
case that was silently broken before: 327 of 901 listings were falling back to
the no-photo placeholder while still looking fine on a spot-check.

It also checks EVERY page and area photograph -- the hero, the Why Darak
picture, the bands on the inner pages, and the photo on each area tile. Those
are hand-picked single photos, so if one of their listings is ever de-listed
there is nothing to fall back on and a whole section goes blank. There are
only about twenty of them, so they are all checked every run, never sampled.
"""
import io
import json
import os
import random
import re
import sys
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(HERE, "assets", "js", "data.js")
N = int(sys.argv[1]) if len(sys.argv) > 1 else 60

src = io.open(DATA, encoding="utf-8").read()
base = re.search(r"photo_base:\s*'([^']+)'", src).group(1)

# the generator writes one listing per line as a bare JS object literal with
# unquoted keys; quote them so json can read it
rows = []
for line in re.findall(r"^    (\{code:.*?\}),?$", src, re.M):
    rows.append(json.loads(re.sub(r"([{,])([a-z_]+):", r'\1"\2":', line)))
print("listings in data.js: %d" % len(rows))

split = [r for r in rows if r.get("pref") != r.get("ref")]
same = [r for r in rows if r.get("pref") == r.get("ref")]
print("  pref != ref: %d   pref == ref: %d" % (len(split), len(same)))

random.seed(7)
pick = (random.sample(split, min(N // 2, len(split))) +
        random.sample(same, min(N - N // 2, len(same))))
print("checking %d listings (%d of them the risky kind)\n"
      % (len(pick), min(N // 2, len(split))))


def head(url):
    req = urllib.request.Request(url, method="HEAD")
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return r.status, int(r.headers.get("Content-Length") or 0)
    except urllib.error.HTTPError as e:
        return e.code, 0
    except Exception as e:
        return type(e).__name__, 0


def check(r):
    out = []
    for i, uuid in enumerate(r.get("imgs") or []):
        for size in ("668x452.webp", "original.jpg"):
            url = base + r["pref"] + "/" + uuid + "/" + size
            st, ln = head(url)
            out.append((r["code"], i, size, st, ln, url))
            if size == "668x452.webp" and st != 200:
                break          # no point asking for the big one too
    return out


# Every page / area photograph, stored as "<pref>/<uuid>".
singles = []
for key, val in re.findall(r"^  ([a-z]+_img): \"([^\"]+)\",", src, re.M):
    singles.append((key, val))
for mkey, mval in re.findall(r"id: \"([A-Za-z0-9]+)\",[^\n]*? img: \"([^\"]+)\"", src):
    singles.append(("tile " + mkey, mval))
missing = re.findall(r"id: \"([A-Za-z0-9]+)\",[^\n]*? img: null", src)
print("page/area photos: %d set, %d left without one (%s)"
      % (len(singles), len(missing), ", ".join(missing) or "none"))


def check_single(item):
    key, val = item
    out = []
    for size in ("668x452.webp", "original.jpg"):
        url = base + val + "/" + size
        st, ln = head(url)
        out.append((key, 0, size, st, ln, url))
        if size == "668x452.webp" and st != 200:
            break
    return out


results = []
with ThreadPoolExecutor(max_workers=12) as ex:
    for got in ex.map(check, pick):
        results.extend(got)
    for got in ex.map(check_single, singles):
        results.extend(got)

ok = [x for x in results if x[3] == 200 and x[4] > 500]
bad = [x for x in results if not (x[3] == 200 and x[4] > 500)]

print("photo URLs checked : %d" % len(results))
print("  served (200, >500 bytes) : %d" % len(ok))
print("  FAILED                   : %d" % len(bad))
for c, i, size, st, ln, url in bad[:12]:
    print("    code %s photo %d %-14s -> %s %s bytes" % (c, i, size, st, ln))
    print("      %s" % url)

if ok:
    card = [x[4] for x in ok if x[2].endswith("webp")]
    full = [x[4] for x in ok if x[2].endswith("jpg")]
    if card:
        print("\ncard webp : %d checked, avg %.0f KB"
              % (len(card), sum(card) / len(card) / 1024))
    if full:
        print("full jpg  : %d checked, avg %.0f KB"
              % (len(full), sum(full) / len(full) / 1024))

sys.exit(1 if bad else 0)
