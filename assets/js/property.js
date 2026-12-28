/* =============================================================================
   DARAK — SINGLE PROPERTY PAGE
   Reads ?code=NNNNN, finds the unit in data.js and renders it.
   ========================================================================== */
(function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = s => DARAK.esc(s);

  let unit = null;
  let activeImage = 0;

  /* ------------------------------ helpers ------------------------------ */
  const isRent = p => DARAK.lk.purpose(p.purpose)?.group === 'rent';
  const row = (label, value) => value === undefined || value === null || value === '' || value === '—'
    ? '' : '<tr><th>' + esc(label) + '</th><td>' + value + '</td></tr>';

  /* ------------------------------ gallery ------------------------------
     The main shot is the CDN's full-size original; thumbs use the card size.
     Clicking the main shot opens the lightbox. Where Property Finder holds
     more photos than we captured we SAY SO rather than quietly showing
     fewer — the count comes from the export's own nimg field. */
  function gallery(p) {
    const n = DARAK.photoCount(p);
    if (!n) {
      return '<div class="gallery"><div class="gallery__main">' +
        '<img src="' + DARAK.PLACEHOLDER + '" alt="" width="800" height="500">' +
        '</div></div>';
    }
    const i = Math.min(activeImage, n - 1);
    const title = esc(DARAK.unitTitle(p));
    const total = DARAK.photoTotal(p);
    const more = total > n;

    return '<div class="gallery">' +
      '<div class="gallery__main" data-lightbox="' + i + '" role="button" tabindex="0" ' +
           'aria-label="' + (I18N.lang === 'ar' ? 'تكبير الصورة' : 'Enlarge photo') + '">' +
        '<img draggable="false" src="' + esc(DARAK.photoUrl(p, i, 'full')) + '" alt="' + title + '" ' +
             'width="800" height="500" decoding="async" ' +
             'onerror="this.onerror=null;this.src=' + "'" + DARAK.PLACEHOLDER + "'" + '">' +
        '<span class="gallery__zoom">' + DARAK.icon('expand') +
          (I18N.lang === 'ar' ? 'عرض بالحجم الكامل' : 'View full size') + '</span>' +
        '<span class="gallery__counter">' + I18N.num(i + 1) + ' / ' + I18N.num(n) + '</span>' +
      '</div>' +
      (n > 1
        ? '<div class="gallery__thumbs">' + Array.from({ length: n }, (_, k) =>
            '<button type="button" data-thumb="' + k + '" aria-pressed="' + (k === i) + '" ' +
              'aria-label="' + (I18N.lang === 'ar' ? 'صورة ' : 'Photo ') + I18N.num(k + 1) + '">' +
            '<img src="' + esc(DARAK.photoUrl(p, k)) + '" alt="" loading="lazy" decoding="async">' +
            '</button>').join('') + '</div>'
        : '') +
      (more
        ? '<p class="gallery__more">' + (I18N.lang === 'ar'
            ? ('هذه ' + I18N.num(n) + ' من ' + I18N.num(total) + ' صورة للوحدة — اطلب باقي الصور على واتساب.')
            : ('Showing ' + n + ' of ' + total + ' photos of this unit — ask us on WhatsApp for the rest.')) +
          '</p>'
        : '') +
      '</div>';
  }

  /* ------------------------------ lightbox -----------------------------
     Built once, reused. Arrow keys and Escape work; the backdrop closes it.
     Focus is returned to the gallery when it shuts. */
  let lbEl = null, lbIndex = 0, lbReturn = null;

  function lightboxEl() {
    if (lbEl) return lbEl;
    lbEl = document.createElement('div');
    lbEl.className = 'lightbox';
    lbEl.setAttribute('hidden', '');
    lbEl.innerHTML =
      '<div class="lightbox__backdrop" data-lb-close></div>' +
      '<figure class="lightbox__fig">' +
        '<img alt="" draggable="false">' +
        '<figcaption class="lightbox__cap"></figcaption>' +
      '</figure>' +
      '<button class="lightbox__x" type="button" data-lb-close aria-label="' + (I18N.lang === 'ar' ? 'إغلاق' : 'Close') + '">' +
        DARAK.icon('close') + '</button>' +
      '<button class="lightbox__nav lightbox__nav--prev" type="button" data-lb-step="-1" aria-label="' + (I18N.lang === 'ar' ? 'السابقة' : 'Previous') + '">' +
        DARAK.icon('chevron') + '</button>' +
      '<button class="lightbox__nav lightbox__nav--next" type="button" data-lb-step="1" aria-label="' + (I18N.lang === 'ar' ? 'التالية' : 'Next') + '">' +
        DARAK.icon('chevron') + '</button>';
    document.body.appendChild(lbEl);

    lbEl.addEventListener('click', e => {
      if (e.target.closest('[data-lb-close]')) return lightboxClose();
      const step = e.target.closest('[data-lb-step]');
      if (step) lightboxGo(Number(step.getAttribute('data-lb-step')));
    });
    DARAK.swipe(lbEl.querySelector('.lightbox__fig'), lightboxGo);
    document.addEventListener('keydown', e => {
      if (lbEl.hasAttribute('hidden')) return;
      if (e.key === 'Escape') lightboxClose();
      else if (e.key === 'ArrowRight') lightboxGo(1);
      else if (e.key === 'ArrowLeft') lightboxGo(-1);
    });
    return lbEl;
  }

  function lightboxPaint() {
    const n = DARAK.photoCount(unit);
    const el = lightboxEl();
    el.querySelector('img').src = DARAK.photoUrl(unit, lbIndex, 'full');
    el.querySelector('.lightbox__cap').textContent =
      I18N.num(lbIndex + 1) + ' / ' + I18N.num(n);
    el.querySelectorAll('[data-lb-step]').forEach(b => { b.hidden = n < 2; });
    if (n > 1) {   // keep the neighbours warm
      [1, -1].forEach(d => { const im = new Image(); im.src = DARAK.photoUrl(unit, (lbIndex + d + n) % n, 'full'); });
    }
  }

  function lightboxOpen(i) {
    if (!DARAK.photoCount(unit)) return;
    lbReturn = document.activeElement;
    lbIndex = i || 0;
    lightboxPaint();
    lightboxEl().removeAttribute('hidden');
    document.body.style.overflow = 'hidden';
    lightboxEl().querySelector('.lightbox__x').focus();
  }

  function lightboxGo(d) {
    const n = DARAK.photoCount(unit);
    if (n < 2) return;
    lbIndex = (lbIndex + d + n) % n;
    lightboxPaint();
  }

  /* Only the photo changes. The whole page used to be drawn again, and with it
     went whatever somebody had written in the viewing form under it. */
  function showPhoto(k) {
    const n = DARAK.photoCount(unit), main = document.querySelector('[data-lightbox]');
    if (!main || !n) return;
    activeImage = (k + n) % n;
    main.setAttribute('data-lightbox', activeImage);
    main.querySelector('img').src = DARAK.photoUrl(unit, activeImage, 'full');
    main.querySelector('.gallery__counter').textContent = I18N.num(activeImage + 1) + ' / ' + I18N.num(n);
    document.querySelectorAll('[data-thumb]').forEach(b => {
      const on = Number(b.getAttribute('data-thumb')) === activeImage, row = b.parentElement;
      b.setAttribute('aria-pressed', String(on));
      if (on) { const a = b.getBoundingClientRect(), z = row.getBoundingClientRect(); if (a.left < z.left || a.right > z.right) row.scrollBy({ left: a.left < z.left ? a.left - z.left - 8 : a.right - z.right + 8, behavior: 'smooth' }); }
    });
  }

  function lightboxClose() {
    if (!lbEl) return;
    lbEl.setAttribute('hidden', '');
    document.body.style.overflow = '';
    if (lbReturn && lbReturn.focus) lbReturn.focus();
  }

  /* ----------------------------- spec bar ------------------------------ */
  function specbar(p) {
    const cells = [];
    const cell = (ic, big, small) =>
      '<div>' + DARAK.icon(ic) + '<b>' + big + '</b><span>' + esc(small) + '</span></div>';

    if (p.beds)  cells.push(cell('bed',  p.beds, I18N.lang === 'ar' ? 'غرف نوم' : 'Bedrooms'));
    if (p.baths) cells.push(cell('bath', p.baths, I18N.lang === 'ar' ? 'حمامات' : 'Bathrooms'));
    if (p.area)  cells.push(cell('ruler', I18N.num(p.area), I18N.lang === 'ar' ? 'متر مربع' : 'Square metres'));
    if (p.land_area) cells.push(cell('home', I18N.num(p.land_area), I18N.t('land_area')));
    if (p.floor !== undefined && p.floor !== null && p.floor !== '')
      cells.push(cell('stairs', DARAK.label(DARAK.data().floors, String(p.floor)), I18N.t('floor')));
    if (Number(p.garden) > 1) cells.push(cell('tree', I18N.num(p.garden), I18N.lang === 'ar' ? 'م² حديقة خاصة' : 'm² own garden'));
    if (p.finishing)
      cells.push(cell('sparkle', DARAK.label(DARAK.data().finishings, p.finishing), I18N.t('finishing')));
    return '<div class="specbar">' + cells.join('') + '</div>';
  }

  /* --------------------------- where it is -----------------------------
     The same OpenStreetMap outlines the catalogue map uses (geo.js), with
     this unit's group picked out. A buyer reading "B10" on a listing has
     no idea whether that is beside the golf course or out on the eastern
     edge; this answers that in one glance, and it costs nothing extra
     because the coordinates are already on the page.

     It shows the GROUP, not the unit. Darak does not publish the exact
     address before a viewing is arranged, and drawing a pin at the centre
     of a group would look like precision we are not offering. The caption
     says which it is. */
  function groupMap(p) {
    const G = window.DARAK_GEO;
    if (!G || !p.phase) return '';
    const mine = G.get(p.phase);
    if (!mine || mine.kind !== 'zone') return '';     // B6, B11: no outline

    const box = G.BOX;
    const ctx = ['OUTLINE', 'GOLF', 'GOLFVIL', 'SPINE']
      .filter(id => G.get(id))
      .map(id => G.get(id).d.map(d =>
        '<path class="zmap__ctx zmap__ctx--' + id.toLowerCase() + '" d="' + d + '"/>').join(''))
      .join('');

    const others = G.drawable().filter(id => id !== p.phase)
      .map(id => G.get(id).d.map(d => '<path class="umap__other" d="' + d + '"/>').join(''))
      .join('');

    const here = mine.d.map(d => '<path class="umap__here" d="' + d + '"/>').join('') +
      '<text class="umap__lbl" x="' + mine.at[0].toFixed(1) + '" y="' + mine.at[1].toFixed(1) + '">' +
      esc(p.phase) + '</text>';

    const name = DARAK.label(DARAK.data().phases, p.phase) || p.phase;

    return '<div class="umap">' +
      '<svg viewBox="0 0 ' + box.w + ' ' + box.h + '" role="img" aria-label="' +
        esc((I18N.lang === 'ar' ? 'موقع ' : 'Where ') + name +
            (I18N.lang === 'ar' ? ' داخل مدينتي' : ' sits inside Madinaty')) + '">' +
        ctx + others + here +
      '</svg>' +
      '<p class="u-small u-muted umap__cap">' + esc(I18N.lang === 'ar'
        ? name + ' داخل مدينتي. الخريطة توضح المجموعة، وليس مكان الوحدة نفسها.'
        : name + ' within Madinaty. The map shows the group, not the unit itself.') +
      ' \u00b7 \u00a9 <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a></p>' +
      '</div>';
  }

  /* --------------------- what the buyer asks about first ----------------
     The floor, the finishing, the model, the view: what people in Madinaty
     name before anything else (RESEARCH.md, the fourth study). The honest part
     is the small print: a value read out of the advert's own wording is marked,
     because a word somebody typed in a hurry is not a visit. */
  function livingBlock(p) {
    const said = p.said || [], D = DARAK.data(), ar = I18N.lang === 'ar', T = (a, e) => (ar ? a : e);
    const lab = (list, k) => (p[k] === undefined || p[k] === null || p[k] === '' ? '' : DARAK.label(D[list], String(p[k])) || String(p[k]));
    const rows = [
      ['cluster',   T('رقم المجموعة', 'Group number'), p.cluster ? String(p.cluster) : ''],
      ['floor',     I18N.t('floor'), lab('floors', 'floor')],
      ['garden',    T('حديقة خاصة', 'Garden of its own'), p.garden ? (Number(p.garden) > 1 ? I18N.num(p.garden) + T(' م²', ' m²') : T('نعم', 'Yes')) : ''],
      ['finishing', I18N.t('finishing'), lab('finishings', 'finishing')],
      ['model',     I18N.t('model'), p.model ? String(p.model) : ''],
      ['view',      I18N.t('the_view'), lab('views', 'view')],
      ['aspect',    I18N.t('the_aspect'), lab('aspects', 'aspect')],
      ['furnished', I18N.t('the_furnished'), lab('furnishings', 'furnished')],
      ['booked',    T('الحجز', 'Booked'), p.booked ? (Number(p.booked) > 1 ? T('حجز قديم، ', 'An old booking, ') + p.booked : T('حجز قديم', 'An old booking')) : ''],
      ['alloc',     T('العقد', 'Contract'), p.alloc ? T('تخصيص', 'By allocation') : '']
    ].filter(r => r[2]);
    if (!rows.length) return '';
    const mark = k => (said.indexOf(k) > -1 ? ' <span class="dsrc">(' + esc(I18N.t('from_advert')) + ')</span>' : '');
    return '<section class="dblock"><h2>' + T('تفاصيل الوحدة', 'The details') + '</h2>' +
      '<table class="table table--boxed">' + rows.map(r => row(r[1], esc(r[2]) + mark(r[0]))).join('') + '</table>' +
      (rows.some(r => said.indexOf(r[0]) > -1)
        ? '<p class="u-small u-muted dsrc__note">' + esc(T('المكتوب بجانبه «من نص الإعلان» مأخوذ من كلام الإعلان، وليس من معاينة. تأكد منه مع المستشار قبل أن تقرر.',
            'Anything marked "from the advert text" was read out of the advert\'s own wording, not from a visit. Check it with a consultant before you count on it.')) + '</p>'
        : '') +
      '</section>';
  }

  /* ----------------------- ask before you come -------------------------
     What spoils a viewing in Madinaty is learned at the viewing: a maintenance
     difference nobody mentioned, a club share that does not move with the flat,
     instalments that turn out to be on top of the price, a flat already let.
     So the questions are here, chosen for this unit, and one press sends them.
     They are questions, not claims: nothing here says how this unit stands. */
  function questions(p) {
    const T = (a, e) => (I18N.lang === 'ar' ? a : e), tmg = p.city === 'madinaty' || p.city === 'noor', q = [];
    const add = (on, a, e) => q.push({ on: on, t: T(a, e) }), i = p.installment || {};
    add(true, 'هل الوحدة ما زالت متاحة، وهل الصور للوحدة نفسها؟', 'Is it still available, and are the photos of this very unit?');
    if (isRent(p)) {
      add(true, 'كم شهر تأمين وكم شهر مقدم؟', 'How many months\' deposit and how many in advance?');
      add(true, 'ما أقل مدة للعقد؟', 'What is the shortest lease?');
      add(false, 'مَن يدفع الصيانة والكهرباء والمياه؟', 'Who pays maintenance, electricity and water?');
      if (p.furnished || p.purpose === 'rent_furnished') add(false, 'ما الفرش والأجهزة الموجودة بالضبط، وهل التكييف في كل الغرف؟', 'Exactly what furniture and appliances are there, and is every room air-conditioned?');
      add(false, 'هل هناك شروط على المستأجر، مثل العائلات فقط أو جنسية معينة؟', 'Are there conditions on the tenant, such as families only or a certain nationality?');
    } else {
      if (p.purpose === 'sale_installment') {
        add(true, i.is === 'ask' ? 'هل الأقساط المتبقية ضمن السعر المكتوب أم فوقه؟' : 'كم المطلوب الآن بالضبط، وكم المتبقي، وما مواعيد الأقساط؟', i.is === 'ask' ? 'Are the instalments left inside the price written here, or on top of it?' : 'Exactly how much is needed now, how much is left, and when is each instalment due?');
      }
      if (tmg) {
        add(p.purpose !== 'sale_installment', 'هل وديعة الصيانة مدفوعة، وهل على الوحدة فروق صيانة؟', 'Is the maintenance deposit paid, and is any maintenance difference owed?');
        add(false, 'هل اشتراك النادي مدفوع، وهل ينتقل إلى المشتري؟', 'Is the club membership paid, and does it pass to the buyer?');
        add(false, 'هل العقد من شركة طلعت مصطفى أم تخصيص، وكم رسوم التنازل؟', 'Is the contract from Talaat Moustafa or an allocation, and what does the transfer cost?');
      }
      if (p.availability !== 'now') add(false, 'متى الاستلام الفعلي؟', 'When is the real handover?');
      add(false, 'هل عدادات الكهرباء والمياه والغاز مركّبة؟', 'Are the electricity, water and gas meters in?');
    }
    add(false, 'كم عمولة المكتب؟', 'What is the office\'s commission?');
    return q;
  }
  function beforeBlock(p) {
    const T = (a, e) => (I18N.lang === 'ar' ? a : e), q = questions(p);
    return '<section class="dblock bfr" id="before"><h2>' + T('اسأل قبل أن تأتي', 'Ask before you come') + '</h2>' +
      '<p class="bfr__lede">' + T('اختر ما يهمك، ونرد عليك قبل المعاينة حتى لا يضيع مشوارك.', 'Tick what matters to you. We answer before the viewing, so the trip is not wasted.') + '</p>' +
      '<div class="bfr__list">' + q.map((x, n) => '<label class="check"><input type="checkbox" data-bfr="' + n + '"' + (x.on ? ' checked' : '') + '><span>' + esc(x.t) + '</span></label>').join('') + '</div>' +
      '<div class="bfr__go"><a class="btn btn--wa" target="_blank" rel="noopener" data-bfr-go href="#">' + DARAK.icon('whatsapp') + '<span></span></a>' +
        '<details class="bfr__bad"><summary>' + DARAK.icon('flag') + '<span>' + T('في الإعلان خطأ؟ أخبرنا', 'Something wrong in this advert? Tell us') + '</span></summary><div class="chips">' +
          [['السعر غير صحيح', 'The price is wrong'], ['الوحدة لم تعد متاحة', 'It is no longer available'], ['الصور ليست للوحدة', 'The photos are not of this unit'], ['البيانات غير صحيحة', 'The details are wrong']].map(x =>
            '<a class="chip" target="_blank" rel="noopener" href="' + esc(DARAK.waLink(T('ملاحظة على إعلان الوحدة ' + p.code + ': ' + x[0], 'About the advert for unit ' + p.code + ': ' + x[1]))) + '">' + T(x[0], x[1]) + '</a>').join('') +
        '</div></details></div></section>';
  }
  function wireBefore(p) {
    const box = document.getElementById('before'); if (!box) return;
    const go = box.querySelector('[data-bfr-go]'), ar = I18N.lang === 'ar', q = questions(p);
    const draw = () => {
      const on = Array.from(box.querySelectorAll('[data-bfr]')).filter(x => x.checked).map(x => q[Number(x.dataset.bfr)].t);
      let href; try { href = new URL(DARAK.propertyUrl(p.code), location.href).href; } catch (e) { href = ''; }
      go.href = DARAK.waLink((ar ? 'السلام عليكم، عن الوحدة كود ' : 'Hello, about unit ref ') + p.code + (on.length ? ':\n' + on.map((t, n) => (n + 1) + '. ' + t).join('\n') : '') + '\n' + href);
      go.querySelector('span').textContent = on.length ? (ar ? 'أرسل الأسئلة على واتساب (' + on.length + ')' : 'Send the questions on WhatsApp (' + on.length + ')') : (ar ? 'اسأل على واتساب' : 'Ask on WhatsApp');
    };
    box.addEventListener('change', draw); draw();
  }

  /* --------------------------- money tables ---------------------------- */
  function financialBlock(p) {
    if (p.purpose === 'sale_installment' && p.installment) {
      const f = p.installment, ar = I18N.lang === 'ar', T = (a, e) => (ar ? a : e);
      const perM = (f.total && f.is !== 'ask' && p.area) ? I18N.money(Math.round(f.total / p.area)) : null;
      const m = v => (v ? I18N.money(v) : '');
      const read = (p.said || []).indexOf('pay') > -1;
      const how = f.is === 'now'
        ? T('المبلغ الأساسي في هذا الإعلان هو المطلوب الآن، وليس السعر كاملاً. الباقي أقساط يدفعها المشتري للشركة' + (f.total ? '، والإجمالي هنا هو مجموع الاثنين.' : '، واسأل المستشار عن إجماليها.'),
            'The main figure in this advert is what is needed now, not the whole price. The rest is instalments the buyer pays the developer' + (f.total ? '; the total here is the two together.' : '; ask the consultant what they come to.'))
        : f.is === 'ask' ? T('الإعلان يذكر أقساطًا متبقية ولا يوضح هل هي ضمن السعر أم فوقه. اسأل المستشار قبل المعاينة.', 'The advert mentions instalments still to pay and does not say whether they are inside this price or on top of it. Ask the consultant before the viewing.') : '';
      return '<section class="dblock"><h2>' + T('تفاصيل السعر والأقساط', 'The price and the instalments') + '</h2>' +
        (how ? '<p class="note note--plain">' + esc(how) + '</p>' : '') +
        '<table class="table table--boxed">' +
          row(I18N.t('need_now'),         m(f.down)) +
          row(I18N.t('remaining'),        m(f.left)) +
          row(f.is === 'ask' ? T('السعر المكتوب', 'The price written') : I18N.t('total_price'), m(f.total)) +
          row(I18N.t('monthly'),          m(f.monthly)) +
          row(I18N.t('yearly'),           m(f.yearly)) +
          row(I18N.t('until_year'),       f.until ? String(f.until) : '') +
          row(I18N.t('years'),            f.until || !f.years ? '' : I18N.years(f.years)) +
          row(I18N.t('paid_to_date'),     m(f.paid)) +
          row(I18N.t('over_price'),       m(f.over)) +
          row(I18N.t('delivery_payment'), m(f.delivery_payment)) +
          row(I18N.t('delivery'),         f.delivery ? I18N.date(f.delivery) : '') +
          row(I18N.t('price_per_m'),      perM) +
          row(I18N.t('club'),             f.club === undefined ? '' : f.club ? T('متضمنة', 'Included') : T('غير متضمنة', 'Not included')) +
        '</table>' +
        '<p class="u-small u-muted u-mt2">' + (read
          ? T('هذه الأرقام من نص الإعلان. اطلب جدول الأقساط الرسمي من المستشار قبل التعاقد.', 'These figures are read from the advert\'s own text. Ask the consultant for the official schedule before you contract.')
          : T('الأرقام أعلاه حسب آخر تحديث من المالك. يُرجى تأكيد الجدول الرسمي مع المستشار قبل التعاقد.', 'Figures are per the owner’s latest update. Please confirm the official schedule with a consultant before contracting.')) +
        '</p></section>';
    }

    if (isRent(p) && p.rent) {
      const r = p.rent;
      return '<section class="dblock"><h2>' +
        (I18N.lang === 'ar' ? 'تفاصيل الإيجار' : 'Rental details') + '</h2>' +
        '<table class="table table--boxed">' +
          row(I18N.t('monthly_rent'),  I18N.money(r.monthly)) +
          row(I18N.t('deposit'),       r.deposit ? I18N.money(r.deposit) : '') +
          row(I18N.t('lease_term'),    r.lease_years ? I18N.years(r.lease_years) : '') +
          row(I18N.t('payment_cycle'), I18N.pick(r, 'cycle')) +
          row(I18N.lang === 'ar' ? 'الزيادة السنوية' : 'Annual increase', r.increase || '') +
          row(I18N.t('maintenance'),   I18N.pick(r, 'maintenance')) +
          row(I18N.t('furnishing'),    I18N.pick(r, 'furnishing')) +
        '</table></section>';
    }

    // cash sale
    const perM = (p.price && p.area) ? I18N.money(Math.round(p.price / p.area)) : null;
    return '<section class="dblock"><h2>' +
      (I18N.lang === 'ar' ? 'تفاصيل السعر' : 'Price details') + '</h2>' +
      '<table class="table table--boxed">' +
        row(I18N.t('total_price'),  I18N.money(p.price)) +
        row(I18N.t('price_per_m'),  perM) +
        row(I18N.t('seller_type'),  I18N.pick(p, 'seller_type')) +
        row(I18N.t('finishing'),    DARAK.label(DARAK.data().finishings, p.finishing)) +
      '</table></section>';
  }

  /* ------------------------------ price box ---------------------------- */
  /* HOW THIS PRICE COMPARES (RESEARCH.md: Zillow, Rightmove, Property
     Finder). Where the unit's price per m² sits between the cheaper and
     the dearer quarter of similar units for sale for cash -- with the
     number of units, what "similar" meant, and the warning that these
     are asking prices. No answer when fewer than six compare. */
  function fairBox(p) {
    const f = DARAK.fairPrice && DARAK.fairPrice(p);
    const ar = I18N.lang === 'ar';
    if (DARAK.oddPrice(p)) return '<div class="fair fair--odd"><div class="fair__head"><b>' + (ar ? 'سعر يحتاج إلى تأكيد' : 'A price to confirm') + '</b></div><p class="fair__note">' +
      esc(ar ? 'هذا السعر أقل كثيرًا من الوحدات المشابهة. قد يكون المطلوب الآن فقط مع أقساط متبقية. اسأل المستشار: هل هذا هو السعر كاملاً؟' : 'This is far below similar units. It may be only what is needed now, with instalments left. Ask the consultant whether it is the whole price.') + '</p></div>';
    if (!f) return '';
    const pc = Math.round(Math.abs(f.diff) * 100);
    const tone = f.diff <= -0.03 ? 'low' : f.diff >= 0.03 ? 'high' : 'mid';
    const verdict = tone === 'mid'
      ? (ar ? 'قريب من المتوسط' : 'Close to the median')
      : tone === 'low'
        ? (ar ? 'أقل من المتوسط بـ ' + pc + '%' : pc + '% below the median')
        : (ar ? 'أعلى من المتوسط بـ ' + pc + '%' : pc + '% above the median');
    const D = DARAK.data();
    const what = [];
    let noun = DARAK.typeLabel(p.type) || (ar ? 'وحدة' : 'unit');
    if (!ar) { noun = String(noun).toLowerCase(); if (!/s$/.test(noun)) noun += 's'; }
    what.push(noun);
    if (f.used.indexOf('beds') > -1 && p.beds) what.push(ar ? 'بـ ' + p.beds + ' غرف' : 'with ' + p.beds + ' bedrooms');
    if (f.used.indexOf('size') > -1) what.push(ar ? 'بمساحة قريبة' : 'of a similar size');
    if (f.used.indexOf('phase') > -1 && p.phase) what.push((ar ? 'في ' : 'in ') + (DARAK.label(D.phases, p.phase) || p.phase));
    /* Where the marker sits on a track from the cheap quarter to the dear
       one, with a little room either side. */
    const lo = f.low * 0.9, hi = f.high * 1.1;
    const at = Math.max(2, Math.min(98, (f.mine - lo) / (hi - lo) * 100));
    const a = Math.max(0, Math.min(100, (f.low - lo) / (hi - lo) * 100));
    const b = Math.max(0, Math.min(100, (f.high - lo) / (hi - lo) * 100));
    return '<div class="fair fair--' + tone + '">' +
      '<div class="fair__head"><b>' + esc(verdict) + '</b><span>' + esc(ar ? 'سعر المتر' : 'per m²') + '</span></div>' +
      '<div class="fair__track" role="img" aria-label="' + esc(verdict) + '">' +
        '<span class="fair__band" style="inset-inline-start:' + a.toFixed(1) + '%;inline-size:' + (b - a).toFixed(1) + '%"></span>' +
        '<span class="fair__me" style="inset-inline-start:' + at.toFixed(1) + '%"></span>' +
      '</div>' +
      '<div class="fair__scale"><span>' + esc(ar ? 'أرخص' : 'Cheaper') + '</span><span>' + esc(ar ? 'المتوسط ' : 'Median ') + I18N.money(Math.round(f.mid)) + '</span><span>' + esc(ar ? 'أغلى' : 'Dearer') + '</span></div>' +
      '<p class="fair__note">' + esc(ar
        ? 'مقارنة بـ ' + f.n + ' ' + what.join(' ') + '، معروضة للبيع كاش على دارك. هذه أسعار معروضة، وليست أسعار بيع نهائية.'
        : 'Compared with ' + f.n + ' ' + what.join(' ') + ' for sale for cash on Darak. Asking prices, not final sale prices.') + '</p>' +
    '</div>';
  }

  /** What the big figure of an instalment unit is, and what comes with it */
  function moneyWords(f) {
    const ar = I18N.lang === 'ar';
    if (f.down) return I18N.t('need_now') + ' · ' + (f.total ? I18N.t('total_price') + ': ' + I18N.money(f.total) : DARAK.restText(f));
    if (f.is === 'ask') return (ar ? 'السعر المكتوب، وعليه أقساط متبقية' : 'The price written, with instalments left') + (f.left ? ': ' + I18N.money(f.left) : '');
    return I18N.t('total_price');
  }

  /* On a phone the price box comes after the text, the features and the map: a
     customer scrolled five screens to learn what it costs. The same figure, in
     one line under the title. The full box is still where it was. */
  function priceLine(p) {
    const f = p.purpose === 'sale_installment' && p.installment, r = isRent(p) && p.rent;
    const big = f ? I18N.money(f.down || f.total) : r ? I18N.money(p.rent.monthly) : I18N.money(p.price);
    const sub = f ? moneyWords(f) : r ? I18N.t('monthly_rent')
      : p.price && p.area ? I18N.t('price_per_m') + ': ' + I18N.money(Math.round(p.price / p.area)) : '';
    return '<a class="dprice" href="#d-money"><b>' + big + '</b>' + (sub ? '<span>' + esc(sub) + '</span>' : '') + '</a>';
  }

  /* A long description opens on its first lines, with the rest one press away. */
  function foldText() {
    const el = document.getElementById('d-prose');
    if (!el || !window.matchMedia('(max-width: 720px)').matches || el.scrollHeight < 460) return;
    el.classList.add('is-cut');
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'btn btn--sm btn--ghost dmore'; b.textContent = I18N.lang === 'ar' ? 'اقرأ الوصف كاملاً' : 'Read all of it';
    b.addEventListener('click', function () { el.classList.remove('is-cut'); b.remove(); });
    el.after(b);
  }

  function pricebox(p) {
    let big, label, sub = '', rows = '';

    if (p.purpose === 'sale_installment' && p.installment) {
      const f = p.installment;
      /* The headline is a figure we have. "Down payment: call us" in the largest
         letters on the page, above a total that is known, told nobody anything. */
      label = f.down ? I18N.t('need_now') : f.is === 'ask' ? (I18N.lang === 'ar' ? 'السعر المكتوب' : 'The price written') : I18N.t('total_price');
      big = I18N.money(f.down || f.total);
      sub = f.down ? (f.total ? I18N.t('total_price') + ': ' + I18N.money(f.total) : DARAK.restText(f))
        : f.is === 'ask' ? (I18N.lang === 'ar' ? 'وعليه أقساط متبقية' + (f.left ? ' ' + I18N.money(f.left) : '') + '. اسأل هل هي ضمن السعر أم فوقه' : 'With instalments left' + (f.left ? ' of ' + I18N.money(f.left) : '') + '. Ask whether they are inside this price') : (I18N.lang === 'ar' ? 'المقدم والقسط يؤكدهما المستشار' : 'The consultant confirms the down payment and instalments');
      rows =
        (f.monthly ? '<div><span>' + I18N.t('monthly') + '</span><b>' + I18N.money(f.monthly) + '</b></div>' : '') +
        (f.yearly ? '<div><span>' + I18N.t('yearly') + '</span><b>' + I18N.money(f.yearly) + '</b></div>' : '') +
        (f.until ? '<div><span>' + I18N.t('until_year') + '</span><b>' + f.until + '</b></div>' : f.years ? '<div><span>' + I18N.t('years') + '</span><b>' + I18N.years(f.years) + '</b></div>' : '') +
        (f.delivery ? '<div><span>' + I18N.t('delivery') + '</span><b>' + I18N.date(f.delivery) + '</b></div>' : '');
    } else if (isRent(p) && p.rent) {
      label = I18N.t('monthly_rent');
      big = I18N.money(p.rent.monthly);
      sub = p.rent.deposit ? I18N.t('deposit') + ': ' + I18N.money(p.rent.deposit) : I18N.t('per_month');
      rows =
        (p.rent.lease_years ? '<div><span>' + I18N.t('lease_term') + '</span><b>' + I18N.years(p.rent.lease_years) + '</b></div>' : '') +
        (I18N.pick(p.rent, 'cycle') ? '<div><span>' + I18N.t('payment_cycle') + '</span><b>' + esc(I18N.pick(p.rent, 'cycle')) + '</b></div>' : '');
    } else {
      label = I18N.t('total_price');
      big = I18N.money(p.price);
      if (p.price && p.area) sub = I18N.t('price_per_m') + ': ' + I18N.money(Math.round(p.price / p.area));
      /* p.ask is set by the price guard in tools/build-data.py when the
         imported figure cannot be right -- a slipped zero, or a down
         payment in the price field. Publishing nothing is correct; leaving
         the visitor to guess why is not. */
      /* Not recorded: no row at all. A dash looks like a broken page. */
      const fin = DARAK.label(DARAK.data().finishings, p.finishing);
      rows = fin ? '<div><span>' + I18N.t('finishing') + '</span><b>' + esc(fin) + '</b></div>' : '';
    }

    const availability = p.check ? I18N.t('available_ask')
      : (p.availability === 'now' || !p.availability)
      ? I18N.t('available_now')
      : I18N.t('available_from') + ' ' + I18N.date(p.availability);

    const listed = DARAK.listedText ? DARAK.listedText(p) : '';

    return '<div class="pricebox" id="d-money">' +
      '<div class="pricebox__label">' + label + '</div>' +
      '<div class="pricebox__big">' + big + '</div>' +
      '<div class="pricebox__sub">' + esc(sub) + '</div>' +
      fairBox(p) +
      (p.ask ? '<p class="pricebox__ask">' + (I18N.lang === 'ar'
        ? '\u0627\u0644\u0633\u0639\u0631 \u0627\u0644\u0645\u0646\u0634\u0648\u0631 \u0639\u0644\u0649 \u0627\u0644\u0645\u0646\u0635\u0627\u062a \u063a\u064a\u0631 \u0645\u0624\u0643\u0651\u062f \u0644\u0647\u0630\u0647 \u0627\u0644\u0648\u062d\u062f\u0629\u060c \u0648\u0644\u0627 \u0646\u0646\u0634\u0631 \u0631\u0642\u0645\u064b\u0627 \u0644\u0645 \u0646\u062a\u0623\u0643\u0651\u062f \u0645\u0646\u0647. \u062a\u0648\u0627\u0635\u0644 \u0645\u0639\u0646\u0627 \u0648\u0633\u0646\u0624\u0643\u0651\u062f \u0644\u0643 \u0627\u0644\u0633\u0639\u0631 \u0627\u0644\u062d\u0627\u0644\u064a.'
        : 'The figure published for this unit elsewhere does not hold up, and we will not print a number we have not confirmed. Ask us and we will give you the current price.') +
        '</p>' : '') +
      (p.check ? '<p class="pricebox__ask">' + (I18N.lang === 'ar'
        ? 'إعلان هذه الوحدة لم يعد منشورًا على المنصات، وقد تكون بيعت أو أُجّرت. اسألنا وسنتأكد لك من المالك، ونقترح عليك أقرب البدائل.'
        : 'This unit is no longer advertised on the portals, so it may have been sold or let. Ask us: we will check with the owner and suggest the closest alternatives.') +
        '</p>' : '') +
      '<div class="pricebox__rows">' + rows +
        '<div><span>' + (I18N.lang === 'ar' ? 'التوافر' : 'Availability') + '</span><b>' + availability + '</b></div>' +
        (listed ? '<div><span>' + (I18N.lang === 'ar' ? 'على الموقع' : 'On the site') + '</span><b>' + esc(listed) + '</b></div>' : '') +
      '</div>' +
      '<div class="pricebox__actions">' +
        '<a class="btn btn--wa btn--lg" target="_blank" rel="noopener" href="' + DARAK.waAboutProperty(p) + '">' +
          DARAK.icon('whatsapp') + (I18N.lang === 'ar' ? 'استفسر على واتساب' : 'Enquire on WhatsApp') + '</a>' +
        '<a class="btn" href="' + DARAK.telLink() + '">' + DARAK.icon('phone') +
          (I18N.lang === 'ar' ? 'اتصل بالمستشار' : 'Call a consultant') + '</a>' +
        '<a class="btn btn--ghost" href="#enquire">' +
          (I18N.lang === 'ar' ? 'اطلب معاينة' : 'Request a viewing') + '</a>' +
      '</div>' +
      '<div class="sharerow">' +
        '<button type="button" data-share>' + DARAK.icon('share') + I18N.t('share') + '</button>' +
        '<button type="button" data-copy>' + DARAK.icon('copy') + I18N.t('copy_link') + '</button>' +
        '<button type="button" data-print>' + DARAK.icon('file') + (I18N.lang === 'ar' ? 'اطبع أو احفظ PDF' : 'Print or save as PDF') + '</button>' +
      '</div>' +
    '</div>';
  }

  /* ----------------------------- enquiry form -------------------------- */
  function enquiryForm(p) {
    return '<div class="agentbox" id="enquire">' +
      '<h3>' + (I18N.lang === 'ar' ? 'اطلب معاينة أو تفاصيل' : 'Request a viewing or details') + '</h3>' +
      '<p>' + (I18N.lang === 'ar'
        ? 'اترك رقمك وسنرسل لك الصور الفعلية وجدول السداد ونرتب المعاينة.'
        : 'Leave your number and we will send the real photos and payment schedule, and arrange a viewing.') + '</p>' +
      '<form data-lead-form="unit-enquiry" data-property-code="' + p.code + '">' +
        '<div class="field"><label for="e-name">' + (I18N.lang === 'ar' ? 'الاسم' : 'Name') + '</label>' +
          '<input class="input" id="e-name" name="name" type="text" required></div>' +
        '<div class="field"><label for="e-phone">' + (I18N.lang === 'ar' ? 'الموبايل / واتساب' : 'Mobile / WhatsApp') + '</label>' +
          '<input class="input" id="e-phone" name="phone" type="tel" required dir="ltr" placeholder="01xxxxxxxxx"></div>' +
        /* WHEN. The heading offered to arrange a viewing and then gave the
           buyer nowhere to say when they were free, so arranging it took a
           phone call to ask the question the form was already asking. Both
           fields are optional: somebody who only wants the payment plan
           should not have to invent a date to get it. */
        '<div class="field-row">' +
          '<div class="field"><label for="e-date">' +
            (I18N.lang === 'ar' ? 'يوم يناسبك (اختياري)' : 'A day that suits you (optional)') + '</label>' +
            '<input class="input" id="e-date" name="visit_date" type="date" min="' + today() + '"></div>' +
          '<div class="field"><label for="e-time">' +
            (I18N.lang === 'ar' ? 'الوقت' : 'Time of day') + '</label>' +
            '<select class="select" id="e-time" name="visit_time">' +
              visitTimes().map(o => '<option value="' + o[0] + '">' + esc(o[1]) + '</option>').join('') +
            '</select></div>' +
        '</div>' +
        /* Many buyers of Madinaty live in the Gulf. A viewing by video call,
           from inside the flat, is one Darak can already do (call.html). */
        '<div class="field"><label for="e-how">' + (I18N.lang === 'ar' ? 'طريقة المعاينة' : 'How would you like to see it?') + '</label>' +
          '<select class="select" id="e-how" name="visit_how">' +
            '<option value="">' + (I18N.lang === 'ar' ? 'زيارة الوحدة' : 'Visit in person') + '</option>' +
            '<option value="video">' + (I18N.lang === 'ar' ? 'مكالمة فيديو من داخل الوحدة' : 'A video call from inside the unit') + '</option>' +
          '</select></div>' +
        '<div class="field"><label for="e-msg">' + (I18N.lang === 'ar' ? 'رسالتك' : 'Your message') + '</label>' +
          '<textarea class="textarea" id="e-msg" name="message" rows="3">' +
          esc((I18N.lang === 'ar' ? 'مهتم بالوحدة كود ' : 'Interested in unit ref ') + p.code) + '</textarea></div>' +
        '<button class="btn btn--block" type="submit">' +
          (I18N.lang === 'ar' ? 'أرسل' : 'Send') + '</button>' +
        '<p class="u-small u-muted form-lede">' + (I18N.lang === 'ar'
          ? 'طلب موعد وليس حجزاً: سيتصل بك مستشار ليؤكّد الوقت.'
          : 'This asks for a time, it does not book one — a consultant will call to confirm.') + '</p>' +
      '</form>' +
      '<div class="form-ok" data-show="false"></div>' +
    '</div>';
  }

  /** Today in the yyyy-mm-dd the date input wants, in LOCAL time.
      toISOString() is UTC, which in Cairo hands back yesterday for the first
      two or three hours of every morning -- and a date field that refuses
      today is a form that looks broken. */
  function today() {
    const d = new Date();
    const p = n => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  /* Darak's hours are 10:00-21:00, so the three slots are named rather than
     asking for a clock time nobody can promise to keep. "Any time" is first
     and selected by default: most people genuinely do not mind, and making
     them pick is friction for nothing. */
  function visitTimes() {
    return I18N.lang === 'ar'
      ? [['any', 'أي وقت'], ['morning', 'صباحاً (10 - 1)'],
         ['afternoon', 'بعد الظهر (1 - 5)'], ['evening', 'مساءً (5 - 9)']]
      : [['any', 'Any time'], ['morning', 'Morning (10am - 1pm)'],
         ['afternoon', 'Afternoon (1pm - 5pm)'], ['evening', 'Evening (5pm - 9pm)']];
  }

  /* -------------------------------- render ----------------------------- */
  /* One HTML file serves all 901 units, so its canonical URL and its social
     preview are wrong until they are pointed at the unit actually on screen.
     Google renders the page before indexing it and honours what it finds
     here, which is what stops 901 units collapsing into one indexed page.

     WhatsApp and Facebook do NOT run scripts, so a shared unit link still
     previews with the Darak card rather than that unit's own photo. Fixing
     that properly means writing a real HTML file per unit at build time;
     see README, "Known limits".  */
  function meta(sel, attr, value) {
    const el = document.querySelector(sel);
    if (el && value) el.setAttribute(attr, value);
  }

  function pageMeta(p, title, desc) {
    const url = location.origin + location.pathname + '?code=' + encodeURIComponent(p.code);
    meta('link[rel="canonical"]', 'href', url);
    /* The alternates carry ?code= too, or all 901 units would point their
       Arabic and English versions at the same two URLs -- which is the
       same mistake as one canonical for the lot, made twice. */
    meta('link[hreflang="ar"]', 'href', url + '&lang=ar');
    meta('link[hreflang="en"]', 'href', url + '&lang=en');
    meta('link[hreflang="x-default"]', 'href', url);
    meta('meta[property="og:url"]', 'content', url);
    meta('meta[property="og:title"]', 'content', title);
    if (desc) meta('meta[property="og:description"]', 'content', DARAK.plain(desc, 200));
    const shot = DARAK.photoUrl(p, 0, 'card_jpg');
    if (shot && shot !== DARAK.PLACEHOLDER) meta('meta[property="og:image"]', 'content', shot);
    meta('meta[property="og:locale"]', 'content', I18N.lang === 'ar' ? 'ar_EG' : 'en_GB');
  }

  /* ======================================================================
     STRUCTURED DATA  (schema.org, as JSON-LD)

     What this actually buys, without overselling it:

       * BreadcrumbList is the one node here with a documented Google rich
           result -- the "Home > Properties > Madinaty" trail under the
           search result instead of a bare URL.
       * Everything else describes the unit properly: flat or villa, floor
           area, rooms, which compound and phase, the price, and whether
           it is a sale or a let. Google has NO rich result for property
           listings, so none of it earns a badge. It earns being
           understood, which is what decides whether the right search ever
           reaches the unit at all.

     Deliberately NOT marked up as a schema.org Product. Product is for
     goods in a shop; property is not eligible for its rich results, and
     claiming it collects warnings in the Rich Results Test and nothing
     else. An Offer whose itemOffered is an Accommodation is the correct
     shape, and it validates clean.

     Injected from script, like the rest of this page. Google renders a
     page before indexing it, so JSON-LD added here is read. What does NOT
     read it is WhatsApp and Facebook, which run no scripts at all -- see
     "Known limits" in README.
     =================================================================== */

  /* schema.org has no type for a shop or an office UNIT -- its commercial
     types describe businesses, not the premises. Place is the honest
     neutral parent for those. Accommodation subtypes are used only where
     the unit really is somewhere to live, because that is what carries
     numberOfRooms and floorSize. */
  const SCHEMA_TYPE = {
    apartment: 'Apartment', duplex: 'Apartment', penthouse: 'Apartment',
    chalet:    'Apartment',
    villa:     'House',     townhouse:  'House', twinhouse: 'House',
    ivilla:    'House',
    shop:      'Place',     office:     'Place', clinic:    'Place',
    restaurant:'Place',     cafe:       'Place', land:      'Place'
  };

  /* ---------------------- where this site lives ------------------------
     Worked out from the page being read, not written down. These @id and
     breadcrumb values have to match the ones in index.html exactly or
     Google treats them as two unrelated things, and the one way to
     guarantee a match is to derive both from the address the visitor is
     actually on.

     It also survives the move to a real domain with no edit: on
     ammar-052.github.io/darak-website/ it returns that, and the morning
     darakmadinaty.com starts answering it returns that instead. A
     hard-coded host would have kept publishing the old address from the
     new site -- which is the specific mistake that makes Google index a
     domain as a duplicate of another and rank neither.

     The slice to the last "/" is what drops property.html and keeps any
     folder the site is served from. */
  const LD_HOME  = location.origin +
                   location.pathname.slice(0, location.pathname.lastIndexOf('/') + 1);
  const LD_AGENT = LD_HOME + '#agent';   // the node index.html publishes

  function ldAddress(p) {
    const D = DARAK.data();
    const a = {
      '@type': 'PostalAddress',
      addressLocality: DARAK.label(D.cities, p.city) || 'Madinaty',
      addressRegion: 'Cairo',
      addressCountry: 'EG'
    };
    /* The phase is as precise as a published listing ever gets. The exact
       address is given when a viewing is arranged, which is also what the
       Location block on this page says -- so saying more here would
       contradict the page. */
    if (p.phase) a.streetAddress = DARAK.label(D.phases, p.phase);
    return a;
  }

  function ldUnit(p, url, title) {
    const D = DARAK.data();
    const node = {
      '@type': SCHEMA_TYPE[p.type] || 'Place',
      '@id': url + '#unit',
      name: title,
      url: url,
      address: ldAddress(p)
    };

    if (Number(p.area) > 0) {
      node.floorSize = {
        '@type': 'QuantitativeValue',
        value: Number(p.area),
        unitCode: 'MTK'        // UN/CEFACT for square metre
      };
    }
    /* numberOfRooms and numberOfBathroomsTotal belong to Accommodation, so
       they go on a flat or a villa and never on a shop. */
    if (node['@type'] !== 'Place') {
      if (Number(p.beds)  > 0) node.numberOfRooms = Number(p.beds);
      if (Number(p.baths) > 0) node.numberOfBathroomsTotal = Number(p.baths);
    }
    const feats = (p.amenities || [])
      .map(a => DARAK.label(D.amenities, a))
      .filter(Boolean)
      .map(nm => ({ '@type': 'LocationFeatureSpecification', name: nm, value: true }));
    /* ---- view, aspect and furnishing: only where a person said so ----
       These three are published to Google as amenity features, but ONLY
       when a human confirmed them. p.said lists the ones a script worked
       out from the wording of an advert, and a guess is not a fact once
       it is machine-readable: on the page a derived value carries "(from
       the advert text)" beside it, and structured data has nowhere to put
       that caveat. Google does not see the caveat, so Google does not see
       the guess.

       Confirm one in admin.html and it drops out of said and appears here
       -- which is the incentive working the right way round. */
    const told = p.said || [];
    [['view', D.views], ['aspect', D.aspects], ['furnished', D.furnishings]]
      .forEach(function (pair) {
        const k = pair[0];
        if (!p[k] || told.indexOf(k) > -1) return;      // missing, or derived
        const nm = DARAK.label(pair[1], p[k]);
        if (nm) feats.push({ '@type': 'LocationFeatureSpecification',
                             name: nm, value: true });
      });

    if (feats.length) node.amenityFeature = feats;

    const shots = [];
    for (let i = 0; i < Math.min(DARAK.photoCount(p), 8); i++) {
      const u = DARAK.photoUrl(p, i, 'card_jpg');
      if (u && u !== DARAK.PLACEHOLDER) shots.push(u);
    }
    if (shots.length) node.photo = shots;

    return node;
  }

  function ldOffer(p, url) {
    const price = DARAK.priceOf(p);
    if (price === null) return null;      // never publish a price we do not have

    const grp = DARAK.lk.purpose(p.purpose) && DARAK.lk.purpose(p.purpose).group;
    const offer = {
      '@type': 'Offer',
      '@id': url + '#offer',
      url: url,
      price: price,
      priceCurrency: 'EGP',
      itemOffered: { '@id': url + '#unit' },
      seller: { '@id': LD_AGENT },
      /* GoodRelations business functions. Without this a 25,000 and a
         7,100,000 look like the same kind of number. */
      businessFunction: grp === 'rent'
        ? 'http://purl.org/goodrelations/v1#LeaseOut'
        : 'http://purl.org/goodrelations/v1#Sell'
    };

    /* A rent figure is per month. Saying "price: 25000" and stopping there
       describes a villa that costs less than a phone, so the period is
       spelled out as a unit price specification. */
    if (grp === 'rent') {
      offer.priceSpecification = {
        '@type': 'UnitPriceSpecification',
        price: price,
        priceCurrency: 'EGP',
        unitCode: 'MON',               // UN/CEFACT for month
        billingDuration: 1,
        billingIncrement: 1
      };
    }

    /* "now" or nothing means available; anything else is a date. */
    if (p.check) {
      /* Not advertised any more: claim nothing to a search engine. */
    } else if (!p.availability || p.availability === 'now') {
      offer.availability = 'https://schema.org/InStock';
    } else {
      offer.availability = 'https://schema.org/PreOrder';
      offer.availabilityStarts = p.availability;
    }

    if (p.purpose === 'sale_installment' && p.installment) {
      const parts = [];
      if (p.installment.down    != null) parts.push('Needed now ' + p.installment.down + ' EGP');
      if (p.installment.monthly != null) parts.push('Monthly ' + p.installment.monthly + ' EGP');
      if (p.installment.years   != null) parts.push('Over ' + p.installment.years + ' years');
      if (parts.length) offer.description = parts.join(' | ');
    }
    return offer;
  }

  function ldBreadcrumb(p, url) {
    const D = DARAK.data();
    const ar = I18N.lang === 'ar';
    const items = [
      [ar ? 'الرئيسية' : 'Home',       LD_HOME],
      [ar ? 'العقارات' : 'Properties', LD_HOME + 'properties.html'],
      [DARAK.label(D.cities, p.city),  LD_HOME + 'properties.html?city=' + p.city],
      [DARAK.unitTitle(p),             url]
    ].filter(it => it[0]);
    return {
      '@type': 'BreadcrumbList',
      '@id': url + '#breadcrumb',
      itemListElement: items.map((it, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: it[0],
        item: it[1]
      }))
    };
  }

  function structuredData(p, title, desc) {
    const url = LD_HOME + 'property.html?code=' + encodeURIComponent(p.code);
    const graph = [ldBreadcrumb(p, url)];

    const listing = {
      '@type': 'RealEstateListing',
      '@id': url + '#listing',
      url: url,
      name: title,
      inLanguage: I18N.lang === 'ar' ? 'ar-EG' : 'en-GB',
      isPartOf: { '@id': LD_HOME + '#website' },
      breadcrumb: { '@id': url + '#breadcrumb' },
      about: { '@id': url + '#unit' },
      provider: { '@id': LD_AGENT }
    };
    if (desc)    listing.description = DARAK.plain(desc, 320);
    if (p.added) listing.datePosted  = p.added;
    graph.push(listing);

    graph.push(ldUnit(p, url, title));
    const offer = ldOffer(p, url);
    if (offer) graph.push(offer);

    /* One node, replaced in place. renderUnit() runs again on every
       language switch, so appending would leave a stale Arabic graph
       behind the English one. */
    let el = document.getElementById('ld-unit');
    if (!el) {
      el = document.createElement('script');
      el.type = 'application/ld+json';
      el.id = 'ld-unit';
      document.head.appendChild(el);
    }
    el.textContent = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }, null, 2);
  }

  /* ---------------------- when the flat has gone -----------------------
     A sold unit drops out of the catalogue, but its page stays reachable:
     people bookmark a flat, WhatsApp the link to a spouse, and come back
     to it a fortnight later. Turning that into a dead page would be the
     rudest possible answer.

     So the page stays, and says plainly at the top that it is gone,
     before the price and before the enquiry form -- which is the order
     somebody reads in. Then it offers the nearest three things Darak
     actually has, because the person reading this still wants a flat;
     they just cannot have this one.

     This is the public half of the same problem the desk page watches
     from the other side. A unit sold and still advertised costs twice:
     the advert, and the buyer who rings about something that is gone.
     The desk stops Darak paying for it; this stops the caller wasting
     their afternoon on it. */
  function goneNotice(p) {
    if (DARAK.isOpen(p)) return '';
    const D = DARAK.data();
    const what = DARAK.label(D.statuses, DARAK.statusOf(p));
    const when = p.closed_on ? I18N.date(p.closed_on) : '';

    /* The nearest alternatives: same purpose, same area of Madinaty,
       same sort of place. Widen to the whole city rather than show
       nothing -- an empty "similar units" block is worse than a loose
       match, because it reads as "we have nothing". */
    let near = DARAK.search({
      group: (DARAK.lk.purpose(p.purpose) || {}).group,
      zones: p.phase ? [p.phase] : undefined,
      type: p.type ? [p.type] : undefined
    }).filter(x => x.code !== p.code);
    if (near.length < 3) {
      near = DARAK.search({ group: (DARAK.lk.purpose(p.purpose) || {}).group,
                            city: p.city })
        .filter(x => x.code !== p.code);
    }

    /* Closest on size, so "similar" means something measurable rather
       than "the three the sort happened to put first". */
    if (p.area) {
      near = near.slice().sort((a, b) =>
        Math.abs((a.area || 0) - p.area) - Math.abs((b.area || 0) - p.area));
    }
    near = near.slice(0, 3);

    return '<div class="gone">' +
      '<p class="gone__head">' + DARAK.icon('clock') + ' <b>' +
        esc(I18N.lang === 'ar'
          ? 'هذه الوحدة ' + what + (when ? ' يوم ' + when : '')
          : 'This one is ' + String(what).toLowerCase() + (when ? ' — ' + when : '')) +
      '</b></p>' +
      '<p class="u-small">' + esc(I18N.lang === 'ar'
        ? 'تركنا الصفحة لمن حفظ رابطها، لكن الوحدة غير متاحة للبيع أو الإيجار الآن.'
        : 'The page is still here so a saved link still works, but the unit is no longer available.') +
      '</p>' +
      (near.length
        ? '<div class="gone__near">' +
            '<p class="u-small u-mb0"><b>' + esc(I18N.lang === 'ar'
              ? 'الأقرب لها عندنا الآن:' : 'The closest we have now:') + '</b></p>' +
            near.map(x =>
              '<a class="gone__card" href="' + DARAK.propertyUrl(x) + '">' +
                '<b>' + esc(DARAK.unitTitle(x)) + '</b>' +
                '<span class="u-small u-muted">' + esc(DARAK.locationLine(x)) + '</span>' +
              '</a>').join('') +
          '</div>'
        : '') +
    '</div>';
  }

  function renderUnit(p) {
    const D = DARAK.data();
    const title = DARAK.unitTitle(p);
    const desc  = DARAK.arabicOf(I18N.pick(p, 'desc'));
    /* Arabic text on the English page has to keep its own direction, or every
       full stop and bullet lands at the wrong end of the line. */
    const foreign = I18N.lang === 'en' && (String(desc).match(/[\u0621-\u064a]/g) || []).length > (String(desc).match(/[a-z]/gi) || []).length;

    document.title = title + ' | ' + (I18N.lang === 'ar' ? 'دارك' : 'Darak');
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc && desc) metaDesc.setAttribute('content', DARAK.plain(desc, 165));
    pageMeta(p, title, desc);
    structuredData(p, title, desc);

    // breadcrumbs
    $('#crumbs').innerHTML =
      '<a href="index.html">' + (I18N.lang === 'ar' ? 'الرئيسية' : 'Home') + '</a><span class="sep">/</span>' +
      '<a href="properties.html">' + (I18N.lang === 'ar' ? 'العقارات' : 'Properties') + '</a><span class="sep">/</span>' +
      '<a href="properties.html?city=' + p.city + '">' + esc(DARAK.label(D.cities, p.city)) + '</a><span class="sep">/</span>' +
      '<span>' + I18N.t('code') + ' ' + p.code + '</span>';

    const amenities = (p.amenities || []).map(a =>
      '<div class="amenity">' + DARAK.icon('check') + '<span>' + esc(DARAK.label(D.amenities, a)) + '</span></div>').join('');

    const office = DARAK.cfg().offices[0];
    const mapQuery = encodeURIComponent(
      (I18N.lang === 'ar' ? office.address_ar : office.address_en) || 'Madinaty Cairo');

    $('#detail-root').innerHTML =
      '<div class="detail">' +
        '<div>' +
          gallery(p) +
          goneNotice(p) +
          '<div class="dtitle">' +
            '<div class="dtitle__badges">' +
              '<span class="' + DARAK.purposeBadgeClass(p.purpose) + '">' + esc(DARAK.label(D.purposes, p.purpose)) + '</span>' +
              '<span class="badge badge--light">' + esc(DARAK.typeLabel(p.type)) + '</span>' +
              DARAK.tierBadge(p) + DARAK.statusBadge(p) +
            '</div>' +
            '<h1>' + esc(title) + '</h1>' +
            (DARAK.offerText(p)
              ? '<div class="doffer">' + DARAK.icon('tag') +
                '<span>' + esc(DARAK.offerText(p)) + '</span></div>'
              : '') +
            '<div class="dtitle__meta">' +
              '<span>' + DARAK.icon('pin') + ' ' + esc(DARAK.locationLine(p)) + '</span>' +
              '<span>' + I18N.t('code') + ' ' + p.code + '</span>' +
              (p.added ? '<span>' + (I18N.lang === 'ar' ? 'أُضيفت ' : 'Listed ') + I18N.date(p.added) + '</span>' : '') +
            '</div>' +
          '</div>' +
          priceLine(p) +
          specbar(p) +
          /* The facts first, then the advert's own story, which can run to a
             page and used to push the floor and the instalments below it. */
          livingBlock(p) +
          financialBlock(p) +
          (desc ? '<section class="dblock"><h2>' + (I18N.lang === 'ar' ? 'عن الوحدة' : 'About this unit') + '</h2>' +
                  (foreign ? '<p class="u-small u-muted">The advert\'s own words, in Arabic. Everything above is in English, and a consultant will gladly go through it with you.</p>' : '') +
                  '<div class="prose" id="d-prose"' + (foreign ? ' lang="ar" dir="rtl"' : '') + '>' + DARAK.prose(desc) + '</div></section>' : '') +
          beforeBlock(p) +
          (amenities ? '<section class="dblock"><h2>' + (I18N.lang === 'ar' ? 'المميزات' : 'Features') +
                       '</h2><div class="amenity-grid">' + amenities + '</div></section>' : '') +
          '<section class="dblock"><h2>' + (I18N.lang === 'ar' ? 'الموقع' : 'Location') + '</h2>' +
            groupMap(p) +
            '<div class="mapwrap"><div class="map-placeholder">' +
              DARAK.icon('pin') +
              '<p class="u-mb0">' + esc(DARAK.locationLine(p)) + '<br>' +
              '<a href="https://maps.google.com/?q=' + mapQuery + '" target="_blank" rel="noopener">' +
              (I18N.lang === 'ar' ? 'افتح موقع المكتب على الخريطة' : 'Open our office on the map') + '</a></p>' +
              '<p class="u-small u-mb0">' + (I18N.lang === 'ar'
                ? 'الموقع الدقيق للوحدة يُرسل عند تحديد موعد المعاينة.'
                : 'The exact unit location is shared when a viewing is arranged.') + '</p>' +
            '</div></div>' +
          '</section>' +
        '</div>' +
        '<aside class="rail">' + pricebox(p) + enquiryForm(p) + '</aside>' +
      '</div>';

    foldText();

    // sticky mobile bar
    $('#mobilebar').innerHTML =
      '<a class="btn btn--wa" target="_blank" rel="noopener" href="' + DARAK.waAboutProperty(p) + '">' +
        DARAK.icon('whatsapp') + I18N.t('whatsapp') + '</a>' +
      '<a class="btn" href="' + DARAK.telLink() + '">' + DARAK.icon('phone') + I18N.t('call') + '</a>';

    /* similar units: same purpose and city, then same type anywhere. Somebody
       reading about an office is not looking for a flat, and the other way round. */
    const home = x => (DARAK.lk.type(x.type) || {}).family === 'residential';
    const similar = DARAK.data().properties
      .filter(x => x.code !== p.code && home(x) === home(p))
      .map(x => {
        let score = 0;
        if (x.purpose === p.purpose) score += 3;
        if (x.city === p.city) score += 2;
        if (x.type === p.type) score += 2;
        if (x.phase && x.phase === p.phase) score += 1;
        return { x, score };
      })
      .filter(s => s.score >= 3)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map(s => s.x);

    const sec = $('#similar-section');
    sec.hidden = !similar.length;
    $('#similar').innerHTML = similar.map(DARAK.card).join('');

    wireUnit(p);
    DARAK.hydrateIcons();
    DARAK_LEADS.init();
  }

  /* The team arrives here from its own lists, and needs a different answer
     from a customer's: the unit is usually there, just not published. */
  function notFound() {
    const ar = I18N.lang === 'ar', code = String(DARAK.params().get('code') || '');
    const team = !!(window.DARAK_ME && DARAK_ME.staff()) && /^\d+$/.test(code);
    const stale = document.getElementById('ld-unit');
    if (stale) stale.textContent = '';
    $('#crumbs').innerHTML = '<a href="index.html">' + (I18N.lang === 'ar' ? 'الرئيسية' : 'Home') +
      '</a><span class="sep">/</span><span>' + I18N.t('not_found') + '</span>';
    $('#detail-root').innerHTML =
      '<div class="empty">' + DARAK.icon('search') +
      '<h3>' + (team ? (ar ? 'الوحدة ' + code + ' مش ظاهرة للعملاء دلوقتي' : 'Unit ' + code + ' is not shown to customers now') : I18N.t('not_found')) + '</h3>' +
      '<p>' + (team ? (ar ? 'ممكن تكون مسودة، أو اتشالت من العرض، أو الكود فيه رقم غلط. افتحها في المخزون عشان تعرف.' : 'It may be a draft, taken off the site, or the code may have a wrong digit. Open it in the inventory to see.') : I18N.t('not_found_hint')) + '</p>' +
      '<div class="u-flex" style="justify-content:center">' +
        (team ? '<a class="btn" href="inventory.html#unit=' + code + '">' + (ar ? 'افتحها في المخزون' : 'Open it in the inventory') + '</a></div></div>' :
        '<a class="btn" href="properties.html">' + (ar ? 'تصفّح الوحدات' : 'Browse units') + '</a>' +
        '<a class="btn btn--wa" target="_blank" rel="noopener" href="' + DARAK.waLink(
          I18N.lang === 'ar' ? 'أبحث عن وحدة بكود معين' : 'I am looking for a unit by reference') + '">' +
          DARAK.icon('whatsapp') + I18N.t('whatsapp') + '</a>' +
      '</div></div>');
    $('#mobilebar').innerHTML = '';
    $('#similar-section').hidden = true;
    DARAK.hydrateIcons();
  }

  function wireUnit(p) {
    wireBefore(p);
    document.querySelectorAll('[data-thumb]').forEach(b =>
      b.addEventListener('click', () => showPhoto(Number(b.getAttribute('data-thumb')))));

    const main = document.querySelector('[data-lightbox]');
    if (main) {
      const open = () => lightboxOpen(Number(main.getAttribute('data-lightbox')) || 0);
      DARAK.swipe(main, d => showPhoto(activeImage + d));
      main.addEventListener('click', open);
      main.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); }
      });
    }

    const copyBtn = document.querySelector('[data-copy]');
    if (copyBtn) copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(location.href);
        DARAK.toast(I18N.t('copied'));
      } catch (e) {
        DARAK.toast(location.href);
      }
    });

    const printBtn = document.querySelector('[data-print]');
    if (printBtn) printBtn.addEventListener('click', () => DARAK_SHEET.open(p));

    const shareBtn = document.querySelector('[data-share]');
    if (shareBtn) shareBtn.addEventListener('click', async () => {
      const t = DARAK.unitTitle(p);
      const payload = { title: t, text: t, url: location.href };
      if (navigator.share) { try { await navigator.share(payload); } catch (e) { /* cancelled */ } }
      else window.open(DARAK.waLink(payload.text + '\n' + location.href), '_blank', 'noopener');
    });
  }

  /* --------------------------------- boot ------------------------------ */
  /* Descriptions are not in data.js. The full set is 3.6 MB, which every page
     that merely LISTS properties would otherwise have to download, so each
     listing's text sits in its own ~4 KB file and only this page fetches it —
     and only for the one unit being shown. Listings added by hand in
     extras.js carry their text inline, so those skip the fetch. */
  /* The per-listing file carries two things the list pages never need: the
     long description, and every photo of the unit. data.js keeps only the
     first few photos so a page of 24 cards is not made to download 10,285
     uuids; this page wants all of them, so it takes them from here. */
  function loadDetail(p, done) {
    if (p._full) return done();
    p._full = true;
    /* A unit the team has edited in the inventory carries all its photos
       already, and its text is in the database. Text the inventory has
       never touched is still in the file, so an empty answer falls
       through to it. */
    if (p._db && window.DARAK_CLOUD && DARAK_CLOUD.publicUnit) {
      DARAK_CLOUD.publicUnit(p.code).then(d => {
        if (d && (d.ar || d.en)) {
          p.desc_ar = d.ar || ''; p.desc_en = d.en || '';
          return done();
        }
        /* the photos stay the inventory's: it may have removed some */
        p._full = false; p._db = false; p._ownImgs = true;
        loadDetail(p, done);
      });
      return;
    }
    fetch('assets/data/desc/' + encodeURIComponent(p.code) + '.json')
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (!d) return;
        if (!p.desc_ar && !p.desc_en) { p.desc_ar = d.ar || ''; p.desc_en = d.en || ''; }
        // a listing added by hand keeps its own photos; only fill in imported ones
        if (!p._ownImgs && d.imgs && d.imgs.length > (p.imgs || []).length && d.pref === p.pref) {
          p.imgs = d.imgs.slice();
        }
      })
      .catch(() => { /* the page is complete without it */ })
      .then(done);
  }

  /* ---------------------- count one look at this flat -------------------
     Darak buys Featured and Premium upgrades in 7, 15 and 30 day windows,
     and the only question worth asking about that money is whether anyone
     looked at the flat while it was being paid for. The desk page cannot
     answer it without somebody counting, and a static site has no server
     to count on, so the count goes to Supabase: one row per listing per
     day with a number on it, and nothing else. No identifier of any kind
     is sent -- see supabase/0003-views.sql.

     Once per browser per day per listing. A buyer who opens the same flat
     six times in an evening is one interested person, not six, and
     counting them six times would make a quiet advert look busy, which is
     the exact decision this number exists to inform.

     Everything here fails silently. Nothing about a counter justifies
     slowing down or breaking a page for somebody who wanted to look at
     a flat. */
  function countView(p) {
    const C = window.DARAK_CLOUD;
    if (!C || !C.on || !C.on() || !p || !p.code) return;
    /* The team opening an advert to check it is not a customer looking. */
    if (window.DARAK_ME && DARAK_ME.staff()) return;
    const key = 'darak.seen.' + p.code;
    const day = DARAK.today();
    try {
      if (localStorage.getItem(key) === day) return;
      localStorage.setItem(key, day);
    } catch (e) {
      /* Private browsing, or storage full. Count it rather than lose it;
         the worst case is one extra view from one person in one session. */
    }
    C.logView(p.code);
  }

  DARAK.boot(function () {
    const code = DARAK.params().get('code');
    unit = DARAK.data().properties.find(p => String(p.code) === String(code));

    const lost = () => { if (window.DARAK_GUARD && code) DARAK_GUARD.unit(code); notFound(); };
    const draw = () => (unit ? renderUnit(unit) : lost());
    const printIt = DARAK.params().get('print') === '1';
    const found = () => { draw(); loadDetail(unit, () => { draw(); if (printIt) DARAK_SHEET.open(unit); }); countView(unit); };
    if (unit) found();
    else DARAK.liveReady().then(() => {      // published today, on a slow connection
      unit = DARAK.data().properties.find(p => String(p.code) === String(code));
      if (unit) found(); else draw();
    });
    document.addEventListener('darak:lang', draw);
  });
})();
