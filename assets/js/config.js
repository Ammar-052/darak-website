/* =============================================================================
   DARAK REAL ESTATE — SITE CONFIGURATION
   =============================================================================
   This is the ONLY file you need to edit to change company details across the
   whole website: phone numbers, addresses, social links, stats and the
   lead-capture destination.

   ⚠ PLEASE VERIFY the values marked [VERIFY]. They were collected from public
   third-party listing portals (Property Finder / Bayut), not from Darak
   directly, so they may be out of date or wrong.
   ========================================================================== */

window.DARAK_CONFIG = {

  /* --- Brand ------------------------------------------------------------- */
  brand: {
    name_ar: 'داراك',
    name_en: 'Darak',
    legal_ar: 'داراك للتسويق العقاري',
    legal_en: 'Darak Real Estate',
    tagline_ar: 'خبراء عقارات مدينتي منذ 2010',
    tagline_en: 'Madinaty real estate experts since 2010',
    founded: 2004,            // [VERIFY] established in Nasr City & New Cairo
    madinaty_since: 2010,     // [VERIFY] expansion into Madinaty
    // Drop the real logo in assets/img/ and point these at it.
    // Keep an Arabic/English pair if the logo has text in it.
    logo: 'assets/img/logo.svg',
    logo_light: 'assets/img/logo-light.svg'
  },

  /* --- Contact ----------------------------------------------------------- */
  contact: {
    // Primary line shown in the header and footer.
    phone_primary: '+201140009810',        // [VERIFY]
    phone_primary_display: '0114 000 9810',
    // Extra lines shown on the contact page.
    phones: [
      { label_ar: 'المبيعات', label_en: 'Sales',   number: '+201140009810', display: '0114 000 9810' }, // [VERIFY]
      { label_ar: 'الإيجارات', label_en: 'Rentals', number: '+201121111757', display: '0112 111 1757' }  // [VERIFY]
    ],
    // WhatsApp number in international format WITHOUT + or 00.
    whatsapp: '201140009810',              // [VERIFY]
    email: 'info@darak-madinaty.com',      // [VERIFY] placeholder until confirmed
    working_hours_ar: 'السبت – الخميس، 10 ص – 9 م',
    working_hours_en: 'Sat – Thu, 10:00 – 21:00'
  },

  /* --- Offices ----------------------------------------------------------- */
  offices: [
    {
      name_ar: 'المكتب الرئيسي – كرافت زون',
      name_en: 'Head Office – Craft Zone',
      address_ar: 'مكتب B1، مبنى B1، الكرافت زون، مدينتي، القاهرة',
      address_en: 'Office B1, Building B1, Craft Zone, Madinaty, Cairo',  // [VERIFY]
      maps: 'https://maps.google.com/?q=Craft+Zone+Madinaty+Cairo'
    },
    {
      name_ar: 'فرع إيست هاب',
      name_en: 'East Hub Branch',
      address_ar: 'إيست هاب، بلوك 16، مكتب S11، الدور الثاني، مدينتي',
      address_en: 'East Hub, Block 16, Office S11, 2nd floor, Madinaty',  // [VERIFY]
      maps: 'https://maps.google.com/?q=East+Hub+Madinaty'
    }
  ],

  /* --- Social ------------------------------------------------------------ */
  // Leave a value empty ('') to hide that icon.
  social: {
    facebook:  '',   // [VERIFY] add the real page URL
    instagram: '',
    youtube:   '',
    tiktok:    '',
    linkedin: ''
  },

  /* --- Stats shown on the homepage --------------------------------------- */
  stats: [
    { value: '900+', label_ar: 'وحدة متاحة الآن',      label_en: 'Live listings' },        // [VERIFY]
    { value: '20+',  label_ar: 'سنة خبرة',             label_en: 'Years of experience' },
    { value: '22',   label_ar: 'مستشار عقاري',         label_en: 'Property consultants' }, // [VERIFY]
    { value: '4',    label_ar: 'مدن ومشروعات نغطيها',  label_en: 'Cities covered' }
  ],

  /* --- Lead capture ------------------------------------------------------
     Where enquiry forms send their data. Until a cloud backend is connected,
     mode 'local' saves every lead in the browser (localStorage) and offers to
     open WhatsApp with the message pre-filled, so no enquiry is ever lost.

     To go live, change `mode` and fill in the matching block:
       'local'     – no backend (default, works offline, nothing is sent)
       'formspree' – paste your form ID, zero backend code
       'sheets'    – a Google Apps Script Web App URL (free spreadsheet CRM)
       'supabase'  – a Supabase table (real database, recommended for an app)
       'custom'    – your own API endpoint (POST JSON)
     See README.md § "Connecting the cloud" for step-by-step instructions.
  ----------------------------------------------------------------------- */
  leads: {
    mode: 'local',
    also_whatsapp: true,        // offer the WhatsApp hand-off after submitting
    formspree_id: '',           // e.g. 'xyzabcde'  → https://formspree.io/f/xyzabcde
    sheets_url: '',             // e.g. 'https://script.google.com/macros/s/AKfy.../exec'
    supabase: { url: '', anon_key: '', table: 'leads' },
    custom_endpoint: ''         // e.g. 'https://api.darak.com/leads'
  },

  /* --- Behaviour --------------------------------------------------------- */
  options: {
    default_lang: 'ar',          // 'ar' or 'en' — Arabic is the market default
    currency_ar: 'ج.م',
    currency_en: 'EGP',
    per_page: 9,                 // listings per page on the properties page
    show_prices: true,           // false → shows "اتصل للسعر" everywhere
    whatsapp_float: true         // floating WhatsApp button
  }
};
