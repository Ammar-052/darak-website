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

  /* --------------------------- featured -------------------------------- */
  function renderFeatured() {
    const box = $('[data-featured]');
    if (!box) return;
    let items = DARAK.data().properties.filter(p => p.featured);
    if (items.length < 6) {
      // top up with the newest units so the row never looks half-empty
      const extra = DARAK.search({}, 'new').filter(p => !p.featured);
      items = items.concat(extra).slice(0, 6);
    } else {
      items = items.slice(0, 6);
    }
    box.innerHTML = items.map(DARAK.card).join('');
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
  const PHOTO_ALT = {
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
    $$('[data-photo]').forEach(function (el) {
      const key = el.getAttribute('data-photo');
      const src = DARAK.cdn(DARAK.data()[key + '_img'], 'full');
      if (!src) { el.hidden = true; return; }   // no photo beats a broken one
      el.hidden = false;
      if (el.getAttribute('src') !== src) el.setAttribute('src', src);
      el.alt = PHOTO_ALT[key] ? I18N.pick(PHOTO_ALT[key]) : '';
    });
  }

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

    box.innerHTML =
      groups.map(({ ph, n }) => areaTile(
        'properties.html?city=madinaty&phase=' + ph.id, ph.img,
        AREA_ICON[ph.id] || 'building', I18N.pick(ph), unit(n))).join('') +
      cities.map(({ c, n }) => areaTile(
        'properties.html?city=' + c.id, c.img,
        AREA_ICON[c.id] || 'building', I18N.pick(c), unit(n))).join('');
  }

  /* ----------------------------- stats --------------------------------- */
  function renderStats() {
    const box = $('[data-stats]');
    if (!box) return;
    box.innerHTML = DARAK.cfg().stats.map(s =>
      '<div class="stat"><b>' + DARAK.esc(s.value) + '</b><span>' +
      DARAK.esc(I18N.lang === 'ar' ? s.label_ar : s.label_en) + '</span></div>').join('');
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
    DARAK.fillSelect($('#hs-type'),  D.types,  I18N.t('all_types'));
    DARAK.fillSelect($('#hs-phase'), D.phases.filter(p => p.city === 'madinaty'), I18N.t('all_phases'));
    // "request a property" + contact + list-your-unit forms share these lists
    DARAK.fillSelect($('#r-purpose'), D.purposes, I18N.t('all_purposes'));
    DARAK.fillSelect($('#r-city'),    D.cities,   I18N.t('all_cities'));
    DARAK.fillSelect($('#r-type'),    D.types,    I18N.t('all_types'));
    // "list your unit" page only
    DARAK.fillSelect($('#a-phase'),     D.phases,     I18N.t('all_phases'));
    DARAK.fillSelect($('#a-floor'),     D.floors,     I18N.t('any'));
    DARAK.fillSelect($('#a-finishing'), D.finishings, I18N.t('any'));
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

    $$('.searchcard__tabs button').forEach(btn => {
      btn.addEventListener('click', () => {
        purpose = btn.getAttribute('data-purpose');
        $$('.searchcard__tabs button').forEach(b =>
          b.setAttribute('aria-selected', String(b === btn)));
        syncBudgetLabel();
      });
    });
    syncBudgetLabel();
    document.addEventListener('darak:lang', syncBudgetLabel);

    form.addEventListener('submit', e => {
      e.preventDefault();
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
      const code = ($('#hs-code').value || '').trim();
      if (!code) { $('#hs-code').focus(); return; }
      const hit = DARAK.data().properties.find(p => String(p.code) === code);
      if (hit) location.href = DARAK.propertyUrl(code);
      else DARAK.toast(I18N.lang === 'ar' ? 'لا توجد وحدة بهذا الكود' : 'No unit with that reference');
    };
    $('#hs-code-go').addEventListener('click', go);
    $('#hs-code').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
  }

  /* -------------------------- calculator ------------------------------- */
  function initCalculator() {
    const form = $('#calc-form');
    if (!form) return;
    const total = $('#c-total'), downPct = $('#c-down'), years = $('#c-years'), delivery = $('#c-delivery');

    function run() {
      const T = Math.max(0, Number(total.value) || 0);
      const pct = Number(downPct.value) || 0;
      const Y = Math.max(1, Number(years.value) || 1);
      const D = Math.min(Math.max(0, Number(delivery.value) || 0), T);
      const down = Math.round(T * pct / 100);
      const financed = Math.max(0, T - down - D);
      const months = Y * 12;
      const monthly = Math.round(financed / months);

      $('#c-down-out').textContent = I18N.money(down) + ' — ' + pct + '%';
      $('#c-years-out').textContent = I18N.years(Y);
      $('#c-monthly').textContent = I18N.money(monthly);
      $('#c-r-down').textContent = I18N.money(down);
      $('#c-r-delivery').textContent = I18N.money(D);
      $('#c-r-financed').textContent = I18N.money(financed);
      $('#c-r-count').textContent = months + ' ' + (I18N.lang === 'ar' ? 'قسط' : 'instalments');
      $('#c-r-yearly').textContent = I18N.money(monthly * 12);
    }

    form.addEventListener('input', run);
    document.addEventListener('darak:lang', run);
    run();
  }

  /* ------------------------------ render ------------------------------- */
  function renderAll() {
    fillSelects();
    renderPhotos();
    renderPurposeTiles();
    renderFeatured();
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
    initCalculator();
    DARAK_LEADS.init();
    document.addEventListener('darak:lang', renderAll);
  });
})();
