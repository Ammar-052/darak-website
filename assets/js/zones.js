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
        return '<button type="button" class="zmap__tile zmap__tile--' + kind +
               (on ? ' is-on' : '') + (empty ? ' is-empty' : '') + '"' +
               ' style="' + style + '"' +
               ' data-zone="' + z.id + '"' +
               ' aria-pressed="' + (on ? 'true' : 'false') + '"' +
               (empty && !on ? ' disabled' : '') +
               ' title="' + DARAK.esc(labelFor(z.id)) + '">' +
               '<span class="zmap__name">' + DARAK.esc(shortFor(z.id, kind)) + '</span>' +
               '<span class="zmap__count">' + I18N.num(n) + '</span>' +
               '</button>';
      }).join('') +
      '</div>' +
      '<p class="zmap__note u-small u-muted" data-en="Schematic layout — groups and landmarks are shown in relative positions, not to scale. The number on each tile is how many units match your other filters.">' +
        'مخطط توضيحي — المجموعات والمعالم موضوعة بترتيب تقريبي وليست بمقياس رسم. ' +
        'الرقم على كل مربع هو عدد الوحدات المطابقة لباقي اختياراتك.' +
      '</p>';

    host.querySelectorAll('[data-zone]').forEach(btn => {
      btn.addEventListener('click', () => o.onToggle(btn.getAttribute('data-zone')));
    });

    const live = host.querySelector('[data-zmap-total]');
    if (live) live.textContent = I18N.num(total);
  }

  /* Every zone id the map can filter by (used to validate URL input). */
  function filterable() {
    return LAYOUT.filter(z => (z.kind || 'group') !== 'context').map(z => z.id);
  }

  return { LAYOUT, render, filterable, labelFor };
})();
