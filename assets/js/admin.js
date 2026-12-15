/* =============================================================================
   DARAK — ADMIN (internal)
   =============================================================================
   Writes assets/js/extras.js: the hand-written half of the catalogue. Two
   kinds of entry come out of this page —

     a NEW listing            -> extras.properties[]
     a change to an imported  -> extras.overrides["<code>"], which is laid
     listing                     field-by-field over the generated record, so
                                 an offer can be added to one of the 901
                                 without copying the whole thing.

   It publishes nothing. It produces a file; a human commits it. That is
   deliberate: this is a static site with no server, and a page that could
   silently change what the public sees would be the wrong thing to build.

   PHOTOS. Files chosen here are resized in a canvas (long edge 1600, JPEG
   q0.82) and handed back as downloads to drop in assets/img/uploads/. They
   are NOT inlined as data: URLs — a dozen photos would add megabytes to
   extras.js, which every page loads. Pasted links are stored as given.
   ========================================================================== */
(function () {
  'use strict';

  const $  = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.prototype.slice.call((r || document).querySelectorAll(s));
  const STORE = 'darak.admin.v1';
  const UPLOADS = 'assets/img/uploads/';

  /* draft = the unit being edited now. queue = everything saved so far. */
  let draft = blank();
  let queue = { properties: [], overrides: {} };
  let editing = null;          // code of the imported listing being overridden
  let blobs = {};              // filename -> object URL, for the download links

  function blank() {
    return {
      purpose: 'sale_cash', type: 'apartment', city: 'madinaty', phase: '',
      price: '', rent_monthly: '', rent_deposit: '',
      inst_total: '', inst_down: '', inst_monthly: '', inst_years: '',
      area: '', beds: '', baths: '', floor: '', finishing: '',
      view: '', aspect: '', furnished: '', derived: {},
      availability: 'now',
      tier: 'standard', tier_from: '', tier_until: '', status: 'live', closed_on: '',
      offer_ar: '', offer_en: '', title_ar: '', title_en: '',
      desc_ar: '', desc_en: '', amenities: [], imgs: []
    };
  }

  /* ----------------------------- persistence --------------------------- */
  function save() {
    try {
      localStorage.setItem(STORE, JSON.stringify({ draft, queue, editing }));
    } catch (e) { /* private mode, or full — the page still works */ }
  }
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(STORE) || 'null');
      if (s && s.draft) {
        draft = Object.assign(blank(), s.draft);
        queue = s.queue || queue;
        editing = s.editing || null;
      }
    } catch (e) { /* ignore a corrupt draft rather than trap the user */ }
  }

  /* ------------------------------ language ----------------------------- */
  function lang() { return document.documentElement.lang === 'en' ? 'en' : 'ar'; }
  function t(ar, en) { return lang() === 'en' ? en : ar; }

  function applyLang() {
    const en = lang() === 'en';
    $$('[data-en]').forEach(el => {
      if (!el.hasAttribute('data-ar')) el.setAttribute('data-ar', el.textContent);
      el.textContent = en ? el.getAttribute('data-en') : el.getAttribute('data-ar');
    });
    const b = $('[data-lang-toggle]');
    if (b) b.textContent = en ? 'عربي' : 'EN';
  }

  function toggleLang() {
    const en = lang() === 'en';
    document.documentElement.lang = en ? 'ar' : 'en';
    document.documentElement.dir = en ? 'rtl' : 'ltr';
    if (window.I18N && I18N.set) I18N.set(en ? 'ar' : 'en');
    applyLang();
    buildSelects();
    buildAmenities();
    render();
  }

  /* ------------------------------- selects ----------------------------- */
  function buildSelects() {
    $$('[data-opts]').forEach(sel => {
      const list = (DARAK.data()[sel.getAttribute('data-opts')]) || [];
      const keep = draft[sel.getAttribute('data-f')] || '';
      sel.innerHTML =
        (sel.hasAttribute('data-blank')
          ? '<option value="">' + t('— بدون —', '— none —') + '</option>' : '') +
        list.map(o => '<option value="' + o.id + '">' +
          DARAK.esc(I18N.pick(o)) + '</option>').join('');
      sel.value = keep;
    });
    const av = $('[data-f="availability"]');
    if (av) av.value = draft.availability || '';
  }

  function buildAmenities() {
    const host = $('[data-amenities]');
    host.innerHTML = (DARAK.data().amenities || []).map(a =>
      '<label class="admin-amen__i"><input type="checkbox" value="' + a.id + '"' +
      (draft.amenities.indexOf(a.id) >= 0 ? ' checked' : '') + '>' +
      '<span>' + DARAK.esc(I18N.pick(a)) + '</span></label>').join('');
    $$('input', host).forEach(cb => cb.addEventListener('change', () => {
      draft.amenities = $$('input:checked', host).map(x => x.value);
      render(); save();
    }));
  }

  const OFFER_PRESETS = [
    { ar: 'خصم 200,000 ج.م للدفع كاش', en: '200,000 EGP off for a cash purchase' },
    { ar: 'الوحدة مفروشة بالكامل ضمن السعر', en: 'Fully furnished, included in the price' },
    { ar: 'المقدم مدفوع بالكامل للشركة', en: 'Down payment already settled with the developer' },
    { ar: 'تسليم فوري', en: 'Immediate handover' }
  ];

  function buildOfferPresets() {
    const host = $('[data-offer-presets]');
    host.innerHTML = '<span class="admin-note">' +
      t('اقتراحات سريعة:', 'Quick fills:') + '</span>' +
      OFFER_PRESETS.map((o, i) => '<button type="button" class="chip" data-preset="' + i + '">' +
        DARAK.esc(lang() === 'en' ? o.en : o.ar) + '</button>').join('');
    $$('[data-preset]', host).forEach(b => b.addEventListener('click', () => {
      const o = OFFER_PRESETS[Number(b.getAttribute('data-preset'))];
      draft.offer_ar = o.ar; draft.offer_en = o.en;
      fillForm(); render(); save();
    }));
  }

  /* ------------------------ draft <-> property ------------------------- */
  /* Only fields that were actually filled in are emitted. An override that
     carried empty strings would blank out good imported data. */
  function toProperty(d, withCode) {
    const p = {};
    const put = (k, v) => { if (v !== '' && v !== null && v !== undefined) p[k] = v; };
    const num = v => (v === '' || v === null || v === undefined) ? '' : Number(v);

    if (withCode) p.code = withCode;
    put('purpose', d.purpose); put('type', d.type); put('city', d.city);
    put('phase', d.phase);
    put('area', num(d.area)); put('beds', num(d.beds)); put('baths', num(d.baths));
    put('floor', d.floor); put('finishing', d.finishing);
    put('view', d.view); put('aspect', d.aspect); put('furnished', d.furnished);

    /* `said` marks a value that was read out of the advert's own words
       rather than confirmed by a person, and the unit page prints that
       beside it. A field keeps the mark only while it still holds exactly
       the value it was derived as: the moment a staff member changes it,
       or clears it, a human has looked and the mark is wrong. A blank
       field is never in the list -- there is nothing to attribute. */
    const was = d.derived || {};
    const said = ['view', 'aspect', 'furnished'].filter(k =>
      d[k] !== '' && d[k] !== undefined && d[k] !== null && was[k] === d[k]);
    if (said.length) p.said = said;

    const grp = (DARAK.lk.purpose(d.purpose) || {}).group;
    if (grp === 'rent') {
      const r = {};
      if (num(d.rent_monthly) !== '') r.monthly = num(d.rent_monthly);
      if (num(d.rent_deposit) !== '') r.deposit = num(d.rent_deposit);
      if (Object.keys(r).length) p.rent = r;
    } else if (d.purpose === 'sale_installment') {
      const f = {};
      if (num(d.inst_total) !== '') f.total = num(d.inst_total);
      if (num(d.inst_down) !== '') f.down = num(d.inst_down);
      if (num(d.inst_monthly) !== '') f.monthly = num(d.inst_monthly);
      if (num(d.inst_years) !== '') f.years = num(d.inst_years);
      if (Object.keys(f).length) p.installment = f;
    } else {
      put('price', num(d.price));
    }

    put('availability', d.availability);

    /* Only write what differs from the default. Standard and live are the
       absence of the field, so an ordinary listing stays exactly as small
       on disk as it was before tiers existed. */
    if (d.tier && d.tier !== 'standard') {
      p.tier = d.tier;
      /* The day the upgrade starts. Defaulted to today rather than left
         blank, because "how many upgrades did we buy this month" has no
         answer without it, and the person filling this in is doing so on
         the day they buy it. */
      p.tier_from = d.tier_from || DARAK.today();
      if (d.tier_until) p.tier_until = d.tier_until;
    }
    if (d.status && d.status !== 'live') {
      p.status = d.status;
      /* A unit marked closed with no date gets today's. The desk counts
         sales by week and by month, and a sale with no date cannot be
         counted in either -- it would just quietly vanish from the
         figures the office is trying to read. */
      p.closed_on = d.closed_on || DARAK.today();
    }
    if (d.amenities && d.amenities.length) p.amenities = d.amenities.slice();
    put('offer_ar', d.offer_ar.trim()); put('offer_en', d.offer_en.trim());
    put('title_ar', d.title_ar.trim()); put('title_en', d.title_en.trim());
    put('desc_ar', d.desc_ar.trim());   put('desc_en', d.desc_en.trim());
    if (d.imgs && d.imgs.length) p.imgs = d.imgs.map(x => x.src);
    return p;
  }

  /* A code that cannot collide with Property Finder's ids (8–9 digits) or
     with anything already queued. */
  function nextCode() {
    const used = {};
    DARAK.data().properties.forEach(p => { used[p.code] = 1; });
    queue.properties.forEach(p => { used[p.code] = 1; });
    let c = 90001;
    while (used[c]) c++;
    return c;
  }

  /* ------------------------------ preview ------------------------------ */
  function render() {
    const host = $('[data-preview]');
    const base = editing
      ? DARAK.data().properties.find(p => String(p.code) === String(editing))
      : null;
    const p = Object.assign({}, base || {}, toProperty(draft, base ? base.code : 90001));
    if (!p.title_ar && !p.title_en) {
      p.title_ar = t('— بلا عنوان بعد —', '— no title yet —');
      p.title_en = '— no title yet —';
    }
    try {
      host.innerHTML = DARAK.card(p);
      DARAK.hydrateIcons(host);
    } catch (e) {
      host.innerHTML = '<p class="admin-note">' + DARAK.esc(String(e.message || e)) + '</p>';
    }

    // say what is missing, rather than refusing to save silently
    const miss = [];
    if (!draft.title_ar.trim()) miss.push(t('العنوان بالعربية', 'the Arabic title'));
    if (!draft.imgs.length)     miss.push(t('صورة واحدة على الأقل', 'at least one photo'));
    const grp = (DARAK.lk.purpose(draft.purpose) || {}).group;
    const hasMoney = grp === 'rent' ? draft.rent_monthly
      : draft.purpose === 'sale_installment' ? draft.inst_total : draft.price;
    if (!hasMoney) miss.push(t('السعر', 'the price'));
    if (!draft.area) miss.push(t('المساحة', 'the area'));
    $('[data-problems]').textContent = miss.length
      ? t('ناقص: ', 'Still missing: ') + miss.join('، ')
      : t('كل الأساسيات مكتملة.', 'Everything essential is filled in.');

    $('[data-shots]').textContent = draft.imgs.length
      ? t(draft.imgs.length + ' صورة — الأولى هي صورة البطاقة.',
          draft.imgs.length + ' photos — the first one is the card photo.')
      : t('لا صور بعد.', 'No photos yet.');

    renderShots();
    renderQueue();
    showMoneyFields();
    renderScore(p);
  }

  /* ------------------- how good is this advert, now --------------------
     The same score the desk page reports, shown while the advert is being
     written rather than in a report a week later. That is the whole
     point: a list of 556 badly written adverts is a chore nobody will
     ever finish, and a number that moves while you type is a thing people
     fix without being asked.

     It scores the DRAFT -- the object that would be saved this second --
     so adding a photograph or filling in the floor moves it immediately.
  ------------------------------------------------------------------- */
  function renderScore(p) {
    const host = $('[data-score]');
    if (!host || !window.DARAK_DESK) return;
    const q = window.DARAK_DESK.quality(p);
    const g = window.DARAK_DESK.grade(q.score);

    host.innerHTML =
      '<div class="ascore">' +
        '<span class="qpip qpip--' + g.key + ' ascore__pip">' + I18N.num(q.score) + '</span>' +
        '<div>' +
          '<b>' + DARAK.esc(t('جودة الإعلان: ' + g.ar, 'Advert quality: ' + g.en)) + '</b>' +
          (q.faults.length
            ? '<ul class="ascore__list u-small">' +
                q.faults.map(f => '<li>' + DARAK.esc(f) + '</li>').join('') +
              '</ul>'
            : '<p class="u-small u-mb0">' +
                DARAK.esc(t('مفيش حاجة ناقصة. الإعلان ده هيتقرا كويس على الموبايل.',
                            'Nothing missing. This one will read well on a phone.')) +
              '</p>') +
        '</div>' +
      '</div>';
  }

  function showMoneyFields() {
    const grp = (DARAK.lk.purpose(draft.purpose) || {}).group;
    const want = grp === 'rent' ? 'rent'
      : draft.purpose === 'sale_installment' ? 'inst' : 'sale';
    $$('[data-money]').forEach(el => { el.hidden = el.getAttribute('data-money') !== want; });
  }

  function renderShots() {
    const host = $('[data-shotlist]');
    host.innerHTML = draft.imgs.map((im, i) =>
      '<li class="admin-shot">' +
        '<img src="' + DARAK.esc(im.preview || im.src) + '" alt="">' +
        '<div class="admin-shot__meta">' +
          '<code>' + DARAK.esc(im.src) + '</code>' +
          (im.note ? '<span class="admin-note">' + DARAK.esc(im.note) + '</span>' : '') +
        '</div>' +
        '<div class="admin-shot__act">' +
          (i > 0 ? '<button type="button" data-shot-up="' + i + '" title="' + t('قدِّم', 'Move earlier') + '">&uarr;</button>' : '') +
          (blobs[im.src] ? '<a class="admin-dl" href="' + blobs[im.src] + '" download="' +
              DARAK.esc(im.src.split('/').pop()) + '">' + t('نزّل', 'Download') + '</a>' : '') +
          '<button type="button" data-shot-x="' + i + '" title="' + t('احذف', 'Remove') + '">&times;</button>' +
        '</div>' +
      '</li>').join('');

    $$('[data-shot-x]', host).forEach(b => b.addEventListener('click', () => {
      draft.imgs.splice(Number(b.getAttribute('data-shot-x')), 1); render(); save();
    }));
    $$('[data-shot-up]', host).forEach(b => b.addEventListener('click', () => {
      const i = Number(b.getAttribute('data-shot-up'));
      const m = draft.imgs.splice(i, 1)[0];
      draft.imgs.splice(i - 1, 0, m); render(); save();
    }));
  }

  function renderQueue() {
    const n = queue.properties.length + Object.keys(queue.overrides).length;
    const host = $('[data-queue]');
    if (!n) {
      host.innerHTML = '<li class="admin-note">' +
        t('لم تُحفظ أي وحدة بعد.', 'Nothing saved yet.') + '</li>';
      return;
    }
    const rows = queue.properties.map((p, i) =>
      '<li><b>' + DARAK.esc(DARAK.unitTitle(p) || p.code) + '</b>' +
      '<span class="admin-note">' + t('إعلان جديد', 'new listing') + ' · ' + p.code + '</span>' +
      '<button type="button" data-q-x="p:' + i + '">&times;</button></li>').join('');
    const ovs = Object.keys(queue.overrides).map(code => {
      const base = DARAK.data().properties.find(p => String(p.code) === code);
      return '<li><b>' + DARAK.esc((base && DARAK.unitTitle(base)) || code) + '</b>' +
        '<span class="admin-note">' + t('تعديل', 'change') + ' · ' + code + '</span>' +
        '<button type="button" data-q-x="o:' + code + '">&times;</button></li>';
    }).join('');
    host.innerHTML = rows + ovs;
    $$('[data-q-x]', host).forEach(b => b.addEventListener('click', () => {
      const v = b.getAttribute('data-q-x');
      if (v.charAt(0) === 'p') queue.properties.splice(Number(v.slice(2)), 1);
      else delete queue.overrides[v.slice(2)];
      render(); save();
    }));
  }

  /* ------------------------------ the frame ---------------------------- */
  /* Every photo that leaves this page carries the name of who is selling.
     Not as a watermark across the middle -- those get cropped out, and a
     buyer trying to look at a kitchen should be able to look at a kitchen
     -- but as a band along the bottom, which survives a screenshot and a
     repost and does not cover anything anybody wants to see.

     EVERY LINE HERE IS SOMETHING THE SITE ALREADY SAYS. There is no street
     address on the site, so there is none here; an address invented for a
     photo is an address somebody will eventually drive to. The email is
     blank for the same reason -- info@ does not exist yet, and an address
     printed on a hundred photos that bounces is worse than no address.
     Fill it in the day Email Routing is on and every photo from then on
     carries it; the lines below are drawn only when they have something in
     them. */
  const FRAME = {
    logo:  'assets/img/logo-mark.webp',
    name:  { ar: 'دارك', en: 'Darak' },
    kind:  { ar: 'للتسويق العقاري', en: 'Real Estate & Investment' },
    site:  'darakmadinaty.com',
    phone: '0114 000 9810',
    area:  { ar: 'مدينتي · القاهرة الجديدة', en: 'Madinaty · New Cairo' },
    email: ''
  };

  /* Loaded once, not once per photo: twelve photos used to mean twelve
     requests for the same file. A failure resolves rather than rejects --
     a missing logo should cost you the mark, never the photo. */
  let logoImg = null;
  function logo() {
    if (logoImg) return logoImg;
    logoImg = new Promise(resolve => {
      const i = new Image();
      i.onload  = () => resolve(i);
      i.onerror = () => resolve(null);
      i.src = FRAME.logo;
    });
    return logoImg;
  }

  /* Draws the band onto the canvas it is given and returns a taller one.
     Growing the canvas rather than painting over the photo matters: a band
     laid on top eats the bottom of the room, and in a narrow kitchen shot
     that is the floor. */
  async function stampFrame(src) {
    const mark = await logo();
    try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch (e) { }

    const w = src.width;
    /* Proportional to the width, so a portrait and a landscape shot of the
       same room come back with a band that looks the same size, with a
       floor under it for very small images. */
    const band = Math.max(54, Math.round(w * 0.075));
    const pad  = Math.round(band * 0.26);

    const out = document.createElement('canvas');
    out.width  = w;
    out.height = src.height + band;
    const g = out.getContext('2d');

    g.drawImage(src, 0, 0);

    /* Solid, not translucent. A see-through band is legible over a dark
       sofa and invisible over a window, and you cannot know in advance
       which the photo has. */
    g.fillStyle = '#14110C';
    g.fillRect(0, src.height, w, band);
    g.fillStyle = '#C9A227';
    g.fillRect(0, src.height, w, Math.max(2, Math.round(band * 0.035)));

    const mid   = src.height + band / 2;
    const big   = Math.round(band * 0.29);
    const small = Math.round(band * 0.185);
    const ar    = (window.I18N && I18N.lang === 'ar');
    const FONT  = '"Segoe UI", "Noto Sans Arabic", system-ui, sans-serif';

    /* Canvas has no line box, so "centred" has to be worked out. A baseline
       sits at roughly 0.72 of the font size below the cap line, so centring
       a stack of n lines means putting the middle baseline at mid + 0.36 of
       the cap height, and stepping out from there. Getting this wrong is
       what made the first version look like the text had slipped. */
    const centreStack = function (lines, x, align, lead) {
      g.textAlign = align;
      const span = (lines.length - 1) * lead;
      let y = mid - span / 2 + lines[0].size * 0.36;
      lines.forEach(function (ln) {
        g.fillStyle = ln.colour;
        g.font = ln.weight + ' ' + ln.size + 'px ' + FONT;
        g.fillText(ln.text, x, y);
        y += lead;
      });
    };

    g.textBaseline = 'alphabetic';
    let x = pad;

    if (mark) {
      const h = Math.round(band * 0.60);
      const ratio = mark.naturalWidth / mark.naturalHeight || 1;
      const mw = Math.round(h * ratio);
      g.drawImage(mark, x, Math.round(mid - h / 2), mw, h);
      x += mw + Math.round(pad * 0.75);

      /* A hairline between the mark and the words. Without it the logo and
         the name read as one lump at thumbnail size. */
      g.fillStyle = 'rgba(201,162,39,.45)';
      g.fillRect(x - Math.round(pad * 0.38), Math.round(mid - band * 0.24),
                 Math.max(1, Math.round(band * 0.015)), Math.round(band * 0.48));
    }

    centreStack([
      { text: ar ? FRAME.name.ar : FRAME.name.en, size: big,   weight: '700', colour: '#F4EFE4' },
      /* Grey, not gold. Gold at this size on near-black is a smudge; the
         gold is spent on the one line that is worth spending it on. */
      { text: ar ? FRAME.kind.ar : FRAME.kind.en, size: small, weight: '400', colour: '#A79F90' }
    ], x, 'left', Math.round(big * 0.92));

    const right = [
      { text: FRAME.site,  size: small, weight: '700', colour: '#C9A227' },
      { text: FRAME.phone, size: small, weight: '400', colour: '#CFC8BA' },
      { text: FRAME.email, size: small, weight: '400', colour: '#A79F90' },
      { text: ar ? FRAME.area.ar : FRAME.area.en, size: small, weight: '400', colour: '#A79F90' }
    ].filter(function (ln) { return !!ln.text; });

    centreStack(right, w - pad, 'right', Math.round(small * 1.42));

    return out;
  }

  /* -------------------------------- photos ----------------------------- */
  /* Resized here so a 6 MB phone photo does not become a 6 MB page. 1600px
     on the long edge is more than the lightbox ever shows. */
  function ingest(files) {
    Array.prototype.forEach.call(files, file => {
      if (!/^image\//.test(file.type)) return;
      const fr = new FileReader();
      fr.onload = () => {
        const img = new Image();
        img.onload = () => {
          const max = 1600;
          const s = Math.min(1, max / Math.max(img.width, img.height));
          const c = document.createElement('canvas');
          c.width = Math.round(img.width * s);
          c.height = Math.round(img.height * s);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);

          /* The frame goes on here, where every photo passes whether it was
             chosen, dragged, or dropped twelve at a time. Nobody has to
             remember to apply it, which is the only way a thing like this
             ends up on all of them. */
          stampFrame(c).then(framed => {
            framed.toBlob(blob => {
              const code = editing || (draft._code = draft._code || nextCode());
              const name = code + '-' + (draft.imgs.length + 1) + '.jpg';
              const path = UPLOADS + name;
              blobs[path] = URL.createObjectURL(blob);
              draft.imgs.push({
                src: path,
                preview: blobs[path],
                note: Math.round(blob.size / 1024) + ' KB · ' +
                      framed.width + '×' + framed.height + ' · ' +
                      t('بإطار دارك', 'Darak frame') + ' · ' +
                      t('نزّلها وضعها في ', 'download it into ') + UPLOADS
              });
              render(); save();
            }, 'image/jpeg', 0.82);
          });
        };
        img.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }

  /* -------------------------------- export ----------------------------- */
  function js(v, ind) {
    const pad = new Array(ind + 1).join(' ');
    if (Array.isArray(v)) {
      if (!v.length) return '[]';
      if (v.every(x => typeof x !== 'object')) {
        return '[' + v.map(x => JSON.stringify(x)).join(', ') + ']';
      }
      return '[\n' + v.map(x => pad + '  ' + js(x, ind + 2)).join(',\n') + '\n' + pad + ']';
    }
    if (v && typeof v === 'object') {
      const ks = Object.keys(v);
      if (!ks.length) return '{}';
      return '{\n' + ks.map(k => pad + '  ' + k + ': ' + js(v[k], ind + 2)).join(',\n') +
             '\n' + pad + '}';
    }
    return JSON.stringify(v);
  }

  function buildFile() {
    const head = [
      '/* =============================================================================',
      '   DARAK — YOUR OWN LISTINGS AND OFFERS',
      '   =============================================================================',
      '   Written by admin.html on ' + new Date().toISOString().slice(0, 10) + '.',
      '',
      '   assets/js/data.js is GENERATED from the Property Finder export and is',
      '   overwritten whenever tools/build-data.py runs. This file is not, so',
      '   everything you add by hand belongs here.',
      '',
      '     properties[]  whole listings you added; they sort ahead of the',
      '                   imported stock.',
      '     overrides{}   changes laid field-by-field over an imported listing,',
      '                   keyed by its code. Anything you do not mention keeps',
      '                   its imported value.',
      '',
      '   Photos named assets/img/uploads/… must actually be put in that folder,',
      '   or the card falls back to the no-photo placeholder.',
      '   ========================================================================= */',
      '',
      'window.DARAK_EXTRAS = {',
      ''
    ].join('\n');

    const props = queue.properties.length
      ? '  properties: ' + js(queue.properties, 2) + ','
      : '  properties: [],';
    const ovs = Object.keys(queue.overrides).length
      ? '  overrides: ' + js(queue.overrides, 2)
      : '  overrides: {}';
    return head + props + '\n\n' + ovs + '\n};\n';
  }

  function download(name, text, type) {
    const b = new Blob([text], { type: type || 'text/javascript;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  /* --------------------------------- form ------------------------------ */
  function fillForm() {
    $$('[data-f]').forEach(el => {
      const k = el.getAttribute('data-f');
      if (el.type === 'checkbox') el.checked = !!draft[k];
      else el.value = draft[k] === undefined || draft[k] === null ? '' : draft[k];
    });
  }

  function wireForm() {
    $$('[data-f]').forEach(el => {
      const k = el.getAttribute('data-f');
      const ev = (el.tagName === 'SELECT' || el.type === 'checkbox') ? 'change' : 'input';
      el.addEventListener(ev, () => {
        draft[k] = el.type === 'checkbox' ? el.checked : el.value;
        if (k === 'purpose') showMoneyFields();
        render(); save();
      });
    });
  }

  /* ------------------------------ edit mode ---------------------------- */
  function setMode(m) {
    $$('[data-mode]').forEach(b => b.classList.toggle('is-on', b.getAttribute('data-mode') === m));
    $$('[data-when]').forEach(el => { el.hidden = el.getAttribute('data-when') !== m; });
    if (m === 'new') { editing = null; $('[data-editing]').hidden = true; }
    render(); save();
  }

  function findHits(q) {
    q = (q || '').trim().toLowerCase();
    if (q.length < 2) return [];
    return DARAK.data().properties.filter(p =>
      String(p.code).indexOf(q) === 0 ||
      (p.ref && String(p.ref).toLowerCase().indexOf(q) >= 0) ||
      (p.title_ar || '').toLowerCase().indexOf(q) >= 0 ||
      (p.title_en || '').toLowerCase().indexOf(q) >= 0
    ).slice(0, 8);
  }

  /* ------------------- admin.html?edit=<code> --------------------------
     The desk page lists adverts that need acting on -- sold and still
     being paid for, lapsing in two days -- and the action for every one
     of them is "edit that listing". Without this, acting on an alert
     meant reading a code off one page, opening another, and typing the
     code into a search box, which is enough friction that "mark it sold
     the day it sells" would not happen, and the alerts would be a list
     nobody worked through.

     Runs after the gate, so a link cannot be used to see a listing
     without signing in first -- it lands on the passcode like any other
     visit, and opens the right listing once you are through. */
  function openFromLink() {
    const code = DARAK.params().get('edit');
    if (!code) return;
    const p = DARAK.data().properties.find(x => String(x.code) === String(code));
    if (!p) return;
    pickForEdit(p);
    const note = $('[data-editing]');
    if (note) note.scrollIntoView({ block: 'center' });
  }

  function pickForEdit(p) {
    editing = String(p.code);
    const d = blank();
    const ov = queue.overrides[editing] || {};
    const src = Object.assign({}, p, ov);
    d.purpose = src.purpose; d.type = src.type; d.city = src.city;
    d.phase = src.phase || ''; d.area = src.area || '';
    d.beds = src.beds || ''; d.baths = src.baths || '';
    d.floor = src.floor || ''; d.finishing = src.finishing || '';
    d.view = src.view || ''; d.aspect = src.aspect || '';
    d.furnished = src.furnished || '';
    /* What the advert gave us, kept so toProperty() can tell an untouched
       derived value from one a person has just confirmed or corrected. */
    d.derived = {};
    (src.said || []).forEach(k => { d.derived[k] = src[k]; });
    d.availability = src.availability || '';
    d.tier = DARAK.tierOf(src);
    d.tier_from = src.tier_from || '';
    d.tier_until = src.tier_until || '';
    d.status = DARAK.statusOf(src);
    d.closed_on = src.closed_on || '';
    d.price = src.price || '';
    d.rent_monthly = (src.rent && src.rent.monthly) || '';
    d.rent_deposit = (src.rent && src.rent.deposit) || '';
    d.inst_total = (src.installment && src.installment.total) || '';
    d.inst_down = (src.installment && src.installment.down) || '';
    d.inst_monthly = (src.installment && src.installment.monthly) || '';
    d.inst_years = (src.installment && src.installment.years) || '';
    d.offer_ar = src.offer_ar || ''; d.offer_en = src.offer_en || '';
    d.title_ar = src.title_ar || ''; d.title_en = src.title_en || '';
    d.amenities = (src.amenities || []).slice();
    // imported photos stay as they are unless you add more
    d.imgs = (src.imgs || []).map(u => ({
      src: u,
      preview: (u.indexOf('/') >= 0 || u.indexOf(':') >= 0)
        ? u : DARAK.photoUrl(src, (src.imgs || []).indexOf(u))
    }));
    draft = d;
    $('[data-hits]').innerHTML = '';
    $('[data-find]').value = '';
    const note = $('[data-editing]');
    note.hidden = false;
    note.textContent = t('تعدّل الآن: ', 'Now editing: ') +
      (DARAK.unitTitle(p) || p.code) + ' · ' + p.code;
    fillForm(); buildSelects(); buildAmenities(); render(); save();
  }

  /* --------------------------------- boot ------------------------------ */
  /* =============== AN APPROVED REQUEST ARRIVES ======================

     staff.html writes this when somebody approves an owner's request and
     asks for it in the publisher. It is the owner's own figures, nothing
     more: no name, no phone number -- those stay with the request, because
     a tool that quietly pastes a mobile number into a page about to be
     published only has to go unnoticed once.

     It is read exactly once and then deleted. Leaving it would mean the
     next unit typed here starts as a copy of somebody else's flat, which
     is a worse failure than losing the prefill.

     What arrives is still a CLAIM: the owner's account of the owner's
     flat, which is why the banner says whose words these are and why the
     description is not published as it stands.
  ================================================================== */
  const HANDOFF = 'darak.admin.handoff';

  function takeHandoff() {
    let raw = null;
    try {
      raw = localStorage.getItem(HANDOFF);
      localStorage.removeItem(HANDOFF);            // once, whatever happens
    } catch (e) { return null; }
    if (!raw) return null;
    try {
      const h = JSON.parse(raw);
      if (!h || !h.fields) return null;
      Object.keys(h.fields).forEach(k => {
        const v = h.fields[k];
        if (v !== '' && v != null && k in draft) draft[k] = v;
      });
      draft._from_request = h.ref || '';
      return h;
    } catch (e) { return null; }
  }

  function showHandoff(h) {
    const box = $('#admin-from');
    if (!box) return;
    if (!h) { box.hidden = true; return; }
    box.hidden = false;
    box.innerHTML =
      '<strong>' + t('طلب معتمَد: ', 'Approved request: ') +
        DARAK.esc(h.ref || '') + '</strong>' +
      '<p>' + t(
        'الأرقام أدناه كما كتبها المالك، لا كما تحقّقنا منها. راجع كل حقل، وأعد صياغة الوصف بكلمات دارك قبل النشر. لم يُنقل اسم المالك ولا رقمه إلى هنا.',
        'The figures below are as the owner typed them, not as anyone verified them. Check every field, and rewrite the description in Darak\'s words before publishing. The owner\'s name and number were not carried across.') +
      '</p>';
  }

  function boot() {
    load();
    const handoff = takeHandoff();
    applyLang();
    buildSelects();
    buildAmenities();
    buildOfferPresets();
    fillForm();
    wireForm();
    render();
    showHandoff(handoff);
    if (handoff) save();

    $('[data-stock]').textContent =
      t('المعروض الآن: ', 'In stock: ') +
      I18N.num(DARAK.data().properties.length) + t(' وحدة', ' units');

    $('[data-lang-toggle]').addEventListener('click', toggleLang);
    $$('[data-mode]').forEach(b =>
      b.addEventListener('click', () => setMode(b.getAttribute('data-mode'))));

    $('[data-pick]').addEventListener('click', () => $('[data-files]').click());
    $('[data-files]').addEventListener('change', e => {
      ingest(e.target.files); e.target.value = '';
    });
    const drop = $('[data-drop]');
    ['dragenter', 'dragover'].forEach(k => drop.addEventListener(k, e => {
      e.preventDefault(); drop.classList.add('is-over');
    }));
    ['dragleave', 'drop'].forEach(k => drop.addEventListener(k, e => {
      e.preventDefault(); drop.classList.remove('is-over');
    }));
    drop.addEventListener('drop', e => {
      if (e.dataTransfer && e.dataTransfer.files) ingest(e.dataTransfer.files);
    });

    $('[data-addurl]').addEventListener('click', () => {
      const box = $('[data-url]');
      const v = box.value.trim();
      if (!v) return;
      draft.imgs.push({ src: v, preview: v });
      box.value = '';
      render(); save();
    });

    $('[data-find]').addEventListener('input', e => {
      const hits = findHits(e.target.value);
      const host = $('[data-hits]');
      host.innerHTML = hits.map((p, i) =>
        '<button type="button" class="admin-hit" data-hit="' + i + '">' +
        '<img src="' + DARAK.photoUrl(p, 0) + '" alt="">' +
        '<span><b>' + DARAK.esc(DARAK.unitTitle(p) || '') + '</b>' +
        '<small>' + p.code + ' · ' + DARAK.esc(DARAK.locationLine(p)) + '</small></span>' +
        '</button>').join('');
      $$('[data-hit]', host).forEach(b => b.addEventListener('click',
        () => pickForEdit(hits[Number(b.getAttribute('data-hit'))])));
    });

    $('[data-save]').addEventListener('click', () => {
      if (editing) {
        const base = DARAK.data().properties.find(p => String(p.code) === String(editing));
        const full = toProperty(draft, null);
        const diff = {};
        // only what actually differs from the imported record
        Object.keys(full).forEach(k => {
          if (JSON.stringify(full[k]) !== JSON.stringify(base[k])) diff[k] = full[k];
        });
        if (!Object.keys(diff).length) {
          alert(t('لا يوجد أي اختلاف عن الوحدة الأصلية.', 'Nothing differs from the imported listing.'));
          return;
        }
        queue.overrides[editing] = diff;
      } else {
        const code = draft._code || nextCode();
        const p = toProperty(draft, code);
        p.added = new Date().toISOString().slice(0, 10);
        queue.properties.unshift(p);
      }
      draft = blank(); editing = null;
      $('[data-editing]').hidden = true;
      fillForm(); buildSelects(); buildAmenities(); render(); save();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    $('[data-reset]').addEventListener('click', () => {
      if (!confirm(t('أفرغ النموذج؟', 'Clear the form?'))) return;
      draft = blank(); editing = null;
      $('[data-editing]').hidden = true;
      fillForm(); buildSelects(); buildAmenities(); render(); save();
    });

    $('[data-export]').addEventListener('click', () => download('extras.js', buildFile()));
    $('[data-copy]').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(buildFile());
        DARAK.toast(t('تم النسخ', 'Copied'));
      } catch (e) {
        download('extras.js', buildFile());
      }
    });

    openFromLink();
  }

  /* ======================= THE DOOR ===================================

     An owner may APPLY. Only Darak may LIST. This page is where listing
     actually happens, so this page is where that rule has to hold.

     It did not hold before: admin.html loaded no account module at all and
     opened its full editor to anyone who typed the address, while
     staff.html asked for a passcode and called itself "the door to the
     listing tool". The door was beside the doorway.

     What follows is the same gate staff.html uses -- same passcode, same
     module, same honest limit, which is that the check runs inside the
     visitor's own browser and therefore is not security and cannot be. Read
     the header of account.js. What it buys is that no route into the
     catalogue skips the question, and that the site's own description of
     itself is true. The credential that actually stops an outsider is push
     access to this repository, held by GitHub.

     boot() is called once, and only after the answer is yes: wiring a form
     nobody can see wastes nothing but confuses the next person to read it.
  ================================================================== */
  const A = window.DARAK_ACCOUNT;
  let booted = false;

  function applyGate() {
    const gate = $('#admin-gate');
    const page = $('#admin-page');
    const inside = A ? A.require(A.STAFF, gate, page) : false;

    /* Without the account module there is no way to ask the question, so
       the tool stays shut rather than falling open. */
    if (!A) {
      if (gate) gate.hidden = false;
      if (page) page.hidden = true;
    }

    const out = $('#admin-out');
    const back = $('#admin-back');
    if (out) out.hidden = !inside;
    if (back) back.hidden = !inside;

    if (inside && !booted) { booted = true; boot(); }
    if (window.DARAK && DARAK.hydrateIcons) DARAK.hydrateIcons();
  }

  function gateBoot() {
    /* The gate is account.js's, not this file's. staff.html has the very
       same one and used to carry its own copy of every message in it, so
       a fix to either landed on one of them. */
    if (A) A.wireStaffGate($('#admin-signin'), applyGate);

    const out = $('#admin-out');
    if (out) {
      out.addEventListener('click', function () {
        A.signOut();
        /* The draft stays in this browser. Signing out is "not me now", not
           "throw away the unit I was halfway through typing". */
        applyGate();
      });
    }

    applyGate();
    document.addEventListener('darak:account', applyGate);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', gateBoot);
  else gateBoot();
})();
