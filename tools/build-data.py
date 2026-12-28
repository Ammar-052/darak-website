# -*- coding: utf-8 -*-
"""Generate assets/js/data.js from Darak's own Property Finder adverts.

The input is not an export Darak gave us. It was read off their public
broker profile at propertyfinder.eg/en/broker/darak-madinaty-4316, first
on 8 December 2026, last on 28 December 2026 (tools/refresh-harvest.py)
-- their own adverts, in both languages, as any visitor to that profile
sees them. See README section 3a.

    python tools/build-data.py

Input   harvest/darak-listings-harvest.json   (901 listings, both languages)
        harvest/darak-photos-full.json        every photo per listing
                                              (10,285; the listing export
                                              only carries 3 thumbnails each)
Output  assets/js/data.js                     taxonomy + card-level fields
        sitemap.xml                           every page and every unit
        assets/data/desc/<code>.json          long text and the full photo
                                              list, one file per listing,
                                              fetched only by property.html

WHY THE SPLIT: every page that lists properties loads data.js up front. The
descriptions are ~70% of the bytes and are only ever read on one page, so they
live in a file that page fetches on its own.

PHOTOS: stored as bare uuids, not URLs. Property Finder serves
  <cdn>/media/images/listing/<pref>/<uuid>/<size>
and the ?v= cache-buster is optional (checked: 200 either way), so the uuid
plus that path segment is everything needed. NOTE pref is NOT the listing's
ref: for 327 of the 901 the broker reference is Darak's own ("MZ-17250",
"148fur") while the CDN uses a separate media id, so pref is read out of the
harvested URL and never assumed. That is ~40 bytes a photo instead
of ~150. assets/js/ui.js photoUrl() rebuilds the URL, and treats any entry
containing "/" as a plain src so hand-added listings can use local files.

NOTHING HERE IS INVENTED. Every value is mapped from a field in the export;
where the export is silent (finishing, instalment breakdown, floor) the field
is left off rather than guessed.
"""
import collections
import datetime
import io
import json
import os
import re
import statistics
import sys

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HARVEST = os.path.join(HERE, "harvest", "darak-listings-harvest.json")
PHOTOS = os.path.join(HERE, "harvest", "darak-photos-full.json")
OUT_MAP = os.path.join(HERE, "sitemap.xml")

# Where the site is served from. Change this when the .com is connected
# and re-run, or the sitemap will point search engines at the old host.
SITE = "https://darakmadinaty.com/"

# The day the adverts were copied into the inventory (the units table), by
# tools/units-to-sql.js, which stamps every row it writes with this moment.
# ui.js asks the inventory for whatever was touched AFTER it. It is not the
# day of the last reading, and must not follow it: moved forward with every
# reading, it would hide each edit the team had made before that day and put
# the portal's older words back in front of customers.
IN_INVENTORY = '2026-12-23T10:18:07Z'

# The moment this catalogue was read.
BUILT = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
OUT_JS = os.path.join(HERE, "assets", "js", "data.js")
OUT_DESC = os.path.join(HERE, "assets", "data", "desc")

# ===========================================================================
# TAXONOMY  -- hand-maintained, but every id below is reachable from the data
# ===========================================================================

CITIES = [
    ('madinaty',  'مدينتي',            'Madinaty'),
    ('noor',      'مدينة نور',         'Noor City'),
    ('southmed',  'ساوث ميد',          'South Med'),
    ('celia',     'سيليا',             'Celia'),
    ('rehab',     'الرحاب',            'Al Rehab'),
    ('newcairo',  'القاهرة الجديدة',   'New Cairo'),
]

PURPOSES = [
    ('sale_cash',        'للبيع كاش',          'For sale — cash',        'sale'),
    ('sale_installment', 'للبيع بالتقسيط',     'For sale — instalments', 'sale'),
    ('rent_newlaw',      'للإيجار قانون جديد', 'For rent — new law',     'rent'),
    ('rent_furnished',   'للإيجار مفروش',      'For rent — furnished',   'rent'),
]

PURPOSE_GROUP = {p[0]: p[3] for p in PURPOSES}

# The fifth column is the family. ui.js groups the type filter by it, and
# the generator used to drop it -- which left families: [] pointing at
# nothing and the grouped filter silently flat.
TYPES = [
    ('apartment',  'شقة',          'Apartment',   'شقق',          'Apartments', 'residential'  ),
    ('duplex',     'دوبلكس',       'Duplex',      'دوبلكس',       'Duplexes', 'residential'  ),
    ('penthouse',  'بنتهاوس',      'Penthouse',   'بنتهاوس',      'Penthouses', 'residential'  ),
    ('villa',      'فيلا',         'Villa',       'فيلات',        'Villas', 'residential'  ),
    ('townhouse',  'تاون هاوس',    'Townhouse',   'تاون هاوس',    'Townhouses', 'residential'  ),
    ('twinhouse',  'توين هاوس',    'Twin house',  'توين هاوس',    'Twin houses', 'residential'  ),
    ('ivilla',     'آي فيلا',      'i-Villa',     'آي فيلا',      'i-Villas', 'residential'  ),
    ('chalet',     'شاليه',        'Chalet',      'شاليهات',      'Chalets', 'residential'  ),
    ('shop',       'محل تجاري',    'Shop',        'محلات تجارية', 'Shops', 'commercial'   ),
    ('office',     'مكتب إداري',   'Office',      'مكاتب إدارية', 'Offices', 'admin'        ),
    ('clinic',     'عيادة',        'Clinic',      'عيادات',       'Clinics', 'medical'      ),
    ('restaurant', 'مطعم',         'Restaurant',  'مطاعم',        'Restaurants', 'commercial'   ),
    ('cafe',       'كافتيريا',     'Cafeteria',   'كافيتريات',    'Cafeterias', 'commercial'   ),
    ('land',       'أرض',          'Land',        'أراضي',        'Land', 'land'         ),
]

# Madinaty's own areas. PRIVADO is the biggest single area in the export (219)
# and Property Finder files it under Madinaty, so it is an area here, not a
# separate city.
PHASES = [
    ('B1',  'المجموعة الأولى B1',   'Group B1'),
    ('B2',  'المجموعة الثانية B2',  'Group B2'),
    ('B3',  'المجموعة الثالثة B3',  'Group B3'),
    ('B4',  'المجموعة الرابعة B4',  'Group B4'),
    ('B5',  'المجموعة الخامسة B5',  'Group B5'),
    ('B6',  'المجموعة السادسة B6',  'Group B6'),
    ('B7',  'المجموعة السابعة B7',  'Group B7'),
    ('B8',  'المجموعة الثامنة B8',  'Group B8'),
    ('B9',  'المجموعة التاسعة B9',  'Group B9'),
    ('B10', 'المجموعة العاشرة B10', 'Group B10'),
    ('B11', 'المجموعة 11 B11',      'Group B11'),
    ('B12', 'المجموعة 12 B12',      'Group B12'),
    ('B13', 'المجموعة 13 B13',      'Group B13'),
    ('B14', 'المجموعة 14 B14',      'Group B14'),
    ('B15', 'المجموعة 15 B15',      'Group B15'),
    ('PRIVADO', 'بريفادو',          'Privado'),
    ('VG',  'فيلا جاردنز',          'Villa Gardens'),
    ('CRAFT', 'الكرافت زون',        'Craft Zone'),
    ('EASTHUB', 'إيست هاب',         'East Hub'),
    ('OPENAIR', 'أوبن إير مول',     'Open Air Mall'),
]

# id -> (ar, en).  The Arabic is Property Finder's own, read straight out of
# the export's parallel amn/amn_ar arrays, not translated here.
AMENITIES = [
    ('garden',    'حديقة خاصة',           'Private garden'),
    ('pool',      'مسبح خاص',             'Private pool'),
    ('pool_share','مسبح مشترك',           'Shared pool'),
    ('kids_pool', 'حوض سباحة للأطفال',    "Children's pool"),
    ('club',      'نادي اجتماعي',         'Clubhouse'),
    ('gym',       'صالة رياضة مشتركة',    'Shared gym'),
    ('spa',       'نادي صحي مشترك',       'Shared spa'),
    ('courts',    'ملاعب رياضية',         'Sports courts'),
    ('medical',   'مركز طبي',             'Medical centre'),
    ('parking',   'موقف مغطى',            'Covered parking'),
    ('elevator',  'مصعد',                 'Elevator'),
    ('elev_svc',  'مصعد خدمة',            'Service elevator'),
    ('lobby',     'ردهة في المبنى',       'Lobby in building'),
    ('view',      'مطل على معلم رئيسي',   'View of landmark'),
    ('view_water','مطل على بحيرات',       'View of water'),
    ('ac',        'تكييف مركزي',          'Central A/C'),
    ('kitchen',   'تجهيزات مطبخ',         'Kitchen appliances'),
    ('maids',     'غرفة خادمة',           'Maid\'s room'),
    ('study',     'غرفة دراسة',           'Study'),
    ('storage',   'غرفة تخزين',           'Storage room'),
    ('laundry',   'غرفة غسيل',            'Laundry room'),
    ('glazing',   'نوافذ زجاج مزدوج',     'Double glazed windows'),
    ('solar',     'ألواح طاقة شمسية',     'Solar panels'),
    ('roof',      'رووف خاص',             'Private roof'),
    ('security',  'أمن 24 ساعة',          '24h security'),
]

PF_AMENITY = {
    'Private Garden': 'garden', 'Private Pool': 'pool', 'Shared Pool': 'pool_share',
    "Children's Pool": 'kids_pool', 'Clubhouse': 'club', 'Shared Gym': 'gym',
    'Shared Spa': 'spa', 'Sports Courts': 'courts', 'Medical Center': 'medical',
    'Covered Parking': 'parking', 'Elevator': 'elevator',
    'Service Elevator': 'elev_svc', 'Lobby in Building': 'lobby',
    'View of Landmark': 'view', 'View of Water': 'view_water',
    'Central A/C': 'ac', 'Kitchen Appliances': 'kitchen', 'Maids Room': 'maids',
    'Study': 'study', 'Storage Room': 'storage', 'Laundry Room': 'laundry',
    'Double Glazed Windows': 'glazing', 'Solar Panels': 'solar',
}

PF_TYPE = {
    'Apartment': 'apartment', 'Villa': 'villa', 'Townhouse': 'townhouse',
    'Chalet': 'chalet', 'Shop': 'shop', 'Clinic': 'clinic',
    'Restaurant': 'restaurant', 'Cafeteria': 'cafe', 'Office Space': 'office',
    'iVilla': 'ivilla', 'Duplex': 'duplex', 'Penthouse': 'penthouse',
    'Twin House': 'twinhouse', 'Land': 'land',
}

# Property Finder's location label -> (city, area).  "Madinaty B12" and the
# VG1..VG5 villa-garden clusters are parsed, the rest are listed outright.
# Every North Coast row says South Med in its own title and sits under
# North Coast > Qesm Ad Dabaah > South Med in the location tree, so they are
# all the one city.
PF_LOC = {
    'Madinaty': ('madinaty', None),
    'Privado': ('madinaty', 'PRIVADO'),
    'Craft Zone': ('madinaty', 'CRAFT'),
    'East Hub Mall': ('madinaty', 'EASTHUB'),
    'Noor City': ('noor', None),
    'South Med': ('southmed', None),
    'North Coast Resorts': ('southmed', None),
    'Qesm Ad Dabaah': ('southmed', None),
}


def classify_location(loc):
    """-> (city, area, sub) ; sub keeps the exact label e.g. VG3."""
    if loc in PF_LOC:
        c, a = PF_LOC[loc]
        return c, a, None
    m = re.match(r'^Madinaty (B\d{1,2})$', loc or '')
    if m:
        return 'madinaty', m.group(1), None
    m = re.match(r'^VG(\d)$', loc or '')
    if m:
        return 'madinaty', 'VG', loc
    return None, None, None


def classify_purpose(r):
    """-> purpose id, from the export's own per / pay / furn fields."""
    if r.get('per') == 'monthly':
        return 'rent_furnished' if r.get('furn') in ('YES', 'PARTLY') else 'rent_newlaw'
    pay = r.get('pay') or []
    # instalments only -> the quoted price is the plan total, not a cash price
    if 'installments' in pay and 'cash' not in pay:
        return 'sale_installment'
    return 'sale_cash'


# ---------------------------------------------------------------------------
# WHAT THE PORTAL PUTS IN DARAK'S TEXT
#
# Property Finder blanks phone numbers inside a description and leaves
# "[contact details hidden]" where they were. On 799 of the 901 unit pages
# our own visitors were being told that Darak's number was hidden -- on
# Darak's site, under a button with the number on it. The marker goes, and so
# does the label left standing in front of nothing ("رقم الهاتف:").
# ---------------------------------------------------------------------------
HIDDEN = re.compile(r'\\?\[\s*(?:contact details hidden|تم إخفاء بيانات الاتصال)\s*\\?\]', re.I)
LABEL_ONLY = re.compile(
    r'^[\W_]*(?:(?:رقم|أرقام|ارقام|الهاتف|هاتف|التليفون|تليفون|الموبايل|موبايل|واتساب|واتس|اب|'
    r'للتواصل|والتواصل|التواصل|تواصل|اتصل|الاتصال|للاتصال|اتصال|للاستفسار|والاستفسار|الاستفسار|والاستعلام|للاستعلام|'
    r'والمعاينة|والمعاينه|المعاينة|المعاينه|للمعاينة|للمعاينه|للحجز|يرجى|برجاء|الواتساب|والواتساب|الرقم|رقمنا|'
    r'أو|او|و|على|عبر|بنا|الآن|معنا|بـ|ب|'
    r'phone|mobile|tel|call|contact|whatsapp|number|no|us|now|on|or|and|at|via|for|inquiries|details)'
    r'[\W_]*)*$', re.I)


def clean_text(t):
    out = []
    for line in (t or '').replace('\r\n', '\n').split('\n'):
        if HIDDEN.search(line):
            line = HIDDEN.sub('', line)
            line = re.sub(r'\\?\[\s*\\?\]|\(\s*\)', '', line)      # brackets round nothing
            line = re.sub(r'^\W*رقم الهاتف\s*:\s*(?=\()', '', line)
            line = line.strip(' \t\\-–—|:/،,_[]')
            if line.count('**') % 2:                             # half a bold mark
                line = line.replace('**', '')
            if LABEL_ONLY.match(line):
                continue
        out.append(line)
    return re.sub(r'\n{3,}', '\n\n', '\n'.join(out)).strip()


# ---------------------------------------------------------------------------
# VIEW, DIRECTION, FURNISHING
#
# Read from the advert's own TITLE, never guessed from the long text, and
# marked `said` so the page can say where it came from. What is already on
# disk is carried over untouched (see carry_over); this only fills in a
# listing that is new. The furnishing answer Darak's staff ticked on the
# portal (YES / PARTLY) is a real field, so it is used without a mark. "NO"
# is what the portal's form starts on, so it proves nothing and is ignored.
# ---------------------------------------------------------------------------
def read_title(p, r):
    t = '%s %s' % (p.get('title_ar') or '', p.get('title_en') or '')
    said = []
    if re.search(r'لاجون|بحير[ةه]|lagoon', t, re.I):
        p['view'] = 'lagoon'
    elif re.search(r'جاردن|حديق[ةه]|garden', t, re.I) and not re.search(r'villa\s*gardens?', t, re.I):
        p['view'] = 'garden'
    elif re.search(r'open\s*view|فيو\s*مفتوح|فيو\s*اوبن|أوبن\s*فيو', t, re.I):
        p['view'] = 'open'
    if p.get('view'):
        said.append('view')
    n = re.sub(r'بحير\w*', ' ', t)
    if re.search(r'بحر[يى]\s*شرق[يى]', n):
        p['aspect'] = 'north_east'
    elif re.search(r'بحر[يى]\s*غرب[يى]', n):
        p['aspect'] = 'north_west'
    elif re.search(r'(?<!\w)بحر[يى](?!\w)', n):
        p['aspect'] = 'north'
    if p.get('aspect'):
        said.append('aspect')
    if re.search(r'مفروش|بالفرش|furnished', t, re.I) and not re.search(r'غير\s*مفروش|unfurnished', t, re.I):
        p['furnished'] = 'full'
        said.append('furnished')
    if said:
        p['said'] = said


def ticked_furnishing(p, r):
    if not p.get('furnished'):
        v = {'YES': 'full', 'PARTLY': 'part'}.get(r.get('furn'))
        if v:
            p['furnished'] = v


CARRIED = ('view', 'aspect', 'furnished', 'said')


def on_disk():
    """The listings in the data.js that is there now, by code. Read with
    Node because the file is JavaScript, not JSON."""
    if not os.path.exists(OUT_JS):
        return {}
    import shutil
    import subprocess
    node = shutil.which('node') or r'C:\Program Files\nodejs\node.exe'
    js = ("global.window=global;require(process.argv[1]);"
          "process.stdout.write(JSON.stringify(DARAK_DATA.properties))")
    got = subprocess.run([node, '-e', js, OUT_JS], capture_output=True)
    if got.returncode:
        raise SystemExit('could not read %s:\n%s' % (OUT_JS, got.stderr.decode('utf-8', 'replace')))
    return {p['code']: p for p in json.loads(got.stdout.decode('utf-8'))}


FULL_PHOTOS = {}
if os.path.exists(PHOTOS):
    FULL_PHOTOS = json.load(io.open(PHOTOS, encoding='utf-8'))


def refuse_to_lose_anything(path, new_text):
    """Abort rather than write a data.js that is missing something the one
    on disk has.

    This script is the documented way to rebuild the catalogue, and running
    it on 15 December 2026 would have deleted four lists the site reads on
    every page (families, views, tiers, statuses) and stripped view,
    aspect, furnished and said from all 901 listings -- an enrichment pass
    that happened after this script was last touched and was never folded
    back into it. The sections are fixed. The per-listing fields are not:
    re-deriving them here would mean guessing at values that already exist
    and getting some of them subtly different, which is worse than not
    running.

    So the script stops and says exactly what it would have removed. A
    loud refusal is a far better failure than a quiet one, and the person
    who hits it learns in one line what three hours of git archaeology
    would otherwise have taught them.
    """
    if not os.path.exists(path):
        return True
    old = io.open(path, encoding='utf-8').read()

    old_keys = set(re.findall(r'^  ([a-z_]+):\s*\[', old, re.M))
    new_keys = set(re.findall(r'^  ([a-z_]+):\s*\[', new_text, re.M))
    lost_sections = sorted(old_keys - new_keys)

    def fields(txt):
        body = txt[txt.find('properties: ['):]
        return set(re.findall(r'[{,]([a-z_]+):', body))
    lost_fields = sorted(fields(old) - fields(new_text))

    if not lost_sections and not lost_fields:
        return True

    print()
    print('  REFUSING TO WRITE %s' % os.path.relpath(path, HERE))
    print('  The rebuild would have removed data that is on disk:')
    if lost_sections:
        print('    whole sections : ' + ', '.join(lost_sections))
    if lost_fields:
        print('    listing fields : ' + ', '.join(lost_fields))
    print()
    print('  Nothing was written. Either teach this script to produce them,')
    print('  or if the loss is genuinely intended, delete the file first.')
    print()
    return False


def main():
    rows = json.load(io.open(HARVEST, encoding='utf-8'))
    props, descs = [], {}
    was = on_disk()
    # The day of the latest reading. A listing last seen before it is no
    # longer advertised: kept, but its availability has to be confirmed.
    latest = max((r.get('seen') or '') for r in rows)
    skipped = collections.Counter()
    seen = set()

    for r in rows:
        code = r.get('id')
        if not code or code in seen:
            skipped['duplicate or no id'] += 1
            continue
        ptype = PF_TYPE.get(r.get('pt'))
        if not ptype:
            skipped['unmapped type: %s' % r.get('pt')] += 1
            continue
        city, area_id, sub = classify_location(r.get('loc'))
        if not city:
            skipped['unmapped location: %s' % r.get('loc')] += 1
            continue
        price = r.get('price')
        if not price:
            skipped['no price'] += 1
            continue
        seen.add(code)

        purpose = classify_purpose(r)
        p = collections.OrderedDict()
        p['code'] = int(code)
        p['ref'] = r.get('ref')          # Darak's own reference, as staff use it
        p['purpose'] = purpose
        p['type'] = ptype
        p['city'] = city
        if area_id:
            p['phase'] = area_id
        if sub:
            p['sub'] = sub
        p['area'] = r.get('size')
        if r.get('beds'):
            p['beds'] = r['beds']
        if r.get('baths'):
            p['baths'] = r['baths']

        if purpose.startswith('rent_'):
            p['rent'] = {'monthly': price}
        elif purpose == 'sale_installment':
            p['installment'] = {'total': price}
        else:
            p['price'] = price
            if 'installments' in (r.get('pay') or []):
                p['installment_available'] = True

        if r.get('comp', '').startswith('completed'):
            p['availability'] = 'now'
        if r.get('feat') or r.get('prem'):
            p['tier'] = 'featured'
        if latest and (r.get('seen') or '') < latest:
            p['check'] = latest
        if r.get('date'):
            p['added'] = r['date'][:10]
        if r.get('agent'):
            p['agent'] = r['agent']

        ams = [PF_AMENITY[a] for a in (r.get('amn') or []) if a in PF_AMENITY]
        if ams:
            p['amenities'] = sorted(set(ams))

        p['title_ar'] = (r.get('title_ar') or '').strip()
        p['title_en'] = (r.get('title_en') or '').strip()

        if p['code'] in was:
            for k in CARRIED:
                if k in was[p['code']]:
                    p[k] = was[p['code']][k]
        else:
            read_title(p, r)
        ticked_furnishing(p, r)

        # The listing export only carries the 3 thumbnails the results page
        # shows. FULL_PHOTOS, harvested separately from each unit's own page,
        # carries every photo the unit has -- 10,285 against 2,701. Prefer it
        # and fall back to the export only if a listing is missing from it.
        uuids, pref = [], None
        full = FULL_PHOTOS.get(str(code))
        if full and full.get('imgs'):
            pref = full.get('pref')
            uuids = list(full['imgs'])
        else:
            for u in (r.get('imgs') or []):
                m = re.search(r'/listing/([^/]+)/([0-9a-f-]{36})/', u)
                if m:
                    pref = pref or m.group(1)
                    uuids.append(m.group(2))
        if pref:
            p['pref'] = pref
        if uuids:
            p['imgs'] = uuids
        # What Property Finder says the unit has. Equal to len(imgs) now that
        # the full harvest is in; kept so the unit page can still be honest if
        # a future import is partial again.
        p['nimg'] = max(r.get('nimg') or 0, len(uuids))

        props.append(p)
        descs[str(p['code'])] = {
            'ar': clean_text(r.get('desc_ar')),
            'en': clean_text(r.get('desc_en')),
            # Every photo of this unit. A card only ever shows the first few,
            # so data.js keeps CARD_PHOTOS of them and the rest travel here,
            # in the file the property page fetches anyway. Without the split
            # the 10,285 uuids alone add ~400 KB to the file every list page
            # has to download before it can draw anything.
            'imgs': list(p.get('imgs') or []),
            'pref': p.get('pref') or '',
        }
        if len(p.get('imgs') or []) > CARD_PHOTOS:
            p['imgs'] = p['imgs'][:CARD_PHOTOS]

    # newest first, featured floated up -- the order the grid shows by default
    props.sort(key=lambda x: (not x.get('tier'), x.get('added') or ''),
               reverse=False)
    audit_prices(props)

    props.sort(key=lambda x: x.get('added') or '', reverse=True)

    write_js(props)
    write_sitemap(props)

    # One file per listing. The whole set is 3.6 MB -- far too much to fetch to
    # show one page -- but a single listing's text is ~4 KB, so the detail page
    # pulls exactly the one it needs.
    os.makedirs(OUT_DESC, exist_ok=True)
    for old in os.listdir(OUT_DESC):
        if old.endswith('.json'):
            os.remove(os.path.join(OUT_DESC, old))
    for code, d in descs.items():
        io.open(os.path.join(OUT_DESC, code + '.json'), 'w',
                encoding='utf-8', newline='\n').write(
            json.dumps(d, ensure_ascii=False, separators=(',', ':')))

    report(props, skipped, descs)


# ---------------------------------------------------------------------------
# AREA PHOTOGRAPHY
#
# One real photograph per area, chosen by eye from Darak's own listing photos
# and keyed by the unit it belongs to: (listing code, which photo of that
# unit). Every one of these is a picture taken inside the area it labels --
# an aerial of the group, its street, its clubhouse -- so a tile never shows
# a place the visitor is not actually looking at.
#
# To change one, put a different code here and re-run this script. If the
# listing has since been sold and dropped out of the export, the generator
# says so and falls back to the first photo of the biggest listing in that
# area, so a tile is never left blank.
# ---------------------------------------------------------------------------
AREA_PHOTO = {
    'B1':      ('115435635', 0),   # the group at dusk, lit street and lawn
    'B2':      ('131344556', 0),   # garden terrace under the trees
    'B3':      ('124303794', 0),   # planted garden between the blocks
    'B6':      ('118277666', 0),   # lawn and palms in front of the blocks
    'B7':      ('97150206',  0),   # garden path through the group
    'B8':      ('97132415',  0),   # the newer blocks, open green in front
    'B10':     ('97431882',  0),   # the main street with its palm line
    'B11':     ('126783518', 0),   # flame trees in flower along the walk
    'B12':     ('115440760', 0),   # the group lit up at nightfall
    'B15':     ('97716461',  0),   # the wide boulevard through B15
    'VG':      ('130294557', 0),   # a Villa Gardens house and its pool
    'PRIVADO': ('97132405',  0),   # pool and lawn from a Privado terrace
    'CRAFT':   ('130288004', 0),   # the Craft Zone shopfronts in the evening
    'EASTHUB': ('130287930', 1),   # a cafe terrace at East Hub
    # whole projects, not Madinaty groups
    'noor':     ('114615181', 0),  # a Noor City house
    'southmed': ('97132493',  0),  # the beach and marina at South Med
}

# The large photographs the pages lead with, keyed the way the markup asks
# for them: <img data-photo="hero"> reads hero_img, data-photo="about" reads
# about_img, and so on. Same rule as AREA_PHOTO -- (listing code, which
# photo of it) -- and all of them are Darak's own pictures of Madinaty.
PAGE_PHOTOS = {
    'hero':    ('130286573', 2),   # sunset over Madinaty's central green
    'why':     ('122707557', 0),   # the city from a high floor, rooftop to horizon
    'about':   ('115440760', 0),   # the blocks lit up at nightfall
    'contact': ('130288004', 0),   # the Craft Zone shopfronts in the evening
    'sell':    ('100084497', 1),   # a group from above, the way a buyer sees it

    # Added later, picked the same way -- a contact sheet of the first two
    # photographs of the forty best-shot listings, looked at rather than
    # guessed from a filename.
    'browse':  ('116224004', 0),   # over the green, blocks on every side
    'owners':  ('126225945', 0),   # an empty, bright living room ready to show
    'services':('125380117', 0),   # a finished reception, the standard we sell at
    'lost':    ('130286335', 1),   # a garden path under the trees, for the 404
}


# ---------------------------------------------------------------------------
# THE SIX SECTIONS THIS SCRIPT USED TO DELETE
# ---------------------------------------------------------------------------
# families, views, aspects, furnishings, tiers and statuses are read by
# ui.js on every page -- byId(DATA().tiers, ...) and friends -- and this
# script did not emit a single one of them. data.js says "GENERATED FILE.
# Do not hand-edit: run python tools/build-data.py" at the top, so the one
# documented way to rebuild the catalogue silently removed four of the
# lists the site runs on, and the prose explaining the other two.
#
# Nobody had run it since those sections were added, which is the only
# reason the site was still standing.
#
# They are literals rather than generated rows because none of them comes
# from Property Finder: they are decisions about how this brokerage talks
# about property, and a decision belongs in the source, not in a scrape.
# Copied byte-for-byte from the data.js that is live, so a rebuild
# reproduces what is running rather than something close to it.

FAMILIES_BLOCK = r"""
  /* ------------------------------------------------------------------
     THE FOUR FAMILIES

     Fourteen property types in one row is a list, not a choice: nobody
     reads to the end of it, and "office" sits next to "chalet" as though
     those were alternatives somebody weighs against each other. Wael
     asked for the families, and they are how an Egyptian broker actually
     speaks -- a caller says "I want administrative", then narrows.

     "land" is in none of the four on purpose. A plot is not residential
     until somebody says what goes on it, and filing it under a family it
     has not earned would be a guess shown as a fact. It has its own, and
     a family with no units in it is never drawn.
  ------------------------------------------------------------------ */
  families: [
    { id: "residential", ar: "سكني",  en: "Residential",    icon: "home" },
    { id: "commercial",  ar: "تجاري", en: "Commercial",     icon: "store" },
    { id: "admin",       ar: "إداري", en: "Administrative", icon: "building" },
    { id: "medical",     ar: "طبي",   en: "Medical",        icon: "plus" },
    { id: "land",        ar: "أراضي", en: "Land",           icon: "tree" }
  ],"""

VIEWS_TO_STATUSES_BLOCK = r"""
  /* ---- what the windows look at --------------------------------------
     One value: the view an agent would name first if you asked on the
     phone. A ground-floor flat with its own garden counts as "garden" --
     a buyer typing جاردن means both and would be annoyed to be shown one
     and not the other. */
  views: [
    { id: "garden",    ar: "جاردن / حديقة",      en: "Garden" },
    { id: "lagoon",    ar: "لاجون / بحيرة",      en: "Lagoon" },
    { id: "pool",      ar: "حمام سباحة",         en: "Pool" },
    { id: "club",      ar: "النادي",             en: "Club" },
    { id: "landscape", ar: "لاندسكيب",           en: "Landscape" },
    { id: "open",      ar: "فيو مفتوح",          en: "Open" },
    { id: "street",    ar: "الشارع",             en: "Street" },
    { id: "inner",     ar: "داخلي",              en: "Inner / courtyard" }
  ],

  /* ---- which way it faces ---------------------------------------------
     بحري is the one people ask for by name: a north-facing flat catches
     the prevailing north wind, so the air moves through it all day. That
     is a real thing in Cairo, not a superstition, and until now Darak had
     no way to record it. */
  aspects: [
    { id: "north",      ar: "بحري (شمالي)",   en: "North" },
    { id: "north_east", ar: "بحري شرقي",      en: "North-east" },
    { id: "north_west", ar: "بحري غربي",      en: "North-west" },
    { id: "east",       ar: "شرقي",           en: "East" },
    { id: "west",       ar: "غربي",           en: "West" },
    { id: "south",      ar: "قبلي (جنوبي)",   en: "South" },
    { id: "south_east", ar: "قبلي شرقي",      en: "South-east" },
    { id: "south_west", ar: "قبلي غربي",      en: "South-west" }
  ],

  /* ---- what comes with it ---------------------------------------------- */
  furnishings: [
    { id: "full",       ar: "مفروشة بالكامل",      en: "Fully furnished" },
    { id: "part",       ar: "مفروشة جزئياً",       en: "Part-furnished" },
    { id: "appliances", ar: "بالأجهزة فقط",        en: "Appliances only" },
    { id: "none",       ar: "غير مفروشة",          en: "Unfurnished" }
  ],

  /* ---- 901 listings, generated ---- */
  /* ---------------------- WHAT AN ADVERT COSTS -------------------------
     The three places an advert can sit, in the trade's own words. These
     are Property Finder's tiers -- the portal this catalogue was imported
     from -- so the words mean the same thing to Darak's staff as they do
     on the screen where they buy the upgrade:

       Standard   the advert everybody gets. Free. Sorts last.
       Featured   paid. Sorts above Standard.
       Premium    paid, dearer. Sorts above Featured, top of the page.

     rank is what the sort uses. It is a number rather than an order in
     this list so that adding a tier later cannot silently reshuffle the
     search results.

     An upgrade is a WINDOW, not a property of the flat: it is bought for
     7, 15 or 30 days and then it lapses. That is why a listing carries
     tier_until as well as tier -- without the date there is no way to
     answer "is this still costing us money", which is the whole reason
     the desk page exists. A tier with no date is treated as still running
     and flagged as needing one, never as expired: guessing it lapsed
     would quietly demote an advert somebody paid for.
  -------------------------------------------------------------------- */
  tiers: [
    { id: "standard", ar: "عادي",    en: "Standard", rank: 0, paid: false },
    { id: "featured", ar: "مميز",    en: "Featured", rank: 1, paid: true  },
    { id: "premium",  ar: "بريميوم", en: "Premium",  rank: 2, paid: true  }
  ],

  /* ------------------------ WHERE A UNIT IS UP TO ----------------------
     A flat that is sold and still being advertised is the one mistake
     here that costs money twice: the upgrade is being paid for, and the
     buyer who calls about it is told it is gone. Every unit therefore has
     a state, and the desk page cross-checks it against the tier.

     "live" is the absence of this field, so nothing had to be rewritten
     to introduce it, and a listing can never be accidentally hidden by a
     state nobody set. open: false means it should not be on sale.
  -------------------------------------------------------------------- */
  statuses: [
    { id: "live",      ar: "معروضة",        en: "Live",      open: true  },
    { id: "reserved",  ar: "محجوزة",        en: "Reserved",  open: false },
    { id: "sold",      ar: "اتباعت",        en: "Sold",      open: false },
    { id: "rented",    ar: "اتأجرت",        en: "Rented",    open: false },
    { id: "withdrawn", ar: "اتسحبت",        en: "Withdrawn", open: false }
  ],"""


# How many of a unit's photos data.js carries. Cards swipe through these;
# the property page fetches the full set with the description.
#
# TWO, not five, and the difference is 86 KB on every page load.
#
# This said 5 while the data.js in the repository held 2, because somebody
# tuned the file by hand and never came back to the script -- so the next
# person to run a rebuild silently undid the saving, which is exactly what
# happened on 15 December 2026.
#
# The reason two is enough: a uuid is random hex, the one kind of text gzip
# cannot compress, so every extra one costs its full weight on every page
# whether or not anybody looks at it. Two is all a card needs to show it
# has a gallery; the rest arrive from assets/data/desc/<code>.json when
# somebody actually swipes (ui.js galMore) or opens the unit page.
CARD_PHOTOS = 2


# ---------------------------------------------------------------------------
# PRICE CORRECTIONS AND THE OUTLIER GUARD
#
# Property Finder listings are typed by people in a hurry, and a slipped zero
# makes it onto a public page looking exactly like a real number. One of them
# was live on this site: a 140 m2 furnished flat in B10 advertised at 700,000
# EGP A MONTH, when the two comparable flats in the same group let for 45,000
# and 50,000.
#
# So prices are not trusted blindly any more. Two mechanisms:
#
#   PRICE_FIXES      corrections where the listing's OWN description proves
#                    the right figures. Each one quotes the evidence. These
#                    are applied silently because they are not judgement
#                    calls -- the advert itself says so.
#
#   PRICE_UNKNOWN    listings whose price is clearly impossible but where
#                    nothing establishes the real one. The listing stays;
#                    the number does not. The page says "price on request",
#                    which is the truth.
#
# And then a guard that runs on EVERY build: price per square metre is
# compared against the median for its purpose group and property type, and
# anything four times over or a quarter under is suppressed the same way and
# reported loudly. A new import with a new slipped zero cannot quietly reach
# the site. Being wrong about a price is worse than being quiet about one:
# a buyer who drives to Madinaty on a number that was never real does not
# come back.
# ---------------------------------------------------------------------------

PRICE_FIXES = {
    # "إجمالي العقد : 4,135,000 / مطلوب : 1,750,000 فقط والباقي ممتدة حتى 2036"
    # -- the advert states the contract total, the down payment and the end of
    # the plan. It was imported as a CASH sale priced at the down payment,
    # which made a 4.1M flat look like a 1.75M one. It is an instalment sale.
    122438739: {
        'purpose': 'sale_installment',
        'drop': ['price'],
        'installment': {'total': 4135000, 'down': 1750000, 'years': 10},
        'why': 'advert states total 4,135,000 and down 1,750,000 until 2036; '
               'imported as a cash sale priced at the down payment',
    },
    # "المطلوب مقدم: 2,150,000 جنيه فقط والباقي أقساط مريحة حتى عام 2034"
    # -- the stated down payment (2,150,000) is LARGER than the price it was
    # imported with (1,800,000), which settles it: 1,800,000 was never the
    # price of the flat. The total is not stated, so none is invented.
    97718753: {
        'purpose': 'sale_installment',
        'drop': ['price'],
        'installment': {'down': 2150000, 'years': 8},
        'why': 'advert asks 2,150,000 down until 2034, more than the 1,800,000 '
               'it was imported at; no total stated, so none is claimed',
    },
}

PRICE_UNKNOWN = {
    98007558: 'listed at 700,000 EGP/month for a 140 m2 furnished flat in B10. '
              'The two comparable B10 flats let for 45,000 and 50,000 and the '
              'description promises nothing that could justify fifteen times '
              'the going rate. Almost certainly 70,000 with a slipped zero, '
              'but "almost certainly" is not good enough to publish.',
    106858357: 'listed at 1,700,000 for an 82 m2 flat in Noor, where the four '
               'comparable 82 m2 flats run 4.1M-4.5M. Reads like a down '
               'payment, but unlike the two corrected listings this advert '
               'never states its own figures, so there is nothing to correct '
               'it to.',
}

# A listing is suppressed when its price per m2 is this many times the median
# for its bucket, or this fraction of it. Four times is deliberately loose:
# a top-floor villa with a pool really can be twice the median, and the job
# here is to catch slipped zeros, not to second-guess Darak's pricing.
OUTLIER_HIGH = 4.0
OUTLIER_LOW = 0.25
OUTLIER_MIN_BUCKET = 8      # below this there is no median worth trusting


def _headline(p):
    """The figure a unit is advertised at, on its own axis."""
    grp = PURPOSE_GROUP.get(p.get('purpose'))
    if grp == 'rent':
        return (p.get('rent') or {}).get('monthly')
    if p.get('purpose') == 'sale_installment':
        return (p.get('installment') or {}).get('total')
    return p.get('price')


def _suppress(p, why, log):
    """Keep the listing, drop the number."""
    p.pop('price', None)
    if 'installment' in p:
        p['installment'].pop('total', None)
        p['installment'].pop('monthly', None)
        if not p['installment']:
            p.pop('installment')
    if 'rent' in p:
        p['rent'].pop('monthly', None)
        if not p['rent']:
            p.pop('rent')
    p['ask'] = True
    log.append((p['code'], why))


def audit_prices(props):
    """Apply the audited corrections, then catch anything new."""
    fixed, hidden, caught = [], [], []

    by_code = {p['code']: p for p in props}

    for code, fix in PRICE_FIXES.items():
        p = by_code.get(code)
        if p is None:
            print('  ! PRICE_FIXES has %s, which is no longer in the export '
                  '-- drop the entry' % code)
            continue
        if 'purpose' in fix:
            p['purpose'] = fix['purpose']
        for key in fix.get('drop', []):
            p.pop(key, None)
        if 'installment' in fix:
            p['installment'] = dict(fix['installment'])
        if 'rent' in fix:
            p['rent'] = dict(fix['rent'])
        fixed.append((code, fix['why']))

    for code, why in PRICE_UNKNOWN.items():
        p = by_code.get(code)
        if p is None:
            print('  ! PRICE_UNKNOWN has %s, which is no longer in the export '
                  '-- drop the entry' % code)
            continue
        _suppress(p, why, hidden)

    # --- the guard -----------------------------------------------------
    buckets = collections.defaultdict(list)
    for p in props:
        if p.get('ask'):
            continue
        v, a = _headline(p), p.get('area')
        if v and a and a > 0:
            buckets[(PURPOSE_GROUP.get(p.get('purpose')), p.get('type'))].append((v / a, p))

    for key, group in sorted(buckets.items()):
        if len(group) < OUTLIER_MIN_BUCKET:
            continue
        med = statistics.median([ppm for ppm, _ in group])
        if not med:
            continue
        for ppm, p in group:
            ratio = ppm / med
            if ratio >= OUTLIER_HIGH or ratio <= OUTLIER_LOW:
                _suppress(p, 'automatic: %.1fx the median %s %s price per m2 '
                               '(%.0f against %.0f)'
                          % (ratio, key[0], key[1], ppm, med), caught)

    print()
    print('  price audit')
    print('    corrected from the advert text : %d' % len(fixed))
    for code, why in fixed:
        print('      %s  %s' % (code, why))
    print('    price withheld, known bad      : %d' % len(hidden))
    for code, why in hidden:
        print('      %s  %s' % (code, why.split('.')[0]))
    print('    price withheld by the guard    : %d' % len(caught))
    for code, why in caught:
        print('      %s  %s' % (code, why))
    if caught:
        print()
        print('    ^ NEW outliers. Check each against its advert. If the price')
        print('      is real, raise OUTLIER_HIGH or record it; if it is a typo,')
        print('      ask Darak and add it to PRICE_FIXES.')
    print()
    return len(fixed), len(hidden), len(caught)


def write_sitemap(props):
    """Every page a search engine should know about, units included.

    One HTML file serves all 901 units, so without this a crawler would only
    ever find property.html with no code on it -- a page that shows "unit not
    found". These URLs are the actual units, and Google renders the page
    before indexing, so each one is indexed on its own content.
    """
    pages = [
        ("", "daily", "1.0"),
        ("properties.html", "daily", "0.9"),
        ("add-property.html", "monthly", "0.8"),
        ("prices.html", "daily", "0.9"),
        ("contact.html", "monthly", "0.7"),
        ("about.html", "monthly", "0.6"),
    ]
    L = ['<?xml version="1.0" encoding="UTF-8"?>',
         "<!-- GENERATED by tools/build-data.py. Do not hand-edit: it is",
         "     rewritten, units and all, every time the catalogue is rebuilt.",
         "     The host comes from SITE at the top of that script. -->",
         '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"',
         '        xmlns:xhtml="http://www.w3.org/1999/xhtml">']

    def alts(loc):
        """Both languages of one page, declared the way a sitemap declares
        them. The pages carry the same three <link rel="alternate"> tags;
        a sitemap that disagreed with the pages would be worse than one
        that said nothing, so these are generated from the same rule."""
        join = "&amp;" if "?" in loc else "?"
        return ("".join(
            '<xhtml:link rel="alternate" hreflang="%s" href="%s%slang=%s"/>'
            % (lg, loc, join, lg) for lg in ("ar", "en"))
            + '<xhtml:link rel="alternate" hreflang="x-default" href="%s"/>' % loc)

    for path, freq, pri in pages:
        loc = "%s%s" % (SITE, path)
        L.append("  <url><loc>%s</loc>%s<changefreq>%s</changefreq>"
                 "<priority>%s</priority></url>" % (loc, alts(loc), freq, pri))
    for p in props:
        loc = ("%sproperty.html?code=%s" % (SITE, p["code"])).replace("&", "&amp;")
        lastmod = (p.get("added") or "")[:10]
        L.append("  <url><loc>%s</loc>%s%s<changefreq>weekly</changefreq>"
                 "<priority>0.7</priority></url>"
                 % (loc, alts(loc),
                    "<lastmod>%s</lastmod>" % lastmod if len(lastmod) == 10 else ""))
    L.append("</urlset>")
    io.open(OUT_MAP, "w", encoding="utf-8", newline="\n").write("\n".join(L) + "\n")
    print("wrote %s  (%d urls: %d pages + %d units)"
          % (os.path.relpath(OUT_MAP, HERE), len(pages) + len(props),
             len(pages), len(props)))
    # What is read from the adverts' own words, then the pages for each search
    # ("شقق للبيع في مدينتي", "شقق B12"), which add themselves to the sitemap.
    import subprocess
    for tool in ("read-facts.js", "build-pages.js"):
        try:
            r = subprocess.run(["node", os.path.join(HERE, "tools", tool)], capture_output=True, text=True, encoding="utf-8", cwd=HERE)
            print((r.stdout.strip().split("\n") or [""])[0] if r.returncode == 0 else "!! %s failed: %s" % (tool, r.stderr[-300:]))
        except OSError:
            print("!! Node.js is not here: run  node tools/%s  by hand" % tool)


def jsval(v):
    return json.dumps(v, ensure_ascii=False, separators=(',', ':'))


def area_photo(props, key, fallback_test=None):
    """Resolve an AREA_PHOTO entry to the '<pref>/<uuid>' a tile needs.

    Returns None if the chosen listing has left the export and no fallback
    is possible, so the caller can leave the tile without a photo rather
    than point it at nothing.
    """
    pick = AREA_PHOTO.get(key) if key else None
    if pick:
        code, idx = pick
        for p in props:
            if str(p['code']) == code and len(p.get('imgs') or []) > idx:
                return p['pref'] + '/' + p['imgs'][idx]
        print('  ! area photo for %s: listing %s is gone from the export'
              % (key, code))
    if fallback_test:
        cands = [p for p in props if p.get('imgs') and fallback_test(p)]
        if cands:
            p = max(cands, key=lambda p: len(p['imgs']))
            print('  . area photo for %s: fell back to listing %s'
                  % (key, p['code']))
            return p['pref'] + '/' + p['imgs'][0]
    return None


def one_photo(props, pick):
    code, idx = pick
    for p in props:
        if str(p['code']) == code and len(p.get('imgs') or []) > idx:
            return p['pref'] + '/' + p['imgs'][idx]
    print('  ! feature photo: listing %s is gone from the export' % code)
    return None


def write_js(props):
    L = []
    A = L.append
    A("/* ==========================================================================")
    A("   DARAK -- PROPERTY DATA")
    A("")
    A("   GENERATED FILE. Do not hand-edit: run  python tools/build-data.py")
    A("   Source: Darak's own adverts, read off their public Property Finder")
    A("   broker profile -- \"Darak Madinaty\", #4316 -- in both languages, last")
    A("   on %s. Darak did not hand over a file and nothing here was" % BUILT[:10])
    A("   written by us: every listing on this site is an advert Darak had")
    A("   already published under their own name. README section 3a has the")
    A("   links and says how to re-check any single one of them.")
    A("")
    A("   To add a listing of your own, or to put an offer on one of these, use")
    A("   admin.html -- it writes assets/js/extras.js, which loads after this")
    A("   file and is merged on top of it. That file is never overwritten here.")
    A("")
    A("   Photos are stored as bare uuids; DARAK.photoUrl() in ui.js turns them")
    A("   into CDN URLs. Each listing keeps its first TWO here, and no more, for")
    A("   a reason worth knowing before you put five back: a uuid is random hex,")
    A("   which is the one kind of text gzip cannot compress, so every extra one")
    A("   costs its full weight on every page load whether or not anybody looks")
    A("   at it. Five each came to 113 KB on the wire. Two is enough to show a")
    A("   card has a gallery; the rest arrive from assets/data/desc/<code>.json")
    A("   when somebody actually swipes (ui.js galMore) or opens the unit page.")
    A("   That file also holds the long description. nimg is the honest total")
    A("   either way, so the \"+N photos\" label never lies.")
    A("   ======================================================================== */")
    A("window.DARAK_DATA = {")
    A("")
    A("  built_at: %s," % jsval(BUILT))
    A("  // The inventory is asked for what the team touched after this moment.")
    A("  // Set in tools/build-data.py; it does not move with a new reading.")
    A("  live_since: %s," % jsval(IN_INVENTORY))
    A("  photo_base: 'https://static.shared.propertyfinder.eg/media/images/listing/',")
    A("")
    A("  // The photographs the pages lead with, as '<pref>/<uuid>'. An")
    A("  // <img data-photo=\"hero\"> picks up hero_img; DARAK.cdn() in ui.js")
    A("  // turns the value into a URL at the size that element needs. Put a")
    A("  // path of your own here (assets/img/...) and it is used as-is.")
    for key in sorted(PAGE_PHOTOS):
        A("  %s_img: %s," % (key, jsval(one_photo(props, PAGE_PHOTOS[key]))))
    A("")
    A("  cities: [")
    for i, (a, ar, en) in enumerate(CITIES):
        img = area_photo(props, a, (lambda cid: lambda p: p.get('city') == cid)(a))
        A("    { id: %-12s ar: %-22s en: %-20s img: %s }%s" % (
            jsval(a) + ',', jsval(ar) + ',', jsval(en) + ',', jsval(img),
            ',' if i < len(CITIES) - 1 else ''))
    A("  ],")
    A("")
    A("  purposes: [")
    for i, (a, ar, en, g) in enumerate(PURPOSES):
        A("    { id: %-20s ar: %-24s en: %-28s group: %s }%s" % (
            jsval(a) + ',', jsval(ar) + ',', jsval(en) + ',', jsval(g),
            ',' if i < len(PURPOSES) - 1 else ''))
    A("  ],")
    A(FAMILIES_BLOCK)
    A("")
    A("  types: [")
    for i, (a, ar, en, par, pen, fam) in enumerate(TYPES):
        A("    { id: %-13s ar: %-16s en: %-14s plural_ar: %-18s plural_en: %s, family: %s }%s" % (
            jsval(a) + ',', jsval(ar) + ',', jsval(en) + ',', jsval(par) + ',',
            jsval(pen), jsval(fam), ',' if i < len(TYPES) - 1 else ''))
    A("  ],")
    A("")
    A("  // Madinaty's own areas. The zone map in assets/js/zones.js draws one")
    A("  // tile per entry, so keep that layout in step when you add one.")
    A("  phases: [")
    for i, (a, ar, en) in enumerate(PHASES):
        img = area_photo(props, a, (lambda pid: lambda p: p.get('phase') == pid)(a))
        A("    { id: %-11s ar: %-24s en: %-18s city: 'madinaty', img: %s }%s" % (
            jsval(a) + ',', jsval(ar) + ',', jsval(en) + ',', jsval(img),
            ',' if i < len(PHASES) - 1 else ''))
    A("  ],")
    A("")
    A("  amenities: [")
    for i, (a, ar, en) in enumerate(AMENITIES):
        A("    { id: %-13s ar: %-24s en: %s }%s" % (
            jsval(a) + ',', jsval(ar) + ',', jsval(en),
            ',' if i < len(AMENITIES) - 1 else ''))
    A("  ],")
    A("")
    A("  finishings: [")
    for i, (a, ar, en) in enumerate([
            ('red_brick', 'طوب أحمر', 'Core & shell'),
            ('semi', 'نصف تشطيب', 'Semi-finished'),
            ('company', 'تشطيب الشركة', 'Developer finish'),
            ('standard', 'تشطيب عادي', 'Standard'),
            ('special', 'تشطيب خاص', 'Custom finish'),
            ('super_lux', 'سوبر لوكس', 'Super lux'),
            ('ultra', 'ألترا سوبر لوكس', 'Ultra super lux'),
            ('smart', 'سمارت هوم متكامل', 'Full smart home')]):
        A("    { id: %-13s ar: %-22s en: %s }%s" % (
            jsval(a) + ',', jsval(ar) + ',', jsval(en), ',' if i < 7 else ''))
    A("  ],")
    A("")
    A("  floors: [")
    fl = [('0', 'أرضي', 'Ground'), ('1', 'الأول', '1st'), ('2', 'الثاني', '2nd'),
          ('3', 'الثالث', '3rd'), ('4', 'الرابع', '4th'), ('5', 'الخامس', '5th'),
          ('6', 'السادس', '6th'), ('7', 'السابع', '7th'), ('typ', 'متكرر', 'Typical floor')]
    for i, (a, ar, en) in enumerate(fl):
        A("    { id: %-5s ar: %-12s en: %s }%s" % (
            jsval(a) + ',', jsval(ar) + ',', jsval(en), ',' if i < len(fl) - 1 else ''))
    A("  ],")
    A(VIEWS_TO_STATUSES_BLOCK)
    A("")
    A("  /* ---- %d listings, generated ---- */" % len(props))
    A("  properties: [")
    for i, p in enumerate(props):
        body = ','.join('%s:%s' % (k, jsval(v)) for k, v in p.items())
        A("    {%s}%s" % (body, ',' if i < len(props) - 1 else ''))
    A("  ]")
    A("};")
    A("")
    text = '\n'.join(L)
    if not refuse_to_lose_anything(OUT_JS, text):
        raise SystemExit(1)
    io.open(OUT_JS, 'w', encoding='utf-8', newline='\n').write(text)


def report(props, skipped, descs):
    sys.stdout.reconfigure(encoding='utf-8')
    print("wrote %s  (%.0f KB)" % (os.path.relpath(OUT_JS, HERE),
                                   os.path.getsize(OUT_JS) / 1024))
    tot = sum(os.path.getsize(os.path.join(OUT_DESC, f))
              for f in os.listdir(OUT_DESC))
    print("wrote %s/  %d files, %.1f MB total, %.1f KB each on average"
          % (os.path.relpath(OUT_DESC, HERE), len(descs), tot / 1048576,
             tot / 1024 / max(1, len(descs))))
    print("\n%d listings in, %d written" % (len(props) + sum(skipped.values()), len(props)))
    if skipped:
        print("skipped:")
        for k, v in skipped.most_common():
            print("   %-34s %d" % (k, v))
    print("\nby purpose: ", dict(collections.Counter(p['purpose'] for p in props)))
    print("by type:    ", dict(collections.Counter(p['type'] for p in props).most_common(8)))
    print("by city:    ", dict(collections.Counter(p['city'] for p in props)))
    print("by area:    ", dict(collections.Counter(p.get('phase') for p in props).most_common(10)))
    full = sum(len(d.get('imgs') or []) for d in descs.values())
    card = sum(len(p.get('imgs') or []) for p in props)
    print('\nphotos:      %d in all, across %d listings (%d with none)'
          % (full, len(props), sum(1 for p in props if not p.get('imgs'))))
    print("             %d of them in data.js (the first %d of each); the rest"
          % (card, CARD_PHOTOS))
    print("             travel with the descriptions")
    short = sum(1 for p in props
                if (p.get('nimg') or 0) > len(descs[str(p['code'])].get('imgs') or []))
    print("more on PF:  %d listings report more photos than we captured" % short)


if __name__ == '__main__':
    main()
