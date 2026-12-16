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

  /* null = not asked yet, true/false = the answer. See draw(). */
  let ownerDoor = null;

  /* ----------------------------------------------------------------------
     THE FOUR TABS

     Every panel stays in the DOM and every one is filled whether or not it
     is on screen: the fillers are cheap, they run off data the page already
     has, and a tab that has to think before it appears feels slower than
     one that is simply uncovered.

     The counts are the point of the tab bar, not decoration. "Today 3" is
     the difference between a page you check and a page you work.
     ------------------------------------------------------------------- */
  /* .dtabpane, not .dpanel: desk-ui.js has used .dpanel for its own
     <details> blocks since before these tabs existed, and the first version
     of this function hid every one of them. The name is ugly on purpose --
     the pretty one is taken. */
  function showTab(name) {
    document.querySelectorAll('.dnav__t').forEach(function (b) {
      b.setAttribute('aria-selected', String(b.dataset.dtab === name));
    });
    document.querySelectorAll('.dtabpane').forEach(function (p) {
      p.hidden = p.dataset.dtabpane !== name;
    });
    try { sessionStorage.setItem('darak.desktab', name); } catch (e) { }
    DARAK.hydrateIcons();
  }

  /** How many things are waiting on somebody. Counted from what the
      fillers actually rendered rather than from the data behind them, so
      the number on the tab and the rows under it can never disagree. */
  /* ---------------------------------------------------------------
     Who is in right now.

     The roll below this answers how the month went. Nothing on the desk
     answered who is at a desk at this minute, which is the question you
     have when a lead comes in at half past four. It needs an account to
     answer -- the shared code has no person behind it -- so when there
     is no account it says that plainly, rather than drawing an empty box
     and letting somebody conclude the office is deserted.
     --------------------------------------------------------------- */
  let liveTimer = null;

  /* I18N.lang is a getter, not a method -- calling it threw, and because
     drawLive runs inside draw() the whole desk rendered nothing. */
  function ar_() { return !!(window.I18N && I18N.lang === 'ar'); }
  function T(a, b) { return ar_() ? a : b; }

  function minutes(mins) {
    const h = Math.floor(mins / 60), m = mins % 60;
    if (!h) return m + (ar_() ? ' د' : 'm');
    return h + (ar_() ? ' س ' : 'h ') + m + (ar_() ? ' د' : 'm');
  }

  function drawLive() {
    const host = $('#desk-live');
    if (!host) return;
    const cloud = window.DARAK_CLOUD;

    if (!cloud || !cloud.on() || !cloud.signedIn()) {
      host.innerHTML = '<p class="dlive__none u-small u-muted">' +
        T('ده محتاج حساب باسم صاحبه. الرمز المشترك مش بيعرف مين دخل ولا إمتى.',
          'This needs a named account. The shared code cannot say who came in, or when.') +
        '</p>';
      return;
    }

    cloud.whoIsIn().then(function (rows) {
      rows = rows || [];
      if (!rows.length) {
        host.innerHTML = '<p class="dlive__none u-small u-muted">' +
          T('محدش مسجّل دخول دلوقتي.', 'Nobody is signed in at the moment.') + '</p>';
        return;
      }
      host.innerHTML = '<ul class="dlive">' + rows.map(function (r) {
        const nm   = ar_() ? (r.name_ar || r.name_en) : (r.name_en || r.name_ar);
        const face = String(nm || '?').trim().charAt(0) || '?';
        const since = new Date(r.signed_in_at).toLocaleTimeString(
          ar_() ? 'ar-EG-u-nu-latn' : 'en-GB',
          { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hour12: ar_() });
        return '<li class="dlive__one">' +
          '<span class="dlive__face" aria-hidden="true">' + DARAK.esc(face) + '</span>' +
          '<span class="dlive__who"><b>' + DARAK.esc(nm) + '</b>' +
          '<span class="u-small u-muted">' + T('من ', 'since ') + DARAK.esc(since) + '</span></span>' +
          '<span class="dlive__for u-small">' + DARAK.esc(minutes(r.minutes || 0)) + '</span>' +
        '</li>';
      }).join('') + '</ul>';
      DARAK.hydrateIcons();
    }).catch(function () {
      host.innerHTML = '<p class="dlive__none u-small u-muted">' +
        T('مش قادر أوصل للسحابة دلوقتي.', 'Cannot reach the cloud right now.') + '</p>';
    });
  }

  function counts() {
    const n = ['#staff-diary', '#staff-queue', '#staff-leads', '#desk-money']
      .reduce(function (sum, sel) {
        const host = $(sel);
        if (!host) return sum;
        return sum + host.querySelectorAll(
          '.lead, .qrow, .dmoney__row, .diary__row, li, tbody tr').length;
      }, 0);

    const badge = $('[data-dcount="today"]');
    if (badge) {
      badge.textContent = I18N.num(n);
      badge.hidden = !n;
    }
  }

  function wireTabs() {
    const nav = $('.dnav');
    if (!nav || nav.dataset.wired) return;
    nav.dataset.wired = '1';
    nav.addEventListener('click', function (ev) {
      const b = ev.target.closest('[data-dtab]');
      if (b) showTab(b.dataset.dtab);
    });
    let want = 'today';
    try { want = sessionStorage.getItem('darak.desktab') || 'today'; } catch (e) { }
    if (!$('[data-dtabpane="' + want + '"]')) want = 'today';
    showTab(want);
  }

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
      /* C.requests() reads the table directly and the table is granted to
         `authenticated`, a role nobody on this team can hold. It answered
         401 every time, which is what "the list could not be read" was.
         The desk reads it with the token the team actually has. */
      const out  = await C.deskRequests('open', 200);
      if (!out || out.ok !== true) throw new Error((out && out.why) || 'desk');
      cloudRows = (out.rows || []).map(fromCloud);
      cloudErr = false;
    } catch (e) {
      /* Signed in to the page but not to the database, or the project is
         unreachable. Either way: say so, do not draw an empty queue that
         means "nothing is waiting". */
      console.warn('[Darak] the shared queue could not be read:', e);
      /* "Could not be read" covers two different situations and only one
         of them is a fault. No desk session is not a failure, it is a
         sign-in that has not happened; saying "check the connection" to
         somebody whose connection is fine sends them hunting for a
         problem that is not there. */
      cloudErr = (e && (e.message === 'out' || e.message === 'gone')) ? 'out' : true;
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
            load: function () {
              return C.deskMessages(id).then(function (o) {
                if (!o || o.ok !== true) throw new Error((o && o.why) || 'desk');
                return o.rows || [];
              });
            },
            post: function (body) {
              return C.deskSay(id, body).then(function (o) {
                if (!o || o.ok !== true) throw new Error((o && o.why) || 'desk');
                return o;
              });
            }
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

      if (cloudErr === 'out') {
        return head + '<p class="u-muted">' + (ar()
          ? 'القائمة دي بتتقرى من قاعدة البيانات المشتركة، ودي محتاجة تسجيل دخول بالاسم والباسورد. القائمة الفاضية مكانتش هتعني إن مفيش حد مستني.'
          : 'This list is read from the shared database, which needs a sign-in with your name and the password. An empty list would not have meant nobody is waiting.') +
          '</p>';
      }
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

  /* ===================== THE DAY, THE UNIT, THE BOOK ===================

     The page had the catalogue, the queue and the publishing steps. All
     three answer questions somebody asks occasionally. These three answer
     the ones asked every single morning:

       "Who am I seeing today?"
       "Is 98007558 still available, and what is it?"
       "Who is carrying how much?"

     None of them needs the database. They read the catalogue that is
     already on the page and the enquiries already in this browser, so they
     work on the first morning as well as the hundredth.
  ================================================================== */

  /* ---------------------------- 1. THE DIARY --------------------------
     A viewing is the only thing on this page with a deadline attached. It
     was buried in the enquiry list in arrival order, which is the one
     order that does not matter: an enquiry from Tuesday asking to view on
     Saturday sat below one from Wednesday asking nothing.
     ------------------------------------------------------------------ */

  function dayKey(d) {
    /* Local midnight, not UTC. An appointment at 19:00 Cairo time is still
       today, and toISOString() would call it tomorrow for half the year. */
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }

  function daysFromToday(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return null;
    const a = new Date(); a.setHours(0, 0, 0, 0);
    const b = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    return Math.round((b - a) / 86400000);
  }

  function visitBucket(n) {
    if (n === null) return null;
    if (n < 0) return 'past';
    if (n === 0) return 'today';
    if (n === 1) return 'tomorrow';
    if (n <= 7) return 'week';
    return 'later';
  }

  const BUCKETS = [
    ['today',    { ar: 'اليوم',            en: 'Today' }],
    ['tomorrow', { ar: 'غداً',             en: 'Tomorrow' }],
    ['week',     { ar: 'خلال الأسبوع',      en: 'Within the week' }],
    ['later',    { ar: 'بعد ذلك',           en: 'Later' }],
    ['past',     { ar: 'مواعيد فائتة',      en: 'Already past' }]
  ];

  function visitRow(l) {
    const when = DARAK_LEADS.visitWhen ? DARAK_LEADS.visitWhen(l) : '';
    const digits = String(l.phone || '').replace(/[^\d+]/g, '');
    const unit = l.property_code
      ? DARAK.data().properties.find(function (p) {
          return String(p.code) === String(l.property_code);
        })
      : null;
    const what = unit
      ? [DARAK.typeLabel(unit.type), unit.area && (I18N.num(unit.area) + ' m\u00b2'),
         unit.phase && DARAK.label(DARAK.data().phases, unit.phase)]
          .filter(Boolean).join(' \u00b7 ')
      : '';

    return '' +
      '<article class="appt">' +
        '<div class="appt__when">' + DARAK.icon('clock') +
          '<b>' + DARAK.esc(when || (ar() ? 'بلا موعد' : 'no time given')) + '</b>' +
        '</div>' +
        '<div class="appt__who">' +
          '<b>' + DARAK.esc(l.name || (ar() ? 'بلا اسم' : 'no name')) + '</b>' +
          (digits ? '<a href="tel:' + DARAK.esc(digits) + '">' + DARAK.esc(l.phone) + '</a>' : '') +
        '</div>' +
        '<div class="appt__what">' +
          (l.property_code
            ? '<a href="' + DARAK.propertyUrl(l.property_code) + '">' +
                I18N.t('code') + ' ' + DARAK.esc(l.property_code) + '</a>'
            : '<span class="u-muted">' + (ar() ? 'لم يحدّد وحدة' : 'no unit named') + '</span>') +
          (what ? '<span class="u-small u-muted">' + DARAK.esc(what) + '</span>' : '') +
        '</div>' +
        '<div class="appt__act">' +
          (digits
            ? '<a class="btn btn--sm btn--wa" target="_blank" rel="noopener" href="' +
                DARAK.waLink(ar()
                  ? ('مرحباً ' + (l.name || '') + '، بخصوص موعد المعاينة.')
                  : ('Hello ' + (l.name || '') + ', about your viewing appointment.'), digits) +
                '">' + DARAK.icon('whatsapp') + (ar() ? 'أكّد' : 'Confirm') + '</a>'
            : '') +
        '</div>' +
      '</article>';
  }

  function diary() {
    const all = (window.DARAK_LEADS && DARAK_LEADS.list()) || [];
    const asked = all.filter(function (l) { return l.visit_date; });

    if (!asked.length) {
      return '<p class="u-muted">' + (ar()
        ? 'لا توجد مواعيد معاينة مطلوبة. يظهر هنا كل من اختار يوماً في نموذج وحدة.'
        : 'No viewings have been asked for. Anyone who picks a day on a unit page appears here.') + '</p>';
    }

    const groups = {};
    asked.forEach(function (l) {
      const b = visitBucket(daysFromToday(l.visit_date));
      if (!b) return;
      (groups[b] = groups[b] || []).push(l);
    });

    /* Soonest first inside each group. */
    Object.keys(groups).forEach(function (k) {
      groups[k].sort(function (a, b) {
        return String(a.visit_date).localeCompare(String(b.visit_date));
      });
    });

    let html = '';
    BUCKETS.forEach(function (pair) {
      const rows = groups[pair[0]];
      if (!rows || !rows.length) return;
      html += '<h3 class="appt__group appt__group--' + pair[0] + '">' +
        DARAK.esc(I18N.pick(pair[1])) +
        '<span>' + I18N.num(rows.length) + '</span></h3>' +
        rows.map(visitRow).join('');
    });
    return html || '<p class="u-muted">' + (ar() ? 'لا مواعيد.' : 'Nothing booked.') + '</p>';
  }

  /* --------------------------- 2. FIND A UNIT -------------------------
     A buyer rings and reads out a code. Finding it meant opening the
     catalogue and filtering, or scrolling 901 cards. This is the box that
     answers in one keystroke, and gives back the three things the caller
     is about to ask for: what it is, what it costs, and whose it is.
     ------------------------------------------------------------------ */

  function unitHit(p) {
    const D = DARAK.data();
    const price = DARAK.priceOf(p);
    const bits = [
      DARAK.typeLabel(p.type),
      p.area && (I18N.num(p.area) + ' m\u00b2'),
      p.beds && (I18N.num(p.beds) + (ar() ? ' غرف' : ' bed')),
      p.phase && DARAK.label(D.phases, p.phase)
    ].filter(Boolean).join(' \u00b7 ');

    return '' +
      '<article class="hit">' +
        '<div class="hit__top">' +
          '<a class="hit__code" href="' + DARAK.propertyUrl(p.code) + '">' +
            I18N.t('code') + ' ' + DARAK.esc(p.code) + '</a>' +
          '<span class="badge badge--' + (p.purpose === 'rent' ? 'rent' : 'gold') + '">' +
            DARAK.esc(DARAK.label(D.purposes, p.purpose)) + '</span>' +
        '</div>' +
        '<p class="hit__what">' + DARAK.esc(bits) + '</p>' +
        '<p class="hit__price">' + (price !== null
          ? I18N.money(price)
          : '<span class="u-muted">' + (ar() ? 'السعر عند الطلب' : 'price on request') + '</span>') + '</p>' +
        '<p class="hit__agent u-small u-muted">' + DARAK.icon('user') +
          DARAK.esc(p.agent || (ar() ? 'غير محدّد' : 'unassigned')) +
          (p.ref ? ' \u00b7 ' + DARAK.esc(p.ref) : '') + '</p>' +
      '</article>';
  }

  function findUnits(q) {
    const term = String(q || '').trim().toLowerCase();
    if (term.length < 2) return null;
    const props = DARAK.data().properties || [];
    /* Code first and exactly: somebody typing 901 digits means that one
       unit, and a substring match would bury it under forty others. */
    const exact = props.filter(function (p) { return String(p.code) === term; });
    if (exact.length) return exact;
    return props.filter(function (p) {
      return String(p.code).indexOf(term) >= 0 ||
             String(p.ref || '').toLowerCase().indexOf(term) >= 0 ||
             String(p.agent || '').toLowerCase().indexOf(term) >= 0;
    }).slice(0, 24);
  }

  function wireFind() {
    const box = $('#staff-find');
    const out = $('#staff-find-out');
    if (!box || !out || box.__wired) return;
    box.__wired = true;

    function run() {
      const hits = findUnits(box.value);
      if (hits === null) {
        out.innerHTML = '<p class="u-muted u-small">' + (ar()
          ? 'اكتب كود الوحدة، أو مرجع الإعلان، أو اسم المسؤول.'
          : 'Type a unit code, an advert reference, or a consultant\'s name.') + '</p>';
        return;
      }
      if (!hits.length) {
        out.innerHTML = '<p class="u-muted">' + (ar()
          ? 'لا شيء بهذا الكود في الكتالوج المنشور. قد تكون الوحدة لم تُنشر بعد، أو رُفعت.'
          : 'Nothing with that code in the published catalogue. It may not be published yet, or it may have been taken down.') + '</p>';
        return;
      }
      out.innerHTML =
        '<p class="u-small u-muted">' + I18N.num(hits.length) +
          (ar() ? ' نتيجة' : (hits.length === 1 ? ' match' : ' matches')) + '</p>' +
        '<div class="hitgrid">' + hits.map(unitHit).join('') + '</div>';
      DARAK.hydrateIcons();
    }

    box.addEventListener('input', run);
    run();
  }

  /* --------------------------- 3. THE BOOK ----------------------------
     Fourteen agents carry 901 adverts between them. Nothing on this site
     ever said how that splits, which is the first question anybody
     running the office asks, and the one the catalogue cannot answer by
     being scrolled.
     ------------------------------------------------------------------ */

  /* The agent bar chart used to live here. It showed each consultant's
     advert count and what percentage of their adverts carried a price.

     Both are now columns in the desk's own team table, which also has
     today, this week, this month, paid, Premium and closed -- the things
     somebody actually acts on. Two tables of agent counts on one page
     made the reader compare them instead of reading either.

     The percentage column went and is not coming back. Every consultant
     sat between 97% and 100%, so it separated nobody, and a column that
     never varies is a column that teaches the eye to skip the table. */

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
        C.deskRequestDecide(Number(row), stage, note).then(function (o) {
          if (!o || o.ok !== true) throw new Error((o && o.why) || 'desk');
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

  /* Say whose desk this is. The strip used to read "signed in on this
     device", which is true of a device and says nothing about a person --
     and it was true even when fourteen different people had used the same
     browser. Now it carries the name that the log will carry. */
  function nameTheDesk() {
    const el = $('#staff-whoami');
    if (!el) return;
    const w = (A.who && A.who()) || null;
    if (!w) return;
    /* The per-language name first, not `display`. `display` was written
       once, at sign-in, in whichever language the page happened to be in
       then -- so an Arabic sign-in left an Arabic name sitting on the
       English page for the rest of the week. draw() re-runs on
       darak:lang, so this swaps with the rest of the page. */
    const nm = (ar() ? w.name_ar : w.name_en)
      || w.display || w.email || '';
    if (!nm) return;
    el.textContent = nm;
    el.removeAttribute('data-en');
  }

  function draw() {
    const signedIn = A.require(A.STAFF, gate, page);
    if (signedIn) {
      nameTheDesk();
      $('#staff-stats').innerHTML = stats();
      $('#staff-ask').innerHTML = askList();
      $('#staff-queue').innerHTML = queueList();
      $('#staff-leads').innerHTML = leadsList();
      $('#staff-diary').innerHTML = diary();

      /* The desk draws itself: it has its own re-render for when the view
         counts arrive from Supabase, and its own language listener.

         This used to be `if (window.DARAK_DESK_UI)` and nothing else, and
         desk-ui.js was loaded AFTER this file -- so at the moment draw()
         ran the object did not exist yet, the test quietly failed, and
         five sections of the page rendered as headings with nothing under
         them. Nobody saw an error, because there was none to see.

         Script order is fixed in staff.html. The guard stays, because the
         page should still work if the file is ever dropped, but it now
         SAYS so instead of swallowing it. A dependency that goes missing
         in silence is worse than one that breaks loudly: loud gets fixed
         the same hour, silent ships. */
      if (window.DARAK_DESK_UI) {
        window.DARAK_DESK_UI.start();
      } else {
        const host = $('#desk-money');
        if (host) {
          host.innerHTML = '<p class="dnote">' + DARAK.esc(ar()
            ? 'لوحة المكتب مش محمّلة (desk-ui.js). الأرقام مش ناقصة — هي مش اتحسبت أصلاً.'
            : 'The desk did not load (desk-ui.js). These figures are not missing, they were never calculated.')
            + '</p>';
        }
        if (window.console) console.error('[darak] DARAK_DESK_UI missing — desk-ui.js must load before staff.js');
      }
      /* The owner's door.

         Two states, and the first version only handled one of them.

         Signed in with a real account: ask what role it has, show the door
         only to an owner. Asked once per page load, because the answer
         cannot change without a sign-out and a role lookup on every
         language switch is a request for nothing.

         Signed in with the shared code: there is no account, so there is
         no role, so the first version hid the door from everybody -- which
         today means from the only person who has the code. He could not
         reach his own page, and nothing on the screen said why. Show it.
         The page behind it explains what the code cannot do and what to do
         about it, which is far more use than a door that is not there. */
      const door = $('[data-owner-only]');
      const cloud = window.DARAK_CLOUD;
      if (cloud && cloud.on() && cloud.signedIn()) {
        if (ownerDoor === null) {
          ownerDoor = false;
          cloud.me().then(function (me) {
            ownerDoor = !!(me && me.role === 'owner');
            if (door) door.hidden = !ownerDoor;
            DARAK.hydrateIcons();
          }).catch(function () { });
        } else if (door) {
          door.hidden = !ownerDoor;
        }
      } else if (door) {
        door.hidden = false;
      }

      wireTabs();
      wireWork();
      drawWork();
      wireQueue();
      wireLeads();
      wireFind();
      wireThreads($('#staff-queue'));
      /* First draw after signing in: ask the database for the queue. pull()
         calls draw() again when the answer lands, and guards against being
         asked twice at once. */
      if (cloudOn() && cloudRows === null && !cloudErr) pull();
    }
    DARAK.hydrateIcons();
    counts();
    drawLive();
    /* One minute, same as the owner's page: often enough that the list is
       not stale when somebody glances at it, rare enough that it is not a
       request every time the tab gets focus. Cleared before it is set so
       a language switch cannot leave two timers running. */
    if (liveTimer) clearInterval(liveTimer);
    liveTimer = setInterval(drawLive, 60000);
  }


  /* ======================================================================
     THE DESK

     "where is the work in the page? all I see is reports and numbers."

     He was right, and it was not a design problem. Until supabase/0008 a
     desk token could read the clock and nothing else -- no lead, no
     viewing, no owner's offer -- so there was nothing here anyone could
     DO. Everything below writes to the shared database under the name of
     whoever is signed in, and every write lands in the owner's log.
     ====================================================================== */

  function atDesk() { return !!(C && C.atDesk && C.atDesk()); }

  const STATUS = {
    'new':     ['جديد',          'New'],
    'working': ['شغالين عليه',   'Working'],
    'viewing': ['معاينة',        'Viewing'],
    'offer':   ['فيه عرض',       'Offer in'],
    'won':     ['اتباعت',        'Won'],
    'lost':    ['ضاعت',          'Lost']
  };

  const VISIT = {
    'asked':     ['طلب معاينة', 'Asked'],
    'confirmed': ['متأكد',      'Confirmed'],
    'moved':     ['اتأجلت',     'Moved'],
    'done':      ['تمت',        'Done'],
    'no_show':   ['مجاش',       'No show']
  };

  /* The order is the order a day happens in: who is coming, who nobody
     has answered, what I am carrying, what I am about to lose. */
  const LISTS = [
    ['visits', 'معاينات النهاردة', "Today's viewings",
     'حد مستني يشوف شقة النهاردة. أكّد قبل ما يقف على الباب ومحدش جاي.',
     'Somebody is expecting to see a flat today. Confirm before they stand at a door nobody opens.'],
    ['fresh', 'لسه محدش رد عليهم', 'Nobody has answered yet',
     'أول واحد يدوس «خدها» يبقى هو المسؤول، واسمه يتكتب عليها.',
     'Whoever presses Take it first owns it, by name.'],
    ['mine', 'اللي إنت شغال عليهم', 'What you are working on',
     '', ''],
    ['stale', 'بقالهم تلات أيام من غير حركة', 'Three days without a move',
     'دول اللي بيموتوا. اتصل النهاردة أو قفلها.',
     'These are the ones that die. Call today, or close them.']
  ];

  function tel(ph) {
    if (!ph) return '';
    const clean = String(ph).replace(/[^\d+]/g, '');
    return '<a class="wrow__tel" href="tel:' + DARAK.esc(clean) + '" dir="ltr">' +
           DARAK.icon('phone') + DARAK.esc(ph) + '</a>';
  }

  function pick(map, key) {
    const row = map[key];
    if (!row) return key || '';
    return ar_() ? row[0] : row[1];
  }

  function btn(act, id, label, extra) {
    return '<button class="wbtn' + (extra || '') + '" type="button" data-work="' +
           act + '" data-id="' + id + '">' + DARAK.esc(label) + '</button>';
  }

  function workRow(l, kind) {
    const id   = Number(l.id);
    const name = DARAK.esc(l.name || (ar_() ? 'بدون اسم' : 'No name'));
    const when = l.visit_time ? DARAK.esc(l.visit_time) : '';

    let acts = '';
    if (kind === 'visits') {
      acts = btn('v-confirmed', id, T('أكّدها', 'Confirm'), ' wbtn--go') +
             btn('v-done',      id, T('تمت', 'Done')) +
             btn('v-moved',     id, T('اتأجلت', 'Moved')) +
             btn('v-no_show',   id, T('مجاش', 'No show'));
    } else if (kind === 'fresh') {
      acts = btn('take', id, T('خدها', 'Take it'), ' wbtn--go') +
             btn('book', id, T('احجز معاينة', 'Book a viewing'));
    } else {
      acts = btn('book',    id, T('احجز معاينة', 'Book a viewing'), ' wbtn--go') +
             btn('s-offer', id, T('قدّم عرض', 'Offer in')) +
             btn('s-won',   id, T('اتباعت', 'Won')) +
             btn('s-lost',  id, T('ضاعت', 'Lost'));
      if (kind === 'stale' && !l.assigned_to) {
        acts = btn('take', id, T('خدها', 'Take it'), ' wbtn--go') + acts;
      }
    }

    const bits = [];
    if (l.property_code) bits.push(DARAK.esc(l.property_code));
    if (l.status)      bits.push(pick(STATUS, l.status));
    if (l.visit_state && l.visit_state !== 'none') bits.push(pick(VISIT, l.visit_state));
    if (l.assigned_to && kind !== 'mine') bits.push(DARAK.esc(l.assigned_to));

    return '<li class="wrow" data-row="' + id + '">' +
      '<div class="wrow__head">' +
        (when ? '<b class="wrow__time" dir="ltr">' + when + '</b>' : '') +
        '<b class="wrow__name">' + name + '</b>' +
        tel(l.phone) +
      '</div>' +
      (l.message ? '<p class="wrow__msg">' + DARAK.esc(l.message) + '</p>' : '') +
      (bits.length ? '<p class="wrow__bits u-small u-muted">' + bits.join(' · ') + '</p>' : '') +
      '<div class="wrow__acts">' + acts + '</div>' +
      /* The date box lives in the row, closed. A consultant with somebody
         on the line is not going to a second screen to book a viewing. */
      '<div class="wrow__book" hidden>' +
        '<input class="input" type="date" data-bdate>' +
        '<input class="input" type="time" data-btime>' +
        '<button class="wbtn wbtn--go" type="button" data-work="book-save" data-id="' +
          id + '">' + DARAK.esc(T('احجز', 'Book')) + '</button>' +
      '</div>' +
      '<small class="err" data-rowerr hidden></small>' +
    '</li>';
  }

  function drawWork() {
    const box  = $('#desk-work');
    const old  = $('#desk-old');
    const host = $('#desk-lists');
    if (!box || !host) return;

    if (!atDesk()) {
      /* Not a failure, and not worth a red box. The old browser-only
         lists are still there and still work. */
      box.hidden = true;
      if (old) old.hidden = false;
      host.innerHTML = '';
      return;
    }
    box.hidden = false;
    if (old) old.hidden = true;

    if (!host.innerHTML) {
      host.innerHTML = '<p class="u-small u-muted">' +
        DARAK.esc(T('بيحمّل شغل النهاردة…', 'Loading today...')) + '</p>';
    }

    C.deskToday().then(function (r) {
      if (!r || !r.ok) {
        host.innerHTML = '<p class="u-small u-muted">' +
          DARAK.esc(r && r.why === 'gone'
            ? T('الجلسة قفلت. سجّل دخول تاني.', 'The session closed. Sign in again.')
            : T('مش قادر أوصل لقاعدة البيانات دلوقتي.',
                'Cannot reach the database right now.')) + '</p>';
        return;
      }
      let html = '';
      let total = 0;
      LISTS.forEach(function (sec) {
        const rows = r[sec[0]] || [];
        if (!rows.length) return;
        total += rows.length;
        html += '<section class="wsec">' +
          '<h3 class="wsec__h">' + DARAK.esc(T(sec[1], sec[2])) +
            '<b class="wsec__n">' + rows.length + '</b></h3>' +
          (sec[3] ? '<p class="u-small u-muted">' + DARAK.esc(T(sec[3], sec[4])) + '</p>' : '') +
          '<ul class="wlist">' +
            rows.map(function (l) { return workRow(l, sec[0]); }).join('') +
          '</ul></section>';
      });

      if (!total) {
        html = '<p class="wempty">' + DARAK.esc(
          T('مفيش حاجة مستنياك دلوقتي. لو حد اتصل، دوس «حد اتصل» فوق.',
            'Nothing is waiting on you. If somebody rings, press "Someone called" above.')) +
          '</p>';
      }
      host.innerHTML = html;
      DARAK.hydrateIcons();

      const tally = $('[data-dcount="today"]');
      if (tally) { tally.textContent = total || ''; tally.hidden = !total; }
    });
  }

  function rowFail(el, msg) {
    const row = el.closest ? el.closest('.wrow') : null;
    const err = row && row.querySelector('[data-rowerr]');
    if (!err) { window.alert(msg); return; }
    err.textContent = msg;
    err.hidden = false;
  }

  const WHY = {
    gone:      ['الجلسة قفلت. سجّل دخول تاني.', 'The session closed. Sign in again.'],
    nottheirs: ['دي مع حد تاني. اللي بيشوف شغل الكل هو اللي يقدر ياخدها منه.',
                'Somebody else has this one. Only a name that sees everybody\u2019s work can move it.'],
    noagent:   ['اسمك مش مربوط بحساب مستشار، فمينفعش تتكتب عليه وحدة.',
                'Your name is not tied to a consultant record, so work cannot be put under it.'],
    nosuch:    ['مش لاقيها. يمكن حد مسحها.', 'Not found \u2014 somebody may have removed it.'],
    empty:     ['اكتب اسم أو تليفون على الأقل.', 'Write a name or a phone number, at least.'],
    out:       ['إنت مش مسجّل دخول.', 'You are not signed in.'],
    offline:   ['مفيش نت. حاول تاني.', 'No connection. Try again.']
  };

  function sayWhy(why) {
    const r = WHY[why];
    return r ? T(r[0], r[1]) : T('مش ناجح.', 'That did not work.');
  }

  function wireWork() {
    const box = $('#desk-work');
    if (!box || box.dataset.wired) return;
    box.dataset.wired = '1';

    const form = $('#desk-new-form');
    const open = $('#desk-new');

    open.addEventListener('click', function () {
      form.hidden = !form.hidden;
      if (!form.hidden) { form.reset(); form.querySelector('[name=name]').focus(); }
    });
    form.querySelector('[data-work-cancel]').addEventListener('click', function () {
      form.hidden = true;
    });

    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      const err = form.querySelector('[data-work-err]');
      err.hidden = true;
      const f = new FormData(form);
      const go = form.querySelector('[type=submit]');
      go.disabled = true;
      C.deskLeadAdd({
        name: f.get('name'), phone: f.get('phone'), message: f.get('message'),
        code: f.get('code'), purpose: f.get('purpose'),
        budget: f.get('budget'), beds: f.get('beds')
      }).then(function (r) {
        go.disabled = false;
        if (!r || !r.ok) {
          err.textContent = sayWhy(r && r.why);
          err.hidden = false;
          return;
        }
        form.reset();
        form.hidden = true;
        drawWork();
      });
    });

    /* One listener for every button in every row, because every row is
       redrawn from the database after every change -- a handler bound to
       a button would be bound to a button that no longer exists. */
    box.addEventListener('click', function (ev) {
      const b = ev.target.closest && ev.target.closest('[data-work]');
      if (!b) return;
      const act = b.dataset.work;
      const id  = Number(b.dataset.id);
      const row = b.closest('.wrow');

      if (act === 'book') {
        const panel = row.querySelector('.wrow__book');
        panel.hidden = !panel.hidden;
        if (!panel.hidden) panel.querySelector('[data-bdate]').focus();
        return;
      }

      let job;
      if (act === 'take') {
        job = C.deskLeadTake(id);
      } else if (act === 'book-save') {
        const d = row.querySelector('[data-bdate]').value;
        const t = row.querySelector('[data-btime]').value;
        if (!d) { rowFail(b, T('اختار اليوم الأول.', 'Pick the day first.')); return; }
        job = C.deskLeadVisit(id, { date: d, time: t, state: 'confirmed' });
      } else if (act.indexOf('v-') === 0) {
        job = C.deskLeadVisit(id, { state: act.slice(2) });
      } else if (act.indexOf('s-') === 0) {
        job = C.deskLeadMove(id, act.slice(2));
      } else {
        return;
      }

      b.disabled = true;
      job.then(function (r) {
        b.disabled = false;
        /* Redraw from the database, never from what the button hoped
           would happen. A row that the database refused must not be
           left looking as though it went through. */
        if (!r || !r.ok) { rowFail(b, sayWhy(r && r.why)); return; }
        drawWork();
      });
    });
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
