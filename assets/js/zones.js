/* =============================================================================
   DARAK — MADINATY, THE REAL MAP
   =============================================================================
   A clickable map of Madinaty used to pick where you want to live. It was a
   schematic on a CSS grid until December 2026, with a note under it owning
   up to that. It is now drawn from OpenStreetMap's own outlines -- see
   geo.js -- so B10 is where B10 actually is, at true scale and bearing, and
   that note is gone with the thing it was apologising for.

   WHAT THE MAP STILL CANNOT TELL YOU
   OpenStreetMap has no outline it calls B6 or B11, so those two are listed
   beside the map rather than drawn on it, with their counts, and clicking
   them filters exactly as a shape would. geo.js says why guessing was
   refused. Nothing else about the map is approximate.

   Every zone carries a live count: how many units match ALL the other
   filters you have set. Click one and the result list must contain exactly
   that many units. tests/filter-check.js asserts precisely this.

   Colour is price: each zone is shaded by its median asking price per
   square metre for cash sales, ranked cheapest to dearest.
   ========================================================================== */

window.DARAK_ZONES = (function () {

  /* --------------------------------------------------------------------
     THE LIST OF ZONES A SEARCH MAY FILTER BY.

     This used to double as a grid layout -- col/row/span placed each tile
     on a 6-column CSS grid. The map is drawn from real OpenStreetMap
     outlines now (geo.js), so the positions are gone and what is left is
     the roster: every zone id the URL will accept, and which of them are
     scenery rather than somewhere you can buy.

     A zone can be in here without being on the map. B6 and B11 are: OSM
     has no outline it calls either, so they filter from a chip beside the
     map. geo.js says why guessing their position was refused.

     kind: 'group'    — a residential group you can filter by
           'landmark' — a named commercial / special area you can filter by
           'context'  — scenery. Not filterable, holds no listings.
  -------------------------------------------------------------------- */
  const LAYOUT = [
    { id: 'B1' },
    { id: 'B2' },
    { id: 'B3' },
    { id: 'OPENAIR', kind: 'landmark' },
    { id: 'EASTHUB', kind: 'landmark' },

    { id: 'B4' },
    { id: 'B5' },
    { id: 'B6' },

    { id: 'B7' },
    { id: 'B8' },
    { id: 'B9' },
    { id: 'GOLF', kind: 'context' },
    { id: 'VG', kind: 'landmark' },

    { id: 'B10' },
    { id: 'B11' },
    { id: 'B12' },

    { id: 'B13' },
    { id: 'B14' },
    { id: 'B15' },
    { id: 'CRAFT', kind: 'landmark' },

    // Privado is a gated compound inside Madinaty, and on the real inventory
    // it is the single largest area (219 of 901), so it gets a band of its
    // own rather than being folded into a group tile. Its position here is
    // schematic like everything else on this plan.
    { id: 'PRIVADO', kind: 'landmark' }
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
      if (p.installment || !(p.price > 0) || !(p.area > 0) || !p.phase || DARAK.oddPrice(p)) return;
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

  /* What to write inside a shape. "B7" reads better than "المجموعة السابعة
     B7", but Privado and the Village Gardens have names, not numbers, and
     printing their internal id at a buyer would be daft. */
  const SHORT = {
    PRIVADO: { ar: 'بريفادو',    en: 'Privado'   },
    VG:      { ar: 'فيلدج',      en: 'Village G.' },
    CRAFT:   { ar: 'كرافت',      en: 'Craft'     },
    EASTHUB: { ar: 'إيست هَب',   en: 'East Hub'  },
    OPENAIR: { ar: 'أوبن إير',   en: 'Open Air'  }
  };
  function shortFor(id) {
    if (SHORT[id]) return I18N.pick(SHORT[id]);
    if (/^B\d+$/.test(id)) return id;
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
    const G        = window.DARAK_GEO;

    /* No geo.js, no map. Rather than draw something wrong, say so. */
    if (!G) {
      host.innerHTML = '<p class="u-small u-muted">' +
        DARAK.esc(I18N.lang === 'ar' ? 'تعذّر تحميل الخريطة.' : 'The map could not be loaded.') +
        '</p>';
      return;
    }

    const box = G.BOX;
    const drawn = G.drawable();

    /* Scenery first, so a zone is never hidden behind the golf course. */
    const context = ['OUTLINE', 'GOLF', 'GOLFVIL', 'SPINE']
      .filter(id => G.get(id))
      .map(id => G.get(id).d.map(d =>
        '<path class="zmap__ctx zmap__ctx--' + id.toLowerCase() + '" d="' + d + '"/>'
      ).join('')).join('');

    const zones = drawn.map(id => {
      const sh = G.get(id);
      const n  = counts[id] || 0;
      const on = selected.indexOf(id) > -1;
      const h  = heat(id);
      const r  = rates()[id];
      const rate = r ? I18N.money(Math.round(r.perM / 100) * 100) + ' / ' + I18N.t('area') : '';
      const tip = labelFor(id) + (r ? ' \u2014 ' + rate + ' (' + I18N.num(r.n) + ')' : '') +
                  ' \u2014 ' + I18N.num(n);
      const empty = n === 0;

      /* An <a>, not a <g role="button" tabindex="0">. I wrote it the other
         way first and it tested dead: an SVG <g> takes the tabindex
         attribute, reports a focus() method, and still will not take
         focus -- activeElement stays on <body>. So the twelve zones were
         reachable with a mouse and by nobody else.

         SVG <a> is focusable and operable from the keyboard natively, with
         no handler to get wrong, and it earns three things besides: the
         zone has a real URL, so it can be copied, opened in a new tab and
         followed by a crawler; a screen reader announces it as a link with
         a name; and if the script that filters in place ever fails, the
         link still works, because it goes where it says it goes. */
      const href = 'properties.html?zones=' + encodeURIComponent(id);
      return '<a class="zmap__zone' + (on ? ' is-on' : '') + (empty ? ' is-empty' : '') +
             (h === null ? '' : ' has-heat') + '"' +
             (h === null ? '' : ' style="--heat:' + h.toFixed(3) + '"') +
             ' data-zone="' + id + '"' +
             ' href="' + href + '"' +
             ' aria-label="' + DARAK.esc(tip) + '">' +
             '<title>' + DARAK.esc(tip) + '</title>' +
             sh.d.map(d => '<path d="' + d + '"/>').join('') +
             '<text class="zmap__lbl" x="' + sh.at[0].toFixed(1) + '" y="' + sh.at[1].toFixed(1) + '">' +
               DARAK.esc(shortFor(id)) +
             '</text>' +
             /* No unit count on the map face. The map lives in a 238px
                filter rail, so a 1000-unit viewBox renders at about a
                fifth of scale: the count sat at 4px, which is not small
                type, it is a smudge. The number is in the zone's tooltip
                and aria-label, in the chips beside the map, and in the
                result count the moment you click. */
             '</a>';
    }).join('');

    /* Everything you can filter by that the map cannot say out loud.

       Two kinds end up here. Groups OpenStreetMap has no outline for --
       B6 and B11 -- which have no shape to click at all. And the named
       areas: Villa Gardens, Privado, Craft Zone, East Hub, the Open Air
       Mall. Those are drawn, but their shapes are small and their names
       are long, so the label either shrinks hard or is dropped to stop it
       sprawling over its neighbours. Villa Gardens holds 37 units; a
       buyer should not have to find it by hovering unlabelled shapes.

       So every named place is reachable by name, whether or not the map
       has room to write it. This is decided by kind, not by measuring,
       because a chip that came and went as the window resized would be a
       worse thing than a duplicate. */
    const undrawn = filterable()
      .filter(id => drawn.indexOf(id) === -1 || kindOf(id) === 'landmark')
      /* An undrawn group with no units is noise twice over: no shape AND
         nothing to click. Keep it only while it is selected, so clearing
         a filter never makes its own chip vanish under the cursor. */
      .filter(id => (counts[id] || 0) > 0 || selected.indexOf(id) > -1)
      .map(id => {
        const n = counts[id] || 0;
        const on = selected.indexOf(id) > -1;
        return '<button type="button" class="zmap__off' + (on ? ' is-on' : '') + '"' +
               ' data-zone="' + id + '" aria-pressed="' + (on ? 'true' : 'false') + '"' +
               (n === 0 && !on ? ' disabled' : '') + '>' +
               DARAK.esc(labelFor(id)) + ' <span class="chip__n">' + I18N.num(n) + '</span>' +
               '</button>';
      }).join('');

    host.innerHTML =
      '<div class="zmap">' +
        '<svg viewBox="0 0 ' + box.w + ' ' + box.h + '" class="zmap__svg" role="group" ' +
          'aria-label="' + DARAK.esc(I18N.lang === 'ar' ? 'خريطة مدينتي' : 'Map of Madinaty') + '">' +
          context + zones +
        '</svg>' +
      '</div>' +
      (undrawn
        ? '<div class="zmap__offs">' +
            '<span class="zmap__offs-h">' + DARAK.esc(I18N.t('zmap_undrawn')) + '</span>' +
            undrawn +
          '</div>'
        : '') +
      legend() +
      '<p class="zmap__note u-small u-muted" data-en="Outlines from OpenStreetMap, to scale. Shading is the median asking price per square metre for cash sales, ranking the groups from cheapest to dearest; groups with fewer than four priced units are left blank rather than guessed at. Point at a group, or read its chip, for how many units match your other filters." ' +
        'data-ar="الحدود من OpenStreetMap وبمقياس رسم حقيقي. تدرّج اللون هو وسيط سعر المتر المطلوب للبيع كاش، ويرتّب المجموعات من الأرخص إلى الأغلى، والمجموعات التي بها أقل من أربع وحدات مسعّرة تُترك فارغة بدل تخمينها. قرّب المؤشر من أي مجموعة لتعرف عدد الوحدات المطابقة لباقي اختياراتك.">' +
        'الحدود من OpenStreetMap وبمقياس رسم حقيقي. تدرّج اللون هو وسيط سعر المتر المطلوب للبيع كاش، ويرتّب المجموعات من الأرخص إلى الأغلى، والمجموعات التي بها أقل من أربع وحدات مسعّرة تُترك فارغة بدل تخمينها. قرّب المؤشر من أي مجموعة لتعرف عدد الوحدات المطابقة لباقي اختياراتك.' +
      '</p>' +
      '<p class="zmap__credit u-small u-muted">' +
        '\u00a9 <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> ' +
        DARAK.esc(I18N.lang === 'ar' ? 'والمساهمون فيها' : 'contributors') +
      '</p>';

    fitLabels(host);

    const fire = el => o.onToggle(el.getAttribute('data-zone'));
    host.querySelectorAll('[data-zone]').forEach(el => {
      if (el.hasAttribute('disabled')) return;
      el.addEventListener('click', ev => {
        /* A drawn zone is a link to properties.html?zones=<id>. That is
           what makes it work from the keyboard and what a new-tab click
           or a crawler follows. But we are already ON that page, so for
           an ordinary click do the filtering here instead of reloading.

           Ctrl/Cmd/shift/middle-click are left alone: somebody asking for
           a new tab or window should get one. */
        if (el.tagName.toLowerCase() === 'a') {
          if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.button) return;
          ev.preventDefault();
        }
        fire(el);
      });
    });

    const live = host.querySelector('[data-zmap-total]');
    if (live) live.textContent = I18N.num(total);
  }

  /* ------------------ make every label fit the shape it names ----------
     The labels are drawn at one size, but the shapes are not one size:
     "Village G." at 48 units is nearly four times wider than Village
     Gardens is on the map, so it sprawled across its neighbours. Rather
     than hand-tuning each name, measure: getBBox() gives the real drawn
     width of the text and of the paths under it, and each label is shrunk
     to fit its own shape, down to 30 units. Below that it would be the
     4px smudge again, so the label is hidden and the shape keeps its
     tooltip, its chip and its colour.

     Two things this has to survive:

     1. Being measured before it is on screen. The map sits inside the
        filter panel, which is collapsed on a phone, and getBBox() in a
        display:none subtree returns zeros -- so an early version of this
        "ran" on every render and silently did nothing at exactly the
        width where the labels collided worst. It now bails out on a zero
        measurement and a ResizeObserver calls it again when the map
        actually gets a size.

     2. Being run more than once. Everything is reset before measuring, so
        a second pass sees the original 48 units rather than compounding
        its own shrink. */
  const FIT_FULL = 48;      // viewBox units
  const FIT_MIN_PX = 9;     // on screen, which is the only place it matters

  function fitLabels(host) {
    const svg = host.querySelector('.zmap__svg');
    if (!svg) return;
    const vb = (svg.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number);
    const drawnW = svg.getBoundingClientRect().width;
    if (!vb[2] || !drawnW) return;            // not laid out yet
    const scale = drawnW / vb[2];

    host.querySelectorAll('.zmap__zone').forEach(function (z) {
      const t = z.querySelector('.zmap__lbl');
      if (!t || !t.getBBox) return;
      t.style.fontSize = '';          // measure the original, every time
      t.style.display = '';
      let room = 0, tw = 0;
      try {
        z.querySelectorAll('path').forEach(function (p) {
          const b = p.getBBox();
          if (b.width > room) room = b.width;
        });
        tw = t.getBBox().width;
      } catch (e) { return; }
      if (!tw || !room) return;       // not laid out yet; the observer retries
      room *= 0.92;
      if (tw <= room) return;
      const size = FIT_FULL * (room / tw);
      /* The floor is 9 real pixels, not 30 viewBox units. Those are not the
         same thing: the map renders at 0.33 scale on a phone and 0.22 in
         the desktop filter rail, so a unit floor that reads fine on a
         phone is a 6px smudge on a desktop. Measuring in units is exactly
         the mistake that put 5px labels on the map in the first place, and
         the whole-site check caught me making it a second time -- Privado
         at 7.4px. So: convert, then decide. The ResizeObserver re-runs
         this, so a label can be there at one width and gone at another. */
      if (size * scale < FIT_MIN_PX) { t.style.display = 'none'; return; }
      t.style.fontSize = size.toFixed(1) + 'px';
    });

    /* One observer per map, not one per render. */
    if (!svg.__fitWatched && window.ResizeObserver) {
      svg.__fitWatched = true;
      new ResizeObserver(function () { fitLabels(host); }).observe(svg);
    }
  }

  function kindOf(id) {
    const row = LAYOUT.find(z => z.id === id);
    return row ? (row.kind || 'group') : null;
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
