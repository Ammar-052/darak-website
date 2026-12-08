/* =============================================================================
   DARAK — PROPERTY DATA
   =============================================================================
   Everything the site displays comes from this one file. It is plain JavaScript
   (not JSON) on purpose: that way the site works when you simply double-click
   index.html, with no web server and no internet.

   ⚠ THE 24 LISTINGS BELOW ARE REALISTIC SAMPLE DATA, NOT REAL DARAK INVENTORY.
     They exist so you can see the design working. Replace them with real units
     (or, later, let the site pull them from the cloud — see README).

   ADDING A UNIT
   -------------
   Copy any block, change the values, give it a unique `code`. Required fields:
   code, purpose, type, city, area. Everything else is optional — the cards and
   the detail page simply hide what is missing.

   PURPOSES (the four ways property trades in Egypt — keep these exact keys)
     sale_cash          بيع كاش
     sale_installment   بيع بالتقسيط  (needs the `installment` block)
     rent_newlaw        إيجار قانون جديد  (needs the `rent` block)
     rent_furnished     إيجار مفروش      (needs the `rent` block)
   ========================================================================== */

window.DARAK_DATA = {

  /* ======================= TAXONOMY (dropdown options) ==================== */

  cities: [
    { id: 'madinaty',  ar: 'مدينتي',              en: 'Madinaty' },
    { id: 'privado',   ar: 'بريفادو',             en: 'Privado' },
    { id: 'celia',     ar: 'سيليا',               en: 'Celia' },
    { id: 'noor',      ar: 'مدينة نور',           en: 'Noor City' },
    { id: 'rehab',     ar: 'الرحاب',              en: 'Al Rehab' },
    { id: 'newcairo',  ar: 'القاهرة الجديدة',     en: 'New Cairo' },
    { id: 'southmed',  ar: 'ساوث ميد',            en: 'South Med' }
  ],

  purposes: [
    { id: 'sale_cash',        ar: 'للبيع كاش',           en: 'For sale — cash',       group: 'sale' },
    { id: 'sale_installment', ar: 'للبيع بالتقسيط',      en: 'For sale — instalments', group: 'sale' },
    { id: 'rent_newlaw',      ar: 'للإيجار قانون جديد',  en: 'For rent — new law',     group: 'rent' },
    { id: 'rent_furnished',   ar: 'للإيجار مفروش',       en: 'For rent — furnished',   group: 'rent' }
  ],

  types: [
    { id: 'apartment', ar: 'شقة',           en: 'Apartment',   plural_ar: 'شقق',            plural_en: 'Apartments' },
    { id: 'duplex',    ar: 'دوبلكس',        en: 'Duplex',      plural_ar: 'دوبلكس',         plural_en: 'Duplexes' },
    { id: 'penthouse', ar: 'بنتهاوس',       en: 'Penthouse',   plural_ar: 'بنتهاوس',        plural_en: 'Penthouses' },
    { id: 'villa',     ar: 'فيلا',          en: 'Villa',       plural_ar: 'فيلات',          plural_en: 'Villas' },
    { id: 'twinhouse', ar: 'توين هاوس',     en: 'Twin house',  plural_ar: 'توين هاوس',      plural_en: 'Twin houses' },
    { id: 'ivilla',    ar: 'آي فيلا',       en: 'i-Villa',     plural_ar: 'آي فيلا',        plural_en: 'i-Villas' },
    { id: 'shop',      ar: 'محل تجاري',     en: 'Shop',        plural_ar: 'محلات تجارية',   plural_en: 'Shops' },
    { id: 'office',    ar: 'مكتب إداري',    en: 'Office',      plural_ar: 'مكاتب إدارية',   plural_en: 'Offices' },
    { id: 'clinic',    ar: 'عيادة',         en: 'Clinic',      plural_ar: 'عيادات',         plural_en: 'Clinics' },
    { id: 'chalet',    ar: 'شاليه',         en: 'Chalet',      plural_ar: 'شاليهات',        plural_en: 'Chalets' },
    { id: 'land',      ar: 'أرض',           en: 'Land',        plural_ar: 'أراضي',          plural_en: 'Land' }
  ],

  // Madinaty is laid out in numbered groups (B-phases) plus named sub-projects.
  // The zone map in assets/js/zones.js draws one tile per entry below, so keep
  // this list and that layout in step when you add a group.
  phases: [
    { id: 'B1',  ar: 'المجموعة الأولى B1',    en: 'Group B1',  city: 'madinaty' },
    { id: 'B2',  ar: 'المجموعة الثانية B2',   en: 'Group B2',  city: 'madinaty' },
    { id: 'B3',  ar: 'المجموعة الثالثة B3',   en: 'Group B3',  city: 'madinaty' },
    { id: 'B4',  ar: 'المجموعة الرابعة B4',   en: 'Group B4',  city: 'madinaty' },
    { id: 'B5',  ar: 'المجموعة الخامسة B5',   en: 'Group B5',  city: 'madinaty' },
    { id: 'B6',  ar: 'المجموعة السادسة B6',   en: 'Group B6',  city: 'madinaty' },
    { id: 'B7',  ar: 'المجموعة السابعة B7',   en: 'Group B7',  city: 'madinaty' },
    { id: 'B8',  ar: 'المجموعة الثامنة B8',   en: 'Group B8',  city: 'madinaty' },
    { id: 'B9',  ar: 'المجموعة التاسعة B9',   en: 'Group B9',  city: 'madinaty' },
    { id: 'B10', ar: 'المجموعة العاشرة B10',  en: 'Group B10', city: 'madinaty' },
    { id: 'B11', ar: 'المجموعة 11 B11',       en: 'Group B11', city: 'madinaty' },
    { id: 'B12', ar: 'المجموعة 12 B12',       en: 'Group B12', city: 'madinaty' },
    { id: 'B13', ar: 'المجموعة 13 B13',       en: 'Group B13', city: 'madinaty' },
    { id: 'B14', ar: 'المجموعة 14 B14',       en: 'Group B14', city: 'madinaty' },
    { id: 'B15', ar: 'المجموعة 15 B15',       en: 'Group B15', city: 'madinaty' },
    { id: 'VG',  ar: 'فيلا جاردنز',           en: 'Villa Gardens', city: 'madinaty' },
    { id: 'CRAFT', ar: 'الكرافت زون',         en: 'Craft Zone', city: 'madinaty' },
    { id: 'EASTHUB', ar: 'إيست هاب',          en: 'East Hub',  city: 'madinaty' },
    { id: 'OPENAIR', ar: 'أوبن إير مول',      en: 'Open Air Mall', city: 'madinaty' }
  ],

  // Unit models / floor-plan codes. Sample set — replace with your own list.
  models: ['T10', 'T12', 'T13', 'T14', 'M1', 'M2', 'M3', 'G1', 'G2', 'PN1', 'STD', 'TWIN', 'QUAD'],

  finishings: [
    { id: 'red_brick',  ar: 'طوب أحمر',              en: 'Core & shell' },
    { id: 'semi',       ar: 'نصف تشطيب',             en: 'Semi-finished' },
    { id: 'company',    ar: 'تشطيب الشركة',          en: 'Developer finish' },
    { id: 'standard',   ar: 'تشطيب عادي',            en: 'Standard' },
    { id: 'super_lux',  ar: 'سوبر لوكس',             en: 'Super lux' },
    { id: 'ultra',      ar: 'ألترا سوبر لوكس',       en: 'Ultra super lux' },
    { id: 'smart',      ar: 'سمارت هوم متكامل',      en: 'Full smart home' }
  ],

  floors: [
    { id: '0', ar: 'أرضي',    en: 'Ground' },
    { id: '1', ar: 'الأول',   en: '1st' },
    { id: '2', ar: 'الثاني',  en: '2nd' },
    { id: '3', ar: 'الثالث',  en: '3rd' },
    { id: '4', ar: 'الرابع',  en: '4th' },
    { id: '5', ar: 'الخامس',  en: '5th' },
    { id: '6', ar: 'السادس',  en: '6th' },
    { id: '7', ar: 'السابع',  en: '7th' }
  ],

  amenities: [
    { id: 'garden',   ar: 'حديقة خاصة',        en: 'Private garden' },
    { id: 'roof',     ar: 'رووف خاص',          en: 'Private roof' },
    { id: 'pool',     ar: 'حمام سباحة',        en: 'Swimming pool' },
    { id: 'club',     ar: 'عضوية النادي',      en: 'Club membership' },
    { id: 'parking',  ar: 'جراج خاص',          en: 'Private parking' },
    { id: 'elevator', ar: 'أسانسير',           en: 'Elevator' },
    { id: 'security', ar: 'أمن 24 ساعة',       en: '24h security' },
    { id: 'view',     ar: 'فيو لاندسكيب',      en: 'Landscape view' },
    { id: 'ac',       ar: 'تكييفات',           en: 'Air conditioning' },
    { id: 'kitchen',  ar: 'مطبخ مجهز',         en: 'Fitted kitchen' }
  ],

  /* ============================== LISTINGS ===============================
     NOTE: sample data for demonstration. See the warning at the top of the file.
  ======================================================================== */

  properties: [
    {
      code: 46765, purpose: 'sale_installment', type: 'apartment', city: 'madinaty',
      phase: 'B14', model: 'T14', area: 115, beds: 3, baths: 2, floor: '2',
      finishing: 'company', availability: '2027-01-30', featured: true, added: '2026-11-28',
      amenities: ['garden', 'club', 'elevator', 'security', 'view'],
      installment: { total: 7100000, down: 2700000, monthly: 42000, years: 9, delivery: '2027-01-30', delivery_payment: 500000, paid: 2200000, club: true },
      title_ar: 'شقة 115 م² في المجموعة 14 على حديقة كبيرة — تقسيط 9 سنوات',
      title_en: '115 m² apartment in Group B14 overlooking a large garden — 9-year plan',
      desc_ar: 'شقة بموقع متميز داخل المجموعة 14، تطل على حديقة واسعة وبعيدة عن الزحام. تشطيب الشركة بالكامل مع عضوية النادي، والمقدم مدفوع للشركة بالكامل.',
      desc_en: 'Well-positioned unit inside Group B14 overlooking a wide garden, away from traffic. Full developer finish with club membership; the down payment is already settled with the developer.',
      images: ['assets/img/properties/p1.svg', 'assets/img/properties/p2.svg', 'assets/img/properties/p3.svg']
    },
    {
      code: 46772, purpose: 'sale_cash', type: 'apartment', city: 'madinaty',
      phase: 'B8', model: 'T12', area: 142, beds: 3, baths: 3, floor: '4',
      finishing: 'ultra', availability: 'now', featured: true, added: '2026-12-01',
      amenities: ['roof', 'club', 'elevator', 'parking', 'kitchen', 'ac'],
      price: 9850000, seller_type_ar: 'أول مالك', seller_type_en: 'First owner',
      title_ar: 'شقة 142 م² ألترا سوبر لوكس برووف خاص — المجموعة الثامنة',
      title_en: '142 m² ultra super lux apartment with private roof — Group B8',
      desc_ar: 'تشطيب ألترا سوبر لوكس بمطبخ وتكييفات، ورووف خاص 60 م². أول مالك والوحدة مستلمة وجاهزة للسكن الفوري.',
      desc_en: 'Ultra super lux finish with fitted kitchen and A/C, plus a 60 m² private roof. First owner, delivered and ready to move in.',
      images: ['assets/img/properties/p2.svg', 'assets/img/properties/p4.svg']
    },
    {
      code: 46780, purpose: 'rent_newlaw', type: 'apartment', city: 'madinaty',
      phase: 'B3', model: 'M2', area: 98, beds: 2, baths: 2, floor: '1',
      finishing: 'super_lux', availability: 'now', featured: true, added: '2026-12-03',
      amenities: ['elevator', 'security', 'kitchen'],
      rent: { monthly: 18000, deposit: 36000, lease_years: 1, cycle_ar: 'كل 3 أشهر', cycle_en: 'Quarterly', increase: '10% سنوياً', maintenance_ar: 'على المالك', maintenance_en: 'Landlord' },
      title_ar: 'شقة 98 م² للإيجار قانون جديد — المجموعة الثالثة',
      title_en: '98 m² apartment for rent (new law) — Group B3',
      desc_ar: 'شقة غرفتين سوبر لوكس بمطبخ مجهز، قريبة من الخدمات والمدارس. عقد قانون جديد سنة قابلة للتجديد.',
      desc_en: 'Two-bedroom super lux unit with a fitted kitchen, close to schools and services. New-law contract, one year renewable.',
      images: ['assets/img/properties/p3.svg']
    },
    {
      code: 46788, purpose: 'rent_furnished', type: 'apartment', city: 'madinaty',
      phase: 'B11', model: 'T13', area: 130, beds: 3, baths: 2, floor: '3',
      finishing: 'ultra', availability: 'now', featured: true, added: '2026-12-05',
      amenities: ['ac', 'kitchen', 'elevator', 'view', 'club'],
      rent: { monthly: 42000, deposit: 42000, lease_years: 1, cycle_ar: 'شهري', cycle_en: 'Monthly', maintenance_ar: 'على المالك', maintenance_en: 'Landlord', furnishing_ar: 'فرش كامل مودرن + 4 تكييفات + أجهزة', furnishing_en: 'Fully furnished modern + 4 A/C units + appliances' },
      title_ar: 'شقة 130 م² مفروشة بالكامل فيو لاندسكيب — المجموعة 11',
      title_en: '130 m² fully furnished apartment, landscape view — Group B11',
      desc_ar: 'فرش مودرن كامل مع أجهزة وتكييفات، إطلالة على اللاندسكيب. مناسبة للسكن العائلي أو الشركات.',
      desc_en: 'Complete modern furnishing with appliances and A/C, landscape view. Suits families or corporate tenants.',
      images: ['assets/img/properties/p4.svg', 'assets/img/properties/p1.svg']
    },
    {
      code: 46795, purpose: 'sale_installment', type: 'villa', city: 'madinaty',
      phase: 'VG', model: 'TWIN', area: 320, land_area: 450, built_area: 320, beds: 4, baths: 4,
      finishing: 'red_brick', availability: '2028-06-30', featured: true, added: '2026-11-20',
      amenities: ['garden', 'parking', 'club', 'security'],
      installment: { total: 28500000, down: 9000000, monthly: 195000, years: 8, delivery: '2028-06-30', delivery_payment: 2000000, paid: 7400000, club: true },
      title_ar: 'توين هاوس 320 م² بحديقة 450 م² — فيلا جاردنز، تقسيط 8 سنوات',
      title_en: 'Twin house 320 m² with 450 m² garden — Villa Gardens, 8-year plan',
      desc_ar: 'توين هاوس على مساحة أرض 450 م² داخل فيلا جاردنز، تسليم طوب أحمر مع إمكانية التشطيب حسب الطلب.',
      desc_en: 'Twin house on a 450 m² plot inside Villa Gardens, delivered core & shell so you can finish it to your own taste.',
      images: ['assets/img/properties/p5.svg', 'assets/img/properties/p6.svg']
    },
    {
      code: 46801, purpose: 'sale_cash', type: 'villa', city: 'madinaty',
      phase: 'VG', model: 'STD', area: 410, land_area: 700, built_area: 410, beds: 5, baths: 5,
      finishing: 'smart', availability: 'now', featured: true, added: '2026-12-02',
      amenities: ['garden', 'pool', 'parking', 'club', 'security', 'ac', 'kitchen'],
      price: 62000000, seller_type_ar: 'أول مالك', seller_type_en: 'First owner',
      title_ar: 'فيلا منفصلة 410 م² سمارت هوم بحمام سباحة — فيلا جاردنز',
      title_en: 'Standalone villa 410 m², smart home with pool — Villa Gardens',
      desc_ar: 'فيلا منفصلة بتشطيب سمارت هوم متكامل، حمام سباحة وحديقة 700 م². موقع هادئ بعيد عن الطرق الرئيسية.',
      desc_en: 'Standalone villa with a full smart-home fit-out, swimming pool and a 700 m² garden, on a quiet plot away from main roads.',
      images: ['assets/img/properties/p6.svg', 'assets/img/properties/p5.svg']
    },
    {
      code: 46810, purpose: 'sale_cash', type: 'shop', city: 'madinaty',
      phase: 'CRAFT', area: 85, baths: 1, floor: '0',
      finishing: 'red_brick', availability: 'now', featured: true, added: '2026-11-15',
      amenities: ['parking', 'security'],
      price: 18500000,
      title_ar: 'محل تجاري 85 م² بالكرافت زون — واجهة على المحور الرئيسي',
      title_en: 'Retail shop 85 m² in the Craft Zone — main-axis frontage',
      desc_ar: 'محل بواجهة مباشرة على المحور الرئيسي للكرافت زون، مناسب للأنشطة التجارية والخدمية ذات الحركة العالية.',
      desc_en: 'Shop with direct frontage on the Craft Zone main axis, suited to high-footfall retail and service businesses.',
      images: ['assets/img/properties/p7.svg']
    },
    {
      code: 46818, purpose: 'rent_newlaw', type: 'shop', city: 'madinaty',
      phase: 'EASTHUB', area: 60, baths: 1, floor: '0',
      finishing: 'semi', availability: 'now', added: '2026-11-30',
      amenities: ['security', 'parking'],
      rent: { monthly: 75000, deposit: 150000, lease_years: 3, cycle_ar: 'كل 3 أشهر', cycle_en: 'Quarterly', increase: '12% سنوياً', maintenance_ar: 'على المستأجر', maintenance_en: 'Tenant' },
      title_ar: 'محل 60 م² للإيجار بإيست هاب مول',
      title_en: 'Shop 60 m² for rent in East Hub Mall',
      desc_ar: 'محل داخل إيست هاب مول بحركة يومية عالية، نصف تشطيب وجاهز للاستلام الفوري.',
      desc_en: 'Unit inside East Hub Mall with strong daily footfall, semi-finished and available immediately.',
      images: ['assets/img/properties/p7.svg', 'assets/img/properties/p8.svg']
    },
    {
      code: 46825, purpose: 'sale_installment', type: 'apartment', city: 'madinaty',
      phase: 'B15', model: 'T10', area: 160, beds: 3, baths: 3, floor: '0',
      finishing: 'red_brick', availability: '2029-03-31', added: '2026-12-04',
      amenities: ['garden', 'club', 'security'],
      installment: { total: 8900000, down: 1800000, monthly: 55000, years: 10, delivery: '2029-03-31', delivery_payment: 900000, paid: 1300000, club: true },
      title_ar: 'شقة أرضي 160 م² بحديقة خاصة — المجموعة 15، تقسيط 10 سنوات',
      title_en: 'Ground-floor apartment 160 m² with private garden — B15, 10-year plan',
      desc_ar: 'أرضي بحديقة خاصة 80 م² في أحدث مجموعات مدينتي، أقل مقدم وأطول فترة تقسيط متاحة حالياً.',
      desc_en: 'Ground floor with an 80 m² private garden in one of Madinaty’s newest groups — the lowest down payment and longest plan we currently hold.',
      images: ['assets/img/properties/p1.svg', 'assets/img/properties/p3.svg']
    },
    {
      code: 46833, purpose: 'sale_cash', type: 'penthouse', city: 'madinaty',
      phase: 'B6', model: 'PN1', area: 175, beds: 3, baths: 3, floor: '5',
      finishing: 'super_lux', availability: 'now', added: '2026-11-25',
      amenities: ['roof', 'view', 'elevator', 'club', 'ac'],
      price: 11200000, seller_type_ar: 'إعادة بيع', seller_type_en: 'Resale',
      title_ar: 'بنتهاوس 175 م² برووف 90 م² — المجموعة السادسة',
      title_en: 'Penthouse 175 m² with 90 m² roof — Group B6',
      desc_ar: 'بنتهاوس بإطلالة مفتوحة ورووف خاص 90 م²، تشطيب سوبر لوكس بالتكييفات.',
      desc_en: 'Penthouse with an open view and a 90 m² private roof, super lux finish including A/C.',
      images: ['assets/img/properties/p2.svg']
    },
    {
      code: 46840, purpose: 'rent_furnished', type: 'villa', city: 'madinaty',
      phase: 'VG', model: 'TWIN', area: 300, land_area: 400, beds: 4, baths: 4,
      finishing: 'ultra', availability: 'now', added: '2026-12-06',
      amenities: ['garden', 'parking', 'ac', 'kitchen', 'club', 'security'],
      rent: { monthly: 140000, deposit: 280000, lease_years: 1, cycle_ar: 'كل 6 أشهر', cycle_en: 'Every 6 months', maintenance_ar: 'على المالك', maintenance_en: 'Landlord', furnishing_ar: 'فرش كامل كلاسيك + 6 تكييفات', furnishing_en: 'Fully furnished classic + 6 A/C units' },
      title_ar: 'توين هاوس 300 م² مفروش بالكامل للإيجار — فيلا جاردنز',
      title_en: 'Twin house 300 m² fully furnished for rent — Villa Gardens',
      desc_ar: 'توين هاوس مفروش بالكامل بحديقة خاصة، مناسب للسكن العائلي أو السكن الدبلوماسي.',
      desc_en: 'Fully furnished twin house with a private garden, suitable for family or diplomatic tenancy.',
      images: ['assets/img/properties/p5.svg', 'assets/img/properties/p6.svg']
    },
    {
      code: 46847, purpose: 'sale_installment', type: 'ivilla', city: 'privado',
      phase: null, model: 'QUAD', area: 230, land_area: 180, beds: 4, baths: 3,
      finishing: 'company', availability: '2028-12-31', featured: true, added: '2026-11-18',
      amenities: ['garden', 'club', 'security', 'parking'],
      installment: { total: 21500000, down: 6500000, monthly: 155000, years: 8, delivery: '2028-12-31', delivery_payment: 1500000, paid: 5200000, club: true },
      title_ar: 'آي فيلا 230 م² ببريفادو — تقسيط 8 سنوات',
      title_en: 'i-Villa 230 m² in Privado — 8-year plan',
      desc_ar: 'آي فيلا بحديقة خاصة داخل كومباوند بريفادو الملحق بمدينتي، بخدمات وأمن مستقل.',
      desc_en: 'i-Villa with a private garden inside the Privado compound next to Madinaty, with its own services and security.',
      images: ['assets/img/properties/p6.svg', 'assets/img/properties/p4.svg']
    },
    {
      code: 46855, purpose: 'sale_cash', type: 'office', city: 'madinaty',
      phase: 'CRAFT', area: 120, baths: 2, floor: '2',
      finishing: 'super_lux', availability: 'now', added: '2026-12-01',
      amenities: ['elevator', 'parking', 'security', 'ac'],
      price: 9600000,
      title_ar: 'مكتب إداري 120 م² مشطب بالكرافت زون',
      title_en: 'Finished office 120 m² in the Craft Zone',
      desc_ar: 'مكتب إداري مشطب سوبر لوكس بتكييفات، مقسم 4 غرف واستقبال. مناسب للشركات والعيادات.',
      desc_en: 'Super lux finished office with A/C, laid out as four rooms plus reception. Suits companies and clinics.',
      images: ['assets/img/properties/p8.svg']
    },
    {
      code: 46862, purpose: 'rent_newlaw', type: 'clinic', city: 'madinaty',
      phase: 'B1', area: 90, baths: 2, floor: '1',
      finishing: 'company', availability: 'now', added: '2026-11-22',
      amenities: ['elevator', 'parking', 'security'],
      rent: { monthly: 32000, deposit: 64000, lease_years: 3, cycle_ar: 'كل 3 أشهر', cycle_en: 'Quarterly', maintenance_ar: 'على المستأجر', maintenance_en: 'Tenant' },
      title_ar: 'عيادة 90 م² للإيجار بالمجموعة الأولى',
      title_en: 'Clinic 90 m² for rent in Group B1',
      desc_ar: 'وحدة مرخصة كعيادة بموقع حيوي داخل المجموعة الأولى، بمدخل مستقل وانتظار سيارات.',
      desc_en: 'Unit licensed as a clinic in a busy spot inside Group B1, with a separate entrance and parking.',
      images: ['assets/img/properties/p8.svg']
    },
    {
      code: 46870, purpose: 'sale_installment', type: 'apartment', city: 'noor',
      phase: null, model: 'M3', area: 125, beds: 3, baths: 2, floor: '3',
      finishing: 'red_brick', availability: '2029-12-31', added: '2026-12-07',
      amenities: ['club', 'security', 'view'],
      installment: { total: 5400000, down: 900000, monthly: 32000, years: 12, delivery: '2029-12-31', delivery_payment: 600000, paid: 650000, club: false },
      title_ar: 'شقة 125 م² بمدينة نور — تقسيط 12 سنة',
      title_en: 'Apartment 125 m² in Noor City — 12-year plan',
      desc_ar: 'فرصة استثمارية بمدينة نور بأقل مقدم وأطول فترة سداد، في مرحلة مبكرة من التنفيذ.',
      desc_en: 'Investment opportunity in Noor City with a low down payment and the longest payment term, at an early construction stage.',
      images: ['assets/img/properties/p3.svg', 'assets/img/properties/p1.svg']
    },
    {
      code: 46878, purpose: 'sale_cash', type: 'apartment', city: 'celia',
      phase: null, model: 'M1', area: 155, beds: 3, baths: 3, floor: '1',
      finishing: 'company', availability: 'now', added: '2026-11-29',
      amenities: ['garden', 'club', 'elevator', 'security'],
      price: 12400000,
      title_ar: 'شقة 155 م² بكومباوند سيليا',
      title_en: 'Apartment 155 m² in Celia compound',
      desc_ar: 'شقة بتشطيب الشركة في سيليا، على مساحات خضراء مفتوحة وبخدمات كومباوند متكاملة.',
      desc_en: 'Developer-finished apartment in Celia overlooking open greenery, with full compound services.',
      images: ['assets/img/properties/p4.svg']
    },
    {
      code: 46885, purpose: 'rent_furnished', type: 'apartment', city: 'rehab',
      phase: null, area: 110, beds: 2, baths: 2, floor: '2',
      finishing: 'super_lux', availability: '2027-02-01', added: '2026-12-02',
      amenities: ['ac', 'kitchen', 'elevator', 'security'],
      rent: { monthly: 35000, deposit: 35000, lease_years: 1, cycle_ar: 'شهري', cycle_en: 'Monthly', maintenance_ar: 'على المالك', maintenance_en: 'Landlord', furnishing_ar: 'فرش كامل + 3 تكييفات', furnishing_en: 'Fully furnished + 3 A/C units' },
      title_ar: 'شقة 110 م² مفروشة بالرحاب',
      title_en: 'Furnished apartment 110 m² in Al Rehab',
      desc_ar: 'شقة مفروشة بالرحاب قريبة من الخدمات والمدارس الدولية، متاحة من أول فبراير.',
      desc_en: 'Furnished apartment in Al Rehab close to services and international schools, available from 1 February.',
      images: ['assets/img/properties/p2.svg']
    },
    {
      code: 46893, purpose: 'sale_installment', type: 'chalet', city: 'southmed',
      phase: null, area: 95, beds: 2, baths: 2, floor: '1',
      finishing: 'company', availability: '2028-07-01', featured: true, added: '2026-11-12',
      amenities: ['pool', 'view', 'security', 'club'],
      installment: { total: 9200000, down: 920000, monthly: 48000, years: 10, delivery: '2028-07-01', delivery_payment: 700000, paid: 920000, club: true },
      title_ar: 'شاليه 95 م² بساوث ميد — مقدم 10% وتقسيط 10 سنوات',
      title_en: 'Chalet 95 m² in South Med — 10% down, 10-year plan',
      desc_ar: 'شاليه بمشروع ساوث ميد على الساحل الشمالي، فيو على حمامات السباحة ومقدم 10% فقط.',
      desc_en: 'Chalet in the South Med project on the North Coast, pool view, with only a 10% down payment.',
      images: ['assets/img/properties/p5.svg', 'assets/img/properties/p4.svg']
    },
    {
      code: 46900, purpose: 'sale_cash', type: 'duplex', city: 'madinaty',
      phase: 'B7', model: 'G2', area: 240, beds: 4, baths: 3, floor: '4',
      finishing: 'standard', availability: 'now', added: '2026-11-19',
      amenities: ['roof', 'elevator', 'club', 'view'],
      price: 14900000, seller_type_ar: 'إعادة بيع', seller_type_en: 'Resale',
      title_ar: 'دوبلكس 240 م² بالمجموعة السابعة',
      title_en: 'Duplex 240 m² in Group B7',
      desc_ar: 'دوبلكس بدورين ورووف، تشطيب عادي قابل للتطوير، في موقع هادئ قريب من النادي.',
      desc_en: 'Two-storey duplex with a roof, standard finish ready to upgrade, on a quiet plot near the club.',
      images: ['assets/img/properties/p1.svg', 'assets/img/properties/p2.svg']
    },
    {
      code: 46908, purpose: 'rent_newlaw', type: 'villa', city: 'madinaty',
      phase: 'VG', model: 'STD', area: 380, land_area: 600, beds: 5, baths: 5,
      finishing: 'super_lux', availability: 'now', added: '2026-12-05',
      amenities: ['garden', 'parking', 'security', 'club', 'kitchen'],
      rent: { monthly: 95000, deposit: 190000, lease_years: 2, cycle_ar: 'كل 6 أشهر', cycle_en: 'Every 6 months', increase: '10% سنوياً', maintenance_ar: 'على المالك', maintenance_en: 'Landlord' },
      title_ar: 'فيلا منفصلة 380 م² للإيجار غير مفروشة — فيلا جاردنز',
      title_en: 'Standalone villa 380 m² unfurnished for rent — Villa Gardens',
      desc_ar: 'فيلا منفصلة بحديقة 600 م²، تشطيب سوبر لوكس بمطبخ مجهز، عقد قانون جديد سنتين.',
      desc_en: 'Standalone villa with a 600 m² garden, super lux finish with a fitted kitchen, two-year new-law contract.',
      images: ['assets/img/properties/p6.svg']
    },
    {
      code: 46915, purpose: 'sale_installment', type: 'apartment', city: 'madinaty',
      phase: 'B12', model: 'T13', area: 108, beds: 2, baths: 2, floor: '6',
      finishing: 'company', availability: '2027-09-30', added: '2026-12-06',
      amenities: ['view', 'elevator', 'club', 'security'],
      installment: { total: 6300000, down: 2100000, monthly: 38000, years: 7, delivery: '2027-09-30', delivery_payment: 450000, paid: 1850000, club: true },
      title_ar: 'شقة 108 م² فيو مفتوح — المجموعة 12، تقسيط 7 سنوات',
      title_en: 'Apartment 108 m² open view — B12, 7-year plan',
      desc_ar: 'دور عالي بإطلالة مفتوحة، تشطيب الشركة وعضوية نادي. مناسبة للأسر الصغيرة أو الاستثمار.',
      desc_en: 'High floor with an open view, developer finish and club membership. Good for small families or investment.',
      images: ['assets/img/properties/p3.svg']
    },
    {
      code: 46922, purpose: 'sale_cash', type: 'land', city: 'newcairo',
      phase: null, area: 500, land_area: 500,
      finishing: 'red_brick', availability: 'now', added: '2026-11-10',
      amenities: ['security'],
      price: 16000000,
      title_ar: 'أرض 500 م² بالقاهرة الجديدة — مرخصة للبناء',
      title_en: 'Land 500 m² in New Cairo — building licence ready',
      desc_ar: 'قطعة أرض 500 م² على شارعين، مرافق كاملة وترخيص بناء جاهز.',
      desc_en: 'A 500 m² corner plot on two streets, with full utilities and a building licence in hand.',
      images: ['assets/img/properties/p7.svg']
    },
    {
      code: 46930, purpose: 'rent_furnished', type: 'office', city: 'madinaty',
      phase: 'EASTHUB', area: 75, baths: 1, floor: '2',
      finishing: 'ultra', availability: 'now', added: '2026-12-07',
      amenities: ['ac', 'elevator', 'parking', 'security'],
      rent: { monthly: 45000, deposit: 90000, lease_years: 1, cycle_ar: 'كل 3 أشهر', cycle_en: 'Quarterly', maintenance_ar: 'على المالك', maintenance_en: 'Landlord', furnishing_ar: 'مفروش بالكامل — مكاتب واستقبال وتكييفات', furnishing_en: 'Fully furnished — desks, reception and A/C' },
      title_ar: 'مكتب 75 م² مفروش للإيجار بإيست هاب',
      title_en: 'Furnished office 75 m² for rent in East Hub',
      desc_ar: 'مكتب جاهز للعمل من أول يوم: مكاتب واستقبال وإنترنت وتكييفات، في موقع إداري متميز.',
      desc_en: 'Office ready to work in from day one: desks, reception, internet and A/C, in a prime business location.',
      images: ['assets/img/properties/p8.svg']
    },
    {
      code: 46938, purpose: 'sale_installment', type: 'twinhouse', city: 'madinaty',
      phase: 'B10', model: 'TWIN', area: 280, land_area: 350, beds: 4, baths: 4,
      finishing: 'semi', availability: '2027-12-31', added: '2026-11-27',
      amenities: ['garden', 'parking', 'club', 'security'],
      installment: { total: 24000000, down: 8000000, monthly: 170000, years: 8, delivery: '2027-12-31', delivery_payment: 1800000, paid: 6900000, club: true },
      title_ar: 'توين هاوس 280 م² نصف تشطيب — المجموعة العاشرة',
      title_en: 'Twin house 280 m² semi-finished — Group B10',
      desc_ar: 'توين هاوس نصف تشطيب بحديقة 350 م²، استلام نهاية 2027 وتقسيط 8 سنوات.',
      desc_en: 'Semi-finished twin house with a 350 m² garden, handover end of 2027 and an 8-year plan.',
      images: ['assets/img/properties/p5.svg']
    }
  ],

  /* ============================ SERVICES ================================= */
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

  /* ====================== SALES TEAM / SPECIALISATIONS ===================
     Role-based cards. Add real consultants here when you want named profiles:
       { name_ar:'…', name_en:'…', role_ar:'…', role_en:'…',
         phone:'+20…', whatsapp:'20…', photo:'assets/img/team/name.jpg' }
  ======================================================================== */
  team: [
    { role_ar: 'شقق مدينتي — بيع وتقسيط', role_en: 'Madinaty apartments — sale & instalments', desc_ar: 'متخصصون في نماذج ومراحل الشقق وأسعار المتر الحقيقية في كل مجموعة.', desc_en: 'Specialists in apartment models, phases and real price-per-metre in every group.' },
    { role_ar: 'الفيلات وفيلا جاردنز', role_en: 'Villas & Villa Gardens', desc_ar: 'فيلات منفصلة وتوين هاوس وآي فيلا، بما فيها بريفادو وسيليا.', desc_en: 'Standalone villas, twin houses and i-Villas, including Privado and Celia.' },
    { role_ar: 'التجاري والإداري', role_en: 'Commercial & offices', desc_ar: 'محلات ومكاتب وعيادات في الكرافت زون وإيست هاب والمولات.', desc_en: 'Shops, offices and clinics across the Craft Zone, East Hub and the malls.' },
    { role_ar: 'الإيجارات وإدارة الأملاك', role_en: 'Rentals & property management', desc_ar: 'إيجار قانون جديد ومفروش، وإدارة كاملة لوحدات المالكين بالخارج.', desc_en: 'New-law and furnished lettings, plus full management for overseas owners.' }
  ],

  /* ============================ TESTIMONIALS =============================
     Left deliberately empty — real client quotes only. Paste your actual
     Google / Facebook reviews here and the homepage section appears by itself:
       { name:'…', quote_ar:'…', quote_en:'…', meta_ar:'مشتري — B8', meta_en:'Buyer — B8' }
  ======================================================================== */
  testimonials: [],

  /* =============================== GUIDES ================================
     Short buyer guides. These are DRAFTS written as placeholders — review the
     wording (and especially any legal or pricing claims) before going live.
  ======================================================================== */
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
