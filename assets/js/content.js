/* =============================================================================
   DARAK — SITE CONTENT
   =============================================================================
   Hand-written content that is not a property listing: the services grid, the
   team, testimonials, the buyer guides, and the unit-model codes.

   It lives apart from assets/js/data.js because that file is GENERATED from
   the Property Finder export and is overwritten by tools/build-data.py. This
   one is never generated. Loaded before data.js; DARAK.data() merges it in.
   ========================================================================= */

window.DARAK_CONTENT = {

  /* ======================= TAXONOMY (dropdown options) ==================== */
  models: ['T10', 'T12', 'T13', 'T14', 'M1', 'M2', 'M3', 'G1', 'G2', 'PN1', 'STD', 'TWIN', 'QUAD'],

  /* ======================= TAXONOMY (dropdown options) ==================== */
  services: [
    {
      icon: 'handshake',
      title_ar: 'الوساطة العقارية', title_en: 'Brokerage',
      body_ar: 'بيع وشراء وتأجير الوحدات السكنية والتجارية في مدينتي والمشروعات المجاورة، مع متابعة كاملة حتى التعاقد والتسجيل.',
      body_en: 'Buying, selling and leasing residential and commercial units in Madinaty and neighbouring projects, with full support through to contract and registration.'
    },
    {
      icon: 'chart',
      title_ar: 'الاستشارات الاستثمارية', title_en: 'Investment consulting',
      body_ar: 'قراءة واقعية لأسعار كل مرحلة ونموذج، وتحديد الوحدات الأعلى عائداً سواء للبيع بعد الاستلام أو للتأجير.',
      body_en: 'A realistic read on pricing by phase and model, identifying the units with the best return — whether to resell on handover or to rent out.'
    },
    {
      icon: 'keys',
      title_ar: 'إدارة الأملاك', title_en: 'Property management',
      body_ar: 'إدارة وحدتك بالكامل نيابة عنك: التأجير، تحصيل الإيجار، الصيانة، ومتابعة المستأجرين إذا كنت خارج مصر.',
      body_en: 'We run your unit end to end: letting, rent collection, maintenance and tenant management — ideal if you live outside Egypt.'
    },
    {
      icon: 'file',
      title_ar: 'تقييم ومعاينة مجانية', title_en: 'Free valuation',
      body_ar: 'تقييم مجاني لوحدتك بناءً على بيانات التعاقدات الفعلية في نفس المرحلة والنموذج، وليس على تقديرات عامة.',
      body_en: 'A free valuation based on what units in the same phase and model actually contracted for — not on general guesswork.'
    }
  ],

  /* ======================= TAXONOMY (dropdown options) ==================== */
  team: [
    { role_ar: 'شقق مدينتي — بيع وتقسيط', role_en: 'Madinaty apartments — sale & instalments', desc_ar: 'متخصصون في نماذج ومراحل الشقق وأسعار المتر الحقيقية في كل مجموعة.', desc_en: 'Specialists in apartment models, phases and real price-per-metre in every group.' },
    { role_ar: 'الفيلات وفيلا جاردنز', role_en: 'Villas & Villa Gardens', desc_ar: 'فيلات منفصلة وتوين هاوس وآي فيلا، بما فيها بريفادو وسيليا.', desc_en: 'Standalone villas, twin houses and i-Villas, including Privado and Celia.' },
    { role_ar: 'التجاري والإداري', role_en: 'Commercial & offices', desc_ar: 'محلات ومكاتب وعيادات في الكرافت زون وإيست هاب والمولات.', desc_en: 'Shops, offices and clinics across the Craft Zone, East Hub and the malls.' },
    { role_ar: 'الإيجارات وإدارة الأملاك', role_en: 'Rentals & property management', desc_ar: 'إيجار قانون جديد ومفروش، وإدارة كاملة لوحدات المالكين بالخارج.', desc_en: 'New-law and furnished lettings, plus full management for overseas owners.' }
  ],

  /* ======================= TAXONOMY (dropdown options) ==================== */
  testimonials: [],

  /* ======================= TAXONOMY (dropdown options) ==================== */
  guides: [
    {
      slug: 'madinaty-phases',
      title_ar: 'دليل مراحل مدينتي: الفرق بين كل مجموعة',
      title_en: 'A guide to Madinaty’s groups: how each phase differs',
      excerpt_ar: 'المجموعات من B1 إلى B15 تختلف في الموقع والكثافة ومساحات الوحدات وسعر المتر. تعرّف على الفرق قبل الشراء.',
      excerpt_en: 'Groups B1 to B15 differ in location, density, unit sizes and price per metre. Know the difference before you buy.'
    },
    {
      slug: 'cash-vs-installment',
      title_ar: 'كاش أم تقسيط؟ كيف تقارن العرضين بشكل صحيح',
      title_en: 'Cash or instalments? How to compare the two properly',
      excerpt_ar: 'سعر التقسيط دائماً أعلى من الكاش. الطريقة الصحيحة للمقارنة هي حساب إجمالي المدفوع ومدة السداد.',
      excerpt_en: 'An instalment price is always higher than cash. The right comparison looks at the total paid and the payment term.'
    },
    {
      slug: 'overseas-buyers',
      title_ar: 'الشراء من الخارج: الخطوات والتوكيل والتسجيل',
      title_en: 'Buying from abroad: steps, power of attorney and registration',
      excerpt_ar: 'ما تحتاجه للشراء أو التأجير من خارج مصر، من التوكيل إلى التحويل البنكي وتسليم المفاتيح.',
      excerpt_en: 'What you need in order to buy or let from outside Egypt, from power of attorney to bank transfer and handover.'
    }
  ]
};
