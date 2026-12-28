/* =============================================================================
   DARAK — WHAT IS YOUR FLAT WORTH?
   =============================================================================
   Aqarmap has one of these and it is the single best way a brokerage brings
   sellers in: the owner arrives with a question of their own rather than a
   form to fill, gets a real answer, and the "list it with us" button is
   right underneath.

   THE ONE THING THIS MUST NEVER DO IS LIE
   ---------------------------------------
   What we hold is 901 ASKING prices from our own catalogue. We do not hold
   what anything sold for -- no portal in Egypt does, because contracts are
   not public. An asking price is what a seller hopes for, and the gap
   between hope and signature is real. So:

     * the page says "asking prices", in both languages, every time;
     * the answer is a RANGE (the middle half of the comparable units), never
       a single confident number;
     * the number of comparables it rests on is printed next to it, so the
       owner can see whether it is built on 60 units or 6;
     * when there are too few to mean anything it says so and offers a
       consultant instead of inventing a figure.

   HOW COMPARABLES ARE CHOSEN
   --------------------------
   Narrowest first, widening only when a band is too thin to trust: same
   type, then same group, then the same bedroom count, then a size within a
   quarter either way. Whichever filters survived is what the answer says it
   used -- "6 three-bedroom flats in B10", not a vague "based on our data".
   ========================================================================== */

window.DARAK_VALUE = (function () {
  'use strict';

  const MIN = 6;              // below this a median is noise, not a valuation

  function $(s, r) { return (r || document).querySelector(s); }

  /** Cash asking prices only. An instalment total is a different animal --
      it carries the premium for paying over time -- and mixing the two
      would quietly inflate every answer. */
  function pool(phase) {
    /* The group's own city, and Madinaty where no group was chosen: a metre by
       the sea says nothing about a flat in B12. */
    const z = (DARAK.data().phases || []).filter(function (x) { return x.id === phase; })[0], city = (z && z.city) || 'madinaty';
    const all = (DARAK.data() && DARAK.data().properties) || [];
    return all.filter(function (p) {
      const grp = DARAK.lk.purpose(p.purpose) && DARAK.lk.purpose(p.purpose).group;
      return grp === 'sale' && p.city === city && p.price > 0 && p.area > 0 && !p.installment && !p.ask && !DARAK.oddPrice(p);
    });
  }

  function quantile(sorted, f) {
    if (!sorted.length) return 0;
    const at = (sorted.length - 1) * f;
    const lo = Math.floor(at), hi = Math.ceil(at);
    return lo === hi ? sorted[lo] : sorted[lo] + (sorted[hi] - sorted[lo]) * (at - lo);
  }

  /** The estimate, or null when we cannot honestly give one. */
  function estimate(want) {
    const area = Number(want.area);
    if (!(area > 0)) return null;

    let set = pool(want.phase);
    const used = [];

    if (want.type) {
      const t = set.filter(function (p) { return p.type === want.type; });
      if (t.length >= MIN) { set = t; used.push('type'); }
    }
    if (want.phase) {
      const z = set.filter(function (p) { return p.phase === want.phase; });
      if (z.length >= MIN) { set = z; used.push('phase'); }
    }
    if (want.beds) {
      const b = set.filter(function (p) { return Number(p.beds) === Number(want.beds); });
      if (b.length >= MIN) { set = b; used.push('beds'); }
    }
    // A flat half the size is not a comparable, however near it is.
    const band = set.filter(function (p) {
      return p.area >= area * 0.75 && p.area <= area * 1.25;
    });
    if (band.length >= MIN) { set = band; used.push('size'); }

    if (set.length < MIN) return { thin: true, n: set.length };

    const ppm = set.map(function (p) { return p.price / p.area; })
                   .sort(function (a, b) { return a - b; });
    return {
      low:  quantile(ppm, 0.25) * area,
      mid:  quantile(ppm, 0.50) * area,
      high: quantile(ppm, 0.75) * area,
      perM: quantile(ppm, 0.50),
      n: set.length,
      used: used
    };
  }

  /* ----------------------------- the panel ----------------------------- */

  function basisLine(r, want) {
    const D = DARAK.data(), ar = I18N.lang === 'ar';
    const used = r.used;
    const type = used.indexOf('type') > -1 ? DARAK.typeLabel(want.type) : '';
    const beds = (used.indexOf('beds') > -1 && want.beds) ? I18N.num(want.beds) : '';
    const zone = (used.indexOf('phase') > -1 && want.phase)
      ? (DARAK.label(D.phases, want.phase) || want.phase) : '';
    const size = used.indexOf('size') > -1;

    if (ar) {
      /* محسوب من 19 شقة بثلاث غرف بمساحة قريبة في المجموعة B10، معروضة
         للبيع كاش في كتالوج دارك. */
      let out = 'محسوب من ' + I18N.num(r.n) + ' ' + (type || 'وحدة');
      if (beds) out += ' بـ' + beds + ' غرف';
      if (size) out += ' بمساحة قريبة';
      if (zone) out += ' في ' + zone;
      return out + '، معروضة للبيع كاش في كتالوج دارك.';
    }
    /* English wants the noun before the trailing phrases, and a plural. */
    let noun = (type || 'unit').toLowerCase();
    if (!/s$/.test(noun)) noun += 's';
    let out = 'Worked out from ' + I18N.num(r.n) + ' comparable ';
    if (beds) out += beds + '-bedroom ';
    out += noun;
    if (size) out += ' of a similar size';
    if (zone) out += ' in ' + zone;
    return out + ', listed for cash in Darak’s catalogue.';
  }

  function draw(want) {
    const out = $('#valu-out');
    if (!out) return;
    const r = estimate(want);
    out.hidden = false;

    if (!r) {
      out.innerHTML = '<p class="valu__thin">' + DARAK.esc(I18N.t('valu_need_area')) + '</p>';
      return;
    }
    if (r.thin) {
      out.innerHTML =
        '<p class="valu__thin">' + DARAK.esc(I18N.t('valu_thin')) + '</p>' +
        '<a class="btn btn--sm u-mt2" href="#lead-form">' + DARAK.esc(I18N.t('valu_ask')) + '</a>';
      return;
    }
    out.innerHTML =
      '<div class="valu__range">' +
        '<span class="valu__label">' + DARAK.esc(I18N.t('valu_range')) + '</span>' +
        '<strong>' + I18N.money(Math.round(r.low / 10000) * 10000) +
        ' <span>—</span> ' + I18N.money(Math.round(r.high / 10000) * 10000) + '</strong>' +
        '<span class="valu__mid">' + DARAK.esc(I18N.t('valu_middle')) + ' ' +
          I18N.money(Math.round(r.mid / 10000) * 10000) +
          ' · ' + I18N.money(Math.round(r.perM)) + ' / ' + I18N.t('area') + '</span>' +
      '</div>' +
      '<p class="valu__basis">' + DARAK.esc(basisLine(r, want)) + '</p>' +
      '<p class="valu__warn">' + DARAK.esc(I18N.t('valu_asking')) + '</p>' +
      '<a class="btn u-mt2" href="#lead-form">' + DARAK.esc(I18N.t('valu_list')) + '</a>';
  }

  /* ------------------------------- wiring ------------------------------ */

  function fill() {
    const D = DARAK.data();
    const t = $('#v-type'), z = $('#v-phase');
    if (t) DARAK.fillSelect(t, D.types, I18N.t('valu_any_type'), { groupBy: D.families });
    if (z) DARAK.fillSelect(z, D.phases, I18N.t('valu_any_phase'));
  }

  function current() {
    return {
      type:  ($('#v-type')  || {}).value || '',
      phase: ($('#v-phase') || {}).value || '',
      area:  ($('#v-area')  || {}).value || '',
      beds:  ($('#v-beds')  || {}).value || ''
    };
  }

  let started = false;
  function init() {
    const form = $('#valu-form');
    if (!form || started) return;
    started = true;
    fill();

    form.addEventListener('submit', function (ev) { ev.preventDefault(); draw(current()); });
    form.addEventListener('change', function () {
      if (!$('#valu-out').hidden) draw(current());
    });

    /* Whatever the owner told the valuation, the listing form below should
       not ask them for it again. */
    form.addEventListener('submit', function () {
      const w = current();
      const map = { '#a-area': w.area, '#a-beds': w.beds, '#r-type': w.type, '#a-phase': w.phase };
      Object.keys(map).forEach(function (sel) {
        const el = $(sel);
        if (el && map[sel] && !el.value) el.value = map[sel];
      });
    });

    document.addEventListener('darak:lang', function () {
      fill();
      if ($('#valu-out') && !$('#valu-out').hidden) draw(current());
    });
  }

  return { estimate: estimate, init: init };
})();

if (window.DARAK && DARAK.boot) DARAK.boot(function () { DARAK_VALUE.init(); });
else document.addEventListener('DOMContentLoaded', function () { DARAK_VALUE.init(); });
