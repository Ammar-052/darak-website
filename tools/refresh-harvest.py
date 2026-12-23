# -*- coding: utf-8 -*-
"""Fold a fresh reading of Darak's public profile into the harvest on disk.

    python -I tools/refresh-harvest.py <fresh.json> [<extra-photos.json>]
    python -I tools/build-data.py

<fresh.json> is what a visitor to propertyfinder.eg/en/broker/darak-madinaty-4316
sees on the day it is read:

    { "read": "2026-12-23T...", "listings": [...same shape as the harvest...],
      "photos": { "<id>": ["https://.../<pref>/<uuid>/...jpg", ...] } }

What it does, and does not do:

  * a listing we have never seen is ADDED;
  * a listing still on the profile is UPDATED (price, consultant, title,
    text, amenities) and stamped `seen` with the date of this reading;
  * a listing that is no longer on the profile is KEPT, with its old `seen`
    date. An advert comes down because the unit was sold, or because the paid
    slot ran out, and nothing in the profile says which. build-data.py turns
    an old `seen` into "availability to be confirmed"; a person decides.

The files it replaces are copied to harvest/before-<date>/ first.
"""
import io
import json
import os
import re
import shutil
import sys

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIST = os.path.join(HERE, 'harvest', 'darak-listings-harvest.json')
PHOT = os.path.join(HERE, 'harvest', 'darak-photos-full.json')
FIRST_READ = '2026-12-08'      # when the first 901 were read

UUID = re.compile(r'/listing/([^/]+)/([0-9a-f-]{36})/')


def load(p):
    return json.load(io.open(p, encoding='utf-8-sig'))


def save(p, x):
    io.open(p, 'w', encoding='utf-8', newline='\n').write(
        json.dumps(x, ensure_ascii=False, separators=(',', ':')))


def photo_set(urls):
    pref, ids = None, []
    for u in urls:
        m = UUID.search(u)
        if m and m.group(2) not in ids:
            pref = pref or m.group(1)
            ids.append(m.group(2))
    return {'pref': pref, 'imgs': ids} if ids else None


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    fresh = load(sys.argv[1])
    day = fresh['read'][:10]
    rows, photos = load(LIST), load(PHOT)

    # Half a reading is worse than none: it would mark real units as gone.
    if len(fresh['listings']) < len(rows) / 2:
        raise SystemExit('only %d listings read against %d on disk -- that is '
                         'an incomplete reading, nothing was changed'
                         % (len(fresh['listings']), len(rows)))

    keep = os.path.join(HERE, 'harvest', 'before-' + day)
    if not os.path.isdir(keep):
        os.makedirs(keep)
        shutil.copy2(LIST, keep)
        shutil.copy2(PHOT, keep)

    old = {str(r['id']): r for r in rows}
    new = {str(r['id']): r for r in fresh['listings']}
    added = changed = 0
    out = []
    for r in rows:
        k = str(r['id'])
        r.setdefault('seen', FIRST_READ)
        if k in new:
            n = dict(new[k])
            n['seen'] = day
            if any(r.get(f) != n.get(f) for f in n if f not in ('seen', 'imgs')):
                changed += 1
            r = n
        out.append(r)
    for k, n in new.items():
        if k not in old:
            n = dict(n)
            n['seen'] = day
            out.append(n)
            added += 1

    extra = dict(fresh.get('photos') or {})
    for p in sys.argv[2:]:
        extra.update(load(p))
    for k, urls in extra.items():
        got = photo_set(urls)
        if got:
            photos[k] = got

    save(LIST, out)
    save(PHOT, photos)
    print('%d on the profile on %s' % (len(new), day))
    print('  %d new, %d changed, %d no longer there (kept, to be confirmed)'
          % (added, changed, sum(1 for k in old if k not in new)))
    print('  %d photo sets refreshed; the old files are in %s'
          % (len(extra), os.path.relpath(keep, HERE)))


if __name__ == '__main__':
    main()
