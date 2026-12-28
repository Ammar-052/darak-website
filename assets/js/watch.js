/* =============================================================================
   DARAK — SAVED SEARCHES
   =============================================================================
   Rightmove and Zillow both treat this as the main thing that brings a buyer
   back: they describe what they want once, and the site tells them when it
   turns up. This is Darak's version.

   WHAT IT HONESTLY IS, AND IS NOT
   -------------------------------
   It is not email. Nobody is sent anything, because nobody here has their
   address and we are not going to ask for one just to set a reminder. What
   it does is remember the search in their own browser and, the next time
   they open the site, tell them which units have appeared since they last
   looked. That is a real alert -- it just arrives when they do.

   A buyer who wants to be rung instead presses "tell Darak", which sends the
   search through the ordinary enquiry pipeline so a consultant has it in
   writing. That is the honest version of an email alert for a brokerage
   that would rather phone you.

   WHAT COUNTS AS "NEW"
   --------------------
   Every unit a search matched when it was saved is written down. Anything
   matching later that is not on that list is new -- which catches a unit
   that was added, and also one that was already there and has just dropped
   into the budget. Both are news to the buyer. Once shown, it is folded
   into the list so it is not announced twice.
   ========================================================================== */

window.DARAK_WATCH = (function () {
  'use strict';

  const KEY = 'darak_watch';
  const MAX = 12;

  function read() {
    try {
      const arr = JSON.parse(localStorage.getItem(KEY) || '[]');
      return Array.isArray(arr) ? arr.filter(function (w) { return w && w.f; }) : [];
    } catch (e) { return []; }
  }
  function write(ws) {
    try { localStorage.setItem(KEY, JSON.stringify(ws.slice(0, MAX))); } catch (e) {}
    document.dispatchEvent(new CustomEvent('darak:watch', { detail: { count: ws.length } }));
  }

  function list() { return read(); }

  /** Codes matching a saved search right now. */
  function hits(f) {
    return DARAK.search(f || {}, 'new').map(function (p) { return String(p.code); });
  }

  /** What has turned up since this search was last looked at. */
  function fresh(w) {
    const seen = w.seen || [];
    return hits(w.f).filter(function (c) { return seen.indexOf(c) === -1; });
  }

  function freshTotal() {
    return read().reduce(function (n, w) { return n + fresh(w).length; }, 0);
  }

  function add(f, label) {
    const clean = {};
    Object.keys(f || {}).forEach(function (k) {
      const v = f[k];
      if (v === undefined || v === null || v === '' ||
          (Array.isArray(v) && !v.length)) return;
      clean[k] = v;
    });
    const ws = read();
    const same = JSON.stringify(clean);
    if (ws.some(function (w) { return JSON.stringify(w.f) === same; })) return null;
    const w = {
      id: 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      label: label || describe(clean),
      f: clean,
      made: new Date().toISOString().slice(0, 10),
      seen: hits(clean)                 // today's matches are not "new"
    };
    ws.unshift(w);
    write(ws);
    return w;
  }

  function remove(id) { write(read().filter(function (w) { return w.id !== id; })); }

  /** Mark everything this search currently matches as seen. */
  function markSeen(id) {
    const ws = read();
    const w = ws.filter(function (x) { return x.id === id; })[0];
    if (!w) return;
    w.seen = hits(w.f);
    w.last = new Date().toISOString().slice(0, 10);
    write(ws);
  }

  /* --------------------- putting a search into words ------------------- */

  function describe(f) {
    const D = DARAK.data(), bits = [];
    const types = [].concat(f.type || []);
    if (types.length) bits.push(types.map(DARAK.typeLabel).join(' / '));
    else bits.push(I18N.t('watch_any_unit'));

    if (f.beds) bits.push(I18N.num(f.beds) + '+ ' + I18N.t('bedrooms'));

    const zones = [].concat(f.zones || f.phase || []);
    if (zones.length) bits.push(zones.map(function (z) { return DARAK.label(D.phases, z) || z; }).join(' / '));
    else if (f.city) bits.push(DARAK.label(D.cities, f.city) || f.city);

    const L = function (ar, en) { return I18N.lang === 'ar' ? ar : en; };
    const span = function (lo, hi, show) {
      return lo && hi ? L('من ', 'from ') + show(lo) + L(' إلى ', ' to ') + show(hi)
        : hi ? I18N.t('watch_upto') + ' ' + show(hi) : I18N.t('watch_from') + ' ' + show(lo);
    };
    if (f.price_min || f.price_max) bits.push(span(f.price_min, f.price_max, function (v) { return I18N.money(Number(v)); }));

    if (f.purpose) bits.push(DARAK.label(D.purposes, f.purpose) || f.purpose);
    else if (f.group) bits.push(f.group === 'rent' ? L('للإيجار', 'For rent') : L('للبيع', 'For sale'));

    /* Everything else that was chosen. Left out, two different searches had
       one name, and "any unit" was the name of a very particular one. */
    if (f.area_min || f.area_max) bits.push(span(f.area_min, f.area_max, I18N.num) + L(' م²', ' m²'));
    if (f.baths) bits.push(I18N.num(f.baths) + '+ ' + I18N.t('bathrooms'));
    if (f.floor) bits.push(I18N.t('floor') + ' ' + (DARAK.label(D.floors, f.floor) || f.floor));
    if (f.finishing) bits.push(DARAK.label(D.finishings, f.finishing) || f.finishing);
    if (f.garden) bits.push(L('أرضي بحديقة خاصة', 'Ground floor with its own garden'));
    if (f.cluster) bits.push(L('المجموعة رقم ', 'Group no. ') + f.cluster);
    if (f.model) bits.push(I18N.t('model') + ' ' + f.model);
    if (f.booked) bits.push(L('حجز قديم', 'An old booking'));
    if (f.ready) bits.push(L('جاهزة للاستلام', 'Ready now'));
    if (f.max_down) bits.push(I18N.t('max_down') + ' ' + I18N.money(Number(f.max_down)));
    if (f.min_years) bits.push(I18N.num(f.min_years) + '+ ' + L('سنوات', 'years'));
    [['view', 'views'], ['aspect', 'aspects'], ['furnished', 'furnishings'], ['amenities', 'amenities']].forEach(function (x) {
      const names = [].concat(f[x[0]] || []).map(function (v) { return DARAK.label(D[x[1]], v); }).filter(Boolean);
      if (names.length) bits.push(names.join(L('، ', ', ')));
    });
    if (f.deal) bits.push(L('أقل من المشابه', 'Below similar units'));
    if (f.sure) bits.push(L('معروضة حاليًا', 'Currently advertised'));
    if (f.fresh) bits.push(L('آخر 30 يوم', 'Last 30 days'));
    if (f.featured) bits.push(L('المدفوعة فقط', 'Paid adverts only'));
    if (f.words) bits.push([].concat(f.words).join(L('، ', ', ')));
    if (f.code) bits.push(I18N.t('code') + ' ' + f.code);
    if (f.q) bits.push('"' + f.q + '"');
    return bits.filter(Boolean).join(' · ');
  }

  /* ------------------------------ the list ----------------------------- */

  function draw() {
    const host = document.getElementById('watch-list');
    if (!host) return;
    const ws = read();
    const empty = document.getElementById('watch-empty');
    if (empty) empty.hidden = ws.length > 0;

    host.innerHTML = ws.map(function (w) {
      const n = fresh(w).length;
      const total = hits(w.f).length;
      const href = 'properties.html?' + query(w.f);
      return '<li class="watch' + (n ? ' watch--new' : '') + '">' +
        '<div class="watch__main">' +
          '<a class="watch__label" href="' + href + '">' + DARAK.esc(describe(w.f)) + '</a>' +
          '<p class="watch__meta">' +
            DARAK.esc(I18N.num(total) + ' ' + I18N.t('results')) +
            ' · ' + DARAK.esc(I18N.t('watch_since') + ' ' + I18N.date(w.made)) +
          '</p>' +
        '</div>' +
        (n ? '<a class="watch__new" href="' + href + '" data-watch-seen="' + w.id + '">' +
              '<b>' + I18N.num(n) + '</b> ' + DARAK.esc(I18N.t('watch_new')) + '</a>'
           : '<span class="watch__none">' + DARAK.esc(I18N.t('watch_nothing')) + '</span>') +
        '<button class="watch__x" type="button" data-watch-del="' + w.id + '"' +
          ' title="' + DARAK.esc(I18N.t('watch_drop')) + '" aria-label="' + DARAK.esc(I18N.t('watch_drop')) + '">' +
          DARAK.icon('close') + '</button>' +
      '</li>';
    }).join('');
    DARAK.hydrateIcons(host);

    const badge = document.getElementById('watch-count');
    if (badge) badge.textContent = ws.length ? I18N.num(ws.length) : '';
  }

  /** The filters back as a querystring properties.html understands. */
  function query(f) {
    const parts = [];
    Object.keys(f).forEach(function (k) {
      const v = f[k];
      if (Array.isArray(v)) { if (v.length) parts.push(k + '=' + encodeURIComponent(v.join(','))); }
      else if (v !== '' && v !== undefined && v !== null) parts.push(k + '=' + encodeURIComponent(v));
    });
    return parts.join('&');
  }

  /* ------------------------ the button on the catalogue ---------------- */

  function drawButton() {
    const slot = document.getElementById('watch-save');
    if (!slot) return;
    const f = (window.DARAK_PROPS && DARAK_PROPS.state()) || {};
    const already = read().some(function (w) { return JSON.stringify(w.f) === JSON.stringify(clean(f)); });
    slot.innerHTML =
      '<button class="btn btn--sm btn--ghost" type="button" data-watch-add' + (already ? ' disabled' : '') + '>' +
        DARAK.icon('star') + '<span>' + DARAK.esc(I18N.t(already ? 'watch_saved' : 'watch_save')) + '</span>' +
      '</button>';
    DARAK.hydrateIcons(slot);
  }

  function clean(f) {
    const o = {};
    Object.keys(f || {}).forEach(function (k) {
      const v = f[k];
      if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) return;
      o[k] = v;
    });
    return o;
  }

  /* ------------------------------- wiring ------------------------------ */

  let started = false;
  function init() {
    if (started) return;
    started = true;

    document.addEventListener('click', function (ev) {
      const add_ = ev.target.closest && ev.target.closest('[data-watch-add]');
      if (add_) {
        ev.preventDefault();
        const f = (window.DARAK_PROPS && DARAK_PROPS.state()) || {};
        const w = add(f);
        drawButton();
        DARAK.toast(I18N.t(w ? 'watch_added' : 'watch_dupe'));
        return;
      }
      const del = ev.target.closest && ev.target.closest('[data-watch-del]');
      if (del) { ev.preventDefault(); remove(del.getAttribute('data-watch-del')); draw(); return; }

      const seen = ev.target.closest && ev.target.closest('[data-watch-seen]');
      if (seen) markSeen(seen.getAttribute('data-watch-seen'));   // then the link follows
    });

    document.addEventListener('darak:filters', drawButton);
    document.addEventListener('darak:lang', function () { draw(); drawButton(); });
    draw();
    drawButton();
  }

  return {
    list: list, add: add, remove: remove, fresh: fresh, freshTotal: freshTotal,
    describe: describe, draw: draw, query: query, init: init
  };
})();

if (window.DARAK && DARAK.boot) DARAK.boot(function () { DARAK_WATCH.init(); });
else document.addEventListener('DOMContentLoaded', function () { DARAK_WATCH.init(); });
