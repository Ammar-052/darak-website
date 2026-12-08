/* =============================================================================
   DARAK — YOUR OWN LISTINGS AND OFFERS
   =============================================================================
   This is the hand-written half of the catalogue. assets/js/data.js is
   GENERATED from the Property Finder export and is overwritten every time
   tools/build-data.py runs — anything you write there is lost. Nothing
   overwrites this file.

   Use admin.html to edit it with a form and a photo picker; it hands you back
   a finished copy of this file to save over this one. Editing it by hand is
   fine too — it is ordinary JavaScript.

   TWO THINGS LIVE HERE
   --------------------
   properties[]  Whole listings you are adding yourself. Same shape as the
                 generated ones. These sort ahead of the imported stock.

   overrides{}   Changes laid field-by-field over an imported listing, keyed
                 by its code. Use this to put an offer on a unit, feature it,
                 add photos, or correct a detail — without copying the whole
                 record. Anything you do not mention is left as imported.

   PHOTOS
   ------
   An entry in imgs[] is either
     • a bare Property Finder uuid  — only on imported listings, and
     • anything containing "/" or ":" is used as a plain image src:
         'assets/img/uploads/villa-b6-1.jpg'   a file in this repo
         'https://…/photo.jpg'                 any public URL
         'data:image/jpeg;base64,…'            pasted straight in by admin.html
   The first photo in the list is the one the card shows.

   OFFERS
   ------
   offer_ar / offer_en is one short line shown in gold on the card and at the
   top of the unit page. Write what the office will actually do:
       offer_ar: 'خصم 200,000 ج.م للدفع كاش',
       offer_en: '200,000 EGP off for a cash purchase'
   Leave both out and no offer shows. Never write an offer here that has not
   been agreed — it is a public promise.
   ========================================================================= */

window.DARAK_EXTRAS = {

  /* ---------------------------------------------------------------------
     Listings you added yourself. Delete this example block when you add a
     real one; it is commented out so nothing fake can reach the site.
     ------------------------------------------------------------------ */
  properties: [
    // {
    //   code: 90001,                      // any number not already in use
    //   purpose: 'sale_cash',             // sale_cash | sale_installment |
    //                                     // rent_newlaw | rent_furnished
    //   type: 'villa',                    // see types[] in data.js
    //   city: 'madinaty',
    //   phase: 'B6',                      // Madinaty area, optional
    //   area: 320, beds: 4, baths: 4, floor: '0',
    //   finishing: 'ultra',
    //   price: 24500000,                  // rent -> rent: { monthly: 45000 }
    //                                     // instalments -> installment: { total, down, monthly, years }
    //   availability: 'now',
    //   featured: true,
    //   added: '2026-12-08',
    //   amenities: ['garden', 'pool', 'club', 'parking'],
    //   offer_ar: 'خصم 200,000 ج.م للدفع كاش',
    //   offer_en: '200,000 EGP off for a cash purchase',
    //   title_ar: 'فيلا 320 م² في المجموعة السادسة',
    //   title_en: '320 m² villa in Group B6',
    //   desc_ar: 'الوصف بالعربية…',
    //   desc_en: 'Description in English…',
    //   imgs: ['assets/img/uploads/villa-b6-1.jpg',
    //          'assets/img/uploads/villa-b6-2.jpg']
    // }
  ],

  /* ---------------------------------------------------------------------
     Changes to listings that came from Property Finder, keyed by code.
     ------------------------------------------------------------------ */
  overrides: {
    // '83983677': {
    //   offer_ar: 'خصم 200,000 ج.م للدفع كاش',
    //   offer_en: '200,000 EGP off for a cash purchase',
    //   featured: true
    // }
  }
};
