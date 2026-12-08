/* =============================================================================
   OWNERS.HTML — the owner's own area
   =============================================================================
   Read the header of account.js first. In short: an owner's units are kept
   in this browser, on this device. There is no account on a server, because
   this site has no server. Signing in filters records this browser already
   holds; it sends nothing and fetches nothing.

   That is a real limitation and the page says so in plain words rather than
   letting an owner discover it when they open the site on a different phone
   and find it empty.
   ========================================================================== */
(function () {
  'use strict';

  const $ = (sel, root) => (root || document).querySelector(sel);
  const A = window.DARAK_ACCOUNT;

  const gate = $('#owner-gate');
  const page = $('#owner-page');

  function ar() { return I18N.lang === 'ar'; }

  /* ----------------------------------------------------------------------
     One submitted unit, as a card.
     ------------------------------------------------------------------- */
  function unitCard(u) {
    const when = new Date(u.at);
    const dateText = isNaN(when) ? '' : I18N.date(u.at);
    const photos = u.photos
      ? (ar() ? ('الصور المرفقة: ' + I18N.num(u.photos))
              : (u.photos + ' photo' + (u.photos === 1 ? '' : 's') + ' attached'))
      : (ar() ? 'بدون صور' : 'no photographs');

    /* The stage, not the delivery. An owner needs to know whether their flat
       is actually on the site, and "we got your message" is not that.
       account.js keeps the stage; only Darak can move it past 'sent'. */
    const stage = A.stageOf(u);
    const badge =
      '<span class="badge badge--stage badge--' + stage + '">' +
        DARAK.esc(DARAK.stageLabel(stage)) + '</span>';

    const decided = u.decided_at && !isNaN(new Date(u.decided_at))
      ? I18N.date(u.decided_at) : '';

    return '' +
      '<article class="myunit myunit--' + stage + '">' +
        '<div class="myunit__head">' +
          '<span class="myunit__ref">' + DARAK.esc(u.ref) + '</span>' +
          badge +
        '</div>' +
        (u.summary ? '<p class="myunit__sum">' + DARAK.esc(u.summary) + '</p>' : '') +
        '<p class="myunit__stage">' + DARAK.esc(DARAK.stageNote(stage)) + '</p>' +
        /* Whatever Darak wrote when they decided. For a declined request this
           is the whole point of the card. */
        (u.note
          ? '<p class="myunit__why"><b>' +
              (ar() ? 'من دارك' : 'From Darak') + ':</b> ' +
              DARAK.esc(u.note) + '</p>'
          : '') +
        '<div class="myunit__meta">' +
          (dateText ? '<span>' + DARAK.icon('calendar') +
            (ar() ? 'أُرسِل ' : 'sent ') + dateText + '</span>' : '') +
          (decided ? '<span>' + DARAK.icon('check') +
            (ar() ? 'تمّت المراجعة ' : 'reviewed ') + decided + '</span>' : '') +
          '<span>' + DARAK.icon('camera') + photos + '</span>' +
        '</div>' +
        '<div class="myunit__acts">' +
          '<a class="btn btn--sm btn--wa" target="_blank" rel="noopener" href="' +
            DARAK.waLink(waText(u)) + '">' + DARAK.icon('whatsapp') +
            (ar() ? 'اسأل عن هذا الطلب' : 'Ask about this one') + '</a>' +
        '</div>' +
      '</article>';
  }

  function waText(u) {
    return ar()
      ? ('مرحباً، بخصوص طلب إدراج وحدتي، الكود ' + u.ref + '.')
      : ('Hello, about my request to list a unit, reference ' + u.ref + '.');
  }

  function empty() {
    return '' +
      '<div class="empty">' + DARAK.icon('file') +
        '<h3>' + (ar() ? 'لا توجد وحدات على هذا الجهاز' : 'No units on this device') + '</h3>' +
        '<p>' + (ar()
          ? 'إن كنت أدرجت وحدة من هاتف آخر فهي لدينا — هذه الصفحة تقرأ من هذا المتصفّح فقط. تواصل معنا وسنفتح ملفك.'
          : 'If you listed a unit from another phone we still have it — this page only reads from this browser. Message us and we will pull your file up.') + '</p>' +
        '<div class="u-flex" style="justify-content:center">' +
          '<a class="btn" href="add-property.html">' + (ar() ? 'أدرج وحدة' : 'List a unit') + '</a>' +
          '<a class="btn btn--wa" target="_blank" rel="noopener" href="' + DARAK.waLink(
            ar() ? 'مرحباً، لديّ وحدة مدرجة معكم وأريد متابعتها.'
                 : 'Hello, I have a unit listed with you and would like to follow it up.') + '">' +
            DARAK.icon('whatsapp') + (ar() ? 'واتساب' : 'WhatsApp') + '</a>' +
        '</div>' +
      '</div>';
  }

  /* ----------------------------------------------------------------------
     Draw whichever half of the page applies.
     ------------------------------------------------------------------- */
  function draw() {
    const signedIn = A.require(A.OWNER, gate, page);
    if (!signedIn) {
      DARAK.hydrateIcons();
      return;
    }

    const me = A.who() || {};
    $('#owner-name').textContent = me.name || (ar() ? 'أهلاً بك' : 'Welcome back');
    $('#owner-phone').textContent = me.display || '';

    const mine = A.unitsFor(me.phone || '');
    $('#owner-units').innerHTML = mine.length
      ? '<div class="myunits">' + mine.map(unitCard).join('') + '</div>'
      : empty();

    const wa = $('#owner-wa');
    if (wa) {
      wa.href = DARAK.waLink(mine.length
        ? waText(mine[0])
        : (ar() ? 'مرحباً، أريد التحدث بخصوص وحدتي.'
                : 'Hello, I would like to talk about my unit.'));
    }

    DARAK.hydrateIcons();
    if (window.DARAK_PHOTOS) DARAK_PHOTOS.mountAll(page);
    wirePhotoSend();
  }

  /* ----------------------------------------------------------------------
     The photo hand-off. The picker shrinks what it is given; this puts the
     files on the share sheet so they land in WhatsApp as photographs rather
     than as a link nobody can open.
     ------------------------------------------------------------------- */
  function wirePhotoSend() {
    const box = $('[data-send-shots]', page);
    const host = $('[data-photo-picker]', page);
    if (!box || !host || !window.DARAK_PHOTOS) return;

    /* mount() hangs the picker's api off the element it mounted on, which
       is how leads.js finds it too. */
    const pick = host.__darakPicker;
    if (!pick) return;

    function paint() {
      const n = pick.count();
      box.hidden = !n;
      if (!n) return;
      box.innerHTML =
        '<button class="btn btn--wa" type="button" data-send>' +
          DARAK.icon('whatsapp') +
          (ar() ? ('أرسل الصور (' + I18N.num(n) + ')') : ('Send ' + n + ' photo' + (n === 1 ? '' : 's'))) +
        '</button>' +
        '<button class="btn btn--ghost" type="button" data-save>' +
          DARAK.icon('share') +
          (ar() ? ('احفظ الصور (' + I18N.num(n) + ')') : ('Save ' + n + ' photo' + (n === 1 ? '' : 's'))) +
        '</button>';
      DARAK.hydrateIcons();

      const me = A.who() || {};
      const mine = A.unitsFor(me.phone || '');
      const ref = mine.length ? mine[0].ref : '';

      box.querySelector('[data-send]').addEventListener('click', function () {
        const files = pick.asFiles();
        DARAK_PHOTOS.share(files,
          ar() ? 'صور الوحدة' : 'Unit photographs',
          ar() ? ('صور إضافية لوحدتي' + (ref ? (' — الكود ' + ref) : '') + '.')
               : ('More photographs of my unit' + (ref ? (' — reference ' + ref) : '') + '.'));
      });
      box.querySelector('[data-save]').addEventListener('click', function () {
        DARAK_PHOTOS.save(pick.asFiles());
      });
    }

    pick.onchange(paint);
    paint();
  }

  /* ----------------------------------------------------------------------
     Wiring
     ------------------------------------------------------------------- */
  function fail(form, message) {
    const err = form.querySelector('[data-err]');
    if (!err) return;
    err.textContent = message;
    err.hidden = false;
  }

  DARAK.boot(function () {
    const form = $('#owner-signin');

    if (!A.available()) {
      /* Private browsing, or storage switched off. Saying "sign in" to
         someone whose browser cannot remember anything is a trap. */
      gate.insertAdjacentHTML('afterbegin',
        '<div class="note note--warn"><strong>' +
        (ar() ? 'هذا المتصفّح لا يحفظ شيئاً' : 'This browser is not storing anything') +
        '</strong><p>' + (ar()
          ? 'التصفّح الخاص أو إيقاف التخزين يمنع هذه الصفحة من تذكّر وحداتك. تواصل معنا على واتساب وسنتابع معك مباشرة.'
          : 'Private browsing, or storage switched off, stops this page remembering your units. Message us on WhatsApp instead and we will follow it up directly.') +
        '</p></div>');
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      const phone = form.phone.value;
      const res = A.signInOwner(phone, form.name.value);
      if (!res.ok) {
        fail(form, ar() ? 'أدخل رقم موبايل صحيح.' : 'Enter a valid mobile number.');
        return;
      }
      const err = form.querySelector('[data-err]');
      if (err) err.hidden = true;
      draw();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    $('#owner-out').addEventListener('click', function () {
      A.signOut();
      draw();
    });

    $('#owner-forget').addEventListener('click', function () {
      const sure = window.confirm(ar()
        ? 'سيُمسح سجل طلباتك من هذا الجهاز. الطلبات التي وصلتنا تبقى لدينا. متابعة؟'
        : 'This erases your record of these units from this device. We still have them. Continue?');
      if (!sure) return;
      A.forgetUnits();
      A.signOut();
      draw();
      DARAK.toast(ar() ? 'تم المسح من هذا الجهاز.' : 'Erased from this device.');
    });

    draw();
    document.addEventListener('darak:lang', draw);
  });
})();
