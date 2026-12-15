/* =============================================================================
   DARAK REAL ESTATE & INVESTMENT — SITE CONFIGURATION
   دارك للتسويق العقاري
   =============================================================================
   This is the ONLY file you need to edit to change company details across the
   whole website: phone numbers, addresses, social links, stats and the
   lead-capture destination.

   EVERY value below was taken from one of Darak's own public profiles on
   2026-12-08 and cross-checked across at least two of them:

     [PF] Property Finder broker profile #4316 "Darak Madinaty"
          https://www.propertyfinder.eg/en/broker/darak-madinaty-4316
     [FB] Facebook  — DARAK Real Estate & Investment (10K followers)
          https://www.facebook.com/VillamadinatyDarak
     [IG] Instagram — @darak_madinaty (1,204 posts)
          https://www.instagram.com/darak_madinaty/

   The same gold-on-black monogram appears on all three, which is how they were
   confirmed to be one company rather than one of the several other Egyptian
   firms also trading as "Darak".

   Each value carries its source in a comment. Anything the company tells you
   directly beats what is written here — the profiles can go stale.
   ========================================================================== */

window.DARAK_CONFIG = {

  /* --- Brand ------------------------------------------------------------- */
  brand: {
    name_ar: 'دارك',                                   // [IG] Arabic spelling is دارك, not داراك
    name_en: 'Darak',
    legal_ar: 'دارك للتسويق العقاري',                   // [IG] bio
    legal_en: 'Darak Real Estate & Investment',        // [FB] [IG] page name
    tagline_ar: 'متخصصون في مدينتي والرحاب ونور وساوث ميد وسيليا',   // [IG] bio, verbatim
    tagline_en: 'Specialists in Madinaty, Rehab, Noor, South Med and Celia',
    founded: 2004,            // [FB] founding date 19 March 2004 · [PF] "Nasr City and New Cairo in 2004"
    founded_date_ar: '19 مارس 2004',                   // [FB] "Celebration: Founding date"
    madinaty_since: 2010,     // [PF] "In 2010, we expanded our operations to Madinaty"
    license: '207444',        // [PF] licenseNumber
    // Darak's own logo file, downloaded unmodified from their Property Finder
    // profile (client_logos/4316): gold artwork on a black ground with faint
    // diagonal stripes. Because the black ground is part of the artwork it
    // reads on a white header and a black footer alike -- no light variant.
    //   logo.webp       full stacked lockup  (footer, share card)
    //   logo-mark.webp  monogram only        (header, drawer -- the lockup
    //                                         is illegible below ~70px)
    //   logo-square.webp                     the organisation logo in JSON-LD
    //   apple-touch-icon.png / favicon.*     stay PNG; iOS and old browsers
    //
    // WebP, and the three of them together went from 520 KB to 88 KB. The
    // monogram alone was 90 KB for a 256x256 image on every page of the
    // site -- a PNG saved at full colour depth for artwork that is three
    // flat colours. The .png masters are still in assets/img/ because that
    // is what you would re-export from; nothing loads them.
    logo: 'assets/img/logo.webp',
    logo_mark: 'assets/img/logo-mark.webp',
    logo_square: 'assets/img/logo-square.webp'
  },

  /* --- Contact ----------------------------------------------------------- */
  contact: {
    // Main line. [PF] broker.phone AND [FB] "Mobile" — the two agree exactly,
    // which is the strongest single piece of evidence tying these profiles
    // together. This is the number the adverts tell people to call.
    phone_primary: '+201140009810',
    phone_primary_display: '0114 000 9810',

    // Sales lines published in the Instagram bio under "📞 تواصل معنا".
    phones: [
      { label_ar: 'الخط الرئيسي', label_en: 'Main line', number: '+201140009810', display: '0114 000 9810' }, // [PF][FB]
      { label_ar: 'المبيعات',     label_en: 'Sales',     number: '+201116574441', display: '0111 657 4441' }, // [IG]
      { label_ar: 'المبيعات',     label_en: 'Sales',     number: '+201116574445', display: '0111 657 4445' }, // [IG]
      { label_ar: 'المبيعات',     label_en: 'Sales',     number: '+201116574446', display: '0111 657 4446' }, // [IG]
      { label_ar: 'المبيعات',     label_en: 'Sales',     number: '+201116574447', display: '0111 657 4447' }  // [IG]
    ],

    // [FB] lists a SEPARATE WhatsApp number from the phone line. Do not assume
    // the main line takes WhatsApp — it is not advertised as doing so.
    whatsapp: '201503220900',              // [FB] WhatsApp +20 15 03220900
    whatsapp_display: '0150 322 0900',

    email: 'daraksales2017@gmail.com',     // [FB] public "Email address"
    working_hours_ar: 'السبت – الخميس، 10 ص – 9 م',   // NOT PUBLISHED ANYWHERE — ask the office
    working_hours_en: 'Sat – Thu, 10:00 – 21:00'      // NOT PUBLISHED ANYWHERE — ask the office
  },

  /* --- Offices -----------------------------------------------------------
     Two different addresses are published, each on a different profile. They
     are not a contradiction: they are two offices. Confirm with the company
     which one walk-in clients should be sent to before launch.
  ----------------------------------------------------------------------- */
  offices: [
    {
      name_ar: 'مكتب إيست هاب',
      name_en: 'East Hub Office',
      // [FB] "East Hub – Building 16 – Office S11 – 2nd Floor – Above National Bank, 19511"
      address_ar: 'إيست هاب، مبنى 16، مكتب S11، الدور الثاني، أعلى البنك الأهلي، مدينتي، القاهرة',
      address_en: 'East Hub, Building 16, Office S11, 2nd Floor, above the National Bank, Madinaty, Cairo',
      postcode: '19511',       // [FB]
      maps: 'https://maps.google.com/?q=East+Hub+Madinaty+Cairo'
    },
    {
      name_ar: 'مكتب الكرافت زون',
      name_en: 'Craft Zone Office',
      // [PF] "Office B1, Building B1, Madinaty, Craft Zone, Cairo"
      address_ar: 'مكتب B1، مبنى B1، الكرافت زون، مدينتي، القاهرة',
      address_en: 'Office B1, Building B1, Craft Zone, Madinaty, Cairo',
      maps: 'https://maps.google.com/?q=Craft+Zone+Madinaty+Cairo'
    }
  ],

  /* --- Social ------------------------------------------------------------ */
  // Leave a value empty ('') to hide that icon.
  social: {
    facebook:  'https://www.facebook.com/VillamadinatyDarak',   // [FB] 10K followers
    instagram: 'https://www.instagram.com/darak_madinaty/',     // [IG] 1,204 posts
    youtube:   'https://www.youtube.com/@Darak.Madinaty',       // [FB] listed link
    tiktok:    'https://www.tiktok.com/@darak.madinaty',        // [FB] listed link
    linkedin:  ''                                               // none published
  },

  /* --- Your own photographs ----------------------------------------------
     Every photograph on the site is one of Darak's own listing photographs,
     picked automatically by tools/build-data.py from the catalogue. That is
     fine for most slots, but some of them want a specific picture: the first
     gate of Madinaty, the office, the team.

     To use your own, put the file in assets/img/ and name it here. Nothing
     else changes -- no code to edit, no build to re-run. If the file is not
     there, or the name is misspelt, the automatic photograph stays, so a
     mistake here can never leave a broken image on the site.

     The slots, and where each one appears:
       hero      the big photograph at the top of the homepage
       why       the band beside "لماذا دارك" / "Why Darak" on the homepage
       about     the top of about.html
       contact   the top of contact.html
       sell      the band on the "list your unit" page
       browse    the top of properties.html
       owners    the top of owners.html
       services  the services band
       lost      the 404 page

     Give both languages. The alt text is what a blind visitor hears and what
     Google reads, so describe the picture, do not advertise in it.
  ----------------------------------------------------------------------- */
  own_photos: {
    why: {
      src: 'assets/img/madinaty-gate.webp',
      /* This slot is 4:3 beside the text on a wide screen and 16:10 once
         the two columns stack, and the photograph is 3:2 -- so the narrow
         case crops top and bottom, and centred would take the flag off.
         Pull the crop upwards: the road and the cars along the bottom are
         what nobody came to look at. Any CSS object-position works here;
         it is ignored in the directions where nothing is being cropped. */
      position: '50% 24%',
      alt_ar: 'البوابة الأولى لمدينتي وعلم مصر فوقها، والقناة والأقواس إلى جانبها',
      alt_en: 'The first gate of Madinaty, the Egyptian flag above it, the canal and the arcade alongside'
    }
  },

  /* --- Stats shown on the homepage ---------------------------------------
     Four numbers that each mean exactly one thing. Do not add a second
     "22" or a second count of years — overlapping figures read as padding.
  ----------------------------------------------------------------------- */
  stats: [
    // 'auto_listings' is a sentinel: home.js replaces it with the number of
    // units actually in the catalogue. Everything else here is a fact with a
    // source, and this one is a fact the site can check for itself.
    { value: 'auto_listings', label_ar: 'وحدة معروضة الآن', label_en: 'Live listings' },
    { value: '2004', label_ar: 'بداية الشركة',       label_en: 'Established' },            // [FB] 19 March 2004
    { value: '22',   label_ar: 'مستشار عقاري',       label_en: 'Property consultants' },   // [PF] "our dedicated team of 22 real estate professionals"
    { value: '5',    label_ar: 'مجتمعات نغطيها',     label_en: 'Communities covered' }     // [IG] Madinaty, Rehab, Noor, South Med, Celia
  ],

  /* --- The shared database ----------------------------------------------
     THE TWO VALUES THAT TURN THIS SITE INTO ONE THE WHOLE OFFICE SHARES.

     Empty, everything still works, and everything stays inside whichever
     browser it happened in: an owner's request lives on the owner's phone,
     your approval lives on your laptop, and the two never meet. Filled in,
     requests arrive in a queue every member of staff sees, approvals reach
     the owner, and the two of you can talk about a flat in one thread.

       url       Supabase → Settings → API → Project URL
       anon_key  the same page → Project API keys → `anon` `public`

     THE ANON KEY IS MEANT TO BE PUBLIC. Every visitor downloads it, and the
     policies in supabase/schema.sql let it do exactly one thing: hand in a
     request or an enquiry. It cannot read a single row back.

     NEVER PUT THE service_role KEY HERE, or anywhere else the browser can
     reach. It ignores every one of those policies. If it ever lands in this
     file, rotate it in Supabase immediately -- the repository is public and
     git remembers.

     Setup is README § 5c, and it is four steps.
  ----------------------------------------------------------------------- */
  cloud: {
    url: 'https://uvuvbrxqrljnqazlaqxp.supabase.co',
    // The PUBLISHABLE key. It is meant to sit in a browser -- it can only do
    // what the policies in supabase/schema.sql allow, which is to hand Darak
    // a request or an enquiry and nothing else. It cannot read anybody back
    // out. The key beginning `sb_secret_` is the opposite of this one: it
    // ignores every policy, and it must never appear in any file here.
    anon_key: 'sb_publishable_d5k_5EPDr9IM810XwzuRvA_fRidJjfC'
  },

  /* --- Lead capture ------------------------------------------------------
     Where enquiry forms send their data. Until a cloud backend is connected,
     mode 'local' saves every lead in the browser (localStorage) and offers to
     open WhatsApp with the message pre-filled, so no enquiry is ever lost.

     When `cloud` above is filled in, forms go there as well as here, and
     this setting is only about the extra places a copy is sent.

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
    whatsapp_float: true,        // floating WhatsApp button

    /* The passcode on staff.html.

       Set it with:  python tools/set-passcode.py
       The passcode itself is never stored here -- only PBKDF2-HMAC-SHA256
       of it, with the random salt below and 250000 iterations. See the
       header of tools/set-passcode.py for why it is not a plain hash, and
       the header of assets/js/account.js for what this gate is and is not.
       It keeps a passer-by out of a tool that would only confuse them. What
       actually stops an outsider publishing a listing is push access to the
       repository. */
    staff_passcode: {
      salt: '45db740f99dd2ad487523e6d0a30f420',
      iterations: 250000,
      hash: '5f9673d792f16fc1e4ef36a02bf978ce416137abaceee57704e384452506037f'
    }
  }
};
