/* =============================================================================
   DARAK — MADINATY ZONE MAP
   =============================================================================
   A clickable plan of Madinaty used to pick where you want to live.

   HONESTY NOTE — PLEASE READ BEFORE EDITING
   -----------------------------------------
   This is a SCHEMATIC, not a surveyed map. The tiles show which groups exist
   and roughly how they sit relative to each other and to the landmarks; they
   are NOT at true scale, bearing or position. The page says so, in both
   languages, right under the map. If you ever replace this with a real
   geographic map, delete that disclaimer at the same time — and not before.

   Every tile carries a live count: how many units match ALL the other filters
   you have set. Click a tile and the result list must contain exactly that
   many units. tests/filter-check.js asserts precisely this.
   ========================================================================== */

window.DARAK_ZONES = (function () {

  /* --------------------------------------------------------------------
     Layout on a 6-column grid. `span` is [columns, rows].
     kind: 'group'    — a residential group you can filter by
           'landmark' — a named commercial / special area you can filter by
           'context'  — scenery. Not clickable, holds no listings.
  -------------------------------------------------------------------- */
  const LAYOUT = [
    { id: 'B1',  col: 1, row: 1 },
    { id: 'B2',  col: 2, row: 1 },
    { id: 'B3',  col: 3, row: 1 },
    { id: 'OPENAIR', col: 4, row: 1, span: [2, 2], kind: 'landmark' },
    { id: 'EASTHUB', col: 6, row: 1, span: [1, 2], kind: 'landmark' },

    { id: 'B4',  col: 1, row: 2 },
    { id: 'B5',  col: 2, row: 2 },
    { id: 'B6',  col: 3, row: 2 },

    { id: 'B7',  col: 1, row: 3 },
    { id: 'B8',  col: 2, row: 3 },
    { id: 'B9',  col: 3, row: 3 },
    { id: 'GOLF', col: 4, row: 3, span: [2, 2], kind: 'context' },
    { id: 'VG',  col: 6, row: 3, span: [1, 4], kind: 'landmark' },

    { id: 'B10', col: 1, row: 4 },
    { id: 'B11', col: 2, row: 4 },
    { id: 'B12', col: 3, row: 4 },

    { id: 'B13', col: 1, row: 5 },
    { id: 'B14', col: 2, row: 5 },
    { id: 'B15', col: 3, row: 5 },
    { id: 'CRAFT', col: 4, row: 5, span: [2, 1], kind: 'landmark' },

    // Privado is a gated compound inside Madinaty, and on the real inventory
    // it is the single largest area (219 of 901), so it gets a band of its
    // own rather than being folded into a group tile. Its position here is
    // schematic like everything else on this plan.
    { id: 'PRIVADO', col: 1, row: 6, span: [5, 1], kind: 'landmark' }
  ];

  /* Scenery tiles are not in data.js (nothing is ever listed in them). */
  const CONTEXT_LABELS = {
    GOLF: { ar: 'الجولف والحديقة المركزية', en: 'Golf & Central Park' }
  };

  /* ------------------------ what each group costs ----------------------
     A plan that only says "12 units here" answers the wrong question. The
     one a buyer actually has is "which of these can I afford?", so every
     group also carries the median asking price per square metre of its
     SALE units, and the tile is shaded by it: pale where it is cheap,
     deep gold where it is dear.

     Cash prices only, and only where both a price and an area are known.
     An instalment total carries the premium for paying over time (about
     14% in this catalogue) and mixing the two would make the groups with
     more instalment stock look dearer than they are.

     A group with fewer than four priced units gets no figure and no shade.
     Three flats is not a market rate, and a confident colour drawn from
     three numbers is worse than an honest blank. */
  const MIN_FOR_RATE = 4;
  let rateCache = null;

  function rates() {
    if (rateCache) return rateCache;
    const by = {};
    (DARAK.data().properties || []).forEach(p => {
      const lk = DARAK.lk.purpose(p.purpose);
      if (!lk || lk.group !== 'sale') return;
      if (p.installment || !(p.price > 0) || !(p.area > 0) || !p.phase) return;
      const v = p.price / p.area;
      if (v < 1000 || v > 500000) return;           // a typo, not a unit
      (by[p.phase] = by[p.phase] || []).push(v);
    });
    const out = {};
    Object.keys(by).forEach(id => {
      const arr = by[id].sort((a, b) => a - b);
      if (arr.length < MIN_FOR_RATE) return;
      const h = arr.length >> 1;
      out[id] = { perM: arr.length % 2 ? arr[h] : (arr[h - 1] + arr[h]) / 2, n: arr.length };
    });
    rateCache = out;
    return out;
  }

  /** 0 for the cheapest group, 1 for the dearest, null when unknown.
      BY RANK, NOT BY VALUE, and on purpose. Privado and Village Gardens
      ask about double what the numbered groups do, so a straight linear
      scale spends its whole colour range on those two and leaves B1 to
      B15 in a single indistinguishable pale band -- which is exactly the
      comparison a Madinaty buyer is making. Ranking spreads the groups
      evenly, so the colour answers "dearer or cheaper than which?" The
      actual figure is printed on every tile and the legend gives both
      ends, so nothing about the size of the gap is hidden. */
  function heat(id) {
    const r = rates();
    if (!r[id]) return null;
    const order = Object.keys(r).sort((a, b) => r[a].perM - r[b].perM);
    if (order.length < 2) return 0;
    return order.indexOf(id) / (order.length - 1);
  }

  function labelFor(id) {
    if (CONTEXT_LABELS[id]) return I18N.pick(CONTEXT_LABELS[id]);
    const ph = (DARAK.data().phases || []).find(p => p.id === id);
    return ph ? I18N.pick(ph) : id;
  }

  /* Short tile caption: "B7" reads better than "المجموعة السابعة B7". */
  function shortFor(id, kind) {
    if (kind === 'group') return id;
    return labelFor(id);
  }

  /**
   * Draw the map.
   * @param {Element} host
   * @param {Object}  o
   * @param {Object}  o.counts   { zoneId: number } — units matching every OTHER filter
   * @param {Array}   o.selected zone ids currently chosen
   * @param {Function} o.onToggle (zoneId) => void
   */
  function render(host, o) {
    if (!host) return;
    const counts   = o.counts || {};
    const selected = o.selected || [];
    const total    = Object.values(counts).reduce((a, b) => a + b, 0);

    host.innerHTML =
      '<div class="zmap" role="group" aria-label="' +
        DARAK.esc(I18N.lang === 'ar' ? 'مجموعات مدينتي' : 'Madinaty groups') + '">' +
      LAYOUT.map(z => {
        const kind = z.kind || 'group';
        const span = z.span || [1, 1];
        const n    = counts[z.id] || 0;
        const on   = selected.indexOf(z.id) > -1;
        const style = 'grid-column:' + z.col + ' / span ' + span[0] + ';' +
                      'grid-row:'    + z.row + ' / span ' + span[1] + ';';

        if (kind === 'context') {
          return '<div class="zmap__tile zmap__tile--context" style="' + style + '" aria-hidden="true">' +
                 '<span class="zmap__name">' + DARAK.esc(labelFor(z.id)) + '</span></div>';
        }

        const empty = n === 0;
        const h = heat(z.id);
        const row = rates()[z.id];
        const rate = row
          ? I18N.money(Math.round(row.perM / 100) * 100) + ' / ' + I18N.t('area')
          : '';
        const tip = labelFor(z.id) + (row
          ? ' \u2014 ' + rate + ' (' + I18N.num(row.n) + ')'
          : '');
        return '<button type="button" class="zmap__tile zmap__tile--' + kind +
               (on ? ' is-on' : '') + (empty ? ' is-empty' : '') +
               (h === null ? '' : ' has-heat') + '"' +
               ' style="' + style + (h === null ? '' : '--heat:' + h.toFixed(3) + ';') + '"' +
               ' data-zone="' + z.id + '"' +
               ' aria-pressed="' + (on ? 'true' : 'false') + '"' +
               (empty && !on ? ' disabled' : '') +
               ' title="' + DARAK.esc(tip) + '">' +
               '<span class="zmap__name">' + DARAK.esc(shortFor(z.id, kind)) + '</span>' +
               '<span class="zmap__count">' + I18N.num(n) + '</span>' +
               (row ? '<span class="zmap__rate">' + DARAK.esc(rate) + '</span>' : '') +
               '</button>';
      }).join('') +
      '</div>' +
      legend() +
      '<p class="zmap__note u-small u-muted" data-en="Schematic layout — groups and landmarks are shown in relative positions, not to scale. The big number is how many units match your other filters; the small one is the median asking price per square metre for cash sales in that group, and the shading ranks the groups from cheapest to dearest by that figure. Groups with fewer than four priced units are left blank rather than guessed at.">' +
        'مخطط توضيحي — المجموعات والمعالم موضوعة بترتيب تقريبي وليست بمقياس رسم. ' +
        'الرقم الكبير هو عدد الوحدات المطابقة لباقي اختياراتك، والصغير هو وسيط سعر المتر ' +
        'المطلوب للبيع كاش في تلك المجموعة — وتدرّج اللون يرتّب المجموعات من الأرخص إلى الأغلى بهذا الرقم. ' +
        'المجموعات التي بها أقل من أربع وحدات مسعّرة تُترك فارغة بدل تخمينها.' +
      '</p>';

    host.querySelectorAll('[data-zone]').forEach(btn => {
      btn.addEventListener('click', () => o.onToggle(btn.getAttribute('data-zone')));
    });

    const live = host.querySelector('[data-zmap-total]');
    if (live) live.textContent = I18N.num(total);
  }

  /** Cheapest and dearest, so the shading means something specific. */
  function legend() {
    const r = rates();
    const ids = Object.keys(r);
    if (ids.length < 2) return '';
    const all = ids.map(k => r[k].perM);
    const lo = Math.min.apply(null, all), hi = Math.max.apply(null, all);
    const money = v => I18N.money(Math.round(v / 100) * 100);
    return '<div class="zmap__legend">' +
      '<span>' + DARAK.esc(money(lo)) + '</span>' +
      '<span class="zmap__ramp" aria-hidden="true"></span>' +
      '<span>' + DARAK.esc(money(hi)) + '</span>' +
      '<span class="zmap__legend-cap">' + DARAK.esc(I18N.t('price_per_m')) + '</span>' +
      '</div>';
  }

  /* Every zone id the map can filter by (used to validate URL input). */
  function filterable() {
    return LAYOUT.filter(z => (z.kind || 'group') !== 'context').map(z => z.id);
  }

  return { LAYOUT, render, filterable, labelFor, rates, heat };
})();
