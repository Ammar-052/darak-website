/* =============================================================================
   DARAK — THE INVENTORY (inventory.html)

   Ammar and his father, 20 December 2026: the site was meant to be two
   parts, and this is the one that was missing. The company's units, for
   the people who work them: search, filter, open, change, and decide
   what the public sees.

   The rules are the database's, not this page's (supabase/0012). This
   page only draws them, so a button that would be refused is shown
   greyed out with the reason, rather than offered and then refused:

     everybody      sees every unit, adds units, edits their own
     edit_others    edits anybody's, hands a unit to somebody else
     publish        puts a unit on the site, decides where else it goes
     delete         deletes outright
     export         takes the list out as a spreadsheet

   The owner's name, phone and price are shown only where the database
   sent them: a consultant's own units, unassigned ones, and everything
   for somebody with "see everybody's work".
   ============================================================================= */
(function () {
  'use strict';

  const A = window.DARAK_ACCOUNT;
  const C = window.DARAK_CLOUD;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const ar = () => I18N.lang === 'ar';
  const T = (a, e) => (ar() ? a : e);
  const esc = v => DARAK.esc(v === null || v === undefined ? '' : String(v));
  const icon = n => DARAK.icon(n);
  const D = () => DARAK.data();
  const num = n => I18N.num(n);
  const pick = (m, k) => (m[k] ? (ar() ? m[k][0] : m[k][1]) : (k || ''));

  /* ------------------------------------------------------------- words */
  const STATUS = {
    draft:     ['مسودة', 'Draft'],
    review:    ['مستنية مراجعة', 'Waiting for review'],
    live:      ['معروضة على الموقع', 'Live on the site'],
    reserved:  ['محجوزة', 'Reserved'],
    sold:      ['اتباعت', 'Sold'],
    rented:    ['اتأجرت', 'Rented'],
    withdrawn: ['اتسحبت', 'Withdrawn']
  };
  const TABS = ['all', 'live', 'review', 'draft', 'reserved', 'sold', 'rented', 'withdrawn'];
  const CHANNELS = [
    ['facebook', 'فيسبوك', 'Facebook', false],
    ['instagram', 'إنستجرام', 'Instagram', false],
    ['propertyfinder', 'بروبرتي فايندر', 'Property Finder', true],
    ['bayut', 'بيوت', 'Bayut', true]
  ];
  const CH_STATE = {
    waiting: ['مستنية الربط', 'Waiting for the connection'],
    queued:  ['هتنزل في الدفعة الجاية', 'Goes out on the next run'],
    sent:    ['نزلت', 'Posted'],
    failed:  ['فشلت', 'Failed'],
    removed: ['متشالة', 'Not posted']
  };
  /* What each channel needs before anything can go out. Said plainly on
     the page, so nobody ticks Facebook and waits for a post that cannot
     come. */
  const CH_NEED = {
    facebook: ['محتاجة حد مسؤول عن صفحة دارك يوافق على الربط مرة واحدة.', 'Needs someone who manages the Darak page to approve the link once.'],
    instagram: ['بتمشي مع فيسبوك: حساب إنستجرام لازم يكون مربوط بصفحة دارك.', 'Goes with Facebook: the Instagram account must be linked to the Darak page.'],
    propertyfinder: ['محتاجة صاحب حساب دارك عندهم يطلب منهم مفتاح الربط.', 'Needs the owner of Darak\u2019s account there to ask them for the connection key.'],
    bayut: ['محتاجة حساب دارك عندهم يطلب ملف الإعلانات.', 'Needs Darak\u2019s account there to ask for the listings feed.']
  };
  /* Read from the advert's words, offered for the empty boxes */
  const AD_FACTS = ['beds', 'phase', 'cluster', 'floor', 'garden', 'finishing', 'model', 'booked'];
  const MISSING = {
    purpose: ['الغرض (بيع / إيجار)', 'Purpose'], type: ['النوع', 'Type'], city: ['المدينة', 'City'],
    area: ['المساحة', 'Area'], price: ['السعر', 'Price'], title: ['العنوان', 'Title'], photos: ['الصور', 'Photos']
  };
  const FIELD = {
    purpose: ['الغرض', 'purpose'], type: ['النوع', 'type'], city: ['المدينة', 'city'], phase: ['المجموعة', 'group'],
    sub: ['الجزء', 'sub-area'], area: ['المساحة', 'area'], land_area: ['مساحة الأرض', 'land area'],
    beds: ['الغرف', 'bedrooms'], baths: ['الحمامات', 'bathrooms'], floor: ['الدور', 'floor'],
    finishing: ['التشطيب', 'finishing'], view: ['الفيو', 'view'], aspect: ['الاتجاه', 'aspect'],
    furnished: ['الفرش', 'furnishing'], availability: ['الاستلام', 'handover'], price: ['السعر', 'price'],
    garden: ['الحديقة الخاصة', 'own garden'], model: ['النموذج', 'model'], cluster: ['رقم المجموعة', 'group number'], booked: ['سنة الحجز', 'year booked'],
    rent: ['الإيجار', 'rent'], installment: ['التقسيط', 'instalments'], ask: ['السعر عند الطلب', 'price on request'],
    tier: ['الترقية', 'upgrade'], tier_until: ['آخر يوم للترقية', 'upgrade ends'],
    offer_ar: ['العرض', 'offer'], offer_en: ['العرض بالإنجليزي', 'offer (English)'],
    title_ar: ['العنوان', 'title'], title_en: ['العنوان بالإنجليزي', 'title (English)'],
    desc_ar: ['الوصف', 'description'], desc_en: ['الوصف بالإنجليزي', 'description (English)'],
    imgs: ['الصور', 'photos'], amenities: ['المميزات', 'features'], agent: ['المسؤول', 'consultant'],
    ref: ['مرجع الإعلان', 'advert reference'], status: ['الحالة', 'status'],
    owner_name: ['اسم المالك', 'owner name'], owner_phone: ['تليفون المالك', 'owner phone'],
    owner_phone2: ['تليفون تاني', 'second phone'], owner_price: ['سعر المالك', 'owner price'],
    commission: ['العمولة', 'commission'], keys_with: ['مكان المفتاح', 'where the key is kept'], notes: ['ملاحظات', 'notes'],
    nimg: null, said: null, pref: null, added: null
  };

  /* ------------------------------------------------------------- state */
  const S = {
    state: 'idle',            // idle | loading | ready | error
    why: '',
    rows: [], me: null, mates: [], links: {},
    q: '', tab: 'all',
    f: { purpose: '', type: '', city: '', phase: '', beds: '', pmin: '', pmax: '', who: '', missing: false },
    sort: 'updated', shown: 60,
    open: null,               // the unit in the drawer (desk_unit), or { code: null } for a new one
    fileDesc: null,           // the description from assets/data/desc, when the database has none
    dirty: false, busy: false
  };

  /* ---------------------------------------------------------- numbers */
  function digits(v) {
    return String(v === null || v === undefined ? '' : v)
      .replace(/[\u0660-\u0669]/g, d => String(d.charCodeAt(0) - 0x0660))
      .replace(/[\u06F0-\u06F9]/g, d => String(d.charCodeAt(0) - 0x06F0));
  }
  function toNum(v) {
    const s = digits(v).replace(/[^0-9.]/g, '');
    if (!s) return null;
    const n = Number(s);
    return isFinite(n) ? n : null;
  }
  function phoneKey(v) { return digits(v).replace(/\D/g, '').replace(/^20/, '0'); }

  function priceOf(d) {
    if (!d || d.ask) return null;
    if (d.price) return d.price;
    if (d.rent && d.rent.monthly) return d.rent.monthly;
    if (d.installment) return d.installment.total || d.installment.down || null;
    return null;
  }
  function priceText(d) {
    if (d && d.ask) return T('عند الطلب', 'On request');
    const v = priceOf(d);
    if (!v) return '\u2014';
    const g = groupOf(d);
    let s = I18N.money(v, { short: true });
    if (g === 'rent') s += T(' / شهر', ' / month');
    else if (d.purpose === 'sale_installment') s += T(' · تقسيط', ' · instalments');
    return s;
  }
  function groupOf(d) {
    const p = d && DARAK.lk.purpose(d.purpose);
    return p ? p.group : '';
  }
  function missingOf(d) {
    const m = [];
    if (!d.purpose) m.push('purpose');
    if (!d.type) m.push('type');
    if (!d.city) m.push('city');
    if (!(Number(d.area) > 0)) m.push('area');
    if (!priceOf(d) && !d.ask) m.push('price');
    if (!d.title_ar && !d.title_en) m.push('title');
    if (!((d.imgs || []).length || d.nimg)) m.push('photos');
    return m;
  }
  function when(iso) {
    if (!iso) return '';
    const t = Date.parse(iso);
    if (isNaN(t)) return '';
    const min = Math.round((Date.now() - t) / 60000);
    const n = (k, one, two, few, many) => (k === 1 ? one : k === 2 ? two : k + ' ' + (k <= 10 ? few : many));
    if (min < 1) return T('دلوقتي', 'just now');
    if (min < 60) return T('من ' + n(min, 'دقيقة', 'دقيقتين', 'دقايق', 'دقيقة'), min + ' min ago');
    const h = Math.round(min / 60);
    if (h < 24) return T('من ' + n(h, 'ساعة', 'ساعتين', 'ساعات', 'ساعة'), h + ' h ago');
    const d = Math.round(h / 24);
    if (d < 31) return T('من ' + DARAK.arDays(d), d === 1 ? 'yesterday' : d + ' days ago');
    return String(iso).slice(0, 10);
  }
  function mateName(id) {
    const m = S.mates.find(x => x.person === id);
    return m ? (ar() ? m.name_ar : m.name_en) : (id || '');
  }
  function agentName(label) {
    if (!label) return T('من غير مسؤول', 'Unassigned');
    const m = S.mates.find(x => String(x.label).toLowerCase() === String(label).toLowerCase());
    return m ? (ar() ? m.name_ar : m.name_en) : DARAK_PEOPLE.agent(label);
  }
  function may(k) { return !!(S.me && S.me.may && S.me.may[k]); }
  function lbl(list, id) { return id ? DARAK.label(D()[list], id) : ''; }
  function placeOf(d) {
    const bits = [];
    if (d.phase) bits.push(lbl('phases', d.phase) || d.phase);
    else if (d.city) bits.push(lbl('cities', d.city) || d.city);
    if (d.sub) bits.push(d.sub);
    return bits.join(' · ');
  }
  function titleOf(d) {
    if (!ar() && (d.title_ar || d.title_en)) return DARAK.unitTitle(d);   // no English title: one is built from the facts
    return DARAK.arabicOf(ar() ? (d.title_ar || d.title_en) : (d.title_en || d.title_ar)) || T('بدون عنوان', 'No title');
  }

  /* ============================================================ LOADING */
  function load() {
    if (S.state === 'loading') return;
    S.state = 'loading';
    draw();
    C.deskUnits().then(out => {
      if (!out || out.ok === false) {
        S.state = 'error';
        S.why = (out && out.why) || 'offline';
        if (S.why === 'gone' || S.why === 'out') { A.signOut(); }
        return gate();
      }
      S.rows = out.rows || [];
      S.me = out.me; S.mates = out.mates || []; S.links = out.links || {};
      S.state = 'ready';
      draw();
      if (window.DARAK_SPREAD && S.rows.some(r => r.ch && Object.keys(r.ch).length)) DARAK_SPREAD.names().then(drawList);
      fromHash();
      watch();
    });
  }

  /* One unit came back changed: put it in the list without reloading 900. */
  function refreshRow(code) {
    return C.deskUnit(code).then(u => {
      if (!u || u.ok === false) return null;
      const d = Object.assign({}, u.data);
      const n = (d.imgs || []).length;
      d.imgs = (d.imgs || []).slice(0, 2);
      const row = {
        code: u.code, status: u.status, agent: u.agent, source: u.source,
        created_at: u.created_at, updated_at: u.updated_at, updated_by: u.updated_by,
        published_at: u.published_at, mine: u.mine, d: d, n: n,
        priv: u.priv ? { owner_name: u.priv.owner_name, owner_phone: u.priv.owner_phone,
                         owner_phone2: u.priv.owner_phone2, owner_price: u.priv.owner_price } : null,
        ch: u.ch
      };
      const i = S.rows.findIndex(r => String(r.code) === String(code));
      if (i >= 0) S.rows[i] = row; else S.rows.unshift(row);
      if (DARAK.forgetLive) DARAK.forgetLive();
      return u;
    });
  }

  /* ============================================================ FILTERING */
  function matches(r, ignoreTab) {
    const d = r.d || {};
    if (!ignoreTab && S.tab !== 'all' && r.status !== S.tab) return false;
    const f = S.f;
    if (f.purpose && d.purpose !== f.purpose) return false;
    if (f.type && d.type !== f.type) return false;
    if (f.city && d.city !== f.city) return false;
    if (f.phase && d.phase !== f.phase) return false;
    if (f.beds) {
      const b = Number(d.beds || 0);
      if (f.beds === '5' ? b < 5 : b !== Number(f.beds)) return false;
    }
    const p = priceOf(d);
    if (f.pmin && !(p >= toNum(f.pmin))) return false;
    if (f.pmax && !(p && p <= toNum(f.pmax))) return false;
    if (f.who === 'me' && !(S.me && String(r.agent || '').toLowerCase() === String(S.me.label).toLowerCase())) return false;
    if (f.who === 'none' && r.agent) return false;
    if (f.who && f.who !== 'me' && f.who !== 'none' && String(r.agent || '').toLowerCase() !== f.who.toLowerCase()) return false;
    if (f.check && !(d.check && r.status === 'live')) return false;
    if (f.missing && !missingOf(Object.assign({}, d, { nimg: r.n })).length) return false;
    if (S.q) {
      const q = digits(S.q).trim().toLowerCase();
      const qd = phoneKey(q);
      const hay = [r.code, d.ref, d.title_ar, d.title_en, r.agent, agentName(r.agent), d.phase, d.sub,
                   r.priv && r.priv.owner_name].join(' ').toLowerCase();
      let hit = q.split(/\s+/).every(w => hay.indexOf(w) >= 0);
      if (!hit && qd.length >= 5 && r.priv) {
        hit = [r.priv.owner_phone, r.priv.owner_phone2].some(x => x && phoneKey(x).indexOf(qd) >= 0);
      }
      if (!hit) return false;
    }
    return true;
  }
  function sorted(list) {
    const by = {
      updated: (a, b) => String(b.updated_at).localeCompare(String(a.updated_at)),
      added: (a, b) => String((b.d || {}).added || '').localeCompare(String((a.d || {}).added || '')),
      price_up: (a, b) => (priceOf(a.d) || 9e15) - (priceOf(b.d) || 9e15),
      price_down: (a, b) => (priceOf(b.d) || 0) - (priceOf(a.d) || 0),
      code: (a, b) => Number(a.code) - Number(b.code)
    }[S.sort] || null;
    return by ? list.slice().sort(by) : list;
  }

  /* ============================================================ DRAWING */
  function gate() {
    const gateEl = $('#staff-gate'), page = $('#staff-page');
    const signedIn = A.require(A.STAFF, gateEl, page);
    return signedIn;
  }

  function note(html) {
    const n = $('#inv-note'), w = $('#inv-work');
    if (n) { n.innerHTML = html || ''; n.hidden = !html; }
    if (w) w.hidden = !!html;
  }

  function draw() {
    if (!gate()) return;
    if (!$('#inv-note')) return;
    if (!(C && C.atDesk && C.atDesk())) {
      return note('<div class="note note--plain"><strong>' + esc(T('المخزون محتاج دخول باسمك', 'The inventory needs you signed in by name')) +
        '</strong><p>' + esc(T('الجهاز ده داخل بالطريقة القديمة. اخرج وادخل تاني باسمك وباسورد الموقع عشان تشوف الوحدات وتعدّلها.',
          'This device is signed in the old way. Sign out and back in with your name and the site password to see and edit the units.')) + '</p></div>');
    }
    if (S.state === 'idle') return load();
    if (S.state === 'loading' && !S.rows.length) {
      return note('<div class="skel"><span></span><span></span><span></span><span></span></div>');
    }
    if (S.state === 'error') {
      return note('<div class="note note--plain"><p>' + esc(T('مقدرناش نجيب الوحدات دلوقتي. اتأكد من النت وجرّب تاني.',
        'Could not load the units. Check the connection and try again.')) +
        '</p><button class="btn btn--sm" type="button" data-retry>' + esc(T('جرّب تاني', 'Try again')) + '</button></div>');
    }
    note('');
    fillFilters();
    drawHead();
    drawTabs();
    drawList();
  }

  function drawHead() {
    const me = S.me || {};
    const nm = $('#inv-who');
    if (nm) nm.textContent = ar() ? (me.name_ar || '') : (me.name_en || '');
    const n = s => S.rows.filter(r => r.status === s).length;
    const line = $('#inv-line');
    if (line) {
      line.innerHTML = T(
        num(S.rows.length) + ' وحدة · ' + num(n('live')) + ' معروضة · ' + num(n('review')) + ' مستنية مراجعة · ' + num(n('draft')) + ' مسودة',
        num(S.rows.length) + ' units · ' + num(n('live')) + ' live · ' + num(n('review')) + ' waiting for review · ' + num(n('draft')) + ' drafts').split(' · ').map(x => '<span>' + esc(x) + '</span>').join(' · ');
    }
    const ex = $('#inv-export');
    if (ex) ex.hidden = !may('export');
    const own = $('[data-owner-only]');
    if (own) own.hidden = me.role !== 'owner';
  }

  function drawTabs() {
    countFilters();
    const box = $('#inv-tabs');
    if (!box) return;
    const base = S.rows.filter(r => matches(r, true));
    box.innerHTML = TABS.map(k => {
      const c = k === 'all' ? base.length : base.filter(r => r.status === k).length;
      if (k !== 'all' && k !== 'live' && k !== 'review' && k !== 'draft' && !c && S.tab !== k) return '';
      const word = k === 'all' ? T('الكل', 'All') : pick(STATUS, k);
      return '<button type="button" class="chip inv-tab inv-tab--' + k + '" data-tab="' + k + '" aria-pressed="' + (S.tab === k) + '">' +
        esc(word) + ' <span class="chip__n">' + num(c) + '</span></button>';
    }).join('');
  }

  function thumb(r) {
    const d = Object.assign({}, r.d);
    if (!(d.imgs || []).length) return '<span class="inv-ph inv-ph--none">' + icon('camera') + '</span>';
    return '<img class="inv-ph" loading="lazy" alt="" src="' + esc(DARAK.photoUrl(d, 0, 'card')) + '">';
  }

  function statusPill(s) {
    return '<span class="ust ust--' + esc(s) + '">' + esc(pick(STATUS, s)) + '</span>';
  }

  /* Any site the owner added, not just the first four: its name comes from the
     list of sites, and the four are only there until that has arrived. */
  function chName(k) {
    const c = CHANNELS.filter(x => x[0] === k)[0], n = window.DARAK_SPREAD ? DARAK_SPREAD.name(k) : k;
    return n !== k ? n : c ? (ar() ? c[1] : c[2]) : k;
  }
  function chDots(r) {
    const ch = r.ch || {};
    return Object.keys(ch).filter(k => ch[k] && ch[k].wanted).map(k => {
      const st = ch[k].state === 'sending' ? 'queued' : ch[k].state;
      return '<span class="inv-chd inv-chd--' + esc(st) + '" title="' + esc(chName(k) + ': ' + (st === 'waiting' ? T('مختارة، لسه منزلتش', 'Chosen, not up yet') : pick(CH_STATE, st))) + '">' + esc(chName(k).slice(0, 1)) + '</span>';
    }).join('');
  }

  function drawList() {
    const box = $('#inv-list');
    if (!box) return;
    const list = sorted(S.rows.filter(r => matches(r)));
    const count = $('#inv-count');
    if (count) {
      const k = list.length;
      count.textContent = T(k === 1 ? 'وحدة واحدة مطابقة' : k === 2 ? 'وحدتين مطابقتين' : num(k) + (k <= 10 ? ' وحدات مطابقة' : ' وحدة مطابقة'),
                            num(k) + (k === 1 ? ' matching unit' : ' matching units')) +
        (S.rows.length !== list.length ? T(' من ' + num(S.rows.length), ' of ' + num(S.rows.length)) : '');
    }
    if (!list.length) {
      box.innerHTML = '<p class="wsempty">' + esc(T('مفيش وحدات بالشروط دي.', 'No units match.')) + '</p>';
      return;
    }
    const rows = list.slice(0, S.shown).map(r => {
      const d = r.d || {};
      const spec = [DARAK.typeLabel(d.type),
                    d.beds ? T(d.beds + ' غرف', d.beds + ' bed') : '',
                    d.area ? num(d.area) + T(' م²', ' m²') : ''].filter(Boolean).join(' · ');
      const miss = missingOf(Object.assign({}, d, { nimg: r.n }));
      return '<tr data-code="' + esc(r.code) + '" tabindex="0">' +
        '<td class="inv-c-ph">' + thumb(r) + '</td>' +
        '<td class="inv-c-main"><b class="inv-t">' + esc(titleOf(d)) + '</b>' +
          '<span class="inv-s">' + esc(spec) + '</span>' +
          '<span class="inv-s inv-s--m"><span dir="ltr">#' + esc(r.code) + '</span> · ' + esc(placeOf(d)) + '</span>' +
          (r.priv && (r.priv.owner_name || r.priv.owner_phone)
            ? '<span class="inv-s inv-own">' + icon('key') + esc([r.priv.owner_name, r.priv.owner_phone].filter(Boolean).join(' · ')) + '</span>' : '') +
        '</td>' +
        '<td class="inv-c-code" dir="ltr">' + esc(r.code) + '</td>' +
        '<td class="inv-c-place">' + esc(placeOf(d)) + '</td>' +
        '<td class="inv-c-price"><b>' + esc(priceText(d)) + '</b></td>' +
        '<td class="inv-c-who">' + esc(agentName(r.agent)) + '</td>' +
        '<td class="inv-c-st">' + statusPill(r.status) +
          (d.check && r.status === 'live' ? '<span class="inv-miss">' + esc(T('محتاجة تأكيد', 'To confirm')) + '</span>' : '') +
          (miss.length && (r.status === 'draft' || r.status === 'review')
            ? '<span class="inv-miss" title="' + esc(miss.map(m => pick(MISSING, m)).join('، ')) + '">' +
              esc(T('ناقص ' + miss.length, miss.length + ' missing')) + '</span>' : '') +
          (chDots(r) ? '<span class="inv-chs">' + chDots(r) + '</span>' : '') + '</td>' +
        '<td class="inv-c-when">' + esc(when(r.updated_at)) + '</td>' +
      '</tr>';
    }).join('');
    box.innerHTML =
      '<div class="inv-tablewrap"><table class="ctable inv-table">' +
        '<thead><tr>' +
          '<th class="inv-c-ph"><span class="sr-only">' + esc(T('صورة', 'Photo')) + '</span></th>' +
          '<th class="inv-c-main">' + esc(T('الوحدة', 'Unit')) + '</th>' +
          '<th class="inv-c-code">' + esc(T('الكود', 'Code')) + '</th>' +
          '<th class="inv-c-place">' + esc(T('المكان', 'Where')) + '</th>' +
          '<th class="inv-c-price">' + esc(T('السعر', 'Price')) + '</th>' +
          '<th class="inv-c-who">' + esc(T('المسؤول', 'Consultant')) + '</th>' +
          '<th class="inv-c-st">' + esc(T('الحالة', 'Status')) + '</th>' +
          '<th class="inv-c-when">' + esc(T('آخر تعديل', 'Changed')) + '</th>' +
        '</tr></thead><tbody>' + rows + '</tbody></table></div>' +
      (list.length > S.shown
        ? '<p class="inv-more"><button class="btn btn--ghost" type="button" data-more>' +
          esc(T('اعرض ' + num(Math.min(60, list.length - S.shown)) + ' كمان', 'Show ' + num(Math.min(60, list.length - S.shown)) + ' more')) +
          '</button></p>' : '');
  }

  /* On a phone the eleven filters are folded behind one button that says how many are in use. */
  function countFilters() {
    const b = $('#inv-fn'); if (!b) return;
    const n = Object.keys(S.f).filter(k => S.f[k] && k !== 'status').length;
    b.hidden = !n; b.textContent = n;
  }

  function fillFilters() {
    const f = $('#inv-filters');
    const key = I18N.lang + ':' + S.mates.length;
    if (!f || f.dataset.done === key) return;
    f.dataset.done = key;
    const opt = (v, t, sel) => '<option value="' + esc(v) + '"' + (sel ? ' selected' : '') + '>' + esc(t) + '</option>';
    const list = (name, items, all) => {
      const el = f.querySelector('[name="' + name + '"]');
      if (!el) return;
      el.innerHTML = opt('', all, !S.f[name]) + items.map(x => opt(x.id, I18N.pick(x), S.f[name] === x.id)).join('');
    };
    list('purpose', D().purposes, T('كل الأغراض', 'Any purpose'));
    list('type', D().types, T('كل الأنواع', 'Any type'));
    list('city', D().cities, T('كل المدن', 'Any city'));
    list('phase', D().phases, T('كل المجموعات', 'Any group'));
    const beds = f.querySelector('[name="beds"]');
    if (beds) beds.innerHTML = opt('', T('أي عدد غرف', 'Any bedrooms'), !S.f.beds) +
      ['1', '2', '3', '4', '5'].map(b => opt(b, b === '5' ? '5+' : b, S.f.beds === b)).join('');
    const who = f.querySelector('[name="who"]');
    if (who) who.innerHTML = opt('', T('كل المسؤولين', 'Everyone'), !S.f.who) +
      opt('me', T('وحداتي أنا', 'Mine'), S.f.who === 'me') + opt('none', T('من غير مسؤول', 'Unassigned'), S.f.who === 'none') +
      S.mates.map(m => opt(m.label, ar() ? m.name_ar : m.name_en, S.f.who === m.label)).join('');
    const sort = f.querySelector('[name="sort"]');
    if (sort) sort.innerHTML = [
      ['updated', T('آخر تعديل', 'Last changed')], ['added', T('الأحدث إضافة', 'Newest listed')],
      ['price_up', T('السعر: الأقل الأول', 'Price: low first')], ['price_down', T('السعر: الأعلى الأول', 'Price: high first')],
      ['code', T('الكود', 'Code')]
    ].map(x => opt(x[0], x[1], S.sort === x[0])).join('');
  }

  /* ============================================================ THE DRAWER */
  let layer = null;
  function buildLayer() {
    if (layer) return;
    layer = document.createElement('div');
    layer.className = 'ws-layer';
    layer.innerHTML = '<div class="scrim" hidden data-scrim></div>' +
      '<aside class="drawer2 inv-dr" hidden role="dialog" aria-modal="true"><div class="drawer2__body" id="inv-dr"></div></aside>';
    document.body.appendChild(layer);
  }

  /* An owner sent their unit from the site. The form opens with what they
     wrote, theirs to be checked: nothing is saved until somebody saves it. */
  function openRequest(id) {
    C.deskRequests('open', 500).then(o => {
      const r = ((o && o.rows) || []).filter(x => String(x.id) === String(id))[0];
      if (!r) { DARAK.toast(T('الطلب ده مش في القائمة. ممكن يكون اتقفل.', 'That request is not in the list. It may be closed.')); return; }
      if (r.listing_code) { openUnit(r.listing_code); return; }
      openUnit(null, r);
    });
  }
  function fromRequest(r) {
    const d = { city: r.city || 'madinaty', availability: 'now', amenities: [] }, m = Number(r.budget) || 0;
    ['purpose', 'type', 'phase', 'floor', 'finishing', 'view', 'aspect', 'furnished'].forEach(k => { if (r[k]) d[k] = r[k]; });
    ['area', 'beds', 'baths'].forEach(k => { if (Number(r[k])) d[k] = Number(r[k]); });
    if (m && /^rent/.test(r.purpose || '')) d.rent = { monthly: m };
    else if (m && r.purpose === 'sale_installment') d.installment = { total: m };
    else if (m) d.price = m;
    return { data: d, priv: { owner_name: r.name || '', owner_phone: r.phone || '', owner_price: m || '',
      notes: [T('من طلب المالك على الموقع ', 'From the owner\u2019s request on the site ') + r.ref, r.model ? T('النموذج ', 'Model ') + r.model : '', r.message || ''].filter(Boolean).join('\n') } };
  }

  function openUnit(code, req) {
    buildLayer();
    S.dirty = false; S.fileDesc = null; S.req = req ? req.id : null; S.filled = ''; S.openMore = {};
    const body = $('#inv-dr');
    $('.inv-dr').hidden = false;
    $('[data-scrim]', layer).hidden = false;
    document.body.classList.add('ws-locked');
    if (code === null) {
      S.open = { code: null, status: 'draft', data: { city: 'madinaty', availability: 'now', amenities: [] },
                 agent: S.me ? S.me.label : '', mine: true, may_private: true, priv: {}, ch: {}, history: [], missing: [] };
      if (req) { Object.assign(S.open, fromRequest(req)); S.dirty = true; }
      if (location.hash !== '#new') history.replaceState(null, '', '#new');
      drawDrawer();
      return;
    }
    body.innerHTML = '<div class="skel"><span></span><span></span><span></span></div>';
    history.replaceState(null, '', '#unit=' + code);
    C.deskUnit(code).then(u => {
      if (!u || u.ok === false) {
        body.innerHTML = '<div class="inv-none"><p>' + esc(u && u.why === 'nosuch'
          ? T('مفيش وحدة بالكود ' + code + ' في المخزون. راجع الرقم، أو دوّر عليها باسمها أو مكانها.', 'There is no unit ' + code + ' in the inventory. Check the number, or search by name or place.') : T('مقدرناش نفتح الوحدة. اتأكد من النت وجرّب تاني.', 'Could not open the unit. Check your connection and try again.')) + '</p>' +
          '<button type="button" class="btn btn--sm btn--ghost" data-close>' + esc(T('ارجع للمخزون', 'Back to the inventory')) + '</button></div>';
        return;
      }
      S.open = u;
      /* Imported units keep their long text in assets/data/desc until the
         first edit. Show it, so nobody "fills in" a description that is
         already there. */
      if (u.source === 'pf-import' && !u.desc_ar && !u.desc_en) {
        fetch('assets/data/desc/' + encodeURIComponent(code) + '.json').then(r => (r.ok ? r.json() : null)).then(x => {
          if (x && S.open && String(S.open.code) === String(code)) {
            S.fileDesc = { ar: x.ar || '', en: x.en || '' };
            if (!S.dirty) drawDrawer();
          }
        }).catch(() => { });
      }
      drawDrawer();
    });
  }

  function closeUnit(force) {
    if (!layer) return;
    if (S.dirty && !force && !window.confirm(T('فيه تعديلات مش محفوظة. تقفل من غير ما تحفظ؟', 'There are unsaved changes. Close without saving?'))) return;
    $('.inv-dr').hidden = true;
    $('[data-scrim]', layer).hidden = true;
    document.body.classList.remove('ws-locked');
    S.open = null; S.dirty = false;
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  }

  function canEdit() {
    const u = S.open;
    return !!(u && (u.code === null || u.mine));
  }

  /* ---- form pieces ---- */
  function sel(name, items, value, blank, dis) {
    return '<select class="input input--sm" name="' + name + '"' + (dis ? ' disabled' : '') + '>' +
      '<option value="">' + esc(blank || '\u2014') + '</option>' +
      (items || []).map(x => '<option value="' + esc(x.id) + '"' + (String(value) === String(x.id) ? ' selected' : '') + '>' + esc(I18N.pick(x)) + '</option>').join('') +
      '</select>';
  }
  function inp(name, value, opts) {
    const o = opts || {};
    return '<input class="input input--sm" name="' + name + '" value="' + esc(value === null || value === undefined ? '' : value) + '"' +
      (o.type ? ' type="' + o.type + '"' : '') + (o.num ? ' inputmode="numeric" dir="ltr"' : '') +
      (o.ltr ? ' dir="ltr"' : '') + (o.ph ? ' placeholder="' + esc(o.ph) + '"' : '') +
      (o.dis ? ' disabled' : '') + ' autocomplete="off">';
  }
  function row(label, ctl, cls) {
    return '<label class="logf__row' + (cls ? ' ' + cls : '') + '"><span class="logf__l">' + esc(label) + '</span>' + ctl + '</label>';
  }
  function money(v) { return v ? Number(v).toLocaleString('en-US') : ''; }

  function drawDrawer() {
    const u = S.open;
    const body = $('#inv-dr');
    if (!u || !body) return;
    const d = u.data || {};
    const ed = canEdit();
    const dis = !ed;
    const isNew = u.code === null;
    const descAr = u.desc_ar || (S.fileDesc ? S.fileDesc.ar : '') || '';
    const descEn = u.desc_en || (S.fileDesc ? S.fileDesc.en : '') || '';
    const inst = d.installment || {};
    const g = groupOf(d);
    const priv = u.priv || {};
    const missing = isNew ? missingOf(d) : (u.missing || []);
    const publicNow = ['live', 'reserved', 'sold', 'rented', 'withdrawn'].indexOf(u.status) >= 0;

    const head =
      '<header class="dr__h"><div>' +
        '<h2 class="dr__name">' + esc(isNew ? T('وحدة جديدة', 'New unit') : titleOf(d)) + '</h2>' +
        '<p class="dr__sub">' + (isNew ? '' : '<span dir="ltr">#' + esc(u.code) + '</span> · ') + statusPill(u.status) +
          (u.agent ? ' · ' + esc(agentName(u.agent)) : '') +
          (publicNow && !isNew ? ' · <a href="' + esc(DARAK.propertyUrl(u.code)) + '" target="_blank" rel="noopener">' + esc(T('افتحها على الموقع', 'Open on the site')) + '</a>' : '') +
        '</p></div>' +
        '<button type="button" class="dr__x" data-close aria-label="' + esc(T('اقفل', 'Close')) + '">' + icon('close') + '</button>' +
      '</header>';

    const notMine = !ed
      ? '<p class="note note--plain inv-ro">' + esc(T((u.agent ? 'الوحدة دي مع ' + agentName(u.agent) : 'الوحدة دي لسه من غير مسؤول') + '. تقدر تشوفها بس، التعديل لصاحبها أو لحد عنده صلاحية "يعدّل على شغل غيره".',
          (u.agent ? 'This unit is ' + agentName(u.agent) + '\u2019s.' : 'This unit has no consultant yet.') + ' You can look; editing is for them or for someone allowed to edit others\u2019 work.')) + '</p>' : '';

    const missBox = missing.length
      ? '<div class="inv-missbox">' + icon('file') + '<span>' + esc(T('ناقص قبل النشر: ', 'Missing before it can go live: ')) +
        '<b>' + esc(missing.map(m => pick(MISSING, m)).join('، ')) + '</b></span></div>' : '';

    const acts = isNew ? '' : statusActions(u);

    /* The boxes nobody can do without are open; the rest are one press away,
       and the line says how many of them are filled, so nothing is hidden. */
    const more = (key, names, inner) => {
      const n = names.filter(k => k).length;
      return '<details class="invf__more" data-more-k="' + key + '"' + (S.openMore && S.openMore[key] ? ' open' : '') + '><summary>' + icon('chevron') + '<span>' + esc(T('تفاصيل أكتر (اختيارية)', 'More details (optional)')) + '</span><small>' +
        esc(n ? T('مكتوب منها ' + n + ' من ' + names.length, n + ' of ' + names.length + ' filled in') : T('لسه فاضية', 'still empty')) + '</small></summary><div class="logf__grid logf__grid--4">' + inner + '</div></details>';
    };
    const paste = ed ? '<details class="invp"' + (isNew && !d.type ? ' open' : '') + '><summary>' + icon('sparkle') + '<span>' + esc(T('عندك رسالة المالك أو الإعلان؟ الزقها والخانات تتملي لوحدها', 'Have the owner\u2019s message or the advert? Paste it and the boxes fill themselves')) + '</span></summary>' +
      '<textarea class="input" rows="4" data-paste placeholder="' + esc(T('مثال: شقة للبيع B12 مساحة 133 متر 3 غرف 2 حمام الدور الرابع فيو جاردن السعر 6.5 مليون 010xxxxxxxx', 'e.g. apartment for sale B12 133 sqm 3 bedrooms 2 baths garden view 6.5 million 010xxxxxxxx')) + '" aria-label="' + esc(T('الرسالة', 'The message')) + '"></textarea>' +
      '<div class="invp__go"><button type="button" class="btn btn--sm btn--gold" data-paste-go>' + icon('sparkle') + '<span>' + esc(T('املا الخانات', 'Fill the boxes')) + '</span></button><small>' + esc(T('بيملا الفاضي بس، وعمره ما بيمسح حاجة كتبتها. راجع بعده.', 'It fills only what is empty and never wipes what you wrote. Check it afterwards.')) + '</small></div></details>' +
      (S.filled ? '<p class="invp__ok">' + icon('check') + '<span>' + esc(S.filled) + '</span></p>' : '') : '';
    const cl = !isNew && ed && window.DARAK_ADVERT ? DARAK_ADVERT.clash(d) : [];
    const clashBox = cl.map(c => {
      const nm = v => c.k === 'type' ? DARAK.typeLabel(v) : c.k === 'phase' ? DARAK.label(D().phases, v) : num(v) + T(' م²', ' m²');
      return '<div class="inv-missbox inv-clash">' + icon('flag') + '<span>' + esc(T('العنوان بيقول ', 'The title says ')) + '<b>' + esc(nm(c.says)) + '</b>' + esc(T('، والمسجّل ', ', the record says ')) + '<b>' + esc(nm(c.has)) + '</b>' + esc(T('. العميل اللي بيفلتر مش هيلاقيها.', '. A customer who filters will not find it.')) + '</span>' +
        '<button type="button" class="ibtn" data-clash="' + c.k + '" data-says="' + esc(c.says) + '">' + esc(T('خليها ', 'Make it ') + nm(c.says)) + '</button></div>';
    }).join('');

    /* What the advert says that the record does not (facts.js): the floor and the
       finishing sit in the text, and the boxes a customer filters by are empty. */
    const F = !isNew && ed && window.DARAK_FACTS && DARAK_FACTS[u.code] || {};
    const LIST = { floor: 'floors', finishing: 'finishings', phase: 'phases' };
    const say1 = k => (FIELD[k] ? pick(FIELD, k) : k) + ': ' + (LIST[k] ? DARAK.label(D()[LIST[k]], String(F[k])) : k === 'garden' ? (F[k] > 1 ? num(F[k]) + T(' م²', ' m²') : T('أيوه', 'yes')) : k === 'booked' && F[k] < 2 ? T('قديم', 'old') : F[k]);
    const fresh = AD_FACTS.filter(k => F[k] !== undefined && (d[k] === undefined || d[k] === null || d[k] === ''));
    const factBox = fresh.length ? '<div class="inv-missbox inv-facts">' + icon('sparkle') + '<span>' + esc(T('الإعلان نفسه كاتب الحاجات دي، وخاناتها فاضية: ', 'The advert itself says these, and their boxes are empty: ')) + '<b>' + esc(fresh.map(say1).join('، ')) + '</b></span>' +
      '<button type="button" class="ibtn" data-facts="' + fresh.join(',') + '">' + esc(T('حطّهم في الخانات', 'Put them in the boxes')) + '</button></div>' : '';

    /* Recorded as cash, and its own text says instalments are left: the commonest
       mistake in the inventory, and the one customers complain about most. */
    const y = F.pay, m1 = v => num(v) + T(' ج.م', ' EGP');
    const payBox = !(y && d.purpose === 'sale_cash' && Number(d.price) === y.at) ? '' : '<div class="inv-missbox inv-clash">' + icon('flag') + '<span>' +
      esc(T('مسجّلة كاش بـ ', 'Recorded as cash at ')) + '<b>' + esc(m1(y.at)) + '</b>' +
      esc(y.is === 'now' ? T('، والإعلان بيقول إن ده المطلوب دلوقتي بس، وعليها أقساط بعده. العميل بيفتكر إن ده السعر كله.', ', and the advert says that is only what is needed now, with instalments after it. A customer takes it for the whole price.')
        : y.is === 'ask' ? T('، والإعلان بيقول إن عليها أقساط. اسأل المالك: السعر ده شامل الباقي ولا لأ؟', ', and the advert says instalments are left. Ask the owner: does this price include them?')
        : T('، والإعلان بيقول إن ده الإجمالي وفيه أقساط باقية.', ', and the advert says that is the total, with instalments left.')) + '</span>' +
      (y.is === 'now' ? '<button type="button" class="ibtn" data-pay="now">' + esc(T('خليها تقسيط', 'Make it instalments')) + '</button>'
        : y.is === 'ask' ? '<button type="button" class="ibtn" data-pay="total">' + esc(T('شامل الباقي', 'It includes them')) + '</button><button type="button" class="ibtn" data-pay="now">' + esc(T('ده المطلوب دلوقتي بس', 'It is only what is needed now')) + '</button>'
        : '<button type="button" class="ibtn" data-pay="total">' + esc(T('خليها تقسيط', 'Make it instalments')) + '</button>') + '</div>';

    const sectUnit =
      '<section class="invf__sec"><h3 class="logf__h">' + esc(T('الوحدة', 'The unit')) + '</h3>' +
      '<div class="logf__grid logf__grid--4">' +
        row(T('الغرض', 'Purpose'), sel('purpose', D().purposes, d.purpose, T('اختار', 'Choose'), dis)) +
        row(T('النوع', 'Type'), sel('type', D().types, d.type, T('اختار', 'Choose'), dis)) +
        row(T('المدينة', 'City'), sel('city', D().cities, d.city, T('اختار', 'Choose'), dis)) +
        row(T('المجموعة', 'Group'), sel('phase', D().phases.filter(p => !d.city || !p.city || p.city === d.city), d.phase, '\u2014', dis)) +
        row(T('المساحة م²', 'Area m²'), inp('area', d.area, { num: true, dis: dis })) +
        row(T('الغرف', 'Bedrooms'), inp('beds', d.beds, { num: true, dis: dis })) +
        row(T('الحمامات', 'Bathrooms'), inp('baths', d.baths, { num: true, dis: dis })) +
        row(T('الدور', 'Floor'), sel('floor', D().floors, d.floor, '\u2014', dis)) +
      '</div>' + more('unit', [d.finishing, d.view, d.aspect, d.furnished, d.garden, d.model, d.cluster, d.booked, d.land_area, d.sub, d.availability, d.ref],
        row(T('التشطيب', 'Finishing'), sel('finishing', D().finishings, d.finishing, '\u2014', dis)) +
        row(T('الفيو', 'View'), sel('view', D().views, d.view, '\u2014', dis)) +
        row(T('الاتجاه', 'Aspect'), sel('aspect', D().aspects, d.aspect, '\u2014', dis)) +
        row(T('الفرش', 'Furnishing'), sel('furnished', D().furnishings, d.furnished, '\u2014', dis)) +
        row(T('حديقة خاصة م²', 'Own garden m²'), inp('garden', d.garden, { num: true, ph: T('مش عارف المساحة؟ اكتب 1', 'size unknown? write 1'), dis: dis })) +
        row(T('النموذج', 'Model'), inp('model', d.model, { ph: '200', ltr: true, dis: dis })) +
        row(T('رقم المجموعة', 'Group number'), inp('cluster', d.cluster, { num: true, ph: '87', dis: dis })) +
        row(T('سنة الحجز', 'Year booked'), inp('booked', Number(d.booked) > 1 ? d.booked : '', { num: true, ph: '2019', dis: dis })) +
        row(T('مساحة الأرض م²', 'Land m²'), inp('land_area', d.land_area, { num: true, dis: dis })) +
        row(T('جزء المجموعة', 'Sub-area'), inp('sub', d.sub, { ph: 'VG3', ltr: true, dis: dis })) +
        row(T('الاستلام', 'Handover'), '<select class="input input--sm" name="availability"' + (dis ? ' disabled' : '') + '>' +
          '<option value="">\u2014</option><option value="now"' + (d.availability === 'now' ? ' selected' : '') + '>' + esc(T('فوري', 'Ready now')) + '</option></select>') +
        row(T('مرجع الإعلان', 'Advert ref'), inp('ref', d.ref, { ltr: true, dis: dis }))) +
      '</section>';

    const sectPrice =
      '<section class="invf__sec"><h3 class="logf__h">' + esc(T('السعر', 'Price')) + '</h3>' +
      '<div class="logf__grid logf__grid--4">' +
        row(T('السعر كاش (ج.م)', 'Cash price (EGP)'), inp('price', money(d.price), { num: true, dis: dis }), 'inv-p inv-p--sale_cash') +
        row(T('السعر كله (الإجمالي)', 'Whole price (total)'), inp('i_total', money(inst.total), { num: true, dis: dis }), 'inv-p inv-p--sale_installment') +
        row(T('المطلوب دلوقتي', 'Needed now'), inp('i_down', money(inst.down), { num: true, dis: dis }), 'inv-p inv-p--sale_installment') +
        row(T('الباقي أقساط', 'Left in instalments'), inp('i_left', money(inst.left), { num: true, dis: dis }), 'inv-p inv-p--sale_installment') +
        row(T('القسط الشهري', 'Monthly'), inp('i_monthly', money(inst.monthly), { num: true, dis: dis }), 'inv-p inv-p--sale_installment') +
        row(T('القسط السنوي', 'Yearly'), inp('i_yearly', money(inst.yearly), { num: true, dis: dis }), 'inv-p inv-p--sale_installment') +
        row(T('آخر قسط سنة كام', 'Last instalment, year'), inp('i_until', inst.until, { num: true, ph: '2034', dis: dis }), 'inv-p inv-p--sale_installment') +
        row(T('عدد السنين', 'Years'), inp('i_years', inst.years, { num: true, dis: dis }), 'inv-p inv-p--sale_installment') +
        row(T('الإيجار الشهري (ج.م)', 'Monthly rent (EGP)'), inp('rent', money(d.rent && d.rent.monthly), { num: true, dis: dis }), 'inv-p inv-p--rent') +
        '<label class="logf__row inv-check"><span class="logf__l">&nbsp;</span><span><input type="checkbox" name="ask"' + (d.ask ? ' checked' : '') + (dis ? ' disabled' : '') + '> ' +
          esc(T('السعر عند الطلب', 'Price on request')) + '</span></label>' +
      '</div>' +
      more('tier', [d.tier, d.tier_until, d.offer_ar],
        row(T('الترقية', 'Upgrade'), sel('tier', D().tiers.filter(t => t.id !== 'standard'), d.tier, T('عادي', 'Standard'), dis)) +
        row(T('آخر يوم للترقية', 'Upgrade ends'), inp('tier_until', d.tier_until, { type: 'date', dis: dis })) +
        row(T('عرض خاص (سطر قصير)', 'Special offer (one line)'), inp('offer_ar', d.offer_ar, { dis: dis }), 'inv-span2')) +
      '</section>';

    const sectAd =
      '<section class="invf__sec"><h3 class="logf__h">' + esc(T('الإعلان', 'The advert')) + '</h3>' +
        row(T('العنوان', 'Title'), inp('title_ar', d.title_ar, { dis: dis })) +
        row(T('العنوان بالإنجليزي', 'Title in English'), inp('title_en', d.title_en, { ltr: true, dis: dis })) +
        row(T('الوصف', 'Description'), '<textarea class="input" name="desc_ar" rows="6"' + (dis ? ' disabled' : '') + '>' + esc(descAr) + '</textarea>') +
        row(T('الوصف بالإنجليزي', 'Description in English'), '<textarea class="input" name="desc_en" rows="4" dir="ltr"' + (dis ? ' disabled' : '') + '>' + esc(descEn) + '</textarea>') +
        '<div class="logf__row"><span class="logf__l">' + esc(T('المميزات', 'Features')) + '</span><div class="invf__amen">' +
          D().amenities.map(a => '<label><input type="checkbox" name="amen" value="' + esc(a.id) + '"' +
            ((d.amenities || []).indexOf(a.id) >= 0 ? ' checked' : '') + (dis ? ' disabled' : '') + '> ' + esc(I18N.pick(a)) + '</label>').join('') +
        '</div></div>' +
      '</section>';

    const imgs = d.imgs || [];
    const sectPhotos =
      '<section class="invf__sec"><h3 class="logf__h">' + esc(T('الصور', 'Photos')) + ' <small>(' + num(imgs.length) + ')</small></h3>' +
      '<div class="invf__photos">' + imgs.map((x, i) =>
        '<figure class="invf__ph' + (i === 0 ? ' is-first' : '') + '"><img loading="lazy" alt="" src="' + esc(DARAK.photoUrl(d, i, 'card')) + '">' +
        (ed ? '<figcaption>' +
          (i ? '<button type="button" data-ph-first="' + i + '" title="' + esc(T('خليها الأولى', 'Make it the first')) + '">' + icon('star') + '</button>' : '<span class="invf__first">' + esc(T('الأولى', 'First')) + '</span>') +
          '<button type="button" data-ph-del="' + i + '" title="' + esc(T('شيلها', 'Remove')) + '">' + icon('close') + '</button></figcaption>' : '') +
        '</figure>').join('') + '</div>' +
      (ed ? '<div class="inv-addph">' + inp('ph_url', '', { ltr: true, ph: 'https://…/photo.jpg' }) +
        '<button class="btn btn--sm btn--ghost" type="button" data-ph-add>' + esc(T('ضيف صورة بلينك', 'Add a photo by link')) + '</button></div>' +
        '<p class="u-small u-muted">' + esc(T('رفع الصور من الجهاز جاي في الخطوة الجاية. لحد دلوقتي: لينك صورة على النت.',
          'Uploading photos from the device comes next. For now: a link to a photo online.')) + '</p>' : '') +
      '</section>';

    const sectOwner = u.may_private
      ? '<section class="invf__sec invf__sec--priv"><h3 class="logf__h">' + icon('key') + ' ' + esc(T('المالك (داخلي)', 'The owner (internal)')) + '</h3>' +
        '<p class="u-small u-muted">' + esc(T('ده عمره ما بيظهر على الموقع، ولا لأي حد في الفريق غير صاحب الوحدة واللي بيشوف شغل الكل.',
          'Never shown on the site, nor to anyone in the team except this unit\u2019s consultant and those who see everybody\u2019s work.')) + '</p>' +
        '<div class="logf__grid logf__grid--4">' +
          row(T('اسم المالك', 'Owner name'), inp('owner_name', priv.owner_name, { dis: dis })) +
          row(T('تليفون المالك', 'Owner phone'), inp('owner_phone', priv.owner_phone, { ltr: true, type: 'tel', dis: dis })) +
          row(T('تليفون تاني', 'Second phone'), inp('owner_phone2', priv.owner_phone2, { ltr: true, type: 'tel', dis: dis })) +
          row(T('سعر المالك (صافي)', 'Owner\u2019s price (net)'), inp('owner_price', money(priv.owner_price), { num: true, dis: dis })) +
          row(T('العمولة', 'Commission'), inp('commission', priv.commission, { ph: T('مثلاً 1%', 'e.g. 1%'), dis: dis })) +
          row(T('المفتاح بيتساب فين', 'Where the key is kept'), inp('keys_with', priv.keys_with, { dis: dis })) +
        '</div>' +
        row(T('ملاحظات', 'Notes'), '<textarea class="input" name="notes" rows="3"' + (dis ? ' disabled' : '') + '>' + esc(priv.notes || '') + '</textarea>') +
        '</section>'
      : '<section class="invf__sec invf__sec--priv"><h3 class="logf__h">' + icon('key') + ' ' + esc(T('المالك (داخلي)', 'The owner (internal)')) + '</h3>' +
        '<p class="u-small u-muted">' + esc(T('بيانات المالك بتظهر لصاحب الوحدة واللي بيشوف شغل الكل بس.', 'The owner\u2019s details are shown only to this unit\u2019s consultant and those who see everybody\u2019s work.')) + '</p></section>';

    const canAssign = may('edit_others');
    const sectWho =
      '<section class="invf__sec"><h3 class="logf__h">' + esc(T('المسؤول', 'Consultant')) + '</h3>' +
      '<select class="input input--sm" name="agent"' + (canAssign ? '' : ' disabled') + '>' +
        '<option value="">' + esc(T('من غير مسؤول', 'Unassigned')) + '</option>' +
        S.mates.map(m => '<option value="' + esc(m.label) + '"' + (String(u.agent || '').toLowerCase() === String(m.label).toLowerCase() ? ' selected' : '') + '>' +
          esc(ar() ? m.name_ar : m.name_en) + '</option>').join('') +
        (u.agent && !S.mates.some(m => String(m.label).toLowerCase() === String(u.agent).toLowerCase())
          ? '<option value="' + esc(u.agent) + '" selected>' + esc(u.agent) + '</option>' : '') +
      '</select>' +
      (canAssign ? '' : '<p class="u-small u-muted">' + esc(T('تغيير المسؤول لصاحب صلاحية "يعدّل على شغل غيره".', 'Changing the consultant needs "edit others\u2019 work".')) + '</p>') +
      '</section>';

    const sectHist = isNew ? '' : historyBlock(u);

    body.innerHTML = head + notMine + missBox + payBox + clashBox + factBox + (S.filled && !isNew ? '<p class="invp__ok">' + icon('check') + '<span>' + esc(S.filled) + '</span></p>' : '') + (isNew ? paste : '') + acts + (isNew ? '' : '<div id="inv-sp" class="inv-sp"></div><div id="inv-um" class="um"></div>') +
      '<form class="invf" novalidate>' + sectUnit + sectPrice + sectAd + sectPhotos + sectOwner + sectWho +
        (ed ? '<div class="invf__save"><button class="btn" type="submit" data-save>' + icon('check') + '<span>' +
          esc(isNew ? T('احفظ كمسودة', 'Save as draft') : T('احفظ التعديلات', 'Save changes')) + '</span></button>' +
          '<span class="u-small u-muted" data-savenote>' + esc(isNew ? T('بتتحفظ مسودة، ومش بتظهر على الموقع غير لما تتنشر.', 'Saved as a draft; it appears on the site only once published.') : '') + '</span></div>' : '') +
      '</form>' + sectHist + (isNew ? '' : '<div id="inv-old"></div>');
    showPriceFor(d.purpose);
    DARAK.hydrateIcons(body);
    if (!isNew) { drawMore(); drawSpread(u); }
  }

  /* --------------------------------------------------------------------
     THE UNIT'S DAY-TO-DAY: ITS KEY, WHO WANTS IT, WHAT TO TELL THE OWNER
     Folded, one line each, above the long form: these are what somebody
     opens a unit for on an ordinary day (0018).
     ------------------------------------------------------------------ */
  function fresh() { return !!(window.DARAK_TEAM && DARAK_TEAM.fresh && DARAK_TEAM.fresh()); }
  function dayWord(k) { return new Date(String(k).slice(0, 10) + 'T12:00:00Z').toLocaleDateString(ar() ? 'ar-EG-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); }
  /* `again`: something was just saved. What is on the page stays, with the
     same sections open, until the new answer is here. */
  function drawMore(again) {
    const u = S.open, host = $('#inv-um');
    if (!u || !host) return;
    const code = u.code, m = S.more && S.more.code === code ? S.more : null;
    if (!m || again) {
      if (!m) S.more = { code: code };
      Promise.all([fresh() ? C.deskUnitMore(code, 30) : null, S.leads ? { ok: true, rows: S.leads } : C.deskLeads('all', 500)]).then(r => {
        if (!S.open || S.open.code !== code) return;
        if (r[1] && r[1].ok) S.leads = r[1].rows || [];
        S.more = { code: code, x: r[0] && r[0].ok ? r[0] : null, done: true };
        drawMore();
      });
    }
    if (m && again) return;
    const x = m && m.x, d = u.data || {}, open = {};
    $$('details[data-um]', host).forEach(e => { open[e.dataset.um] = e.open; });
    const fold = (k, ic, t, extra, inner) => '<details class="dsec" data-um="' + k + '"' + (open[k] ? ' open' : '') + '><summary>' + icon(ic) + esc(t) + (extra ? ' <span class="um__s">' + esc(extra) + '</span>' : '') + '</summary>' + inner + '</details>';
    const out = [];
    /* 1. the key */
    if (x) {
      const k = x.key, mine = k && k.person === x.me;
      out.push(fold('key', 'key', T('المفتاح', 'The key'), k ? T('مع ' + (mine ? 'ك إنت' : k.ar), 'with ' + (mine ? 'you' : k.en)).replace('مع ك إنت', 'معاك إنت') : T('محدش واخده', 'nobody has taken it'),
        '<p class="u-small u-muted">' + esc(k ? T('اتاخد ', 'Taken ') + when(k.at) + (k.note ? ' · ' + k.note : '') : T('لما تاخد المفتاح سجّلها هنا، عشان محدش يدوّر عليه.', 'When you take the key, say so here, so nobody has to look for it.')) + '</p>' +
        (k ? '' : '<input class="input input--sm" data-keynote maxlength="200" placeholder="' + esc(T('ملاحظة (اختياري): معاينة الساعة 5', 'A note (optional): viewing at 5')) + '" aria-label="' + esc(T('ملاحظة', 'Note')) + '">') +
        '<div class="logf__acts">' + (mine ? '' : '<button type="button" class="btn btn--sm" data-key="take">' + esc(T('المفتاح معايا', 'I have the key')) + '</button>') + (k ? '<button type="button" class="btn btn--sm btn--gold" data-key="back">' + esc(T('المفتاح رجع المكتب', 'The key is back')) + '</button>' : '') + '</div>'));
    }
    /* 2. the clients it would suit */
    if (S.leads && /^(draft|review|live|reserved)$/.test(u.status)) {
      const L = DARAK_MATCH.forUnit(Object.assign({}, d, { code: code }), S.leads);
      const asked = S.leads.filter(r => String(r.property_code) === String(code) && /^(new|working|viewing|offer)$/.test(r.status));
      const line = (r, why) => '<li><a href="staff.html#lead=' + esc(r.id) + '"><b>' + esc(r.name || T('عميل', 'Client')) + '</b><small>' + esc(why) + '</small></a>' +
        (r.phone ? '<a class="btn btn--sm btn--wa" target="_blank" rel="noopener" href="' + esc(oneUnit(r, code)) + '">' + icon('whatsapp') + esc(T('ابعتهاله', 'Send it')) + '</a>' : '') + '</li>';
      const n = L.length + asked.length;
      out.push(fold('who', 'users', T('مين ممكن ياخدها؟', 'Who might want it?'), n ? T(n === 1 ? 'عميل واحد' : n === 2 ? 'عميلين' : n + (n < 11 ? ' عملاء' : ' عميل'), n + (n === 1 ? ' client' : ' clients')) : T('محدش دلوقتي', 'nobody yet'),
        n ? '<ul class="um__l">' + asked.map(r => line(r, T('سأل عنها بنفسه', 'asked about it'))).join('') + L.map(m => line(m.r, m.why.join(T('، ', ', ')))).join('') + '</ul>'
          : '<p class="u-small u-muted">' + esc(T('لما عميل يطلب حاجة زيها، هيظهر هنا لوحده.', 'When a client asks for something like it, they appear here.')) + '</p>'));
    }
    /* 3. what to tell the owner, and the agreement with them */
    if (x && x.report) {
      const p = u.priv || {}, rp = x.report;
      out.push(fold('own', 'chart', T('تقرير لصاحب الوحدة', 'A report for the owner'), T('آخر 30 يوم', 'last 30 days'),
        '<dl class="um__n">' + [[rp.views, T('شافوها على الموقع', 'site views')], [rp.asks, T('سألوا عنها', 'enquiries')], [rp.visits, T('عاينوها', 'viewings done')], [rp.soon, T('معاينات جاية', 'viewings ahead')]].map(f => '<div><dd>' + Number(f[0] || 0).toLocaleString('en-US') + '</dd><dt>' + esc(f[1]) + '</dt></div>').join('') + '</dl>' +
        '<pre class="inv-post" dir="auto" data-ownrep>' + esc(ownerText(u, rp)) + '</pre>' +
        '<div class="logf__acts">' + (p.owner_phone ? '<a class="btn btn--sm btn--wa" target="_blank" rel="noopener" href="' + esc(DARAK.waLink(ownerText(u, rp), p.owner_phone)) + '">' + icon('whatsapp') + esc(T('ابعته للمالك', 'Send it to the owner')) + '</a>' : '<span class="u-small u-muted">' + esc(T('اكتب تليفون المالك تحت عشان تبعته بضغطة.', 'Add the owner\u2019s phone below to send it in one press.')) + '</span>') +
        '<button type="button" class="btn btn--sm btn--ghost" data-owncopy>' + icon('copy') + esc(T('انسخ', 'Copy')) + '</button></div>'));
      const left = x.agreed_until ? Math.round((Date.parse(x.agreed_until) - Date.parse(DARAK.today())) / 864e5) : null;
      out.push(fold('agree', 'file', T('الاتفاق مع المالك', 'The agreement with the owner'),
        left === null ? T('مش مكتوب', 'not written') : left < 0 ? T('خلص', 'ended') : left === 0 ? T('بيخلص النهارده', 'ends today') : T('لحد ' + dayWord(x.agreed_until), 'until ' + dayWord(x.agreed_until)),
        '<p class="u-small u-muted">' + esc(T('اكتب الاتفاق المكتوب بينتهي إمتى، وهنفكّرك قبلها بـ 3 أسابيع.', 'Write when the signed agreement ends, and we remind you three weeks before.')) + '</p>' +
        '<div class="logf__grid"><label class="logf__row"><span class="logf__l">' + esc(T('بينتهي يوم', 'Ends on')) + '</span><input type="date" class="input input--sm" data-agrd value="' + esc(String(x.agreed_until || '').slice(0, 10)) + '"' + (canEdit() ? '' : ' disabled') + '></label>' +
        '<label class="um__c"><input type="checkbox" data-agro' + (x.agreed_only ? ' checked' : '') + (canEdit() ? '' : ' disabled') + '> ' + esc(T('معانا إحنا بس (حصري)', 'Only with us (exclusive)')) + '</label></div>' +
        (canEdit() ? '<div class="logf__acts"><button type="button" class="btn btn--sm" data-agr>' + esc(T('احفظ الاتفاق', 'Save the agreement')) + '</button></div>' : '')));
    }
    const row = [];
    if (/^(live|reserved|sold|rented)$/.test(u.status)) row.push('<a class="btn btn--sm btn--ghost" target="_blank" rel="noopener" href="' + esc(DARAK.propertyUrl(code)) + '&print=1">' + icon('file') + esc(T('ورقة للطباعة أو PDF', 'A sheet to print or PDF')) + '</a>');
    if (fresh() && /^(reserved|sold|rented)$/.test(u.status)) row.unshift('<a class="btn btn--sm btn--gold" href="staff.html#newdeal=' + esc(code) + '">' + icon('handshake') + esc(T('سجّل الصفقة', 'Write the deal')) + '</a>');
    host.innerHTML = (row.length ? '<div class="um__b">' + row.join('') + '</div>' : '') + out.join('');
    DARAK.hydrateIcons(host);
  }
  function oneUnit(r, code) {
    const me = S.me || {}, nm = String(r.name || '').trim().split(/\s+/)[0], who = String(T(me.name_ar, me.name_en) || '').split(/\s+/)[0], d = S.open.data || {};
    return DARAK.waLink(T('أهلاً ' + nm + '، ' + (who ? 'معاك ' + who + ' من دارك. ' : '') + 'عندي وحدة قريبة من طلبك:', 'Hello ' + nm + ', ' + (who ? 'this is ' + who + ' from Darak. ' : '') + 'I have a unit close to what you asked for:') +
      '\n\n' + titleOf(d) + '\n' + DARAK_MATCH.priceWord(d) + (/^(live|reserved)$/.test(S.open.status) ? '\n' + DARAK_MATCH.url(code) : '') + '\n\n' + T('تحب تشوفها؟', 'Would you like to see it?'), r.phone);
  }
  /* The owner is a customer: the formal register, and facts only. */
  function ownerText(u, rp) {
    const p = u.priv || {}, nm = String(p.owner_name || '').trim();
    const n = v => Number(v || 0).toLocaleString('en-US');
    /* The honest start of a talk about the price: asking prices of similar
       units on the site, only when the gap is worth a sentence. */
    const f = DARAK.fairPrice(Object.assign({}, u.data, { code: u.code })), pc = f ? Math.round(Math.abs(f.diff) * 100) : 0;
    const gap = pc >= 5 && pc <= 60 ? (ar() ? '\n• سعر المتر ' + (f.diff > 0 ? 'أعلى' : 'أقل') + ' بنحو ' + pc + '% من متوسط ' + f.n + ' وحدة مشابهة معروضة على موقعنا' : '\n• The price per m² is about ' + pc + '% ' + (f.diff > 0 ? 'above' : 'below') + ' the middle of ' + f.n + ' similar units on our site') : '';
    return ar()
      ? 'السلام عليكم' + (nm ? ' أستاذ/ة ' + nm : '') + '،\nهذا تقرير عن وحدتكم كود ' + u.code + ' لدى دارك خلال آخر 30 يوماً:\n• مرات المشاهدة على موقعنا: ' + n(rp.views) + '\n• الاستفسارات: ' + n(rp.asks) + '\n• المعاينات التي تمت: ' + n(rp.visits) + (Number(rp.soon) ? '\n• معاينات محددة قادمة: ' + n(rp.soon) : '') + gap + '\n\nهل السعر والتوافر كما هما؟ نسعد بأي تحديث منكم.\nدارك للتسويق العقاري'
      : 'Hello' + (nm ? ' ' + nm : '') + ',\nHere is how your unit ' + u.code + ' did with Darak in the last 30 days:\n• Views on our site: ' + n(rp.views) + '\n• Enquiries: ' + n(rp.asks) + '\n• Viewings done: ' + n(rp.visits) + (Number(rp.soon) ? '\n• Viewings booked: ' + n(rp.soon) : '') + gap + '\n\nAre the price and availability still the same? Tell us if anything changed.\nDarak Real Estate';
  }
  function moreClick(t) {
    const u = S.open, k = t.closest('[data-key]');
    if (k) {
      const what = k.dataset.key, note = $('[data-keynote]', layer);
      k.disabled = true;
      C.deskUnitKey(u.code, what, note && note.value.trim()).then(r => {
        if (!r || !r.ok) { k.disabled = false; nope(r); return; }
        DARAK.toast(what === 'take' ? T('اتسجّل: المفتاح معاك.', 'Noted: you have the key.') : T('اتسجّل: المفتاح في المكتب.', 'Noted: the key is at the office.'));
        drawMore(true); watch();
      });
      return true;
    }
    if (t.closest('[data-agr]')) {
      C.deskUnitAgree(u.code, $('[data-agrd]', layer).value, $('[data-agro]', layer).checked).then(r => {
        if (!r || !r.ok) { nope(r); return; }
        DARAK.toast(T('الاتفاق اتحفظ.', 'The agreement is saved.')); drawMore(true); watch();
      });
      return true;
    }
    if (t.closest('[data-owncopy]')) {
      const s = $('[data-ownrep]', layer).textContent;
      (navigator.clipboard ? navigator.clipboard.writeText(s) : Promise.reject()).then(() => DARAK.toast(T('اتنسخ.', 'Copied.'))).catch(() => DARAK.toast(T('مقدرناش ننسخ. علّم النص وانسخه بإيدك.', 'Could not copy. Select the text and copy it.')));
      return true;
    }
    return false;
  }

  /* Keys that are out and agreements about to end, on top of the list. */
  function watch() {
    const host = $('#inv-watch');
    if (!host || !fresh()) return;
    C.deskUnitWatch().then(r => { S.watch = r && r.ok ? r : null; drawWatch(); });
  }
  function drawWatch() {
    const host = $('#inv-watch'), w = S.watch;
    if (!host) return;
    const k = (w && w.keys) || [], a = (w && w.agreed) || [];
    if (!k.length && !a.length) { host.innerHTML = ''; return; }
    const name = c => { const r = S.rows.filter(x => String(x.code) === String(c))[0]; return (r ? titleOf(r.d || {}) : '') + ' #' + c; };
    const today = Date.parse(DARAK.today());
    host.innerHTML = '<details class="dsec um__w"><summary>' + icon('clock') + esc([k.length ? T('مفاتيح برّه المكتب: ', 'Keys out: ') + k.length : '', a.length ? T('اتفاقات قربت تخلص: ', 'Agreements ending: ') + a.length : ''].filter(Boolean).join(' · ')) + '</summary><ul class="um__l">' +
      k.map(x => '<li><a href="#unit=' + esc(x.code) + '"><b>' + esc(name(x.code)) + '</b><small>' + esc(T('المفتاح مع ' + (x.who || {}).ar + ' · ' + when(x.at), 'key with ' + (x.who || {}).en + ' · ' + when(x.at))) + '</small></a></li>').join('') +
      a.map(x => '<li><a href="#unit=' + esc(x.code) + '"><b>' + esc(name(x.code)) + '</b><small' + (Date.parse(x.until) < today ? ' class="is-late"' : '') + '>' + esc((Date.parse(x.until) < today ? T('الاتفاق خلص يوم ', 'agreement ended ') : T('الاتفاق بيخلص يوم ', 'agreement ends ')) + dayWord(x.until)) + '</small></a></li>').join('') + '</ul></details>';
    DARAK.hydrateIcons(host);
  }

  function showPriceFor(purpose) {
    const p = DARAK.lk.purpose(purpose);
    const key = !p ? 'sale_cash' : (p.group === 'rent' ? 'rent' : purpose);
    $$('.inv-p', $('#inv-dr')).forEach(el => { el.hidden = !el.classList.contains('inv-p--' + key); });
  }

  function statusActions(u) {
    const pub = may('publish');
    const own = u.mine;
    const b = (to, a, e, kind, ok, why) =>
      '<button type="button" class="btn btn--sm' + (kind ? ' ' + kind : ' btn--ghost') + '" data-status="' + to + '"' +
      (ok ? '' : why === noOwn ? ' data-nomine aria-disabled="true"' : ' disabled title="' + esc(why) + '"') + '>' + esc(T(a, e)) + '</button>';
    const noPub = T('النشر لصاحب صلاحية النشر (المالك والمدير وقائد الفريق).', 'Publishing is for those with the publish switch.');
    const noOwn = T('دي مش وحدتك.', 'Not your unit.');
    /* Only the end that fits: a unit for sale is sold, a unit to let is let.
       Both side by side were one wrong press away from a wrong record. */
    const how = DARAK.lk.purpose((u.data || {}).purpose), end = how && how.group === 'rent' ? 'rented' : 'sold';
    const gone = end === 'rented' ? b('rented', 'اتأجرت', 'Rented', '', own, noOwn) : b('sold', 'اتباعت', 'Sold', '', own, noOwn);
    const out = [];
    switch (u.status) {
      case 'draft':
        out.push(b('review', 'ابعتها للمراجعة', 'Send for review', 'btn--gold', own, noOwn));
        out.push(b('live', 'انشرها على الموقع', 'Publish on the site', '', pub, noPub));
        break;
      case 'review':
        out.push(b('live', 'وافق وانشرها', 'Approve and publish', 'btn--gold', pub, noPub));
        out.push(b('draft', 'رجّعها مسودة', 'Back to draft', '', own, noOwn));
        break;
      case 'live':
        /* Its advert has come down on the portals. One press says "I asked
           the owner, it is still there" and the public page stops warning. */
        if (u.data && u.data.check && own) {
          out.push('<button type="button" class="btn btn--sm btn--gold" data-still>' + esc(T('كلّمت المالك: لسه متاحة', 'I asked the owner: still available')) + '</button>');
        }
        out.push(b('reserved', 'محجوزة', 'Reserved', '', own, noOwn));
        out.push(gone);
        out.push(b('withdrawn', 'اسحبها من الموقع', 'Withdraw from the site', '', own, noOwn));
        out.push(b('draft', 'رجّعها مسودة', 'Back to draft', '', own, noOwn));
        break;
      default:
        out.push(b('live', 'رجّعها معروضة', 'Back on the market', 'btn--gold', pub, noPub));
        if (u.status !== end) out.push(gone);
        out.push(b('draft', 'رجّعها مسودة', 'Back to draft', '', own, noOwn));
    }
    if (may('delete')) {
      out.push('<button type="button" class="btn btn--sm btn--bad" data-delete><span>' + esc(T('امسحها نهائي', 'Delete for good')) + '</span></button>');
    }
    return '<div class="dr__acts inv-acts">' + out.join('') + '</div>';
  }

  /* Where else it goes: spread.js. A database without supabase/0020 still has
     the four ticks and the post to copy, where they used to be. */
  function drawSpread(u) {
    const old = () => { const o = $('#inv-old'); if (o) { o.innerHTML = channelsBlock(u) + postBlock(u); DARAK.hydrateIcons(o); } };
    if (!window.DARAK_SPREAD) { old(); return; }
    DARAK_SPREAD.panel($('#inv-sp'), u).then(ok => { if (!ok && S.open === u) old(); });
  }

  function channelsBlock(u) {
    const pub = may('publish');
    const ch = u.ch || {};
    return '<section class="invf__sec inv-ch"><h3 class="logf__h">' + esc(T('النشر في أماكن تانية', 'Posting elsewhere')) + '</h3>' +
      '<p class="u-small u-muted">' + esc(T('علّم هنا الوحدة تنزل فين. أول ما كل ربط يشتغل، اللي متعلّم بينزل لوحده.',
        'Tick where this unit should go. As each connection comes on, whatever is ticked goes out by itself.')) + '</p>' +
      '<div class="inv-chgrid">' + CHANNELS.map(c => {
        const k = c[0], x = ch[k] || {};
        const linked = !!S.links[k];
        const state = x.wanted ? (x.state || (linked ? 'queued' : 'waiting')) : '';
        return '<div class="inv-chrow">' +
          '<label class="inv-chon"><input type="checkbox" data-ch="' + k + '"' + (x.wanted ? ' checked' : '') + (pub ? '' : ' disabled') + '> <b>' + esc(ar() ? c[1] : c[2]) + '</b></label>' +
          (c[3] ? '<label class="inv-chfeat"><input type="checkbox" data-chf="' + k + '"' + (x.featured ? ' checked' : '') + (pub ? '' : ' disabled') + '> ' + esc(T('مميّز', 'Featured')) + '</label>' : '<span></span>') +
          '<span class="inv-chst">' + (state ? '<span class="ust ust--ch-' + esc(state) + '">' + esc(pick(CH_STATE, state)) + '</span>' : '') + '</span>' +
          (linked ? '' : '<span class="inv-chneed">' + esc(pick(CH_NEED, k)) + '</span>') +
        '</div>';
      }).join('') + '</div>' +
      (pub ? '<button class="btn btn--sm" type="button" data-ch-save>' + esc(T('احفظ أماكن النشر', 'Save where it goes')) + '</button>'
           : '<p class="u-small u-muted">' + esc(T('اختيار أماكن النشر لصاحب صلاحية النشر.', 'Choosing where it goes is for those who may publish.')) + '</p>') +
      '</section>';
  }

  /* The post, written out, for the days before Facebook is connected:
     one button, and it is on the clipboard ready to paste. */
  function postText(u) {
    const d = u.data || {};
    const base = 'https://darakmadinaty.com/';
    const spec = [d.area ? d.area + ' م²' : '', d.beds ? d.beds + ' غرف' : '', d.baths ? d.baths + ' حمام' : ''].filter(Boolean).join(' · ');
    const where = placeOf(d);
    const price = d.ask ? 'السعر عند الطلب' : priceTextAr(d);
    const cfg = DARAK.cfg() || {};
    const phone = (cfg.contact && cfg.contact.phone_primary_display) || '';
    return [
      '🏠 ' + (d.title_ar || d.title_en || ''),
      where ? '📍 ' + where : '',
      spec ? '📐 ' + spec : '',
      price ? '💰 ' + price : '',
      d.offer_ar ? '✨ ' + d.offer_ar : '',
      '',
      DARAK.isListed(u.code) || /^(live|reserved)$/.test(u.status) ? 'التفاصيل وكل الصور: ' + base + 'property.html?code=' + u.code : '',
      phone ? '📞 ' + phone : '',
      '#دارك #مدينتي #عقارات_مدينتي'
    ].filter((x, i, a) => x !== '' || (i > 0 && a[i - 1] !== '')).join('\n');
  }
  function priceTextAr(d) {
    const v = priceOf(d);
    if (!v) return '';
    const s = Number(v).toLocaleString('en-US') + ' ج.م';
    if (groupOf(d) === 'rent') return s + ' في الشهر';
    if (d.purpose === 'sale_installment') return s + ' بالتقسيط' + (d.installment && d.installment.down ? '، مقدّم ' + Number(d.installment.down).toLocaleString('en-US') : '');
    return s + ' كاش';
  }
  function postBlock(u) {
    return '<section class="invf__sec"><h3 class="logf__h">' + esc(T('بوست جاهز', 'A ready post')) + '</h3>' +
      '<p class="u-small u-muted">' + esc(T('لحد ما ربط فيسبوك يشتغل: انسخ البوست والصقه على الصفحة مع الصور.',
        'Until Facebook is connected: copy the post and paste it on the page with the photos.')) + '</p>' +
      '<pre class="inv-post" dir="rtl">' + esc(postText(u)) + '</pre>' +
      '<button class="btn btn--sm btn--ghost" type="button" data-copy-post>' + icon('copy') + '<span>' + esc(T('انسخ البوست', 'Copy the post')) + '</span></button>' +
      '</section>';
  }

  function historyBlock(u) {
    const h = u.history || [];
    if (!h.length) return '';
    const fieldName = k => (FIELD[k] ? (ar() ? FIELD[k][0] : FIELD[k][1]) : k);
    const show = (k, v) => {
      if (v === null || v === undefined || v === '') return '\u2014';
      if (k === 'imgs') return T(v === 0 ? 'مفيش' : v === 1 ? 'صورة واحدة' : v === 2 ? 'صورتين' : v + (v <= 10 ? ' صور' : ' صورة'), v + (v === 1 ? ' photo' : ' photos'));
      if (k === 'desc_ar' || k === 'desc_en') return T(v + ' حرف', v + ' chars');
      if (k === 'status') return pick(STATUS, v);
      if (typeof v === 'number') return Number(v).toLocaleString('en-US');
      if (typeof v === 'object') return v.monthly ? Number(v.monthly).toLocaleString('en-US') : (v.total ? Number(v.total).toLocaleString('en-US') : '…');
      const s = String(v);
      return s.length > 40 ? s.slice(0, 40) + '…' : s;
    };
    const line = x => {
      const who = (ar() ? x.name_ar : x.name_en) || x.person || '';
      let what = '';
      if (x.what === 'new') what = T('ضاف الوحدة', 'added the unit');
      else if (x.what === 'delete') what = T('مسح الوحدة', 'deleted the unit');
      else if (x.what === 'channels') what = T('غيّر أماكن النشر', 'changed where it goes');
      else if (x.what === 'status' && x.changes && x.changes.status) {
        what = T('غيّر الحالة: ', 'changed status: ') + pick(STATUS, x.changes.status[0]) + T(' \u2190 ', ' \u2192 ') + pick(STATUS, x.changes.status[1]);
      } else if (x.changes) {
        const parts = [];
        Object.keys(x.changes).forEach(k => {
          if (FIELD[k] === null) return;
          if (k === 'priv') {
            Object.keys(x.changes.priv || {}).forEach(pk => {
              const v = x.changes.priv[pk];
              parts.push(fieldName(pk) + (Array.isArray(v) ? ' (' + show(pk, v[0]) + T(' \u2190 ', ' \u2192 ') + show(pk, v[1]) + ')' : ''));
            });
            return;
          }
          const v = x.changes[k];
          parts.push(fieldName(k) + (Array.isArray(v) && k !== 'amenities' ? ' (' + show(k, v[0]) + T(' \u2190 ', ' \u2192 ') + show(k, v[1]) + ')' : ''));
        });
        what = T('عدّل: ', 'changed: ') + parts.join('، ');
      }
      return '<li><b>' + esc(who) + '</b> ' + esc(what) + ' <time>' + esc(when(x.at)) + '</time></li>';
    };
    return '<section class="invf__sec"><h3 class="logf__h">' + esc(T('السجل', 'History')) + '</h3>' +
      '<ul class="inv-hist">' + h.map(line).join('') + '</ul></section>';
  }

  /* ---- reading the form back ---- */
  function collect() {
    const form = $('#inv-dr form.invf');
    const u = S.open;
    const d = Object.assign({}, u.data || {});
    const v = n => { const el = form.querySelector('[name="' + n + '"]'); return el ? String(el.value || '').trim() : ''; };
    const setOrDrop = (k, val) => { if (val === '' || val === null || val === undefined) delete d[k]; else d[k] = val; };

    ['purpose', 'type', 'city', 'phase', 'floor', 'finishing', 'view', 'aspect', 'furnished', 'availability', 'tier', 'tier_until', 'ref', 'title_ar', 'title_en', 'offer_ar', 'sub', 'model']
      .forEach(k => setOrDrop(k, v(k)));
    ['area', 'beds', 'baths', 'land_area', 'garden', 'cluster'].forEach(k => setOrDrop(k, toNum(v(k))));
    /* "an old booking" with no year is kept as 1, which the box shows as empty */
    { const by = toNum(v('booked')); if (by || Number(d.booked) !== 1) setOrDrop('booked', by); }
    if (u.code === null && !d.added) d.added = DARAK.today();
    if (!d.tier) delete d.tier_until;

    const p = DARAK.lk.purpose(d.purpose);
    const grp = p ? p.group : '';
    delete d.price; delete d.rent; delete d.installment;
    if (d.purpose === 'sale_cash') setOrDrop('price', toNum(v('price')));
    else if (d.purpose === 'sale_installment') {
      const inst = {};
      [['total', 'i_total'], ['down', 'i_down'], ['left', 'i_left'], ['monthly', 'i_monthly'], ['yearly', 'i_yearly'], ['until', 'i_until'], ['years', 'i_years']].forEach(x => {
        const n = toNum(v(x[1])); if (n) inst[x[0]] = n;
      });
      if (Object.keys(inst).length) d.installment = inst;
    } else if (grp === 'rent') {
      const r = toNum(v('rent')); if (r) d.rent = { monthly: r };
    }
    const ask = form.querySelector('[name="ask"]');
    if (ask && ask.checked) d.ask = true; else delete d.ask;
    /* Kept in the order the unit already had them, so ticking nothing new
       is not recorded as a change to the features. */
    const picked = $$('[name="amen"]:checked', form).map(x => x.value);
    const before = (u.data && u.data.amenities) || [];
    d.amenities = before.filter(a => picked.indexOf(a) >= 0).concat(picked.filter(a => before.indexOf(a) < 0));
    if (!d.amenities.length) delete d.amenities;

    const priv = u.may_private ? {
      owner_name: v('owner_name'), owner_phone: v('owner_phone'), owner_phone2: v('owner_phone2'),
      owner_price: toNum(v('owner_price')), commission: v('commission'), keys_with: v('keys_with'), notes: v('notes')
    } : null;

    /* The description the file already has is not a change: leave the
       database empty, so the site keeps reading the file. Once either one
       is edited, both are saved, so the unit no longer needs the file. */
    let dar = v('desc_ar'), den = v('desc_en');
    if (S.fileDesc && !u.desc_ar && !u.desc_en &&
        dar === String(S.fileDesc.ar || '').trim() && den === String(S.fileDesc.en || '').trim()) { dar = ''; den = ''; }
    return { data: d, priv: priv, agent: v('agent'), desc_ar: dar, desc_en: den };
  }

  function save() {
    if (S.busy || !S.open || !canEdit()) return Promise.resolve(false);
    const x = collect();
    S.busy = true;
    const btn = $('[data-save]', $('#inv-dr'));
    if (btn) btn.disabled = true;
    const isNew = S.open.code === null;
    return C.deskUnitSave(S.open.code, x.data, x.desc_ar, x.desc_en, x.priv, x.agent).then(out => {
      S.busy = false;
      if (btn) btn.disabled = false;
      if (!out || out.ok === false) {
        nope(out);
        return false;
      }
      S.dirty = false;
      if (isNew && S.req) { C.deskRequestDecide(S.req, 'checking', null, String(out.code)); S.req = null; }
      DARAK.toast(out.same ? T('مفيش تغيير يتحفظ.', 'Nothing had changed.') : T('اتحفظت.', 'Saved.'));
      return refreshRow(out.code).then(u => {
        if (u) S.open = u;
        /* Saved, but reading it back failed (a lost signal). It has its code now, so a
           second press changes this unit instead of writing the same one twice. */
        else if (isNew && out.code) S.open = Object.assign({}, S.open, { code: out.code, data: x.data, priv: x.priv || {}, agent: x.agent, desc_ar: x.desc_ar, desc_en: x.desc_en });
        S.filled = '';
        if (isNew && out.code) history.replaceState(null, '', '#unit=' + out.code);
        drawHead(); drawTabs(); drawList();
        drawDrawer();
        return true;
      });
    });
  }

  function why(out) {
    const w = (out && out.why) || 'offline';
    return ({
      no: T('دي مش وحدتك، ومعندكش صلاحية تعدّل على شغل غيرك.', 'Not your unit, and you may not edit others\u2019 work.'),
      noassign: T('تغيير المسؤول محتاج صلاحية "يعدّل على شغل غيره".', 'Changing the consultant needs "edit others\u2019 work".'),
      nopublish: T('النشر محتاج صلاحية النشر.', 'Publishing needs the publish switch.'),
      missing: T('ناقص قبل النشر: ', 'Missing before it can go live: ') + ((out && out.missing) || []).map(m => pick(MISSING, m)).join('، '),
      nosuch: T('الوحدة دي مش موجودة.', 'No such unit.'),
      toobig: T('البيانات كبيرة قوي.', 'Too much data.'),
      gone: T('الجلسة خلصت. ادخل تاني.', 'Your session ended. Sign in again.'),
      offline: T('مفيش اتصال. جرّب تاني.', 'No connection. Try again.')
    })[w] || w;
  }

  /** Somebody else's unit: say whose, and what your own job is. */
  function nope(out) {
    if (out && out.why === 'twin' && window.DARAK_JOBS) DARAK_JOBS.twin(out.twin);
    else if (out && out.why === 'no' && S.open && S.open.code && window.DARAK_JOBS) DARAK_JOBS.refused('unit', S.open.code);
    else DARAK.toast(why(out));
  }

  /* Published: the owner who sent it reads "listed" on their own page. */
  function listed(code) {
    C.deskRequests('open', 500).then(o => {
      const r = ((o && o.rows) || []).filter(x => String(x.listing_code || '') === String(code))[0];
      if (r) C.deskRequestDecide(r.id, 'listed', null, String(code));
    });
  }

  function setStatus(to) {
    const u = S.open;
    const go = () => C.deskUnitStatus(u.code, to).then(out => {
      if (!out || out.ok === false) { nope(out); return; }
      if (to === 'live') listed(u.code);
      DARAK.toast(to === 'live' ? T('اتنشرت على الموقع.', 'Live on the site.') : T('الحالة اتغيرت.', 'Status changed.'));
      return refreshRow(u.code).then(x => {
        if (x) S.open = x;
        drawHead(); drawTabs(); drawList(); drawDrawer(); watch();
        if (to === 'live' && window.DARAK_SPREAD) DARAK_SPREAD.offer(u.code);
      });
    });
    if (S.dirty) return save().then(ok => { if (ok) return go(); });
    return go();
  }

  function saveChannels() {
    const u = S.open;
    const body = $('#inv-dr');
    const ch = {};
    CHANNELS.forEach(c => {
      const on = $('[data-ch="' + c[0] + '"]', body);
      const ft = $('[data-chf="' + c[0] + '"]', body);
      ch[c[0]] = { wanted: !!(on && on.checked), featured: !!(ft && ft.checked) };
    });
    C.deskUnitChannels(u.code, ch).then(out => {
      if (!out || out.ok === false) { nope(out); return; }
      DARAK.toast(T('اتحفظت أماكن النشر.', 'Saved.'));
      refreshRow(u.code).then(x => { if (x) S.open = x; drawList(); drawDrawer(); });
    });
  }

  function del() {
    const u = S.open;
    if (!window.confirm(T('متأكد؟ الوحدة #' + u.code + ' هتتمسح نهائي من المخزون ومن الموقع. السجل بيفضل، بس الوحدة مش هترجع.',
      'Sure? Unit #' + u.code + ' will be deleted for good, from the inventory and the site. Its history stays; the unit does not.'))) return;
    C.deskUnitDelete(u.code).then(out => {
      if (!out || out.ok === false) { nope(out); return; }
      S.rows = S.rows.filter(r => String(r.code) !== String(u.code));
      if (DARAK.forgetLive) DARAK.forgetLive();
      closeUnit(true);
      DARAK.toast(T('اتمسحت.', 'Deleted.'));
      draw();
    });
  }

  /* A spreadsheet of what is on screen, with the owner columns only where
     this person was sent them. Excel needs the BOM to read Arabic. */
  function exportCsv() {
    if (!may('export')) return;
    const list = sorted(S.rows.filter(r => matches(r)));
    const cell = v => {
      const s = v === null || v === undefined ? '' : String(v);
      return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const head = ar()
      ? ['الكود', 'الحالة', 'العنوان', 'الغرض', 'النوع', 'المدينة', 'المجموعة', 'المساحة', 'الغرف', 'الحمامات', 'السعر', 'المسؤول', 'المالك', 'تليفون المالك', 'سعر المالك', 'آخر تعديل']
      : ['code', 'status', 'title', 'purpose', 'type', 'city', 'group', 'area', 'beds', 'baths', 'price', 'consultant', 'owner', 'owner_phone', 'owner_price', 'updated'];
    /* The words the screen shows, not the system's own ids. */
    const W = (l, id) => (id ? DARAK.label(D()[l], id) || id : '');
    const lines = [head.join(',')].concat(list.map(r => {
      const d = r.d || {};
      return [r.code, pick(STATUS, r.status), titleOf(d), W('purposes', d.purpose), W('types', d.type), W('cities', d.city), W('phases', d.phase), d.area, d.beds, d.baths,
              priceOf(d), agentName(r.agent), r.priv && r.priv.owner_name, r.priv && r.priv.owner_phone, r.priv && r.priv.owner_price,
              String(r.updated_at || '').slice(0, 10)].map(cell).join(',');
    }));
    const blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'darak-units-' + DARAK.today() + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    if (C.deskNote) C.deskNote('units-export', 'unit', null, { rows: list.length });
  }

  function fromHash() {
    const h = location.hash || '';
    if (h === '#new') return openUnit(null);
    const m = /^#unit=(\d+)$/.exec(h);
    if (m) openUnit(m[1]);
    const q = /^#from=(\d+)$/.exec(h);
    if (q) openRequest(q[1]);
  }

  /* ============================================================ WIRING */
  function wire() {
    document.addEventListener('click', e => {
      const t = e.target;
      if (t.closest('[data-retry]')) { S.state = 'idle'; return draw(); }
      const tab = t.closest('[data-tab]');
      if (tab) { S.tab = tab.getAttribute('data-tab'); S.shown = 60; drawTabs(); drawList(); return; }
      if (t.closest('[data-more]')) { S.shown += 60; drawList(); return; }
      const tr = t.closest('tr[data-code]');
      if (tr && !t.closest('a')) { openUnit(tr.getAttribute('data-code')); return; }
      if (t.closest('#inv-new')) { openUnit(null); return; }
      if (t.closest('#inv-export')) { exportCsv(); return; }
      if (t.closest('#inv-out')) { A.signOut(); location.href = 'staff.html'; return; }
      if (t.closest('#inv-ftog')) { const f = $('#inv-filters'), on = !f.classList.contains('is-open'); f.classList.toggle('is-open', on); t.closest('#inv-ftog').setAttribute('aria-expanded', on); return; }
      if (!layer || !layer.contains(t)) return;
      if (t.closest('[data-close]') || t.closest('[data-scrim]')) { closeUnit(); return; }
      if (t.closest('#inv-um') && moreClick(t)) return;
      const st = t.closest('[data-status]');
      if (st && st.hasAttribute('data-nomine')) { nope({ why: 'no' }); return; }
      if (st && !st.disabled) { setStatus(st.getAttribute('data-status')); return; }
      const pg = t.closest('[data-paste-go]');
      if (pg) { const v = $('[data-paste]', layer).value.trim(); if (v.length < 8) { $('[data-paste]', layer).focus(); DARAK.toast(T('الزق الرسالة الأول.', 'Paste the message first.')); } else fillFrom(v); return; }
      const cb = t.closest('[data-clash]');
      if (cb) { keepFormThen(() => { S.open.data[cb.dataset.clash] = cb.dataset.clash === 'area' ? Number(cb.dataset.says) : cb.dataset.says; }); save(); return; }
      const fb = t.closest('[data-facts]');
      if (fb) {
        const F = DARAK_FACTS[S.open.code] || {}, ks = fb.dataset.facts.split(',');
        keepFormThen(() => { ks.forEach(k => { S.open.data[k] = F[k]; }); S.openMore = Object.assign({}, S.openMore, { unit: true });
          S.filled = T('اتحطوا في الخانات. راجعهم، وبعدين احفظ التعديلات.', 'They are in the boxes. Check them, then save the changes.'); });
        return;
      }
      const py = t.closest('[data-pay]');
      if (py) {
        const y = DARAK_FACTS[S.open.code].pay, now = py.dataset.pay === 'now';
        keepFormThen(() => {
          const d = S.open.data, i = now ? { total: y.total || (y.left ? y.at + y.left : null), down: y.at } : { total: y.at, down: y.now };
          ['left', 'monthly', 'yearly', 'until', 'years'].forEach(k => { i[k] = y[k]; });
          Object.keys(i).forEach(k => { if (!i[k]) delete i[k]; });
          delete d.price; d.purpose = 'sale_installment'; d.installment = i;
        });
        save(); return;
      }
      if (t.closest('[data-still]')) { delete S.open.data.check; S.dirty = true; save(); return; }
      if (t.closest('[data-delete]')) { del(); return; }
      if (t.closest('[data-ch-save]')) { saveChannels(); return; }
      if (t.closest('[data-copy-post]')) {
        const txt = postText(S.open);
        (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject())
          .then(() => DARAK.toast(T('البوست اتنسخ. الصقه على فيسبوك مع الصور.', 'Copied. Paste it on Facebook with the photos.')))
          .catch(() => DARAK.toast(T('مقدرناش ننسخ. علّم النص وانسخه بإيدك.', 'Could not copy. Select the text and copy it.')));
        return;
      }
      const first = t.closest('[data-ph-first]');
      if (first) {
        const i = Number(first.getAttribute('data-ph-first'));
        const imgs = (S.open.data.imgs || []).slice();
        imgs.unshift(imgs.splice(i, 1)[0]);
        keepFormThen(() => { S.open.data.imgs = imgs; });
        return;
      }
      const dl = t.closest('[data-ph-del]');
      if (dl) {
        const i = Number(dl.getAttribute('data-ph-del'));
        keepFormThen(() => { S.open.data.imgs = (S.open.data.imgs || []).filter((_, j) => j !== i); });
        return;
      }
      if (t.closest('[data-ph-add]')) {
        const el = $('[name="ph_url"]', layer);
        const url = String(el && el.value || '').trim();
        if (!/^https?:\/\/\S+$/i.test(url)) { DARAK.toast(T('حط لينك صورة يبدأ بـ https://', 'Paste a photo link starting with https://')); return; }
        keepFormThen(() => { S.open.data.imgs = (S.open.data.imgs || []).concat([url]); });
      }
    });

    /* Photos change the data object, not a field: keep what has been typed
       in the form so far, then redraw. */
    function keepFormThen(fn) {
      const x = collect();
      const keepPriv = S.open.may_private ? x.priv : S.open.priv;
      S.open = Object.assign({}, S.open, { data: x.data, priv: keepPriv, agent: x.agent || S.open.agent,
        desc_ar: x.desc_ar || S.open.desc_ar, desc_en: x.desc_en || S.open.desc_en });
      fn();
      S.dirty = true;
      drawDrawer();
    }

    /* A message pasted: fill what is empty, say what was filled, leave the rest. */
    function fillFrom(text) {
      const x = DARAK_ADVERT.read(text), got = [];
      const NAME = { type: ['النوع', 'type'], purpose: ['الغرض', 'purpose'], city: ['المدينة', 'city'], phase: ['المجموعة', 'group'], sub: ['جزء المجموعة', 'sub-area'], area: ['المساحة', 'area'], land_area: ['الأرض', 'land'], beds: ['الغرف', 'bedrooms'], baths: ['الحمامات', 'bathrooms'], floor: ['الدور', 'floor'], finishing: ['التشطيب', 'finishing'], view: ['الفيو', 'view'], aspect: ['الاتجاه', 'aspect'], furnished: ['الفرش', 'furnishing'], availability: ['الاستلام', 'handover'], price: ['السعر', 'price'], installment: ['التقسيط', 'the plan'], rent: ['الإيجار', 'rent'], owner_phone: ['تليفون المالك', 'owner\u2019s phone'], owner_phone2: ['تليفون تاني', 'second phone'], owner_name: ['اسم المالك', 'owner\u2019s name'] };
      keepFormThen(() => {
        const d = S.open.data, p = S.open.priv = Object.assign({}, S.open.priv || {}), was = !d.type && !d.purpose;
        Object.keys(x.data).forEach(k => {
          /* The new form starts on Madinaty and "ready now"; the message knows better. */
          if (d[k] && !(was && k === 'city')) return;
          d[k] = x.data[k]; got.push(k);
        });
        if (was && !x.data.availability && !/installment/.test(d.purpose || '')) d.availability = 'now';
        Object.keys(x.priv).forEach(k => { if (!p[k]) { p[k] = x.priv[k]; got.push(k); } });
        if (!S.open.desc_ar && x.text) S.open.desc_ar = x.text;
        if (x.note && String(p.notes || '').indexOf(x.note) < 0) p.notes = (p.notes ? p.notes + '\n' : '') + T('رسالة المالك: ', 'The owner\u2019s message: ') + x.note;
        if (!d.title_ar && d.type && d.purpose) d.title_ar = suggestTitle(d);
        const left = missingOf(d);
        S.filled = got.length ? T('اتملت: ' + got.map(k => NAME[k] ? NAME[k][0] : k).join('، ') + (left.length ? '. لسه ناقص: ' + left.map(m => pick(MISSING, m)).join('، ') : '') + '. راجعهم قبل ما تحفظ.', 'Filled: ' + got.map(k => NAME[k] ? NAME[k][1] : k).join(', ') + (left.length ? '. Still missing: ' + left.map(m => pick(MISSING, m)).join(', ') : '') + '. Check them before you save.')
          : T('مفهمتش حاجة من الرسالة دي. اكتبهم بإيدك.', 'Nothing in this message could be read. Type them by hand.');
        if (['finishing', 'view', 'aspect', 'furnished', 'land_area', 'sub'].some(k => got.indexOf(k) >= 0)) S.openMore = Object.assign({}, S.openMore, { unit: true });
      });
    }
    function suggestTitle(d) {
      const p = DARAK.lk.purpose(d.purpose), rent = p && p.group === 'rent';
      const lab = (list, id) => { const x = (list || []).find(y => y.id === id); return x ? x.ar : ''; };
      return [lab(D().types, d.type), rent ? 'للإيجار' : 'للبيع', 'في ' + lab(D().cities, d.city || 'madinaty'), /^B/.test(d.phase || '') ? d.phase : lab(D().phases, d.phase), d.area ? d.area + ' متر' : '', d.view === 'garden' ? 'فيو جاردن' : d.view === 'lagoon' ? 'فيو بحيرة' : ''].filter(Boolean).join(' ');
    }

    document.addEventListener('toggle', e => { const k = e.target.dataset && e.target.dataset.moreK; if (k) S.openMore = Object.assign({}, S.openMore, { [k]: e.target.open }); }, true);

    document.addEventListener('submit', e => {
      if (!e.target.closest('#inv-dr')) return;
      e.preventDefault();
      save();
    });
    document.addEventListener('input', e => {
      if (e.target.closest('#inv-dr form.invf')) S.dirty = true;
      if (e.target.closest('#inv-filters') && (e.target.name === 'pmin' || e.target.name === 'pmax')) {
        S.f[e.target.name] = e.target.value; S.shown = 60;
        clearTimeout(wire.pt);
        wire.pt = setTimeout(() => { drawTabs(); drawList(); }, 200);
        return;
      }
      if (e.target.id === 'inv-q') {
        S.q = e.target.value; S.shown = 60;
        clearTimeout(wire.qt);
        wire.qt = setTimeout(() => { drawTabs(); drawList(); }, 120);
      }
    });
    document.addEventListener('change', e => {
      const t = e.target;
      if (t.closest('#inv-dr form.invf')) {
        S.dirty = true;
        if (t.name === 'purpose') showPriceFor(t.value);
        if (t.name === 'city') {
          const ph = $('[name="phase"]', layer);
          if (ph) {
            const cur = ph.value;
            ph.innerHTML = '<option value="">\u2014</option>' + D().phases.filter(p => !t.value || !p.city || p.city === t.value)
              .map(p => '<option value="' + esc(p.id) + '"' + (p.id === cur ? ' selected' : '') + '>' + esc(I18N.pick(p)) + '</option>').join('');
          }
        }
        return;
      }
      const f = t.closest('#inv-filters');
      if (f && t.name && t.name !== 'pmin' && t.name !== 'pmax') {
        if (t.name === 'sort') S.sort = t.value;
        else if (t.name === 'missing') S.f.missing = t.checked;
        else if (t.name === 'check') S.f.check = t.checked;
        else S.f[t.name] = t.value;
        S.shown = 60;
        drawTabs(); drawList();
      }
    });
    document.addEventListener('keydown', e => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target.tagName || '')) || e.target.isContentEditable;
      if (e.key === 'Escape' && layer && !$('.inv-dr').hidden) { closeUnit(); return; }
      if (e.key === 'Enter' && e.target.matches && e.target.matches('tr[data-code]')) { openUnit(e.target.getAttribute('data-code')); return; }
      if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
      if (layer && !$('.inv-dr').hidden) return;
      if (e.key === '/') { const q = $('#inv-q'); if (q) { e.preventDefault(); q.focus(); } }
      else if (e.key === 'n' || e.key === 'N') { e.preventDefault(); openUnit(null); }
    });
    /* A link to #unit=<code> or #new from elsewhere on the page, or the
       back button, opens that unit without a reload. */
    window.addEventListener('hashchange', () => {
      if (S.state !== 'ready') return;
      const h = location.hash || '';
      const want = h === '#new' ? 'new' : ((/^#unit=(\d+)$/.exec(h) || [])[1] || '');
      const have = !S.open ? '' : (S.open.code === null ? 'new' : String(S.open.code));
      if (want === have) return;
      if (!want) { closeUnit(); return; }
      if (S.dirty && !window.confirm(T('فيه تعديلات مش محفوظة. تسيبها؟', 'There are unsaved changes. Leave them?'))) return;
      S.dirty = false;
      fromHash();
    });
    window.addEventListener('beforeunload', e => {
      if (S.dirty) { e.preventDefault(); e.returnValue = ''; }
    });
  }

  DARAK.boot(function () {
    A.wireStaffGate($('#staff-signin'), function () { S.state = 'idle'; fillFilters(); draw(); });
    wire();
    fillFilters();
    draw();
    document.addEventListener('darak:lang', () => {
      fillFilters();
      draw();
      if (S.open && !S.dirty) drawDrawer();
      drawWatch();
    });
  });
})();
