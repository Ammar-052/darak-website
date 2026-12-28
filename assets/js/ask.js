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

  function say(ar, en) { return I18N.lang === 'ar' ? ar : en; }

  /* A word on its own, not a run of letters inside another one: "ارض" is a
     plot, "ارضي" is a ground floor, and "land" sits inside "landscape".
     Arabic glues و ف ب ل ك and ال to the front of a word, so those may
     come first. */
  function has(text, word) {
    const w = normalise(word).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp('(?:^|[^a-z0-9\\u0621-\\u064a])(?:[\\u0648\\u0641])?(?:\\u0627\\u0644|\\u0644\\u0644|\\u0628\\u0627\\u0644|[\\u0628\\u0644\\u0643])?' + w +
      '(?![a-z0-9\\u0621-\\u064a])').test(text);
  }

  const WORD_NUM = {
    'واحد': 1, 'واحده': 1, 'وحده': 1, 'one': 1,
    'اتنين': 2, 'اثنين': 2, 'غرفتين': 2, 'two': 2,
    'تلت': 3, 'تلات': 3, 'ثلاث': 3, 'تلاته': 3, 'ثلاثه': 3, 'three': 3,
    'اربع': 4, 'اربعه': 4, 'four': 4,
    'خمس': 5, 'خمسه': 5, 'five': 5,
    'ست': 6, 'سته': 6, 'six': 6, 'سبع': 7, 'سبعه': 7, 'seven': 7
  };

  /* "ستة مليون", "مليونين", "٥ مليون ونص". Money is said, not typed. */
  const MONEY_NUM = [['واحد', 1], ['اتنين', 2], ['اثنين', 2], ['تلاته', 3], ['ثلاثه', 3], ['تلات', 3], ['ثلاث', 3],
    ['اربعه', 4], ['اربع', 4], ['خمسه', 5], ['خمس', 5], ['سته', 6], ['ست', 6], ['سبعه', 7], ['سبع', 7],
    ['تمانيه', 8], ['ثمانيه', 8], ['تمن', 8], ['تسعه', 9], ['تسع', 9], ['عشره', 10], ['عشر', 10],
    ['خمستاشر', 15], ['عشرين', 20], ['one', 1], ['two', 2], ['three', 3], ['four', 4], ['five', 5],
    ['six', 6], ['seven', 7], ['eight', 8], ['nine', 9], ['ten', 10]];
  function moneyWords(t) {
    t = t.replace(/مليونين/g, '2 مليون');
    MONEY_NUM.forEach(function (m) {
      t = t.replace(new RegExp('(^|\\s)(ل|و|ال)?' + m[0].replace(/ه$/, '[هة]') + '(?=\\s+(?:مليون|ملايين|million))', 'g'), '$1$2' + m[1]);
    });
    return t.replace(/ملايين/g, 'مليون')
      .replace(/(\d+)\s*مليون\s*و\s*(?:نص|نصف)/g, function (x, n) { return (Number(n) + 0.5) + ' مليون'; })
      .replace(/(\d+)\s*مليون\s*و\s*(?:ربع)/g, function (x, n) { return (Number(n) + 0.25) + ' مليون'; })
      .replace(/(^|\s)(?:نص|نصف)\s*مليون/g, '$10.5 مليون')
      .replace(/(^|\s)مليون\s*و\s*(?:نص|نصف)/g, '$11.5 مليون');
  }

  /* Synonyms for the type ids that actually exist in data.js. Anything not
     listed here simply is not recognised, which is better than guessing. */
  const TYPE_WORDS = {
    apartment: ['شقة', 'شقه', 'شقق', 'apartment', 'apartments', 'flat', 'flats'],
    duplex:    ['دوبلكس', 'دبلكس', 'duplex'],
    penthouse: ['بنتهاوس', 'بنت هاوس', 'penthouse'],
    villa:     ['فيلا', 'فيللا', 'فيلات', 'villa', 'villas'],
    twinhouse: ['توين', 'توين هاوس', 'twinhouse', 'twin house', 'twin'],
    ivilla:    ['اي فيلا', 'ivilla', 'i villa', 'i-villa'],
    chalet:    ['شاليه', 'شاليهات', 'chalet'],
    studio:    ['استوديو', 'ستوديو', 'استديو', 'ستديو', 'studio'],
    townhouse: ['تاون هاوس', 'تاون', 'townhouse', 'town house'],
    office:    ['مكتب', 'مكاتب', 'اداري', 'office'],
    shop:      ['محل', 'محلات', 'shop', 'retail'],
    clinic:    ['عيادة', 'عياده', 'عيادات', 'clinic'],
    land:      ['ارض', 'اراضي', 'قطعة ارض', 'land', 'plot']
  };

  /* The vocabulary, and what each word is worth.

     `field` means Darak now holds a real column for it, so the sentence
     becomes a proper filter. Those columns arrived in December 2026 and
     most of the catalogue predates them, so the panel still has to say how
     many units actually carry one -- a real field that is usually empty is
     not the same as a fact.

     No `field` means there is still nowhere to put it, and all we can do is
     look for the word in the advert's text. */
  const WORDS = [
    /* What people in Madinaty name first. Read from the adverts' own words
       into real fields (facts.js), so they are filters now, not a word search. */
    { w: 'متكرر',     field: 'floor',     value: 'typ', one: true, say: ['دور متكرر', 'متكرر', 'typical floor'] },
    { w: 'ارضي',      field: 'floor',     value: '0',   one: true, say: ['ارضي', 'ارضى', 'ground floor'] },
    { w: 'شركه',      field: 'finishing', value: 'company',   one: true, say: ['تشطيب الشركه', 'تشطيب شركه', 'تشطيب الشركة', 'تشطيب شركة', 'تشطيبات الشركه', 'تشطيبات الشركة', 'developer finish'] },
    { w: 'الترا',     field: 'finishing', value: 'ultra',     one: true, say: ['الترا سوبر', 'الترا لوكس', 'هاي لوكس', 'ultra'] },
    { w: 'سوبر',      field: 'finishing', value: 'super_lux', one: true, say: ['سوبر لوكس', 'super lux'] },
    { w: 'نص',        field: 'finishing', value: 'semi',      one: true, say: ['نص تشطيب', 'نصف تشطيب', 'semi finished', 'semi-finished'] },
    { w: 'طوب',       field: 'finishing', value: 'red_brick', one: true, say: ['بدون تشطيب', 'من غير تشطيب', 'طوب احمر', 'مش متشطب', 'غير متشطب', 'core and shell', 'core & shell'] },
    { w: 'خاص',       field: 'finishing', value: 'special',   one: true, say: ['تشطيب خاص', 'تشطيبات خاصه', 'تشطيبات خاصة', 'custom finish'] },
    { w: 'حجز',       field: 'booked',    value: '1', one: true, ar: 'حجز قديم', en: 'an old booking', say: ['حجز قديم', 'عقد قديم', 'سعر قديم', 'old booking', 'old contract'] },
    { w: 'فوري',      field: 'ready',     value: '1', one: true, ar: 'جاهزة للاستلام الآن', en: 'ready now', say: ['استلام فوري', 'استلام فورى', 'جاهزه للاستلام', 'جاهزة للاستلام', 'جاهز للاستلام', 'جاهزه للسكن', 'جاهزة للسكن', 'ready to move', 'immediate delivery'] },
    { w: 'مجروح',     field: 'view',      value: 'open', say: ['غير مجروح', 'مش مجروح', 'not overlooked'] },

    { w: 'جاردن',     field: 'view',      value: 'garden' },
    { w: 'حديقة',     field: 'view',      value: 'garden' },
    { w: 'garden',    field: 'view',      value: 'garden' },
    { w: 'لاجون',     field: 'view',      value: 'lagoon' },
    { w: 'بحيرة',     field: 'view',      value: 'lagoon' },
    { w: 'بحيرات',    field: 'view',      value: 'lagoon' },
    { w: 'lagoon',    field: 'view',      value: 'lagoon' },
    { w: 'لاندسكيب',  field: 'view',      value: 'landscape' },
    { w: 'landscape', field: 'view',      value: 'landscape' },
    { w: 'مفتوح',     field: 'view',      value: 'open' },
    { w: 'open',      field: 'view',      value: 'open' },

    { w: 'بحري',      field: 'aspect',    value: 'north' },
    { w: 'شمالي',     field: 'aspect',    value: 'north' },
    { w: 'north',     field: 'aspect',    value: 'north' },
    { w: 'قبلي',      field: 'aspect',    value: 'south' },
    { w: 'south',     field: 'aspect',    value: 'south' },
    { w: 'شرقي',      field: 'aspect',    value: 'east' },
    { w: 'east',      field: 'aspect',    value: 'east' },
    { w: 'غربي',      field: 'aspect',    value: 'west' },
    { w: 'west',      field: 'aspect',    value: 'west' },

    { w: 'مفروش',     field: 'furnished', value: 'full' },
    { w: 'furnished', field: 'furnished', value: 'full' },
    { w: 'بالفرش',    field: 'furnished', value: 'full' },

    /* Still only words. Nowhere to put them yet. */
    { w: 'كورنر',  ar: 'كورنر',  en: 'a corner unit' },
    { w: 'corner', ar: 'كورنر',  en: 'a corner unit' },
    { w: 'روف',    ar: 'روف',    en: 'a roof' },
    { w: 'بيزمنت', ar: 'بيزمنت', en: 'a basement' },
    { w: 'تراس',   ar: 'تراس',   en: 'a terrace' },
    /* `w` is cut to the letters every spelling shares, because the adverts
       write فوري and فورى, أرضي and ارضي. `say` is what people type. */
    { w: 'ول سكن',  ar: 'أول سكن',  en: 'never lived in',  say: ['اول سكن', 'first use', 'never lived in', 'brand new'] },
    { w: 'تشطيب',   not: 'finishing', ar: 'تشطيب',    en: 'finished',        say: ['متشطب', 'تشطيب', 'سوبر لوكس', 'finished', 'finishing'] },
    { w: 'جولف',    ar: 'جولف',     en: 'the golf course', say: ['جولف', 'golf'] },
    { w: 'سمارت',   ar: 'سمارت هوم', en: 'a smart home',   say: ['سمارت', 'smart home'] }
  ];

  /* "فيو" on its own says a unit has some view worth naming, but not which.
     It is not a filter -- it would be guessing -- so it only prompts. */
  const VAGUE = ['فيو', 'view'];


  const MAX_WORDS = [
    'تحت', 'اقل من', 'مش اكتر من', 'مش اكثر من', 'حتى', 'لحد', 'في حدود', 'بحد اقصى',
    'under', 'below', 'up to', 'upto', 'max', 'maximum', 'less than', 'no more than'
  ];
  const MIN_WORDS = ['فوق', 'اكتر من', 'اكثر من', 'على الاقل', 'ابتداء من',
                     'over', 'above', 'at least', 'more than', 'starting', 'from'];

  /* Places with a name instead of a B number. Read first and taken out of
     the sentence, or "فيلا جاردنز" is heard as a villa with a garden and
     "East Hub" as a flat that faces east. */
  const PLACES = [
    ['PRIVADO', /بريفادو|privado/g],
    ['VG', /فيلا جاردنز|فيلا جاردينز|villa gardens/g],
    ['CRAFT', /كرافت زون|الكرافت|craft zone/g],
    ['EASTHUB', /ايست هاب|east hub/g],
    ['OPENAIR', /اوبن اير|open air/g]
  ];

  /* A sentence that is a question, not a wish. What Egyptians type into
     Google about Madinaty is this at least as often as it is "3 غرف":
     what is a metre worth, how do I sell mine, what does the broker take.
     Each goes to the page that answers it. `first` means the page wins
     even when the sentence also names a flat. */
  const QUESTIONS = [
    { re: /(?:ابيع|بيع|اعرض|اسوق)\s*(?:ال)?(?:شقتي|شقتى|فيلتي|فيلتى|وحدتي|وحدتى|عقاري|بيتي)|sell my|list my/, href: 'add-property.html', first: true,
      ar: 'اعرض وحدتك معنا للبيع أو الإيجار', en: 'List your unit with us' },
    { re: /(?:تسوي|تسوى|تساوي|تستاهل)\s*كام|سعر\s*(?:شقتي|شقتى|وحدتي|وحدتى|فيلتي)|تقييم|what is my .* worth|valuation|value my/, href: 'add-property.html#valu', first: true,
      ar: 'احسب سعر وحدتك في دقيقة', en: 'Value your unit in a minute' },
    { re: /(?:سعر|اسعار|بكام|متوسط)\s*(?:ال)?متر|سعر المتر|المتر بكام|متوسط (?:ال)?اسعار|^\s*اسعار|price per (?:square )?met|average price|^prices/, href: 'prices.html', first: true,
      ar: 'جدول سعر المتر في كل مجموعة اليوم', en: 'The price of a square metre in every group, today' },
    { re: /عمول[هة]|سمسر[هة]|commission|broker fee/, href: 'prices.html#costs', first: true,
      ar: 'العمولة وباقي تكاليف الشراء', en: 'The commission and the other costs of buying' },
    { re: /ضريب[هة]|رسوم (?:ال)?نقل|نقل (?:ال)?ملكي[هة]|شهر عقاري|عقد ابتدائي|transfer fee|property tax/, href: 'prices.html#costs', first: true,
      ar: 'تكاليف نقل الملكية والضريبة', en: 'Transfer costs and the tax' },
    { re: /تمويل عقاري|احسب القسط|حاسب[هة]|القسط كام|mortgage|instalment calculator/, href: 'index.html#calculator', first: false,
      ar: 'حاسبة الأقساط', en: 'The instalment calculator' }
  ];

  const ELSEWHERE = /الرحاب|التجمع|الشروق|العاصم[هة] الاداري|الساحل|الشيخ زايد|اكتوبر|مصر الجديد|مدين[هة] نصر|المعادي|العبور|new cairo|rehab|sheikh zayed|new capital/;

  function parse(raw) {
    let text = moneyWords(normalise(raw));
    const f = {};
    const notes = [];
    let page = null;
    QUESTIONS.some(function (q) {
      if (!q.re.test(text)) return false;
      page = { href: q.href, first: q.first, label: say(q.ar, q.en) };
      return true;
    });
    const words = [];
    const known = [];       // {label} — a real filter
    const written = [];     // {label} — only a word in the advert

    /* ---- the place ---- */
    const named = [];
    PLACES.forEach(function (p) {
      const cut = text.replace(p[1], ' ');
      if (cut !== text) { named.push(p[0]); text = cut; }
    });
    let city = '';
    if (/مدين[هة] نور|نور سيتي|(?:^|\s)(?:في|فى|ب)\s*نور(?![\u0621-\u064a])|noor/.test(text)) city = 'noor';
    else if (/ساوث ?ميد|south ?med/.test(text)) city = 'southmed';
    else if (/مدينتي|مدينتى|madinaty/.test(text)) city = 'madinaty';
    if (city) {
      f.city = city;
      known.push(DARAK.label(DARAK.data().cities, city) || city);
    } else if (!named.length && ELSEWHERE.test(text)) {
      notes.push(say('وحدات دارك في مدينتي ومدينة نور وساوث ميد، وليست في كل المناطق.',
                     'Darak’s units are in Madinaty, Noor City and South Med, not everywhere.'));
    }

    /* ---- the size, taken out so that 120 is not read as money ---- */
    text = text.replace(/(?:من\s*|between\s*|from\s*)?(\d{2,4})\s*(?:متر|م)?\s*(?:ل|الي|الى|لحد|-|to|and)\s*(\d{2,4})\s*(?:متر|م2|م²|م(?![\u0621-\u064a])|sqm|m2|m²|met(?:er|re)s?)/, function (all, a, b) {
      a = Number(a); b = Number(b);
      if (a < 20 || b > 5000 || a >= b) return all;
      f.area_min = String(a); f.area_max = String(b);
      return ' ';
    });
    if (!f.area_min) {
      text = text.replace(/(اكبر من|اكتر من|اكثر من|فوق|علي الاقل|على الاقل|over|above|at least|more than|اصغر من|اقل من|تحت|لحد|حتى|under|below|up to|less than)?\s*(\d{2,4})\s*(?:متر|م2|م²|م(?![\u0621-\u064a])|sqm|m2|m²|met(?:er|re)s?|m(?![a-z0-9]))/, function (all, cmp, n) {
        n = Number(n);
        if (n < 40 || n > 5000) return all;
        if (/اكبر|اكتر|اكثر|فوق|الاقل|over|above|least|more/.test(cmp || '')) f.area_min = String(n);
        else if (cmp) f.area_max = String(n);
        else {
          /* "116 متر" is a particular flat here, sold by its size, not "somewhere
             near 116". Where that size exists it is taken at its word, give or
             take two metres; "حوالي" and sizes we do not have stay loose. */
          const near = function (d) { return DARAK.search({ area_min: String(n - d), area_max: String(n + d) }).length; };
          const loose = /حوالي|تقريبا|في حدود|about|around/.test(text) || near(2) < 6;
          f.area_min = String(loose ? Math.round(n * 0.9) : n - 2); f.area_max = String(loose ? Math.round(n * 1.1) : n + 2);
        }
        return ' ';
      });
    }
    if (f.area_min || f.area_max) {
      const unit = say(' م²', ' m²');
      known.push(f.area_min && f.area_max ? say('من ', '') + I18N.num(Number(f.area_min)) + say(' إلى ', ' to ') + I18N.num(Number(f.area_max)) + unit
        : f.area_min ? I18N.t('watch_from') + ' ' + I18N.num(Number(f.area_min)) + unit
        : I18N.t('watch_upto') + ' ' + I18N.num(Number(f.area_max)) + unit);
    }

    /* ---- type ---- */
    const types = [];
    Object.keys(TYPE_WORDS).forEach(function (id) {
      if (TYPE_WORDS[id].some(function (w) { return has(text, w); })) types.push(id);
    });
    /* A studio is not a type of its own in the records: it is a flat with one
       room. Asked for as a type it found nothing, every time. */
    const studio = types.indexOf('studio');
    if (studio > -1) {
      types.splice(studio, 1);
      if (types.indexOf('apartment') === -1) types.push('apartment');
      f.beds = '1';
      known.push(say('استوديو (غرفة واحدة)', 'studio (one room)'));
    }
    if (types.length) {
      f.type = types;
      known.push(types.map(DARAK.typeLabel).join(' / '));
    }

    /* ---- a garden of its own: "ارضي بجاردن", "حديقه خاصه". Not a view of one. */
    const own = /(?:ال)?ارض[يى]\s*(?:ب|\+|و|مع )\s*(?:ال)?(?:جاردن|حديق[هة]|جنين[هة])|(?:ب|ال)?(?:حديق[هة]|جاردن|جنين[هة])\s*خاص[هة]?|private garden|own garden/;
    if (own.test(text)) {
      f.garden = '1';
      known.push(say('أرضي بحديقة خاصة', 'ground floor with its own garden'));
      text = text.replace(own, ' ');
    }

    /* ---- the floor by its number: "الدور التالت", "دور رابع" ---- */
    const FL = [['1', 'اول'], ['2', 'تاني|ثاني'], ['3', 'تالت|ثالث'], ['4', 'رابع'], ['5', 'خامس'], ['6', 'سادس']];
    const fl = /(?:ال|بال)?دور\s*(?:ال)?([\u0621-\u064a]+|[1-6])(?![\u0621-\u064a0-9])/.exec(text);
    const hit = fl && FL.filter(function (x) { return x[0] === fl[1] || new RegExp('^(?:' + x[1] + ')$').test(fl[1]); })[0];
    if (hit) {
      f.floor = hit[0];
      known.push(I18N.t('floor') + ' ' + (DARAK.label(DARAK.data().floors, hit[0]) || hit[0]));
      text = text.replace(fl[0], ' ');
    }

    /* ---- what it is for ---- */
    /* "غير مفروشة" holds the word مفروش and means the opposite. */
    const bare = /(?:غير|مش|بدون|من غير)\s*(?:ال)?(?:مفروش[هة]?|فرش|عفش)|(?:^|\s)فاضي[هة]?(?=\s|$)|unfurnished/;
    const empty = bare.test(text);
    if (empty) text = text.replace(bare, ' ');
    const purposeLabel = function (id) { return DARAK.label(DARAK.data().purposes, id) || id; };
    const newLaw = /ايجار جديد|قانون جديد|new law/.test(text);
    if (newLaw || /ا[يس]?ت?[يئ]?جار|للايجار|(?:^|[^a-z])rent|to let/.test(text)) {
      f.group = 'rent';
      if (/(?:^|\s)(?:ال)?يومي(?=\s|$)|باليوم|daily|per day|per night/.test(text)) {
        notes.push(say('لا يوجد إيجار يومي مسجّل على الموقع الآن. هذه وحدات الإيجار الشهري، واسأل المستشار عن المدد القصيرة.',
                       'No daily lets are recorded on the site now. These are the monthly ones; ask the consultant about short stays.'));
      }
      if (empty || newLaw) { f.purpose = 'rent_newlaw'; known.push(purposeLabel('rent_newlaw')); }
      else if (/مفروش|بالفرش|بالعفش|furnished/.test(text)) {
        f.purpose = 'rent_furnished'; known.push(purposeLabel('rent_furnished'));
        text = text.replace(/مفروش[هة]?|بالفرش|بالعفش|furnished/g, ' ');
      } else known.push(I18N.t('ask_for_rent'));
    } else if (/(?:بدون|من غير)\s*(?:دفع[هة]\s*)?مقدم|zero down|no down/.test(text)) {
      f.purpose = 'sale_installment'; f.group = 'sale';
      known.push(I18N.t('ask_on_plan'));
      notes.push(say('هذه كل وحدات التقسيط. المقدم يختلف من وحدة لأخرى، فاسأل المستشار عن أقل مقدم متاح.',
                     'These are all the units on a plan. The down payment differs from one to the next: ask for the lowest available.'));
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
    let m = text.match(/(\d+)\s*(?:\+\s*)?(?:\u063a\u0631\u0641|\u063a\u0631\u0641\u0647|\u063a\u0631\u0641\u0629|\u0627\u0648\u0636|\u0627\u0648\u0636\u0647|\u0646\u0648\u0645|bedrooms|bedroom|beds|bed|br)(?![a-z0-9\u0621-\u064a])/);
    if (m) beds = Number(m[1]);
    if (beds === null) {
      Object.keys(WORD_NUM).forEach(function (w) {
        if (beds !== null) return;
        const re = new RegExp('(?:^|\\s)' + w + '\\s*(?:\u063a\u0631\u0641|\u063a\u0631\u0641\u0647|\u063a\u0631\u0641\u0629|\u0627\u0648\u0636|\u0646\u0648\u0645|bedroom|bed)(?![a-z0-9])');
        if (re.test(text)) beds = WORD_NUM[w];
      });
    }
    /* "غرفتين وصالة" says two without any number in it. */
    if (beds === null && /غرفتين|اوضتين/.test(text)) beds = 2;
    if (beds === null && /(?:غرف[هة]|اوض[هة])\s*(?:نوم\s*)?واحد[هة]/.test(text)) beds = 1;
    if (beds !== null && beds >= 0 && beds <= 12) {
      f.beds = String(beds);
      known.push(I18N.num(beds) + ' ' + I18N.t('bedrooms'));
    }

    /* ---- "مقدم 2 مليون": what can be paid now, not the whole price ---- */
    const down = /(?:مقدم|down ?payment)\s*(?:حتي|حتى|لحد|في حدود|حوالي|اقل من|تحت|up to|under|of)?\s*(\d+(?:[.,]\d+)?)\s*(مليون|million|m(?![a-z0-9])|الف|thousand|k(?![a-z]))/.exec(text);
    if (down) {
      f.max_down = String(Math.round(parseFloat(down[1].replace(',', '.')) * (/الف|thousand|k/.test(down[2]) ? 1e3 : 1e6)));
      f.group = 'sale'; if (!f.purpose) f.purpose = 'sale_installment';
      known.push(say('المطلوب الآن حتى ', 'needed now up to ') + I18N.money(Number(f.max_down), { short: true }));
      text = text.replace(down[0], ' ');
    }
    /* "بادجيت 25" for a flat to let is twenty-five thousand. */
    if (f.group === 'rent') text = text.replace(/((?:بادجي?ت|ميزاني[هة]|ميزانيتي|budget|لحد|حتي|حتى|في حدود|تحت)\s*(?:ال)?\s*)(\d{2,3})(?!\d|\s*(?:الف|مليون|k|m|متر|م))/g, '$1$2 الف');

    /* ---- budget ---- */
    const money = text.match(/(\d+(?:[.,]\d+)?)\s*(مليون|م\b|million|mil\b|m\b|الف|ألف|thousand|k\b)?/g) || [];
    let amount = null;
    /* "من ٥ لـ ٨ مليون": both ends, not just the last one. */
    const range = text.match(/(\d+(?:\.\d+)?)\s*(?:مليون|million|m)?\s*(?:ل|الي|الى|لحد|-|to|and)\s*(\d+(?:\.\d+)?)\s*(مليون|million|mil(?![a-z])|m(?![a-z0-9])|الف|thousand|k(?![a-z]))/);
    if (range && Number(range[1]) < Number(range[2])) {
      const by = /الف|thousand|k/.test(range[3]) ? 1e3 : 1e6;
      f.price_min = String(Math.round(Number(range[1]) * by));
      f.price_max = String(Math.round(Number(range[2]) * by));
      known.push(I18N.t('watch_from') + ' ' + I18N.money(Number(f.price_min)) + ' ' + I18N.t('watch_upto') + ' ' + I18N.money(Number(f.price_max)));
    }
    for (let i = 0; i < money.length && !f.price_max; i++) {
      const bit = money[i].trim();
      if (!bit) continue;
      const num = parseFloat(bit.replace(',', '.'));
      if (!isFinite(num)) continue;
      let v = null;
      if (/مليون|million|mil\b|[\d\s]m$/.test(bit)) v = num * 1e6;
      else if (/الف|ألف|thousand|[\d\s]k$/.test(bit)) v = num * 1e3;
      else if (num >= (f.group === 'rent' ? 5000 : 100000)) v = num;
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
    const zones = named.slice();
    const zre = /(?:^|[^a-z0-9\u0621-\u064a])(?:b|\u0628\u064a|\u0627\u0644\u0645\u062c\u0645\u0648\u0639\u0647|\u0627\u0644\u0645\u062c\u0645\u0648\u0639\u0629|\u0645\u062c\u0645\u0648\u0639\u0629|\u0645\u062c\u0645\u0648\u0639\u0647)\s*(\d{1,2})(?![0-9])/g;
    let zm;
    while ((zm = zre.exec(text)) !== null) {
      const id = 'B' + Number(zm[1]);
      if (zones.indexOf(id) === -1) zones.push(id);
    }
    /* "مجموعه 87": the number says which B it is in -- 87 is B8, 122 is B12. */
    const cl = /(?:مجموع[هة]|\u0645\u062c)\s*(?:رقم)?\s*(1[6-9]|[2-9]\d|1\d\d)(?!\d)/.exec(text);
    if (cl) {
      const id = 'B' + Math.floor(Number(cl[1]) / 10), n = DARAK.countIf({}, 'cluster', cl[1]);
      if (n) { f.cluster = cl[1]; known.push(say('المجموعة رقم ', 'group no. ') + cl[1]); }
      else {
        zones.push(id);
        notes.push(say('المجموعة ' + cl[1] + ' تقع في ' + id + '، ولا يوجد إعلان كتب رقمها الآن. هذه كل الوحدات في ' + id + '.',
                       'Group ' + cl[1] + ' is in ' + id + ', and no advert names it now. These are all the units in ' + id + '.'));
      }
    }
    if (/لمد[هة]|المد[هة]|مد[هة]\s|شهور|اشهر|for (?:a |one |\d+ )?(?:year|month)/.test(text) && f.group === 'rent')
      notes.push(say('مدة العقد يحددها المالك. اسأل المستشار عنها قبل المعاينة.', 'The owner sets the length of the lease. Ask the consultant about it before the viewing.'));
    if (/مطبخ|kitchen/.test(text)) { f.amenities = ['kitchen']; known.push(DARAK.label(DARAK.data().amenities, 'kitchen')); }
    if (/تكييف|تكيف|مكيف|air ?con/.test(text)) { (f.amenities = f.amenities || []).push('ac'); known.push(DARAK.label(DARAK.data().amenities, 'ac')); }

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

    /* ---- a bargain, or the cheapest ---- */
    if (/لقط[هة]|فرص[هة]|bargain|good deal/.test(text)) {
      f.deal = '1';
      known.push(say('سعر المتر أقل من الوحدات المشابهة', 'asks less per m² than similar units'));
    }
    if (/ارخص|رخيص|اقل سعر|cheapest|cheap(?![a-z])/.test(text)) {
      f.sort = 'price_asc';
      known.push(say('الأقل سعراً أولاً', 'cheapest first'));
    }
    if (/من المالك|بدون (?:وسيط|سمسار|سماسر[هة])|من غير (?:وسيط|سمسار)|by owner|no broker/.test(text)) {
      notes.push(say('الوحدات هنا من خلال مكتب دارك، وليست من المالك مباشرة. ورقم المستشار المسؤول على صفحة كل وحدة.',
                     'The units here come through Darak’s office, not straight from the owner. The consultant’s number is on each unit’s page.'));
    }

    /* ---- a model: "نموذج 500", "فيلا F3" ---- */
    const model = text.match(/(?:نموذج|موديل|model)\s*([a-z]?\d{1,3}|[a-z])(?![a-z0-9])/) ||
      (types.indexOf('villa') > -1 && text.match(/(?:^|\s)([c-z]\d)(?=\s|$)/));
    if (model) {
      words.push(/^[a-z]\d/.test(model[1]) ? model[1] : 'نموذج ' + model[1]);
      written.push(say('نموذج ', 'model ') + model[1].toUpperCase());
    }

    /* ---- the rest -------------------------------------------------------
       A word with a field becomes a real filter and is listed as RECORDED.
       A word without one can only be looked for in the advert's text and is
       listed as WRITTEN. Both are shown apart from the exact filters, and
       both carry the warning, because a unit that never answered is not a
       unit that answered no. */
    const recorded = [];
    const picked = {};
    WORDS.forEach(function (t) {
      if (!(t.say || [t.w]).some(function (s) { return text.indexOf(normalise(s)) > -1; })) return;
      if (t.field) {
        const key = t.field + ':' + t.value;
        if (picked[key]) return;
        if (t.one && f[t.field] !== undefined) return;      // one floor, one finishing: the first that was named
        if (t.field === 'floor' && f.garden) return;        // "ground with a garden" has said it already
        picked[key] = true;
        if (t.one) { f[t.field] = t.value; recorded.push({ field: t.field, value: t.value, label: t.ar ? say(t.ar, t.en) : '' }); return; }
        (f[t.field] = f[t.field] || []).push(t.value);
        recorded.push({ field: t.field, value: t.value });
        return;
      }
      if (t.not && f[t.not] !== undefined) return;      // "نص تشطيب" is already a filter; "تشطيب" adds nothing
      /* An English-only word is searched as the Arabic the adverts use. */
      const term = t.w;
      if (words.indexOf(term) === -1) words.push(term);
      const label = I18N.lang === 'ar' ? t.ar : t.en;
      if (written.indexOf(label) === -1) written.push(label);
    });
    const pairs = { corner: 'كورنر' };
    Object.keys(pairs).forEach(function (en) {
      const at = words.indexOf(en);
      if (at === -1) return;
      words.splice(at, 1);
      if (words.indexOf(pairs[en]) === -1) words.push(pairs[en]);
    });

    /* Someone who says only "فيو" has told us they care, not what about. */
    let vague = false;
    if (!recorded.some(function (r) { return r.field === 'view'; })) {
      vague = VAGUE.some(function (v) { return text.indexOf(normalise(v)) > -1; });
    }

    if (words.length) f.words = words;

    return { f: f, known: known, recorded: recorded, written: written, vague: vague,
             notes: notes, page: page,
             text: text, empty: !known.length && !words.length && !recorded.length };
  }

  /* ------------------------------ the panel ---------------------------- */

  /* What a recorded box is called, in the language on screen. The home page
     says the same words from here: it once wrote "typ" to an Arabic reader. */
  const LOOKUP = { view: 'views', aspect: 'aspects', furnished: 'furnishings', floor: 'floors', finishing: 'finishings' };
  function named(x) {
    if (x.label) return x.label;
    const list = DARAK.data()[LOOKUP[x.field]], row = list && DARAK.label(list, x.value);
    if (row) return (x.field === 'floor' ? I18N.t('floor') + ' ' : '') + row;
    const t = WORDS.filter(function (w) { return w.field === x.field && w.value === x.value && w.ar; })[0];
    return t ? say(t.ar, t.en) : String(x.value);
  }

  function explain(r) {
    const out = document.getElementById('ask-out');
    if (!out) return;
    if (!r || (r.empty && !r.page)) {
      out.hidden = false;
      out.innerHTML = '<p class="ask__miss">' + DARAK.esc((r && r.notes && r.notes[0]) || I18N.t('ask_nothing')) + '</p>';
      return;
    }
    out.hidden = false;
    let html = '';

    const line = function (tag, cls, items, extra) {
      return '<p class="ask__line"><span class="ask__tag ask__tag--' + cls + '">' +
        DARAK.esc(tag) + '</span> ' +
        items.map(function (k) { return '<b>' + DARAK.esc(k) + '</b>'; }).join(' · ') +
        (extra ? ' <span class="ask__aside">' + DARAK.esc(extra) + '</span>' : '') + '</p>';
    };

    if (r.known && r.known.length) html += line(I18N.t('ask_known'), 'known', r.known);

    /* A real field, so say how much of the catalogue has actually filled it
       in. "219 of 901 recorded it" is a fact a buyer can act on; a bare
       result count is not. */
    if (r.recorded && r.recorded.length) {
      const all = DARAK.data().properties || [];
      const labels = r.recorded.map(function (x) {
        const row = named(x);
        const n = DARAK.countIf({}, x.field, LOOKUP[x.field] && !/^(floor|finishing)$/.test(x.field) ? [x.value] : x.value);
        return row + ' (' + I18N.num(n) + ')';
      });
      const quiet = r.recorded.reduce(function (worst, x) {
        const said = all.filter(function (u) { return x.field === 'ready' ? !!u.availability : u[x.field] !== undefined && u[x.field] !== null && u[x.field] !== ''; }).length;
        return Math.max(worst, all.length - said);
      }, 0);
      html += line(I18N.t('ask_recorded'), 'recorded', labels);
      html += '<p class="ask__warn">' + DARAK.esc(
        I18N.lang === 'ar'
          ? 'ما يظهر هنا مكتوب فعلاً في الإعلان. وهناك ' + I18N.num(quiet) + ' وحدة لم تذكر هذه المعلومة، ' +
            'فهي غير معروفة وليست مستبعدة. اسأل المستشار عنها.'
          : 'These are real fields in Darak, but ' + I18N.num(quiet) + ' units have not filled ' +
            'them in yet. What you see did say so — the rest are unknown, not excluded.'
      ) + '</p>';
    }

    if (r.written && r.written.length) {
      html += line(I18N.t('ask_written'), 'written', r.written);
      html += '<p class="ask__warn">' + DARAK.esc(I18N.t('ask_warn')) + '</p>';
    }

    (r.notes || []).forEach(function (n) { html += '<p class="ask__warn">' + DARAK.esc(n) + '</p>'; });
    if (r.page) html += '<p class="ask__line"><a class="arrowlink" href="' + r.page.href + '">' + DARAK.esc(r.page.label) + '</a></p>';

    /* "فيو" with nothing after it. */
    if (r.vague) {
      html += '<p class="ask__warn">' + DARAK.esc(I18N.t('ask_vague')) + '</p>';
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

  /** Where a sentence leads: the page that answers it, or the results. */
  function target(r) {
    if (r.page && (r.page.first || r.empty)) {
      const z = r.f.zones && r.f.zones[0];
      return r.page.href + (z && r.page.href === 'prices.html' ? '#' + z : '');
    }
    if (r.empty) return '';
    /* What was said about the results travels with them. */
    try { sessionStorage.setItem('darak.ask.notes', JSON.stringify(r.notes || [])); } catch (e) { }
    return 'properties.html?' + toQuery(r.f);
  }

  function go(raw) {
    const r = parse(raw);
    explain(r);
    const to = target(r);
    if (to) location.href = to;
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

    /* Coming back from a search, say again what was understood, so the
       warning about silent units is on screen beside the results and not
       only on the screen the buyer has already left. */
    const q = DARAK.params();
    const recorded = [];
    ['view', 'aspect', 'furnished'].forEach(function (field) {
      (q.get(field) || '').split(',').filter(function (v) { return v && v !== 'list'; }).forEach(function (v) {
        recorded.push({ field: field, value: v });
      });
    });
    ['floor', 'finishing', 'booked', 'ready'].forEach(function (field) {
      if (q.get(field)) recorded.push({ field: field, value: q.get(field) });
    });
    const back = (q.get('words') || '').split(',').filter(Boolean);
    const labels = back.map(function (w) {
      const hit = WORDS.filter(function (t) { return !t.field && normalise(t.w) === normalise(w); })[0];
      return hit ? (I18N.lang === 'ar' ? hit.ar : hit.en) : w;
    });
    let notes = [];
    try { notes = JSON.parse(sessionStorage.getItem('darak.ask.notes') || '[]'); sessionStorage.removeItem('darak.ask.notes'); } catch (e) { }
    if (recorded.length || labels.length || notes.length) {
      explain({ known: [], recorded: recorded, written: labels, notes: notes, vague: false, empty: false });
    }
  }

  return { parse: parse, init: init, named: named, normalise: normalise, target: target };
})();

if (window.DARAK && DARAK.boot) DARAK.boot(function () { DARAK_ASK.init(); });
else document.addEventListener('DOMContentLoaded', function () { DARAK_ASK.init(); });
