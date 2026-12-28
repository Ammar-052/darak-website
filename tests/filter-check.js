/* =============================================================================
   DARAK — FILTER CORRECTNESS CHECK
   =============================================================================
   HOW TO RUN
     Open tests/filter-check.html in a browser. Green = every check passed.
     (Or, from the properties page console: DARAK_FILTER_CHECK.run())

   WHY IT EXISTS
     A property search that quietly returns the wrong rows is worse than one
     that is obviously broken: nobody notices until a client is sent a unit
     that does not match what they asked for. So the rules in ui.js are
     written TWICE — once there, and once again here, independently, straight
     from the written spec. This file then throws thousands of filter
     combinations at both and asserts they pick exactly the same units.

     If you change a matching rule in ui.js, change it here too — by hand,
     from the spec, not by copying the code. Two implementations that agree
     are evidence. One implementation copied twice is not.
   ========================================================================== */

window.DARAK_FILTER_CHECK = (function () {

  /* =====================================================================
     An INDEPENDENT reading of the spec. Deliberately written in a plain,
     literal style — no shared helpers with ui.js.
  ===================================================================== */
  const GROUP_OF = {
    sale_cash: 'sale',
    sale_installment: 'sale',
    rent_newlaw: 'rent',
    rent_furnished: 'rent'
  };

  function refPrice(u) {
    if (GROUP_OF[u.purpose] === 'rent') {
      if (!u.rent || u.rent.monthly === undefined || u.rent.monthly === null) return null;
      return Number(u.rent.monthly);
    }
    if (u.purpose === 'sale_installment') {
      /* SPEC (28 Dec 2026): the headline of an instalment unit is the whole price
         when it is known, and otherwise the amount needed now. The search
         compares against the headline, whichever it is. */
      const inst = u.installment || {};
      const whole = inst.total === undefined || inst.total === null ? null : Number(inst.total);
      const nowSum = inst.down === undefined || inst.down === null ? null : Number(inst.down);
      return whole !== null ? whole : nowSum;
    }
    if (u.price === undefined || u.price === null || u.price === '') return null;
    return Number(u.price);
  }

  function set(v) {
    return v !== undefined && v !== null && v !== '' && !(typeof v === 'number' && isNaN(v));
  }
  function list(v) {
    if (!set(v)) return [];
    return Array.isArray(v) ? v.slice() : String(v).split(',').filter(Boolean);
  }

  const PLUS = 5;   // the "5+" bucket

  function refMatch(u, f) {
    if (set(f.code)) return String(u.code) === String(f.code).trim();

    const g = GROUP_OF[u.purpose];

    if (set(f.group)   && g !== f.group) return false;
    if (set(f.purpose) && u.purpose !== f.purpose) return false;
    if (set(f.city)    && u.city !== f.city) return false;

    const zones = list(f.zones);
    if (zones.length && zones.indexOf(u.phase) < 0) return false;

    const types = list(f.type);
    if (types.length && types.indexOf(u.type) < 0 && !(types.indexOf('villa') > -1 && ['twinhouse', 'townhouse', 'ivilla'].indexOf(u.type) > -1)) return false;   // a twin house is a kind of villa

    if (set(f.model)     && u.model !== f.model) return false;
    if (set(f.finishing) && u.finishing !== f.finishing) return false;
    /* SPEC: a floor is one id. "typ", the typical floor, means any recorded
       floor that is not the ground one, whether numbered or only called
       typical. A unit with no floor never matches. */
    if (set(f.floor)) {
      const recorded = u.floor !== undefined && u.floor !== null && u.floor !== '';
      if (!recorded) return false;
      if (f.floor === 'typ') { if (String(u.floor) === '0') return false; }
      else if (String(u.floor) !== String(f.floor)) return false;
    }
    /* SPEC: garden and booked are yes-or-nothing; cluster is an exact number. */
    if (set(f.garden) && !(u.garden > 0)) return false;
    if (set(f.booked) && !(u.booked > 0)) return false;
    if (set(f.ready) && !(u.availability === 'now')) return false;        // SPEC: ready means recorded as ready now
    if (set(f.cluster) && Number(u.cluster) !== Number(f.cluster)) return false;

    // bedrooms / bathrooms — exact, except the top bucket
    if (set(f.beds)) {
      if (u.beds === undefined || u.beds === null) return false;
      const want = Number(f.beds);
      if (want >= PLUS) { if (Number(u.beds) < want) return false; }
      else              { if (Number(u.beds) !== want) return false; }
    }
    if (set(f.baths)) {
      if (u.baths === undefined || u.baths === null) return false;
      const want = Number(f.baths);
      if (want >= PLUS) { if (Number(u.baths) < want) return false; }
      else              { if (Number(u.baths) !== want) return false; }
    }

    // area — inclusive; a unit with no area cannot satisfy a range
    if (set(f.area_min) || set(f.area_max)) {
      if (u.area === undefined || u.area === null) return false;
      const a = Number(u.area);
      if (set(f.area_min) && a < Number(f.area_min)) return false;
      if (set(f.area_max) && a > Number(f.area_max)) return false;
    }

    // price — inclusive, on exactly one axis
    if (set(f.price_min) || set(f.price_max)) {
      const axisIsRent = (f.group === 'rent') ||
        (!set(f.group) && set(f.purpose) && GROUP_OF[f.purpose] === 'rent');
      if (axisIsRent !== (g === 'rent')) return false;
      const v = refPrice(u);
      if (v === null) return false;
      if (set(f.price_min) && v < Number(f.price_min)) return false;
      if (set(f.price_max) && v > Number(f.price_max)) return false;
    }

    /* ---- tiers, written from the spec, not from ui.js -------------------
       SPEC, as agreed when tiers went in:

         * A listing with no `tier` is Standard. Absence is a value here,
           not missing data.
         * A PAID tier (featured, premium) that is past its `tier_until`
           counts as Standard again from the next day. tier_until is the
           LAST day it runs, so it is still paid ON that date.
         * A paid tier with NO `tier_until` keeps running for ever. This
           is deliberate: assuming it lapsed would silently demote an
           advert somebody paid for.
         * ?featured=1 is the old URL and now means "any paid tier, in
           force today" -- so it includes Premium.
         * ?tier=a,b matches the tier IN FORCE TODAY, not the one bought.
         * ?status=a,b matches the status; absent means live.
         * Anything whose status is not open is hidden unless show_closed.
       ------------------------------------------------------------------ */
    const refToday = (function () {
      const d = new Date();
      return d.getFullYear() + '-' +
             String(d.getMonth() + 1).padStart(2, '0') + '-' +
             String(d.getDate()).padStart(2, '0');
    })();

    function refTierRow(id) {
      return (DARAK.data().tiers || []).filter(x => x.id === id)[0] || null;
    }
    function refTierBought(u) {
      return refTierRow(u.tier) ? u.tier : 'standard';
    }
    function refTierPaid(u) {
      const row = refTierRow(refTierBought(u));
      return !!(row && row.paid);
    }
    function refTierLapsed(u) {
      if (!refTierPaid(u)) return false;
      if (!u.tier_until) return false;
      return String(u.tier_until) < refToday;
    }
    function refTierNow(u) {
      return refTierLapsed(u) ? 'standard' : refTierBought(u);
    }
    function refStatus(u) {
      const row = (DARAK.data().statuses || []).filter(x => x.id === u.status)[0];
      return row ? u.status : 'live';
    }
    function refOpen(u) {
      const row = (DARAK.data().statuses || []).filter(x => x.id === refStatus(u))[0];
      return row ? row.open !== false : true;
    }

    if (f.featured && !(refTierPaid(u) && !refTierLapsed(u))) return false;
    if (f.tier && f.tier.length && f.tier.indexOf(refTierNow(u)) === -1) return false;
    if (f.status && f.status.length && f.status.indexOf(refStatus(u)) === -1) return false;
    if (!f.show_closed && !refOpen(u)) return false;

    if (set(f.max_down)) {
      if (!u.installment || u.installment.down === undefined || u.installment.down === null) return false;
      if (Number(u.installment.down) > Number(f.max_down)) return false;
    }
    if (set(f.min_years)) {
      if (!u.installment || u.installment.years === undefined || u.installment.years === null) return false;
      if (Number(u.installment.years) < Number(f.min_years)) return false;
    }

    const want = list(f.amenities);
    for (let i = 0; i < want.length; i++) {
      if ((u.amenities || []).indexOf(want[i]) < 0) return false;
    }

    /* SPEC, read again: view, aspect and furnished each hold ONE id on the
       unit, and the filter may name SEVERAL -- the unit matches when its
       own value is among them, which is how `type` behaves. A unit with no
       value for the field never matches a filter on it. Written here from
       the spec, deliberately not by looking at ui.js: the point of two
       implementations is that they disagree when one of them is wrong. */
    const wantView = list(f.view);
    if (wantView.length > 0) {
      let hit = false;
      for (let i = 0; i < wantView.length; i++) if (wantView[i] === u.view) hit = true;
      if (!hit) return false;
    }
    const wantAspect = list(f.aspect);
    if (wantAspect.length > 0) {
      let hit = false;
      for (let i = 0; i < wantAspect.length; i++) if (wantAspect[i] === u.aspect) hit = true;
      if (!hit) return false;
    }
    const wantFurn = list(f.furnished);
    if (wantFurn.length > 0) {
      let hit = false;
      for (let i = 0; i < wantFurn.length; i++) if (wantFurn[i] === u.furnished) hit = true;
      if (!hit) return false;
    }

    /* SPEC, read again: every term in `words` must appear, ignoring case,
       somewhere inside the unit's code, its two titles and its model. A
       blank term asks for nothing and is skipped. Plain substring. */
    const terms = list(f.words);
    const blob = [];
    if (u.code !== undefined && u.code !== null) blob.push(String(u.code));
    if (u.title_ar) blob.push(u.title_ar);
    if (u.title_en) blob.push(u.title_en);
    if (u.model)    blob.push(u.model);
    const joined = blob.join(' ').toLowerCase();
    for (let i = 0; i < terms.length; i++) {
      const term = String(terms[i]).trim().toLowerCase();
      if (term === '') continue;
      if (joined.indexOf(term) < 0) return false;
    }
    return true;
  }

  function refSearch(f) {
    return DARAK.data().properties.filter(u => refMatch(u, f)).map(u => u.code).sort((a, b) => a - b);
  }
  function engineSearch(f) {
    return DARAK.search(f).map(u => u.code).sort((a, b) => a - b);
  }

  /* =====================================================================
     Harness
  ===================================================================== */
  const results = [];
  let failures = 0;

  function check(name, pass, detail) {
    results.push({ name, pass, detail: detail || '' });
    if (!pass) failures++;
    return pass;
  }

  function sameSet(f, label) {
    const a = refSearch(f), b = engineSearch(f);
    const ok = a.length === b.length && a.every((v, i) => v === b[i]);
    return check(label || JSON.stringify(f), ok,
      ok ? (a.length + ' units') : ('spec says [' + a + '] · engine says [' + b + ']'));
  }

  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function maybe(v, p) { return Math.random() < (p === undefined ? 0.4 : p) ? v : undefined; }

  /* =====================================================================
     The checks
  ===================================================================== */
  function run() {
    results.length = 0; failures = 0;

    const D = DARAK.data();
    const units = D.properties;
    const typeIds  = D.types.map(t => t.id);
    const cityIds  = D.cities.map(c => c.id);
    const zoneIds  = DARAK_ZONES.filterable();
    const amenIds  = D.amenities.map(a => a.id);
    const finIds   = D.finishings.map(f => f.id);

    /* ---- 1. the scenario the brief actually asked for ------------------ */
    sameSet({ group: 'sale', type: ['apartment'], beds: '3', price_max: '2000000' },
            '① apartment · 3 bedrooms · up to 2M');
    sameSet({ group: 'sale', type: ['apartment'], beds: '3', price_min: '500000', price_max: '2000000' },
            '① apartment · 3 bedrooms · 500K–2M');
    sameSet({ group: 'sale', price_min: '10000000', price_max: '20000000' },
            '① anything priced 10M–20M');
    sameSet({ group: 'sale', type: ['villa'], area_min: '200', area_max: '400' },
            '① villa 200–400 m²');

    /* ---- 2. bedrooms are EXACT, not "or more" -------------------------- */
    [1, 2, 3, 4].forEach(n => {
      const got = DARAK.search({ beds: String(n) });
      check('② beds=' + n + ' returns only ' + n + '-bedroom units',
        got.every(u => Number(u.beds) === n),
        got.map(u => u.code + ':' + u.beds).join(' '));
    });
    const five = DARAK.search({ beds: '5' });
    check('② beds=5 is the "or more" bucket',
      five.every(u => Number(u.beds) >= 5),
      five.map(u => u.code + ':' + u.beds).join(' '));

    /* ---- 3. a unit with no bedrooms never matches a bedroom filter ----- */
    const noBeds = units.filter(u => u.beds === undefined || u.beds === null);
    check('③ ' + noBeds.length + ' unit(s) without bedrooms are excluded by any bedroom filter',
      [1, 2, 3, 4, 5].every(n =>
        DARAK.search({ beds: String(n) }).every(u => noBeds.indexOf(u) < 0)));

    /* ---- 4. the price axis never mixes sale totals with monthly rent --- */
    const rentUnits = units.filter(u => GROUP_OF[u.purpose] === 'rent');
    const cheapRent = rentUnits.length ? Math.min.apply(null, rentUnits.map(refPrice).filter(v => v !== null)) : 0;
    check('④ a sale budget never sweeps in rentals',
      DARAK.search({ group: 'sale', price_max: '2000000' })
           .every(u => GROUP_OF[u.purpose] === 'sale'),
      'cheapest rent is ' + cheapRent + ' EGP/month, which would otherwise pass any sale budget');
    check('④ a rent budget never sweeps in sale units',
      DARAK.search({ group: 'rent', price_max: '50000' })
           .every(u => GROUP_OF[u.purpose] === 'rent'));

    /* ---- 5. ranges are inclusive at both ends -------------------------- */
    units.forEach(u => {
      const v = refPrice(u);
      if (v === null) return;
      const g = GROUP_OF[u.purpose];
      const hit = DARAK.search({ group: g, price_min: String(v), price_max: String(v) });
      check('⑤ unit ' + u.code + ' is included at exactly its own price (' + v + ')',
        hit.some(x => x.code === u.code));
    });
    units.filter(u => u.area).forEach(u => {
      const hit = DARAK.search({ area_min: String(u.area), area_max: String(u.area) });
      check('⑤ unit ' + u.code + ' is included at exactly its own area (' + u.area + ' m²)',
        hit.some(x => x.code === u.code));
    });

    /* ---- 5b. the spoken search: every word must be there --------------- */
    /* These are the words an Egyptian buyer actually says, and the ones
       ask.js hands over. The point of the check is not that any particular
       count comes back -- it is that a unit is returned ONLY when the word
       is really in its own text, and that two words mean both. */
    ['جاردن', 'فيو', 'بحري', 'مفروش', 't14', 'بنتهاوس'].forEach(w => {
      const got = DARAK.search({ words: [w] });
      const lower = w.toLowerCase();
      check('⑤b "' + w + '" returns only units whose own text says it',
        got.every(u => [u.code, u.title_ar, u.title_en, u.model]
          .filter(Boolean).join(' ').toLowerCase().indexOf(lower) > -1),
        got.length + ' units');
      check('⑤b "' + w + '" leaves out nothing that does say it',
        units.filter(u => [u.code, u.title_ar, u.title_en, u.model]
          .filter(Boolean).join(' ').toLowerCase().indexOf(lower) > -1).length === got.length);
    });
    [['جاردن', 'فيو'], ['فيو', 'بحري'], ['جاردن', 'مفروش']].forEach(pair => {
      const both = DARAK.search({ words: pair });
      const a = DARAK.search({ words: [pair[0]] }).map(u => u.code);
      const b = DARAK.search({ words: [pair[1]] }).map(u => u.code);
      check('⑤b "' + pair.join('" + "') + '" means BOTH, not either',
        both.every(u => a.indexOf(u.code) > -1 && b.indexOf(u.code) > -1) &&
        both.length === a.filter(c => b.indexOf(c) > -1).length,
        both.length + ' units have both');
    });
    check('⑤b a blank word asks for nothing',
      DARAK.search({ words: ['  ', ''] }).length === units.length);
    check('⑤b a word nobody wrote returns nothing',
      DARAK.search({ words: ['zzzzqqq'] }).length === 0);
    check('⑤b case is ignored',
      DARAK.search({ words: ['T14'] }).length === DARAK.search({ words: ['t14'] }).length);

    /* ---- 5c. view, aspect and furnishing, now real fields -------------- */
    const FIELDS = [
      { f: 'view',      list: 'views',       on: 'view' },
      { f: 'aspect',    list: 'aspects',     on: 'aspect' },
      { f: 'furnished', list: 'furnishings', on: 'furnished' }
    ];
    FIELDS.forEach(spec => {
      const ids = (DARAK.data()[spec.list] || []).map(r => r.id);
      check('⑤c ' + spec.f + ': the lookup exists and has entries', ids.length > 0);

      ids.forEach(id => {
        const got = DARAK.search({ [spec.f]: [id] });
        check('⑤c ' + spec.f + '=' + id + ' returns only units carrying it',
          got.every(u => u[spec.on] === id),
          got.length + ' unit(s)');
        const want = units.filter(u => u[spec.on] === id).length;
        check('⑤c ' + spec.f + '=' + id + ' leaves none of its ' + want + ' behind',
          got.length === want);
      });

      /* Several ticked means "any of these", exactly like type. */
      if (ids.length >= 2) {
        const two = [ids[0], ids[1]];
        const either = DARAK.search({ [spec.f]: two }).length;
        const sum = DARAK.search({ [spec.f]: [ids[0]] }).length +
                    DARAK.search({ [spec.f]: [ids[1]] }).length;
        check('⑤c ' + spec.f + ': two ticked means either, not both',
          either === sum, either + ' = ' + sum);
      }

      /* The honest half: a unit that never said is never a match, and the
         number that never said is most of the catalogue. */
      const silent = units.filter(u => !u[spec.on]).length;
      const all = DARAK.search({ [spec.f]: ids }).length;
      check('⑤c ' + spec.f + ': ' + silent + ' silent unit(s) match no value of it',
        all === units.length - silent);

      check('⑤c ' + spec.f + ': an id nobody uses returns nothing',
        DARAK.search({ [spec.f]: ['zzz_nope'] }).length === 0);
      check('⑤c ' + spec.f + ': an empty tick list filters nothing',
        DARAK.search({ [spec.f]: [] }).length === units.length);
    });

    /* Anything derived from the advert says so, and only for fields it
       actually set -- a `said` naming a field the unit has no value for
       would make the unit page claim a source for nothing. */
    const derived = units.filter(u => u.said && u.said.length);
    check('⑤c ' + derived.length + ' unit(s) carry a `said` list',
      derived.length > 0);
    check('⑤c every name in `said` is a field the unit actually has',
      derived.every(u => u.said.every(k => k === 'pay' ? !!u.installment : u[k] !== undefined && u[k] !== null && u[k] !== '')));
    check('⑤c `said` never names anything but the fields read from the advert',
      derived.every(u => u.said.every(k => ['view', 'aspect', 'furnished', 'floor', 'finishing', 'garden', 'model',
        'cluster', 'phase', 'booked', 'alloc', 'pay', 'type', 'beds'].indexOf(k) > -1)));
    check('⑤c where the title corrects the record, the record\'s own word is kept and the new one is a real id',
      units.some(u => u.rec) && units.every(u => !u.rec || Object.keys(u.rec).every(k => (k === 'type' || k === 'phase') && u.rec[k] !== u[k] && u.said.indexOf(k) > -1 &&
        (k === 'type' ? DARAK.data().types : DARAK.data().phases).some(x => x.id === u[k]))));
    check('⑤c every floor and finishing is a real id, so the list can offer it',
      units.every(u => (!u.floor || (DARAK.data().floors || []).some(x => x.id === String(u.floor))) &&
                       (!u.finishing || (DARAK.data().finishings || []).some(x => x.id === u.finishing))));
    check('⑤c every value stored is a real id from its lookup',
      FIELDS.every(spec => {
        const ids = (DARAK.data()[spec.list] || []).map(r => r.id);
        return units.every(u => !u[spec.on] || ids.indexOf(u[spec.on]) > -1);
      }));

    /* ---- 6. "call for price" cannot satisfy a price range -------------- */
    const priceless = units.filter(u => refPrice(u) === null);
    check('⑥ ' + priceless.length + ' unit(s) with no published price are excluded by any price range',
      ['sale', 'rent'].every(g =>
        DARAK.search({ group: g, price_min: '0', price_max: '999999999' })
             .every(u => refPrice(u) !== null)));

    /* ---- 7. every zone tile's count equals what clicking it returns ---- */
    zoneIds.forEach(z => {
      const shown = DARAK.countIf({}, 'zones', [z]);
      const got   = DARAK.search({ zones: [z] }).length;
      check('⑦ zone ' + z + ': tile says ' + shown + ', clicking returns ' + got, shown === got);
    });
    // and the same with other filters already applied
    ['sale', 'rent'].forEach(g => {
      zoneIds.forEach(z => {
        const base = { group: g, type: ['apartment'] };
        const shown = DARAK.countIf(base, 'zones', [z]);
        const got   = DARAK.search(Object.assign({}, base, { zones: [z] })).length;
        check('⑦ zone ' + z + ' (' + g + ', apartments): ' + shown + ' = ' + got, shown === got);
      });
    });

    /* ---- 8. every type chip's count equals what clicking it returns ---- */
    typeIds.forEach(t => {
      ['sale', 'rent'].forEach(g => {
        const base = { group: g };
        const shown = DARAK.countIf(base, 'type', [t]);
        const got   = DARAK.search({ group: g, type: [t] }).length;
        check('⑧ type ' + t + ' (' + g + '): chip says ' + shown + ', list has ' + got, shown === got);
      });
    });

    /* ---- 9. multi-select is OR within a field, AND across fields ------- */
    const a = DARAK.search({ type: ['apartment'] }).map(u => u.code);
    const b = DARAK.search({ type: ['villa'] }).map(u => u.code);
    const both = DARAK.search({ type: ['apartment', 'villa'] }).map(u => u.code);
    check('⑨ type[apartment,villa] is the union of the two on their own',
      both.length === a.length + b.length &&
      a.every(c => both.indexOf(c) > -1) && b.every(c => both.indexOf(c) > -1),
      a.length + ' + ' + b.length + ' vs ' + both.length);

    const z0 = zoneIds[0], z1 = zoneIds[1];
    const zu = DARAK.search({ zones: [z0, z1] }).map(u => u.code);
    const z0n = DARAK.search({ zones: [z0] }).length;
    const z1n = DARAK.search({ zones: [z1] }).length;
    check('⑨ zones[' + z0 + ',' + z1 + '] is the union of the two on their own',
      zu.length === z0n + z1n);

    /* ---- 10. instalment-only filters really are instalment-only -------- */
    check('⑩ a max-down-payment filter returns only instalment units',
      DARAK.search({ max_down: '3000000' }).every(u => u.installment && u.installment.down !== undefined));
    check('⑩ a minimum-years filter returns only instalment units',
      DARAK.search({ min_years: '5' }).every(u => u.installment && Number(u.installment.years) >= 5));

    /* ---- 11. amenities are AND, not OR --------------------------------- */
    const two = [amenIds[0], amenIds[1]];
    check('⑪ asking for two amenities requires BOTH',
      DARAK.search({ amenities: two })
           .every(u => two.every(x => (u.amenities || []).indexOf(x) > -1)));

    /* ---- 12. an empty filter returns everything, once ------------------ */
    const all = DARAK.search({});
    check('⑫ no filters returns all ' + units.length + ' units', all.length === units.length);
    check('⑫ no unit appears twice', new Set(all.map(u => u.code)).size === all.length);

    /* ---- 13. sorting never changes the membership of the result set ---- */
    ['new', 'price_asc', 'price_desc', 'area_asc', 'area_desc'].forEach(s => {
      const f = { group: 'sale', type: ['apartment'] };
      const base = DARAK.search(f).map(u => u.code).sort((x, y) => x - y);
      const sorted = DARAK.search(f, s).map(u => u.code).sort((x, y) => x - y);
      check('⑬ sort "' + s + '" keeps the same units',
        base.length === sorted.length && base.every((v, i) => v === sorted[i]));
    });
    /* SPEC: three runs, each in order: whole prices, then units where only the
       amount needed now is known or the price has to be confirmed, then units
       with no price at all. "To confirm" is well under the middle of its type. */
    units.filter(u => DARAK.oddPrice(u)).forEach(u => {
      const like = units.filter(x => x.type === u.type && x.city === u.city && x.purpose === 'sale_cash' && x.price > 0 && x.area > 0).map(x => x.price / x.area).sort((a, b) => a - b);
      check('⑬ unit ' + u.code + ' needs its price confirmed, and really is low', u.purpose === 'sale_cash' && u.price / u.area < like[Math.floor(like.length / 2)], u.price + ' / ' + u.area);
    });
    ['price_asc', 'price_desc'].forEach(way => {
      const runs = DARAK.search({ group: 'sale' }, way).map(u => {
        const inst = u.installment || {};
        const v = refPrice(u);
        return { v: v, run: v === null ? 3 : (u.purpose === 'sale_installment' && !inst.total) || DARAK.oddPrice(u) ? 2 : 1 };
      });
      const wrongAt = runs.findIndex((x, i) => i > 0 && (runs[i - 1].run > x.run ||
        (runs[i - 1].run === x.run && x.v !== null && (way === 'price_asc' ? runs[i - 1].v > x.v : runs[i - 1].v < x.v))));
      check('⑬ ' + way + ' is in order, and no price never comes first', wrongAt === -1, wrongAt + ' ' + JSON.stringify(runs.slice(Math.max(0, wrongAt - 1), wrongAt + 1)));
    });

    /* ---- 14. the headline price on a card IS the price the filter uses --
       If a card shouts one number while the search compares another, the
       results look wrong even when the engine is right. This caught an
       instalment card headlining its down payment (2.7M) while the filter
       matched on the total (7.1M).                                       */
    units.forEach(u => {
      const want = refPrice(u);
      if (want === null) return;
      const box = document.createElement('div');
      box.innerHTML = DARAK.card(u);
      const el = box.querySelector('.pcard__price');
      if (!el) { check('⑭ unit ' + u.code + ' card shows a price', false); return; }
      // the headline is the first number, before any "sub" caption
      el.querySelectorAll('.sub').forEach(x => x.remove());
      const shown = Number(String(el.textContent).replace(/[^\d]/g, ''));
      check('⑭ unit ' + u.code + ' card headline (' + shown + ') = filter price (' + want + ')',
        shown === want);
    });

    /* ---- 15. the randomised sweep -------------------------------------- */
    const ROUNDS = 6000;
    let swept = 0, mismatch = null;
    for (let i = 0; i < ROUNDS; i++) {
      const group = pick(['sale', 'rent']);
      const f = {
        group: group,
        purpose: maybe(pick(D.purposes.filter(p => p.group === group)).id, 0.3),
        city: maybe(pick(cityIds), 0.25),
        zones: maybe([pick(zoneIds)].concat(Math.random() < 0.3 ? [pick(zoneIds)] : []), 0.35),
        type: maybe([pick(typeIds)].concat(Math.random() < 0.3 ? [pick(typeIds)] : []), 0.4),
        beds: maybe(String(pick([1, 2, 3, 4, 5])), 0.35),
        baths: maybe(String(pick([1, 2, 3])), 0.2),
        area_min: maybe(String(pick([60, 100, 150, 200, 300])), 0.3),
        area_max: maybe(String(pick([120, 200, 350, 600])), 0.3),
        price_min: maybe(String(group === 'rent' ? pick([5000, 15000, 30000]) : pick([500000, 2000000, 5000000])), 0.3),
        price_max: maybe(String(group === 'rent' ? pick([20000, 50000, 90000]) : pick([2000000, 8000000, 20000000])), 0.3),
        finishing: maybe(pick(finIds), 0.15),
        floor: maybe(pick(['typ', '0', '1', '2', '3', '4', '5']), 0.15),
        model: maybe(pick(['200', '500', 'J', 'F3', 'XX']), 0.06),
        garden: maybe('1', 0.08),
        booked: maybe('1', 0.08),
        ready: maybe('1', 0.08),
        cluster: maybe(pick(['87', '122', '25']), 0.04),
        max_down: maybe(String(pick([1000000, 3000000])), 0.12),
        min_years: maybe(String(pick([3, 5, 7])), 0.12),
        amenities: maybe([pick(amenIds)], 0.2),
        featured: maybe('1', 0.1),
        tier: maybe([pick(['standard', 'featured', 'premium'])], 0.12),
        status: maybe([pick(['live', 'sold', 'reserved'])], 0.08),
        show_closed: maybe(true, 0.1)
      };
      Object.keys(f).forEach(k => { if (f[k] === undefined) delete f[k]; });

      const r = refSearch(f), e = engineSearch(f);
      if (r.length !== e.length || !r.every((v, j) => v === e[j])) {
        mismatch = { f: f, spec: r, engine: e };
        break;
      }
      swept++;
    }
    check('⑮ ' + swept + ' random filter combinations agree with the spec',
      mismatch === null,
      mismatch ? JSON.stringify(mismatch) : ROUNDS + ' rounds, zero disagreements');

    /* ---- 16. sentences people really type -------------------------------
       Each line is a phrase from Google's Egyptian suggestions, or one that
       was once read wrongly, and the filter it has to become. */
    if (window.DARAK_ASK) {
      const same = (a, b) => JSON.stringify(a, Object.keys(a).sort()) === JSON.stringify(b, Object.keys(b).sort());
      [
        ['شقة استلام فوري b12', { type: ['apartment'], zones: ['B12'], ready: '1' }],
        ['شقة للايجار غير مفروشة', { type: ['apartment'], group: 'rent', purpose: 'rent_newlaw' }],
        ['شقة مفروشة للايجار', { type: ['apartment'], group: 'rent', purpose: 'rent_furnished' }],
        ['شقة 120 متر', { type: ['apartment'], area_min: '118', area_max: '122' }],
        ['شقة من 5 ل 8 مليون', { type: ['apartment'], price_min: '5000000', price_max: '8000000' }],
        ['شقة تحت ستة مليون ونص', { type: ['apartment'], price_max: '6500000' }],
        ['شقة أرضي', { type: ['apartment'], floor: '0' }],
        ['شقة لقطة في مدينتي', { type: ['apartment'], city: 'madinaty', deal: '1' }],
        ['بريفادو', { zones: ['PRIVADO'] }],
        ['فيلا جاردنز', { zones: ['VG'] }],
        ['فيلا نموذج f3', { type: ['villa'], words: ['f3'] }],
        ['غرفتين وصالة', { beds: '2' }],
        ['apartment with landscape view', { type: ['apartment'], view: ['landscape'] }],
        ['villa over 300 m2 up to 20m', { type: ['villa'], area_min: '300', price_max: '20000000' }],
        ['شقة ٣ غرف في بي ١٠ تحت ١٠ مليون', { type: ['apartment'], beds: '3', zones: ['B10'], price_max: '10000000' }]
      ].forEach(row => {
        const got = DARAK_ASK.parse(row[0]).f;
        check('⑯ "' + row[0] + '" is read correctly', same(got, row[1]), JSON.stringify(got));
      });
      [['سعر المتر في مدينتي b12', 'prices.html#B12'], ['ابيع شقتي', 'add-property.html'],
       ['عمولة السمسار كام', 'prices.html#costs'], ['تمويل عقاري', 'index.html#calculator']].forEach(row => {
        check('⑯ "' + row[0] + '" opens the page that answers it',
          DARAK_ASK.target(DARAK_ASK.parse(row[0])) === row[1], DARAK_ASK.target(DARAK_ASK.parse(row[0])));
      });
    }

    return { results: results.slice(), failures: failures, total: results.length };
  }

  return { run: run, refMatch: refMatch, refSearch: refSearch };
})();
