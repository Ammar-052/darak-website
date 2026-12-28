/* =============================================================================
   DARAK — SHARED UI
   =============================================================================
   Icons, header/drawer behaviour, taxonomy lookups, the property-card renderer
   and the filter/sort engine. Loaded on every page after config.js, i18n.js
   and data.js.
   ========================================================================== */

const DARAK = (function () {
  const CFG = () => window.DARAK_CONFIG;

  /* ====================== DATA + THE EXTRAS LAYER =======================
     data.js is generated from Darak's Property Finder export, so anything
     hand-written there would be lost on the next rebuild. extras.js is the
     hand-written half and is never generated:

       window.DARAK_EXTRAS = {
         properties: [ ...whole listings added here... ],
         overrides:  { "83983677": { offer_ar: '…', featured: true } }
       }

     Overrides are merged field-by-field onto the generated listing, so you
     can put an offer on an imported unit without copying the whole record.
     Added listings sort ahead of imported ones. admin.html writes this file.
     Merged once and cached -- the filter engine calls DATA() per listing per
     keystroke, so it must not rebuild the array each time. */
  let _merged = null;
  const DATA = () => {
    if (_merged) return _merged;
    const base = window.DARAK_DATA;
    if (!base) return { properties: [] };
    // content.js holds the hand-written non-listing content (services, team,
    // testimonials, guides, unit models) that used to sit in data.js before
    // data.js became generated.
    const content = window.DARAK_CONTENT || {};
    const ex = window.DARAK_EXTRAS;
    if (!ex || (!ex.properties || !ex.properties.length) &&
               (!ex.overrides || !Object.keys(ex.overrides).length)) {
      _merged = Object.assign({}, content, base, { properties: base.properties.slice() });
      return withFacts(withLive(_merged));
    }
    const ov = ex.overrides || {};
    const merged = base.properties.map(p =>
      ov[p.code] ? Object.assign({}, p, ov[p.code]) : p);
    _merged = Object.assign({}, content, base, {
      properties: (ex.properties || []).concat(merged)
    });
    return withFacts(withLive(_merged));
  };

  /* ================= WHAT THE ADVERT SAYS AND THE RECORD DOES NOT =========
     facts.js (tools/read-facts.js) holds what was read out of each advert's
     own words: the floor, the finishing, the model, a private garden, the
     group's number, and the instalments still owed. It goes UNDER the record:
     a box the team filled always wins, and every field that came from here is
     listed in `said`, so the page can say where it came from.

     `pay` does more than fill a box. A flat recorded as "cash, 3.25 million"
     whose text says "3.25 million down and instalments until 2034" is not a
     cash flat, and 3.25 million is not its price. It is shown, filtered and
     compared as what it is: so much now, the rest in instalments. It is only
     trusted while the record's price is the one it was read against; when the
     team changes the price, this is forgotten. `was` keeps the record's own
     word, for the team's list of adverts to correct. */
  const SAID = ['beds', 'floor', 'last', 'garden', 'finishing', 'model', 'cluster', 'phase', 'booked', 'alloc'];
  function withFacts(m) {
    const F = window.DARAK_FACTS;
    if (F) m.properties = m.properties.map(p => (F[p.code] ? layFacts(p, F[p.code]) : p));
    return m;
  }
  function layFacts(p, f) {
    const q = Object.assign({}, p), said = (p.said || []).slice();
    const blank = v => v === undefined || v === null || v === '';
    SAID.forEach(k => { if (!blank(f[k]) && blank(p[k])) { q[k] = f[k]; said.push(k); } });
    /* The title says B14 and the box B12, or "detached villa" and the box "flat".
       Same rule as `pay`: only against the word it was read against, and `rec`
       keeps that word for the team's list. */
    [['kind', 'type'], ['place', 'phase']].forEach(x => {
      const o = f[x[0]]; if (!o || p[x[1]] !== o.at) return;
      q.rec = Object.assign({}, q.rec, { [x[1]]: o.at }); q[x[1]] = o.is; said.push(x[1]);
    });
    const y = f.pay, old = p.installment || {};
    const rec = p.purpose === 'sale_cash' ? p.price : p.purpose === 'sale_installment' ? old.total : null;
    if (y && Number(rec) === y.at && blank(old.down)) {
      const i = { is: y.is || 'plan' };
      if (y.is === 'now') { i.down = y.at; if (y.total) i.total = y.total; }
      else { i.total = y.at; if (y.now) i.down = y.now; }
      ['left', 'paid', 'over', 'monthly', 'yearly', 'until', 'years'].forEach(k => { if (y[k]) i[k] = y[k]; });
      if (!i.years && i.until) i.years = Math.max(1, i.until - Number(today().slice(0, 4)));
      Object.keys(old).forEach(k => { if (k !== 'total' && !blank(old[k])) i[k] = old[k]; });
      q.installment = i;
      if (p.purpose === 'sale_cash') { q.was = 'sale_cash'; q.purpose = 'sale_installment'; delete q.price; }
      said.push('pay');
    }
    if (said.length) q.said = said;
    return q;
  }

  /* ===================== WHAT CHANGED IN THE INVENTORY ===================
     The units live in the database now (supabase/0012). data.js is a
     snapshot of them, fast and cached and what search engines read; the
     team's edits since it was built come from public_units_changed() and
     are laid on top here:
       a changed unit replaces its old self,
       a new one goes to the front,
       one that is no longer public ({_gone}) or was deleted drops off.
     Fetched once per page, kept for two minutes in sessionStorage so
     clicking from page to page does not ask again. */
  const LIVE_KEY = 'darak.units.live';
  const LIVE_FRESH = 120000;
  let _live = null;
  let _asked = null;
  /** Resolves when the inventory has answered, or cannot. A page must not
      say "no such unit" before that. */
  const liveReady = () => _asked || Promise.resolve();

  function withLive(m) {
    if (!_live || (!_live.rows.length && !_live.gone.length)) return m;
    const byCode = new Map();
    _live.rows.forEach(r => byCode.set(String(r.code), r));
    const gone = new Set(_live.gone.map(String));
    const seen = new Set();
    const kept = [];
    m.properties.forEach(p => {
      const k = String(p.code);
      if (gone.has(k)) return;
      const r = byCode.get(k);
      if (!r) { kept.push(p); return; }
      seen.add(k);
      if (!r._gone) kept.push(r);
    });
    const fresh = _live.rows.filter(r => !r._gone && !seen.has(String(r.code)) && !gone.has(String(r.code)));
    m.properties = fresh.concat(kept);
    return m;
  }

  function liveSince() {
    const d = window.DARAK_DATA || {};
    return d.live_since || d.built_at || '2026-12-15T12:00:00Z';
  }

  function takeLive(x) {
    _live = { rows: (x && x.rows) || [], gone: (x && x.gone) || [] };
    _merged = null;
  }

  function loadLive(done) {
    const C = window.DARAK_CLOUD;
    if (!C || !C.on || !C.on() || !C.unitsChanged) return done();
    const since = liveSince();
    try {
      const c = JSON.parse(sessionStorage.getItem(LIVE_KEY) || 'null');
      if (c && c.since === since && Date.now() - c.t < LIVE_FRESH) { takeLive(c.x); return done(); }
    } catch (e) { /* private mode: just ask */ }

    let finished = false;
    const finish = () => { if (!finished) { finished = true; done(); } };
    /* A slow connection must not hold the whole page: after 1.5 seconds
       the page draws from data.js, and a late answer is kept for the
       next page and announced for this one. */
    const timer = setTimeout(finish, 1500);
    _asked = C.unitsChanged(since).then(x => {
      if (!x) return;
      takeLive(x);
      try { sessionStorage.setItem(LIVE_KEY, JSON.stringify({ t: Date.now(), since: since, x: x })); } catch (e) { }
      if (finished && (x.rows.length || x.gone.length)) {
        document.dispatchEvent(new CustomEvent('darak:units'));
      }
    }).catch(() => { /* data.js alone is a complete site */ })
      .then(() => { clearTimeout(timer); finish(); });
  }

  /** Called by the inventory page after a save, so the next public page
      this browser opens asks again instead of trusting its two minutes. */
  function forgetLive() {
    try { sessionStorage.removeItem(LIVE_KEY); } catch (e) { }
  }

  /* ============================== PHOTOS ================================
     Listings imported from Property Finder store a bare photo uuid; the CDN
     path is <photo_base><listing ref>/<uuid>/<size>. Anything containing a
     slash or a colon is taken as a plain src instead, so a listing you add
     yourself can point at a local file, another host, or a data: URL.

     Sizes are not free-form -- the CDN 403s on anything it was not asked to
     render. Checked: 668x452 (.jpg and .webp) and original.jpg serve; every
     other geometry we tried returns 403. webp is ~30% lighter than jpg. */
  const PHOTO_SIZE = { card: '668x452.webp', card_jpg: '668x452.jpg', full: 'original.jpg' };
  const PLACEHOLDER = 'assets/img/no-photo.svg';

  function photos(p) { return (p && p.imgs) || []; }
  function photoCount(p) { return photos(p).length; }

  /* p.pref, NOT p.ref. For 327 of the 901 imported listings the broker
     reference is Darak's own code ("MZ-17250") while the CDN path uses a
     separate media id, so the generator stores the real path segment and we
     never derive one. */
  function photoUrl(p, i, size) {
    const v = photos(p)[i || 0];
    if (!v) return PLACEHOLDER;
    if (v.indexOf('/') >= 0 || v.indexOf(':') >= 0) return v;  // already a src
    if (!p.pref) return PLACEHOLDER;
    return (DATA().photo_base || '') + p.pref + '/' + v + '/' +
           (PHOTO_SIZE[size] || PHOTO_SIZE.card);
  }

  /* A photo that is not a listing's: the homepage hero, the Why Darak
     picture, an area tile. The generator stores these the same way, as
     '<pref>/<uuid>', so one helper serves all of them. Anything that already
     looks like a path or a URL is passed straight through, which is how a
     photo of your own in assets/img/ works here too. */
  function cdn(v, size) {
    if (!v) return '';
    if (v.indexOf(':') >= 0 || v.lastIndexOf('/') !== v.indexOf('/')) return v;
    if (v.indexOf('/') < 0) return v;
    return (DATA().photo_base || '') + v + '/' + (PHOTO_SIZE[size] || PHOTO_SIZE.card);
  }

  /* How many photos the listing has on Property Finder, which can be more
     than we hold. Used to label the "+N more" affordance honestly. */
  function photoTotal(p) {
    return Math.max(Number(p && p.nimg) || 0, photoCount(p));
  }

  /* ===================== THE PAGE PHOTOGRAPHS =========================

     <img data-photo="hero"> takes its src from hero_img in data.js, which
     tools/build-data.py fills from one of Darak's own listing photographs.
     This lives in ui.js rather than home.js because it is chrome: the owner
     area and the 404 page carry these slots too and neither of them loads
     the homepage script.

     An img whose key has no photograph is HIDDEN rather than left with an
     empty src. A broken-image icon in the middle of a page says "this site
     is unfinished" far louder than a missing photograph does.

     config.own_photos overrides any slot with a file of Darak's own, so a
     particular picture -- the first gate, the office -- can be dropped into
     assets/img/ and named there without touching this file. If that file is
     missing the automatic photograph takes over again.
     ================================================================== */
  const PHOTO_ALT = {
    browse:   { ar: 'منظر من أعلى للمساحات الخضراء في مدينتي والعمارات حولها',
                en: 'Madinaty from above — the green spaces and the blocks around them' },
    owners:   { ar: 'غرفة معيشة مشطّبة وفارغة، جاهزة للعرض على المشترين',
                en: 'A finished, empty living room, ready to show to buyers' },
    services: { ar: 'ريسبشن مشطّب بالكامل في إحدى وحدات مدينتي',
                en: 'A fully finished reception room in a Madinaty unit' },
    lost:     { ar: 'ممشى بين الأشجار في مدينتي',
                en: 'A garden path under the trees in Madinaty' },
    hero: { ar: 'مدينتي عند الغروب — المنطقة الخضراء المركزية والعمارات حولها',
            en: 'Madinaty at sunset — the central green and the blocks around it' },
    why:  { ar: 'إطلالة على مدينتي من دور مرتفع',
            en: 'Madinaty seen from a high floor' },
    about: { ar: 'عمارات مدينتي وأضواؤها عند المغيب',
             en: 'The Madinaty blocks lit up at nightfall' },
    contact: { ar: 'محلات الكرافت زون في مدينتي مساءً',
               en: 'The Craft Zone shopfronts in Madinaty, in the evening' },
    sell:  { ar: 'مجموعة سكنية في مدينتي من أعلى',
             en: 'A Madinaty residential group from above' }
  };

  function renderPhotos() {
    const own = (CFG() && CFG().own_photos) || {};
    document.querySelectorAll('[data-photo]').forEach(function (el) {
      const key  = el.getAttribute('data-photo');
      const auto = DARAK.cdn(DARAK.data()[key + '_img'], 'full');
      const mine = own[key];
      const src  = (mine && mine.src) || auto;
      if (!src) { el.hidden = true; return; }   // no photo beats a broken one
      el.hidden = false;

      /* A photograph named in config.js that is not actually in assets/img/
         would otherwise leave a broken image on the homepage. Fall back to
         the automatic one the first time the browser fails to load it --
         once only, so a missing fallback cannot loop. */
      if (mine && mine.src && auto && !el.dataset.photoFallback) {
        el.dataset.photoFallback = '1';
        el.addEventListener('error', function () {
          if (el.getAttribute('src') !== auto) {
            el.setAttribute('src', auto);
            el.style.objectPosition = '';   // the crop belonged to the other photo
            el.alt = PHOTO_ALT[key] ? I18N.pick(PHOTO_ALT[key]) : '';
          }
        });
      }

      if (el.getAttribute('src') !== src) el.setAttribute('src', src);
      /* Every band crops. Which part survives is a decision about the
         photograph, not about the layout, so it is set beside the file. */
      el.style.objectPosition = (mine && mine.src && mine.position) || '';
      el.alt = (mine && I18N.pick({ ar: mine.alt_ar, en: mine.alt_en }))
            || (PHOTO_ALT[key] ? I18N.pick(PHOTO_ALT[key]) : '');
    });
  }

  /* ================= WHERE A REQUEST HAS GOT TO ========================

     One wording for the five stages, used by both the owner area and the
     staff queue so the two can never describe the same unit differently.
     account.js defines the stages and decides who may set them; this is
     only how they read.

     The note matters as much as the label. "Being checked" on its own
     tells an owner nothing; "a consultant is confirming the unit, the
     price and the papers with you" tells them what is actually happening
     and why it is not on the site yet.
     ================================================================== */
  const STAGE_TEXT = {
    draft: {
      label: { ar: 'محفوظ على هذا الجهاز', en: 'Saved on this device' },
      note:  { ar: 'لم يصلنا بعد. أرسله على واتساب ليصل إلينا.',
               en: 'It has not reached us yet. Send it on WhatsApp so it does.' },
      tone: 'wait'
    },
    sent: {
      label: { ar: 'طلب وصل إلينا', en: 'Request received' },
      note:  { ar: 'طلب إدراج — وليس إعلاناً بعد. لم يراجعه أحد من دارك حتى الآن.',
               en: 'A request to list — not a listing yet. Nobody at Darak has reviewed it.' },
      tone: 'wait'
    },
    checking: {
      label: { ar: 'قيد المراجعة', en: 'Being checked' },
      note:  { ar: 'مستشار يؤكّد الوحدة والسعر والأوراق معك.',
               en: 'A consultant is confirming the unit, the price and the papers with you.' },
      tone: 'work'
    },
    listed: {
      label: { ar: 'معروضة على الموقع', en: 'Live on the site' },
      note:  { ar: 'راجعتها دارك ونشرتها.',
               en: 'Darak has checked it and published it.' },
      tone: 'good'
    },
    declined: {
      label: { ar: 'لم يُقبَل', en: 'Not accepted' },
      note:  { ar: 'لم تُنشَر. السبب مكتوب أدناه.',
               en: 'It was not published. The reason is below.' },
      tone: 'bad'
    }
  };

  function stageLabel(stage) {
    const e = STAGE_TEXT[stage] || STAGE_TEXT.draft;
    return I18N.pick(e.label);
  }
  function stageNote(stage) {
    const e = STAGE_TEXT[stage] || STAGE_TEXT.draft;
    return I18N.pick(e.note);
  }
  function stageTone(stage) {
    const e = STAGE_TEXT[stage] || STAGE_TEXT.draft;
    return e.tone;
  }

  /* ============================== ICONS ================================= */
  const PATHS = {
    bell:     '<path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
    eye:      '<path d="M1.5 12S5.5 5 12 5s10.5 7 10.5 7-4 7-10.5 7S1.5 12 1.5 12z"/><circle cx="12" cy="12" r="3"/>',
    logout:   '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/>',
    menu:     '<path d="M4 6h16M4 12h16M4 18h16"/>',
    left:     '<path d="M15 18l-6-6 6-6"/>',
    right:    '<path d="M9 18l6-6-6-6"/>',
    calculator: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 6h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15v3M8 18h4"/>',
    phone:    '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.6a2 2 0 0 1-.5 2.1L8.1 9.6a16 16 0 0 0 6 6l1.2-1.2a2 2 0 0 1 2.1-.5c.8.3 1.7.6 2.6.7a2 2 0 0 1 1.7 2Z"/>',
    whatsapp: '<path d="M17.5 14.4c-.3-.2-1.8-.9-2.1-1-.3-.1-.5-.2-.7.1l-1 1.2c-.1.2-.3.2-.6.1a8.3 8.3 0 0 1-2.4-1.5 9 9 0 0 1-1.7-2.1c-.1-.3 0-.4.1-.6l.9-1c.2-.2.1-.4 0-.6l-.9-2.1c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.6.1-.9.4a3.4 3.4 0 0 0-1 2.5c0 1.5 1 2.9 1.2 3.1a11 11 0 0 0 4.3 3.8c2.5 1 3 .8 3.6.7.6-.1 1.8-.7 2-1.5.3-.7.3-1.3.2-1.4 0-.1-.2-.2-.5-.4Z"/><path d="M12 22a10 10 0 1 0-8.7-5L2 22l5.1-1.3A10 10 0 0 0 12 22Z"/>',
    pin:      '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
    bed:      '<path d="M2 20v-8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8"/><path d="M2 16h20"/><path d="M6 10V6a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v4"/>',
    bath:     '<path d="M4 12h16v3a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4v-3Z"/><path d="M7 12V6a2 2 0 0 1 4 0"/><path d="M6 19l-1 2M18 19l1 2"/>',
    ruler:    '<path d="M3 9h18v6H3z"/><path d="M7 9v3M11 9v3M15 9v3M19 9v3"/>',
    stairs:   '<path d="M3 20h4v-4h4v-4h4V8h4V4"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 11h18"/>',
    check:    '<path d="M20 6 9 17l-5-5"/>',
    plus:     '<path d="M12 5v14M5 12h14"/>',
    user:     '<circle cx="12" cy="8" r="4"/><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"/>',
    checkcircle: '<circle cx="12" cy="12" r="10"/><path d="m8 12 3 3 5-6"/>',
    arrow:    '<path d="M5 12h14M13 6l6 6-6 6"/>',
    search:   '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    mic:      '<rect x="9" y="2" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v4"/><path d="M8 22h8"/>',
    grid:     '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>',
    list:     '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    mail:     '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m2 7 10 6 10-6"/>',
    clock:    '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    share:    '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
    copy:     '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    /* The thread between an owner and the team. */
    chat:     '<path d="M21 12a8 8 0 0 1-8 8H8l-5 3 1.2-4.2A8 8 0 0 1 11 4h2a8 8 0 0 1 8 8Z"/>',
    close:    '<path d="M18 6 6 18M6 6l12 12"/>',
    camera:   '<path d="M3 8a2 2 0 0 1 2-2h2.2l1.2-2h7.2l1.2 2H19a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/><circle cx="12" cy="12.5" r="3.4"/>',
    expand:   '<path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5"/>',
    video:    '<rect x="2" y="6" width="13" height="12" rx="2"/><path d="m15 11 7-4v10l-7-4Z"/>',
    videooff: '<path d="M15 13v3a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2"/><path d="M9.5 6H13a2 2 0 0 1 2 2v3l7-4v10"/><path d="m2 2 20 20"/>',
    micoff:   '<path d="M9 9v2a3 3 0 0 0 5 2.2M15 10V5a3 3 0 0 0-5.8-1"/><path d="M5 11a7 7 0 0 0 11 5.7M19 11a7 7 0 0 1-.6 2.8"/><path d="M12 18v4"/><path d="m2 2 20 20"/>',
    screen:   '<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/><path d="m9 11 3-3 3 3M12 8v6"/>',
    chevron:  '<path d="m6 9 6 6 6-6"/>',
    home:     '<path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V10Z"/><path d="M9 22V12h6v10"/>',
    building: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2"/>',
    /* area marks -- one per kind of place the tiles label */
    villa:    '<path d="m2 11 10-7 10 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/><path d="M8 13h.01M16 13h.01"/>',
    store:    '<path d="M3 9 4.5 4h15L21 9"/><path d="M4 9v11h16V9"/><path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/><path d="M9 20v-6h6v6"/>',
    cup:      '<path d="M4 8h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5Z"/><path d="M17 10h1.5a2.5 2.5 0 0 1 0 5H17"/><path d="M7 2v3M11 2v3M15 2v3"/>',
    waves:    '<path d="M2 7c2.5 0 2.5 2 5 2s2.5-2 5-2 2.5 2 5 2 2.5-2 5-2"/><path d="M2 13c2.5 0 2.5 2 5 2s2.5-2 5-2 2.5 2 5 2 2.5-2 5-2"/><path d="M2 19c2.5 0 2.5 2 5 2s2.5-2 5-2 2.5 2 5 2 2.5-2 5-2"/>',
    tree:     '<path d="M12 2 6.5 10h3L5 17h14l-4.5-7h3Z"/><path d="M12 17v5"/>',
    key:      '<circle cx="8" cy="15" r="4"/><path d="m10.8 12.2 8.2-8.2M17 4l3 3M14 7l3 3"/>',
    keys:     '<circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 9.3-9.3M17 3l4 4M14 6l3 3"/>',
    money:    '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>',
    chart:    '<path d="M3 3v18h18"/><path d="m7 15 4-5 3 3 5-7"/>',
    flag:     '<path d="M5 22V4"/><path d="M5 4h13l-3 4.5L18 13H5"/>',
    handshake: '<path d="m11 17 2 2 4-4"/><path d="M2 12l4-4 5 5-2 2-5-1-2-2Z"/><path d="M22 12l-4-4-5 5 2 2 5-1 2-2Z"/>',
    file:     '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6"/><path d="M9 14h6M9 18h4"/>',
    shield:   '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/>',
    star:     '<path d="m12 2 3 6.5 7 .9-5 4.9 1.2 7L12 18l-6.2 3.3L7 14.3l-5-4.9 7-.9Z"/>',
    users:    '<path d="M17 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9.5" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9"/><path d="M16.5 3.1a4 4 0 0 1 0 7.8"/>',
    tag:      '<path d="M20.6 13.4 12 22l-9-9 8.6-8.6a2 2 0 0 1 1.4-.6H20a2 2 0 0 1 2 2v6.2a2 2 0 0 1-.6 1.4Z"/><circle cx="16.5" cy="7.5" r="1.5"/>',
    sparkle:  '<path d="M12 3v4M12 17v4M3 12h4M17 12h4"/><path d="m6.3 6.3 2.4 2.4M15.3 15.3l2.4 2.4M6.3 17.7l2.4-2.4M15.3 8.7l2.4-2.4"/>',
    facebook: '<path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3Z"/>',
    instagram:'<rect x="2" y="2" width="20" height="20" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.5 6.5h.01"/>',
    youtube:  '<path d="M22 8.5a3 3 0 0 0-2.1-2.1C18.2 6 12 6 12 6s-6.2 0-7.9.4A3 3 0 0 0 2 8.5 31 31 0 0 0 2 12a31 31 0 0 0 0 3.5 3 3 0 0 0 2.1 2.1C5.8 18 12 18 12 18s6.2 0 7.9-.4a3 3 0 0 0 2.1-2.1A31 31 0 0 0 22 12a31 31 0 0 0 0-3.5Z"/><path d="m10 15 5-3-5-3Z"/>',
    tiktok:   '<path d="M15 3v10.5a3.5 3.5 0 1 1-3.5-3.5h.5"/><path d="M15 3a5 5 0 0 0 5 5"/>',
    linkedin: '<rect x="2" y="9" width="4" height="12"/><circle cx="4" cy="4" r="2"/><path d="M10 21V9h4v1.8A4 4 0 0 1 22 14v7h-4v-6a2 2 0 0 0-4 0v6Z"/>'
  };

  function icon(name, cls) {
    const d = PATHS[name];
    if (!d) return '';
    const filled = (name === 'whatsapp' || name === 'facebook' || name === 'youtube' || name === 'linkedin' || name === 'phone');
    return '<svg viewBox="0 0 24 24" aria-hidden="true" class="' + (cls || '') + '" ' +
      (filled
        ? 'fill="currentColor">'
        : 'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">') +
      d + '</svg>';
  }

  /* =========================== LOOKUPS ================================== */
  const byId = (list, id) => (list || []).find(x => x.id === id) || null;

  const lk = {
    city:      id => byId(DATA().cities, id),
    purpose:   id => byId(DATA().purposes, id),
    type:      id => byId(DATA().types, id),
    phase:     id => byId(DATA().phases, id),
    finishing: id => byId(DATA().finishings, id),
    floor:     id => byId(DATA().floors, id),
    amenity:   id => byId(DATA().amenities, id),
    view:      id => byId(DATA().views, id),
    aspect:    id => byId(DATA().aspects, id),
    furnished: id => byId(DATA().furnishings, id),
    tier:      id => byId(DATA().tiers, id),
    status:    id => byId(DATA().statuses, id)
  };

  const label = (list, id) => { const r = byId(list, id); return r ? I18N.pick(r) : ''; };

  /* ======================================================================
     WHAT TIER AN ADVERT IS ON, AND WHETHER IT IS STILL RUNNING

     Every question about a paid advert goes through here rather than
     reading p.tier directly, because three of them are easy to get subtly
     wrong and getting them wrong costs Darak money:

       * A missing tier is Standard, not "no tier". Nothing had to be
         rewritten to add tiers, and a listing can never fall out of the
         sort because a field is absent.
       * A paid tier has an END. tier_until is the last day it runs,
         inclusive -- an upgrade bought to the 31st is live ON the 31st.
       * A paid tier with NO end date is treated as still running, and
         flagged elsewhere as needing a date. The alternative is assuming
         it lapsed, which would silently demote an advert somebody paid
         for. Err towards the thing that does not quietly lose money.

     Dates are plain yyyy-mm-dd and compare correctly as strings, so there
     is no timezone to get wrong: "is today past the last day" is the same
     question in Cairo as anywhere else.
  ====================================================================== */
  function today() {
    const d = new Date();
    return d.getFullYear() + '-' +
           String(d.getMonth() + 1).padStart(2, '0') + '-' +
           String(d.getDate()).padStart(2, '0');
  }

  /** The tier as bought, ignoring whether it has lapsed. */
  function tierOf(p) {
    const id = p && p.tier;
    return (id && byId(DATA().tiers, id)) ? id : 'standard';
  }

  /** The tier in force TODAY: a lapsed upgrade is back to Standard. */
  function tierNow(p) {
    const id = tierOf(p);
    if (id === 'standard') return id;
    return tierExpired(p) ? 'standard' : id;
  }

  function tierRank(p) {
    const row = byId(DATA().tiers, tierNow(p));
    return row ? (row.rank || 0) : 0;
  }

  /** Was this upgrade paid for? Asks the lookup, not a list of names. */
  function tierPaid(p) {
    const row = byId(DATA().tiers, tierOf(p));
    return !!(row && row.paid);
  }

  /** Past its last day. No date means no, deliberately -- see above. */
  function tierExpired(p) {
    if (!tierPaid(p)) return false;
    const until = p && p.tier_until;
    if (!until) return false;
    return String(until) < today();
  }

  /** The day the upgrade was bought. Needed for two questions the desk
      asks that the end date cannot answer: how many upgrades did this
      person buy THIS MONTH, and how many people have looked at the flat
      SINCE we started paying. Falls back to the day the listing was
      added, which is right for anything upgraded at the moment it went
      up and is the only defensible guess for the rest. */
  function tierFrom(p) {
    if (!tierPaid(p)) return null;
    return p.tier_from || p.added || null;
  }

  /** Days left, counting today. null when there is no end date. */
  function tierDaysLeft(p) {
    if (!tierPaid(p) || !p.tier_until) return null;
    const ms = Date.parse(p.tier_until + 'T00:00:00Z') - Date.parse(today() + 'T00:00:00Z');
    return Math.round(ms / 86400000);
  }

  /* ---------------------- and whether it is still for sale ------------- */
  function statusOf(p) {
    const id = p && p.status;
    return (id && byId(DATA().statuses, id)) ? id : 'live';
  }

  /** Can a buyer still have it? Reads the lookup's own open flag. */
  function isOpen(p) {
    const row = byId(DATA().statuses, statusOf(p));
    return row ? row.open !== false : true;
  }

  /** The badge a card or a unit page shows. Standard gets none: a badge
      that every listing carries tells a buyer nothing. */
  function tierBadge(p) {
    const id = tierNow(p);
    if (id === 'standard') return '';
    return '<span class="badge badge--tier badge--' + id + '">' +
           esc(label(DATA().tiers, id)) + '</span>';
  }

  /** The badge for a unit that is no longer on sale. */
  function statusBadge(p) {
    const id = statusOf(p);
    if (id === 'live') return '';
    return '<span class="badge badge--gone">' +
           esc(label(DATA().statuses, id)) + '</span>';
  }


  /** Somebody who asks for a villa is shown twin and town houses too: people
      call them all "فيلا". Asked for by name, each comes alone. */
  const isType = (want, has) => want === has || (want === 'villa' && /^(twinhouse|townhouse|ivilla)$/.test(has));

  function typeLabel(id, plural) {
    const r = lk.type(id);
    if (!r) return '';
    if (plural) return I18N.lang === 'ar' ? (r.plural_ar || r.ar) : (r.plural_en || r.en);
    return I18N.pick(r);
  }

  /* Short location line, e.g. "مدينتي · المجموعة 14 · نموذج T14" */
  function locationLine(p) {
    const parts = [label(DATA().cities, p.city)];
    if (p.phase) parts.push(label(DATA().phases, p.phase));
    if (p.model) parts.push((I18N.lang === 'ar' ? 'نموذج ' : 'Model ') + p.model);
    return parts.filter(Boolean).join(' · ');
  }

  /* =========================== LINKS =================================== */
  /* Takes a unit or its code. Five lists passed the unit itself, and every
     title in them opened property.html?code=[object Object] -- "we could not
     find this unit" -- for months, because nothing here objected. Now either
     one works, and something that is neither goes to the list of units
     rather than to a page that cannot exist. */
  const codeOf = x => {
    const c = String(x && typeof x === 'object' ? x.code : x == null ? '' : x).trim();
    return /^\d+$/.test(c) ? c : '';
  };
  const propertyUrl = x => {
    const c = codeOf(x), en = I18N.lang === 'en';
    return c ? 'property.html?code=' + c + (en ? '&lang=en' : '') : 'properties.html' + (en ? '?lang=en' : '');
  };
  /** Can a customer open this unit's page right now? */
  const isListed = x => { const c = codeOf(x); return !!c && DATA().properties.some(p => String(p.code) === c); };
  /** For the team. A draft, a withdrawn unit or a code a client typed has no
      public page, so those open in the inventory, where they do exist. */
  const teamUnitUrl = x => (isListed(x) || !codeOf(x) ? propertyUrl(x) : 'inventory.html#unit=' + codeOf(x));

  function telLink() { return 'tel:' + (CFG().contact.phone_primary || '').replace(/\s/g, ''); }

  /**
   * A WhatsApp link. With no number it opens a chat with Darak, which is
   * what every public button on the site wants.
   *
   * `to` is for the team page going the other way -- confirming a viewing
   * means writing to the buyer, not to ourselves. An Egyptian mobile typed
   * as 01x... is turned into 20 1x..., because wa.me takes international
   * digits only and a leading zero silently opens a chat with nobody.
   */
  function waLink(message, to) {
    let num = String(to || CFG().contact.whatsapp || '').replace(/[^\d]/g, '');
    if (to && /^0[0-9]{10}$/.test(num)) num = '20' + num.slice(1);
    const text = message ? ('?text=' + encodeURIComponent(message)) : '';
    return 'https://wa.me/' + num + text;
  }

  function waAboutProperty(p) {
    // the same title the customer is looking at, so the office knows which
    // card they tapped (hoisted: unitTitle is declared further down)
    const title = unitTitle(p);
    // Absolute link, resolved against the current page so it also works from
    // a sub-folder (e.g. a GitHub Pages project site).
    let href;
    try { href = new URL(propertyUrl(p.code), location.href).href; }
    catch (e) { href = propertyUrl(p.code); }
    return waLink(I18N.t('wa_prefill') + ' ' + p.code + ' — ' + title + '\n' + href);
  }

  /* ======================= PRICE PRESENTATION ==========================
     Cash sale      → total price
     Instalments    → down payment ("from X") + monthly
     Rent           → monthly rent
  ===================================================================== */
  function priceMarkup(p) {
    if (!CFG().options.show_prices) return '<span class="pcard__price">' + I18N.t('call_for_price') + '</span>';
    const g = lk.purpose(p.purpose)?.group;

    // An instalment unit leads with its TOTAL price, not its down payment.
    // That matters for more than tidiness: the price filter compares against
    // the total (see priceOf), so a card headlined with the down payment
    // would show one number while the search used another — and a buyer
    // filtering "up to 5 million" would see a 7.1M unit captioned 2.7M and
    // reasonably conclude the search was broken. The down payment still
    // appears, as the secondary line it is.
    if (p.purpose === 'sale_installment' && p.installment) {
      const i = p.installment, ar = I18N.lang === 'ar';
      if (!i.total && i.down)
        return '<span class="pcard__price"><span class="sub sub--now">' + I18N.t('need_now') + '</span> ' + I18N.money(i.down) +
          ' <span class="sub">' + esc(restText(i)) + '</span></span>';
      return '<span class="pcard__price">' + I18N.money(i.total) +
        (i.down !== undefined && i.down !== null
          ? ' <span class="sub">' + I18N.t('need_now') + ' ' + I18N.money(i.down, { short: true }) + '</span>'
          : i.is === 'ask' ? ' <span class="sub">' + esc(i.left ? (ar ? 'وعليها أقساط ' : 'instalments left: ') + I18N.money(i.left, { short: true }) : (ar ? 'وعليها أقساط متبقية' : 'with instalments left')) + '</span>'
          : '') +
        '</span>';
    }
    if (g === 'rent' && p.rent) {
      return '<span class="pcard__price">' + I18N.money(p.rent.monthly) +
        ' <span class="sub">' + I18N.t('per_month') + '</span></span>';
    }
    return '<span class="pcard__price">' + I18N.money(p.price) + (oddPrice(p) ? ' <span class="sub sub--odd">' + (I18N.lang === 'ar' ? 'سعر يحتاج إلى تأكيد' : 'price to confirm') + '</span>' : '') + '</span>';
  }

  /** "the rest in instalments until 2034", with what is known and no more */
  function restText(i) {
    const ar = I18N.lang === 'ar';
    return ar
      ? 'والباقي أقساط' + (i.left ? ' (' + I18N.money(i.left, { short: true }) + ')' : '') + (i.until ? ' حتى ' + i.until : i.years ? ' على ' + I18N.years(i.years) : '')
      : 'the rest in instalments' + (i.left ? ' (' + I18N.money(i.left, { short: true }) + ')' : '') + (i.until ? ' until ' + i.until : i.years ? ' over ' + I18N.years(i.years) : '');
  }

  /** The floor as people say it: "ground, 50 m² garden" */
  function floorText(p) {
    if (p.floor === undefined || p.floor === null || p.floor === '') return '';
    const ar = I18N.lang === 'ar', base = label(DATA().floors, String(p.floor));
    if (!p.garden || String(p.floor) !== '0') return base;
    return base + (Number(p.garden) > 1 ? (ar ? ' بحديقة ' + I18N.num(p.garden) + ' م²' : ', ' + I18N.num(p.garden) + ' m² garden') : (ar ? ' بحديقة' : ' with a garden'));
  }

  function purposeBadgeClass(purpose) {
    if (purpose === 'sale_installment') return 'badge badge--gold';
    if (purpose === 'rent_newlaw' || purpose === 'rent_furnished') return 'badge badge--rent';
    return 'badge';
  }

  /* ======================= CARD PHOTO GALLERY ===========================
     One <img> whose src is swapped, not a strip of N images: a results page
     holds dozens of cards and a strip would put hundreds of <img> in the DOM
     for photos nobody scrolls to. Neighbours are preloaded on first nudge.
     The arrows only exist when there is more than one photo, and the whole
     thing degrades to a plain linked photo with JS off. */
  function galleryMarkup(p, url, title, shots) {
    const many = shots > 1;
    const total = photoTotal(p);
    const nav = key => '<button type="button" class="gal__nav gal__nav--' + key + '" ' +
      'data-gal-' + key + ' tabindex="-1" aria-hidden="true">' +
      '<svg viewBox="0 0 24 24"><path d="' +
      (key === 'prev' ? 'm15 5-7 7 7 7' : 'm9 5 7 7-7 7') +
      '" fill="none" stroke="currentColor" stroke-width="2.2" ' +
      'stroke-linecap="round" stroke-linejoin="round"/></svg></button>';

    return '<div class="pcard__media' + (many ? ' is-gal' : '') + '"' +
        (many ? ' data-gal data-code="' + p.code + '" data-i="0" data-n="' + shots + '"' : '') + '>' +
        '<a class="pcard__shot" draggable="false" href="' + url + '" aria-label="' + esc(title) + '">' +
          '<img draggable="false" src="' + photoUrl(p, 0) + '" alt="' + esc(title) + '" ' +
               'loading="lazy" decoding="async" width="668" height="452" ' +
               'onerror="this.onerror=null;this.src=\'' + PLACEHOLDER + '\'">' +
        '</a>' +
        (many ? nav('prev') + nav('next') : '') +
        (many ? '<div class="gal__dots" data-gal-dots>' +
            Array.from({ length: Math.min(shots, 8) }, (_, i) =>
              '<i' + (i === 0 ? ' class="on"' : '') + '></i>').join('') +
          '</div>' : '') +
        '<div class="pcard__badges">' +
          '<span class="' + purposeBadgeClass(p.purpose) + '">' + label(DATA().purposes, p.purpose) + '</span>' +
          tierBadge(p) + statusBadge(p) +
        '</div>' +
        (total > 1
          ? '<span class="pcard__count">' + icon('camera') + I18N.num(total) + '</span>'
          : '') +
      '</div>';
  }

  /* ============================ UNIT TITLE ==============================
     Property Finder stores a title in both languages, but the agents only
     ever typed one: 806 of the 901 imported listings carry the SAME Arabic
     sentence in title_en, and 37 carry a Latin one in title_ar. Printing
     the field blindly means the English site is mostly Arabic.

     So: use the stored title when it is actually in the language being
     shown, try the other field when it happens to be, and otherwise build
     one from the unit's own verified numbers. A built title states only
     what the record already says -- type, size, bedrooms, area, city -- so
     nothing is invented and nothing is machine-translated. */
  function scriptOf(s) {
    const ar = (String(s).match(/[؀-ۿ]/g) || []).length;
    const la = (String(s).match(/[A-Za-z]/g) || []).length;
    return ar > la ? 'ar' : (la > ar ? 'en' : null);
  }

  function builtTitle(p) {
    const ar = I18N.lang === 'ar';
    const bits = [];
    const where = locationLine(p);
    if (p.area) {
      bits.push(ar ? (typeLabel(p.type) + ' ' + I18N.num(p.area) + ' م²')
                   : (I18N.num(p.area) + ' m² ' + String(typeLabel(p.type)).toLowerCase()));
    } else {
      bits.push(typeLabel(p.type));
    }
    if (p.beds) {
      bits.push(ar
        ? (I18N.num(p.beds) + ' غرف')
        : (p.beds + (p.beds === 1 ? ' bedroom' : ' bedrooms')));
    }
    if (where) bits.push(where);
    return bits.join(ar ? ' — ' : ' — ');
  }

  /* "East Hub" in an Arabic page is إيست هب (assets/js/arabic.js). */
  function arabicOf(s) { return I18N.lang === 'ar' && window.DARAK_ARABIC ? DARAK_ARABIC.say(s) : s; }
  function unitTitle(p) {
    if (!p) return '';
    const want = I18N.lang;
    const mine = I18N.pick(p, 'title');
    if (mine && scriptOf(mine) === want) return arabicOf(mine);
    const other = want === 'ar' ? p.title_en : p.title_ar;
    if (other && scriptOf(other) === want) return arabicOf(other);
    return builtTitle(p);
  }

  /* A deal the office is willing to do on this unit -- "take 200,000 off for
     cash", "furniture included". Hand-written in extras.js, never imported,
     so it only ever says what Darak actually offered. */
  function offerText(p) {
    const t = I18N.pick(p, 'offer');
    return (t && String(t).trim()) ? String(t).trim() : '';
  }
  function offerMarkup(p) {
    const t = offerText(p);
    return t ? '<div class="pcard__offer">' + icon('tag') + '<span>' + esc(t) + '</span></div>' : '';
  }

  /* ===================== HOW THIS PRICE COMPARES ========================
     What Zillow, Rightmove and Property Finder all give a buyer and Darak
     did not: is this price high or low for what it is? (RESEARCH.md)

     Honest by construction:
       * Only cash asking prices, never instalment totals, never a price
         the import guard flagged (p.ask), never the unit itself.
       * The same type always; then the same group, the same bedrooms and
         a size within a quarter -- each narrowing kept only while at
         least six units are left. Fewer than six and there is no answer,
         rather than a confident one built on two flats.
       * Asking prices, and it says so. They are what sellers want, not
         what buyers paid.
     ===================================================================== */
  const FAIR_MIN = 6;
  let fairPool = null, fairFrom = null, planMid = {};
  const underPlans = function (x) { const m = planMid[x.type + '|' + x.city]; return !!(m && x.price / x.area < m * 0.55); };
  function fairBase() {
    const D = DATA();
    if (fairPool && fairFrom === D) return fairPool;
    fairFrom = D;
    fairPool = {};
    /* What a whole price is per m², from the totals of instalment units of the
       same type and city. Where most "cash" prices are really down payments
       (Noor, December 2026) they would otherwise vouch for each other. */
    const tot = {}; planMid = {};
    ((D && D.properties) || []).forEach(function (x) {
      const i = x.installment; if (!i || !i.total || i.is === 'ask' || !(x.area > 0)) return;
      const k = x.type + '|' + x.city; (tot[k] = tot[k] || []).push(i.total / x.area);
    });
    Object.keys(tot).forEach(function (k) { if (tot[k].length >= FAIR_MIN) planMid[k] = fairQ(tot[k].sort(function (a, b) { return a - b; }), 0.5); });
    ((D && D.properties) || []).forEach(function (x) {
      const g = lk.purpose(x.purpose) && lk.purpose(x.purpose).group;
      if (g !== 'sale' || !(x.price > 0) || !(x.area > 0) || x.installment || x.ask) return;
      if (statusOf(x) !== 'live' || underPlans(x)) return;
      (fairPool[x.type] = fairPool[x.type] || []).push(x);
    });
    return fairPool;
  }
  function fairQ(sorted, f) {
    const at = (sorted.length - 1) * f, lo = Math.floor(at), hi = Math.ceil(at);
    return lo === hi ? sorted[lo] : sorted[lo] + (sorted[hi] - sorted[lo]) * (at - lo);
  }
  /** null, or how this unit's price per m² sits among similar units.
      Remembered per unit: the search counts every filter chip by running
      every unit through matches(), and this is the dearest test in it. */
  let fairMemo = null, fairMemoFrom = null;
  function fairPrice(p) {
    if (!p) return null;
    if (fairMemoFrom !== DATA()) { fairMemo = new Map(); fairMemoFrom = DATA(); }
    const key = p.code != null ? String(p.code) : null;
    if (key && fairMemo.has(key)) return fairMemo.get(key);
    const out = fairPriceOf(p);
    if (key) fairMemo.set(key, out);
    return out;
  }
  /** Clearly below similar units: 8% or more. Past 30% it is far more
      likely a typing slip in the advert than a bargain, so it is not
      called one. */
  const DEAL_AT = -0.08, DEAL_FLOOR = -0.3;
  function isDeal(p) {
    const f = fairPrice(p);
    return !!(f && f.diff <= DEAL_AT && f.diff > DEAL_FLOOR);
  }
  /** At least 40% under similar units: a down payment typed in the price box, or
      a slipped digit, far more often than a gift. Buyers name this first among
      the things that put them off a property site, so such a unit is never
      "the cheapest": it says its price has to be confirmed. */
  let oddMemo = null, oddFrom = null;                // asked thousands of times by one sort
  function oddPrice(p) {
    if (oddFrom !== DATA()) { oddMemo = new Map(); oddFrom = DATA(); }
    if (p.code == null) return oddOf(p);
    if (!oddMemo.has(p.code)) oddMemo.set(p.code, oddOf(p));
    return oddMemo.get(p.code);
  }
  function oddOf(p) {
    if (p.purpose !== 'sale_cash' || !(p.price > 0) || !(p.area > 0) || p.ask) return false;
    fairBase(); if (underPlans(p)) return true;
    const f = fairPrice(p); return !!(f && f.diff <= -0.4);
  }
  function fairPriceOf(p) {
    if (!(p.price > 0) || !(p.area > 0) || p.installment || p.ask) return null;
    const g = lk.purpose(p.purpose) && lk.purpose(p.purpose).group;
    if (g !== 'sale') return null;
    /* Its own city only: a villa in Noor is not cheap because Madinaty is dear. */
    let set = (fairBase()[p.type] || []).filter(function (x) { return x.code !== p.code && x.city === p.city; });
    if (set.length < FAIR_MIN) return null;
    const used = [];
    const narrow = function (fn, tag) {
      const t = set.filter(fn);
      if (t.length >= FAIR_MIN) { set = t; used.push(tag); }
    };
    if (p.phase) narrow(function (x) { return x.phase === p.phase; }, 'phase');
    if (p.beds) narrow(function (x) { return Number(x.beds) === Number(p.beds); }, 'beds');
    narrow(function (x) { return x.area >= p.area * 0.75 && x.area <= p.area * 1.25; }, 'size');
    const ppm = set.map(function (x) { return x.price / x.area; }).sort(function (a, b) { return a - b; });
    const mid = fairQ(ppm, 0.5);
    const mine = p.price / p.area;
    return {
      n: set.length, used: used, mine: mine, mid: mid,
      low: fairQ(ppm, 0.25), high: fairQ(ppm, 0.75),
      diff: mid ? (mine / mid - 1) : 0
    };
  }
  /** The card's badge: only when the price is clearly below similar units. */
  function fairBadge(p) {
    if (!isDeal(p)) return '';
    const f = fairPrice(p);
    const pc = Math.round(-f.diff * 100);
    const ar = I18N.lang === 'ar';
    const tip = ar
      ? 'سعر المتر أقل بـ ' + pc + '% من متوسط ' + f.n + ' وحدة مشابهة معروضة للبيع كاش على دارك. أسعار معروضة، وليست أسعار بيع نهائية.'
      : 'Price per m² is ' + pc + '% below the median of ' + f.n + ' similar units for sale for cash on Darak. Asking prices, not sale prices.';
    return '<div class="pcard__deal" title="' + esc(tip) + '">' + icon('tag') +
      '<span>' + esc(ar ? 'أقل من المشابه بـ ' + pc + '%' : pc + '% below similar units') + '</span></div>';
  }

  /* ===================== HOW LONG IT HAS BEEN LISTED ====================
     Rightmove and Zoopla print "Added on"; a buyer reads it as how much
     room there is to talk. p.added is the day the listing went up. */
  /* Arabic counts the noun three ways: 2 is a dual, 3 to 10 take the
     plural, 11 and up the singular with tanween. "7 يوم" is a slip a
     reader notices at once, so every count of days or months on the
     public pages goes through here. */
  function arCount(n, one, two, few, many) {
    if (n === 1) return one;
    if (n === 2) return two;
    return n + ' ' + (n >= 3 && n <= 10 ? few : many);
  }
  const arDays = n => arCount(n, 'يوم واحد', 'يومين', 'أيام', 'يوماً');
  const arMonths = n => arCount(n, 'شهر', 'شهرين', 'أشهر', 'شهراً');

  function listedText(p) {
    if (!p || !p.added || !/^\d{4}-\d{2}-\d{2}/.test(p.added)) return '';
    const days = Math.round((Date.parse(today() + 'T00:00:00Z') - Date.parse(String(p.added).slice(0, 10) + 'T00:00:00Z')) / 86400000);
    if (!(days >= 0)) return '';
    const ar = I18N.lang === 'ar';
    if (days === 0) return ar ? 'أُضيفت اليوم' : 'Listed today';
    if (days === 1) return ar ? 'أُضيفت أمس' : 'Listed yesterday';
    if (days < 31) return ar ? 'أُضيفت منذ ' + arDays(days) : 'Listed ' + days + ' days ago';
    const m = Math.round(days / 30.4);
    if (m < 12) return ar ? 'أُضيفت منذ ' + arMonths(m) : 'Listed ' + (m === 1 ? 'a month' : m + ' months') + ' ago';
    return ar ? 'أُضيفت منذ أكثر من سنة' : 'Listed over a year ago';
  }

  /* ========================= PROPERTY CARD ============================== */
  function card(p) {
    const url = propertyUrl(p.code);
    const title = unitTitle(p);
    const shots = photoCount(p);

    // spec chips: beds / baths / area / floor
    const specs = [];
    if (p.beds)  specs.push('<li>' + icon('bed') + '<b>' + p.beds + '</b> ' + I18N.t('bedrooms') + '</li>');
    if (p.baths) specs.push('<li>' + icon('bath') + '<b>' + p.baths + '</b> ' + I18N.t('bathrooms') + '</li>');
    if (p.area)  specs.push('<li>' + icon('ruler') + '<b>' + I18N.num(p.area) + '</b> ' + I18N.t('area') + '</li>');
    if (floorText(p)) specs.push('<li>' + icon('stairs') + floorText(p) + '</li>');

    /* The two most useful figures we actually HOLD for this unit. The strip
       used to have fixed boxes -- monthly, years, finishing -- and on the
       187 instalment adverts that never state a monthly figure it printed
       two dashes under two headings, which reads as a broken page. A box
       with nothing to put in it is now simply not drawn. */
    const facts = [];
    const fact = (k, v) => { if (v) facts.push('<div>' + k + '<b>' + v + '</b></div>'); };
    const grp = lk.purpose(p.purpose)?.group;
    if (p.installment) {
      if (p.installment.monthly) fact(I18N.t('monthly'), I18N.money(p.installment.monthly));
      if (p.installment.yearly)  fact(I18N.t('yearly'), I18N.money(p.installment.yearly));
      if (p.installment.until)   fact(I18N.t('until_year'), String(p.installment.until));
      else if (p.installment.years) fact(I18N.t('years'), I18N.years(p.installment.years));
    }
    if (grp === 'rent' && p.rent) {
      if (p.rent.deposit) fact(I18N.t('deposit'), I18N.money(p.rent.deposit));
      fact(I18N.t('payment_cycle'), I18N.pick(p.rent, 'cycle'));
    }
    if (grp !== 'rent') {
      const whole = p.price || (p.installment && p.installment.is !== 'ask' && p.installment.total);
      if (whole && p.area) fact(I18N.t('price_per_m'), I18N.money(Math.round(whole / p.area)));
    }
    fact(I18N.t('finishing'), label(DATA().finishings, p.finishing));
    fact(I18N.lang === 'ar' ? 'الفرش' : 'Furnishing', label(DATA().furnishings, p.furnished));
    fact(I18N.lang === 'ar' ? 'الفيو' : 'View', label(DATA().views, p.view));
    const fin = facts.length ? '<div class="pcard__fin">' + facts.slice(0, 2).join('') + '</div>' : '';

    const avail = p.check
      ? '<span class="badge badge--ask">' + I18N.t('available_ask') + '</span>'
      : (p.availability === 'now' || !p.availability)
      ? '<span class="badge badge--light">' + I18N.t('available_now') + '</span>'
      : '<span class="badge badge--light">' + I18N.t('available_from') + ' ' + I18N.date(p.availability) + '</span>';

    /* Madinaty repeats a handful of floor plans, so several genuinely
       different units share a size, a bedroom count and a group -- and on
       the English side, where the Arabic advert titles are not shown, they
       end up with the same generated headline. Without a reference on the
       card they read as one advert posted several times at several prices.
       It is also the thing clients quote back to us. */
    const ref = '<span class="pcard__ref" title="' + esc(I18N.t('code')) + '">' +
      esc(I18N.t('code')) + ' ' + esc(p.code) + '</span>';

    return '' +
      '<article class="pcard" data-code="' + esc(p.code) + '">' +
        galleryMarkup(p, url, title, shots) +
        // The star that puts this unit on the buyer's shortlist. Written by
        // shortlist.js so the markup and the store can never disagree; a page
        // that does not load it simply has no star.
        (window.DARAK_SHORTLIST ? DARAK_SHORTLIST.button(p.code) : '') +
        '<div class="pcard__body">' +
          priceMarkup(p) +
          fairBadge(p) +
          offerMarkup(p) +
          '<h3 class="pcard__title"><a href="' + url + '">' + esc(title) + '</a></h3>' +
          '<div class="pcard__loc">' + icon('pin') + '<span>' + esc(locationLine(p)) + '</span></div>' +
          (specs.length ? '<ul class="pcard__specs">' + specs.join('') + '</ul>' : '') +
          fin +
          '<div class="pcard__meta">' + avail + ref + '</div>' +
          (listedText(p) ? '<div class="pcard__listed">' + icon('clock') + '<span>' + esc(listedText(p)) + '</span></div>' : '') +
          '<div class="pcard__foot">' +
            '<a class="btn btn--sm" href="' + url + '">' + I18N.t('view_details') + '</a>' +
            '<a class="btn btn--sm btn--wa btn--icon" href="' + waAboutProperty(p) + '" target="_blank" rel="noopener" ' +
               'title="' + I18N.t('whatsapp') + '" aria-label="' + I18N.t('whatsapp') + '">' + icon('whatsapp') + '</a>' +
            '<a class="btn btn--sm btn--ghost btn--icon" href="' + telLink() + '" ' +
               'title="' + I18N.t('call') + '" aria-label="' + I18N.t('call') + '">' + icon('phone') + '</a>' +
          '</div>' +
        '</div>' +
      '</article>';
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  /* ===================== LISTING PROSE =================================

     Darak write their listing descriptions in Property Finder's editor,
     which stores Markdown. 341 of the 901 imported listings use it -- 421
     bold runs, 568 bullets, 220 headings -- and until now the page printed
     the characters raw:

         # شقة للبيع في مدينة نور TMG | 209م²
         **إطلالة مفتوحة على الـ Wide Garden**
         * المساحة: **82م²**

     On top of that the whole description went into a single <p>, so HTML
     collapsed every blank line and a 2,000-character sales pitch arrived
     as one unbroken wall. Both of those made the best-written listings on
     the site look like the worst.

     prose() renders the subset that actually appears: headings, bold,
     bullets, horizontal rules, paragraphs. plain() throws all of it away,
     for the places that want characters rather than markup -- the meta
     description, og:description, JSON-LD.

     SAFETY: the text is escaped FIRST and the tags are added afterwards,
     so the only tags that can reach the DOM are the ones written here. A
     description containing <script> comes out as visible text. Never
     reorder those two steps.
     ==================================================================== */

  const MD_BULLET  = /^\s{0,3}[-*+]\s+(.*)$/;
  const MD_HEADING = /^\s{0,3}(#{1,6})\s+(.*)$/;
  const MD_RULE    = /^\s{0,3}([-*_])\s*(?:\1\s*){2,}$/;

  /* Markdown stripped down to characters. Used wherever markup would show
     up as literal punctuation: <meta> tags, og:, JSON-LD. */
  function plain(text, max) {
    let t = String(text == null ? '' : text)
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/`([^`]*)`/g, '$1')
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')   // links and images -> their label
      .split('\n')
      .map(ln => {
        if (MD_RULE.test(ln)) return '';
        const h = ln.match(MD_HEADING);
        if (h) return h[2];
        const b = ln.match(MD_BULLET);
        if (b) return b[1];
        return ln;
      })
      .join('\n')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/\s+/g, ' ')
      .trim();
    if (max && t.length > max) {
      const cut = t.slice(0, max);
      const stop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('، '), cut.lastIndexOf(' '));
      t = (stop > max * 0.5 ? cut.slice(0, stop) : cut).trim() + '…';
    }
    return t;
  }

  /* Inline markup, applied to text that is ALREADY escaped. */
  function inlineMd(safe) {
    return safe
      .replace(/```/g, '')
      .replace(/`([^`]*)`/g, '$1')
      .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
      .replace(/__([^_\n]+)__/g, '<strong>$1</strong>');
  }

  function prose(text) {
    const src = String(text == null ? '' : text).replace(/\r\n?/g, '\n');
    const lines = src.split('\n');
    const out = [];
    let para = [];     // consecutive text lines
    let list = [];     // consecutive bullet lines

    const flushPara = () => {
      if (!para.length) return;
      out.push('<p>' + inlineMd(esc(para.join('\n'))).replace(/\n/g, '<br>') + '</p>');
      para = [];
    };
    const flushList = () => {
      if (!list.length) return;
      out.push('<ul class="prose__list">' +
        list.map(li => '<li>' + inlineMd(esc(li)) + '</li>').join('') + '</ul>');
      list = [];
    };
    const flush = () => { flushPara(); flushList(); };

    lines.forEach(raw => {
      const ln = raw.replace(/\s+$/, '');
      if (!ln.trim()) { flush(); return; }

      if (MD_RULE.test(ln)) { flush(); out.push('<hr class="prose__rule">'); return; }

      const h = ln.match(MD_HEADING);
      if (h) {
        flush();
        /* Always h3. The section already owns the h2 ("About this unit"),
           and a listing description must never introduce an h1. */
        out.push('<h3 class="prose__h">' + inlineMd(esc(h[2])) + '</h3>');
        return;
      }

      const b = ln.match(MD_BULLET);
      if (b) { flushPara(); list.push(b[1]); return; }

      flushList();
      para.push(ln);
    });
    flush();

    /* A description with nothing in it at all should not leave an empty
       section behind; the caller checks for '' . */
    return out.join('');
  }

  /* ====================== FILTER / SORT ENGINE ==========================
     Read this before changing anything here. The rules below are the whole
     reason the result list can be trusted.

     1. ONE PRICE AXIS AT A TIME.
        A unit for sale is priced as a total (7,100,000 EGP). A unit for rent
        is priced per month (25,000 EGP). Comparing a budget against both at
        once is meaningless: "under 2,000,000" would sweep in every rental on
        the site. So the price range is always read on ONE axis, chosen by the
        purpose group — totals for sale, monthly rent for rent — and the
        properties page keeps a group selected at all times so the number in
        the box always means exactly one thing.

     2. A MISSING VALUE NEVER SATISFIES A RANGE.
        A unit with no price cannot be "under 2,000,000"; a shop with no
        bedrooms is not "3 bedrooms". Where a filter asks about a field the
        unit does not have, the unit is excluded, never silently kept.

     3. BEDROOMS AND BATHROOMS ARE EXACT.
        Picking 3 gives you 3, not "3 or more" — except the top chip (5+),
        which means five or more. Portals differ on this; being exact is what
        people expect when they say "I want three rooms".

     4. RANGES ARE INCLUSIVE at both ends.

     tests/filter-check.js re-implements all of this independently and asserts
     the two agree on every combination over the whole dataset. Run it after
     any change here (see the comment at the top of that file).
  ====================================================================== */

  const BEDS_PLUS = 5;   // the "5+" chip — the only non-exact bedroom value

  /* The price a unit is compared against, on its own axis.
     Returns null — not 0 — when the unit has no price, so that callers can
     tell "free" from "not published". */
  function priceOf(p) {
    const grp = lk.purpose(p.purpose) && lk.purpose(p.purpose).group;
    const v = grp === 'rent'
      ? (p.rent && p.rent.monthly)
      : (p.purpose === 'sale_installment' ? (p.installment && (p.installment.total || p.installment.down)) : p.price);
    return (v === undefined || v === null || v === '') ? null : Number(v);
  }

  /* The headline figure is only what is needed now, and nobody wrote what the
     whole comes to. It stays inside a budget search, plainly labelled, but it is
     never put in front as "the cheapest". */
  function partOnly(p) { return !!(p.purpose === 'sale_installment' && p.installment && !p.installment.total && p.installment.down); }

  /* In a sort by price: whole prices, then "needed now" only, then the units
     with no price at all, which used to come first as the cheapest of all. */
  function priceRank(p) { return priceOf(p) === null ? 2 : partOnly(p) || oddPrice(p) ? 1 : 0; }

  function byPrice(list, way) {
    return list.map(p => ({ p: p, r: priceRank(p), v: effectivePrice(p) })).sort((a, b) => (a.r - b.r) || way * (a.v - b.v)).map(x => x.p);
  }

  /* Kept for sorting and for the card markup. Sorting only ever happens
     within one purpose group, so a plain number is fine there. */
  function effectivePrice(p) {
    const v = priceOf(p);
    return v === null ? 0 : v;
  }

  /* Which axis a price range is read on, given the active filters. */
  function priceAxis(f) {
    const grp = (f && f.group) || (f && f.purpose && lk.purpose(f.purpose) && lk.purpose(f.purpose).group);
    return grp === 'rent' ? 'rent' : 'sale';
  }

  function asList(v) {
    if (v === undefined || v === null || v === '') return [];
    if (Array.isArray(v)) return v.filter(x => x !== '' && x !== null && x !== undefined);
    return String(v).split(',').map(s => s.trim()).filter(Boolean);
  }

  /* A filter value that is present and meant to be applied. 0 counts; '' does not. */
  function given(v) {
    return v !== undefined && v !== null && v !== '' && !(typeof v === 'number' && isNaN(v));
  }

  function matches(p, f) {
    f = f || {};

    // A unit code is an exact lookup; it overrides every other filter.
    if (given(f.code)) return String(p.code) === String(f.code).trim();

    const grp = lk.purpose(p.purpose) && lk.purpose(p.purpose).group;
    if (given(f.group)   && grp !== f.group)          return false;
    if (given(f.purpose) && p.purpose !== f.purpose)  return false;
    if (given(f.city)    && p.city !== f.city)        return false;

    // Zones (the Madinaty map) and types are multi-select: OR inside the set.
    const zones = asList(f.zones !== undefined ? f.zones : f.phase);
    if (zones.length && zones.indexOf(p.phase) === -1) return false;

    const types = asList(f.type);
    if (types.length && !types.some(t => isType(t, p.type))) return false;

    if (given(f.model)     && p.model !== f.model)         return false;
    if (given(f.finishing) && p.finishing !== f.finishing) return false;
    /* 'typ' is the trade's "repeated floor": any floor above the ground one. */
    if (given(f.floor)) {
      const at = p.floor === undefined || p.floor === null ? '' : String(p.floor);
      if (String(f.floor) === 'typ' ? !at || at === '0' : at !== String(f.floor)) return false;
    }
    if (given(f.garden)  && !p.garden)  return false;      // a garden of its own, not a view of one
    if (given(f.booked)  && !p.booked)  return false;      // an old booking
    if (given(f.ready)   && p.availability !== 'now') return false;
    if (given(f.cluster) && String(p.cluster) !== String(f.cluster)) return false;

    // --- bedrooms / bathrooms: exact, except the top "+" bucket ----------
    if (given(f.beds)) {
      const want = Number(f.beds), has = Number(p.beds);
      if (!isFinite(has) || p.beds === undefined || p.beds === null) return false;
      if (want >= BEDS_PLUS ? has < want : has !== want) return false;
    }
    if (given(f.baths)) {
      const want = Number(f.baths), has = Number(p.baths);
      if (!isFinite(has) || p.baths === undefined || p.baths === null) return false;
      if (want >= BEDS_PLUS ? has < want : has !== want) return false;
    }

    // --- area (m²), inclusive --------------------------------------------
    if (given(f.area_min) || given(f.area_max)) {
      const a = Number(p.area);
      if (!isFinite(a) || p.area === undefined || p.area === null) return false;
      if (given(f.area_min) && a < Number(f.area_min)) return false;
      if (given(f.area_max) && a > Number(f.area_max)) return false;
    }

    // --- price, inclusive, on a single axis ------------------------------
    if (given(f.price_min) || given(f.price_max)) {
      // Only compare like with like: on the sale axis a rental has no
      // comparable price, and the other way round.
      const axis = priceAxis(f);
      if ((axis === 'rent') !== (grp === 'rent')) return false;
      const v = priceOf(p);
      if (v === null) return false;                       // "call for price"
      if (given(f.price_min) && v < Number(f.price_min)) return false;
      if (given(f.price_max) && v > Number(f.price_max)) return false;
    }

    /* ?featured=1 predates tiers and meant "the ones we are pushing".
       That is now any PAID tier, running today -- so an old bookmark
       keeps working and starts including Premium, which is what whoever
       saved it wanted. */
    if (f.featured && !(tierPaid(p) && !tierExpired(p))) return false;

    /* ?deal=1 -- asking clearly below similar units (see fairPrice). */
    if (f.deal && !isDeal(p)) return false;

    /* ?sure=1 -- still advertised at the last reading, so nobody has to
       check first whether it is there. ?fresh=1 -- added this month. */
    if (f.sure && p.check) return false;
    if (f.fresh && !isFresh(p)) return false;

    /* The explicit tier filter the desk uses: ?tier=premium,featured.
       Matches what is in force today, so an upgrade that lapsed last week
       answers "which adverts are Premium" with no, which is the truth. */
    if (f.tier && f.tier.length && f.tier.indexOf(tierNow(p)) === -1) return false;

    /* Likewise ?status=sold,reserved. Absent means live. */
    if (f.status && f.status.length && f.status.indexOf(statusOf(p)) === -1) return false;

    /* The public catalogue hides what is no longer for sale; the desk
       passes show_closed so it can list exactly those. */
    if (!f.show_closed && !isOpen(p)) return false;

    // --- instalment constraints (instalment units only) -------------------
    if (given(f.max_down)) {
      const down = p.installment && p.installment.down;
      if (down === undefined || down === null) return false;
      if (Number(down) > Number(f.max_down)) return false;
    }
    if (given(f.min_years)) {
      const y = p.installment && p.installment.years;
      if (y === undefined || y === null) return false;
      if (Number(y) < Number(f.min_years)) return false;
    }

    const wanted = asList(f.amenities);
    if (wanted.length) {
      const has = p.amenities || [];
      if (!wanted.every(a => has.indexOf(a) > -1)) return false;
    }

    /* WORDS -- the spoken/typed search.
       SPEC: `words` is a list of terms. A unit matches only if EVERY term
       appears, case-insensitively, as a plain substring of
           code + ' ' + title_ar + ' ' + title_en + ' ' + model
       Empty or whitespace-only terms are ignored. No stemming, no fuzzy
       matching. Deliberately NOT the city/group/type labels: those are
       proper filters already, and including them would make the result
       depend on which language the page happens to be in.
       tests/filter-check.js implements this again, separately. */
    /* --- view / aspect / furnishing --------------------------------------
       SPEC: each is ONE value on the unit and a MULTI-SELECT on the filter,
       like `type`: a buyer who ticks both جاردن and لاجون wants either.
       A unit that carries no value for the field is NOT a match -- but it
       is also not a "no", and every screen that offers these filters has to
       say so, because most of the catalogue predates the fields. Where the
       value was read out of the advert rather than confirmed by an agent
       the unit lists that field in `said`; that changes what we TELL the
       buyer, never whether it matches. A filter that quietly trusted
       derived data less than confirmed data would give two different
       answers to the same question. */
    const views = asList(f.view);
    if (views.length && views.indexOf(p.view) === -1) return false;

    const aspects = asList(f.aspect);
    if (aspects.length && aspects.indexOf(p.aspect) === -1) return false;

    const furn = asList(f.furnished);
    if (furn.length && furn.indexOf(p.furnished) === -1) return false;

    const words = asList(f.words).map(function (w) { return String(w).trim().toLowerCase(); })
                                 .filter(Boolean);
    if (words.length) {
      const text = [p.code, p.title_ar, arabicOf(p.title_ar), p.title_en, p.model]
        .filter(Boolean).join(' ').toLowerCase();
      for (let i = 0; i < words.length; i++) {
        if (text.indexOf(words[i]) === -1) return false;
      }
    }

    if (given(f.q)) {
      const needle = String(f.q).toLowerCase();
      const hay = [p.code, p.title_ar, arabicOf(p.title_ar), p.title_en, p.desc_ar, p.desc_en, p.model,
        label(DATA().cities, p.city), label(DATA().phases, p.phase), typeLabel(p.type)]
        .filter(Boolean).join(' ').toLowerCase();
      if (hay.indexOf(needle) === -1) return false;
    }
    return true;
  }

  /* Added in the last 30 days. */
  function isFresh(p) {
    const t = Date.parse(p.added || '');
    return isFinite(t) && Date.now() - t < 30 * 864e5;
  }

  function search(filters, sortKey) {
    const f = filters || {};
    let out = DATA().properties.filter(p => matches(p, f));
    switch (sortKey) {
      case 'price_asc':  out = byPrice(out, 1); break;
      case 'price_desc': out = byPrice(out, -1); break;
      case 'area_asc':   out.sort((a, b) => (a.area || 0) - (b.area || 0)); break;
      case 'area_desc':  out.sort((a, b) => (b.area || 0) - (a.area || 0)); break;
      /* ---------------------- the default view -----------------------
         Newest first, with paid adverts lifted above it: Premium, then
         Featured, then the rest. This is the order Property Finder uses
         and it is what the upgrade is bought for.

         It is deliberately NOT applied to the price and area sorts above.
         If somebody asks for cheapest first and we answer with an
         expensive flat because its advert was paid for, the sort is
         lying to them, and a buyer who notices that stops trusting
         every number on the site -- which costs Darak more than an
         upgrade is worth. The default is the view most visitors see and
         never change, so the boost does its work there, and the badge
         rides along in every view regardless of order.

         tierRank reads what is in force TODAY, so a lapsed upgrade stops
         being carried at the top the morning it runs out. */
      default:
        out.sort(function (a, b) {
          /* A unit whose advert has come down may already be sold. It stays
             findable, but it never stands in front of one that is there. */
          const c = (a.check ? 1 : 0) - (b.check ? 1 : 0);
          if (c) return c;
          const t = tierRank(b) - tierRank(a);
          if (t) return t;
          return String(b.added || '').localeCompare(String(a.added || ''));
        });
        break;
    }
    return out;
  }

  /* How many units would match if ONE field were set to `value`, with every
     other current filter left in place. This is what the zone map and the
     type chips show — and it is a promise: click it and you get that many. */
  function countIf(f, field, value) {
    const probe = Object.assign({}, f);
    probe[field] = value;
    probe.page = undefined;
    return DATA().properties.filter(p => matches(p, probe)).length;
  }

  /* Smallest and largest price on the current axis, for the range slider. */
  function priceBounds(f) {
    const base = Object.assign({}, f);
    delete base.price_min; delete base.price_max;
    const vals = DATA().properties
      .filter(p => matches(p, base))
      .map(priceOf)
      .filter(v => v !== null);
    if (!vals.length) return null;
    return { min: Math.min.apply(null, vals), max: Math.max.apply(null, vals) };
  }

  function areaBounds(f) {
    const base = Object.assign({}, f);
    delete base.area_min; delete base.area_max;
    const vals = DATA().properties
      .filter(p => matches(p, base))
      .map(p => Number(p.area))
      .filter(v => isFinite(v) && v > 0);
    if (!vals.length) return null;
    return { min: Math.min.apply(null, vals), max: Math.max.apply(null, vals) };
  }

  function countBy(key, value) {
    return DATA().properties.filter(p => p[key] === value).length;
  }

  /* ========================= SELECT HELPERS ============================= */
  function fillSelect(sel, items, placeholder, opts) {
    if (!sel) return;
    const keep = sel.value;
    const o = opts || {};
    const one = it => (typeof it === 'string')
      ? '<option value="' + esc(it) + '">' + esc(it) + '</option>'
      : '<option value="' + esc(it.id) + '">' + esc(I18N.pick(it)) +
        (o.counts ? ' (' + countBy(o.counts, it.id) + ')' : '') + '</option>';

    const html = ['<option value="">' + (placeholder || I18N.t('any')) + '</option>'];

    /* Grouped: the families go in as <optgroup>, which is the browser's
       own two-level list -- it reads correctly to a screen reader, it
       collapses sensibly in the native picker on a phone, and it costs
       no JavaScript. A family nobody has a unit in is left out rather
       than shown empty, so the list says what Darak actually has. */
    if (o.groupBy && o.groupBy.length) {
      const seen = Object.create(null);
      items.forEach(it => { if (it && it.family) seen[it.family] = true; });
      o.groupBy.forEach(fam => {
        const kids = items.filter(it => it && it.family === fam.id);
        if (!kids.length) return;
        if (o.counts && !kids.some(k => countBy(o.counts, k.id) > 0)) return;
        html.push('<optgroup label="' + esc(I18N.pick(fam)) + '">' +
                  kids.map(one).join('') + '</optgroup>');
      });
      /* Anything the families do not claim still has to appear: a type
         added to data.js without a family must not vanish from the site. */
      const loose = items.filter(it => it && (!it.family ||
                      !o.groupBy.some(f => f.id === it.family)));
      if (loose.length) html.push(loose.map(one).join(''));
    } else {
      items.forEach(it => html.push(one(it)));
    }

    sel.innerHTML = html.join('');
    if (keep) sel.value = keep;
  }

  /* ============================= TOAST ================================= */
  let toastTimer;
  function toast(msg) {
    let el = document.querySelector('.toast');
    if (!el) { el = document.createElement('div'); el.className = 'toast'; document.body.appendChild(el); }
    el.textContent = msg;
    el.setAttribute('data-show', 'true');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.setAttribute('data-show', 'false'), Math.max(2600, String(msg).length * 70));
  }

  /* ========================= URL PARAMETERS ============================= */
  function params() { return new URLSearchParams(location.search); }

  function setParams(obj, replace) {
    const q = new URLSearchParams();
    Object.keys(obj).forEach(k => {
      const v = obj[k];
      if (v !== '' && v !== null && v !== undefined && !(Array.isArray(v) && !v.length)) {
        q.set(k, Array.isArray(v) ? v.join(',') : v);
      }
    });
    if (I18N.lang === 'en') q.set('lang', 'en');
    const url = location.pathname + (q.toString() ? '?' + q.toString() : '');
    history[replace ? 'replaceState' : 'pushState'](null, '', url);
  }

  /* ======================= HEADER / CHROME ============================= */
  function initChrome() {
    /* --- the two menus at the top. A press opens one and it stays, wherever
       the mouse goes, until something is chosen, the same button is pressed
       again, or the page outside it is. They used to open and shut as the
       mouse passed: the way down from the button to the list crosses a gap,
       and the list was gone before anybody reached it. */
    const megas = [...document.querySelectorAll('.has-mega')];
    const setMega = (item, on) => {
      item.setAttribute('data-open', String(on));
      const t = item.querySelector('.navlink');
      if (t) t.setAttribute('aria-expanded', String(on));
    };
    const shutMegas = but => megas.forEach(i => { if (i !== but) setMega(i, false); });
    megas.forEach(item => {
      const trigger = item.querySelector('.navlink');
      if (trigger) {
        trigger.addEventListener('click', e => {
          e.preventDefault();
          shutMegas(item);
          setMega(item, item.getAttribute('data-open') !== 'true');
        });
      }
      item.addEventListener('click', e => { if (e.target.closest('.mega a')) setMega(item, false); });
      /* Tab has walked out of it. A press on an empty spot inside also takes
         the focus away, but gives it to nothing: that is not leaving. */
      item.addEventListener('focusout', e => {
        if (e.relatedTarget && !item.contains(e.relatedTarget)) setMega(item, false);
      });
    });
    document.addEventListener('pointerdown', e => {
      if (!e.target.closest || !e.target.closest('.has-mega')) shutMegas();
    });
    window.addEventListener('pageshow', () => shutMegas());       // back to a page left with it open
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        const was = megas.find(i => i.getAttribute('data-open') === 'true');
        shutMegas();
        if (was && was.contains(document.activeElement)) was.querySelector('.navlink').focus();
        closeDrawer();
      }
    });

    // --- mobile drawer
    const drawer = document.querySelector('.drawer');
    document.querySelectorAll('[data-drawer-open]').forEach(b =>
      b.addEventListener('click', () => {
        if (!drawer) return;
        drawer.setAttribute('data-open', 'true');
        document.body.style.overflow = 'hidden';
      }));
    function closeDrawer() {
      if (!drawer) return;
      drawer.setAttribute('data-open', 'false');
      document.body.style.overflow = '';
    }
    document.querySelectorAll('[data-drawer-close]').forEach(b => b.addEventListener('click', closeDrawer));
    if (drawer) drawer.addEventListener('click', e => { if (e.target === drawer) closeDrawer(); });

    // --- drawer accordions
    document.querySelectorAll('.drawer .acc').forEach(btn => {
      btn.setAttribute('aria-expanded', 'false');
      btn.addEventListener('click', () => {
        const li = btn.closest('li'), on = li.getAttribute('data-open') !== 'true';
        li.setAttribute('data-open', String(on));
        btn.setAttribute('aria-expanded', String(on));
      });
    });

    // --- mark the current page in the nav
    const here = location.pathname.split('/').pop() || 'index.html';
    document.querySelectorAll('.nav a[href], .drawer nav a[href]').forEach(a => {
      /* Only a link to the page itself. "Flats" and "Villas" are the search page
         with a choice made: marking them all painted the whole menu as chosen. */
      if (a.getAttribute('href') === here && !a.closest('.mega')) a.setAttribute('aria-current', 'page');
    });
    if (here === 'properties.html' && megas[0]) megas[0].querySelector('.navlink').classList.add('is-here');
    document.addEventListener('darak:units', trimMenus);

    fillChrome();
    document.addEventListener('darak:lang', fillChrome);
    document.addEventListener('darak:account', fillChrome);   // sign in / out
  }

  /* Inject config-driven bits (phones, address, socials, year, links). */
  function fillChrome() {
    const c = CFG();

    document.querySelectorAll('[data-cfg-phone]').forEach(el => {
      el.textContent = c.contact.phone_primary_display;
      if (el.tagName === 'A') el.href = telLink();
    });
    document.querySelectorAll('[data-cfg-tel]').forEach(el => { el.href = telLink(); });
    document.querySelectorAll('[data-cfg-wa]').forEach(el => {
      el.href = waLink(el.getAttribute('data-cfg-wa') || '');
    });
    document.querySelectorAll('[data-cfg-email]').forEach(el => {
      el.textContent = c.contact.email; el.href = 'mailto:' + c.contact.email;
    });
    document.querySelectorAll('[data-cfg-hours]').forEach(el => {
      el.textContent = I18N.lang === 'ar' ? c.contact.working_hours_ar : c.contact.working_hours_en;
    });
    document.querySelectorAll('[data-cfg-brand]').forEach(el => {
      el.textContent = I18N.lang === 'ar' ? c.brand.name_ar : c.brand.name_en;
    });
    document.querySelectorAll('[data-cfg-legal]').forEach(el => {
      el.textContent = I18N.lang === 'ar' ? c.brand.legal_ar : c.brand.legal_en;
    });
    document.querySelectorAll('[data-cfg-tagline]').forEach(el => {
      el.textContent = I18N.lang === 'ar' ? c.brand.tagline_ar : c.brand.tagline_en;
    });
    document.querySelectorAll('[data-cfg-year]').forEach(el => {
      el.textContent = new Date().getFullYear();
    });

    /* HOW LONG DARAK HAS BEEN TRADING -- counted, never typed.

       The headline used to read "twenty years in New Cairo, fifteen inside
       Madinaty". It was true when it was written and wrong by two years and
       one year by the time anybody read it back, because 2004 and 2010 move
       further away every January and a number typed into a page does not.
       A visitor who spots a company getting its own age wrong does not then
       trust its prices.

       config.js holds the two founding years; the durations come from those
       and from today. I18N.years() gets the Arabic agreement right for any
       number, so this keeps reading properly as it climbs. */
    document.querySelectorAll('[data-cfg-tenure]').forEach(el => {
      const now = new Date().getFullYear();
      const inCairo = now - Number(c.brand.founded);
      const inMadinaty = now - Number(c.brand.madinaty_since);
      el.textContent = I18N.lang === 'ar'
        ? (I18N.years(inCairo) + ' في القاهرة الجديدة، منها ' +
           I18N.num(inMadinaty) + ' داخل مدينتي')
        : (I18N.years(inCairo) + ' in New Cairo, ' +
           inMadinaty + ' of them inside Madinaty');
    });

    // Offices
    const offBox = document.querySelector('[data-cfg-offices]');
    if (offBox) {
      offBox.innerHTML = c.offices.map(o =>
        '<div class="footer__office"><b>' + esc(I18N.lang === 'ar' ? o.name_ar : o.name_en) + '</b>' +
        '<a href="' + esc(o.maps) + '" target="_blank" rel="noopener">' +
        esc(I18N.lang === 'ar' ? o.address_ar : o.address_en) + '</a></div>').join('');
    }

    // Offices again, on a light background (contact page)
    const offLight = document.querySelector('[data-cfg-offices-light]');
    if (offLight) {
      offLight.innerHTML = c.offices.map(o =>
        '<p><b>' + esc(I18N.lang === 'ar' ? o.name_ar : o.name_en) + '</b><br>' +
        esc(I18N.lang === 'ar' ? o.address_ar : o.address_en) + '<br>' +
        '<a href="' + esc(o.maps) + '" target="_blank" rel="noopener">' +
        (I18N.lang === 'ar' ? 'افتح على الخريطة' : 'Open on the map') + '</a></p>').join('');
    }

    // Full phone list (contact page)
    const phoneList = document.querySelector('[data-cfg-phonelist]');
    if (phoneList) {
      phoneList.innerHTML = c.contact.phones.map(p =>
        '<li><b>' + esc(I18N.lang === 'ar' ? p.label_ar : p.label_en) + ':</b> ' +
        '<a href="tel:' + esc(p.number) + '" dir="ltr">' + esc(p.display) + '</a></li>').join('');
    }

    // Socials (hidden when the URL is empty)
    document.querySelectorAll('[data-cfg-socials]').forEach(box => {
      const items = Object.entries(c.social).filter(([, url]) => url);
      box.innerHTML = items.map(([k, url]) =>
        '<a href="' + esc(url) + '" target="_blank" rel="noopener" aria-label="' + (I18N.lang === 'ar' ? ({ facebook: 'فيسبوك', instagram: 'إنستجرام', youtube: 'يوتيوب', tiktok: 'تيك توك', linkedin: 'لينكد إن' })[k] || k : k) + '">' + icon(k) + '</a>').join('');
      box.hidden = !items.length;
    });

    // Floating WhatsApp button
    const wa = document.querySelector('.wa-float');
    if (wa) {
      wa.hidden = !c.options.whatsapp_float;
      wa.href = waLink(I18N.lang === 'ar'
        ? 'السلام عليكم، أرغب في الاستفسار عن وحدة في مدينتي'
        : 'Hello, I would like to enquire about a unit in Madinaty');
    }

    renderNavMenus();
  }

  /* A choice in a menu that has no unit behind it today is not offered; it
     comes back by itself the day a unit is added. */
  function trimMenus() {
    const units = DATA().properties;
    document.querySelectorAll('.mega a[href^="properties.html?"], .drawer nav a[href^="properties.html?"]').forEach(a => {
      const q = new URLSearchParams(a.getAttribute('href').split('?')[1]), f = {};
      q.forEach((v, k) => { if (k === 'phase') f.zones = [v]; else if (k !== 'lang') f[k] = k === 'type' || k === 'words' ? [v] : v; });
      if (!f.purpose && !f.group) f.group = 'sale';               // what the search page opens on
      a.hidden = !units.some(p => matches(p, f));
    });
  }

  /* Data-driven nav blocks: the Madinaty mega-menu and the drawer area list.
     Present on every page, so they live here rather than in a page script. */
  function renderNavMenus() {
    const D = DATA();

    const mega = document.querySelector('[data-madinaty-menu]');
    if (mega) {
      const groups      = D.phases.filter(p => p.city === 'madinaty');
      const HOMES = g => /^B/.test(g.id) || g.id === 'VG' || g.id === 'PRIVADO';
      const residential = groups.filter(HOMES);
      const commercial  = groups.filter(g => !HOMES(g));
      const link = g => '<a href="properties.html?city=madinaty&phase=' + g.id + '">' + esc(I18N.pick(g)) + '</a>';
      const half = Math.ceil(residential.length / 2);
      const ar = I18N.lang === 'ar';
      mega.innerHTML =
        '<div class="mega__col"><h4>' + (ar ? 'المجموعات السكنية' : 'Residential groups') + '</h4>' +
          residential.slice(0, half).map(link).join('') + '</div>' +
        '<div class="mega__col"><h4>&nbsp;</h4>' + residential.slice(half).map(link).join('') + '</div>' +
        '<div class="mega__col"><h4>' + (ar ? 'المناطق التجارية' : 'Commercial zones') + '</h4>' +
          commercial.map(link).join('') + '</div>' +
        '<div class="mega__col"><h4>' + (ar ? 'مشروعات مجاورة' : 'Nearby projects') + '</h4>' +
          D.cities.filter(c => c.id !== 'madinaty')
            .map(c => '<a href="properties.html?city=' + c.id + '">' + esc(I18N.pick(c)) + '</a>').join('') +
        '</div>';
    }

    const drawerBox = document.querySelector('[data-areas-drawer]');
    if (drawerBox) {
      drawerBox.innerHTML =
        D.cities.map(c => '<a href="properties.html?city=' + c.id + '">' + esc(I18N.pick(c)) + '</a>').join('') +
        D.phases.filter(p => p.city === 'madinaty' && /^B/.test(p.id))
          .map(p => '<a href="properties.html?city=madinaty&phase=' + p.id + '">' + esc(I18N.pick(p)) + '</a>').join('');
    }
    trimMenus();
  }

  /* Render any <i data-icon="pin"></i> placeholders in static HTML. */
  function hydrateIcons(root) {
    (root || document).querySelectorAll('[data-icon]').forEach(el => {
      if (el.getAttribute('data-icon-done')) return;
      el.innerHTML = icon(el.getAttribute('data-icon'));
      el.setAttribute('data-icon-done', '1');
    });
  }

  /* ============================== BOOT ================================= */
  /* Several scripts on one page each call boot(). The header must be wired
     ONCE: wired twice, one press on a phone opened a menu folder and closed it
     again in the same instant, and it looked like a dead button. */
  let chromed = false, redraws = false;
  function boot(pageInit) {
    I18N.init();
    hydrateIcons();
    renderPhotos();
    if (typeof pageInit === 'function' && pageInit.rerender !== false) redraws = true;
    if (!chromed) {
      chromed = true;
      initChrome();
      document.addEventListener('darak:lang', () => {
        hydrateIcons();
        renderPhotos();          // the alt text is translated too
        if (redraws) document.dispatchEvent(new CustomEvent('darak:rerender'));
      });
    }
    loadLive(() => { if (typeof pageInit === 'function') pageInit(); });
  }

  /* ==================== CARD GALLERY BEHAVIOUR ==========================
     Delegated from document, so it keeps working every time a grid, a
     carousel or a "similar units" strip re-renders without re-binding. */
  function galFind(code) {
    return DATA().properties.find(x => String(x.code) === String(code));
  }

  /* ------------------- the card gallery, paid for lazily ----------------
     Every listing has five to thirteen photos, and their ids are random
     uuids, which is the one kind of text gzip cannot compress: holding
     five per unit cost 113 KB on the wire, on every page, whether or not
     anybody looked at a second photo. data.js now carries two, and the
     rest arrive from the per-unit file the property page already uses --
     but only for someone who actually swipes.

     So the common case (scroll past a card) pays for two uuids, and the
     rare case (swipe through a card) pays one small request. Nobody waits
     for photos they were never going to look at. */
  const galPending = {};
  function galMore(p, box) {
    if (galPending[p.code]) return;
    if (photoCount(p) >= photoTotal(p)) return;     // we already hold them all
    galPending[p.code] = true;
    fetch('assets/data/desc/' + encodeURIComponent(p.code) + '.json')
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d || !d.imgs || d.pref !== p.pref) return;
        if (d.imgs.length <= photoCount(p)) return;
        p.imgs = d.imgs.slice();
        box.setAttribute('data-n', String(p.imgs.length));
      })
      .catch(function () { /* two photos is still a gallery */ });
  }

  function galStep(box, dir) {
    const n = Number(box.getAttribute('data-n')) || 1;
    if (n < 2) return;
    const p = galFind(box.getAttribute('data-code'));
    if (!p) return;
    galMore(p, box);      // fetch the rest now; this step uses what we hold
    let i = (Number(box.getAttribute('data-i')) || 0) + dir;
    if (i < 0) i = n - 1;
    if (i >= n) i = 0;
    box.setAttribute('data-i', i);

    const img = box.querySelector('img');
    if (img) { img.src = photoUrl(p, i); img.loading = 'eager'; }

    const dots = box.querySelectorAll('[data-gal-dots] i');
    if (dots.length) {
      // more photos than dots: the last dot stands for "and the rest"
      const lit = Math.min(i, dots.length - 1);
      dots.forEach((d, k) => d.className = (k === lit ? 'on' : ''));
    }
    // warm the next one so a second tap is instant
    const nxt = new Image();
    nxt.src = photoUrl(p, (i + dir + n) % n);
  }

  document.addEventListener('click', function (e) {
    const btn = e.target.closest && e.target.closest('[data-gal-prev],[data-gal-next]');
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();          // never follow the card link
    const box = btn.closest('[data-gal]');
    if (box) galStep(box, btn.hasAttribute('data-gal-next') ? 1 : -1);
  });

  /* Swipe. Most of this site's traffic is a phone, and on a phone the arrows
     are a 28px target -- dragging the photo is what people actually do. */
  (function () {
    let x0 = null, y0 = null, box = null;
    document.addEventListener('pointerdown', function (e) {
      box = e.target.closest && e.target.closest('[data-gal]');
      if (box) { x0 = e.clientX; y0 = e.clientY; }
    }, { passive: true });
    document.addEventListener('pointerup', function (e) {
      if (!box || x0 == null) { box = null; return; }
      const dx = e.clientX - x0, dy = e.clientY - y0;
      x0 = null;
      const b = box; box = null;
      if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy)) return;  // a tap, or a scroll
      // a swipe is not a click on the card
      const kill = ev => { ev.preventDefault(); ev.stopPropagation(); };
      b.addEventListener('click', kill, { capture: true, once: true });
      setTimeout(() => b.removeEventListener('click', kill, { capture: true }), 60);
      // in RTL the photos still run left-to-right, so direction is literal
      galStep(b, dx < 0 ? 1 : -1);
    }, { passive: true });
  })();

  /* Somebody writes a price and turns the wheel to read on. The browser takes
     the wheel for the number: 7,123,457 quietly became 7,100,000. The wheel is
     for the page, so the box lets go first. */
  document.addEventListener('wheel', function (e) {
    const a = document.activeElement;
    if (a && a.type === 'number' && a === e.target) a.blur();
  }, { passive: true, capture: true });

  /** Pulled sideways with a finger or a mouse: turn(1) is the next one. The
      press that ends a pull is not a press on the thing. */
  function swipe(el, turn) {
    let x = null, y = 0;
    el.addEventListener('pointerdown', e => { x = e.button ? null : e.clientX; y = e.clientY; }, { passive: true });
    el.addEventListener('pointerup', e => {
      if (x === null) return;
      const dx = e.clientX - x, dy = e.clientY - y; x = null;
      if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy)) return;
      const kill = ev => { ev.preventDefault(); ev.stopImmediatePropagation(); };
      el.addEventListener('click', kill, { capture: true, once: true });
      setTimeout(() => el.removeEventListener('click', kill, { capture: true }), 60);
      turn(dx < 0 ? 1 : -1);
    }, { passive: true });
  }

  return {
    swipe,
    cfg: CFG, data: DATA, icon, hydrateIcons, lk, label, typeLabel, isType, locationLine,
    propertyUrl, teamUnitUrl, isListed, liveReady, telLink, waLink, waAboutProperty, priceMarkup, restText, floorText, partOnly, oddPrice, purposeBadgeClass,
    card, esc, plain, prose, matches, search, effectivePrice, priceOf, priceAxis, countBy,
    photoUrl, photoCount, photoTotal, photos, cdn, offerText, galleryMarkup,
    tierOf, tierNow, tierRank, tierPaid, tierExpired, tierDaysLeft, tierFrom,
    statusOf, isOpen, tierBadge, statusBadge, today,
    renderPhotos,
    stageLabel, stageNote, stageTone,
    unitTitle, arabicOf, builtTitle, fairPrice, isDeal, isFresh, listedText, arDays, forgetLive,
    PHOTO_SIZE, PLACEHOLDER,
    countIf, priceBounds, areaBounds, BEDS_PLUS, fillSelect, toast,
    params, setParams, boot, initChrome, fillChrome
  };
})();

window.DARAK = DARAK;
