/* =============================================================================
   STAFF.HTML — the door to the listing tool
   =============================================================================
   Read the header of account.js. The passcode keeps a passer-by out of a form
   that would only confuse them. It is not security: this is a static site, so
   every line of its code reaches every visitor. What actually stops an
   outsider publishing a listing is push access to the repository.

   The page is worth more than the gate. It shows the catalogue as it stands
   and, in particular, the listings whose price the build refused to publish —
   because those are a job for a person, and a number nobody chases stays
   wrong for ever.
   ========================================================================== */
(function () {
  'use strict';

  const $ = (sel, root) => (root || document).querySelector(sel);
  const A = window.DARAK_ACCOUNT;

  const gate = $('#staff-gate');
  const page = $('#staff-page');

  function ar() { return I18N.lang === 'ar'; }

  /* ----------------------------------------------------------------------
     What is in the catalogue right now, counted from the data the page has
     loaded rather than from a number typed into the HTML — a number typed
     into the HTML is wrong the day after it is typed.
     ------------------------------------------------------------------- */
  function stats() {
    const D = DARAK.data();
    const props = D.properties || [];
    const byPurpose = {};
    let photos = 0, withPrice = 0, added = 0;

    props.forEach(p => {
      byPurpose[p.purpose] = (byPurpose[p.purpose] || 0) + 1;
      photos += DARAK.photoTotal(p);
      if (DARAK.priceOf(p) !== null) withPrice++;
      if (p.added_by_hand || p._extra) added++;
    });

    const tiles = [
      [ar() ? 'وحدة منشورة' : 'Units published', I18N.num(props.length)],
      [ar() ? 'صورة' : 'Photographs', I18N.num(photos)],
      [ar() ? 'بسعر معلن' : 'With a published price', I18N.num(withPrice)],
      /* Not the same as the guard's queue below. A unit can be missing a
         headline price without the guard touching it -- an instalment
         listing whose advert gives a down payment and no total is one. */
      [ar() ? 'بلا سعر رئيسي' : 'Without a headline price', I18N.num(props.length - withPrice)]
    ];

    (D.purposes || []).forEach(pr => {
      tiles.push([DARAK.label(D.purposes, pr.id), I18N.num(byPurpose[pr.id] || 0)]);
    });

    return tiles.map(t =>
      '<div class="stat"><b>' + t[1] + '</b><span>' + DARAK.esc(t[0]) + '</span></div>').join('');
  }

  /* ----------------------------------------------------------------------
     The listings the price guard silenced. tools/build-data.py sets ask:true
     on anything it could not believe; this is the queue of them.
     ------------------------------------------------------------------- */
  function askList() {
    const held = (DARAK.data().properties || []).filter(p => p.ask);
    if (!held.length) {
      return '<p class="u-muted">' +
        (ar() ? 'لا شيء محجوب الآن — كل سعر منشور اجتاز الفحص.'
              : 'Nothing is being withheld — every published price passed the check.') +
        '</p>';
    }
    return '<div class="askgrid">' + held.map(p =>
      '<article class="askrow">' +
        '<a class="askrow__t" href="' + DARAK.propertyUrl(p.code) + '">' +
          DARAK.esc(DARAK.unitTitle(p)) + '</a>' +
        '<div class="askrow__m">' +
          '<span>' + I18N.t('code') + ' ' + p.code + '</span>' +
          '<span>' + DARAK.esc(DARAK.label(DARAK.data().purposes, p.purpose)) + '</span>' +
          (p.agent ? '<span>' + DARAK.esc(p.agent) + '</span>' : '') +
        '</div>' +
        '<p class="askrow__w">' + (ar()
          ? 'السعر المستورد لهذه الوحدة لم يجتز فحص السعر في tools/build-data.py. راجعه مع المسؤول، ثم صحّحه في PRICE_FIXES أو PRICE_UNKNOWN وأعد تشغيل المولّد.'
          : 'The imported price for this unit did not pass the check in tools/build-data.py. Confirm it with the agent, then record it in PRICE_FIXES or PRICE_UNKNOWN and re-run the generator.') + '</p>' +
      '</article>').join('') + '</div>';
  }

  /* ===================== THE APPROVAL STEP =============================

     An owner filling in add-property.html has made an APPLICATION. It is
     their own account of their own flat: the area, the price they hope for,
     whether it is really theirs to sell. None of that is checked by
     anything. It is not a listing and the site must not call it one.

     This is where somebody at Darak looks at it and decides. Approving
     records that a person took responsibility for the claim; it does not
     put anything on the site. Publishing is still admin.html followed by a
     commit, which needs push access to the repository -- a real credential,
     unlike the passcode that opened this page.

     WHAT THIS QUEUE CAN AND CANNOT SEE
     Requests reach Darak over WhatsApp, and this page has no inbox. It
     lists what was submitted IN THIS BROWSER, so it is one person's
     worklist, not a shared queue. The page says that rather than letting
     somebody assume an empty list means nothing is waiting.
     ================================================================== */
  function queueCard(u) {
    const stage = A.stageOf(u);
    const when = u.at && !isNaN(new Date(u.at)) ? I18N.date(u.at) : '';
    const decided = u.decided_at && !isNaN(new Date(u.decided_at)) ? I18N.date(u.decided_at) : '';
    const open = stage === 'draft' || stage === 'sent' || stage === 'checking';

    return '' +
      '<article class="qrow qrow--' + stage + '" data-ref="' + DARAK.esc(u.ref) + '">' +
        '<div class="qrow__head">' +
          '<span class="qrow__ref">' + DARAK.esc(u.ref) + '</span>' +
          '<span class="badge badge--stage badge--' + stage + '">' +
            DARAK.esc(DARAK.stageLabel(stage)) + '</span>' +
        '</div>' +
        '<p class="qrow__sum">' + DARAK.esc(u.summary || (ar() ? 'بلا وصف' : 'no description')) + '</p>' +
        '<div class="qrow__m">' +
          (u.name ? '<span>' + DARAK.icon('user') + DARAK.esc(u.name) + '</span>' : '') +
          (when ? '<span>' + DARAK.icon('calendar') + when + '</span>' : '') +
          '<span>' + DARAK.icon('camera') + I18N.num(u.photos || 0) + '</span>' +
        '</div>' +
        (u.note ? '<p class="qrow__note">' + DARAK.esc(u.note) + '</p>' : '') +
        (decided ? '<p class="qrow__by u-small u-muted">' +
            (ar() ? 'روجع ' : 'reviewed ') + decided + '</p>' : '') +
        (open
          ? '<div class="qrow__acts">' +
              (stage !== 'checking'
                ? '<button class="btn btn--sm btn--ghost" type="button" data-stage="checking">' +
                    (ar() ? 'بدأت المراجعة' : 'Start checking') + '</button>'
                : '') +
              '<button class="btn btn--sm" type="button" data-stage="listed">' +
                (ar() ? 'وافقت — معروضة' : 'Approve — it is live') + '</button>' +
              '<button class="btn btn--sm btn--bad" type="button" data-stage="declined">' +
                (ar() ? 'ارفض' : 'Decline') + '</button>' +
            '</div>' +
            '<label class="field qrow__why">' +
              '<span>' + (ar() ? 'سبب أو ملاحظة للمالك' : 'Reason or note for the owner') + '</span>' +
              '<input class="input" type="text" data-note value="' + DARAK.esc(u.note || '') + '" ' +
                'placeholder="' + (ar() ? 'مثلاً: السعر أعلى من السوق بكثير' : 'e.g. the price is far above the market') + '">' +
            '</label>'
          : '<div class="qrow__acts">' +
              '<button class="btn btn--sm btn--ghost" type="button" data-stage="checking">' +
                (ar() ? 'أعد فتح المراجعة' : 'Reopen') + '</button>' +
            '</div>') +
      '</article>';
  }

  function queueList() {
    const all = A.allUnits();
    const note = '<p class="u-muted u-small qnote">' + (ar()
      ? 'هذه القائمة تقرأ من هذا المتصفّح فقط. الطلبات تصل على واتساب، ولا يوجد صندوق مشترك حتى يُوصَل خادم. قائمة فارغة لا تعني أن لا أحد ينتظر.'
      : 'This list reads from this browser only. Requests arrive over WhatsApp and there is no shared inbox until a backend is connected — an empty list does not mean nobody is waiting.') + '</p>';

    if (!all.length) {
      return note + '<p class="u-muted">' + (ar()
        ? 'لا توجد طلبات محفوظة على هذا الجهاز.'
        : 'No requests are stored on this device.') + '</p>';
    }
    /* Waiting first: a decided request is history, an undecided one is work. */
    const order = { sent: 0, checking: 1, draft: 2, listed: 3, declined: 4 };
    const sorted = all.slice().sort((a, b) =>
      (order[A.stageOf(a)] - order[A.stageOf(b)]) || (b.at || '').localeCompare(a.at || ''));
    return note + '<div class="qgrid">' + sorted.map(queueCard).join('') + '</div>';
  }

  /* One listener for the whole queue: the cards are redrawn constantly and
     per-button listeners would leak with them. */
  function wireQueue() {
    const host = $('#staff-queue');
    if (!host || host.__wired) return;
    host.__wired = true;
    host.addEventListener('click', function (e) {
      const btn = e.target.closest('[data-stage]');
      if (!btn) return;
      const card = btn.closest('[data-ref]');
      if (!card) return;
      const input = card.querySelector('[data-note]');
      const stage = btn.getAttribute('data-stage');
      const note = input ? input.value.trim() : '';
      if (stage === 'declined' && !note) {
        if (input) { input.focus(); input.classList.add('is-bad'); }
        DARAK.toast(ar() ? 'اكتب السبب قبل الرفض.'
                         : 'Write the reason before declining.');
        return;
      }
      const rec = A.setStage(card.getAttribute('data-ref'), stage, note);
      if (!rec) {
        DARAK.toast(ar() ? 'تعذّر تسجيل القرار.' : 'That decision could not be recorded.');
        return;
      }
      DARAK.toast(DARAK.stageLabel(stage) + ' · ' + rec.ref);
      draw();
    });
  }

  function draw() {
    const signedIn = A.require(A.STAFF, gate, page);
    if (signedIn) {
      $('#staff-stats').innerHTML = stats();
      $('#staff-ask').innerHTML = askList();
      $('#staff-queue').innerHTML = queueList();
      wireQueue();
    }
    DARAK.hydrateIcons();
  }

  function fail(form, message) {
    const err = form.querySelector('[data-err]');
    if (!err) return;
    err.textContent = message;
    err.hidden = false;
  }

  DARAK.boot(function () {
    const form = $('#staff-signin');

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      const res = await A.signInStaff(form.pass.value);
      if (res.ok) {
        form.reset();
        const err = form.querySelector('[data-err]');
        if (err) err.hidden = true;
        draw();
        return;
      }
      if (res.why === 'unset') {
        fail(form, ar()
          ? 'لم يُضبط رمز الفريق بعد — اضبط staff_passcode_sha256 في assets/js/config.js.'
          : 'No staff passcode is set — set staff_passcode_sha256 in assets/js/config.js.');
      } else if (res.why === 'nocrypto') {
        /* crypto.subtle is only available over https (and on localhost).
           Opening the file with file:// gives no SubtleCrypto at all, and
           "wrong passcode" would be a misleading thing to say. */
        fail(form, ar()
          ? 'المتصفّح لا يتيح التحقق هنا. افتح الصفحة عبر https أو من خادم محلي، لا بفتح الملف مباشرة.'
          : 'The browser will not do the check here. Open the page over https or from a local server, not by opening the file directly.');
      } else {
        fail(form, ar() ? 'رمز غير صحيح.' : 'That passcode is not right.');
      }
    });

    $('#staff-out').addEventListener('click', function () {
      A.signOut();
      draw();
    });

    draw();
    document.addEventListener('darak:lang', draw);
  });
})();
