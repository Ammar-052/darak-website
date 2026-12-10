/* =============================================================================
   DARAK — SAY WHAT YOU WANT
   =============================================================================
   A sentence instead of eleven controls: "شقة ٣ غرف في بي ١٠ تحت ١٠ مليون
   جاردن بحري", or "3 bed apartment in B10 under 10 million with a garden
   view". Press the microphone and say it instead of typing it.

   THE HONEST PART, WHICH IS THE WHOLE POINT
   -----------------------------------------
   Two different things happen to that sentence and the buyer is told which
   is which, every time:

     KNOWN    type, bedrooms, group, budget, purpose. These are real columns
              on every unit. Filtering on them is exact and complete.

     WRITTEN  "جاردن", "بحري", "مفروش". Darak holds no column for a view or
              an aspect, so the only thing we can do is look for the word in
              the advert's own text. 208 of 901 adverts say جاردن and 41 say
              بحري -- which does NOT mean the other 860 face a wall. It means
              nobody wrote it down.

   So the panel says, in both languages: these units say so; the rest are
   unknown, not excluded. A search that silently hid 860 flats because an
   agent did not type a word would be lying to the buyer, and it is the
   easiest lie in this whole trade to tell by accident.

   The cure is upstream: admin.html should capture view, aspect and
   furnishing as proper fields, and then they graduate from WRITTEN to
   KNOWN. Until a listing carries them, this is the honest best we can do.

   THE MICROPHONE
   --------------
   The browser's own speech recognition, which handles ar-EG. It exists in
   Chrome and Edge, partly in Safari, not in Firefox -- so the button is
   only drawn when the browser actually has it, and typing always works.
   ========================================================================== */

window.DARAK_ASK = (function () {
  'use strict';

  /* ------------------------- reading the sentence ---------------------- */

  const AR_DIGITS = { '٠':'0','١':'1','٢':'2','٣':'3','٤':'4','٥':'5','٦':'6','٧':'7','٨':'8','٩':'9',
                      '۰':'0','۱':'1','۲':'2','۳':'3','۴':'4','۵':'5','۶':'6','۷':'7','۸':'8','۹':'9' };

  function normalise(s) {
    return String(s || '')
      .replace(/[٠-٩۰-۹]/g, function (d) { return AR_DIGITS[d] || d; })
      .replace(/\u0640/g, '')                 // tatweel, a decoration
      .replace(/[\u064B-\u0652]/g, '')        // harakat
      .replace(/[إأآ]/g, 'ا')
      .replace(/\s+/g, ' ')
      .toLowerCase()
      .trim();
  }

  const WORD_NUM = {
    'واحد': 1, 'واحده': 1, 'وحده': 1, 'one': 1,
    'اتنين': 2, 'اثنين': 2, 'غرفتين': 2, 'two': 2,
    'تلات': 3, 'ثلاث': 3, 'تلاته': 3, 'ثلاثه': 3, 'three': 3,
    'اربع': 4, 'اربعه': 4, 'four': 4,
    'خمس': 5, 'خمسه': 5, 'five': 5,
    'ست': 6, 'سته': 6, 'six': 6
  };

  /* Synonyms for the type ids that actually exist in data.js. Anything not
     listed here simply is not recognised, which is better than guessing. */
  const TYPE_WORDS = {
    apartment: ['شقة', 'شقه', 'شقق', 'apartment', 'apartments', 'flat'],
    duplex:    ['دوبلكس', 'دبلكس', 'duplex'],
    penthouse: ['بنتهاوس', 'بنت هاوس', 'penthouse'],
    villa:     ['فيلا', 'فيللا', 'فيلات', 'villa', 'villas'],
    twinhouse: ['توين', 'توين هاوس', 'twinhouse', 'twin house', 'twin'],
    ivilla:    ['اي فيلا', 'ivilla', 'i villa', 'i-villa'],
    chalet:    ['شاليه', 'chalet'],
    studio:    ['استوديو', 'ستوديو', 'studio'],
    office:    ['مكتب', 'office'],
    shop:      ['محل', 'shop', 'retail'],
    clinic:    ['عيادة', 'عياده', 'clinic'],
    land:      ['ارض', 'قطعة ارض', 'land', 'plot']
  };

  /* Words we can only look for in the advert's own text, with what each one
     means so the panel can say it plainly. */
  const TEXT_WORDS = [
    { w: 'جاردن',  ar: 'جاردن',        en: 'a garden' },
    { w: 'حديقة',  ar: 'حديقة',        en: 'a garden' },
    { w: 'garden', ar: 'جاردن',        en: 'a garden' },
    { w: 'فيو',    ar: 'فيو',          en: 'a view' },
    { w: 'view',   ar: 'فيو',          en: 'a view' },
    { w: 'بحري',   ar: 'بحري (شمالي)', en: 'north-facing (the breeze side)' },
    { w: 'قبلي',   ar: 'قبلي (جنوبي)', en: 'south-facing' },
    { w: 'مفروش',  ar: 'مفروش',        en: 'furnished' },
    { w: 'furnished', ar: 'مفروش',     en: 'furnished' },
    { w: 'كورنر',  ar: 'كورنر',        en: 'a corner unit' },
    { w: 'روف',    ar: 'روف',          en: 'a roof' },
    { w: 'بيزمنت', ar: 'بيزمنت',       en: 'a basement' },
    { w: 'تراس',   ar: 'تراس',         en: 'a terrace' }
  ];

  const MAX_WORDS = [
    'تحت', 'اقل من', 'مش اكتر من', 'مش اكثر من', 'حتى', 'لحد', 'في حدود', 'بحد اقصى',
    'under', 'below', 'up to', 'upto', 'max', 'maximum', 'less than', 'no more than'
  ];
  const MIN_WORDS = ['فوق', 'اكتر من', 'اكثر من', 'على الاقل', 'ابتداء من',
                     'over', 'above', 'at least', 'more than', 'starting', 'from'];

  function parse(raw) {
    const text = normalise(raw);
    const f = {};
    const words = [];
    const known = [];       // {label} — a real filter
    const written = [];     // {label} — only a word in the advert

    /* ---- type ---- */
    const types = [];
    Object.keys(TYPE_WORDS).forEach(function (id) {
      if (TYPE_WORDS[id].some(function (w) { return text.indexOf(normalise(w)) > -1; })) types.push(id);
    });
    if (types.length) {
      f.type = types;
      known.push(types.map(DARAK.typeLabel).join(' / '));
    }

    /* ---- what it is for ---- */
    if (/ايجار|للايجار|rent|rental|to let/.test(text)) {
      f.group = 'rent';
      known.push(I18N.t('ask_for_rent'));
    } else if (/تقسيط|اقساط|بالتقسيط|instal/.test(text)) {
      f.purpose = 'sale_installment'; f.group = 'sale';
      known.push(I18N.t('ask_on_plan'));
    } else if (/كاش|نقدا|cash/.test(text)) {
      f.purpose = 'sale_cash'; f.group = 'sale';
      known.push(I18N.t('ask_cash'));
    }

    /* ---- bedrooms ---- */
    let beds = null;
    /* \b AND ARABIC: in JavaScript \b sits between a \w character and a
       non-\w one, and Arabic letters are not \w -- so /\u063a\u0631\u0641\b/ can never
       match. Every pattern below ends with an explicit "not a Latin
       letter or digit" lookahead instead, which behaves in both scripts. */
    let m = text.match(/(\d+)\s*(?:\+\s*)?(?:\u063a\u0631\u0641|\u063a\u0631\u0641\u0647|\u063a\u0631\u0641\u0629|\u0627\u0648\u0636|\u0627\u0648\u0636\u0647|\u0646\u0648\u0645|bedrooms|bedroom|beds|bed|br)(?![a-z0-9])/);
    if (m) beds = Number(m[1]);
    if (beds === null) {
      Object.keys(WORD_NUM).forEach(function (w) {
        if (beds !== null) return;
        const re = new RegExp('(?:^|\\s)' + w + '\\s*(?:\u063a\u0631\u0641|\u063a\u0631\u0641\u0647|\u063a\u0631\u0641\u0629|\u0627\u0648\u0636|\u0646\u0648\u0645|bedroom|bed)(?![a-z0-9])');
        if (re.test(text)) beds = WORD_NUM[w];
      });
    }
    if (beds !== null && beds >= 0 && beds <= 12) {
      f.beds = String(beds);
      known.push(I18N.num(beds) + ' ' + I18N.t('bedrooms'));
    }

    /* ---- budget ---- */
    const money = text.match(/(\d+(?:[.,]\d+)?)\s*(مليون|م\b|million|mil\b|m\b|الف|ألف|thousand|k\b)?/g) || [];
    let amount = null;
    for (let i = 0; i < money.length; i++) {
      const bit = money[i].trim();
      if (!bit) continue;
      const num = parseFloat(bit.replace(',', '.'));
      if (!isFinite(num)) continue;
      let v = null;
      if (/مليون|million|mil\b|\bm\b|\bم\b/.test(bit)) v = num * 1e6;
      else if (/الف|ألف|thousand|\bk\b/.test(bit)) v = num * 1e3;
      else if (num >= 100000) v = num;
      if (v !== null && v >= 10000) { amount = v; break; }
    }
    if (amount !== null) {
      const wantsMin = MIN_WORDS.some(function (w) { return text.indexOf(normalise(w)) > -1; });
      const wantsMax = MAX_WORDS.some(function (w) { return text.indexOf(normalise(w)) > -1; });
      if (wantsMin && !wantsMax) {
        f.price_min = String(Math.round(amount));
        known.push(I18N.t('watch_from') + ' ' + I18N.money(amount));
      } else {
        f.price_max = String(Math.round(amount));
        known.push(I18N.t('watch_upto') + ' ' + I18N.money(amount));
      }
    }

    /* ---- group / phase, e.g. B10, بي 10, المجموعة 10 ---- */
    const zones = [];
    const zre = /(?:^|[^a-z0-9\u0600-\u06FF])(?:b|\u0628\u064a|\u0627\u0644\u0645\u062c\u0645\u0648\u0639\u0647|\u0627\u0644\u0645\u062c\u0645\u0648\u0639\u0629|\u0645\u062c\u0645\u0648\u0639\u0629|\u0645\u062c\u0645\u0648\u0639\u0647)\s*(\d{1,2})(?![0-9])/g;
    let zm;
    while ((zm = zre.exec(text)) !== null) {
      const id = 'B' + Number(zm[1]);
      if (zones.indexOf(id) === -1) zones.push(id);
    }
    if (zones.length) {
      const ok = (window.DARAK_ZONES && DARAK_ZONES.filterable()) || zones;
      const good = zones.filter(function (z) { return ok.indexOf(z) > -1; });
      if (good.length) {
        f.zones = good;
        known.push(good.map(function (z) {
          return DARAK.label(DARAK.data().phases, z) || z;
        }).join(' / '));
      }
    }

    /* ---- the rest: words we can only look for in the advert ---- */
    TEXT_WORDS.forEach(function (t) {
      if (text.indexOf(normalise(t.w)) === -1) return;
      const term = /[a-z]/.test(t.w) ? t.w : t.w;        // searched as written
      if (words.indexOf(term) > -1) return;
      words.push(term);
      const label = I18N.lang === 'ar' ? t.ar : t.en;
      if (written.indexOf(label) === -1) written.push(label);
    });
    /* An Arabic advert is written in Arabic, so an English word the buyer
       typed is paired with its Arabic twin and both are tried. Only one of
       the two needs to be present, so they cannot both go into `words` --
       the Arabic one wins, because that is what the adverts say. */
    const pairs = { garden: 'جاردن', view: 'فيو', furnished: 'مفروش' };
    Object.keys(pairs).forEach(function (en) {
      const at = words.indexOf(en);
      if (at === -1) return;
      words.splice(at, 1);
      if (words.indexOf(pairs[en]) === -1) words.push(pairs[en]);
    });
    if (words.length) f.words = words;

    return { f: f, known: known, written: written, text: text, empty: !known.length && !words.length };
  }

  /* ------------------------------ the panel ---------------------------- */

  function explain(r) {
    const out = document.getElementById('ask-out');
    if (!out) return;
    if (!r || r.empty) {
      out.hidden = false;
      out.innerHTML = '<p class="ask__miss">' + DARAK.esc(I18N.t('ask_nothing')) + '</p>';
      return;
    }
    out.hidden = false;
    let html = '';
    if (r.known.length) {
      html += '<p class="ask__line"><span class="ask__tag ask__tag--known">' +
        DARAK.esc(I18N.t('ask_known')) + '</span> ' +
        r.known.map(function (k) { return '<b>' + DARAK.esc(k) + '</b>'; }).join(' · ') + '</p>';
    }
    if (r.written.length) {
      html += '<p class="ask__line"><span class="ask__tag ask__tag--written">' +
        DARAK.esc(I18N.t('ask_written')) + '</span> ' +
        r.written.map(function (k) { return '<b>' + DARAK.esc(k) + '</b>'; }).join(' · ') + '</p>' +
        '<p class="ask__warn">' + DARAK.esc(I18N.t('ask_warn')) + '</p>';
    }
    out.innerHTML = html;
  }

  /** The querystring properties.html reads back. */
  function toQuery(f) {
    const parts = [];
    Object.keys(f).forEach(function (k) {
      const v = f[k];
      if (Array.isArray(v)) { if (v.length) parts.push(k + '=' + encodeURIComponent(v.join(','))); }
      else if (v !== '' && v != null) parts.push(k + '=' + encodeURIComponent(v));
    });
    return parts.join('&');
  }

  function go(raw) {
    const r = parse(raw);
    explain(r);
    if (r.empty) return;
    location.href = 'properties.html?' + toQuery(r.f);
  }

  /* ---------------------------- the microphone ------------------------- */

  function Recogniser() {
    return window.SpeechRecognition || window.webkitSpeechRecognition || null;
  }

  function listen(input, mic) {
    const SR = Recogniser();
    if (!SR) return;
    let rec;
    try { rec = new SR(); } catch (e) { return; }
    rec.lang = I18N.lang === 'ar' ? 'ar-EG' : 'en-GB';
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    mic.classList.add('is-live');
    mic.setAttribute('aria-label', I18N.t('ask_listening'));

    rec.onresult = function (ev) {
      const said = ev.results && ev.results[0] && ev.results[0][0] && ev.results[0][0].transcript;
      if (!said) return;
      input.value = said;
      explain(parse(said));
    };
    rec.onerror = function (ev) {
      DARAK.toast(I18N.t(ev.error === 'not-allowed' ? 'ask_mic_denied' : 'ask_mic_failed'));
    };
    rec.onend = function () {
      mic.classList.remove('is-live');
      mic.setAttribute('aria-label', I18N.t('ask_speak'));
    };
    try { rec.start(); } catch (e) { mic.classList.remove('is-live'); }
  }

  /* ------------------------------- wiring ------------------------------ */

  let started = false;
  function init() {
    const box = document.getElementById('ask');
    if (!box || started) return;
    started = true;

    const input = document.getElementById('ask-input');
    const mic = document.getElementById('ask-mic');

    /* The button only exists where the browser can actually hear. */
    if (mic && !Recogniser()) mic.remove();
    else if (mic) mic.addEventListener('click', function () { listen(input, mic); });

    box.addEventListener('submit', function (ev) { ev.preventDefault(); go(input.value); });

    /* Coming back from a search, say what was understood from the URL. */
    const q = DARAK.params();
    const back = (q.get('words') || '').split(',').filter(Boolean);
    if (back.length) {
      const labels = back.map(function (w) {
        const hit = TEXT_WORDS.filter(function (t) { return normalise(t.w) === normalise(w); })[0];
        return hit ? (I18N.lang === 'ar' ? hit.ar : hit.en) : w;
      });
      explain({ known: [], written: labels, empty: false });
    }
  }

  return { parse: parse, init: init, normalise: normalise };
})();

if (window.DARAK && DARAK.boot) DARAK.boot(function () { DARAK_ASK.init(); });
else document.addEventListener('DOMContentLoaded', function () { DARAK_ASK.init(); });
