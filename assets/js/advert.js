/* =============================================================================
   advert.js -- READS AN OWNER'S MESSAGE AND FILLS THE NEW-UNIT FORM

   An owner sends one message on WhatsApp: "شقة للبيع B12 ١٣٣ متر ٣ غرف..."
   and somebody typed it again into twenty-five boxes. Paste it instead.

   It only fills what the message says. Anything it is not sure of stays empty,
   because an empty box is seen and a wrong number is published. A phone number
   goes to the owner's private box and never into the advert's text.

   Measured against the company's own adverts:   node tests/advert-check.js
   ========================================================================== */
window.DARAK_ADVERT = (function () {
  'use strict';
  const L = '\u0621-\u064aa-z0-9', PHONE = /(?:\+?\s*2)?\s?0?1[0125](?:[\s\-.]?\d){8}(?!\d)/g;
  function norm(s) {
    return String(s || '').replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); }).replace(/[۰-۹]/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'.indexOf(d); })
      .replace(/[\u0640\u064B-\u0652\u200e\u200f*#_]/g, '').replace(/[إأآ]/g, 'ا').replace(/ى(?=\s|$)/g, 'ي').replace(/ة/g, 'ه').replace(/٫/g, '.').replace(/٬/g, ',')
      .replace(/(\d)[,،](?=\d{3}(?!\d))/g, '$1').toLowerCase().replace(/[ \t]+/g, ' ');
  }
  /** a word standing alone, with whatever Arabic glues to its front */
  function W(w) { return '(?:^|[^' + L + '])(?:[وفبلك]|ال|لل|بال|وال)?(?:' + w + ')(?![' + L + '])'; }
  function has(t, w) { return new RegExp(W(w)).test(t); }
  const NUMS = { 'واحده?': 1, 'اتنين|اثنين|اثنان': 2, 'تلات|ثلاث|تلاته|ثلاثه|3': 3, 'اربع|اربعه|4': 4, 'خمس|خمسه|5': 5, 'ست|سته|6': 6, 'سبع|سبعه|7': 7 };
  function words(t) {        // "ثلاث غرف" and "6 مليون ونص" as digits
    Object.keys(NUMS).forEach(function (k) { t = t.replace(new RegExp('(^|[^' + L + '])(?:' + k + ')(?=\\s+(?:غرف|اوض|حمام|نوم|مليون|ملايين))', 'g'), '$1' + NUMS[k]); });
    return t.replace(/غرفتين|غرفتان|غرفتا|اوضتين/g, '2 غرف').replace(/حمامين|حمامان/g, '2 حمام').replace(/مليونين/g, '2 مليون').replace(/ملايين/g, 'مليون')
      .replace(/(\d+)\s*(?:مليون)?\s*و\s*(?:نص|نصف)(\s*مليون)?/g, function (x, n) { return Number(n) + 0.5 + ' مليون'; }).replace(/(\d+)\s*(?:مليون)?\s*و\s*ربع(\s*مليون)?/g, function (x, n) { return Number(n) + 0.25 + ' مليون'; })
      .replace(/(\d+)\s*مليون\s*و\s*(\d{2,3})\s*(?:الف)?/g, function (x, a, b) { return Number(a) + Number(b) / 1000 + ' مليون'; });
  }
  const N = '(\\d+(?:\\.\\d+)?)\\s*(مليون|م(?![' + L + '²])|million|mil|m(?![a-z0-9²])|الف|k(?![a-z])|thousand)?';
  function amount(n, unit) { n = Number(n); const u = unit || ''; if (/مليون|^م$|mil|^m$/.test(u)) n *= 1e6; else if (/الف|k|thousand/.test(u)) n *= n < 10000 ? 1e3 : 1; return Math.round(n); }
  /** the first amount written after one of these words, within a few characters */
  function after(t, w, min, max) {
    const re = new RegExp('(?:' + w + ')[^\\d\\n]{0,26}?' + N, 'g'); let m;
    while ((m = re.exec(t))) { if (m[2] === 'م' && +m[1] >= 40) continue; const v = amount(m[1], m[2]);      // 239م is a size, 6.5م is money
      if (v >= min && v <= max) return v; } return null;
  }
  function first(t, list) { let best = null, at = 1e9; list.forEach(function (x) { const m = new RegExp(W(x[1])).exec(t); if (m && m.index < at) { at = m.index; best = x[0]; } }); return best; }

  const TYPES = [['penthouse', 'بنت ?هاوس|penthouse'], ['duplex', 'دوبلي?كس|دبلكس|duplex'], ['ivilla', 'اي ?فيلا|i-? ?villa'], ['twinhouse', 'توين ?هاوس|توين|twin ?house'], ['townhouse', 'تاون ?هاوس|تاون|town ?house'], ['villa', 'فيلا|فيللا|فيلات|فيلتان|فلتان|قصر|villa'], ['chalet', 'شاليه|chalet'],
    ['clinic', 'عياده|clinic'], ['office', 'مكتب|اداري|office'], ['restaurant', 'مطعم|restaurant'], ['cafe', 'كافيه|كافتيريا|cafe'], ['shop', 'محل|محل تجاري|shop|retail'], ['apartment', 'شقه|شقق|ستوديو|استوديو|apartment|flat|studio']];
  const NAMED = [['PRIVADO', 'بريفادو|بريڤادو|privado'], ['CRAFT', 'كرافت|craft ?zone'], ['EASTHUB', 'ايست ?هاب|east ?hub'], ['OPENAIR', 'اوبن ?[اي]ير|open ?air']];
  const FLOOR = [['0', 'ارضي|ground'], ['1', 'اول|1|first'], ['2', 'تاني|ثاني|2|second'], ['3', 'تالت|ثالث|3|third'], ['4', 'رابع|4|fourth'], ['5', 'خامس|5|fifth'], ['6', 'سادس|سات|6|sixth'], ['7', 'سابع|7|seventh']];
  const VIEW = [['lagoon', 'لاجون|بحيره|بحيرات|lagoon|lake'], ['pool', 'حمام سباحه|بول|pool'], ['club', 'نادي|club'], ['landscape', 'لاند ?سكيب|landscape'], ['garden', 'وايد جاردن|جاردن|حديقه|garden'], ['open', 'مفتوح|اوبن|open'], ['street', 'شارع|street'], ['inner', 'داخلي']];
  const FINISH = [['red_brick', 'طوب احمر|بدون تشطيب|من غير تشطيب|بدون تشطيب داخلي'], ['semi', 'نصف تشطيب|نص تشطيب|نصف-تشطيب|semi ?finished'], ['ultra', 'الترا ?(?:سوبر)? ?(?:لوكس|مودرن)|هاي ?لوكس|ultra'], ['super_lux', 'سوبر ?لوكس|super ?lux'], ['smart', 'سمارت هوم متكامل'], ['company', 'تشطيب الشركه|تشطيبات الشركه|تشطيب شركه|تشطيبات شركه']];

  function read(raw) {
    const d = {}, priv = {}, found = [];
    let t = norm(raw);
    /* ---- phones first: out of the text, so that no digit of them is a price */
    const tel = []; t = t.replace(PHONE, function (x) { let n = x.replace(/\D/g, '').replace(/^2?0?(?=1)/, '0'); if (n.length === 11 && tel.indexOf(n) < 0) tel.push(n); return ' '; });
    if (tel[0]) priv.owner_phone = tel[0]; if (tel[1]) priv.owner_phone2 = tel[1];
    const who = /(?:المالك|مالك الوحده|اسم المالك|owner)\s*[:：-]\s*([\u0621-\u064aa-z ]{3,30})/.exec(t); if (who) priv.owner_name = who[1].trim();
    t = words(t); const top = t.slice(0, 260);

    /* ---- what it is and where */
    const beds = /\d\s*(?:غرف|bed)/.test(t);
    d.type = first(top, TYPES) || (beds ? 'apartment' : first(t, TYPES)) || (/(?:للبيع|للايجار)[^\n]{0,20}قطعه ارض|(?:^|\s)قطعه ارض|(?:^|\s)ارض للبيع/.test(t) ? 'land' : '');
    /* The opening lines decide: the end of an advert often names every project. */
    d.city = /south ?med|ساوث ?ميد/.test(top) || (/south ?med|ساوث ?ميد/.test(t) && !/مدينتي|madinaty|noor|نور/.test(t)) ? 'southmed' : /مدينه نور|نور سيتي|noor|مشروع نور|(?:^|\s)في نور(?![\u0621-\u064a])/.test(top) || (/مدينه نور|noor/.test(t) && !/مدينتي|madinaty/.test(t)) ? 'noor' : /celia|سيليا/.test(top) ? 'celia' : /مدينتي|madinaty/.test(t) ? 'madinaty' : /الرحاب|rehab/.test(t) ? 'rehab' : /التجمع|القاهره الجديده|new cairo/.test(t) ? 'newcairo' : '';
    let m = /(?:^|[^a-z0-9])vg ?-?(\d)?(?![\da-z])/.exec(t);
    const home = /^(villa|twinhouse|townhouse|ivilla|land)$/.test(d.type), shopish = /^(shop|office|clinic|restaurant|cafe)$/.test(d.type);
    if (m && home) { d.phase = 'VG'; if (m[1]) d.sub = 'VG' + m[1]; }                  // a flat that looks over VG5 is not in VG5
    if (!d.phase && shopish) d.phase = first(top, NAMED);
    if (!d.phase) { m = /(?:^|[^a-z0-9])b ?-?(1[0-5]|[1-9])(?!\d)/.exec(t) || /(?:المجموعه|مجموعه|بي)\s*(?:رقم)?\s*(1[0-5]|[1-9])(?!\d)/.exec(t); if (m) d.phase = 'B' + m[1]; }
    if (!d.phase) { const p = first(top, NAMED); if (p === 'PRIVADO') d.phase = p; }
    if (d.phase && d.city && d.city !== 'madinaty') { delete d.phase; delete d.sub; }
    if (d.phase && !d.city) d.city = 'madinaty';

    /* ---- sizes: the plot, the garden and the building are three numbers */
    const M = '\\s*(\\d{2,4})(?:\\.\\d+)?\\s*(?:م(?:تر)?(?![ا-ي])|m2|m²|m(?![a-z])|sqm|متر)?', land = new RegExp('(?:مساحه (?:ال)?ارض|ارض(?: الفيلا)?(?=[ :]*\\d)|ع(?:لي)? ارض|land(?: area)?)[^\\d\\n]{0,8}' + M).exec(t), house = home;
    if (land && house && +land[1] >= 60) d.land_area = +land[1];
    const built = new RegExp('(?:مباني|مساحه المبن[يى]|المساحه المبنيه|bua|built[ -]?up)[^\\d\\n]{0,8}' + M).exec(t);
    if (built && +built[1] >= 20) d.area = +built[1];
    if (!d.area) {
      const s = t.replace(/(?:حديقه|جاردن|تراس|روف|رووف|garden|roof|ارض)[^\d\n]{0,14}\d{2,4}\s*(?:م(?:تر)?|m)?|\d{2,4}\s*(?:م(?:تر)?|m²?)\s*(?:حديقه|جاردن|تراس|روف|garden|roof)/g, ' ');
      m = /(?:مساحه|بمساحه|المساحه|area)[^\d\n]{0,14}(\d{2,4})(?!\d)/.exec(s) || /(?:^|[^\d.])(\d{2,4})(?:\.\d+)?\s*(?:م(?:تر|2|²)?(?![ا-ي0-9])|متر|m2|m²|sqm|m(?![a-z0-9]))/.exec(s);
      if (m && +m[1] >= 20 && +m[1] <= 3000) d.area = +m[1];
    }
    /* A villa's rooms are often listed floor by floor: "two bedrooms" is then not the count. */
    if (!home || !/2 غرف/.test(t)) m = /(\d{1,2})\s*(?:غرف(?:ه)?|اوض(?:ه)?|bed ?rooms?|beds?|br)(?![\u0621-\u064aa-z])/.exec(t) || /(?:غرف(?: النوم| نوم)?|bedrooms)\s*[:：-]\s*(\d)(?!\d)/.exec(t); else m = null; if (m && +m[1] >= 1 && +m[1] <= 10) d.beds = +m[1];
    m = /(\d)\s*(?:حمام(?:ات)?|bath ?rooms?|baths?|تواليت)(?! سباح)(?![\u0621-\u064aa-z])/.exec(t) || /(?:حمامات|الحمامات|bathrooms)\s*[:：-]\s*(\d)(?!\d)/.exec(t); if (m && +m[1] >= 1) d.baths = +m[1];

    /* ---- the floor: "الدور التالت", "دور ارضي بحديقة" */
    if (!house) { m = new RegExp('(?:الدور|دور|طابق|الطابق|floor)\\s*[:：-]?\\s*(?:ال)?([\\u0621-\\u064a]+|\\d+)').exec(t); if (m) FLOOR.some(function (f) { if (new RegExp('^(?:' + f[1] + ')$').test(m[1])) { d.floor = f[0]; return true; } }); if (!d.floor) FLOOR.some(function (f) { if (new RegExp('(?:^|[^a-z])(?:' + f[1] + ')(?:nd|rd|th|st)? floor').test(t)) { d.floor = f[0]; return true; } }); if (!d.floor && /(?:شقه|محل) ارضي|ارضي ب(?:حديقه|جاردن)/.test(t)) d.floor = '0'; }
    m = /(?:فيو|view|بفيو|اطلاله|تطل|يطل|علي)\s+(?:مباشر(?:ه)?\s+)?(?:علي\s+)?(?:ال)?([^\n.،]{2,28})/g; let v; while (!d.view && (v = m.exec(t))) { const x = first(' ' + v[1], VIEW.filter(function (y) { return !/^(open|inner|street)$/.test(y[0]) || /فيو|view/.test(v[0]); })); if (x) d.view = x; }
    if (!d.view && has(top, 'وايد جاردن|wide garden')) d.view = 'garden';
    m = /بحر[يى]\s*(شرق[يى]|غرب[يى])?|قبل[يى](?=\s|$)|(?:واجهه|اتجاه)\s+(شرق[يى]|غرب[يى]|شمال[يى]|جنوب[يى])/.exec(t);
    if (m) d.aspect = /^بحر/.test(m[0]) ? (/شرق/.test(m[1] || '') ? 'north_east' : /غرب/.test(m[1] || '') ? 'north_west' : 'north') : /^قبل/.test(m[0]) ? 'south' : { 'شر': 'east', 'غر': 'west', 'شم': 'north', 'جن': 'south' }[m[2].slice(0, 2)];
    const fin = first(t, FINISH); if (fin) d.finishing = fin;

    /* ---- sale or let, and on what terms */
    const bare = /(?:غير|بدون|من غير|مش)\s*(?:مفروش(?:ه)?|فرش|عفش)|unfurnished|فاضيه?(?=\s|$)/.test(t), furn = !bare && /مفروش|بالفرش|(?<!un)furnished/.test(t);
    const rent = /للايجار|ايجار|for rent|to let|مطلوب شهري/.test(top) && !/للبيع|for sale|تمليك/.test(top), plan = /تقسيط|قسط|اقساط|مقدم|اوفر|instal|down ?payment|حجز قديم/.test(t) && !/خالص(?:ه)? (?:الثمن|الاقساط|بالكامل)|كاش بالكامل|بدون اقساط/.test(t);
    if (rent) d.purpose = furn ? 'rent_furnished' : 'rent_newlaw';
    else if (/للبيع|for sale|تمليك|بيع|كاش|cash/.test(t) || plan) d.purpose = plan && !/كاش|cash/.test(top) ? 'sale_installment' : 'sale_cash';
    if (furn) d.furnished = /جزئي|نص فرش/.test(t) ? 'part' : 'full'; else if (/بالاجهزه|بالاجهزة|اجهزه فقط/.test(t)) d.furnished = 'appliances'; else if (bare) d.furnished = 'none';
    if (/استلام فوري|فوري الاستلام|جاهز(?:ه)? (?:للسكن|للاستلام|علي السكن)|ready to move|استلم فورا/.test(t)) d.availability = 'now';

    /* ---- money */
    const ASK = 'مطلوب|السعر المطلوب|السعر|سعر|بسعر|المبلغ|price';
    if (rent) { const r = after(t, 'ايجار شهري|الايجار|ايجار|شهريا|مطلوب|السعر|سعر|rent', 3000, 900000) || (function () { const x = new RegExp(N + '\\s*(?:جنيه|ج)?\\s*(?:شهري|في الشهر|/ ?شهر|per month)').exec(t); return x ? amount(x[1], x[2]) : null; })(); if (r) d.rent = { monthly: r }; }
    else if (d.purpose === 'sale_installment') {
      const i = {}, a = after(t, 'اجمالي(?: السعر| العقد| المبلغ| الثمن| سعر الوحده)?|السعر الاجمالي|الاجمالي|total', 300000, 9e8), dn = after(t, 'مقدم|المقدم|اوفر|الاوفر|down ?payment', 50000, 2e8), mo = (function () { const x = new RegExp(N + '\\s*(?:جنيه|ج)?\\s*(?:شهري|كل شهر|في الشهر|monthly)').exec(t); return x && amount(x[1], x[2]) >= 1000 ? amount(x[1], x[2]) : null; })() || after(t, 'قسط شهري|القسط الشهري|monthly', 1000, 2e6), y = /(?:علي|ع|لمده|مده|حتي)\s*(\d{1,2})\s*(?:سنه|سنين|سنوات|years)/.exec(t);
      if (a) i.total = a; if (dn && dn !== a) i.down = dn; if (mo && mo !== dn) i.monthly = mo; if (y && +y[1] <= 15) i.years = +y[1]; if (Object.keys(i).length) d.installment = i;
    } else {
      t = t.replace(/(?:اقل|تحت|ارخص|وفر)[^\d\n]{0,24}\d+(?:\.\d+)?\s*(?:مليون|الف)/g, ' ');       // "3 million under the market" is not the price
      let p = after(t, ASK, 300000, 9e8); if (!p) { const x = new RegExp('(?:^|[^\\d.])(\\d+(?:\\.\\d+)?)\\s*(مليون|million)').exec(t); if (x) p = amount(x[1], x[2]); }
      if (!p) { const x = /(?:^|\D)(\d{7,9})(?!\d)/.exec(t); if (x) p = +x[1]; } if (p) d.price = p;
    }
    Object.keys(d).forEach(function (k) { if (d[k] === '' || d[k] == null) delete d[k]; });

    /* ---- the text as it will be shown: theirs, without the number and the stars */
    const text = String(raw || '').replace(/[*_#]{1,}/g, '').replace(/(?:للتواصل|للاستفسار|اتصل|واتساب|واتس|ت|تليفون|موبايل|رقم)?\s*[:：]?\s*(?:\+\s*)?(?:[2٢]\s?)?[0٠]?\s?[1١][0125٠١٢٥](?:[\s\-.]?[\d٠-٩]){8}(?![\d٠-٩])/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    /* A message to us is not an advert: a greeting, "I have", "I want", or the owner's name.
       It goes to the private notes, and nothing of it is ever shown to a customer. */
    const letter = !!who || /السلام عليكم|صباح الخير|مساء الخير|(?:^|\s)(?:عندي|عايز|عاوز|محتاج|حضرتك|ممكن)(?=\s|$)/.test(norm(raw).slice(0, 400)) || text.length < 60;
    return { data: d, priv: priv, text: letter ? '' : text, note: letter ? text : '' };
  }
  /** Where a unit's title says one thing and its boxes another. A customer who
      filters by the box never meets the unit the title describes. */
  const HOUSE = /^(villa|twinhouse|townhouse|ivilla)$/;
  function clash(p) {
    if (p.rec) p = Object.assign({}, p, p.rec);            // what the record says, not what the page made of it (ui.js)
    const t = norm(p.title_ar || ''), x = read(p.title_ar || '').data, ty = first(t, TYPES), out = [];
    const add = function (k, says, has) { out.push({ k: k, says: says, has: has }); };
    if (ty && p.type && ty !== p.type && !(ty === 'villa' && HOUSE.test(p.type)) && !(ty === 'apartment' && HOUSE.test(p.type)) && !(HOUSE.test(p.type) && !HOUSE.test(ty) && ty !== 'chalet')) add('type', ty, p.type);
    if (/^B/.test(x.phase || '') && p.phase && x.phase !== p.phase) add('phase', x.phase, p.phase);
    if (x.area && p.area && !x.land_area && !HOUSE.test(p.type) && !HOUSE.test(ty || '') && !/حديق|جاردن خاص|ارض|روف|تراس|\+/.test(t) && Math.abs(x.area - p.area) > Math.max(3, p.area * .03)) add('area', x.area, p.area);
    return out;
  }
  return { read: read, clash: clash };
})();
