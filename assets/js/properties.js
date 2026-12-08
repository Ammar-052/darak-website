/* =============================================================================
   DARAK — PROPERTIES PAGE
   Filters ⇄ URL ⇄ results. Every filter is reflected in the address bar, so a
   filtered view can be copied, bookmarked or sent to a client on WhatsApp.
   ========================================================================== */
(function () {
  const $  = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  const TEXT_FIELDS = ['code', 'city', 'phase', 'type', 'model', 'floor', 'finishing',
                       'area_min', 'area_max', 'budget', 'max_down', 'min_years'];
  const CHIP_FIELDS = ['purpose', 'beds', 'baths'];

  let state = {};
  let sort = 'new';
  let view = 'grid';
  let page = 1;

  /* --------------------------- URL ⇄ state ----------------------------- */
  function readUrl() {
    const q = DARAK.params();
    state = {};
    TEXT_FIELDS.concat(CHIP_FIELDS).forEach(k => { if (q.get(k)) state[k] = q.get(k); });
    if (q.get('featured')) state.featured = '1';
    if (q.get('amenities')) state.amenities = q.get('amenities').split(',').filter(Boolean);
    sort = q.get('sort') || 'new';
    page = Math.max(1, parseInt(q.get('page') || '1', 10));
    view = q.get('view') === 'list' ? 'list' : 'grid';
  }

  function writeUrl(replace) {
    const o = Object.assign({}, state);
    if (sort !== 'new') o.sort = sort;
    if (page > 1) o.page = page;
    if (view !== 'grid') o.view = view;
    DARAK.setParams(o, replace !== false);
  }

  /* ------------------------- build the controls ------------------------ */
  function buildSelects() {
    const D = DARAK.data();
    DARAK.fillSelect($('[name="city"]'),      D.cities,      I18N.t('all_cities'));
    DARAK.fillSelect($('[name="phase"]'),     D.phases,      I18N.t('all_phases'));
    DARAK.fillSelect($('[name="type"]'),      D.types,       I18N.t('all_types'));
    DARAK.fillSelect($('[name="finishing"]'), D.finishings,  I18N.t('any'));
    DARAK.fillSelect($('[name="floor"]'),     D.floors,      I18N.t('any'));
    DARAK.fillSelect($('[name="model"]'),     D.models,      I18N.t('all_models'));
  }

  function buildChips() {
    const box = sel => $('[data-chips="' + sel + '"]');

    box('purpose').innerHTML = DARAK.data().purposes.map(p =>
      '<button class="chip" type="button" data-field="purpose" data-value="' + p.id + '">' +
      DARAK.esc(I18N.pick(p)) + '</button>').join('');

    ['beds', 'baths'].forEach(f => {
      box(f).innerHTML = [1, 2, 3, 4, 5].map(n =>
        '<button class="chip" type="button" data-field="' + f + '" data-value="' + n + '">' +
        n + (n === 5 ? '+' : '') + '</button>').join('');
    });

    const am = $('[data-amenity-checks]');
    am.innerHTML = DARAK.data().amenities.map(a =>
      '<label class="check"><input type="checkbox" data-amenity="' + a.id + '">' +
      '<span>' + DARAK.esc(I18N.pick(a)) + '</span></label>').join('');
  }

  /* --------------------------- state → form --------------------------- */
  function syncForm() {
    TEXT_FIELDS.forEach(k => {
      const el = $('[name="' + k + '"]');
      if (el) el.value = state[k] || '';
    });
    $$('.chip').forEach(c => {
      const f = c.getAttribute('data-field'), v = c.getAttribute('data-value');
      c.setAttribute('aria-pressed', String(state[f] === v));
    });
    $$('[data-amenity]').forEach(cb => {
      cb.checked = (state.amenities || []).includes(cb.getAttribute('data-amenity'));
    });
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
    const am = $$('[data-amenity]').filter(cb => cb.checked).map(cb => cb.getAttribute('data-amenity'));
    if (am.length) state.amenities = am; else delete state.amenities;
  }

  /* ------------------------------ heading ----------------------------- */
  function heading(results) {
    const bits = [];
    const D = DARAK.data();
    if (state.type) bits.push(DARAK.typeLabel(state.type, true));
    else bits.push(I18N.lang === 'ar' ? 'عقارات' : 'Properties');
    if (state.purpose) {
      let lab = DARAK.label(D.purposes, state.purpose);
      // "Properties For sale" → "Properties for sale"
      if (I18N.lang === 'en') lab = lab.charAt(0).toLowerCase() + lab.slice(1);
      bits.push(lab);
    }
    if (state.phase)  bits.push((I18N.lang === 'ar' ? 'في ' : 'in ') + DARAK.label(D.phases, state.phase));
    else if (state.city) bits.push((I18N.lang === 'ar' ? 'في ' : 'in ') + DARAK.label(D.cities, state.city));
    const h = $('#page-title');
    if (h) h.textContent = bits.filter(Boolean).join(' ');

    const sub = $('#page-sub');
    if (sub) {
      sub.textContent = I18N.lang === 'ar'
        ? (results.length + ' وحدة مطابقة من إجمالي ' + DARAK.data().properties.length + ' وحدة معروضة.')
        : (results.length + ' matching of ' + DARAK.data().properties.length + ' listed units.');
    }
    document.title = (h ? h.textContent : 'Properties') + ' | ' + (I18N.lang === 'ar' ? 'داراك' : 'Darak');
  }

  /* --------------------------- active chips --------------------------- */
  function renderActive() {
    const D = DARAK.data();
    const box = $('#active-chips');
    const out = [];
    const add = (field, text) => out.push(
      '<span class="activechip">' + DARAK.esc(text) +
      '<button type="button" data-drop="' + field + '" aria-label="remove">✕</button></span>');

    if (state.code)      add('code', I18N.t('code') + ' ' + state.code);
    if (state.purpose)   add('purpose', DARAK.label(D.purposes, state.purpose));
    if (state.city)      add('city', DARAK.label(D.cities, state.city));
    if (state.phase)     add('phase', DARAK.label(D.phases, state.phase));
    if (state.type)      add('type', DARAK.typeLabel(state.type));
    if (state.model)     add('model', I18N.t('model') + ' ' + state.model);
    if (state.floor)     add('floor', I18N.t('floor') + ': ' + DARAK.label(D.floors, state.floor));
    if (state.finishing) add('finishing', DARAK.label(D.finishings, state.finishing));
    if (state.beds)      add('beds', state.beds + '+ ' + I18N.t('bedrooms'));
    if (state.baths)     add('baths', state.baths + '+ ' + I18N.t('bathrooms'));
    if (state.area_min)  add('area_min', I18N.t('min_area') + ' ' + state.area_min + ' ' + I18N.t('area'));
    if (state.area_max)  add('area_max', I18N.t('max_area') + ' ' + state.area_max + ' ' + I18N.t('area'));
    if (state.budget)    add('budget', I18N.t('max_budget') + ' ' + I18N.money(state.budget, { short: true }));
    if (state.max_down)  add('max_down', I18N.t('max_down') + ' ' + I18N.money(state.max_down, { short: true }));
    if (state.min_years) add('min_years', state.min_years + '+ ' + (I18N.lang === 'ar' ? 'سنوات' : 'years'));
    if (state.featured)  add('featured', I18N.lang === 'ar' ? 'مميزة فقط' : 'Featured only');
    (state.amenities || []).forEach(a =>
      out.push('<span class="activechip">' + DARAK.esc(DARAK.label(D.amenities, a)) +
        '<button type="button" data-drop-amenity="' + a + '" aria-label="remove">✕</button></span>'));

    box.innerHTML = out.join('');
    box.hidden = !out.length;
  }

  /* ------------------------------ results ----------------------------- */
  function render() {
    const results = DARAK.search(state, sort);
    const per = DARAK.cfg().options.per_page || 9;
    const pages = Math.max(1, Math.ceil(results.length / per));
    if (page > pages) page = pages;
    const slice = results.slice((page - 1) * per, page * per);

    heading(results);
    renderActive();

    $('#count').innerHTML = results.length
      ? '<b>' + results.length + '</b> ' + I18N.t('results')
      : I18N.t('no_results');

    const grid = $('#results');
    grid.className = 'cards' + (view === 'list' ? ' cards--list' : '');

    if (!results.length) {
      grid.className = '';
      grid.innerHTML =
        '<div class="empty">' + DARAK.icon('search') +
        '<h3>' + I18N.t('no_results') + '</h3>' +
        '<p>' + I18N.t('no_results_hint') + '</p>' +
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
    const window_ = [];
    for (let p = 1; p <= pages; p++) {
      if (p === 1 || p === pages || Math.abs(p - page) <= 1) window_.push(p);
    }
    let last = 0;
    window_.forEach(p => {
      if (p - last > 1) parts.push('<button type="button" disabled>…</button>');
      parts.push(btn(p, p, { current: p === page }));
      last = p;
    });
    parts.push(btn(page + 1, I18N.t('next'), { disabled: page === pages }));
    box.innerHTML = parts.join('');
  }

  /* ------------------------------ actions ----------------------------- */
  function update(resetPage) {
    if (resetPage !== false) page = 1;
    writeUrl();
    render();
  }

  function clearAll() {
    state = {};
    sort = 'new'; page = 1;
    syncForm();
    $$('[data-amenity]').forEach(cb => (cb.checked = false));
    update();
  }

  function openCode() {
    const el = $('[name="code"]');
    const code = String(el.value || '').trim();
    if (!code) { el.focus(); return; }
    const hit = DARAK.data().properties.find(p => String(p.code) === code);
    if (hit) location.href = DARAK.propertyUrl(code);
    else DARAK.toast(I18N.lang === 'ar' ? 'لا توجد وحدة بهذا الكود' : 'No unit with that reference');
  }

  /* ------------------------------- wiring ----------------------------- */
  function wire() {
    const form = $('#filter-form');

    // live update as the user types / chooses (debounced for text inputs)
    let timer;
    form.addEventListener('input', e => {
      if (e.target.matches('select, [type="checkbox"]')) { readForm(); update(); return; }
      clearTimeout(timer);
      timer = setTimeout(() => { readForm(); update(); }, 350);
    });

    // chips toggle on/off
    form.addEventListener('click', e => {
      const chip = e.target.closest('.chip');
      if (!chip) return;
      const f = chip.getAttribute('data-field'), v = chip.getAttribute('data-value');
      if (state[f] === v) delete state[f]; else state[f] = v;
      syncForm();
      update();
    });

    $('#f-code-go').addEventListener('click', openCode);
    $('[name="code"]').addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); openCode(); }
    });

    $('#f-clear').addEventListener('click', clearAll);

    $('#f-toggle').addEventListener('click', () => {
      const f = $('#filters');
      f.setAttribute('data-open', f.getAttribute('data-open') === 'true' ? 'false' : 'true');
    });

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
      window.scrollTo({ top: $('.pagehead').offsetHeight, behavior: 'smooth' });
    });

    $('#active-chips').addEventListener('click', e => {
      const drop = e.target.closest('[data-drop]');
      if (drop) { delete state[drop.getAttribute('data-drop')]; syncForm(); update(); return; }
      const dropAm = e.target.closest('[data-drop-amenity]');
      if (dropAm) {
        const id = dropAm.getAttribute('data-drop-amenity');
        state.amenities = (state.amenities || []).filter(a => a !== id);
        if (!state.amenities.length) delete state.amenities;
        syncForm();
        update();
      }
    });

    window.addEventListener('popstate', () => { readUrl(); syncForm(); render(); });
  }

  /* -------------------------------- boot ------------------------------ */
  DARAK.boot(function () {
    readUrl();
    buildSelects();
    buildChips();
    syncForm();
    render();
    wire();
    DARAK_LEADS.init();

    document.addEventListener('darak:lang', () => {
      buildSelects();
      buildChips();
      syncForm();
      render();
    });
  });
})();
