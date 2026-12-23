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
      return group(p) === 'sale' && !p.installment && !p.ask && p.price > 0 && p.area > 0 &&
        p.price / p.area > 1000 && p.price / p.area < 500000;
    });
  }
  function beds(list, n) { return list.filter(function (p) { return Number(p.beds) === n; }).map(function (p) { return p.price; }); }

  function rows() {
    const D = DARAK.data(), all = cash(open()).filter(function (p) { return p.type === S.type; });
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
    const vil = cash(open()).filter(function (p) { return p.type === 'villa' && p.city === 'madinaty'; });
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
    if (location.hash.length > 1) setTimeout(mark, 350);
  }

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
  window.addEventListener('hashchange', mark);
  if (window.DARAK && DARAK.boot) DARAK.boot(draw); else document.addEventListener('DOMContentLoaded', draw);
})();
