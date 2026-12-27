/* =============================================================================
   DARAK — HOMEPAGE AND CONTENT PAGES
   =============================================================================
   Used by index.html, about.html, contact.html, add-property.html and 404.html.
   Every renderer checks whether its container exists first, so one script can
   serve all of them: a page simply gets the blocks it actually contains.
   ========================================================================== */
(function () {
  const $  = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  /* ------------------------- purpose tiles ------------------------------ */
  const TILE_ICON = {
    sale_cash: 'money', sale_installment: 'calendar',
    rent_newlaw: 'file', rent_furnished: 'key'
  };
  const TILE_COPY = {
    sale_cash:        { ar: 'الوحدة مدفوعة بالكامل عند التعاقد. الأسرع في الإجراءات وغالباً الأقل سعراً.', en: 'Paid in full at contract. Fastest to complete and usually the lowest price.' },
    sale_installment: { ar: 'مقدم ثم أقساط شهرية أو سنوية. نعرض لك المقدم والقسط والمتبقي لكل وحدة.',   en: 'A down payment then monthly or annual instalments. We show the down payment, instalment and balance for every unit.' },
    rent_newlaw:      { ar: 'عقد إيجار غير مفروش بمدة محددة وزيادة سنوية متفق عليها.',                  en: 'An unfurnished lease for a fixed term with an agreed annual increase.' },
    rent_furnished:   { ar: 'وحدة جاهزة بالفرش والأجهزة، للإيجار الشهري أو قصير المدة.',                en: 'Ready with furniture and appliances, for monthly or short-term lets.' }
  };

  function renderPurposeTiles() {
    const box = $('[data-purpose-tiles]');
    if (!box) return;
    box.innerHTML = DARAK.data().purposes.map(p => {
      const n = DARAK.countBy('purpose', p.id);
      return '<a class="ptile" href="properties.html?purpose=' + p.id + '">' +
        '<span class="ptile__icon">' + DARAK.icon(TILE_ICON[p.id]) + '</span>' +
        '<h3>' + DARAK.esc(I18N.pick(p)) + '</h3>' +
        '<p>' + DARAK.esc(I18N.pick(TILE_COPY[p.id])) + '</p>' +
        '<span class="ptile__count">' + n + ' ' +
          (I18N.lang === 'ar' ? 'وحدة متاحة' : (n === 1 ? 'unit' : 'units')) + '</span>' +
      '</a>';
    }).join('');
  }

  /* ============================ THE TOP ================================
     RESEARCH.md part E. What the big portals put first, done honestly:
     every number below is counted from the catalogue as the page loads. */
  const AR = () => I18N.lang === 'ar';
  const L = (ar, en) => AR() ? ar : en;
  const num = n => I18N.num(n);
  const withLang = url => I18N.lang === 'en' ? url + (url.indexOf('?') > -1 ? '&' : '?') + 'lang=en' : url;
  const open = () => (DARAK.data().properties || []).filter(DARAK.isOpen);
  /* Still advertised at the last reading. What the page shows off and what
     it calls "on the market now" come from here; open() also holds units
     whose advert has come down and may be gone. */
  const live = () => open().filter(p => !p.check);

  /* Days since the listing went up; null when the date is missing. */
  function ageDays(p) {
    if (!p.added || !/^\d{4}-\d{2}-\d{2}/.test(p.added)) return null;
    return Math.round((Date.parse(DARAK.today() + 'T00:00:00Z') -
                       Date.parse(String(p.added).slice(0, 10) + 'T00:00:00Z')) / 86400000);
  }
  /* "New" means the last week -- unless nothing went up this week, in
     which case the honest window is the last fortnight or month. */
  function newWindow() {
    const ages = live().map(ageDays).filter(d => d !== null && d >= 0);
    for (const w of [7, 14, 30]) {
      const n = ages.filter(d => d <= w).length;
      if (n >= 3) return { days: w, n: n };
    }
    return null;
  }
  function median(arr) {
    if (!arr.length) return 0;
    const s = arr.slice().sort((a, b) => a - b), h = s.length >> 1;
    return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2;
  }
  /* Price per m² of cash sale units -- the same pool the comparison on
     every unit page uses: no instalment totals, no flagged prices. */
  function cashPpm(list) {
    return list.filter(p => {
      const g = DARAK.lk.purpose(p.purpose) && DARAK.lk.purpose(p.purpose).group;
      if (g !== 'sale' || p.installment || p.ask || !(p.price > 0) || !(p.area > 0)) return false;
      const v = p.price / p.area;
      return v > 1000 && v < 500000;
    }).map(p => p.price / p.area);
  }
  function deals() {
    return live().filter(p => DARAK.isDeal(p) && DARAK.photoCount(p) > 0)
      .sort((a, b) => DARAK.tierRank(b) - DARAK.tierRank(a) ||
                      DARAK.fairPrice(a).diff - DARAK.fairPrice(b).diff);
  }

  function renderHeroSub() {
    const box = $('[data-hero-sub]');
    if (!box) return;
    const n = live().length;
    box.textContent = L(
      num(n) + ' وحدة معروضة من مكتب دارك مباشرة. كل وحدة بسعرها الكامل، ومعها مقارنة صريحة بالوحدات المشابهة لها.',
      num(n) + ' units on Darak\u2019s own books. Every one shows its full price, and an honest comparison with units like it.');
  }

  function renderLive() {
    const box = $('[data-hero-live]');
    if (!box) return;
    const items = [];
    items.push({ n: num(live().length), t: L('وحدة معروضة الآن', 'units on the market'), href: 'properties.html' });
    const w = newWindow();
    if (w) items.push({ n: num(w.n), t: L('جديدة في آخر ' + DARAK.arDays(w.days), 'new in the last ' + w.days + ' days'), href: '#shelf', shelf: 'new' });
    const d = open().filter(DARAK.isDeal).length;
    if (d) items.push({ n: num(d), t: L('بسعر أقل من المشابه', 'priced below similar units'), href: 'properties.html?deal=1' });
    const apt = cashPpm(open().filter(p => p.type === 'apartment' && p.city === 'madinaty'));
    if (apt.length >= 20) items.push({
      n: I18N.money(Math.round(median(apt) / 100) * 100),
      t: L('متوسط سعر متر الشقة كاش في مدينتي', 'median cash price per m², Madinaty flats'), href: '#areas'
    });
    box.innerHTML = items.map(x =>
      '<li><a href="' + (x.href.charAt(0) === '#' ? x.href : withLang(x.href)) + '"' + (x.shelf ? ' data-goshelf="' + x.shelf + '"' : '') + '>' +
        '<b>' + DARAK.esc(x.n) + '</b><span>' + DARAK.esc(x.t) + '</span></a></li>').join('');
  }

  /* Popular searches, each with how many units it finds right now. A
     search that would find nothing is not offered. */
  function renderQuick() {
    const box = $('[data-quick]');
    if (!box) return;
    const D = DARAK.data();
    const byPhase = {};
    open().forEach(p => { if (p.city === 'madinaty' && p.phase) byPhase[p.phase] = (byPhase[p.phase] || 0) + 1; });
    const topPhases = Object.keys(byPhase).filter(id => D.phases.some(ph => ph.id === id))
      .sort((a, b) => byPhase[b] - byPhase[a]).slice(0, 2);
    /* "B10" alone means nothing to someone new to Madinaty. */
    const phaseName = id => /^B\d+$/i.test(id) ? L('مجموعة ', 'Group ') + id.toUpperCase()
      : (I18N.pick(D.phases.find(ph => ph.id === id)) || id).replace(/^(المجموعة|Group)\s+/, '');
    const list = [
      { ar: 'شقق 3 غرف', en: '3-bed flats', f: { group: 'sale', type: ['apartment'], beds: '3' }, q: 'type=apartment&beds=3' },
      { ar: 'فيلات', en: 'Villas', f: { group: 'sale', type: ['villa'] }, q: 'type=villa' }
    ].concat(topPhases.map(id => ({ ar: phaseName(id), en: phaseName(id), f: { group: 'sale', zones: [id] }, q: 'zones=' + encodeURIComponent(id) })))
     .concat([
      { ar: 'تحت 5 مليون', en: 'Under 5 million', f: { group: 'sale', price_max: 5000000 }, q: 'price_max=5000000' },
      { ar: 'إيجار مفروش', en: 'Furnished to let', f: { group: 'rent', purpose: 'rent_furnished' }, q: 'purpose=rent_furnished&group=rent' },
      { ar: 'أقل من المشابه', en: 'Below similar units', f: { group: 'sale', deal: '1' }, q: 'deal=1', hot: true }
    ]);
    const html = list.map(x => {
      const n = DARAK.search(x.f).length;
      if (!n) return '';
      return '<a class="quick__chip' + (x.hot ? ' quick__chip--hot' : '') + '" href="' + withLang('properties.html?' + x.q) + '">' +
        (x.hot ? DARAK.icon('tag') : '') + '<span>' + DARAK.esc(AR() ? x.ar : x.en) + '</span><b>' + num(n) + '</b></a>';
    }).join('');
    box.innerHTML = html ? '<span class="quick__label">' + DARAK.esc(L('بحث سريع:', 'Quick searches:')) + '</span>' + html : '';
  }

  /* One real unit on the hero: a unit with photographs asking clearly
     less than units like it. A different one each day from the best few,
     so the page someone opens every morning does not stand still. */
  function renderSpotlight() {
    const box = $('[data-spotlight]');
    if (!box) return;
    /* A moderate discount first: the biggest gaps are the likeliest to be
       a slip in the advert, and this is the most-seen unit on the site. */
    const all = deals().filter(p => DARAK.photoCount(p) > 1);
    const calm = all.filter(p => DARAK.fairPrice(p).diff >= -0.22);
    const top = (calm.length ? calm : all).slice(0, 6);
    if (!top.length) { box.hidden = true; return; }
    const day = Math.floor(Date.parse(DARAK.today() + 'T00:00:00Z') / 86400000);
    const p = top[day % top.length];
    const f = DARAK.fairPrice(p);
    const pc = Math.round(-f.diff * 100);
    box.hidden = false;
    box.innerHTML =
      '<div class="spot__head"><span class="spot__tag">' + DARAK.icon('tag') + DARAK.esc(L('لقطة اليوم', 'Today\u2019s pick')) + '</span>' +
        '<span class="spot__why">' + DARAK.esc(L('سعر المتر أقل بـ ' + pc + '% من ' + num(f.n) + ' وحدة مشابهة',
                                                  pc + '% under ' + num(f.n) + ' similar units per m²')) + '</span></div>' +
      DARAK.card(p) +
      '<a class="spot__more" href="' + withLang('properties.html?deal=1') + '">' +
        DARAK.esc(L('كل الوحدات الأقل من المشابه', 'Every unit priced below similar ones')) + DARAK.icon('arrow') + '</a>';
  }

  /* ----------------------------- the shelf ------------------------------ */
  let shelfTab = 'featured';
  function shelfItems(tab) {
    if (tab === 'new') {
      return live().filter(p => ageDays(p) !== null)
        .sort((a, b) => String(b.added).localeCompare(String(a.added))).slice(0, 6);
    }
    if (tab === 'deals') return deals().slice(0, 6);
    /* Paid adverts, dearest tier first. Premium before Featured, because
       the homepage shelf is the most-seen strip on the site and that is
       the order the money bought. Lapsed upgrades drop out on their own:
       tierNow reports what is in force today. */
    return paidNow().concat(DARAK.search({}, 'new').filter(p => !DARAK.tierPaid(p))).slice(0, 6);
  }
  function paidNow() {
    return DARAK.data().properties
      .filter(p => DARAK.tierPaid(p) && !DARAK.tierExpired(p) && DARAK.isOpen(p))
      .sort((a, b) => DARAK.tierRank(b) - DARAK.tierRank(a));
  }
  /* This tab is paid placement, so it says so. A buyer who read "our
     picks" would take it as advice, and it is an advert (Gemini's
     review, 2026-12-19). When fewer than six are paid for, the rest are
     simply the newest, and the note says that too. */
  function featuredNote() {
    const n = Math.min(paidNow().length, 6);
    if (!n) return L('لا توجد إعلانات مميّزة الآن، فهذه أحدث الوحدات.', 'No featured adverts right now, so these are the newest units.');
    return n >= 6
      ? L('إعلانات مدفوعة لأصحابها، تظهر أولاً. كل وحدة عليها شارة "مميز" أو "بريميوم".',
          'Paid adverts, shown first. Each one carries a Featured or Premium badge.')
      : L('الإعلانات المدفوعة أولاً (عليها شارة "مميز" أو "بريميوم")، ثم أحدث الوحدات.',
          'Paid adverts first (each with a Featured or Premium badge), then the newest units.');
  }
  function renderShelf() {
    const box = $('[data-shelf]');
    if (!box) return;
    const tabs = $('[data-shelf-tabs]'), note = $('[data-shelf-note]'), all = $('[data-shelf-all]');
    const w = newWindow();
    const T = {
      featured: { t: L('مميّزة', 'Featured'), href: 'properties.html?featured=1', note: featuredNote() },
      new:      { t: L('الأحدث', 'Newest'), href: 'properties.html',
                  note: L('آخر ما نزل على الموقع' + (w ? ': ' + num(w.n) + ' وحدة في آخر ' + DARAK.arDays(w.days) + '.' : '.'),
                          'The latest to go up' + (w ? ': ' + num(w.n) + ' in the last ' + w.days + ' days.' : '.')) },
      deals:    { t: L('أقل من المشابه', 'Below similar units'), href: 'properties.html?deal=1',
                  note: L('سعر المتر في هذه الوحدات أقل بـ 8% أو أكثر من متوسط الوحدات المشابهة لها (نفس النوع، وغالباً نفس المجموعة والغرف والمساحة). أسعار معروضة، وليست أسعار بيع نهائية.',
                          'Each asks at least 8% less per m² than the median of similar units (same type, and where there are enough, the same group, bedrooms and size). Asking prices, not sale prices.') }
    };
    if (!deals().length) delete T.deals;
    if (!T[shelfTab]) shelfTab = 'featured';
    tabs.innerHTML = Object.keys(T).map(k =>
      '<button type="button" role="tab" id="shelf-tab-' + k + '" aria-controls="shelf-panel" data-shelf-tab="' + k +
        '" aria-selected="' + (k === shelfTab) + '" tabindex="' + (k === shelfTab ? 0 : -1) + '">' +
        DARAK.esc(T[k].t) + '</button>').join('');
    box.setAttribute('aria-labelledby', 'shelf-tab-' + shelfTab);
    note.textContent = T[shelfTab].note;
    all.setAttribute('href', withLang(T[shelfTab].href));
    box.innerHTML = shelfItems(shelfTab).map(DARAK.card).join('');
    if (window.DARAK_SHORTLIST && DARAK_SHORTLIST.paint) DARAK_SHORTLIST.paint();
    DARAK.hydrateIcons();
  }
  /* Arrow keys inside a row of tabs or radio buttons, the way a screen
     reader user expects. In Arabic the row runs right to left, so the
     left arrow means "next". */
  function initArrowKeys() {
    document.addEventListener('keydown', e => {
      const btn = e.target.closest && e.target.closest('[role="tab"], [role="radio"]');
      if (!btn) return;
      const row = btn.closest('[role="tablist"], [role="radiogroup"]');
      if (!row) return;
      const all = Array.from(row.querySelectorAll('[role="tab"], [role="radio"]'));
      const i = all.indexOf(btn), rtl = document.documentElement.dir === 'rtl';
      let j = -1;
      if (e.key === 'ArrowRight') j = rtl ? i - 1 : i + 1;
      else if (e.key === 'ArrowLeft') j = rtl ? i + 1 : i - 1;
      else if (e.key === 'Home') j = 0;
      else if (e.key === 'End') j = all.length - 1;
      else return;
      e.preventDefault();
      const next = all[(j + all.length) % all.length];
      next.focus();
      next.click();
    });
  }

  function initShelf() {
    initArrowKeys();
    document.addEventListener('click', e => {
      const t = e.target.closest('[data-shelf-tab]');
      if (t) {
        shelfTab = t.getAttribute('data-shelf-tab'); renderShelf();
        /* Re-rendering replaced the button; keep the keyboard where it was. */
        const again = $('#shelf-tab-' + shelfTab);
        if (again && e.detail === 0) again.focus();
        return;
      }
      const g = e.target.closest('[data-goshelf]');
      if (g) {
        e.preventDefault();
        shelfTab = g.getAttribute('data-goshelf'); renderShelf();
        const sec = $('#shelf');
        if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  }

  /* ------------------------- page photography --------------------------- */
  /* The big pictures -- the hero behind the search box, the one beside the
     Why Darak copy -- are real photographs out of Darak's own listings, so
     the generator stores them in data.js the way a listing photo is stored
     and they are filled in here rather than hard-coded into the HTML.
     Mark an element with data-photo="hero" or data-photo="why".

     To use a photograph of your own instead, drop it in assets/img/ and put
     the path in data.js (hero_img / why_img) -- DARAK.cdn() passes anything
     that already looks like a path straight through. */

  /* --------------------------- area tiles ------------------------------ */
  /* Each tile carries a photograph taken in the place it names -- the
     generator picks one out of Darak's own listings in that group and puts
     it in data.js as phase.img / city.img. The mark in the corner says what
     kind of place it is, so the row still reads if a photo is slow. */
  const AREA_ICON = {
    VG: 'villa', PRIVADO: 'villa', CRAFT: 'store', EASTHUB: 'cup',
    southmed: 'waves', noor: 'home'
  };

  function areaTile(href, img, icon, name, sub) {
    const src = DARAK.cdn(img, 'card');
    return '<a class="atile' + (src ? '' : ' atile--plain') + '" href="' + href + '">' +
      (src
        ? '<img class="atile__img" src="' + DARAK.esc(src) + '" alt="" loading="lazy" ' +
          'decoding="async" width="668" height="452">'
        : '') +
      '<span class="atile__mark">' + DARAK.icon(icon) + '</span>' +
      '<span class="atile__text"><strong>' + DARAK.esc(name) + '</strong>' +
      '<span>' + DARAK.esc(sub) + '</span></span></a>';
  }

  function renderAreas() {
    const box = $('[data-area-tiles]');
    if (!box) return;
    // The Madinaty groups that actually have units, then the other projects.
    const groups = DARAK.data().phases
      .filter(ph => ph.city === 'madinaty')
      .map(ph => ({ ph, n: DARAK.countBy('phase', ph.id) }))
      .filter(x => x.n > 0);

    const cities = DARAK.data().cities
      .filter(c => c.id !== 'madinaty')
      .map(c => ({ c, n: DARAK.countBy('city', c.id) }))
      .filter(x => x.n > 0);

    const unit = n => I18N.lang === 'ar' ? (n + ' وحدة') : (n + (n === 1 ? ' unit' : ' units'));

    /* The one market fact a buyer wants per group (Zillow puts it above
       its results): what a square metre asks there. Measured on the
       group's commonest type only -- a villa metre and a flat metre are
       different things -- and left out under six units. */
    const ppmLine = ph => {
      const units = open().filter(p => p.phase === ph.id);
      const byType = {};
      units.forEach(p => { byType[p.type] = (byType[p.type] || 0) + 1; });
      const type = Object.keys(byType).sort((a, b) => byType[b] - byType[a])[0];
      const v = cashPpm(units.filter(p => p.type === type));
      if (v.length < 6) return '';
      const name = String(DARAK.typeLabel(type) || '');
      return I18N.lang === 'ar'
        ? ' · متر ' + (type === 'apartment' ? 'الشقة' : type === 'villa' ? 'الفيلا' : name) + ' ' + I18N.money(Math.round(median(v) / 1000) * 1000, { short: true })
        : ' · ' + I18N.money(Math.round(median(v) / 1000) * 1000, { short: true }) + '/m² (' + name.toLowerCase() + ')';
    };

    box.innerHTML =
      groups.map(({ ph, n }) => areaTile(
        'properties.html?city=madinaty&phase=' + ph.id, ph.img,
        AREA_ICON[ph.id] || 'building', I18N.pick(ph), unit(n) + ppmLine(ph))).join('') +
      cities.map(({ c, n }) => areaTile(
        'properties.html?city=' + c.id, c.img,
        AREA_ICON[c.id] || 'building', I18N.pick(c), unit(n))).join('');
  }

  /* ----------------------------- stats --------------------------------- */
  function renderStats() {
    const box = $('[data-stats]');
    if (!box) return;
    box.innerHTML = DARAK.cfg().stats.map(s => {
      /* A value of 'auto_listings' is filled from the catalogue rather than
         from config, so the number on the homepage is the number of units
         actually published -- today and after every import. */
      const value = s.value === 'auto_listings'
        ? I18N.num((DARAK.data().properties || []).length)
        : s.value;
      return '<div class="stat"><b>' + DARAK.esc(value) + '</b><span>' +
        DARAK.esc(I18N.lang === 'ar' ? s.label_ar : s.label_en) + '</span></div>';
    }).join('');
  }

  /* ---------------------------- services ------------------------------- */
  function renderServices() {
    const box = $('[data-services]');
    if (!box) return;
    box.innerHTML = DARAK.data().services.map(s =>
      '<article class="svc">' +
        '<span class="svc__icon">' + DARAK.icon(s.icon) + '</span>' +
        '<h3>' + DARAK.esc(I18N.pick(s, 'title')) + '</h3>' +
        '<p>' + DARAK.esc(I18N.pick(s, 'body')) + '</p>' +
      '</article>').join('');
  }

  /* ------------------------------ team --------------------------------- */
  function renderTeam() {
    const box = $('[data-team]');
    if (!box) return;
    box.innerHTML = DARAK.data().team.map(m => {
      const name = I18N.pick(m, 'name');
      const role = I18N.pick(m, 'role');
      const initial = (name || role || '•').trim().charAt(0);
      const avatar = m.photo
        ? '<img class="member__avatar" src="' + DARAK.esc(m.photo) + '" alt="' + DARAK.esc(name) + '" width="54" height="54">'
        : '<span class="member__avatar">' + DARAK.esc(initial) + '</span>';
      return '<article class="member">' + avatar +
        (name ? '<h3>' + DARAK.esc(name) + '</h3>' : '') +
        '<div class="member__role">' + DARAK.esc(role) + '</div>' +
        '<p>' + DARAK.esc(I18N.pick(m, 'desc') || '') + '</p>' +
        '<div class="member__links">' +
          '<a class="btn btn--sm btn--wa" target="_blank" rel="noopener" href="' +
            DARAK.waLink((I18N.lang === 'ar' ? 'أرغب في التحدث مع فريق: ' : 'I would like to speak to the desk: ') + role) + '">' +
            DARAK.icon('whatsapp') + I18N.t('whatsapp') + '</a>' +
          '<a class="btn btn--sm btn--ghost" href="' + (m.phone ? 'tel:' + m.phone : DARAK.telLink()) + '">' +
            DARAK.icon('phone') + I18N.t('call') + '</a>' +
        '</div></article>';
    }).join('');
  }

  /* -------------------------- testimonials ----------------------------- */
  function renderTestimonials() {
    const box = $('[data-testimonials]');
    const section = $('[data-testimonials-section]');
    if (!box || !section) return;
    const items = DARAK.data().testimonials || [];
    section.hidden = !items.length;          // hidden until real reviews are added
    box.innerHTML = items.map(t =>
      '<figure class="quote"><div class="quote__mark">”</div>' +
      '<p>' + DARAK.esc(I18N.pick(t, 'quote')) + '</p>' +
      '<footer><b>' + DARAK.esc(t.name || '') + '</b>' +
      DARAK.esc(I18N.pick(t, 'meta') || '') + '</footer></figure>').join('');
  }

  /* ----------------------------- guides -------------------------------- */
  function renderGuides() {
    const box = $('[data-guides]');
    if (!box) return;
    box.innerHTML = DARAK.data().guides.map(g =>
      '<article class="guide">' +
        '<h3>' + DARAK.esc(I18N.pick(g, 'title')) + '</h3>' +
        '<p>' + DARAK.esc(I18N.pick(g, 'excerpt')) + '</p>' +
        '<a class="arrowlink" href="contact.html?topic=' + encodeURIComponent(g.slug) + '">' +
          '<span>' + (I18N.lang === 'ar' ? 'اسأل مستشاراً' : 'Ask a consultant') + '</span>' +
          DARAK.icon('arrow') + '</a>' +
      '</article>').join('');
  }

  /* The Madinaty mega-menu and drawer area list are rendered by ui.js,
     because every page carries them. */

  /* ------------- dropdowns (whichever of these exist on the page) ------- */
  function fillSelects() {
    const D = DARAK.data();
    // homepage hero search
    DARAK.fillSelect($('#hs-city'),  D.cities, I18N.t('all_cities'));
    DARAK.fillSelect($('#hs-type'),  D.types,  I18N.t('all_types'), { groupBy: D.families });
    DARAK.fillSelect($('#hs-phase'), D.phases.filter(p => p.city === 'madinaty'), I18N.t('all_phases'));
    // "request a property" + contact + list-your-unit forms share these lists
    /* Somebody describing their own unit is choosing, not searching: "all types" made no sense there. */
    const own = !!document.querySelector('[data-lead-form="list-unit"]'), choose = I18N.t('choose');
    DARAK.fillSelect($('#r-purpose'), D.purposes, own ? choose : I18N.t('all_purposes'));
    DARAK.fillSelect($('#r-city'),    D.cities,   own ? choose : I18N.t('all_cities'));
    DARAK.fillSelect($('#r-type'),    D.types,    own ? choose : I18N.t('all_types'), { groupBy: D.families });
    // "list your unit" page only
    DARAK.fillSelect($('#a-phase'),     D.phases,     I18N.t('unsure'));
    DARAK.fillSelect($('#a-floor'),     D.floors,     I18N.t('unsure'));
    DARAK.fillSelect($('#a-finishing'), D.finishings, I18N.t('unsure'));
    /* "Not sure" rather than "any": this is a form the owner is describing
       their own unit on, not a search. Leaving it blank has to read as "I
       do not know", because that is what it means here. */
    DARAK.fillSelect($('#a-view'),      D.views,       I18N.t('unsure'));
    DARAK.fillSelect($('#a-aspect'),    D.aspects,     I18N.t('unsure'));
    DARAK.fillSelect($('#a-furnished'), D.furnishings, I18N.t('unsure'));
  }

  /* -------------------------- hero search ------------------------------ */
  function initHeroSearch() {
    const form = $('#hero-search');
    if (!form) return;
    let purpose = '';

    /* Which axis the budget box is read on. With no purpose chosen the
       properties page defaults to sale, so the label must say so too —
       a box labelled just "budget" means two different things. */
    function axis() {
      const p = purpose && DARAK.lk.purpose(purpose);
      return (p && p.group === 'rent') ? 'rent' : 'sale';
    }

    function syncBudgetLabel() {
      const lab = form.querySelector('label[for="hs-budget"]');
      if (!lab) return;
      const t = axis() === 'rent'
        ? { ar: 'أقصى إيجار شهري (ج.م)', en: 'Max monthly rent (EGP)' }
        : { ar: 'أقصى سعر إجمالي (ج.م)',  en: 'Max total price (EGP)' };
      // applyToTree restores from data-ar / data-en, so update both stores.
      lab.setAttribute('data-ar', t.ar);
      lab.setAttribute('data-en', t.en);
      lab.textContent = I18N.pick(t);
    }

    /* One choice out of five that changes no panel: a radio group, not
       tabs. One Tab stop for the group; the arrows move inside it. */
    $$('.searchcard__tabs button').forEach(btn => {
      btn.addEventListener('click', () => {
        purpose = btn.getAttribute('data-purpose');
        $$('.searchcard__tabs button').forEach(b => {
          b.setAttribute('aria-checked', String(b === btn));
          b.tabIndex = b === btn ? 0 : -1;
        });
        syncBudgetLabel();
      });
    });
    syncBudgetLabel();
    document.addEventListener('darak:lang', syncBudgetLabel);

    form.addEventListener('submit', e => {
      e.preventDefault();
      /* A typed sentence is the smart bar's job (initSmartBar). */
      const typed = $('#hs-ask');
      if (typed && typed.value.trim() && window.DARAK_ASK) return;
      const q = new URLSearchParams();
      const val = k => {
        const el = form.querySelector('[name="' + k + '"]');
        return el && el.value ? String(el.value).trim() : '';
      };

      if (purpose) q.set('purpose', purpose);
      if (val('city')) q.set('city', val('city'));
      if (val('type')) q.set('type', val('type'));
      if (val('beds')) q.set('beds', val('beds'));
      // The properties page calls Madinaty's groups "zones".
      if (val('phase')) q.set('zones', val('phase'));
      // A price only means something once the axis is named.
      if (val('price_max')) {
        q.set('price_max', val('price_max'));
        q.set('group', axis());
      }
      if (I18N.lang === 'en') q.set('lang', 'en');
      location.href = 'properties.html' + (q.toString() ? '?' + q : '');
    });

    const go = () => {
      /* Codes are digits. People type them on an Arabic keyboard (١٣٠٢…)
         or paste them from WhatsApp as "#130286990" or "كود 130286990". */
      const code = ($('#hs-code').value || '')
        .replace(/[\u0660-\u0669]/g, d => String(d.charCodeAt(0) - 0x0660))
        .replace(/[\u06F0-\u06F9]/g, d => String(d.charCodeAt(0) - 0x06F0))
        .replace(/\D/g, '');
      if (!code) { $('#hs-code').focus(); DARAK.toast(I18N.lang === 'ar' ? 'اكتب كود الوحدة أولاً، أرقام فقط' : 'Write the unit reference first, digits only'); return; }
      const hit = DARAK.data().properties.find(p => String(p.code) === code);
      if (hit) location.href = DARAK.propertyUrl(code);
      else DARAK.toast(I18N.lang === 'ar' ? 'لا توجد وحدة بهذا الكود' : 'No unit with that reference');
    };
    $('#hs-code-go').addEventListener('click', go);
    $('#hs-code').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });

    initSmartBar(form, () => purpose, axis);
  }

  /* ---------------------------- the smart bar ---------------------------
     Bayut, Rightmove and Zoopla all open on a box you can type a sentence
     into. Ours already exists on the units page (ask.js) and reads Arabic
     and English the way people say it; here it gets the front door. While
     you type it says what it understood, so nothing is guessed silently. */
  function initSmartBar(form, getPurpose, axis) {
    const input = $('#hs-ask'), said = $('#hs-said'), mic = $('#hs-mic');
    if (!input || !window.DARAK_ASK) return;

    function understood() {
      const raw = input.value.trim();
      if (!raw) { said.hidden = true; return null; }
      const r = DARAK_ASK.parse(raw);
      said.hidden = false;
      if (r.page && (r.page.first || r.empty)) {
        said.className = 'smartbar__said';
        said.innerHTML = DARAK.icon('check') + '<span>' + DARAK.esc(L('سنفتح: ', 'Opening: ')) + '<b>' + DARAK.esc(r.page.label) + '</b></span>';
      } else if (r.empty) {
        said.className = 'smartbar__said smartbar__said--miss';
        said.textContent = (r.notes && r.notes[0]) || L('لم أفهم بعد. جرّب: شقة، فيلا، B12، 3 غرف، تحت 6 مليون، إيجار.',
                             'Not sure yet. Try: flat, villa, B12, 3 bedrooms, under 6 million, rent.');
      } else {
        const FIELD = { view: 'views', aspect: 'aspects', furnished: 'furnishings' };
        const bits = (r.known || [])
          .concat((r.recorded || []).map(x => DARAK.label(DARAK.data()[FIELD[x.field]], x.value) || x.value))
          .concat((r.written || []).map(w => '\u201C' + w + '\u201D'));
        said.className = 'smartbar__said';
        said.innerHTML = DARAK.icon('check') + '<span>' + DARAK.esc(L('سنبحث عن: ', 'Searching for: ')) +
          bits.map(b => '<b>' + DARAK.esc(b) + '</b>').join(' · ') +
          (r.notes && r.notes.length ? '<small>' + DARAK.esc(r.notes[0]) + '</small>' : '') + '</span>';
      }
      return r;
    }
    let t = 0;
    input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(understood, 180); });

    form.addEventListener('submit', e => {
      const raw = input.value.trim();
      if (!raw) return;                      // the list search handles it
      e.preventDefault();
      const r = understood();
      if (r && r.page && (r.page.first || r.empty)) { location.href = DARAK_ASK.target(r); return; }
      if (!r || r.empty) { input.focus(); return; }
      DARAK_ASK.target(r);                   // leaves its notes for the results page
      const f = Object.assign({}, r.f);
      /* Choices made in the lists under the bar count too, wherever the
         sentence did not say otherwise: "3 bedrooms" typed with B10 picked
         in the list means 3 bedrooms in B10. */
      const pick = k => { const el = form.querySelector('[name="' + k + '"]'); return el && el.value ? String(el.value).trim() : ''; };
      if (pick('city') && !f.city) f.city = pick('city');
      if (pick('type') && !(f.type && f.type.length)) f.type = [pick('type')];
      if (pick('phase') && !(f.zones && f.zones.length)) f.zones = [pick('phase')];
      if (pick('beds') && !f.beds) f.beds = pick('beds');
      if (pick('price_max') && !f.price_max && !f.price_min) {
        f.price_max = pick('price_max');
        if (!f.group) f.group = axis();
      }
      /* The tab above counts too, unless the sentence said otherwise. */
      const pur = getPurpose();
      const pg = pur && DARAK.lk.purpose(pur) && DARAK.lk.purpose(pur).group;
      if (pur && !f.purpose && (!f.group || f.group === pg)) { f.purpose = pur; f.group = pg; }
      const q = new URLSearchParams();
      Object.keys(f).forEach(k => {
        const v = f[k];
        if (Array.isArray(v)) { if (v.length) q.set(k, v.join(',')); }
        else if (v !== '' && v != null) q.set(k, v);
      });
      if (I18N.lang === 'en') q.set('lang', 'en');
      location.href = 'properties.html?' + q;
    });

    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!mic) return;
    if (!SR) { mic.remove(); return; }
    mic.addEventListener('click', () => {
      let rec;
      try { rec = new SR(); } catch (err) { return; }
      rec.lang = I18N.lang === 'ar' ? 'ar-EG' : 'en-GB';
      rec.interimResults = false;
      mic.classList.add('is-live');
      rec.onresult = ev => {
        const txt = ev.results && ev.results[0] && ev.results[0][0] && ev.results[0][0].transcript;
        if (txt) { input.value = txt; understood(); }
      };
      rec.onerror = ev => DARAK.toast(I18N.t(ev.error === 'not-allowed' ? 'ask_mic_denied' : 'ask_mic_failed'));
      rec.onend = () => mic.classList.remove('is-live');
      try { rec.start(); } catch (err) { mic.classList.remove('is-live'); }
    });
  }

  /* -------------------------- calculator ------------------------------- */

  /* WHAT AN INSTALMENT PLAN ACTUALLY COSTS.
     Every instalment advert in Egypt says "no interest", and every one of
     them is telling the truth: add the payments up and you get the price.
     The cost is not in a rate, it is in the PRICE -- an instalment unit is
     simply listed higher than the same unit for cash.

     So rather than invent a rate, we measure the gap in Darak's own
     catalogue: the median price per square metre of apartments offered for
     cash, against the median of apartments offered on a plan. It is read
     from the live data every time, so it cannot drift away from the truth
     as the catalogue changes, and it returns null rather than guess when
     there are too few of either to mean anything. */
  function instalmentPremium() {
    const props = (DARAK.data() && DARAK.data().properties) || [];
    const cash = [], inst = [];
    props.forEach(function (p) {
      if (p.type !== 'apartment') return;
      const a = Number(p.area);
      if (!isFinite(a) || a <= 0) return;
      const planned = p.installment && Number(p.installment.total);
      const v = planned ? planned / a : (p.price ? Number(p.price) / a : 0);
      if (!isFinite(v) || v < 1000 || v > 500000) return;      // typos, not units
      (planned ? inst : cash).push(v);
    });
    if (cash.length < 20 || inst.length < 20) return null;
    function median(arr) {
      const s = arr.slice().sort(function (a, b) { return a - b; });
      const h = s.length >> 1;
      return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2;
    }
    const c = median(cash), i = median(inst);
    if (!(c > 0) || i <= c) return null;          // no premium worth naming
    return { share: i / c - 1, cash: c, inst: i, nCash: cash.length, nInst: inst.length };
  }

  function initCalculator() {
    const form = $('#calc-form');
    if (!form) return;
    const total = $('#c-total'), downPct = $('#c-down'), years = $('#c-years'),
          delivery = $('#c-delivery'), rise = $('#c-rise');

    function run() {
      const T = Math.max(0, Number(total.value) || 0);
      const pct = Number(downPct.value) || 0;
      const Y = Math.max(1, Number(years.value) || 1);
      const D = Math.min(Math.max(0, Number(delivery.value) || 0), T);
      const r = Math.max(0, Number(rise && rise.value) || 0) / 100;
      const down = Math.round(T * pct / 100);
      const financed = Math.max(0, T - down - D);
      const months = Y * 12;

      /* A rising instalment does not change what the plan costs; it changes
         WHEN you pay it. The same `financed` sum is spread over a stream
         that grows r% a year, so the first year is lighter and the last is
         heavier. m0 is the monthly figure that makes the stream add up. */
      const factor = r > 0 ? (Math.pow(1 + r, Y) - 1) / r : Y;
      const m0 = financed / (12 * factor);
      const mLast = m0 * Math.pow(1 + r, Math.max(0, Y - 1));
      const paid = down + D + financed;

      $('#c-down-out').textContent = I18N.money(down) + ' — ' + pct + '%';
      $('#c-years-out').textContent = I18N.years(Y);
      if ($('#c-rise-out')) $('#c-rise-out').textContent = Math.round(r * 100) + '%';
      $('#c-monthly').textContent = I18N.money(Math.round(m0));
      $('#c-r-down').textContent = I18N.money(down);
      $('#c-r-delivery').textContent = I18N.money(D);
      $('#c-r-financed').textContent = I18N.money(financed);
      $('#c-r-count').textContent = months + ' ' + (I18N.lang === 'ar' ? 'قسط' : 'instalments');
      $('#c-r-yearly').textContent = I18N.money(Math.round(m0 * 12));
      if ($('#c-r-total')) $('#c-r-total').textContent = I18N.money(Math.round(paid));

      // The first/last pair only says something once the instalment grows.
      const riseRows = document.querySelectorAll('[data-rise-only]');
      for (let i = 0; i < riseRows.length; i++) riseRows[i].hidden = !(r > 0);
      if (r > 0) {
        if ($('#c-r-first')) $('#c-r-first').textContent = I18N.money(Math.round(m0));
        if ($('#c-r-last'))  $('#c-r-last').textContent  = I18N.money(Math.round(mLast));
      }

      drawTruth(T);
    }

    function drawTruth(T) {
      const box = $('#c-truth');
      if (!box) return;
      const prem = instalmentPremium();
      if (!prem || !(T > 0)) { box.hidden = true; return; }
      box.hidden = false;
      const pct = Math.round(prem.share * 100);
      const gap = Math.round(T * prem.share / (1 + prem.share));  // of THIS plan price
      const ar = I18N.lang === 'ar';
      $('#c-truth-body').textContent = ar
        ? 'التقسيط فعلاً بدون فوائد — اجمع الأقساط تطلع نفس السعر. لكن الوحدة المعروضة بالتقسيط '
          + 'بتكون معروضة أساساً بسعر أعلى: في كتالوج دارك الفرق حوالي ' + pct + '٪ في المتر عن وحدات الكاش. '
          + 'يعني على سعر زي ده إنت بتدفع تقريباً ' + I18N.money(gap) + ' زيادة مقابل إنك تقسّط. '
          + 'ده هو ثمن التقسيط، وهو مدفون في السعر نفسه مش في فايدة مكتوبة.'
        : 'Interest-free is true — add the instalments up and you get the price. But a unit '
          + 'offered on a plan is listed higher to begin with: across Darak\'s catalogue the gap is about '
          + pct + '% per square metre against cash units. On a price like this one that is roughly '
          + I18N.money(gap) + ' more for paying over time. That is what instalments cost, and it sits '
          + 'in the price itself rather than in a stated rate.';
      $('#c-truth-src').textContent = ar
        ? 'محسوبة من ' + I18N.num(prem.nCash) + ' شقة كاش و' + I18N.num(prem.nInst)
          + ' شقة تقسيط في الكتالوج، بالوسيط. تقدير للاسترشاد، والوحدة نفسها قد تختلف.'
        : 'Worked out from ' + I18N.num(prem.nCash) + ' cash and ' + I18N.num(prem.nInst)
          + ' instalment apartments in the catalogue, by median. A guide, not a quote for one unit.';
    }

    form.addEventListener('input', run);
    document.addEventListener('darak:lang', run);
    run();
  }

  /* ------------------------------ render ------------------------------- */
  function renderAll() {
    fillSelects();
    renderHeroSub();
    renderLive();
    renderQuick();
    renderSpotlight();
    renderShelf();
    renderPurposeTiles();
    renderAreas();
    renderStats();
    renderServices();
    renderTeam();
    renderTestimonials();
    renderGuides();
    DARAK.hydrateIcons();
  }

  DARAK.boot(function () {
    renderAll();
    initHeroSearch();
    initShelf();
    initCalculator();
    DARAK_LEADS.init();
    document.addEventListener('darak:lang', renderAll);
  });
})();
