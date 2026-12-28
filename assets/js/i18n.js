/* =============================================================================
   BILINGUAL ENGINE  (Arabic ⇄ English, RTL ⇄ LTR)
   =============================================================================
   HOW IT WORKS
   Arabic is written directly in the HTML (so Arabic visitors and Google see it
   immediately, with no flash of English). The English version of any piece of
   text lives beside it in a data-attribute:

       <h2 data-en="Featured properties">عقارات مميزة</h2>
       <input data-en-placeholder="Property code" placeholder="كود العقار">
       <a data-en-title="Call us" title="اتصل بنا">

   Switching language swaps the two and flips the page direction. The Arabic
   original is remembered automatically, so switching back and forth is lossless.

   To translate a new element, just add data-en="..." to it. Nothing else.
   ========================================================================== */

const I18N = (function () {
  const STORE_KEY = 'darak_lang';

  /* Strings used by JavaScript-generated markup (cards, filters, messages). */
  const DICT = {
    // --- generic
    search:            { ar: 'ابحث',                    en: 'Search' },
    searching:         { ar: 'جاري البحث…',             en: 'Searching…' },
    reset:             { ar: 'مسح الفلاتر',             en: 'Clear filters' },
    results:           { ar: 'نتيجة',                   en: 'results' },
    result_one:        { ar: 'نتيجة واحدة',             en: '1 result' },
    no_results:        { ar: 'لا توجد وحدات مطابقة',    en: 'No matching units' },
    no_results_hint:   { ar: 'جرّب توسيع نطاق السعر أو إزالة بعض الفلاتر.', en: 'Try widening the budget or removing some filters.' },
    loading:           { ar: 'جاري التحميل…',           en: 'Loading…' },
    view_details:      { ar: 'عرض التفاصيل',            en: 'View details' },
    view_all:          { ar: 'عرض الكل',                en: 'View all' },
    call:              { ar: 'اتصال',                   en: 'Call' },
    whatsapp:          { ar: 'واتساب',                  en: 'WhatsApp' },
    share:             { ar: 'مشاركة',                  en: 'Share' },
    copy_link:         { ar: 'نسخ الرابط',              en: 'Copy link' },
    copied:            { ar: 'تم نسخ الرابط ✓',         en: 'Link copied ✓' },
    code:              { ar: 'كود',                     en: 'Ref' },
    page:              { ar: 'صفحة',                    en: 'Page' },
    of:                { ar: 'من',                      en: 'of' },
    prev:              { ar: 'السابق',                  en: 'Previous' },
    next:              { ar: 'التالي',                  en: 'Next' },
    more:              { ar: 'المزيد',                  en: 'More' },

    // --- property specs
    bedrooms:          { ar: 'غرف',                     en: 'beds' },
    bathrooms:         { ar: 'حمام',                    en: 'baths' },
    area:              { ar: 'م²',                      en: 'm²' },
    floor:             { ar: 'الدور',                   en: 'Floor' },
    garden:            { ar: 'حديقة',                   en: 'Garden' },
    roof:              { ar: 'رووف',                    en: 'Roof' },
    finishing:         { ar: 'التشطيب',                 en: 'Finishing' },
    phase:             { ar: 'المرحلة',                 en: 'Phase' },
    model:             { ar: 'النموذج',                 en: 'Model' },
    available_now:     { ar: 'متاحة الآن',              en: 'Available now' },
    available_ask:     { ar: 'نتأكد لك من توفرها',      en: 'Ask if still available' },
    available_from:    { ar: 'متاحة في',                en: 'Available from' },
    price_per_m:       { ar: 'سعر المتر',               en: 'Price / m²' },

    // --- saved units and comparing them
    price:             { ar: 'السعر',                    en: 'Price' },
    the_area:          { ar: 'المساحة',                  en: 'Area' },
    the_beds:          { ar: 'غرف النوم',                en: 'Bedrooms' },
    the_baths:         { ar: 'الحمامات',                 en: 'Bathrooms' },
    availability:      { ar: 'الإتاحة',                  en: 'Availability' },
    price_on_request:  { ar: 'السعر عند الطلب',          en: 'Price on request' },
    save:              { ar: 'احفظ الوحدة',              en: 'Save this unit' },
    unsave:            { ar: 'إزالة من المحفوظات',       en: 'Remove from saved' },
    saved_one:         { ar: 'وحدة محفوظة',              en: 'saved unit' },
    saved_many:        { ar: 'وحدة محفوظة',              en: 'saved units' },
    saved_open:        { ar: 'اعرضها وقارن',             en: 'View and compare' },
    saved_clear:       { ar: 'امسح الكل',                en: 'Clear all' },
    saved_added:       { ar: 'تمت إضافتها للمحفوظات',    en: 'Added to your saved units' },
    saved_removed:     { ar: 'تمت إزالتها',              en: 'Removed' },
    saved_none:        { ar: 'لم تحفظ أي وحدة بعد',      en: 'You have not saved anything yet' },
    saved_none_hint:   { ar: 'اضغط النجمة على أي وحدة لتضعها هنا، ثم قارنها جنباً إلى جنب.', en: 'Press the star on any unit to put it here, then compare them side by side.' },
    compare_head:      { ar: 'مقارنة جنباً إلى جنب',     en: 'Side by side' },
    compare_note:      { ar: 'الأفضل في كل سطر مُعلَّم. الأسطر التي لا تُقارن بإنصاف — مثل التشطيب أو الدور — غير مُعلَّمة عن قصد.', en: 'The best in each row is marked. Rows that cannot be ranked fairly — finishing, floor — are deliberately left unmarked.' },
    compare_field:     { ar: 'البند',                    en: 'Field' },
    compare_best:      { ar: 'الأفضل',                   en: 'best' },

    // --- saved searches
    watch_save:        { ar: 'احفظ هذا البحث',           en: 'Save this search' },
    watch_saved:       { ar: 'هذا البحث محفوظ',          en: 'Search saved' },
    watch_added:       { ar: 'تم حفظ البحث — سنخبرك بالجديد عند عودتك', en: 'Search saved — we will show you what is new when you come back' },
    watch_dupe:        { ar: 'هذا البحث محفوظ بالفعل',   en: 'You have already saved this search' },
    watch_new:         { ar: 'جديدة',                    en: 'new' },
    watch_nothing:     { ar: 'لا جديد',                  en: 'nothing new' },
    watch_since:       { ar: 'محفوظ منذ',                en: 'saved' },
    watch_drop:        { ar: 'احذف هذا البحث',           en: 'Delete this search' },
    watch_any_unit:    { ar: 'أي وحدة',                  en: 'Any unit' },
    watch_upto:        { ar: 'حتى',                      en: 'up to' },
    watch_from:        { ar: 'من',                       en: 'from' },
    watch_head:        { ar: 'عمليات البحث المحفوظة',    en: 'Your saved searches' },
    watch_note:        { ar: 'لا نرسل بريداً — لا نملك عنوانك ولن نطلبه لمجرد تذكير. نحفظ البحث في متصفحك ونخبرك بما ظهر منذ آخر زيارة.', en: 'We send no email — we do not have your address and will not ask for one just to set a reminder. The search is kept in your browser, and we show you what has appeared since you last looked.' },
    watch_none:        { ar: 'لم تحفظ أي بحث بعد',       en: 'You have not saved a search yet' },
    watch_none_hint:   { ar: 'اضبط الفلاتر كما تريد في صفحة الوحدات، ثم اضغط «احفظ هذا البحث».', en: 'Set the filters how you want them on the units page, then press "Save this search".' },

    // --- what is your unit worth
    valu_any_type:     { ar: 'أي نوع',                   en: 'Any type' },
    valu_any_phase:    { ar: 'كل المجموعات',             en: 'Any group' },
    valu_range:        { ar: 'النطاق المطلوب لوحدات مشابهة', en: 'Comparable units are being asked' },
    valu_middle:       { ar: 'الوسط',                    en: 'Middle' },
    valu_need_area:    { ar: 'اكتب المساحة بالمتر أولاً.', en: 'Put in the area in square metres first.' },
    valu_thin:         { ar: 'ليست لدينا وحدات مشابهة كافية لنعطيك رقماً نثق فيه. هذا ليس نقصاً فيك — ببساطة لا نريد أن نخترع رقماً. اترك بياناتك وسيتصل بك مستشار يعرف هذه المجموعة.', en: 'We do not hold enough comparable units to give you a figure we trust. Rather than invent one, leave your details and a consultant who knows this group will call you.' },
    valu_ask:          { ar: 'اطلب تقييماً من مستشار',   en: 'Ask a consultant instead' },
    valu_list:         { ar: 'اعرض وحدتك مع دارك',       en: 'List your unit with Darak' },

    // --- saying what you want
    ask_known:         { ar: 'نعرفها يقيناً',             en: 'Known for certain' },
    ask_written:       { ar: 'بحثنا عنها في نص الإعلان',  en: 'Looked for in the advert text' },
    ask_recorded:      { ar: 'خانة مسجّلة في دارك',       en: 'Recorded as a Darak field' },
    unsure:            { ar: 'غير متأكد',                 en: 'Not sure' },
    choose:            { ar: 'اختر',                      en: 'Choose' },
    zmap_undrawn: { ar: 'اختر بالاسم أيضًا: مناطق صغيرة على الخريطة، ومجموعات لم تُرسم حدودها بعد:', en: 'Also filter by name \u2014 areas too small to label on the map, and groups with no outline yet:' },
    the_view:          { ar: 'الفيو',                      en: 'View' },
    the_aspect:        { ar: 'الاتجاه',                    en: 'Faces' },
    the_furnished:     { ar: 'الفرش',                      en: 'Furnishing' },
    from_advert:       { ar: 'من نص الإعلان',              en: 'from the advert text' },
    ask_vague:         { ar: 'كتبت «فيو» دون تحديد: جاردن؟ لاجون؟ مفتوح؟ حدّده من الفلاتر لنضيّق البحث.', en: 'You said "view" without saying of what — garden? lagoon? open? Pick one in the filters to narrow it.' },
    ask_warn:          { ar: 'بحثنا عن هذه الكلمة في نص الإعلانات. الوحدات الظاهرة ذكرتها بالفعل، أما الباقي فلم يذكرها، وهذا لا يعني أنها غير موجودة. إن كانت تهمك فاسأل المستشار عنها.', en: 'We looked for this word in the adverts\' own text. The units shown do say it; the rest did not mention it, which does not mean they lack it. If it matters to you, ask a consultant.' },
    ask_nothing:       { ar: 'لم نفهم شيئاً من هذه الجملة. جرّب مثلاً: شقة ٣ غرف في بي ١٠ تحت ١٠ مليون.', en: 'We could not make anything of that. Try: 3 bed apartment in B10 under 10 million.' },
    ask_for_rent:      { ar: 'للإيجار',                   en: 'To rent' },
    ask_on_plan:       { ar: 'بالتقسيط',                  en: 'On a plan' },
    ask_cash:          { ar: 'كاش',                       en: 'Cash' },
    ask_speak:         { ar: 'تحدّث',                     en: 'Speak' },
    ask_listening:     { ar: 'نسمعك…',                    en: 'Listening…' },
    ask_mic_denied:    { ar: 'المتصفح لم يسمح باستخدام الميكروفون.', en: 'The browser did not allow the microphone.' },
    ask_mic_failed:    { ar: 'لم نتمكن من السماع. اكتبها بدل ذلك.', en: 'We could not hear that. Type it instead.' },
    valu_asking:       { ar: 'هذه أسعار مطلوبة من إعلانات دارك، وليست أسعار بيع فعلية — لا أحد في مصر ينشر أسعار التعاقدات. السعر الذي يُوقَّع عليه عادة أقل من المطلوب. استخدمها كنقطة بداية، والمستشار يضبطها على وحدتك.', en: 'These are asking prices from Darak’s own adverts, not sold prices — contract prices are not published by anyone in Egypt. What is signed is usually below what is asked. Treat this as a starting point; a consultant will settle it against your actual unit.' },
    built_area:        { ar: 'مساحة المباني',           en: 'Built area' },
    land_area:         { ar: 'مساحة الأرض',             en: 'Land area' },
    per_month:         { ar: '/ شهر',                   en: '/ month' },
    call_for_price:    { ar: 'اتصل للسعر',              en: 'Price on request' },

    // --- installments
    down_payment:      { ar: 'المقدم',                  en: 'Down payment' },
    need_now:          { ar: 'المطلوب الآن',             en: 'Needed now' },
    yearly:            { ar: 'القسط السنوي',            en: 'Yearly instalment' },
    until_year:        { ar: 'آخر قسط',                 en: 'Last instalment' },
    over_price:        { ar: 'الأوفر',                  en: 'Over price' },
    remaining:         { ar: 'المتبقي',                 en: 'Remaining' },
    monthly:           { ar: 'القسط الشهري',            en: 'Monthly instalment' },
    years:             { ar: 'سنوات التقسيط',           en: 'Instalment years' },
    year_unit:         { ar: 'سنة',                     en: 'years' },
    total_price:       { ar: 'إجمالي السعر',            en: 'Total price' },
    delivery:          { ar: 'تاريخ الاستلام',          en: 'Delivery date' },
    delivery_payment:  { ar: 'دفعة الاستلام',           en: 'Delivery payment' },
    paid_to_date:      { ar: 'المدفوع للشركة',          en: 'Paid to developer' },
    club:              { ar: 'عضوية النادي',            en: 'Club membership' },
    seller_type:       { ar: 'صفة البائع',              en: 'Seller' },
    with_down:         { ar: 'بمقدم',                   en: 'from' },

    // --- rent
    monthly_rent:      { ar: 'الإيجار الشهري',          en: 'Monthly rent' },
    deposit:           { ar: 'التأمين',                 en: 'Security deposit' },
    lease_term:        { ar: 'مدة الإيجار',             en: 'Lease term' },
    payment_cycle:     { ar: 'طريقة الدفع',             en: 'Payment cycle' },
    maintenance:       { ar: 'الصيانة',                 en: 'Maintenance' },
    furnishing:        { ar: 'الفرش',                   en: 'Furnishing' },

    // --- filters
    all_cities:        { ar: 'كافة المدن',              en: 'All cities' },
    all_types:         { ar: 'كل الأنواع',              en: 'All types' },
    all_purposes:      { ar: 'كل الأغراض',              en: 'All purposes' },
    all_phases:        { ar: 'كل المراحل',              en: 'All phases' },
    all_models:        { ar: 'كل النماذج',              en: 'All models' },
    any:               { ar: 'الكل',                    en: 'Any' },
    city:              { ar: 'المدينة',                 en: 'City' },
    type:              { ar: 'نوع العقار',              en: 'Property type' },
    purpose:           { ar: 'الغرض',                   en: 'Purpose' },
    budget:            { ar: 'الميزانية',               en: 'Budget' },
    max_budget:        { ar: 'أقصى ميزانية',            en: 'Max budget' },
    min_area:          { ar: 'أقل مساحة',               en: 'Min area' },
    max_area:          { ar: 'أكبر مساحة',              en: 'Max area' },
    max_down:          { ar: 'أقصى مقدم',               en: 'Max down payment' },
    min_years:         { ar: 'أقل عدد سنوات تقسيط',     en: 'Min instalment years' },
    sort:              { ar: 'ترتيب',                   en: 'Sort' },
    sort_new:          { ar: 'الأحدث',                  en: 'Newest' },
    sort_price_asc:    { ar: 'السعر: الأقل أولاً',      en: 'Price: low to high' },
    sort_price_desc:   { ar: 'السعر: الأعلى أولاً',     en: 'Price: high to low' },
    sort_area_desc:    { ar: 'المساحة: الأكبر أولاً',   en: 'Area: largest first' },
    filters:           { ar: 'الفلاتر',                 en: 'Filters' },

    // --- forms / leads
    sending:           { ar: 'جاري الإرسال…',           en: 'Sending…' },
    lead_ok_title:     { ar: 'تم استلام طلبك ✓',        en: 'Request received ✓' },
    lead_ok_body:      { ar: 'سيتواصل معك أحد مستشارينا خلال ساعات العمل.', en: 'One of our consultants will contact you during working hours.' },
    lead_wa:           { ar: 'إرسال نفس الطلب على واتساب', en: 'Send the same request on WhatsApp' },
    lead_err:          { ar: 'تعذّر الإرسال. تواصل معنا على واتساب أو بالهاتف.', en: 'Could not send. Please reach us on WhatsApp or by phone.' },
    // --- photos attached to a form (assets/js/photos.js)
    shots_share:       { ar: 'أرسل الصور (%n) على واتساب', en: 'Send the %n photos on WhatsApp' },
    shots_share_note:  { ar: 'ستفتح قائمة المشاركة في جهازك — اختر واتساب ثم دارك، وتصل الصور مع بياناتك.',
                         en: 'Your phone’s own share sheet opens — pick WhatsApp, then Darak, and the photos arrive with your details.' },
    shots_save:        { ar: 'احفظ الصور (%n)', en: 'Save the %n photos' },
    shots_save_note:   { ar: 'هذا الجهاز لا يدعم المشاركة المباشرة، لذا تُحفظ الصور مرقّمة وتُرفقها بنفسك في المحادثة.',
                         en: 'This device cannot hand files to another app, so they are saved numbered for you to attach to the chat.' },
    shots_saved:       { ar: 'تم حفظ الصور في مجلد التنزيلات.', en: 'Photos saved to your downloads.' },
    required:          { ar: 'هذا الحقل مطلوب',         en: 'This field is required' },
    bad_phone:         { ar: 'أدخل رقم موبايل صحيح (11 رقم)', en: 'Enter a valid mobile number (11 digits)' },
    /* The connection dropped between the press and the database. It must not
       say "received", because nobody received it. */
    lead_wait_title:   { ar: 'لم يصلنا الطلب بعد', en: 'It has not reached us yet' },
    lead_wait_body:    { ar: 'انقطع الاتصال أثناء الإرسال. اضغط زر واتساب وسيصلنا طلبك كاملاً، أو اتصل بنا.', en: 'The connection dropped while sending. Press WhatsApp and the whole request reaches us, or call.' },

    // --- enquiry about a specific unit
    enquire_about:     { ar: 'استفسار عن الوحدة',       en: 'Enquire about unit' },
    wa_prefill:        { ar: 'السلام عليكم، مهتم بالوحدة كود',  en: 'Hello, I am interested in unit ref' },
    similar:           { ar: 'وحدات مشابهة',            en: 'Similar units' },
    not_found:         { ar: 'لم نجد هذه الوحدة',       en: 'Unit not found' },
    not_found_hint:    { ar: 'ربما تم بيعها أو تغيّر كودها. تصفّح باقي الوحدات أو تواصل معنا.', en: 'It may be sold or its reference changed. Browse other units or contact us.' },

    // --- calculator
    calc_result_monthly: { ar: 'القسط الشهري التقديري', en: 'Estimated monthly instalment' },
    calc_note:         { ar: 'حساب تقديري بدون فوائد، للاسترشاد فقط.', en: 'Indicative, interest-free estimate for guidance only.' }
  };

  let lang = 'ar';

  function t(key) {
    const row = DICT[key];
    if (!row) return key;
    return row[lang] || row.ar;
  }

  /* Pick the right side of any {ar, en} pair coming from the data file. */
  function pick(obj, field) {
    if (!obj) return '';
    if (field) return obj[field + '_' + lang] ?? obj[field + '_ar'] ?? '';
    return obj[lang] ?? obj.ar ?? '';
  }

  /* --- translate the static page ---------------------------------------- */
  const ATTRS = ['placeholder', 'title', 'aria-label', 'alt', 'content', 'value'];

  function applyToTree(root) {
    const scope = root || document;

    // Text content
    scope.querySelectorAll('[data-en]').forEach(el => {
      if (!el.hasAttribute('data-ar')) el.setAttribute('data-ar', el.textContent.trim());
      el.textContent = (lang === 'en') ? el.getAttribute('data-en') : el.getAttribute('data-ar');
    });

    // Attributes: data-en-placeholder, data-en-title, ...
    ATTRS.forEach(attr => {
      scope.querySelectorAll('[data-en-' + attr + ']').forEach(el => {
        const store = 'data-ar-' + attr;
        if (!el.hasAttribute(store)) el.setAttribute(store, el.getAttribute(attr) || '');
        const val = (lang === 'en') ? el.getAttribute('data-en-' + attr) : el.getAttribute(store);
        el.setAttribute(attr, val);
      });
    });

    // Elements that exist only in one language, e.g. <span data-only="en">
    scope.querySelectorAll('[data-only]').forEach(el => {
      el.hidden = el.getAttribute('data-only') !== lang;
    });
  }

  function apply() {
    const html = document.documentElement;
    html.lang = lang;
    html.dir = (lang === 'ar') ? 'rtl' : 'ltr';
    html.setAttribute('data-lang', lang);
    applyToTree(document);
    document.querySelectorAll('[data-lang-btn]').forEach(btn => {
      btn.setAttribute('aria-pressed', btn.getAttribute('data-lang-btn') === lang);
    });
    document.dispatchEvent(new CustomEvent('darak:lang', { detail: { lang } }));
  }

  function set(next) {
    lang = (next === 'en') ? 'en' : 'ar';
    try { localStorage.setItem(STORE_KEY, lang); } catch (e) { /* private mode */ }
    apply();
  }

  function toggle() { set(lang === 'ar' ? 'en' : 'ar'); }

  function init() {
    let saved = null;
    try { saved = localStorage.getItem(STORE_KEY); } catch (e) { /* private mode */ }
    // ?lang=en in the URL wins, so links can be shared in a given language.
    const fromUrl = new URLSearchParams(location.search).get('lang');
    lang = fromUrl || saved || (window.DARAK_CONFIG?.options?.default_lang) || 'ar';
    if (lang !== 'en') lang = 'ar';
    apply();

    document.addEventListener('click', e => {
      const btn = e.target.closest('[data-lang-btn]');
      if (!btn) return;
      e.preventDefault();
      set(btn.getAttribute('data-lang-btn'));
    });
  }

  /* --- formatting -------------------------------------------------------- */
  function currency() {
    const c = window.DARAK_CONFIG?.options || {};
    return lang === 'ar' ? (c.currency_ar || 'ج.م') : (c.currency_en || 'EGP');
  }

  // 7100000 → "7,100,000 ج.م"   (Western digits: how Egyptian portals show prices)
  //   { short: true } → "7.1 مليون ج.م" for millions, "25 ألف ج.م" for thousands
  //   { bare:  true } → no currency, for places that already say the unit
  function money(n, opts) {
    const o = opts || {};
    if (n === null || n === undefined || n === '' || isNaN(n)) return t('call_for_price');
    const v = Number(n);
    const a = Math.abs(v);
    let out;
    if (o.short && a >= 1000000) {
      const m = v / 1000000;
      out = String(Number(m.toFixed(a < 1e8 ? 2 : 1))) + (lang === 'ar' ? ' مليون' : 'M');
    } else if (o.short && a >= 1000) {
      const k = v / 1000;
      out = ((k % 1 === 0) ? k.toFixed(0) : k.toFixed(1)) + (lang === 'ar' ? ' ألف' : 'K');
    } else {
      out = v.toLocaleString('en-US');
    }
    return o.bare ? out : out + ' ' + currency();
  }

  function num(n) {
    if (n === null || n === undefined || n === '' || isNaN(n)) return '—';
    return Number(n).toLocaleString('en-US');
  }

  /* Arabic counts aren't a simple singular/plural pair: 1 سنة، 2 سنتان،
     3–10 سنوات، 11+ سنة. Getting this wrong reads as broken Arabic. */
  function years(n) {
    const v = Number(n);
    if (isNaN(v)) return '—';
    if (lang === 'en') return v + (v === 1 ? ' year' : ' years');
    if (v === 1) return 'سنة واحدة';
    if (v === 2) return 'سنتان';
    if (v >= 3 && v <= 10) return v + ' سنوات';
    return v + ' سنة';
  }

  function date(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (isNaN(d)) return iso;
    return d.toLocaleDateString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB',
      { year: 'numeric', month: 'short', day: 'numeric' });
  }

  return {
    get lang() { return lang; },
    get isRtl() { return lang === 'ar'; },
    t, pick, set, toggle, init, apply, applyToTree,
    money, num, years, date, currency
  };
})();

window.I18N = I18N;
