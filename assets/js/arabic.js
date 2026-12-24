/* =============================================================================
   arabic.js -- WHEN THE READER CHOSE ARABIC, THE ADVERT IS ARABIC TOO

   Ammar, December 2026: "some people don't know English... when you choose it
   to be Arabic, fully Arabic."

   The pages already were. The ADVERTS were not: 832 of 925 Arabic descriptions
   say "East Hub", "Wide Garden", "Ultra Super Lux" in English letters, because
   that is how the office types them. This turns those words into Arabic as the
   page is drawn. The advert itself is never changed, and in English mode it is
   shown exactly as written.

   Two kinds of entry: what a thing MEANS (garden view, core and shell) is
   translated; what a place is CALLED (East Hub, Carrefour) is written the way
   people say it. A word that is not here stays as it was, and codes such as
   B11 or CH1 are never touched.
   ========================================================================== */
window.DARAK_ARABIC = (function () {
  'use strict';
  const SRC = {
    /* the view */
    'wide garden view': 'إطلالة على حديقة واسعة', 'wide garden': 'حديقة واسعة', 'panoramic wide garden view': 'إطلالة بانورامية على حديقة واسعة', 'direct wide garden view': 'إطلالة مباشرة على حديقة واسعة', 'garden view': 'إطلالة على الحديقة', 'view garden': 'إطلالة على الحديقة', 'open garden view': 'إطلالة مفتوحة على الحديقة', 'central garden view': 'إطلالة على الحديقة المركزية', 'central garden': 'الحديقة المركزية', 'street & garden view': 'إطلالة على الشارع والحديقة', 'park & garden view': 'إطلالة على البارك والحديقة', 'garden & park view': 'إطلالة على الحديقة والبارك', 'park & garden': 'بارك وحديقة', 'park & narrow garden': 'بارك وحديقة صغيرة',
    'open view': 'إطلالة مفتوحة', 'open unobstructed view': 'إطلالة مفتوحة', 'wide view': 'إطلالة واسعة', 'panoramic view': 'إطلالة بانورامية', 'lake view': 'إطلالة على البحيرة', 'direct lake view': 'إطلالة مباشرة على البحيرة', 'exclusive direct lake view': 'إطلالة مباشرة مميزة على البحيرة', 'premium lake view': 'إطلالة مميزة على البحيرة', 'unobstructed lake view': 'إطلالة مفتوحة على البحيرة', 'direct & open lake view': 'إطلالة مباشرة ومفتوحة على البحيرة', 'lagoon view': 'إطلالة على اللاجون', 'pool view': 'إطلالة على حمام السباحة', 'direct pool view': 'إطلالة مباشرة على حمام السباحة', 'club view': 'إطلالة على النادي', 'direct club view': 'إطلالة مباشرة على النادي', 'park view': 'إطلالة على البارك', 'open park view': 'إطلالة مفتوحة على البارك', 'double park view': 'إطلالتان على البارك', 'park view & the spine': 'إطلالة على البارك وذا سباين', 'golf view': 'إطلالة على الجولف', 'street view': 'إطلالة على الشارع', 'strip view': 'إطلالة على الستريب', 'strip street view': 'إطلالة على شارع الستريب', 'direct central walk view': 'إطلالة مباشرة على سنترال ووك', 'wide sea & marina view': 'إطلالة واسعة على البحر والمارينا', 'direct view': 'إطلالة مباشرة', 'double view': 'إطلالتان', 'premium view': 'إطلالة مميزة', 'view': 'إطلالة', 'double face': 'واجهتان',
    /* the unit */
    'ultra super lux': 'ألترا سوبر لوكس', 'ultra ultra super lux': 'ألترا سوبر لوكس', 'ultra super lux premium': 'ألترا سوبر لوكس مميز', 'super lux': 'سوبر لوكس', 'super lux finishing': 'تشطيب سوبر لوكس', 'super luxury': 'فاخر جداً', 'high super lux': 'سوبر لوكس عالي', 'ultra lux': 'ألترا لوكس', 'ultra modern': 'حديث جداً', 'modern finishing': 'تشطيب حديث', 'lux': 'لوكس', 'luxury': 'فاخر', 'luxury living': 'سكن فاخر', 'premium': 'مميز', 'classic': 'كلاسيك', 'modern': 'حديث', 'signature luxury living': 'سكن فاخر',
    'core & shell': 'بدون تشطيب داخلي', 'fully furnished': 'مفروش بالكامل', 'fully furnished studio': 'استوديو مفروش بالكامل', 'studio': 'استوديو', 'corner': 'ناصية', 'corner unit': 'وحدة على ناصية', 'private garden': 'حديقة خاصة', 'garden': 'حديقة', 'patio': 'فناء خاص', 'roof': 'روف', 'duplex': 'دوبلكس', 'penthouse': 'بنتهاوس', 'apartment': 'شقة', 'villa': 'فيلا',
    'twin house': 'توين هاوس', 'twin house villa': 'فيلا توين هاوس', 'luxury twin house': 'توين هاوس فاخر', 'twin villa': 'فيلا توين', 'twin': 'توين', 'town house': 'تاون هاوس', 'townhouse': 'تاون هاوس', 'stand alone': 'مستقلة', 'standalone': 'مستقلة', 'stand alone villa': 'فيلا مستقلة', 'standalone villa': 'فيلا مستقلة', 'hotel suite': 'جناح فندقي', 'retail': 'محل تجاري', 'office': 'مكتب', 'office no': 'مكتب رقم', 'smart type': 'نموذج ذكي', 'model': 'نموذج', 'rare model': 'نموذج نادر', 'premium residence': 'سكن مميز', 'premium living': 'سكن مميز',
    'living room': 'غرفة معيشة', 'living area': 'منطقة معيشة', 'living': 'معيشة', 'master': 'ماستر', 'master bedroom': 'غرفة نوم ماستر', 'master room': 'غرفة ماستر', 'master suites': 'أجنحة ماستر', 'master suite': 'جناح ماستر', 'dressing room': 'غرفة ملابس', 'dressing': 'غرفة ملابس', 'bedrooms': 'غرف نوم', 'bedroom': 'غرفة نوم', 'bathrooms': 'حمامات', 'bathroom': 'حمام', 'nanny': 'مربية', 'nanny room': 'غرفة مربية', 'guest': 'ضيوف', 'open kitchen': 'مطبخ مفتوح', 'american kitchen': 'مطبخ أمريكي', 'american': 'أمريكي', 'sofa bed': 'كنبة سرير', 'built in': 'مدمج', 'shower panel': 'لوحة دش', 'outdoor': 'مساحة خارجية', 'floor': 'دور', 'nd floor': ' دور', 'landscape': 'لاندسكيب', 'land skape': 'لاندسكيب', 'pool': 'حمام سباحة', 'garage included': 'شامل الجراج', 'kids area': 'منطقة أطفال', 'clubhouse': 'نادي', 'club house': 'نادي',
    'smart home': 'منزل ذكي', 'smart home systems': 'أنظمة المنزل الذكي', 'smart home system': 'نظام منزل ذكي', 'smart system': 'نظام ذكي', 'smart lighting': 'إضاءة ذكية', 'smart sound system': 'نظام صوت ذكي', 'smart living': 'سكن ذكي', 'solar lights': 'إضاءة شمسية', 'solar light': 'إضاءة شمسية', 'led': 'ليد', 'wi fi': 'واي فاي', 'wifi': 'واي فاي', 'vip': 'مميز', 'privacy': 'خصوصية', 'guarding': 'حراسة', 'panorama': 'بانوراما', 'panoramic': 'بانورامي',
    /* money and time */
    'over price': 'أوفر', 'overprice': 'أوفر', 'over': 'أوفر', 'cash': 'كاش', 'cash price': 'سعر الكاش', 'total': 'الإجمالي', 'egp': 'ج.م', 'sqm': 'م²', 'sq m': 'م²', 'fully paid': 'مدفوعة بالكامل', 'no remaining installments': 'بدون أقساط متبقية', 'installments until': 'أقساط حتى', 'old booking': 'حجز قديم', 'prime location': 'موقع مميز', 'prime locatio': 'موقع مميز', 'premium location': 'موقع مميز', 'am': 'ص', 'pm': 'م', 'first use': 'أول استخدام', 'resale': 'إعادة بيع',
    /* what places are called */
    'madinaty': 'مدينتي', 'new cairo': 'القاهرة الجديدة', 'cairo': 'القاهرة', 'al rehab': 'الرحاب', 'rehab': 'الرحاب', 'rihab': 'الرحاب', 'suez road': 'طريق السويس', 'noor': 'نور', 'nor': 'نور', 'noor city': 'مدينة نور', 'noor smart city': 'مدينة نور الذكية', 'smart city': 'المدينة الذكية', 'celia': 'سيليا',
    'southmed': 'ساوث ميد', 'south med': 'ساوث ميد', 'marina southmed': 'مارينا ساوث ميد', 'marina': 'مارينا', 'santorini': 'سانتوريني', 'marina santorini': 'مارينا سانتوريني', 'la cantina': 'لا كانتينا', 'privado': 'بريفادو', 'privado madinaty': 'بريفادو مدينتي', 'privado club': 'نادي بريفادو',
    'east hub': 'إيست هب', 'east hup': 'إيست هب', 'east hub mall': 'إيست هب مول', 'east business hub': 'إيست بيزنس هب', 'east court': 'إيست كورت', 'open air mall': 'أوبن إير مول', 'openair mall': 'أوبن إير مول', 'open air': 'أوبن إير', 'craft zone': 'كرافت زون', 'craft zoe': 'كرافت زون', 'craft zone mall': 'كرافت زون مول', 'strip mall': 'ستريب مول', 'the strip mall': 'ستريب مول', 'the strip': 'الستريب', 'strip': 'ستريب', 'arabesque mall': 'أرابيسك مول', 'arabesque': 'أرابيسك', 'mega mall': 'ميجا مول', 'first season mall': 'فيرست سيزون مول', 'south park mall': 'ساوث بارك مول', 'the mart': 'ذا مارت', 'mart': 'مارت', 'mall': 'مول', 'central medical': 'المركز الطبي',
    'south park': 'ساوث بارك', 'central park': 'سنترال بارك', 'central walk': 'سنترال ووك', 'central walk mall': 'سنترال ووك مول', 'all seasons park': 'أول سيزونز بارك', 'all season park': 'أول سيزونز بارك', 'all seasons': 'أول سيزونز', 'all season': 'أول سيزونز', 'all season mall': 'أول سيزونز مول', 'all seasons mall': 'أول سيزونز مول', 'all seasons park & mall': 'أول سيزونز بارك ومول', 'all seasons park mall': 'أول سيزونز بارك مول', 'the third park': 'البارك الثالث', 'park': 'بارك', 'the spine': 'ذا سباين', 'the spin': 'ذا سباين', 'the spain': 'ذا سباين', 'spine': 'سباين', 'spine mall': 'سباين مول', 'four seasons': 'فور سيزونز', 'four seasons resort': 'منتجع فور سيزونز', 'promenade': 'ممشى', 'food court': 'منطقة المطاعم', 'restaurant & cafe': 'مطعم وكافيه', 'gate': 'بوابة', 'group': 'المجموعة', 'block': 'بلوك', 'building': 'عمارة', 'tmg': 'طلعت مصطفى', 'talaat moustafa group': 'مجموعة طلعت مصطفى',
    'carrefour': 'كارفور', 'metro market': 'مترو ماركت', 'gold\'s gym': 'جولدز جيم', 'golds gym': 'جولدز جيم', 'gym': 'جيم', 'ikea': 'إيكيا', 'lc waikiki': 'إل سي وايكيكي', 'defacto': 'ديفاكتو', 'kabbani': 'قباني', 'experimental language school': 'المدرسة التجريبية للغات', 'above national bank': 'فوق البنك الأهلي',
    /* the office and its people */
    'darak': 'دارك', 'dark': 'دارك', 'darek': 'دارك', 'darak real estate': 'دارك للتسويق العقاري', 'darak real estat': 'دارك للتسويق العقاري', 'darak real estate & investment': 'دارك للتسويق العقاري والاستثمار', 'dark real estate investment & marketing': 'دارك للاستثمار والتسويق العقاري', 'darak real estate investment & marketing': 'دارك للاستثمار والتسويق العقاري', 'darak real estate marketing': 'دارك للتسويق العقاري', 'dark real estate marketing': 'دارك للتسويق العقاري', 'darak real estate marketing company': 'شركة دارك للتسويق العقاري', 'property consultant': 'مستشار عقاري', 'real estate': 'عقارات', 'whatsapp': 'واتساب',
    'best real estate company in madinaty': 'أفضل شركة عقارات في مدينتي', 'specialists in madinaty': 'متخصصون في مدينتي', 'your trusted real estate partner': 'شريكك العقاري الموثوق', 'for those who choose distinction': 'لمن يختار التميّز', 'madinaty for those who choose distinction': 'مدينتي لمن يختار التميّز', 'years of experience in the egyptian real estate market': 'عاماً من الخبرة في السوق العقاري المصري', 'we provide professional real estate services for buying': 'نقدّم خدمات عقارية احترافية: شراء', 'selling': 'بيع', 'renting': 'إيجار', 'investing': 'استثمار', '& property management with over': 'وإدارة أملاك، بخبرة تتجاوز', 'and property management with over': 'وإدارة أملاك، بخبرة تتجاوز', 'integrated community': 'مجتمع متكامل', 'premium lifestyle': 'أسلوب حياة مميز', 'exceptional lifestyle': 'أسلوب حياة استثنائي', 'lifestyle': 'أسلوب حياة', 'life style': 'أسلوب حياة',
    'osama ashraf': 'أسامة أشرف', 'rana fahmy': 'رنا فهمي', 'ahmed mansour': 'أحمد منصور', 'ahmed mansor': 'أحمد منصور', 'eslam sallam': 'إسلام سلام', 'basmala': 'بسملة', 'basmala darak': 'بسملة دارك', 'ahmed nasr': 'أحمد نصر', 'walid younis': 'وليد يونس', 'yasser abdo': 'ياسر عبده', 'rana darak': 'رنا دارك', 'osama darak': 'أسامة دارك', 'hisham salim': 'هشام سليم'
  };
  const MAX = 9, KEYS = Object.create(null), memo = new Map();
  Object.keys(SRC).forEach(function (k) { KEYS[k] = SRC[k]; });

  function run(s) {
    /* words, and what stands between them */
    const T = s.split(/([A-Za-z'’]+|&)/), out = [];
    for (let i = 0; i < T.length; i++) {
      if (i % 2 === 0) { out.push(T[i]); continue; }
      let done = false;
      for (let n = Math.min(MAX, (T.length - i) >> 1); n >= 1 && !done; n--) {
        const w = []; let ok = true;
        for (let j = 0; j < n; j++) { w.push(T[i + j * 2].toLowerCase().replace(/’/g, "'")); if (j && !/^[ \u00A0\-]*$/.test(T[i + j * 2 - 1])) ok = false; }
        const next = T[i + n * 2 - 1 + 0], key = w.join(' ');
        if (!ok || !KEYS[key] || /^\d/.test(next || '') || (n === 1 && /\d$/.test(T[i - 1]) && key.length < 3 && key !== 'am' && key !== 'pm')) continue;
        /* a word glued to a digit or an Arabic letter gets its space back */
        const v = KEYS[key], L = out.length ? out[out.length - 1] : '';
        out.push((/[\d\u0621-\u064A]$/.test(L) ? ' ' : '') + v + (/^[\u0621-\u064A]/.test(next || '') ? ' ' : ''));
        i += (n - 1) * 2; done = true;
      }
      if (!done) out.push(/^(m|sqm)$/i.test(T[i]) && /\d ?$/.test(T[i - 1]) ? 'م' : T[i]);
    }
    return out.join('');
  }

  /** The advert's words as an Arabic reader should see them. */
  function say(s) {
    if (!s || !/[A-Za-z]/.test(s)) return s;
    if (memo.has(s)) return memo.get(s);
    const hasAr = /[\u0621-\u064A]{3}/.test(s);
    const r = String(s).split('\n').map(function (l) {
      const t = run(l).replace(/([\u0621-\u064A]) & (?=[\u0621-\u064A])/g, '$1 و');
      /* An English sentence inside an Arabic advert repeats, in English,
         what the Arabic already said. It is shown in English mode. */
      return hasAr && !/[\u0621-\u064A]/.test(l) && (t.match(/[A-Za-z]{2,}/g) || []).length > 2 ? null : t;
    }).filter(function (l) { return l !== null; }).join('\n');
    if (memo.size > 3000) memo.clear();
    memo.set(s, r);
    return r;
  }
  return { say: say };
})();
