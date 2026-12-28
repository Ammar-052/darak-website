/* =============================================================================
   DARAK — WHAT A SQUARE METRE ASKS, GROUP BY GROUP
   =============================================================================
   The question typed about Madinaty more than any other is "سعر المتر في
   مدينتي ٢٠٢٦", and the pages that answer it give one number with no source.

   This one gives a table, worked out in the browser from the units on the
   site at that moment, and says on how many units each figure stands. They
   are ASKING prices: what owners want, not what was signed for.

   A row needs six units before it shows a figure. Under that the group is
   still listed, with its count and no price.
   ========================================================================== */
(function () {
  'use strict';
  const MIN = 6;
  const S = { type: 'apartment' };
  const $ = function (s) { return document.querySelector(s); };
  const T = function (ar, en) { return I18N.lang === 'ar' ? ar : en; };
  const esc = function (s) { return DARAK.esc(s); };

  function q(sorted, f) {
    const at = (sorted.length - 1) * f, lo = Math.floor(at), hi = Math.ceil(at);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (at - lo);
  }
  const mid = function (a) { return a.length ? q(a.slice().sort(function (x, y) { return x - y; }), 0.5) : 0; };
  const round = function (n, to) { return Math.round(n / to) * to; };

  function open() { return (DARAK.data().properties || []).filter(DARAK.isOpen); }
  function group(p) { const g = DARAK.lk.purpose(p.purpose); return g && g.group; }
  function cash(list) {
    return list.filter(function (p) {
      return group(p) === 'sale' && !p.installment && !p.ask && !DARAK.oddPrice(p) && p.price > 0 && p.area > 0 &&
        p.price / p.area > 1000 && p.price / p.area < 500000;
    });
  }
  function beds(list, n) { return list.filter(function (p) { return Number(p.beds) === n; }).map(function (p) { return p.price; }); }

  function rows() {
    const D = DARAK.data(), all = cash(open()).filter(function (p) { return DARAK.isType(S.type, p.type); });
    const out = [];
    D.phases.forEach(function (ph) {
      const L = all.filter(function (p) { return p.phase === ph.id; });
      if (L.length) out.push({ id: ph.id, name: DARAK.label(D.phases, ph.id), list: L, href: 'zones=' + ph.id });
    });
    D.cities.filter(function (c) { return c.id !== 'madinaty'; }).forEach(function (c) {
      const L = all.filter(function (p) { return p.city === c.id; });
      if (L.length) out.push({ id: c.id, name: DARAK.label(D.cities, c.id), list: L, href: 'city=' + c.id });
    });
    out.forEach(function (r) {
      const v = r.list.map(function (p) { return p.price / p.area; }).sort(function (a, b) { return a - b; });
      r.n = v.length;
      if (v.length < MIN) return;
      r.mid = q(v, 0.5); r.lo = q(v, 0.25); r.hi = q(v, 0.75);
      r.total = mid(r.list.map(function (p) { return p.price; }));
      const b2 = beds(r.list, 2), b3 = beds(r.list, 3);
      r.b2 = b2.length >= 3 ? mid(b2) : 0; r.b3 = b3.length >= 3 ? mid(b3) : 0;
    });
    return out.sort(function (a, b) { return (b.mid || 0) - (a.mid || 0) || b.n - a.n; });
  }

  const money = function (n) { return I18N.money(round(n, 100)); };
  const short = function (n) { return I18N.money(round(n, 50000), { short: true }); };

  function draw() {
    const host = $('#prices'); if (!host) return;
    const R = rows(), shown = R.filter(function (r) { return r.mid; });
    const top = Math.max.apply(null, shown.map(function (r) { return r.mid; }).concat([1]));
    const apt = cash(open()).filter(function (p) { return p.type === 'apartment' && p.city === 'madinaty'; });
    const vil = cash(open()).filter(function (p) { return DARAK.isType('villa', p.type) && p.city === 'madinaty'; });
    const rent = open().filter(function (p) { return p.purpose === 'rent_newlaw' && p.type === 'apartment' && DARAK.priceOf(p); });
    const furn = open().filter(function (p) { return p.purpose === 'rent_furnished' && p.type === 'apartment' && DARAK.priceOf(p); });
    const ppm = function (L) { return mid(L.map(function (p) { return p.price / p.area; })); };
    const tile = function (L, big, label) {
      return L.length < MIN ? '' : '<div class="prt"><b>' + esc(big) + '</b><span>' + esc(label) + '</span><small>' +
        esc(T('من ' + I18N.num(L.length) + ' وحدة معروضة', 'from ' + I18N.num(L.length) + ' units on offer')) + '</small></div>';
    };
    const isFlat = S.type === 'apartment';
    const cell = function (label, v) { return '<td data-l="' + esc(label) + '">' + v + '</td>'; };
    const none = '<span class="prn">' + esc(T('عدد قليل', 'too few')) + '</span>';

    host.innerHTML =
      '<div class="prts">' +
        tile(apt, money(ppm(apt)), T('متر الشقة في مدينتي، كاش', 'a flat metre in Madinaty, cash')) +
        tile(vil, money(ppm(vil)), T('متر الفيلا في مدينتي، كاش', 'a villa metre in Madinaty, cash')) +
        tile(rent, I18N.money(round(mid(rent.map(DARAK.priceOf)), 500)), T('إيجار الشقة في الشهر، قانون جديد', 'a flat’s monthly rent, new law')) +
        tile(furn, I18N.money(round(mid(furn.map(DARAK.priceOf)), 500)), T('إيجار الشقة المفروشة في الشهر', 'a furnished flat’s monthly rent')) +
      '</div>' +
      '<div class="prsw" role="group" aria-label="' + esc(T('نوع الوحدة', 'Type of unit')) + '">' +
        [['apartment', T('الشقق', 'Flats')], ['villa', T('الفيلات', 'Villas')]].map(function (t) {
          return '<button type="button" class="chip" data-ptype="' + t[0] + '" aria-pressed="' + (S.type === t[0]) + '">' + esc(t[1]) + '</button>';
        }).join('') + '</div>' +
      '<table class="prtab"><thead><tr><th>' + esc(T('المجموعة', 'Group')) + '</th><th>' + esc(T('سعر المتر', 'Per m²')) + '</th><th>' +
        esc(T('معظم الأسعار بين', 'Most ask between')) + '</th>' + (isFlat
          ? '<th>' + esc(T('شقة غرفتين', '2 bedrooms')) + '</th><th>' + esc(T('شقة 3 غرف', '3 bedrooms')) + '</th>'
          : '<th>' + esc(T('سعر الفيلا', 'A villa')) + '</th>') + '<th>' + esc(T('المعروض', 'On offer')) + '</th></tr></thead><tbody>' +
      R.map(function (r) {
        const link = 'properties.html?purpose=sale_cash&type=' + S.type + '&' + r.href;
        return '<tr id="' + esc(r.id) + '"><th scope="row"><a href="' + link + '">' + esc(r.name) + '</a></th>' +
          cell(T('سعر المتر', 'Per m²'), r.mid ? '<b class="prm">' + esc(money(r.mid)) + '</b><i class="prb" style="inline-size:' + Math.round(100 * r.mid / top) + '%"></i>' : none) +
          cell(T('معظم الأسعار بين', 'Most ask between'), r.mid ? esc(I18N.num(round(r.lo, 100)) + T(' و', ' and ') + I18N.num(round(r.hi, 100))) : '—') +
          (isFlat ? cell(T('شقة غرفتين', '2 bedrooms'), r.b2 ? esc(short(r.b2)) : '—') + cell(T('شقة 3 غرف', '3 bedrooms'), r.b3 ? esc(short(r.b3)) : '—')
                  : cell(T('سعر الفيلا', 'A villa'), r.mid ? esc(short(r.total)) : '—')) +
          cell(T('المعروض', 'On offer'), '<a href="' + link + '">' + esc(T(I18N.num(r.n) + ' وحدة', I18N.num(r.n) + (r.n === 1 ? ' unit' : ' units'))) + '</a>') + '</tr>';
      }).join('') + '</tbody></table>' +
      '<p class="prnote">' + esc(T(
        'هذه أسعار مطلوبة وليست أسعار بيع تمّت، محسوبة الآن من الوحدات المعروضة كاش على الموقع. «سعر المتر» هو الأوسط: نصف الوحدات أقل منه ونصفها أعلى. ولا نكتب سعراً لمجموعة فيها أقل من ' + I18N.num(MIN) + ' وحدات. الدور والإطلالة والتشطيب تغيّر السعر داخل المجموعة الواحدة.',
        'These are asking prices, not completed sales, worked out now from the units offered for cash on this site. "Per m²" is the median: half ask less and half ask more. A group with fewer than ' + MIN + ' units gets no figure. Floor, view and finish move the price inside any one group.')) + '</p>';
    /* After the fonts and the header have settled, or the row drifts away. */
    land();
  }

  /* The live inventory arrives a moment later and draws the page again, which
     pushed the place somebody asked for out of view. So: go there again after
     each drawing, until they touch the page themselves. */
  let theirs = false, due = 0;
  ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach(function (k) { window.addEventListener(k, function () { theirs = true; }, { passive: true }); });
  function land() {
    if (theirs || location.hash.length < 2) return;
    clearTimeout(due); due = setTimeout(function () { hold(4, null); }, 350);
  }
  /* The browser makes a jump of its own once everything is loaded, to where the
     place used to be. Look again a few times, and go back if it moved. */
  function hold(times, was) {
    let el = null; try { el = document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch (e) { }
    if (theirs || !el || !times) return;
    if (was === null || Math.abs(el.getBoundingClientRect().top - was) > 4) mark();
    const now = el.getBoundingClientRect().top;
    clearTimeout(due); due = setTimeout(function () { hold(times - 1, now); }, 450);
  }
  if (window.ResizeObserver) { const m = document.getElementById('main'); if (m) new ResizeObserver(land).observe(m); }

  function mark() {
    let id = ''; try { id = decodeURIComponent(location.hash.slice(1)); } catch (e) { return; }
    const el = document.getElementById(id); if (!el) return;
    document.querySelectorAll('.prtab tr.is-on').forEach(function (r) { r.classList.remove('is-on'); });
    if (el.tagName === 'TR') el.classList.add('is-on');
    el.scrollIntoView({ block: el.tagName === 'TR' ? 'center' : 'start', behavior: 'instant' });
  }

  document.addEventListener('click', function (ev) {
    const b = ev.target.closest && ev.target.closest('[data-ptype]');
    if (b) { S.type = b.dataset.ptype; draw(); }
  });
  document.addEventListener('darak:lang', draw);
  window.addEventListener('hashchange', function () { theirs = false; mark(); });
  if (window.DARAK && DARAK.boot) DARAK.boot(draw); else document.addEventListener('DOMContentLoaded', draw);
})();

/* =============================================================================
   WHAT YOU PAY IN THE END, WHAT YOU RECEIVE IN THE END

   The six cards above say which costs exist. This adds them up. Nothing is
   assumed: the commission and the developer's fee are whatever the reader was
   told, because both are agreed in writing and neither is ours to announce.
   The one figure filled in is the 2.5% tax on the sale, which is law.
   ========================================================================== */
(function () {
  'use strict';
  const S = { side: 'buy', v: { price: '', com: '', fee: '', left: '', dep: '', tax: true } };
  const T = function (ar, en) { return I18N.lang === 'ar' ? ar : en; };
  const esc = function (s) { return DARAK.esc(s); };
  const num = function (v) { return Number(String(v || '').replace(/[٠-٩]/g, function (c) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(c); }).replace(/٫/g, '.').replace(/[^\d.]/g, '')) || 0; };
  const egp = function (n) { return I18N.money(Math.round(n)); };

  function sum() {
    const v = S.v, price = num(v.price), com = price * Math.min(num(v.com), 100) / 100, tax = v.tax ? price * 0.025 : 0;
    return S.side === 'buy'
      ? { total: price + com + num(v.fee) + num(v.left) + num(v.dep), rows: [[T('سعر الوحدة', 'The unit'), price], [T('العمولة', 'Commission'), com], [T('مصاريف نقل الملكية', 'Transfer fee'), num(v.fee)], [T('الأقساط المتبقية', 'Instalments left'), num(v.left)], [T('وديعة الصيانة', 'Maintenance deposit'), num(v.dep)]] }
      : { total: price - com - tax, rows: [[T('سعر البيع', 'Sale price'), price], [T('العمولة', 'Commission'), -com], [T('ضريبة التصرفات 2.5%', 'Tax on the sale, 2.5%'), -tax]] };
  }
  function result() {
    const r = sum(), box = document.querySelector('#paycalc [data-out]');
    if (!box) return;
    box.innerHTML = num(S.v.price)
      ? '<p><span>' + esc(S.side === 'buy' ? T('المجموع الذي ستدفعه', 'What you pay in total') : T('المبلغ الذي يصلك', 'What reaches you')) + '</span><b>' + esc(egp(r.total)) + '</b></p><dl>' +
        r.rows.filter(function (x) { return x[1]; }).map(function (x) { return '<div><dt>' + esc(x[0]) + '</dt><dd>' + (x[1] < 0 ? '− ' : '') + esc(egp(Math.abs(x[1]))) + '</dd></div>'; }).join('') + '</dl>'
      : '<p class="u-muted">' + esc(T('اكتب السعر، وسيظهر المجموع هنا.', 'Type the price and the total appears here.')) + '</p>';
  }
  function draw() {
    const host = document.getElementById('paycalc'); if (!host) return;
    const f = function (k, l, hint) { return '<label class="field"><span>' + esc(l) + '</span><input class="input" data-pay="' + k + '" inputmode="decimal" autocomplete="off" value="' + esc(S.v[k]) + '"' + (hint ? ' placeholder="' + esc(hint) + '"' : '') + '></label>'; };
    host.innerHTML = '<div class="paycalc__in"><h3>' + esc(T('احسب المجموع الفعلي', 'Work out the real total')) + '</h3>' +
      '<div class="segmented" role="group" aria-label="' + esc(T('مشترٍ أم بائع', 'Buying or selling')) + '">' + [['buy', T('أشتري', 'I am buying')], ['sell', T('أبيع', 'I am selling')]].map(function (o) { return '<button type="button" class="segmented__btn" data-side="' + o[0] + '" aria-pressed="' + (S.side === o[0]) + '">' + esc(o[1]) + '</button>'; }).join('') + '</div>' +
      f('price', T('سعر الوحدة (ج.م)', 'Price (EGP)'), '7,500,000') + f('com', T('نسبة العمولة المتفق عليها %', 'Agreed commission %'), T('كما في العقد', 'as in the contract')) +
      (S.side === 'buy' ? f('fee', T('مصاريف نقل الملكية (ج.م)', 'Transfer fee (EGP)'), T('كما أبلغتك الشركة', 'as the developer told you')) + f('left', T('أقساط متبقية (ج.م)', 'Instalments left (EGP)'), '0') + f('dep', T('وديعة صيانة لم تُدفع (ج.م)', 'Unpaid maintenance deposit (EGP)'), '0')
        : '<label class="paycalc__c"><input type="checkbox" data-pay="tax"' + (S.v.tax ? ' checked' : '') + '> <span>' + esc(T('الضريبة عليّ (الأصل في القانون)', 'I pay the tax (the rule in law)')) + '</span></label>') +
      '</div><div class="paycalc__out" data-out aria-live="polite"></div>';
    result();
  }
  document.addEventListener('input', function (e) { const k = e.target.dataset && e.target.dataset.pay; if (!k) return; S.v[k] = k === 'tax' ? e.target.checked : e.target.value; result(); });
  document.addEventListener('focusout', function (e) { const k = e.target.dataset && e.target.dataset.pay; if (!k || k === 'tax' || k === 'com') return; const n = num(e.target.value); e.target.value = S.v[k] = n ? n.toLocaleString('en-US') : ''; });
  document.addEventListener('click', function (e) { const b = e.target.closest('#paycalc [data-side]'); if (b) { S.side = b.dataset.side; draw(); } });
  DARAK.boot(function () { draw(); document.addEventListener('darak:lang', draw); });
})();

/* =============================================================================
   WHICH GROUP SUITS ME?

   The question asked most about Madinaty, and the answers online are opinions.
   Here it is counted: say the money and the rooms, and see which groups have
   something for you now, how many, and what they start from. It ranks by how
   much choice there is, never by which group is "better".
   ========================================================================== */
(function () {
  'use strict';
  const S = { g: 'sale', beds: '', max: '' }, T = function (a, e) { return I18N.lang === 'ar' ? a : e; }, esc = function (s) { return DARAK.esc(s); };
  const num = function (v) { return Number(String(v || '').replace(/[٠-٩]/g, function (c) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(c); }).replace(/[^\d]/g, '')) || 0; };
  function filter() { const f = { group: S.g, type: ['apartment'], city: 'madinaty' }; if (S.beds) f.beds = S.beds; if (num(S.max)) f.price_max = String(num(S.max)); return f; }
  function result() {
    const box = document.querySelector('#suit [data-out]'); if (!box) return;
    const f = filter(), by = {}, D = DARAK.data(), all = DARAK.search(f);
    all.forEach(function (p) { if (p.phase) (by[p.phase] = by[p.phase] || []).push(p); });
    const R = Object.keys(by).sort(function (a, b) { return by[b].length - by[a].length; });
    const q = function (z) { return 'properties.html?' + (S.g === 'rent' ? 'group=rent&' : '') + 'type=apartment&zones=' + z + (f.beds ? '&beds=' + f.beds : '') + (f.price_max ? '&price_max=' + f.price_max : ''); };
    box.innerHTML = !R.length ? '<p class="suit__none">' + esc(T('لا توجد شقة بهذه الشروط الآن. زد الميزانية قليلًا، أو اكتب لنا ونخبرك عندما تظهر.', 'Nothing fits right now. Raise the budget a little, or write to us and we will tell you when one appears.')) + '</p>'
      : '<p class="suit__sum">' + esc(T(I18N.num(all.length) + ' شقة تناسبك، موزعة على ' + I18N.num(R.length) + (R.length > 2 && R.length < 11 ? ' مجموعات' : ' مجموعة') + '. الأكثر اختيارًا أولًا:', I18N.num(all.length) + ' apartments fit, in ' + R.length + ' groups. Most choice first:')) + '</p><div class="suit__l">' +
        R.slice(0, 8).map(function (z) {
          const v = by[z].filter(function (p) { return !DARAK.partOnly(p) && !DARAK.oddPrice(p); }).map(DARAK.priceOf).filter(Boolean);
          return '<a class="suit__i" href="' + esc(q(z)) + '"><b>' + esc(DARAK.label(D.phases, z)) + '</b><span>' + esc(T(by[z].length === 1 ? 'شقة واحدة' : by[z].length === 2 ? 'شقتان' : I18N.num(by[z].length) + (by[z].length < 11 ? ' شقق' : ' شقة'), I18N.num(by[z].length) + (by[z].length === 1 ? ' apartment' : ' apartments'))) + '</span><small>' + (v.length ? esc(T('تبدأ من ', 'from ') + I18N.money(Math.min.apply(null, v), { short: true })) : '') + '</small></a>';
        }).join('') + '</div>';
  }
  function draw() {
    const host = document.getElementById('suit'); if (!host) return;
    const chip = function (k, v, label) { return '<button type="button" class="chip" data-suit="' + k + '" data-v="' + v + '" aria-pressed="' + (S[k] === v) + '">' + esc(label) + '</button>'; };
    host.innerHTML = '<section class="suit"><h2>' + esc(T('أي مجموعة تناسبني؟', 'Which group suits me?')) + '</h2><p>' + esc(T('اختر، وترى المجموعات التي فيها ما يناسبك الآن.', 'Choose, and see which groups have something for you now.')) + '</p>' +
      '<div class="suit__f"><div class="chips">' + chip('g', 'sale', T('شراء', 'Buy')) + chip('g', 'rent', T('إيجار', 'Rent')) + '</div><div class="chips">' + chip('beds', '', T('أي عدد غرف', 'Any rooms')) + chip('beds', '2', T('غرفتان', '2 rooms')) + chip('beds', '3', T('3 غرف', '3 rooms')) + chip('beds', '4', T('4 غرف', '4 rooms')) + '</div>' +
      '<label class="field suit__m"><span>' + esc(S.g === 'rent' ? T('أقصى إيجار في الشهر (ج.م)', 'Highest monthly rent (EGP)') : T('أقصى سعر (ج.م)', 'Highest price (EGP)')) + '</span><input class="input" data-suit-max inputmode="numeric" dir="ltr" placeholder="' + (S.g === 'rent' ? '30,000' : '7,000,000') + '" value="' + esc(S.max) + '"></label></div><div data-out aria-live="polite"></div></section>';
    result();
  }
  document.addEventListener('click', function (e) { const b = e.target.closest && e.target.closest('[data-suit]'); if (!b) return; if (b.dataset.suit === 'g' && S.g !== b.dataset.v) S.max = ''; S[b.dataset.suit] = b.dataset.v; draw(); });
  document.addEventListener('input', function (e) { if (!e.target.hasAttribute || !e.target.hasAttribute('data-suit-max')) return; S.max = e.target.value; result(); });
  document.addEventListener('focusout', function (e) { if (!e.target.hasAttribute || !e.target.hasAttribute('data-suit-max')) return; const n = num(e.target.value); e.target.value = S.max = n ? n.toLocaleString('en-US') : ''; });
  DARAK.boot(function () { draw(); document.addEventListener('darak:lang', draw); });
})();
