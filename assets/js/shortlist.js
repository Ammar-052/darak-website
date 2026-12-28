/* =============================================================================
   DARAK — SAVED UNITS, AND COMPARING THEM
   =============================================================================
   A buyer looking at 901 adverts cannot hold six of them in their head. Every
   portal worth the name lets them put a few aside and look at them together;
   this is Darak's version of that.

   WHERE IT LIVES
   --------------
   In the browser, under `darak_saved`, as a list of unit codes and nothing
   else. No names, no phone numbers, nothing that identifies anybody -- so
   there is nothing here worth protecting and nothing to lose if it is
   cleared. Codes are resolved against the catalogue when they are drawn, so
   a unit that has since been sold and removed simply drops out of the list
   instead of showing a broken card.

   WHY THE COMPARE TABLE MARKS A WINNER PER ROW
   --------------------------------------------
   Cheapest price, biggest area, lowest price per metre. It is the question
   the buyer is actually asking, and leaving them to scan the numbers is how
   they end up ringing to ask us to do it for them. Where a row cannot be
   ranked honestly -- "call for price", a finishing that is neither better
   nor worse -- nothing is marked, deliberately.
   ========================================================================== */

window.DARAK_SHORTLIST = (function () {
  'use strict';

  const KEY = 'darak_saved';
  const MAX = 40;                 // past this a "shortlist" is just the catalogue

  /* ----------------------------- the store ----------------------------- */

  function read() {
    try {
      const raw = localStorage.getItem(KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr.map(String).filter(Boolean) : [];
    } catch (e) { return []; }
  }

  function write(codes) {
    try { localStorage.setItem(KEY, JSON.stringify(codes.slice(0, MAX))); }
    catch (e) { /* private browsing, a full disk: saving is not worth an error */ }
    document.dispatchEvent(new CustomEvent('darak:saved', { detail: { count: codes.length } }));
  }

  function list()        { return read(); }
  function count()       { return read().length; }
  function has(code)     { return read().indexOf(String(code)) > -1; }

  function toggle(code) {
    code = String(code);
    const codes = read();
    const at = codes.indexOf(code);
    if (at > -1) codes.splice(at, 1);
    else codes.unshift(code);
    write(codes);
    return at === -1;             // true when it is now saved
  }

  function clear() { write([]); }

  /** Saved codes resolved to live units, in the order they were saved.
      A code the catalogue no longer carries is dropped, not faked. */
  function units() {
    const all = (window.DARAK && DARAK.data() && DARAK.data().properties) || [];
    const by = {};
    all.forEach(function (p) { by[String(p.code)] = p; });
    return read().map(function (c) { return by[c]; }).filter(Boolean);
  }

  /* ------------------------- the button on a card ---------------------- */

  /** The markup DARAK.card() drops onto every unit. */
  function button(code) {
    const on = has(code);
    const label = I18N.t(on ? 'unsave' : 'save');
    return '<button class="pcard__save' + (on ? ' is-on' : '') + '" type="button"' +
      ' data-save="' + DARAK.esc(code) + '" aria-pressed="' + (on ? 'true' : 'false') + '"' +
      ' title="' + DARAK.esc(label) + '" aria-label="' + DARAK.esc(label) + '">' +
      DARAK.icon('star') + '</button>';
  }

  /** Bring every save button on the page back in step with the store.
      Cards are redrawn constantly (filters, language, paging), so this runs
      after any of that rather than trying to track each button. */
  function paint(root) {
    const scope = root || document;
    const saved = read();
    const btns = scope.querySelectorAll('[data-save]');
    for (let i = 0; i < btns.length; i++) {
      const b = btns[i];
      const on = saved.indexOf(String(b.getAttribute('data-save'))) > -1;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      const label = I18N.t(on ? 'unsave' : 'save');
      b.setAttribute('title', label);
      b.setAttribute('aria-label', label);
    }
    drawBar();
  }

  /* ------------------------------ the bar ------------------------------ */
  /* One line, fixed to the bottom, that only exists once something is in
     the list. It is the only way a buyer finds the saved page again. */

  function drawBar() {
    const n = count();
    let bar = document.getElementById('savedbar');
    if (!n) { if (bar) bar.remove(); return; }

    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'savedbar';
      bar.className = 'savedbar';
      document.body.appendChild(bar);
    }
    const onSaved = /saved\.html$/.test(location.pathname);
    bar.innerHTML =
      '<span class="savedbar__n">' + DARAK.icon('star') +
        '<b>' + I18N.num(n) + '</b> ' + I18N.t(n === 1 ? 'saved_one' : 'saved_many') +
      '</span>' +
      (onSaved
        ? '<button class="btn btn--sm btn--ghost" type="button" data-saved-clear>' + I18N.t('saved_clear') + '</button>'
        : '<a class="btn btn--sm" href="saved.html">' + I18N.t('saved_open') + '</a>');
    DARAK.hydrateIcons(bar);
  }

  /* --------------------------- the compare table ----------------------- */

  /** Rows of the table, each knowing how to read a unit and whether a high
      or a low number wins. `best: 0` means the row is not a competition. */
  /** Was this value read out of the advert rather than confirmed? */
  function said(p, field) {
    return !!(p.said && p.said.indexOf(field) > -1);
  }

  function ROWS() {
    const lk = DARAK.lk, D = DARAK.data();
    /* The "~" suffix carries "from the advert" through get() without a
       second lookup, and is stripped here. It cannot collide with an id:
       every id in those three lookups is lower-case letters and _. */
    const pick = function (v, list) {
      if (v === null) return '—';
      const loose = v.slice(-1) === '~';
      const id = loose ? v.slice(0, -1) : v;
      const label = DARAK.label(DARAK.data()[list], id) || id;
      return loose ? label + ' (' + I18N.t('from_advert') + ')' : label;
    };
    return [
      { key: 'price',  label: I18N.t('price'),
        /* "Needed now" is not a price to beat another price with. */
        get: function (p) { return DARAK.partOnly(p) ? null : DARAK.priceOf(p); },
        show: function (v, p) { return v === null ? (p && DARAK.partOnly(p) ? '—' : I18N.t('price_on_request')) : I18N.money(v) + (p && /^rent/.test(p.purpose) ? ' ' + I18N.t('per_month') : ''); },
        best: -1 },
      { key: 'now',    label: I18N.t('need_now'),
        get: function (p) { return (p.installment && p.installment.down) || (p.price && p.purpose === 'sale_cash' ? p.price : null); },
        show: function (v) { return v === null ? '—' : I18N.money(v); },
        best: -1 },
      { key: 'perm',   label: I18N.t('price_per_m'),
        get: function (p) { const v = DARAK.partOnly(p) || (p.installment && p.installment.is === 'ask') ? null : DARAK.priceOf(p); return (v && p.area) ? Math.round(v / p.area) : null; },
        show: function (v) { return v === null ? '—' : I18N.money(v); },
        best: -1 },
      { key: 'area',   label: I18N.t('the_area'),
        get: function (p) { return p.area || null; },
        show: function (v) { return v === null ? '—' : I18N.num(v) + ' ' + I18N.t('area'); },
        best: 1 },
      { key: 'beds',   label: I18N.t('the_beds'),
        get: function (p) { return (p.beds === undefined || p.beds === null) ? null : Number(p.beds); },
        show: function (v) { return v === null ? '—' : I18N.num(v); },
        best: 1 },
      { key: 'baths',  label: I18N.t('the_baths'),
        get: function (p) { return (p.baths === undefined || p.baths === null) ? null : Number(p.baths); },
        show: function (v) { return v === null ? '—' : I18N.num(v); },
        best: 1 },
      { key: 'floor',  label: I18N.t('floor'),
        get: function (p) { return (p.floor === undefined || p.floor === null || p.floor === '') ? null : String(p.floor); },
        show: function (v) { return v === null ? '—' : (DARAK.label(D.floors, v) || v); },
        best: 0 },
      { key: 'garden', label: I18N.lang === 'ar' ? 'حديقة خاصة' : 'Garden of its own',
        get: function (p) { return p.garden ? Number(p.garden) : null; },
        show: function (v) { return v === null ? '—' : v > 1 ? I18N.num(v) + ' ' + I18N.t('area') : (I18N.lang === 'ar' ? 'نعم' : 'Yes'); },
        best: 0 },
      { key: 'fin',    label: I18N.t('finishing'),
        get: function (p) { return p.finishing || null; },
        show: function (v) { return v === null ? '—' : (DARAK.label(D.finishings, v) || v); },
        best: 0 },
      /* The three recorded since December 2026. best: 0 -- there is no
         winning view. A garden beats a street for one buyer and the other
         way round for somebody who wants the quiet side, and ranking them
         would be the table inventing an opinion. A value read out of the
         advert rather than confirmed is marked, as it is on the unit page:
         a column of bare words would hide which ones anybody checked. */
      { key: 'view',   label: I18N.t('the_view'),
        get: function (p) { return p.view ? p.view + (said(p, 'view') ? '~' : '') : null; },
        show: function (v) { return pick(v, 'views'); },
        best: 0 },
      { key: 'aspect', label: I18N.t('the_aspect'),
        get: function (p) { return p.aspect ? p.aspect + (said(p, 'aspect') ? '~' : '') : null; },
        show: function (v) { return pick(v, 'aspects'); },
        best: 0 },
      { key: 'furn',   label: I18N.t('the_furnished'),
        get: function (p) { return p.furnished ? p.furnished + (said(p, 'furnished') ? '~' : '') : null; },
        show: function (v) { return pick(v, 'furnishings'); },
        best: 0 },
      { key: 'phase',  label: I18N.t('phase'),
        get: function (p) { return p.phase || null; },
        show: function (v) { return v === null ? '—' : (DARAK.label(D.phases, v) || v); },
        best: 0 },
      { key: 'avail',  label: I18N.t('availability'),
        get: function (p) { return p.availability || 'now'; },
        show: function (v) { return v === 'now' ? I18N.t('available_now') : I18N.date(v); },
        best: 0 }
    ];
  }

  function compareTable(items) {
    if (items.length < 2) return '';
    const rows = ROWS(), MONEY = ['price', 'perm', 'now'], rents = items.filter(function (p) { return /^rent/.test(p.purpose); }).length, mixed = rents > 0 && rents < items.length;
    let head = '<tr><th scope="col">' + I18N.t('compare_field') + '</th>';
    items.forEach(function (p) {
      head += '<th scope="col"><a href="' + DARAK.propertyUrl(p.code) + '">' +
        DARAK.esc(I18N.t('code') + ' ' + p.code) + '</a><span>' +
        DARAK.esc(DARAK.typeLabel(p.type)) + '</span></th>';
    });
    head += '</tr>';

    let body = '';
    rows.forEach(function (r) {
      const vals = items.map(r.get);
      /* Mark a winner only where every unit answered and they are not all
         the same -- a tie is not a win, and a blank is not a loss. */
      let win = -1;
      /* A month's rent is not a lower price than a flat for sale. */
      if (r.best !== 0 && !(mixed && MONEY.indexOf(r.key) > -1)) {
        const nums = vals.filter(function (v) { return typeof v === 'number' && isFinite(v); });
        if (nums.length === vals.length && nums.length > 1) {
          const target = r.best > 0 ? Math.max.apply(null, nums) : Math.min.apply(null, nums);
          if (nums.filter(function (v) { return v === target; }).length === 1) win = vals.indexOf(target);
        }
      }
      body += '<tr><th scope="row">' + DARAK.esc(r.label) + '</th>';
      vals.forEach(function (v, i) {
        body += '<td' + (i === win ? ' class="is-best"' : '') + '>' + DARAK.esc(r.show(v, items[i])) +
          (i === win ? '<span class="cmp__flag">' + I18N.t('compare_best') + '</span>' : '') + '</td>';
      });
      body += '</tr>';
    });

    return '<div class="cmp__wrap"><table class="cmp"><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>';
  }

  /* ---------------------------- the saved page ------------------------- */

  function drawPage() {
    const host = document.getElementById('saved-list');
    if (!host) return;
    const items = units();
    const empty = document.getElementById('saved-empty');
    const cmp = document.getElementById('saved-compare');
    const countEl = document.getElementById('saved-count');

    if (countEl) countEl.textContent = items.length ? I18N.num(items.length) : '';
    if (empty) empty.hidden = items.length > 0;
    host.innerHTML = items.map(function (p) { return DARAK.card(p); }).join('');
    if (cmp) {
      cmp.innerHTML = items.length > 1
        ? '<h2>' + DARAK.esc(I18N.t('compare_head')) + '</h2>' +
          '<p class="muted">' + DARAK.esc(I18N.t('compare_note')) + '</p>' + compareTable(items)
        : '';
    }
    DARAK.hydrateIcons(host);
    paint();
  }

  /* ------------------------------- wiring ------------------------------ */

  let started = false;
  function init() {
    if (started) return;              // two pages' boots, one set of handlers
    started = true;
    document.addEventListener('click', function (ev) {
      const btn = ev.target.closest && ev.target.closest('[data-save]');
      if (btn) {
        ev.preventDefault();
        const now = toggle(btn.getAttribute('data-save'));
        paint();
        if (/saved\.html$/.test(location.pathname)) drawPage();
        DARAK.toast(I18N.t(now ? 'saved_added' : 'saved_removed'));
        return;
      }
      if (ev.target.closest && ev.target.closest('[data-saved-clear]')) {
        clear();
        drawPage();
        paint();
      }
    });

    /* Another tab of the same site is still the same shortlist. */
    window.addEventListener('storage', function (e) {
      if (e.key !== KEY) return;
      paint();
      drawPage();
    });

    document.addEventListener('darak:lang', function () { paint(); drawPage(); });
    paint();
    drawPage();
  }

  return {
    list: list, count: count, has: has, toggle: toggle, clear: clear,
    units: units, button: button, paint: paint, compareTable: compareTable,
    drawPage: drawPage, init: init
  };
})();

/* Every page that loads this file gets the stars and the bar, with no line
   of its own to remember. It is loaded after ui.js, so DARAK is already
   here; a page that somehow loads it first simply starts on DOM ready. */
if (window.DARAK && DARAK.boot) DARAK.boot(function () { DARAK_SHORTLIST.init(); });
else document.addEventListener('DOMContentLoaded', function () { DARAK_SHORTLIST.init(); });
