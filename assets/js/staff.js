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
      '<article class="qrow qrow--' + stage + '" data-ref="' + DARAK.esc(u.ref) + '"' +
        (u.cloud ? ' data-id="' + Number(u.id) + '"' : '') + '>' +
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
              (stage === 'listed'
                ? '<button class="btn btn--sm btn--gold" type="button" data-publish>' +
                    (ar() ? 'افتح في أداة النشر' : 'Open in the publisher') + '</button>'
                : '') +
              '<button class="btn btn--sm btn--ghost" type="button" data-stage="checking">' +
                (ar() ? 'أعد فتح المراجعة' : 'Reopen') + '</button>' +
            '</div>' +
            (stage === 'listed'
              ? '<p class="qrow__by u-small u-muted">' + (ar()
                  ? 'الموافقة قرار، وليست نشراً. الوحدة تظهر على الموقع بعد النشر ورفع الملف.'
                  : 'Approving is a decision, not a publication. The unit appears on the site after it is published and the file is committed.') + '</p>'
              : '')) +
        /* THE CONVERSATION.

           Approving or declining a flat you have not asked a question
           about is guessing. This is where "is the 140 m2 built or net?"
           gets asked, against the request it is about, in a thread the
           owner sees on their own page.

           Only for a request that lives in the database: a local record
           has no second party to talk to. Closed by default, and the
           messages are fetched when it is opened. */
        (u.cloud
          ? '<details class="qrow__talk">' +
              '<summary>' + DARAK.icon('chat') +
                (ar() ? 'المحادثة مع المالك' : 'Talk to the owner') +
              '</summary>' +
              '<div data-thread-for="' + Number(u.id) + '"></div>' +
            '</details>'
          : '') +
      '</article>';
  }

  /* ===================== APPROVED -> THE PUBLISHER ====================

     The decision and the listing were two unconnected acts: somebody
     approved a request here and then retyped the flat into admin.html out
     of the owner's message. Retyping is where a 140 m2 becomes 410.

     The owner's own figures travel across; the owner's name and phone do
     not. Those belong to the request, not to the advert, and a tool that
     pastes a mobile number into a page about to be published only has to
     be unnoticed once.

     Everything carried is still the OWNER's claim. The publisher opens it
     as a draft for a person to check, which is the entire point of the
     approval step existing at all.
  ================================================================== */
  const HANDOFF = 'darak.admin.handoff';

  function leadFor(ref) {
    if (!window.DARAK_LEADS) return null;
    const all = DARAK_LEADS.list() || [];
    for (let i = 0; i < all.length; i++) {
      if (all[i] && all[i].unit_ref === ref) return all[i];
    }
    return null;
  }

  function num(v) {
    const n = Number(v);
    return isFinite(n) && n > 0 ? String(n) : '';
  }

  /** The owner's figures, in the shape admin.js keeps a draft in. */
  function draftFrom(lead, rec) {
    const rent = String(lead.purpose || '').indexOf('rent') === 0;
    return {
      ref: rec.ref,
      owner_name: rec.name || lead.name || '',
      fields: {
        purpose: lead.purpose || 'sale_cash',
        type: lead.type || 'apartment',
        city: lead.city || 'madinaty',
        phase: lead.phase || '',
        area: num(lead.area),
        beds: num(lead.beds),
        baths: num(lead.baths),
        floor: lead.floor || '',
        finishing: lead.finishing || '',
        /* One figure, two meanings. The owner's form calls it "budget"
           whatever they are offering; which box it belongs in here depends
           on whether they are selling or letting. */
        price: rent ? '' : num(lead.budget),
        rent_monthly: rent ? num(lead.budget) : '',
        inst_down: num(lead.paid_to_developer),
        inst_monthly: num(lead.monthly_instalment),
        inst_years: num(lead.years_left),
        /* The owner's own words, kept as a starting point and marked as
           theirs. Nobody should publish this sentence unedited, and the
           line above it says so in the tool. */
        desc_ar: lead.message || ''
      }
    };
  }

  function handOff(ref) {
    const all = A.allUnits();
    const rec = all.filter(u => u.ref === ref)[0];
    if (!rec) return false;
    if (A.stageOf(rec) !== 'listed') return false;      // approved only
    const lead = leadFor(ref);
    if (!lead) return 'nolead';
    try {
      localStorage.setItem(HANDOFF, JSON.stringify(draftFrom(lead, rec)));
    } catch (e) { return false; }
    return true;
  }

  /* ===================== THE QUEUE, SHARED =============================

     This page's honest complaint, until now, was that it read one
     browser. A consultant opened it, saw nothing, and concluded nobody
     was waiting -- while a request sat in an owner's phone.

     With supabase/schema.sql run and the two values in config.js filled
     in, the same queue reads a table every member of staff sees, a
     decision made here reaches the owner's own page, and there is a
     thread against each request to ask the questions that decide it.

     Without them everything below falls back to the local list, and the
     note at the top of the queue says which of the two you are looking
     at. It has always said so and it still does: a tool that overstates
     what it knows is worse than one that knows less.
  ================================================================== */
  const C = window.DARAK_CLOUD;

  function cloudOn() { return !!(C && C.on()); }

  /* Filled by pull(); null means "not fetched yet", [] means "fetched, and
     there is genuinely nothing waiting" -- a distinction worth keeping,
     because the two want different words on screen. */
  let cloudRows = null;
  let cloudErr = false;
  let pulling = false;

  /* A database row, in the shape the cards already understand. Keeping one
     renderer for both sources is what stops the shared queue and the local
     one drifting into two different pages that look alike. */
  function fromCloud(r) {
    return {
      id: r.id,
      ref: r.ref,
      summary: r.summary,
      name: r.name,
      phone: r.phone,
      at: r.created_at,
      photos: r.photos,
      note: r.note,
      stage: r.stage,
      decided_at: r.decided_at,
      decided_by: r.decided_by,
      assigned_to: r.assigned_to,
      cloud: true
    };
  }

  async function pull() {
    if (!cloudOn() || pulling) return;
    pulling = true;
    try {
      const rows = await C.requests(200);
      cloudRows = (rows || []).map(fromCloud);
      cloudErr = false;
    } catch (e) {
      /* Signed in to the page but not to the database, or the project is
         unreachable. Either way: say so, do not draw an empty queue that
         means "nothing is waiting". */
      console.warn('[Darak] the shared queue could not be read:', e);
      cloudErr = true;
    }
    pulling = false;
    draw();
  }

  /* The thread under one card. Mounted when the card is opened rather than
     with the list: twelve threads fetched to read one is twelve requests
     nobody asked for. */
  function wireThreads(host) {
    Array.prototype.forEach.call(host.querySelectorAll('[data-thread-for]'),
      function (box) {
        const det = box.closest('details');
        if (!det || det.__wired) return;
        det.__wired = true;
        det.addEventListener('toggle', function () {
          if (!det.open || box.__mounted) return;
          box.__mounted = true;
          const id = Number(box.getAttribute('data-thread-for'));
          DARAK_THREAD.mount(box, {
            me: 'staff',
            load: function () { return C.messagesFor(id); },
            post: function (body) { return C.say(id, body); }
          });
        });
      });
  }

  function queueList() {
    /* THE SHARED QUEUE, when there is one. */
    if (cloudOn()) {
      const head = '<p class="u-muted u-small qnote qnote--cloud">' + (ar()
        ? 'هذه القائمة تقرأ قاعدة البيانات المشتركة — يراها كل الفريق، وأي قرار هنا يظهر لصاحب الوحدة في صفحته.'
        : 'This list reads the shared database — the whole team sees it, and a decision here shows up on the owner\'s own page.') + '</p>';

      if (cloudErr) {
        return head + '<p class="u-muted">' + (ar()
          ? 'تعذّر قراءة القائمة. سجّل الخروج والدخول مرة أخرى، أو تحقّق من الاتصال. قائمة فارغة لم تكن ستعني أن لا أحد ينتظر.'
          : 'The list could not be read. Sign out and in again, or check the connection. An empty list would not have meant nobody is waiting.') +
          '</p><p><button class="btn btn--sm btn--ghost" type="button" data-requeue>' +
          (ar() ? 'أعد المحاولة' : 'Try again') + '</button></p>';
      }
      if (cloudRows === null) {
        return head + '<p class="u-muted">' + (ar() ? 'جارٍ التحميل…' : 'Loading…') + '</p>';
      }
      if (!cloudRows.length) {
        return head + '<p class="u-muted">' + (ar()
          ? 'لا توجد طلبات في الانتظار. هذه المرة تعني ذلك فعلاً.'
          : 'No requests are waiting. This time that genuinely means nobody is.') + '</p>';
      }
      const order = { sent: 0, checking: 1, draft: 2, listed: 3, declined: 4 };
      const sorted = cloudRows.slice().sort(function (a, b) {
        return (order[A.stageOf(a)] - order[A.stageOf(b)]) ||
               (b.at || '').localeCompare(a.at || '');
      });
      return head + '<p class="qnote__act"><button class="btn btn--sm btn--ghost" ' +
        'type="button" data-requeue>' + (ar() ? 'تحديث' : 'Refresh') + '</button></p>' +
        '<div class="qgrid">' + sorted.map(queueCard).join('') + '</div>';
    }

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

  /* ==================== WHAT BUYERS ASKED FOR =========================

     leads.js has been saving every enquiry since it was written and
     nothing ever showed one. A viewing request is the only message on this
     page with a deadline attached to it -- somebody is asking to come on
     Thursday -- so it belongs where the team looks, not only in a CSV
     nobody exports.

     Same limit as the queue above, and said as plainly: this is one
     browser's copy. Until a lead destination is connected in config.js,
     requests reach Darak over WhatsApp and this list is a convenience, not
     an inbox.
  ================================================================== */
  const FORM_NAMES = {
    'unit-enquiry':     { ar: 'سؤال عن وحدة',  en: 'About a unit' },
    'list-unit':        { ar: 'طلب إدراج',      en: 'Listing request' },
    'request-property': { ar: 'طلب بحث',        en: 'Looking for a unit' },
    'contact':          { ar: 'تواصل',          en: 'Contact' }
  };

  function leadName(f) {
    const n = FORM_NAMES[f];
    return n ? I18N.pick(n) : (f || (ar() ? 'طلب' : 'enquiry'));
  }

  function leadRow(l) {
    const when = l.received_at && !isNaN(new Date(l.received_at))
      ? I18N.date(l.received_at) : '';
    const visit = window.DARAK_LEADS && DARAK_LEADS.visitWhen
      ? DARAK_LEADS.visitWhen(l) : '';
    /* tel: so a phone dials it and a desktop hands it to whatever makes
       calls. Reading a number off a screen and typing it is where the
       digit gets dropped. */
    const phone = l.phone
      ? '<a href="tel:' + DARAK.esc(String(l.phone).replace(/[^\d+]/g, '')) + '">' +
          DARAK.esc(l.phone) + '</a>'
      : '';

    return '' +
      '<article class="lrow' + (visit ? ' lrow--visit' : '') + '">' +
        '<div class="lrow__head">' +
          '<span class="badge badge--stage">' + DARAK.esc(leadName(l.form)) + '</span>' +
          (when ? '<span class="u-small u-muted">' + when + '</span>' : '') +
        '</div>' +
        '<div class="lrow__who">' +
          (l.name ? '<b>' + DARAK.esc(l.name) + '</b>' : '') +
          (phone ? '<span>' + phone + '</span>' : '') +
          (l.property_code
            ? '<a href="' + DARAK.propertyUrl(l.property_code) + '">' +
                I18N.t('code') + ' ' + DARAK.esc(l.property_code) + '</a>'
            : '') +
        '</div>' +
        (visit
          ? '<p class="lrow__visit">' + DARAK.icon('calendar') +
              (ar() ? 'طلب معاينة: ' : 'Viewing requested: ') + DARAK.esc(visit) + '</p>'
          : '') +
        (l.message ? '<p class="lrow__msg">' + DARAK.esc(l.message) + '</p>' : '') +
      '</article>';
  }

  function leadsList() {
    const all = (window.DARAK_LEADS && DARAK_LEADS.list()) || [];
    if (!all.length) {
      return '<p class="u-muted">' + (ar()
        ? 'لا توجد طلبات محفوظة على هذا الجهاز.'
        : 'No enquiries are stored on this device.') + '</p>';
    }
    /* A viewing request has a date on it; everything else can wait. */
    const visits = all.filter(l => l && l.visit_date);
    const rest = all.filter(l => !l || !l.visit_date);
    return '<div class="lgrid">' + visits.concat(rest).slice(0, 60).map(leadRow).join('') +
      '</div>' +
      '<div class="qrow__acts u-mt1">' +
        '<button class="btn btn--sm btn--ghost" type="button" id="staff-csv">' +
          (ar() ? 'نزّلها كملف Excel' : 'Download them as a spreadsheet') + '</button>' +
      '</div>';
  }

  function wireLeads() {
    const btn = $('#staff-csv');
    if (btn) btn.addEventListener('click', function () { DARAK_LEADS.exportCsv(); });
  }

  /* One listener for the whole queue: the cards are redrawn constantly and
     per-button listeners would leak with them. */
  function wireQueue() {
    const host = $('#staff-queue');
    if (!host || host.__wired) return;
    host.__wired = true;
    host.addEventListener('click', function (e) {
      if (e.target.closest('[data-requeue]')) {
        cloudRows = null;
        cloudErr = false;
        draw();
        pull();
        return;
      }
      const pub = e.target.closest('[data-publish]');
      if (pub) {
        const card = pub.closest('[data-ref]');
        const res = card && handOff(card.getAttribute('data-ref'));
        if (res === true) { location.href = 'admin.html'; return; }
        DARAK.toast(res === 'nolead'
          ? (ar() ? 'لم يعد هذا المتصفّح يحتفظ بتفاصيل هذا الطلب — افتح الأداة واملأها يدوياً.'
                  : 'This browser no longer holds the details of that request — open the tool and fill it in by hand.')
          : (ar() ? 'تعذّر فتح الطلب في الأداة.' : 'That request could not be opened in the tool.'));
        return;
      }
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
      /* A shared request is decided in the database, where the owner can
         see it. The local path below stays for an unconnected site. */
      const row = card.getAttribute('data-id');
      if (row) {
        btn.disabled = true;
        C.decide(Number(row), stage, note).then(function () {
          DARAK.toast(DARAK.stageLabel(stage) + ' \u00b7 ' +
            card.getAttribute('data-ref'));
          return pull();
        }).catch(function (err) {
          btn.disabled = false;
          console.warn('[Darak] the decision did not save:', err);
          DARAK.toast(ar()
            ? 'لم يُسجَّل القرار. تحقّق من الاتصال وحاول مرة أخرى.'
            : 'That decision did not save. Check the connection and try again.');
        });
        return;
      }

      const rec = A.setStage(card.getAttribute('data-ref'), stage, note);
      if (!rec) {
        DARAK.toast(ar() ? 'تعذّر تسجيل القرار.' : 'That decision could not be recorded.');
        return;
      }
      DARAK.toast(DARAK.stageLabel(stage) + ' \u00b7 ' + rec.ref);
      draw();
    });
  }

  function draw() {
    const signedIn = A.require(A.STAFF, gate, page);
    if (signedIn) {
      $('#staff-stats').innerHTML = stats();
      $('#staff-ask').innerHTML = askList();
      $('#staff-queue').innerHTML = queueList();
      $('#staff-leads').innerHTML = leadsList();
      wireQueue();
      wireLeads();
      wireThreads($('#staff-queue'));
      /* First draw after signing in: ask the database for the queue. pull()
         calls draw() again when the answer lands, and guards against being
         asked twice at once. */
      if (cloudOn() && cloudRows === null && !cloudErr) pull();
    }
    DARAK.hydrateIcons();
  }

  DARAK.boot(function () {
    /* Which fields this gate shows, and which door it knocks on, is
       account.js's business: admin.html has the same gate and had its own
       copy of all of this. */
    A.wireStaffGate($('#staff-signin'), draw);

    $('#staff-out').addEventListener('click', function () {
      A.signOut();
      draw();
    });

    draw();
    document.addEventListener('darak:lang', draw);
  });
})();
