/* =============================================================================
   sheet.js -- ONE UNIT ON ONE PAGE OF PAPER

   For the client sitting in the office, the father who wants it on paper, or a
   PDF to keep. Opened from the property page ("Print or save as PDF") and from
   the inventory (property.html?code=…&print=1). What is on the screen is what
   comes out of the printer: one design, not two.
   ========================================================================== */
window.DARAK_SHEET = (function () {
  'use strict';
  function open(p) {
    close();
    const ar = I18N.lang === 'ar', T = function (a, e) { return ar ? a : e; }, esc = DARAK.esc, D = DARAK.data();
    const rent = (DARAK.lk.purpose(p.purpose) || {}).group === 'rent', cfg = (DARAK.cfg() || {}).contact || {};
    const price = p.ask ? '' : rent ? p.rent && p.rent.monthly : p.price || (p.installment && (p.installment.total || p.installment.down)), part = DARAK.partOnly(p);
    const lab = function (list, id) { return id ? DARAK.label(D[list], id) : ''; };
    const facts = [[T('الكود', 'Code'), p.code], [T('النوع', 'Type'), lab('types', p.type)], [T('الغرض', 'For'), lab('purposes', p.purpose)], [T('المكان', 'Where'), [lab('cities', p.city), lab('phases', p.phase)].filter(Boolean).join(T('، ', ', '))],
      [T('المساحة', 'Area'), p.area ? I18N.num(p.area) + T(' م²', ' m²') : ''], [T('الغرف', 'Bedrooms'), p.beds], [T('الحمامات', 'Bathrooms'), p.baths], [T('الدور', 'Floor'), DARAK.floorText(p)], [T('التشطيب', 'Finishing'), lab('finishings', p.finishing)], [T('الإطلالة', 'View'), lab('views', p.view)], [T('الفرش', 'Furnishing'), lab('furnishings', p.furnished)],
      [I18N.t('need_now'), p.installment && p.installment.down ? I18N.money(p.installment.down) : ''], [T('القسط الشهري', 'Monthly instalment'), p.installment && p.installment.monthly ? I18N.money(p.installment.monthly) : '']].filter(function (x) { return x[1]; });
    const text = DARAK.plain(DARAK.arabicOf(I18N.pick(p, 'desc') || ''), 620), n = Math.min(4, DARAK.photoCount(p));
    const el = document.createElement('div');
    el.id = 'sheet'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', T('ورقة الوحدة', 'Unit sheet'));
    el.innerHTML = '<div class="sheet__bar"><button type="button" class="btn" data-sheet="print">' + DARAK.icon('file') + esc(T('اطبع أو احفظ PDF', 'Print or save as PDF')) + '</button><button type="button" class="btn btn--ghost" data-sheet="close">' + esc(T('رجوع', 'Back')) + '</button></div>' +
      '<article class="sheet"><header><img src="assets/img/logo.webp" alt=""><div><b>' + esc(T('دارك للتسويق العقاري', 'Darak Real Estate')) + '</b><span>' + esc(T('مدينتي والقاهرة الجديدة', 'Madinaty and New Cairo')) + '</span></div><p dir="ltr">' + esc(cfg.phone_primary_display || '') + '</p></header>' +
      '<div class="sheet__top"><h1>' + esc(DARAK.unitTitle(p)) + '</h1><p>' + (price ? '<b>' + esc(I18N.money(price)) + '</b>' + (rent ? ' ' + esc(T('في الشهر', 'a month')) : part ? ' ' + esc(T('المطلوب الآن', 'needed now') + '، ' + DARAK.restText(p.installment)) : '') : '<b>' + esc(T('السعر عند الطلب', 'Price on request')) + '</b>') + '</p></div>' +
      (n ? '<div class="sheet__ph sheet__ph--' + n + '">' + Array.from({ length: n }, function (_, i) { return '<img src="' + esc(DARAK.photoUrl(p, i, i ? 'card' : 'full')) + '" alt="">'; }).join('') + '</div>' : '') +
      '<dl>' + facts.map(function (f) { return '<div><dt>' + esc(f[0]) + '</dt><dd>' + esc(f[1]) + '</dd></div>'; }).join('') + '</dl>' +
      (text ? '<p class="sheet__txt">' + esc(text) + '</p>' : '') +
      '<footer><span>' + esc(T('كل الصور والتفاصيل: ', 'All photos and details: ')) + '<b dir="ltr">darakmadinaty.com/property.html?code=' + esc(p.code) + '</b></span><span>' + esc(T('طُبعت يوم ', 'Printed on ') + I18N.date(DARAK.today()) + T('. السعر والتوافر قد يتغيّران.', '. Price and availability may change.')) + '</span></footer></article>';
    document.body.appendChild(el); document.body.classList.add('sheet-on'); window.scrollTo(0, 0);
    el.addEventListener('click', function (e) { const b = e.target.closest('[data-sheet]'); if (!b) return; if (b.dataset.sheet === 'print') window.print(); else close(); });
    el.querySelector('button').focus();
  }
  function close() { const s = document.getElementById('sheet'); if (s) s.remove(); document.body.classList.remove('sheet-on'); }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  return { open: open, close: close };
})();
