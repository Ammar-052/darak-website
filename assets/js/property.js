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

  /* ------------------------------ gallery ------------------------------ */
  function gallery(p) {
    const imgs = (p.images && p.images.length) ? p.images : ['assets/img/properties/p1.svg'];
    const main = imgs[Math.min(activeImage, imgs.length - 1)];
    const note = I18N.lang === 'ar'
      ? 'صورة توضيحية — الصور الفعلية تُرسل عند الاستفسار'
      : 'Illustrative image — actual photos sent on enquiry';
    return '<div class="gallery">' +
      '<div class="gallery__main">' +
        '<img src="' + esc(main) + '" alt="' + esc(I18N.pick(p, 'title')) + '" width="800" height="500">' +
        '<span class="gallery__note">' + note + '</span>' +
      '</div>' +
      (imgs.length > 1
        ? '<div class="gallery__thumbs">' + imgs.map((src, i) =>
            '<button type="button" data-thumb="' + i + '" aria-pressed="' + (i === activeImage) + '">' +
            '<img src="' + esc(src) + '" alt="" loading="lazy"></button>').join('') + '</div>'
        : '') +
      '</div>';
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
    if (p.finishing)
      cells.push(cell('sparkle', DARAK.label(DARAK.data().finishings, p.finishing), I18N.t('finishing')));
    return '<div class="specbar">' + cells.join('') + '</div>';
  }

  /* --------------------------- money tables ---------------------------- */
  function financialBlock(p) {
    if (p.purpose === 'sale_installment' && p.installment) {
      const f = p.installment;
      const perM = (f.total && p.area) ? I18N.money(Math.round(f.total / p.area)) : null;
      return '<section class="dblock"><h2>' +
        (I18N.lang === 'ar' ? 'تفاصيل التقسيط' : 'Instalment details') + '</h2>' +
        '<table class="table table--boxed">' +
          row(I18N.t('total_price'),      I18N.money(f.total)) +
          row(I18N.t('down_payment'),     I18N.money(f.down)) +
          row(I18N.t('paid_to_date'),     f.paid ? I18N.money(f.paid) : '') +
          row(I18N.t('remaining'),        I18N.money(Math.max(0, (f.total || 0) - (f.down || 0)))) +
          row(I18N.t('monthly'),          I18N.money(f.monthly)) +
          row(I18N.t('years'),            I18N.years(f.years)) +
          row(I18N.t('delivery_payment'), f.delivery_payment ? I18N.money(f.delivery_payment) : '') +
          row(I18N.t('delivery'),         f.delivery ? I18N.date(f.delivery) : '') +
          row(I18N.t('price_per_m'),      perM) +
          row(I18N.t('club'),             f.club === undefined ? '' :
                (f.club ? (I18N.lang === 'ar' ? 'متضمنة' : 'Included')
                        : (I18N.lang === 'ar' ? 'غير متضمنة' : 'Not included'))) +
        '</table>' +
        '<p class="u-small u-muted u-mt2">' + (I18N.lang === 'ar'
          ? 'الأرقام أعلاه حسب آخر تحديث من المالك. يُرجى تأكيد الجدول الرسمي مع المستشار قبل التعاقد.'
          : 'Figures are per the owner’s latest update. Please confirm the official schedule with a consultant before contracting.') +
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
  function pricebox(p) {
    let big, label, sub = '', rows = '';

    if (p.purpose === 'sale_installment' && p.installment) {
      const f = p.installment;
      label = I18N.t('down_payment');
      big = I18N.money(f.down);
      sub = I18N.t('total_price') + ': ' + I18N.money(f.total);
      rows =
        '<div><span>' + I18N.t('monthly') + '</span><b>' + I18N.money(f.monthly) + '</b></div>' +
        '<div><span>' + I18N.t('years') + '</span><b>' + I18N.years(f.years) + '</b></div>' +
        '<div><span>' + I18N.t('delivery') + '</span><b>' + I18N.date(f.delivery) + '</b></div>';
    } else if (isRent(p) && p.rent) {
      label = I18N.t('monthly_rent');
      big = I18N.money(p.rent.monthly);
      sub = I18N.t('deposit') + ': ' + I18N.money(p.rent.deposit);
      rows =
        '<div><span>' + I18N.t('lease_term') + '</span><b>' + I18N.years(p.rent.lease_years) + '</b></div>' +
        '<div><span>' + I18N.t('payment_cycle') + '</span><b>' + esc(I18N.pick(p.rent, 'cycle') || '—') + '</b></div>';
    } else {
      label = I18N.t('total_price');
      big = I18N.money(p.price);
      if (p.price && p.area) sub = I18N.t('price_per_m') + ': ' + I18N.money(Math.round(p.price / p.area));
      rows = '<div><span>' + I18N.t('finishing') + '</span><b>' +
        esc(DARAK.label(DARAK.data().finishings, p.finishing) || '—') + '</b></div>';
    }

    const availability = (p.availability === 'now' || !p.availability)
      ? I18N.t('available_now')
      : I18N.t('available_from') + ' ' + I18N.date(p.availability);

    return '<div class="pricebox">' +
      '<div class="pricebox__label">' + label + '</div>' +
      '<div class="pricebox__big">' + big + '</div>' +
      '<div class="pricebox__sub">' + esc(sub) + '</div>' +
      '<div class="pricebox__rows">' + rows +
        '<div><span>' + (I18N.lang === 'ar' ? 'التوافر' : 'Availability') + '</span><b>' + availability + '</b></div>' +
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
        '<div class="field"><label for="e-msg">' + (I18N.lang === 'ar' ? 'رسالتك' : 'Your message') + '</label>' +
          '<textarea class="textarea" id="e-msg" name="message" rows="3">' +
          esc((I18N.lang === 'ar' ? 'مهتم بالوحدة كود ' : 'Interested in unit ref ') + p.code) + '</textarea></div>' +
        '<button class="btn btn--block" type="submit">' +
          (I18N.lang === 'ar' ? 'أرسل' : 'Send') + '</button>' +
      '</form>' +
      '<div class="form-ok" data-show="false"></div>' +
    '</div>';
  }

  /* -------------------------------- render ----------------------------- */
  function renderUnit(p) {
    const D = DARAK.data();
    const title = I18N.pick(p, 'title');
    const desc  = I18N.pick(p, 'desc');

    document.title = title + ' | ' + (I18N.lang === 'ar' ? 'داراك' : 'Darak');
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc && desc) metaDesc.setAttribute('content', desc);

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
          '<div class="dtitle">' +
            '<div class="dtitle__badges">' +
              '<span class="' + DARAK.purposeBadgeClass(p.purpose) + '">' + esc(DARAK.label(D.purposes, p.purpose)) + '</span>' +
              '<span class="badge badge--light">' + esc(DARAK.typeLabel(p.type)) + '</span>' +
              (p.featured ? '<span class="badge badge--feat">' + (I18N.lang === 'ar' ? 'مميزة' : 'Featured') + '</span>' : '') +
            '</div>' +
            '<h1>' + esc(title) + '</h1>' +
            '<div class="dtitle__meta">' +
              '<span>' + DARAK.icon('pin') + ' ' + esc(DARAK.locationLine(p)) + '</span>' +
              '<span>' + I18N.t('code') + ' ' + p.code + '</span>' +
              (p.added ? '<span>' + (I18N.lang === 'ar' ? 'أُضيفت ' : 'Listed ') + I18N.date(p.added) + '</span>' : '') +
            '</div>' +
          '</div>' +
          specbar(p) +
          (desc ? '<section class="dblock"><h2>' + (I18N.lang === 'ar' ? 'عن الوحدة' : 'About this unit') +
                  '</h2><p>' + esc(desc) + '</p></section>' : '') +
          financialBlock(p) +
          (amenities ? '<section class="dblock"><h2>' + (I18N.lang === 'ar' ? 'المميزات' : 'Features') +
                       '</h2><div class="amenity-grid">' + amenities + '</div></section>' : '') +
          '<section class="dblock"><h2>' + (I18N.lang === 'ar' ? 'الموقع' : 'Location') + '</h2>' +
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

    // sticky mobile bar
    $('#mobilebar').innerHTML =
      '<a class="btn btn--wa" target="_blank" rel="noopener" href="' + DARAK.waAboutProperty(p) + '">' +
        DARAK.icon('whatsapp') + I18N.t('whatsapp') + '</a>' +
      '<a class="btn" href="' + DARAK.telLink() + '">' + DARAK.icon('phone') + I18N.t('call') + '</a>';

    // similar units: same purpose and city, then same type anywhere
    const similar = DARAK.data().properties
      .filter(x => x.code !== p.code)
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

  function notFound() {
    $('#crumbs').innerHTML = '<a href="index.html">' + (I18N.lang === 'ar' ? 'الرئيسية' : 'Home') +
      '</a><span class="sep">/</span><span>' + I18N.t('not_found') + '</span>';
    $('#detail-root').innerHTML =
      '<div class="empty">' + DARAK.icon('search') +
      '<h3>' + I18N.t('not_found') + '</h3>' +
      '<p>' + I18N.t('not_found_hint') + '</p>' +
      '<div class="u-flex" style="justify-content:center">' +
        '<a class="btn" href="properties.html">' + (I18N.lang === 'ar' ? 'تصفّح الوحدات' : 'Browse units') + '</a>' +
        '<a class="btn btn--wa" target="_blank" rel="noopener" href="' + DARAK.waLink(
          I18N.lang === 'ar' ? 'أبحث عن وحدة بكود معين' : 'I am looking for a unit by reference') + '">' +
          DARAK.icon('whatsapp') + I18N.t('whatsapp') + '</a>' +
      '</div></div>';
    $('#mobilebar').innerHTML = '';
    $('#similar-section').hidden = true;
    DARAK.hydrateIcons();
  }

  function wireUnit(p) {
    document.querySelectorAll('[data-thumb]').forEach(b =>
      b.addEventListener('click', () => {
        activeImage = Number(b.getAttribute('data-thumb'));
        renderUnit(p);
      }));

    const copyBtn = document.querySelector('[data-copy]');
    if (copyBtn) copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(location.href);
        DARAK.toast(I18N.t('copied'));
      } catch (e) {
        DARAK.toast(location.href);
      }
    });

    const shareBtn = document.querySelector('[data-share]');
    if (shareBtn) shareBtn.addEventListener('click', async () => {
      const payload = { title: I18N.pick(p, 'title'), text: I18N.pick(p, 'title'), url: location.href };
      if (navigator.share) { try { await navigator.share(payload); } catch (e) { /* cancelled */ } }
      else window.open(DARAK.waLink(payload.text + '\n' + location.href), '_blank', 'noopener');
    });
  }

  /* --------------------------------- boot ------------------------------ */
  DARAK.boot(function () {
    const code = DARAK.params().get('code');
    unit = DARAK.data().properties.find(p => String(p.code) === String(code));

    const draw = () => (unit ? renderUnit(unit) : notFound());
    draw();
    document.addEventListener('darak:lang', draw);
  });
})();
