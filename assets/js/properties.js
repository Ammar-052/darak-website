/* =============================================================================
   DARAK — PROPERTIES PAGE
   =============================================================================
   Filters ⇄ URL ⇄ results. Every filter is reflected in the address bar, so a
   filtered view can be copied, bookmarked or sent to a client on WhatsApp.

   The matching rules live in ui.js (see the long comment above `matches`).
   This file is only the controls: it must never decide what counts as a match,
   or the number on a map tile and the number of cards below it can drift apart.
   Everything on screen — the result count, the zone counts, the type counts —
   comes from DARAK.matches, through DARAK.search / DARAK.countIf.
   ========================================================================== */
(function () {
  const $  = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  /* Plain single-value fields that map straight onto a form control. */
  const TEXT_FIELDS = ['code', 'city', 'floor', 'finishing', 'model', 'cluster',
                       'max_down', 'min_years'];
  /* Yes or nothing: a garden of its own, an old booking. */
  const FLAGS = ['garden', 'booked', 'ready'];
  /* Fields that hold a list, stored in the URL comma-separated. */
  /* `words` comes from the spoken/typed search in ask.js. It is a list like
     the others so it survives the URL, but it has no form control of its
     own -- ask.js draws and clears it. */
  const LIST_FIELDS = ['zones', 'type', 'amenities', 'words',
                       'view', 'aspect', 'furnished'];

  /* The three fields Darak began recording in December 2026. One value
     on a unit, several tickable in the filter. Handled together because
     they behave identically -- only their lookup differs. */
  const PICKS = [
    { field: 'view',      list: 'views'       },
    { field: 'aspect',    list: 'aspects'     },
    { field: 'furnished', list: 'furnishings' }
  ];
  /* Numeric range fields. */
  const RANGE_FIELDS = ['price_min', 'price_max', 'area_min', 'area_max'];
  /* Single-choice chip fields. */
  const CHIP_FIELDS  = ['purpose', 'beds', 'baths'];

  const DEFAULT_GROUP = 'sale';
  const RESIDENTIAL = ['apartment', 'duplex', 'penthouse', 'villa', 'twinhouse', 'ivilla', 'chalet'];

  let state = {};
  let sort = 'new';
  let view = 'grid';
  let page = 1;

  /* ======================================================================
     URL ⇄ state
  ====================================================================== */
  function readUrl() {
    const q = DARAK.params();
    state = {};
    TEXT_FIELDS.concat(CHIP_FIELDS, RANGE_FIELDS).forEach(k => {
      if (q.get(k)) state[k] = q.get(k);
    });
    LIST_FIELDS.forEach(k => {
      const v = q.get(k);
      if (v) state[k] = v.split(',').map(s => s.trim()).filter(Boolean);
    });
    /* The menus say "phase", this page says "zones". Unread, every group chosen
       in the Madinaty menu showed all of Madinaty. Privado is one of the groups,
       also when an old link calls it a city. */
    const group = (q.get('phase') || '').split(',').map(s => s.trim()).filter(Boolean);
    if (state.city === 'privado') { group.push('PRIVADO'); state.city = 'madinaty'; }
    if (group.length) state.zones = [...new Set((state.zones || []).concat(group))];
    FLAGS.forEach(k => { if (q.get(k)) state[k] = '1'; });
    if (q.get('featured')) state.featured = '1';
    if (q.get('deal')) state.deal = '1';
    if (q.get('sure')) state.sure = '1';
    if (q.get('fresh')) state.fresh = '1';

    state.group = q.get('group') === 'rent' ? 'rent' : DEFAULT_GROUP;
    // A specific purpose implies its group; keep the two consistent.
    if (state.purpose) {
      const g = DARAK.lk.purpose(state.purpose);
      if (g && g.group) state.group = g.group;
    }

    // Drop zone ids the map cannot show, so a hand-edited URL can't leave a
    // filter active that the user has no way to see or clear.
    if (state.zones) {
      const ok = DARAK_ZONES.filterable();
      state.zones = state.zones.filter(z => ok.indexOf(z) > -1);
      if (!state.zones.length) delete state.zones;
    }

    sort = q.get('sort') || 'new';
    page = Math.max(1, parseInt(q.get('page') || '1', 10));
    /* Cards or rows. This used to be ?view= too, the same name as the filter
       for what a window looks out on -- so reloading a page in rows asked for
       units with a view called "list" and found none. Old links still work. */
    if (state.view) {
      state.view = state.view.filter(v => v !== 'list');
      if (!state.view.length) delete state.view;
    }
    view = (q.get('layout') || q.get('view')) === 'list' ? 'list' : 'grid';
  }

  function writeUrl(replace) {
    const o = {};
    Object.keys(state).forEach(k => {
      const v = state[k];
      if (v === undefined || v === null || v === '') return;
      o[k] = Array.isArray(v) ? v.join(',') : v;
    });
    if (o.group === DEFAULT_GROUP) delete o.group;   // keep the common URL short
    if (sort !== 'new') o.sort = sort;
    if (page > 1) o.page = page;
    if (view !== 'grid') o.layout = view;
    DARAK.setParams(o, replace !== false);
  }

  /* Helpers for list fields. */
  function has(field, value) { return (state[field] || []).indexOf(value) > -1; }
  function toggleIn(field, value) {
    const list = (state[field] || []).slice();
    const i = list.indexOf(value);
    if (i > -1) list.splice(i, 1); else list.push(value);
    if (list.length) state[field] = list; else delete state[field];
  }

  /* ======================================================================
     Price axis — the one thing that must never be ambiguous
  ====================================================================== */
  function isRent() { return state.group === 'rent'; }

  function priceTitle() {
    return isRent()
      ? { ar: 'الإيجار الشهري (ج.م)', en: 'Monthly rent (EGP)' }
      : { ar: 'السعر الإجمالي (ج.م)', en: 'Total price (EGP)' };
  }

  /* Slider bounds come from the inventory on the CURRENT AXIS only, so the
     control keeps still while you change other filters. Rounded outward to a
     round step so the handles land on sensible numbers. */
  function priceStep(hi) {
    if (isRent()) return hi > 80000 ? 2500 : 1000;
    return hi > 20000000 ? 500000 : 100000;
  }

  function bounds(kind) {
    if (kind === 'area') {
      const b = DARAK.areaBounds({ group: state.group }) || { min: 0, max: 500 };
      const step = 10;
      return {
        lo: Math.max(0, Math.floor(b.min / step) * step),
        hi: Math.ceil(b.max / step) * step,
        step: step, raw: b
      };
    }
    const b = DARAK.priceBounds({ group: state.group });
    if (!b) return { lo: 0, hi: isRent() ? 100000 : 10000000, step: isRent() ? 1000 : 100000, raw: null };
    const step = priceStep(b.max);
    return {
      lo: Math.max(0, Math.floor(b.min / step) * step),
      hi: Math.ceil(b.max / step) * step,
      step: step, raw: b
    };
  }

  /* "Currently listed: 5.4M – 62M EGP". The slider's own end stops are rounded
     to a tidy step, so they are not the real spread; this line is, and it
     answers "what have you actually got?" before anyone drags anything. */
  function rangeHint(kind, b) {
    if (!b.raw) return '';
    const lbl = I18N.lang === 'ar' ? 'المعروض حاليًا:' : 'Currently listed:';
    const txt = kind === 'area'
      ? I18N.num(b.raw.min) + ' – ' + I18N.num(b.raw.max) + ' ' + (I18N.lang === 'ar' ? 'م²' : 'm²')
      : I18N.money(b.raw.min, { short: true, bare: true }) + ' – ' + I18N.money(b.raw.max, { short: true });
    return '<p class="range__hint u-small u-muted">' + lbl + ' ' + DARAK.esc(txt) + '</p>';
  }

  const PRESETS = {
    sale: [
      { max: 2000000 },
      { min: 2000000,  max: 5000000 },
      { min: 5000000,  max: 10000000 },
      { min: 10000000, max: 20000000 },
      { min: 20000000 }
    ],
    rent: [
      { max: 20000 },
      { max: 25000 },
      { max: 35000 },
      { min: 35000, max: 50000 },
      { min: 50000 }
    ]
  };

  function presetLabel(p) {
    const m = v => I18N.money(v, { short: true, bare: true });
    if (p.min === undefined) return (I18N.lang === 'ar' ? 'أقل من ' : 'Under ') + m(p.max);
    if (p.max === undefined) return (I18N.lang === 'ar' ? 'أكثر من ' : 'Over ')  + m(p.min);
    return m(p.min) + ' – ' + m(p.max);
  }

  /* ======================================================================
     Build the controls
  ====================================================================== */
  function buildSelects() {
    const D = DARAK.data();
    DARAK.fillSelect($('[name="city"]'),      D.cities,     I18N.t('all_cities'));
  }

  /* The floor, the finishing and the model, each with how many units answer
     it, and nothing on the list that would find none. The models are the ones
     our own adverts name, not a list somebody wrote once. */
  function buildCounted() {
    const D = DARAK.data();
    const names = {};
    (D.properties || []).forEach(p => { if (p.model) names[p.model] = 1; });
    const models = Object.keys(names).sort((a, b) => (/^\d/.test(b) - /^\d/.test(a)) || (parseInt(a, 10) - parseInt(b, 10)) || a.localeCompare(b)).map(m => ({ id: m, ar: m, en: m }));
    const typ = (D.floors || []).filter(x => x.id === 'typ');
    [['floor', typ.concat((D.floors || []).filter(x => x.id !== 'typ')), I18N.t('any')], ['finishing', D.finishings, I18N.t('any')], ['model', models, I18N.t('all_models')]].forEach(x => {
      const el = $('[name="' + x[0] + '"]'); if (!el) return;
      const base = Object.assign({}, state); delete base[x[0]];
      el.innerHTML = '<option value="">' + DARAK.esc(x[2]) + '</option>' + x[1].map(o => {
        const n = DARAK.countIf(base, x[0], o.id);
        return n || state[x[0]] === o.id ? '<option value="' + DARAK.esc(o.id) + '">' + DARAK.esc(I18N.pick(o)) + ' (' + I18N.num(n) + ')</option>' : '';
      }).join('');
    });
    FLAGS.forEach(k => {
      const n = $('[data-flag-n="' + k + '"]'), base = Object.assign({}, state); delete base[k];
      if (n) n.textContent = I18N.num(DARAK.countIf(base, k, '1'));
    });
  }

  /* Madinaty is sold by the size: people write "116" or "140 metres" and mean
     exactly that flat. The sizes there are most of, each a press away; a
     couple of metres either way is the same flat measured by somebody else. */
  const SIZE_SLACK = 2;
  function buildSizes() {
    const host = $('[data-sizes]'); if (!host) return;
    const base = Object.assign({}, state); delete base.area_min; delete base.area_max;
    const set = a => ({ area_min: String(a - SIZE_SLACK), area_max: String(a + SIZE_SLACK) }), tally = {};
    DARAK.search(base).forEach(p => { if (p.type === 'apartment' && p.area) tally[p.area] = (tally[p.area] || 0) + 1; });
    const taken = [];
    Object.keys(tally).map(Number).sort((a, b) => tally[b] - tally[a]).forEach(a => { if (taken.length < 8 && !taken.some(b => Math.abs(a - b) <= SIZE_SLACK * 2)) taken.push(a); });
    host.innerHTML = taken.sort((a, b) => a - b).map(a => {
      const s = set(a), on = state.area_min === s.area_min && state.area_max === s.area_max;
      return '<button class="chip chip--preset" type="button" data-size="' + a + '" aria-pressed="' + on + '">' + I18N.num(a) + (I18N.lang === 'ar' ? ' م²' : ' m²') +
        '<span class="chip__n">' + I18N.num(count(Object.assign({}, base, s))) + '</span></button>';
    }).join('');
    host.hidden = !taken.length;
  }

  function buildGroupTabs() {
    const host = $('[data-group-tabs]');
    if (!host) return;
    const tabs = [
      { id: 'sale', ar: 'للبيع',   en: 'Buy' },
      { id: 'rent', ar: 'للإيجار', en: 'Rent' }
    ];
    host.innerHTML = tabs.map(t =>
      '<button type="button" class="segmented__btn" role="tab" data-group="' + t.id + '"' +
      ' aria-selected="' + (state.group === t.id ? 'true' : 'false') + '">' +
      DARAK.esc(I18N.pick(t)) + '</button>').join('');
  }

  function buildChips() {
    const box = sel => $('[data-chips="' + sel + '"]');

    /* Purpose: only the sub-types belonging to the chosen group. */
    const purposes = DARAK.data().purposes.filter(p => p.group === state.group);
    const pBase = Object.assign({}, state); delete pBase.purpose;
    box('purpose').innerHTML = purposes.map(p => {
      const n = DARAK.countIf(pBase, 'purpose', p.id);
      return '<button class="chip" type="button" data-field="purpose" data-value="' + p.id + '"' +
             (n === 0 && state.purpose !== p.id ? ' disabled' : '') + '>' +
             DARAK.esc(I18N.pick(p)) +
             '<span class="chip__n">' + I18N.num(n) + '</span></button>';
    }).join('');

    /* Type: multi-select, with a live count on each, in the four families.

       Fourteen types in one wrapped row made the commonest filter on the
       site the hardest to read: "office" sat between "chalet" and
       "clinic" as though a person weighing a flat against a villa might
       also be weighing a clinic. Wael asked for families, and a family
       here is not a label but a control -- pressing "Residential" takes
       all of it, which is what somebody who says "I want residential"
       means. A family with nothing in it is not drawn, so the filter
       never offers a door onto an empty room. */
    const tBase = Object.assign({}, state); delete tBase.type;
    const D = DARAK.data();
    const countType = t => DARAK.countIf(tBase, 'type', [t.id]);

    const fams = (D.families || []).map(fam => {
      const kids = D.types.filter(t => t.family === fam.id);
      return { fam: fam, kids: kids, n: kids.reduce((a, t) => a + countType(t), 0) };
    }).filter(g => g.kids.length && (g.n > 0 || g.kids.some(t => has('type', t.id))));

    /* A type whose family is not declared at all still has to show up, or
       adding one to data.js without a family would silently delete it
       from the filter. An orphan is a type with no family in the lookup
       -- NOT one whose family was just dropped for being empty, which is
       a different thing and was briefly rendering a bare "Land 0" under
       the four families. */
    const famIds = {};
    (D.families || []).forEach(f => { famIds[f.id] = true; });
    const orphans = D.types.filter(t => !t.family || !famIds[t.family]);
    if (orphans.length) fams.push({ fam: null, kids: orphans,
                                    n: orphans.reduce((a, t) => a + countType(t), 0) });

    const typeChip = t => {
      const n = countType(t);
      return '<button class="chip" type="button" data-list="type" data-value="' + t.id + '"' +
             (n === 0 && !has('type', t.id) ? ' disabled' : '') + '>' +
             DARAK.esc(I18N.pick(t)) +
             '<span class="chip__n">' + I18N.num(n) + '</span></button>';
    };

    box('type').innerHTML = fams.map(g => {
      const head = g.fam
        ? '<button class="chip chip--fam" type="button" data-family="' + g.fam.id + '">' +
            (g.fam.icon ? DARAK.icon(g.fam.icon) : '') +
            DARAK.esc(I18N.pick(g.fam)) +
            '<span class="chip__n">' + I18N.num(g.n) + '</span></button>'
        : '';
      return '<div class="tfam">' + head +
             '<div class="chips chips--wrap tfam__kids">' +
               g.kids.map(typeChip).join('') +
             '</div></div>';
    }).join('');

    /* Bedrooms / bathrooms: EXACT values, top chip means "or more". */
    ['beds', 'baths'].forEach(f => {
      const b = Object.assign({}, state); delete b[f];
      box(f).innerHTML = [1, 2, 3, 4, DARAK.BEDS_PLUS].map(n => {
        const c = DARAK.countIf(b, f, String(n));
        return '<button class="chip" type="button" data-field="' + f + '" data-value="' + n + '"' +
               (c === 0 && String(state[f]) !== String(n) ? ' disabled' : '') + '>' +
               I18N.num(n) + (n === DARAK.BEDS_PLUS ? '+' : '') +
               '<span class="chip__n">' + I18N.num(c) + '</span></button>';
      }).join('');
    });

    const am = $('[data-amenity-checks]');
    if (am) am.innerHTML = DARAK.data().amenities.map(a =>
      '<label class="check"><input type="checkbox" data-amenity="' + a.id + '">' +
      '<span>' + DARAK.esc(I18N.pick(a)) + '</span></label>').join('');

    buildPicks();
  }

  /* Each option carries how many units answer it, and under the list a line
     saying how many said nothing at all. Without that line a buyer reads a
     short result list as "there are only four north-facing flats", when the
     truth is that four of them were written down. */
  function buildPicks() {
    const all = DARAK.data().properties || [];
    PICKS.forEach(spec => {
      const host = $('[data-pick-checks="' + spec.field + '"]');
      if (!host) return;
      const rows = DARAK.data()[spec.list] || [];
      host.innerHTML = rows.map(r => {
        const n = all.filter(u => u[spec.field] === r.id).length;
        return '<label class="check' + (n === 0 ? ' check--none' : '') + '">' +
          '<input type="checkbox" data-pick="' + spec.field + '" data-value="' + r.id + '"' +
          (n === 0 ? ' disabled' : '') + '>' +
          '<span>' + DARAK.esc(I18N.pick(r)) +
          ' <span class="check__n">' + I18N.num(n) + '</span></span></label>';
      }).join('');

      const note = $('[data-pick-note="' + spec.field + '"]');
      if (note) {
        const said = all.filter(u => !!u[spec.field]).length;
        const quiet = all.length - said;
        const t = {
          ar: 'هذه المعلومة مكتوبة في ' + I18N.num(said) + ' وحدة من ' + I18N.num(all.length) + '. ' +
              'الباقي (' + I18N.num(quiet) + ') لم يذكرها، وهذا لا يعني أنها غير موجودة. ' +
              'إن كانت تهمك فاسأل المستشار.',
          en: I18N.num(said) + ' of ' + I18N.num(all.length) + ' units record this. ' +
              'The other ' + I18N.num(quiet) + ' did not say — which is not a no, ' +
              'it means nobody wrote it down. If it matters to you, ask a consultant.'
        };
        note.setAttribute('data-ar', t.ar);
        note.setAttribute('data-en', t.en);
        note.textContent = I18N.pick(t);
      }
    });
  }

  function buildPresets() {
    const host = $('[data-presets="price"]');
    if (!host) return;
    host.innerHTML = PRESETS[state.group].map((p, i) => {
      const on = String(state.price_min || '') === String(p.min === undefined ? '' : p.min) &&
                 String(state.price_max || '') === String(p.max === undefined ? '' : p.max);
      return '<button class="chip chip--preset" type="button" data-preset="' + i + '"' +
             ' aria-pressed="' + (on ? 'true' : 'false') + '">' +
             DARAK.esc(presetLabel(p)) + '</button>';
    }).join('');
  }

  /* ---------------------------- range control --------------------------
     Two number boxes plus two overlapping sliders. Each knob lies over its
     own box: in Arabic "from" is on the right.
  --------------------------------------------------------------------- */
  /* The knob goes from one round number to the next: 5, 5.5, 6 ... 10, 11, 12
     ... 100 million. In plain proportion one 180-million villa took the whole
     line, and the flats, 3 to 20 million, were squeezed into 20 pixels of it. */
  const ROUND = [1, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.8, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 9];
  function stops(b) {
    if (b.stops) return b.stops;
    const out = [b.lo];
    for (let ten = Math.pow(10, Math.floor(Math.log10(Math.max(1, b.lo || b.hi / 100)))); ten < b.hi; ten *= 10) {
      ROUND.forEach(r => { const v = Math.round(r * ten); if (v > b.lo && v < b.hi) out.push(v); });
    }
    return (b.stops = out.concat(b.hi));
  }
  function stopOf(v, b) {
    const L = stops(b); let i = 0;
    L.forEach((x, k) => { if (Math.abs(x - v) < Math.abs(L[i] - v)) i = k; });
    return i;
  }
  function pct(v, b) { return b.hi === b.lo ? 0 : 100 * stopOf(v, b) / (stops(b).length - 1); }
  const spoken = (kind, v) => kind === 'area' ? I18N.num(v) + (I18N.lang === 'ar' ? ' متر مربع' : ' square metres') : I18N.money(v, { short: true });

  function buildRange(kind) {
    const host = $('[data-range="' + kind + '"]');
    if (!host) return;
    const b = bounds(kind);
    const minKey = kind + '_min', maxKey = kind + '_max';
    const lo = state[minKey] !== undefined && state[minKey] !== '' ? Number(state[minKey]) : b.lo;
    const hi = state[maxKey] !== undefined && state[maxKey] !== '' ? Number(state[maxKey]) : b.hi;
    const unit = kind === 'area'
      ? (I18N.lang === 'ar' ? 'م²' : 'm²')
      : (I18N.lang === 'ar' ? 'ج.م' : 'EGP');
    const fromLbl = I18N.lang === 'ar' ? 'من' : 'From';
    const toLbl   = I18N.lang === 'ar' ? 'إلى' : 'To';

    host.innerHTML =
      '<div class="range">' +
        '<div class="range__slider' + (pct(lo, b) > 50 ? ' is-high' : '') + '" style="--lo:' + pct(lo, b) + '%;--hi:' + pct(hi, b) + '%">' +
          '<span class="range__track"></span><span class="range__fill"></span>' +
          '<input type="range" data-s="min" min="0" max="' + (stops(b).length - 1) + '" step="1" value="' + stopOf(lo, b) + '" aria-valuetext="' + DARAK.esc(spoken(kind, lo)) + '"' +
            ' aria-label="' + (I18N.lang === 'ar' ? 'الحد الأدنى' : 'Minimum') + '">' +
          '<input type="range" data-s="max" min="0" max="' + (stops(b).length - 1) + '" step="1" value="' + stopOf(hi, b) + '" aria-valuetext="' + DARAK.esc(spoken(kind, hi)) + '"' +
            ' aria-label="' + (I18N.lang === 'ar' ? 'الحد الأقصى' : 'Maximum') + '">' +
        '</div>' +
        '<div class="range__inputs">' +
          '<label class="range__box"><span>' + fromLbl + '</span>' +
            '<input class="input" type="number" data-r="min" inputmode="numeric" min="' + b.lo + '" max="' + b.hi + '"' +
            ' step="' + b.step + '" value="' + (state[minKey] || '') + '" placeholder="' + b.lo + '"></label>' +
          '<label class="range__box"><span>' + toLbl + '</span>' +
            '<input class="input" type="number" data-r="max" inputmode="numeric" min="' + b.lo + '" max="' + b.hi + '"' +
            ' step="' + b.step + '" value="' + (state[maxKey] || '') + '" placeholder="' + b.hi + '"></label>' +
          '<span class="range__unit">' + unit + '</span>' +
        '</div>' +
        rangeHint(kind, b) +
      '</div>';
  }

  /* The slider while a hand is on it. It is only moved here, never drawn
     again: a knob that is replaced under the mouse is a knob let go, and the
     price could be pulled four pixels at a time. `not` is the box somebody
     is typing in, which is theirs until they leave it. */
  function followRange(kind, not) {
    const host = $('[data-range="' + kind + '"]'); if (!host) return;
    const b = bounds(kind);
    const v = w => { const x = state[kind + '_' + w]; return x !== undefined && x !== '' ? Number(x) : (w === 'min' ? b.lo : b.hi); };
    const s = $('.range__slider', host); if (!s) return;
    s.style.setProperty('--lo', pct(v('min'), b) + '%');
    s.style.setProperty('--hi', pct(v('max'), b) + '%');
    s.classList.toggle('is-high', pct(v('min'), b) > 50);     // both knobs at the far end: the lower one lies on top
    ['min', 'max'].forEach(w => {
      const k = $('[data-s="' + w + '"]', host), n = $('[data-r="' + w + '"]', host);
      if (k) { if (Number(k.value) !== stopOf(v(w), b)) k.value = stopOf(v(w), b); k.setAttribute('aria-valuetext', spoken(kind, v(w))); }
      if (n && n !== not) n.value = state[kind + '_' + w] || '';
    });
  }

  /* "5" in a price box means five million, not five pounds. */
  function meant(kind, raw) {
    const n = Number(raw);
    if (kind !== 'price' || !n || n >= 1000) return raw;
    return String(n * (state.group === 'rent' ? 1000 : 1000000));
  }

  /* ------------------------------ zone map ---------------------------- */
  function buildMap() {
    const host = $('[data-zone-map]');
    if (!host) return;
    // The map is Madinaty's. Hide it when another city is selected.
    const show = !state.city || state.city === 'madinaty';
    host.hidden = !show;
    if (!show) return;

    const base = Object.assign({}, state); delete base.zones;
    const counts = {};
    DARAK_ZONES.filterable().forEach(z => { counts[z] = DARAK.countIf(base, 'zones', [z]); });

    DARAK_ZONES.render(host, {
      counts: counts,
      selected: state.zones || [],
      onToggle: z => { toggleIn('zones', z); rebuild(); update(); }
    });
  }

  /* ======================================================================
     state → form
  ====================================================================== */
  function syncForm() {
    TEXT_FIELDS.forEach(k => {
      const el = $('[name="' + k + '"]');
      if (el) el.value = state[k] || '';
    });
    $$('.chip[data-field]').forEach(c => {
      const f = c.getAttribute('data-field'), v = c.getAttribute('data-value');
      c.setAttribute('aria-pressed', String(String(state[f]) === v));
    });
    $$('.chip[data-list]').forEach(c => {
      const f = c.getAttribute('data-list'), v = c.getAttribute('data-value');
      c.setAttribute('aria-pressed', String(has(f, v)));
    });
    /* A family reads as chosen only when all of it is. Part of a family
       is a third state, and saying "pressed" for it would be a lie the
       next click then contradicts. */
    $$('.chip[data-family]').forEach(c => {
      const kids = DARAK.data().types
        .filter(t => t.family === c.getAttribute('data-family'))
        .map(t => t.id);
      const on = kids.filter(id => has('type', id)).length;
      c.setAttribute('aria-pressed', String(kids.length > 0 && on === kids.length));
      c.setAttribute('data-some', String(on > 0 && on < kids.length));
    });
    $$('[data-group]').forEach(b =>
      b.setAttribute('aria-selected', String(b.getAttribute('data-group') === state.group)));
    $$('[data-amenity]').forEach(cb => {
      cb.checked = has('amenities', cb.getAttribute('data-amenity'));
    });
    $$('[data-flag]').forEach(cb => { cb.checked = !!state[cb.getAttribute('data-flag')]; });
    $$('[data-pick]').forEach(cb => {
      cb.checked = has(cb.getAttribute('data-pick'), cb.getAttribute('data-value'));
    });

    const pt = $('[data-price-title]');
    if (pt) {
      // I18N.applyToTree caches the first Arabic it sees in data-ar and
      // restores from it, so setting textContent alone would be undone on
      // the next pass. Update BOTH stores, then the visible text.
      const t = priceTitle();
      pt.setAttribute('data-ar', t.ar);
      pt.setAttribute('data-en', t.en);
      pt.textContent = I18N.pick(t);
    }

    const bedsGroup = $('[data-beds-group]');
    if (bedsGroup) {
      // Bedrooms mean nothing for shops, offices, clinics or land.
      const picked = state.type || [];
      const anyResidential = !picked.length || picked.some(t => RESIDENTIAL.indexOf(t) > -1);
      bedsGroup.hidden = !anyResidential;
      if (!anyResidential) { delete state.beds; delete state.baths; }
    }

    $('#sort').value = sort;
    $$('[data-view]').forEach(b => b.setAttribute('aria-pressed', String(b.getAttribute('data-view') === view)));
  }

  function readForm() {
    TEXT_FIELDS.forEach(k => {
      const el = $('[name="' + k + '"]');
      if (!el) return;
      const v = String(el.value || '').trim();
      if (v) state[k] = v; else delete state[k];
    });
    $$('[data-flag]').forEach(cb => { const k = cb.getAttribute('data-flag'); if (cb.checked) state[k] = '1'; else delete state[k]; });
    const am = $$('[data-amenity]').filter(cb => cb.checked).map(cb => cb.getAttribute('data-amenity'));
    if (am.length) state.amenities = am; else delete state.amenities;
    PICKS.forEach(spec => {
      const on = $$('[data-pick="' + spec.field + '"]')
        .filter(cb => cb.checked).map(cb => cb.getAttribute('data-value'));
      if (on.length) state[spec.field] = on; else delete state[spec.field];
    });
  }

  /* Re-render every control whose options depend on the state. */
  function rebuild() {
    buildGroupTabs();
    buildChips();
    buildPresets();
    buildRange('price');
    buildRange('area');
    buildSizes();
    buildCounted();
    buildMap();
    syncForm();
    if (I18N.applyToTree) I18N.applyToTree($('#filters'));
  }

  /* ======================================================================
     Heading, active chips, results
  ====================================================================== */
  function heading(results) {
    const D = DARAK.data();
    const bits = [];
    const types = state.type || [];
    if (types.length === 1) bits.push(DARAK.typeLabel(types[0], true));
    else bits.push(I18N.lang === 'ar' ? 'عقارات' : 'Properties');

    if (state.purpose) {
      let lab = DARAK.label(D.purposes, state.purpose);
      if (I18N.lang === 'en') lab = lab.charAt(0).toLowerCase() + lab.slice(1);
      bits.push(lab);
    } else {
      bits.push(state.group === 'rent'
        ? (I18N.lang === 'ar' ? 'للإيجار' : 'for rent')
        : (I18N.lang === 'ar' ? 'للبيع' : 'for sale'));
    }

    const zones = state.zones || [];
    if (zones.length === 1)    bits.push((I18N.lang === 'ar' ? 'في ' : 'in ') + DARAK.label(D.phases, zones[0]));
    else if (zones.length > 1) bits.push(I18N.lang === 'ar'
                                  ? ('في ' + I18N.num(zones.length) + ' مناطق')
                                  : ('in ' + zones.length + ' areas'));
    else if (state.city)       bits.push((I18N.lang === 'ar' ? 'في ' : 'in ') + DARAK.label(D.cities, state.city));

    const h = $('#page-title');
    if (h) h.textContent = bits.filter(Boolean).join(' ');

    const sub = $('#page-sub');
    if (sub) {
      sub.textContent = I18N.lang === 'ar'
        ? (I18N.num(results.length) + ' وحدة مطابقة من إجمالي ' + I18N.num(D.properties.length) + ' وحدة مسجّلة لدينا.')
        : (results.length + ' matching of ' + D.properties.length + ' units on our books.');
    }
    document.title = (h ? h.textContent : 'Properties') + ' | ' + (I18N.lang === 'ar' ? 'دارك' : 'Darak');
  }

  function renderActive() {
    const D = DARAK.data();
    const box = $('#active-chips');
    const out = [];
    const add = (field, text) => out.push(
      '<span class="activechip">' + DARAK.esc(text) +
      '<button type="button" data-drop="' + field + '" aria-label="' + (I18N.lang === 'ar' ? 'إزالة' : 'Remove') + '">✕</button></span>');
    const addItem = (field, value, text) => out.push(
      '<span class="activechip">' + DARAK.esc(text) +
      '<button type="button" data-drop-item="' + field + '" data-value="' + DARAK.esc(value) + '" aria-label="' + (I18N.lang === 'ar' ? 'إزالة' : 'Remove') + '">✕</button></span>');

    const money = v => I18N.money(v, { short: true });
    const unit  = I18N.lang === 'ar' ? 'م²' : 'm²';
    const plus  = v => I18N.num(v) + (Number(v) >= DARAK.BEDS_PLUS ? '+' : '');

    if (state.code)      add('code', I18N.t('code') + ' ' + state.code);
    if (state.purpose)   add('purpose', DARAK.label(D.purposes, state.purpose));
    if (state.city)      add('city', DARAK.label(D.cities, state.city));
    (state.zones || []).forEach(z => addItem('zones', z, DARAK.label(D.phases, z)));
    /* A whole family chosen is ONE chip, not eight. Pressing "Residential"
       is a single decision, and spelling it back as eight removable chips
       makes the summary longer than the thing it summarises -- and invites
       the visitor to pick the eight apart one at a time, which is not what
       they asked for. A family only PARTLY chosen still lists its types,
       because there the individual types really are the choice. */
    const chosenTypes = state.type || [];
    const inAFamily = {};
    (D.families || []).forEach(fam => {
      const kids = D.types.filter(t => t.family === fam.id).map(t => t.id);
      if (!kids.length || !kids.every(id => chosenTypes.indexOf(id) !== -1)) return;
      kids.forEach(id => { inAFamily[id] = true; });
      out.push('<span class="activechip">' + DARAK.esc(I18N.pick(fam)) +
        '<button type="button" data-drop-family="' + DARAK.esc(fam.id) +
        '" aria-label="' + (I18N.lang === 'ar' ? 'إزالة' : 'Remove') + '">✕</button></span>');
    });
    chosenTypes.forEach(t => {
      if (!inAFamily[t]) addItem('type', t, DARAK.typeLabel(t));
    });
    if (state.beds)      add('beds',  plus(state.beds)  + ' ' + I18N.t('bedrooms'));
    if (state.baths)     add('baths', plus(state.baths) + ' ' + I18N.t('bathrooms'));

    if (state.price_min || state.price_max) {
      const what = isRent()
        ? (I18N.lang === 'ar' ? 'إيجار' : 'Rent')
        : (I18N.lang === 'ar' ? 'سعر'   : 'Price');
      let txt;
      if (state.price_min && state.price_max) txt = what + ' ' + money(state.price_min) + ' – ' + money(state.price_max);
      else if (state.price_max)               txt = what + ' ≤ ' + money(state.price_max);
      else                                    txt = what + ' ≥ ' + money(state.price_min);
      out.push('<span class="activechip">' + DARAK.esc(txt) +
        '<button type="button" data-drop="price" aria-label="' + (I18N.lang === 'ar' ? 'إزالة' : 'Remove') + '">✕</button></span>');
    }
    if (state.area_min || state.area_max) {
      const what = I18N.lang === 'ar' ? 'المساحة' : 'Area';
      let txt;
      if (state.area_min && state.area_max) txt = what + ' ' + I18N.num(state.area_min) + ' – ' + I18N.num(state.area_max) + ' ' + unit;
      else if (state.area_max)              txt = what + ' ≤ ' + I18N.num(state.area_max) + ' ' + unit;
      else                                  txt = what + ' ≥ ' + I18N.num(state.area_min) + ' ' + unit;
      out.push('<span class="activechip">' + DARAK.esc(txt) +
        '<button type="button" data-drop="area" aria-label="' + (I18N.lang === 'ar' ? 'إزالة' : 'Remove') + '">✕</button></span>');
    }

    if (state.model)     add('model', I18N.t('model') + ' ' + state.model);
    if (state.floor)     add('floor', I18N.t('floor') + ': ' + DARAK.label(D.floors, state.floor));
    if (state.finishing) add('finishing', DARAK.label(D.finishings, state.finishing));
    if (state.cluster)   add('cluster', (I18N.lang === 'ar' ? 'المجموعة رقم ' : 'Group no. ') + state.cluster);
    if (state.garden)    add('garden', I18N.lang === 'ar' ? 'أرضي بحديقة خاصة' : 'Ground floor with its own garden');
    if (state.ready)     add('ready', I18N.lang === 'ar' ? 'جاهزة للاستلام' : 'Ready now');
    if (state.booked)    add('booked', I18N.lang === 'ar' ? 'حجز قديم' : 'An old booking');
    if (state.max_down)  add('max_down', I18N.t('max_down') + ' ' + money(state.max_down));
    if (state.min_years) add('min_years', I18N.num(state.min_years) + '+ ' + (I18N.lang === 'ar' ? 'سنوات' : 'years'));
    if (state.featured)  add('featured', I18N.lang === 'ar' ? 'المدفوعة فقط' : 'Paid adverts only');
    if (state.deal)      add('deal', I18N.lang === 'ar' ? 'أقل من المشابه' : 'Below similar units');
    if (state.sure)      add('sure', I18N.lang === 'ar' ? 'معروضة حاليًا' : 'Currently advertised');
    if (state.fresh)     add('fresh', I18N.lang === 'ar' ? 'آخر 30 يوم' : 'Last 30 days');
    (state.amenities || []).forEach(a => addItem('amenities', a, DARAK.label(D.amenities, a)));
    PICKS.forEach(spec => (state[spec.field] || []).forEach(v =>
      addItem(spec.field, v, DARAK.label(D[spec.list], v))));

    const n = out.length;
    if (n > 1) out.push('<button type="button" class="activechip activechip--all" data-drop-all>' +
      (I18N.lang === 'ar' ? 'مسح الكل' : 'Clear all') + '</button>');
    box.innerHTML = out.join('');
    box.hidden = !n;

    // nothing chosen: nothing to clear
    ['#f-clear', '#f-clear2'].forEach(id => { const b = $(id); if (b) b.hidden = !n; });
    const badge = $('#f-n');
    if (badge) { badge.hidden = !n; badge.textContent = n ? I18N.num(n) : ''; }
  }

  /* ======================================================================
     Quick filters, and the one change that would help

     Both are answers to the same question -- "what do I press now?" -- and
     both keep the promise the rest of the page makes: the number on the
     button is the number of units you get by pressing it.
  ====================================================================== */
  const T = (ar, en) => (I18N.lang === 'ar' ? ar : en);
  const count = f => DARAK.search(f).length;

  function plusState(change) {
    const f = JSON.parse(JSON.stringify(state));
    Object.keys(change).forEach(k => {
      if (change[k] === null) delete f[k]; else f[k] = change[k];
    });
    return f;
  }

  let offers = [];                       // what the buttons on screen would do
  function offerButton(o, cls) {
    offers.push(o.set);
    return '<button type="button" class="' + cls + '" data-offer="' + (offers.length - 1) + '">' +
      DARAK.esc(o.text) + ' <span class="chip__n">' + I18N.num(o.n) + '</span></button>';
  }

  function quickOffers(total) {
    const D = DARAK.data();
    const c = [];
    const add = (free, text, set) => { if (free) c.push({ text: text, set: set }); };
    if (!isRent()) add(!state.price_min && !state.price_max, T('أقل من 5 مليون', 'Under 5M'), { price_max: '5000000' });
    else           add(!state.price_min && !state.price_max, T('أقل من 20 ألف', 'Under 20K'), { price_max: '20000' });
    [2, 3].forEach(b => add(!state.beds, I18N.num(b) + ' ' + I18N.t('bedrooms'), { beds: String(b) }));
    ['villa', 'apartment'].forEach(t => add(!(state.type || []).length, DARAK.typeLabel(t, true), { type: [t] }));
    add(!state.floor && !state.garden, T('دور متكرر', 'Typical floor'), { floor: 'typ' });
    add(!state.floor && !state.garden, T('أرضي بحديقة', 'Ground with a garden'), { garden: '1' });
    if (!isRent()) add(!state.max_down && !state.price_max, T('المطلوب الآن حتى 3 مليون', 'Up to 3M needed now'), { max_down: '3000000' });
    add(!state.fresh, T('آخر 30 يوم', 'Last 30 days'), { fresh: '1' });
    add(!state.sure,  T('معروضة حاليًا', 'Currently advertised'), { sure: '1' });
    if (!isRent()) {
      add(!state.deal, T('أقل من المشابه', 'Below similar units'), { deal: '1' });
      add(!state.purpose, DARAK.label(D.purposes, 'sale_installment'), { purpose: 'sale_installment' });
    } else {
      add(!state.purpose, DARAK.label(D.purposes, 'rent_furnished'), { purpose: 'rent_furnished' });
    }
    add(!(state.view || []).length, T('فيو جاردن', 'Garden view'), { view: ['garden'] });
    add(!(state.aspect || []).length, T('بحري', 'North-facing'), { aspect: ['north'] });
    return c.map(o => Object.assign(o, { n: count(plusState(o.set)) }))
            .filter(o => o.n > 0 && o.n < total)      // it must narrow, and leave something
            .slice(0, 10);
  }

  /* Every filter that is on, loosened one at a time. The best few are the
     ones that open up the most without giving up on what was asked. */
  function looser(total) {
    const c = [];
    const add = (text, set) => c.push({ text: text, set: set });
    const money = v => I18N.money(v, { short: true });
    if (state.price_max) {
      const step = isRent() ? 1000 : 100000;
      const up = Math.ceil(Number(state.price_max) * 1.15 / step) * step;
      add(T('حتى ', 'Up to ') + money(up), { price_max: String(up) });
    }
    if (state.price_min) add(T('بدون حد أدنى للسعر', 'No minimum price'), { price_min: null });
    if (state.beds) {
      const b = Number(state.beds);
      if (b > 1) add(I18N.num(b - 1) + ' ' + I18N.t('bedrooms') + T(' بدل ', ' instead of ') + I18N.num(b), { beds: String(b - 1) });
      if (b < DARAK.BEDS_PLUS) add(I18N.num(b + 1) + ' ' + I18N.t('bedrooms') + T(' بدل ', ' instead of ') + I18N.num(b), { beds: String(b + 1) });
      add(T('أي عدد غرف', 'Any number of bedrooms'), { beds: null });
    }
    if (state.baths) add(T('أي عدد حمامات', 'Any number of bathrooms'), { baths: null });
    if ((state.zones || []).length) add(T('كل مناطق مدينتي', 'All of Madinaty'), { zones: null });
    if (state.city) add(T('كل المدن', 'Every city'), { city: null });
    if ((state.type || []).length) add(T('كل أنواع الوحدات', 'Every type'), { type: null });
    if (state.purpose) add(T('كاش أو تقسيط', 'Cash or instalments'), { purpose: null });
    if (state.area_min || state.area_max) add(T('أي مساحة', 'Any size'), { area_min: null, area_max: null });
    if ((state.words || []).length) add(T('بدون الكلمات المكتوبة', 'Without the typed words'), { words: null });
    ['amenities', 'view', 'aspect', 'furnished'].forEach(k => {
      if ((state[k] || []).length) add(T('بدون شرط ', 'Without: ') + ({
        amenities: T('المميزات', 'amenities'), view: T('الفيو', 'view'),
        aspect: T('الاتجاه', 'direction'), furnished: T('الفرش', 'furnishing') })[k], { [k]: null });
    });
    ['floor', 'finishing', 'model', 'cluster', 'garden', 'booked', 'ready', 'max_down', 'min_years', 'fresh', 'sure', 'deal', 'featured', 'code'].forEach(k => {
      if (state[k]) add(T('بدون شرط ', 'Without: ') + ({
        floor: I18N.t('floor'), finishing: I18N.t('finishing'), model: I18N.t('model'),
        cluster: T('رقم المجموعة', 'group number'), garden: T('الحديقة الخاصة', 'its own garden'), booked: T('الحجز القديم', 'old booking'), ready: T('الاستلام الفوري', 'ready now'),
        max_down: I18N.t('max_down'), min_years: T('سنوات التقسيط', 'instalment years'),
        fresh: T('آخر 30 يوم', 'last 30 days'), sure: T('معروضة حاليًا', 'currently advertised'),
        deal: T('أقل من المشابه', 'below similar units'), featured: T('المدفوعة', 'paid adverts'),
        code: I18N.t('code') })[k], { [k]: null });
    });
    return c.map(o => Object.assign(o, { n: count(plusState(o.set)) }))
            .filter(o => o.n > total)
            .sort((a, b) => a.n - b.n)                 // the smallest step first
            .filter((o, i, all) => !all.slice(0, i).some(q =>   // two ways to the same units: keep one
              q.n === o.n && Object.keys(q.set).join() === Object.keys(o.set).join()))
            .slice(0, 4);
  }

  function renderHelp(total) {
    offers = [];
    const quick = $('#quick'), nudge = $('#nudge');
    if (quick) {
      const q = total > 3 ? quickOffers(total) : [];
      quick.hidden = !q.length;
      quick.innerHTML = q.map(o => offerButton(o, 'chip')).join('');
    }
    if (nudge) {
      const l = total <= 3 ? looser(total) : [];
      nudge.hidden = !l.length;
      nudge.innerHTML = l.length
        ? '<h3>' + (total
            ? T('النتائج قليلة. غيّر شرطًا واحدًا وتشوف أكثر:', 'Only a few. Change one thing to see more:')
            : T('غيّر شرطًا واحدًا فقط:', 'Change just one thing:')) + '</h3>' +
          '<div class="chips">' + l.map(o => offerButton(o, 'chip chip--big')).join('') + '</div>'
        : '';
    }
    const show = $('#f-show');
    if (show) show.textContent = total
      ? T('اعرض ' + I18N.num(total) + ' وحدة', 'Show ' + I18N.num(total) + (total === 1 ? ' unit' : ' units'))
      : T('لا توجد نتائج', 'No matches');
  }

  function takeOffer(e) {
    const b = e.target.closest('[data-offer]');
    if (!b) return;
    state = plusState(offers[Number(b.getAttribute('data-offer'))]);
    rebuild();
    update();
  }

  /* ======================================================================
     The filter sheet on a phone

     It used to open in place, above the results: 2,000 pixels of controls
     with the list pushed out of sight below them and nothing saying what
     had changed. Now it covers the screen, scrolls inside itself, and its
     button counts the units as you choose. The phone's own back button
     closes it, because that is what a thumb reaches for.
  ====================================================================== */
  const phone = () => window.matchMedia('(max-width: 980px)').matches;
  const sheetOpen = () => $('#filters').getAttribute('data-open') === 'true';

  function openSheet(open) {
    if (sheetOpen() === open) return;
    const f = $('#filters');
    f.setAttribute('data-open', String(open));
    $('#f-toggle').setAttribute('aria-expanded', String(open));
    document.documentElement.classList.toggle('has-sheet', open && phone());
    /* On a phone it covers the whole screen, so it says that it is a window. */
    if (open && phone()) { f.setAttribute('role', 'dialog'); f.setAttribute('aria-modal', 'true'); }
    else { f.removeAttribute('role'); f.removeAttribute('aria-modal'); }
    if (open && phone()) {
      history.pushState({ sheet: 1 }, '');
      f.scrollTop = 0;
      $('#f-close').focus();
    } else if (!open) {
      $('#f-toggle').focus({ preventScroll: true });
      const bar = $('.toolbar');
      if (phone() && bar) bar.scrollIntoView({ block: 'start' });
    }
  }

  function render() {
    /* Anything that wants to know what is currently being searched for --
       the "save this search" button, for one -- hears it here rather than
       reaching into this file's state. A copy, so nobody can edit ours. */
    document.dispatchEvent(new CustomEvent('darak:filters', {
      detail: JSON.parse(JSON.stringify(state))
    }));
    const results = DARAK.search(state, sort);
    const per = DARAK.cfg().options.per_page || 9;
    const pages = Math.max(1, Math.ceil(results.length / per));
    if (page > pages) page = pages;
    const slice = results.slice((page - 1) * per, page * per);

    heading(results);
    renderActive();
    renderHelp(results.length);

    $('#count').innerHTML = results.length
      ? '<b>' + I18N.num(results.length) + '</b> ' + I18N.t('results')
      : I18N.t('no_results');

    const grid = $('#results');
    grid.className = 'cards' + (view === 'list' ? ' cards--list' : '');

    if (!results.length) {
      grid.className = '';
      grid.innerHTML =
        '<div class="empty">' + DARAK.icon('search') +
        '<h3>' + I18N.t('no_results') + '</h3>' +
        ($('#nudge') && !$('#nudge').hidden ? '' : '<p>' + I18N.t('no_results_hint') + '</p>') +
        '<button class="btn" type="button" id="empty-clear">' + I18N.t('reset') + '</button></div>';
      $('#empty-clear').addEventListener('click', clearAll);
    } else {
      grid.innerHTML = slice.map(DARAK.card).join('');
    }

    renderPagination(pages);
    DARAK.hydrateIcons(grid);
  }

  function renderPagination(pages) {
    const box = $('#pagination');
    if (pages <= 1) { box.innerHTML = ''; return; }
    const btn = (p, label, opts) => {
      const o = opts || {};
      return '<button type="button" data-page="' + p + '"' +
        (o.current ? ' aria-current="true"' : '') +
        (o.disabled ? ' disabled' : '') + '>' + label + '</button>';
    };
    const parts = [btn(page - 1, I18N.t('prev'), { disabled: page === 1 })];
    const win = [];
    for (let p = 1; p <= pages; p++) {
      if (p === 1 || p === pages || Math.abs(p - page) <= 1) win.push(p);
    }
    let last = 0;
    win.forEach(p => {
      if (p - last > 1) parts.push('<button type="button" disabled>…</button>');
      parts.push(btn(p, I18N.num(p), { current: p === page }));
      last = p;
    });
    parts.push(btn(page + 1, I18N.t('next'), { disabled: page === pages }));
    box.innerHTML = parts.join('');
  }

  /* ======================================================================
     Actions
  ====================================================================== */
  function update(resetPage) {
    if (resetPage !== false) page = 1;
    writeUrl();
    render();
  }

  function clearAll() {
    state = { group: state.group || DEFAULT_GROUP };
    sort = 'new'; page = 1;
    $$('[data-amenity]').forEach(cb => (cb.checked = false));
    rebuild();
    update();
  }

  function setGroup(g) {
    if (state.group === g) return;
    state.group = g;
    // A price typed on one axis is meaningless on the other, and so is a
    // purpose from the other group. Clearing them is the honest move.
    delete state.purpose;
    delete state.price_min;
    delete state.price_max;
    rebuild();
    update();
  }

  function openCode() {
    const el = $('[name="code"]');
    /* an Arabic keyboard, or "#130286990" pasted from WhatsApp */
    const code = String(el.value || '').replace(/[\u0660-\u0669]/g, d => String(d.charCodeAt(0) - 0x0660)).replace(/[\u06F0-\u06F9]/g, d => String(d.charCodeAt(0) - 0x06F0)).replace(/\D/g, '');
    if (!code) { el.focus(); DARAK.toast(I18N.lang === 'ar' ? 'اكتب كود الوحدة أولاً، أرقام فقط' : 'Write the unit reference first, digits only'); return; }
    const hit = DARAK.data().properties.find(p => String(p.code) === code);
    if (hit) location.href = DARAK.propertyUrl(code);
    else DARAK.toast(I18N.lang === 'ar' ? 'لا توجد وحدة بهذا الكود' : 'No unit with that reference');
  }

  /* Clamp and store a range value, keeping min ≤ max. A value sitting on the
     slider's end stop is not a filter at all, so it is dropped — that is why
     an untouched slider never narrows the results. */
  function setRange(kind, which, raw) {
    const b = bounds(kind);
    const minKey = kind + '_min', maxKey = kind + '_max';
    let v = (raw === '' || raw === null || raw === undefined) ? null : Number(raw);
    if (v !== null && !isFinite(v)) v = null;

    if (v === null) { delete state[which === 'min' ? minKey : maxKey]; return; }
    v = Math.min(b.hi, Math.max(b.lo, v));

    if (which === 'min') {
      const mx = (state[maxKey] !== undefined && state[maxKey] !== '') ? Number(state[maxKey]) : null;
      if (mx !== null && v > mx) v = mx;
      if (v <= b.lo) delete state[minKey]; else state[minKey] = String(v);
    } else {
      const mn = (state[minKey] !== undefined && state[minKey] !== '') ? Number(state[minKey]) : null;
      if (mn !== null && v < mn) v = mn;
      if (v >= b.hi) delete state[maxKey]; else state[maxKey] = String(v);
    }
  }

  /* ======================================================================
     Wiring
  ====================================================================== */
  function wire() {
    const form = $('#filter-form');
    let timer;

    form.addEventListener('input', e => {
      const t = e.target;

      // range sliders: the knob follows the hand at once, the list a moment later
      const s = t.getAttribute && t.getAttribute('data-s');
      if (s) {
        const kind = t.closest('[data-range]').getAttribute('data-range');
        setRange(kind, s, stops(bounds(kind))[Number(t.value)]);
        followRange(kind);
        clearTimeout(timer);
        timer = setTimeout(update, 90);
        return;
      }
      /* The number boxes answer when the number could be a whole one, and never
         touch what is being typed. "5" on its way to 5,000,000 is not a price. */
      const r = t.getAttribute && t.getAttribute('data-r');
      if (r) {
        const kind = t.closest('[data-range]').getAttribute('data-range');
        clearTimeout(timer);
        timer = setTimeout(() => {
          if (t.value !== '' && Number(t.value) < bounds(kind).lo) return;
          setRange(kind, r, t.value); followRange(kind, t); update();
        }, 450);
        return;
      }
      if (t.matches('select, [type="checkbox"]')) { readForm(); rebuild(); update(); return; }
      clearTimeout(timer);
      timer = setTimeout(() => { readForm(); rebuild(); update(); }, 350);
    });

    /* Let go, or left the box: now everything around it is counted again. */
    form.addEventListener('change', e => {
      const t = e.target, s = t.getAttribute && t.getAttribute('data-s'), r = t.getAttribute && t.getAttribute('data-r');
      if (!s && !r) return;
      const kind = t.closest('[data-range]').getAttribute('data-range');
      clearTimeout(timer);
      setRange(kind, s || r, s ? stops(bounds(kind))[Number(t.value)] : meant(kind, t.value));
      const mine = document.activeElement === t;
      /* the press that left the box may be on its way to another button */
      setTimeout(() => {
        rebuild(); update();
        if (mine) { const again = $('[data-range="' + kind + '"] [data-' + (s ? 's' : 'r') + '="' + (s || r) + '"]'); if (again) again.focus({ preventScroll: true }); }
      }, s ? 0 : 160);
    });

    form.addEventListener('click', e => {
      const tab = e.target.closest('[data-group]');
      if (tab) { setGroup(tab.getAttribute('data-group')); return; }

      const preset = e.target.closest('[data-preset]');
      if (preset) {
        const p = PRESETS[state.group][Number(preset.getAttribute('data-preset'))];
        const on = preset.getAttribute('aria-pressed') === 'true';
        delete state.price_min; delete state.price_max;
        if (!on) {
          if (p.min !== undefined) state.price_min = String(p.min);
          if (p.max !== undefined) state.price_max = String(p.max);
        }
        rebuild();
        update();
        return;
      }

      const size = e.target.closest('[data-size]');
      if (size) {
        const a = Number(size.getAttribute('data-size')), on = size.getAttribute('aria-pressed') === 'true';
        delete state.area_min; delete state.area_max;
        if (!on) { state.area_min = String(a - SIZE_SLACK); state.area_max = String(a + SIZE_SLACK); }
        rebuild(); update(); return;
      }

      const chip = e.target.closest('.chip');
      if (!chip || chip.disabled) return;

      /* A family chip is a shorthand for its own types, so it has to be
         read before the ordinary chip logic. Pressing it when the whole
         family is already chosen clears it -- the same chip undoes what
         it did, which is the only behaviour nobody has to be taught. */
      const famId = chip.getAttribute('data-family');
      if (famId) {
        const kids = DARAK.data().types
          .filter(t => t.family === famId)
          .map(t => t.id);
        const allOn = kids.length && kids.every(id => has('type', id));
        kids.forEach(id => {
          if (allOn === has('type', id)) toggleIn('type', id);
        });
        rebuild();
        update();
        return;
      }

      const list = chip.getAttribute('data-list');
      if (list) { toggleIn(list, chip.getAttribute('data-value')); rebuild(); update(); return; }

      const f = chip.getAttribute('data-field'), v = chip.getAttribute('data-value');
      if (!f) return;
      if (String(state[f]) === v) delete state[f]; else state[f] = v;
      rebuild();
      update();
    });

    $('#f-code-go').addEventListener('click', openCode);
    $('[name="code"]').addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); openCode(); }
    });

    $('#f-clear').addEventListener('click', clearAll);

    $('#f-clear2').addEventListener('click', clearAll);
    $('#f-toggle').addEventListener('click', () => openSheet(!sheetOpen()));
    $('#f-close').addEventListener('click', () => openSheet(false));
    $('#f-show').addEventListener('click', () => openSheet(false));
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && sheetOpen()) openSheet(false); });
    $('#quick').addEventListener('click', takeOffer);
    $('#nudge').addEventListener('click', takeOffer);

    $('#sort').addEventListener('change', e => { sort = e.target.value; update(); });

    $$('[data-view]').forEach(b => b.addEventListener('click', () => {
      view = b.getAttribute('data-view');
      syncForm();
      update(false);
    }));

    $('#pagination').addEventListener('click', e => {
      const b = e.target.closest('[data-page]');
      if (!b || b.disabled) return;
      page = Number(b.getAttribute('data-page'));
      writeUrl();
      render();
      const head = $('.pagehead');
      window.scrollTo({ top: head ? head.offsetHeight : 0, behavior: 'smooth' });
    });

    $('#active-chips').addEventListener('click', e => {
      /* Dropping a family drops all of it, which is what the one chip
         standing in for it promised. */
      if (e.target.closest('[data-drop-all]')) { clearAll(); return; }
      const fam = e.target.closest('[data-drop-family]');
      if (fam) {
        const id = fam.getAttribute('data-drop-family');
        DARAK.data().types
          .filter(t => t.family === id)
          .forEach(t => { if (has('type', t.id)) toggleIn('type', t.id); });
        rebuild(); update(); return;
      }
      const item = e.target.closest('[data-drop-item]');
      if (item) {
        toggleIn(item.getAttribute('data-drop-item'), item.getAttribute('data-value'));
        rebuild(); update(); return;
      }
      const drop = e.target.closest('[data-drop]');
      if (!drop) return;
      const f = drop.getAttribute('data-drop');
      if (f === 'price')     { delete state.price_min; delete state.price_max; }
      else if (f === 'area') { delete state.area_min;  delete state.area_max;  }
      else                   { delete state[f]; }
      rebuild();
      update();
    });

    window.addEventListener('popstate', () => {
      /* Back, with the sheet open, means "close this", not "undo what I
         just chose": the choices stay and the address is brought in step. */
      if (sheetOpen() && phone()) { openSheet(false); writeUrl(); return; }
      readUrl(); rebuild(); render();
    });

    /* Coming back from a unit: the same place in the list, not the top. */
    $('#results').addEventListener('click', e => {
      if (e.target.closest('a[href*="property.html"]')) {
        try { sessionStorage.setItem('darak.list.y', JSON.stringify({ u: location.search, y: Math.round(scrollY) })); } catch (x) { }
      }
    });
  }

  /* ======================================================================
     Boot
  ====================================================================== */
  function backToPlace() {
    try {
      const nav = performance.getEntriesByType('navigation')[0];
      const at = JSON.parse(sessionStorage.getItem('darak.list.y') || 'null');
      sessionStorage.removeItem('darak.list.y');
      if (at && at.u === location.search && nav && nav.type === 'back_forward') {
        window.scrollTo({ top: at.y, behavior: 'instant' });
      }
    } catch (e) { /* the top of the list is a fine place too */ }
  }

  DARAK.boot(function () {
    readUrl();
    buildSelects();
    rebuild();
    render();
    wire();
    backToPlace();
    DARAK_LEADS.init();

    document.addEventListener('darak:lang', () => {
      buildSelects();
      rebuild();
      render();
    });
  });

  /* The one thing this page lets the outside read: what is being searched
     for right now. Returned as a copy. */
  window.DARAK_PROPS = { state: function () { return JSON.parse(JSON.stringify(state)); } };
})();
