/* =============================================================================
   JOBS.JS -- one job, one person
   =============================================================================
   Ammar's rule: when somebody has a job, nobody else can do it. The system
   refuses, says whose it is, and says what YOUR job is instead.

   The rule itself lives in the database (supabase/0013) -- a locked row, not
   a warning -- so this file never decides who may do what. It draws:

     * the Tasks tab: mine, needs somebody, with colleagues, waiting for a check
     * "your job now", one line on top of the Today tab
     * the refusal, for a job, a client or a unit: DARAK_JOBS.refused()
     * for the owner: the rule that hands a forgotten client back
   ========================================================================== */
window.DARAK_JOBS = (function () {
  'use strict';

  const C = window.DARAK_CLOUD;
  const $  = function (s, r) { return (r || document).querySelector(s); };
  const $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function ar() { return !!(window.I18N && I18N.lang === 'ar'); }
  function T(a, e) { return ar() ? a : e; }
  function esc(s) { return DARAK.esc(s == null ? '' : String(s)); }
  function icon(n) { return DARAK.icon(n); }
  function nm(p) { return p ? T(p.ar || p.en, p.en || p.ar) : ''; }

  const S = { d: null, err: null, open: null, form: null, adding: false, started: false, story: {} };

  /* ------------------------------------------------------------------ time */
  const TZ = 'Africa/Cairo';
  function loc() { return ar() ? 'ar-EG-u-nu-latn' : 'en-GB'; }
  function when(t) {
    if (!t) return '';
    const d = new Date(t);
    const key = function (x) { return x.toLocaleDateString('en-CA', { timeZone: TZ }); };
    const now = new Date(), clock = d.toLocaleTimeString(loc(), { timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: true });
    if (key(d) === key(now)) return T('النهارده ', 'today ') + clock;
    if (key(d) === key(new Date(now.getTime() + 864e5))) return T('بكرة ', 'tomorrow ') + clock;
    if (key(d) === key(new Date(now.getTime() - 864e5))) return T('امبارح ', 'yesterday ') + clock;
    return d.toLocaleDateString(loc(), { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short' }) + ' ' + clock;
  }
  function span(ms) {
    const m = Math.max(1, Math.round(Math.abs(ms) / 60000));
    if (m < 60) return m + T(' دقيقة', ' min');
    const h = Math.round(m / 60);
    if (h < 48) return h + T(' ساعة', ' h');
    return Math.round(h / 24) + T(' يوم', ' days');
  }
  /* datetime-local has no zone; the office is in Cairo whatever the laptop says. */
  function fromLocal(v) {
    if (!v) return null;
    const asUtc = new Date(v + ':00Z');
    const p = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' })
      .formatToParts(asUtc).reduce(function (a, x) { a[x.type] = Number(x.value); return a; }, {});
    const off = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - asUtc.getTime();
    return new Date(asUtc.getTime() - off).toISOString();
  }

  /* ------------------------------------------------- the jobs people have

     Asked once, at first sign-in. The answer builds the list below it; it
     never gives a permission (those are the owner's switches).           */
  const MAIN = {
    sales:     ['بيع ومتابعة عملاء', 'Sales and clients', 'handshake',
      [['كلّم كل عميل جديد في أول ساعة', 'Call every new client within the hour'], ['سيب لكل عميل خطوة جاية بمعاد', 'Leave every client a next step with a date'],
       ['أكّد إن وحداتك لسه متاحة', 'Confirm your own units are still available'], ['راجع سعر وحداتك القديمة مع المالك', 'Review older prices with the owner']]],
    rent:      ['إيجارات', 'Rentals', 'key',
      [['كلّم كل عميل إيجار في أول ساعة', 'Call every rental client within the hour'], ['أكّد إن الوحدة لسه فاضية قبل المعاينة', 'Confirm the unit is empty before a viewing'],
       ['قبل ما العقد يخلص بشهر كلّم المالك والمستأجر', 'A month before a lease ends, call the owner and the tenant']]],
    owners:    ['جلب وحدات من الملاك', 'Finding units from owners', 'home',
      [['هات وحدات جديدة وسجّلها في المخزون', 'Bring new units and enter them in the inventory'], ['رد على الملاك اللي سجّلوا وحداتهم من الموقع', 'Answer owners who sent their unit from the site'],
       ['اتأكد إن الوحدات لسه متاحة وبسعرها', 'Check that units are still available at their price']]],
    photos:    ['تصوير', 'Photography', 'camera',
      [['صوّر أي وحدة صورها أقل من 8', 'Photograph any unit with fewer than 8 photos'], ['صوّر بالنهار والستاير مفتوحة', 'Shoot by day with the curtains open'],
       ['فيديو للوحدات المميزة', 'Film the featured units']]],
    ads:       ['الإعلانات والمواقع', 'Listings and portals', 'tag',
      [['كمّل أي إعلان ناقصه حاجة', 'Complete any advert with something missing'], ['انشر الوحدات الجديدة على المواقع', 'Publish new units on the portals'],
       ['شيل إعلان الوحدة اللي مشيت', 'Take down the advert of a unit that is gone']]],
    social:    ['سوشيال ميديا', 'Social media', 'instagram',
      [['انشر وحدة أو اتنين كل يوم', 'Post one or two units a day'], ['رد على الرسايل وسجّل اللي يسأل كعميل', 'Answer messages and record whoever asks as a client'],
       ['متنشرش نفس الوحدة مرتين في أسبوعين', 'Never post the same unit twice in two weeks']]],
    desk:      ['استقبال وتليفونات', 'Front desk and phones', 'phone',
      [['سجّل المتصل وهو على الخط', 'Record the caller while they are on the line'], ['وصّل كل عميل جديد لزميل', 'Get every new client to a colleague'],
       ['كلّم الملاك وأكّد إن الوحدات متاحة', 'Call owners and confirm units are available']]],
    contracts: ['عقود وحسابات', 'Contracts and accounts', 'file',
      [['جهّز عقد كل وحدة محجوزة', 'Prepare the contract of every reserved unit'], ['راجع ورق الملكية قبل أي توقيع', 'Check the ownership papers before anybody signs'],
       ['تابع العمولات', 'Follow up commissions']]],
    manage:    ['إدارة الفريق', 'Running the team', 'users',
      [['راجع الشغل المستني مراجعة', 'Check the work waiting for you'], ['وزّع العملاء اللي من غير صاحب', 'Hand out the clients nobody has'],
       ['اسأل على المتأخر', 'Ask about whatever is late']]]
  };
  /* What can be done TO an advertisement. One person per kind per advert. */
  const KIND = {
    confirm:  ['اتأكد إنها لسه متاحة', 'Confirm it is still available'],
    price:    ['راجع السعر مع المالك', 'Review the price with the owner'],
    details:  ['كمّل البيانات الناقصة', 'Complete the missing details'],
    photos:   ['صوّرها', 'Take the photos'],
    video:    ['اعمل لها فيديو', 'Film a video'],
    publish:  ['انشرها على المواقع', 'Publish it on the portals'],
    social:   ['انشرها على فيسبوك وإنستجرام', 'Post it on Facebook and Instagram'],
    contract: ['جهّز العقد', 'Prepare the contract']
  };
  /* What the button says. "Take it" read as if the flat had been sold
     (Ammar, 23 December 2026), so each button names the work. */
  const DO = {
    confirm:  ['هكلّم المالك', 'I will call the owner'],
    price:    ['هراجع السعر', 'I will review the price'],
    details:  ['هكمّل البيانات', 'I will complete it'],
    photos:   ['هصوّرها أنا', 'I will photograph it'],
    video:    ['هعمل الفيديو', 'I will film it'],
    publish:  ['هنشرها أنا', 'I will publish it'],
    social:   ['هنزّلها أنا', 'I will post it'],
    contract: ['هجهّز العقد', 'I will prepare it']
  };
  function doName(k) { const w = DO[k] || ['هعملها أنا', 'I will do it']; return T(w[0], w[1]); }
  function kindName(k) { return KIND[k] ? T(KIND[k][0], KIND[k][1]) : k; }
  function mainName(m) { return MAIN[m] ? T(MAIN[m][0], MAIN[m][1]) : ''; }
  function jobTitle(j) {
    if (!j.kind || !KIND[j.kind]) return j.title;
    const u = j.unit ? T(j.unit.ar || j.unit.en, j.unit.en || j.unit.ar) : '';
    return kindName(j.kind) + (u ? ' · ' + u : ' · ' + j.about_ref);
  }
  /* "Your job now", whatever sort of job it is. */
  function yTitle(y) {
    if (y.kind === 'client') return (y.step || T('كلّم', 'Contact')) + ' · ' + (y.title || T('عميل', 'client'));
    if (y.kind === 'ad') return kindName(y.work) + ' · ' + (y.title || y.id);
    return y.title;
  }

  /* ----------------------------------------------------------------- words */
  const PRI = { 1: ['عاجل', 'Urgent'], 2: ['عادي', 'Normal'], 3: ['وقت ما تفضى', 'When free'] };
  const WHY = {
    gone:     ['الجلسة قفلت. سجّل دخول تاني.', 'Your session closed. Sign in again.'],
    out:      ['إنت مش مسجّل دخول.', 'You are not signed in.'],
    offline:  ['مفيش نت. جرّب تاني.', 'No connection. Try again.'],
    nosuch:   ['مش لاقيها. يمكن اتمسحت.', 'Not found.'],
    title:    ['اكتب المهمة في سطر واضح.', 'Write the task in one clear line.'],
    about:    ['كود الوحدة لازم يكون رقم.', 'The unit code must be a number.'],
    nounit:   ['مفيش وحدة بالكود ده.', 'There is no unit with that code.'],
    nogive:   ['توزيع المهام على الزملاء للإدارة بس. اختار «أنا»، أو سيبها لأي حد.', 'Only management hands tasks to others. Choose "Me", or leave it for anyone.'],
    nobody:   ['اختار اسم من الفريق.', 'Choose somebody on the team.'],
    same:     ['المهمة دي معاه أصلاً.', 'They already have it.'],
    noresult: ['اكتب حصل إيه الأول، سطر واحد كفاية.', 'Write what happened first. One line is enough.'],
    noreason: ['اكتب السبب، عشان اللي بعدك يفهم.', 'Write the reason, so the next person understands.'],
    ownwork:  ['مينفعش تراجع شغلك بنفسك. لازم حد تاني.', 'You cannot check your own work. Somebody else must.'],
    nocheck:  ['المراجعة لمدير الفريق.', 'Checking is for a team lead.'],
    nodrop:   ['اللي كتبها أو المدير بس يقدر يلغيها.', 'Only whoever wrote it, or a manager, can cancel it.'],
    norules:  ['ده بيغيّره صاحب المكتب بس.', 'Only the owner can change this.'],
    setalready: ['شغلك اتحدد. التغيير من صاحب المكتب.', 'Your job is set. The owner of the office changes it.'],
    notyourkind: ['دي مش من شغلك. كل واحد مسؤول عن حاجة، والتغيير من صاحب المكتب.', 'This is not your kind of work. Each person is responsible for something, and the owner changes it.'],
    waitjob:  ['صاحب المكتب لسه مأكّدش شغلك إيه. أول ما يأكّد هتقدر تبدأ.', 'The owner has not confirmed your job yet. You can start as soon as they do.'],
    nolink:   ['حط لينك البوست أو الفيديو أو الإعلان، وبعدها تتقفل.', 'Paste the link to the post, the video or the advert, then it closes.'],
    nomain:   ['اختار شغلك الأساسي الأول.', 'Choose your main job first.'],
    needunit: ['النوع ده لازم يكون على وحدة. اكتب كودها.', 'This kind of work is about a unit. Write its code.'],
    hours:    ['من ساعة لـ 60 ساعة.', 'Between 1 and 60 hours.']
  };
  /* The system looked, and it is not done yet: say exactly what is missing. */
  function noProof(p) {
    if (p.need === 'photos') return T('النظام شايف ', 'The unit has ') + (p.now || 0) + T(' صور على الوحدة. ضيف الصور الجديدة عليها في المخزون الأول، وبعدها تتقفل.', ' photos. Add the new ones to it in the inventory first, then this closes.');
    if (p.need === 'details') return T('لسه ناقص ', 'Still missing ') + (p.missing || []).length + T(' بيانات في الوحدة. كمّلها في المخزون، وبعدها تتقفل.', ' details on the unit. Complete them in the inventory, then this closes.');
    return T('كلّم المالك ورد من زرار «لسه متاحة» أو «راحت».', 'Call the owner and answer with "Still available" or "It is gone".');
  }
  function why(r) {
    if (r && r.why === 'noproof') return noProof(r.proof || {});
    const w = WHY[r && r.why];
    return w ? T(w[0], w[1]) : T('محصلش. جرّب تاني.', 'That did not go through. Try again.');
  }

  /* ----------------------------------------------------------- the refusal

     Three parts, always in this order: whose it is, that you may not, and
     what your own work is -- with a button that takes you to it.          */
  function closeNo() { const m = $('#job-no'); if (m) m.remove(); document.removeEventListener('keydown', onEsc, true); }
  function onEsc(e) { if (e.key === 'Escape') { e.stopPropagation(); closeNo(); } }

  function yoursBox(y) {
    if (!y) return '<p class="jno__none">' + esc(T('مفيش مهام مستنياك دلوقتي.', 'Nothing is waiting for you right now.')) + '</p>';
    const title = yTitle(y);
    return '<div class="jno__yours"><span>' + esc(y.mine ? T('مهمتك إنت دلوقتي', 'Your own task right now') : T('المهمة دي محدش بيعملها. تعملها إنت؟', 'Nobody is doing this one. Will you?')) + '</span>' +
      '<b>' + esc(title) + '</b>' + (y.due_at ? '<small>' + esc(when(y.due_at)) + '</small>' : '') +
      '<button type="button" class="ibtn ibtn--go" data-go="' + esc(y.kind) + '" data-id="' + esc(y.id) + '" data-work="' + esc(y.work || '') + '"' + (y.mine ? '' : ' data-free') + '>' +
        esc(y.mine ? T('افتح مهمتي', 'Open my task') : doName(y.work)) + '</button></div>';
  }

  function showNo(head, line, extra, yours, noNone) {
    closeNo();
    const m = document.createElement('div');
    m.id = 'job-no'; m.className = 'jno'; m.setAttribute('role', 'alertdialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-labelledby', 'jno-h');
    m.innerHTML = '<div class="jno__card"><span class="jno__ic">' + icon('shield') + '</span>' +
      '<h2 id="jno-h">' + esc(head) + '</h2><p>' + line + '</p>' + (extra || '') + (yours || !noNone ? yoursBox(yours) : '') +
      '<button type="button" class="jno__ok" data-okno>' + esc(T('تمام', 'OK')) + '</button></div>';
    m.addEventListener('click', function (e) {
      if (e.target === m || e.target.closest('[data-okno]')) { closeNo(); return; }
      const g = e.target.closest('[data-go]');
      if (!g) return;
      closeNo();
      goTo(g.dataset.go, g.dataset.id, g.hasAttribute('data-free'), g.dataset.work);
    });
    document.body.appendChild(m);
    document.addEventListener('keydown', onEsc, true);
    DARAK.hydrateIcons(m);
    ($('[data-go]', m) || $('[data-okno]', m)).focus();
  }

  function goTo(kind, id, free, work) {
    if (!$('#desk-jobs')) { location.href = 'staff.html#' + (kind === 'client' ? 'lead=' + id : kind === 'ad' ? 'jobs' : 'job=' + id); return; }
    if (kind === 'ad') { tab('jobs'); claim(work, id); return; }
    if (kind === 'client') {
      if (!window.DARAK_CRM) return;
      tab('clients');
      if (!free) { DARAK_CRM.open(id); return; }
      C.deskLeadTake(id).then(function (r) {
        if (!r || !r.ok) { if (r && r.why === 'nottheirs') refused('client', id); else DARAK.toast(why(r)); load(); return; }
        DARAK.toast(T('العميل ده بقى معاك. كلّمه دلوقتي.', 'This client is with you now. Call them.'));
        load();
        DARAK_CRM.reload(true).then(function () { DARAK_CRM.open(id); });
      });
      return;
    }
    tab('jobs');
    if (free) { take(id); return; }
    S.open = Number(id); draw();
    const el = $('[data-job="' + id + '"]');
    if (el) el.scrollIntoView({ block: 'center' });
  }
  function tab(name) { if (DARAK_TEAM.on) DARAK_TEAM.go(name); }

  /** A job was refused: everything needed is in the answer. */
  function refusedJob(r) {
    const j = r.job || {}, who = nm(j.holder), t = '<b>' + esc(jobTitle(j)) + '</b>', o = r.other;
    /* The same work is fine -- on another advertisement. Offer one. */
    const again = o ? '<div class="jno__yours"><span>' + esc(T('نفس الشغل محتاجه إعلان تاني', 'Another advertisement needs the same work')) + '</span><b>' + esc(T(o.ar || o.en, o.en || o.ar)) + '</b>' +
      '<button type="button" class="ibtn ibtn--go" data-go="ad" data-id="' + esc(o.code) + '" data-work="' + esc(o.kind) + '" data-free>' + esc(doName(o.kind)) + '</button></div>' : '';
    if (o && r.yours && r.yours.kind === 'ad') r.yours = null;
    if (r.why === 'done') {
      showNo(T('المهمة دي خلصت', 'This task is already done'),
        t + ' ' + esc(T('خلّصها ', 'was done by ') + nm(j.done_by) + ' ' + when(j.done_at) + (j.status === 'check' ? T('، ومستنية مراجعة.', ' and is waiting for a check.') : '.')),
        (j.result ? '<blockquote>' + esc(j.result) + '</blockquote>' : '') + again, r.yours, !!again);
    } else if (r.why === 'exists') {
      showNo(T('المهمة دي مكتوبة قبل كده', 'This task already exists'),
        t + ' ' + esc(who ? T('مع ', 'is with ') + who + T('. مينفعش تتعمل مرتين.', '. It cannot be done twice.') : T('موجودة في القايمة ومحدش بدأها. اعملها من هناك بدل ما تكتبها تاني.', 'is in the list and nobody has started it. Do it from there instead of writing it again.')), again, r.yours, !!again);
    } else if (r.why === 'dropped') {
      showNo(T('المهمة دي اتلغت', 'This task was cancelled'), t + (j.result ? ' ' + esc(j.result) : ''), '', r.yours);
    } else if (r.why === 'free') {
      showNo(T('المهمة دي مش باسمك', 'This task is not in your name'), t + ' ' + esc(T('دوس «هعملها أنا» الأول، وبعد ما تخلص قول خلّصتها.', 'Press "I will do it" first, then say it is done when it is.')), '', r.yours);
    } else {
      showNo(T('المهمة دي مع زميلك', 'A colleague is doing this'),
        t + ' ' + esc(T('مع ', 'is with ') + who + (j.taken_at ? T(' من ', ' for ') + span(Date.now() - new Date(j.taken_at)) : '') + T('. مينفعش اتنين يعملوا نفس المهمة.', '. Two people cannot do the same task.')), again, r.yours, !!again);
    }
  }

  /** A client, a unit or a request belongs to somebody else. Asks whose. */
  function refused(kind, ref) {
    if (!C || !C.deskWhoseJob) return;
    C.deskWhoseJob(kind, ref).then(function (r) {
      if (!r || !r.ok) { DARAK.toast(why(r)); return; }
      const W = { client: ['العميل ده', 'This client'], unit: ['الوحدة دي', 'This unit'], request: ['طلب المالك ده', 'This owner\u2019s request'] }[kind] || ['ده', 'This'];
      showNo(T('ده مع زميلك', 'This is with a colleague'),
        '<b>' + esc(T(W[0], W[1])) + (r.title ? ' (' + esc(r.title) + ')' : '') + '</b> ' +
        esc((r.holder ? T('مع ', 'is with ') + nm(r.holder) : T('مع زميل', 'is with a colleague')) +
          (r.since ? T(' من ', ' for ') + span(Date.now() - new Date(r.since)) : '') +
          T('. لو محتاج حاجة كلّمه هو.', '. If you need something, ask them.')), '', r.yours);
    });
  }

  /** The unit is in the inventory already: never the same advert twice. */
  function twin(t) {
    if (!t) return;
    showNo(T('الإعلان ده عندنا قبل كده', 'We already have this advertisement'),
      '<b>' + esc(T(t.ar || t.en, t.en || t.ar)) + '</b> #' + esc(t.code) + ' ' + esc(T('مع ', 'is with ') + (DARAK_PEOPLE.agent(t.agent) || T('المكتب', 'the office')) +
        (t.by === 'owner' ? T('، بنفس رقم المالك ونفس المساحة', ', same owner\u2019s number and same area') : T('، بنفس المبنى والمساحة والسعر', ', same building, area and price')) +
        T('. مينفعش نفس الإعلان يتعمل مرتين.', '. The same advertisement is never made twice.')),
      '<a class="ibtn ibtn--go" href="inventory.html#unit=' + esc(t.code) + '" onclick="setTimeout(function(){location.reload()},0)">' + esc(T('افتح الإعلان الموجود', 'Open the one we have')) + '</a>', null, true);
  }

  /* --------------------------------------------------------------- loading */
  function load() {
    if (!C || !C.atDesk || !C.atDesk() || !C.deskJobs) return Promise.resolve();
    return C.deskJobs().then(function (r) {
      if (!r || !r.ok) { S.err = r || { why: 'offline' }; } else { S.d = r; S.err = null; }
      draw();
      if (S.d && !S.d.my_job.main && !S.d.my_job.ask && !$('#job-ask') && $('#desk-jobs')) ask(false);
    });
  }

  function answer(p, msg) {
    return p.then(function (r) {
      if (r && r.ok) {
        if (msg) DARAK.toast(msg);
        S.form = null; S.story = {};
      } else if (r && r.job) { refusedJob(r); S.form = null; }
      else { DARAK.toast(why(r)); return r; }
      return load().then(function () { return r; });
    });
  }
  function take(id) {
    return answer(C.deskJobTake(id), T('المهمة بقت باسمك. لما تخلص دوس «خلّصتها».', 'The task is in your name. Press "Done" when it is.'))
      .then(function (r) { if (r && r.ok) { S.open = Number(id); draw(); } });
  }

  function claim(kind, code) {
    return answer(C.deskJobClaim(kind, code, KIND[kind][0]), T('المهمة بقت باسمك. لما تخلص دوس «خلّصتها».', 'The task is in your name. Press "Done" when it is.'))
      .then(function (r) {
        if (!r || !r.ok) return;
        S.open = r.job.id; draw();
        const el = $('[data-job="' + r.job.id + '"]'); if (el) el.scrollIntoView({ block: 'center' });
      });
  }

  /* ------------------------------------------------- "what is your job?"

     First sign-in: it does not close until it is answered, because every
     list in the desk is built from the answer. Later it is a normal box. */
  function ask(again) {
    const mj = S.d.my_job, me = S.d.people.filter(function (p) { return p.person === S.d.me; })[0];
    const old = $('#job-ask'); if (old) old.remove();
    const m = document.createElement('div');
    m.id = 'job-ask'; m.className = 'jno jask'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-labelledby', 'jask-h');
    const first = mj.main || (S.d.role === 'agent' ? '' : 'manage');
    m.innerHTML = '<form class="jno__card jask__card"><h2 id="jask-h">' + esc(T('شغلك الأساسي إيه', 'What is your main job') + (me ? T(' يا ', ', ') + nm(me).split(' ')[0] : '') + T('؟', '?')) + '</h2>' +
      '<p>' + esc(S.d.role === 'owner' ? T('من إجابتك هنرتّب لك المطلوب منك كل يوم.', 'Your answer builds the list of what you should do each day.') : T('إجابتك بتروح لصاحب المكتب يأكّدها، وبعدها بتظهر لك مهام شغلك بس. بعد التأكيد التغيير من عنده.', 'Your answer goes to the owner to confirm. After that you see the tasks of your own job only, and the owner is the one who changes it.')) + '</p>' +
      '<div class="jask__g" role="radiogroup">' + Object.keys(MAIN).map(function (k) {
        return '<label class="jask__o"><input type="radio" name="main" value="' + k + '"' + (k === first ? ' checked' : '') + '><span>' + icon(MAIN[k][2]) + '<b>' + esc(mainName(k)) + '</b></span></label>';
      }).join('') + '</div>' +
      '<fieldset class="jask__also"><legend>' + esc(T('بتساعد في إيه كمان؟ (اختياري)', 'What else do you help with? (optional)')) + '</legend>' + Object.keys(MAIN).map(function (k) {
        return '<label class="chip2"><input type="checkbox" name="also" value="' + k + '"' + (mj.also && mj.also.indexOf(k) >= 0 ? ' checked' : '') + '> ' + esc(mainName(k)) + '</label>';
      }).join('') + '</fieldset>' +
      '<label class="logf__row"><span class="logf__l">' + esc(T('حاجة تانية بتعملها ومش مكتوبة هنا؟ (اختياري)', 'Anything you do that is not here? (optional)')) + '</span><textarea class="input" name="note" rows="2" maxlength="500">' + esc(mj.note || '') + '</textarea></label>' +
      '<small class="err" data-jerr hidden></small>' +
      '<button class="btn btn--gold" type="submit">' + esc(S.d.role === 'owner' ? T('رتّب لي شغلي', 'Build my list') : T('ابعتها لصاحب المكتب', 'Send to the owner')) + '</button>' +
      (again ? '<button class="jno__ok" type="button" data-okask>' + esc(T('سيبها زي ما هي', 'Leave it as it is')) + '</button>' : '') + '</form>';
    m.addEventListener('click', function (e) { if (again && (e.target === m || e.target.closest('[data-okask]'))) m.remove(); });
    m.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.stopPropagation(); if (again) m.remove(); }
      if (e.key !== 'Tab') return;
      const f = $$('input, textarea, button', m), a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    });
    m.addEventListener('submit', function (e) {
      e.preventDefault();
      const d = new FormData(e.target), err = $('[data-jerr]', m), go = $('[type=submit]', m);
      if (!d.get('main')) { err.textContent = why({ why: 'nomain' }); err.hidden = false; return; }
      go.disabled = true;
      C.deskMyJobSet(d.get('main'), d.getAll('also'), d.get('note')).then(function (r) {
        go.disabled = false;
        if (!r || !r.ok) { err.textContent = why(r); err.hidden = false; return; }
        if (r.asked) { m.remove(); DARAK.toast(T('اتبعتت لصاحب المكتب. أول ما يأكّد هتظهر لك مهامك.', 'Sent to the owner. Your tasks appear once it is confirmed.')); load(); return; }
        load().then(function () { built(m, d.get('main')); });
      });
    });
    document.body.appendChild(m);
    DARAK.hydrateIcons(m);
    ($('[name=main]:checked', m) || $('[name=main]', m)).focus();
  }

  /* The answer, turned into a list -- shown straight away. */
  function built(m, main) {
    const n = S.d.work.filter(function (w) { return w.ads.length; });
    m.innerHTML = '<div class="jno__card jask__card"><span class="jno__ic jno__ic--ok">' + icon(MAIN[main][2]) + '</span><h2>' + esc(T('ده شغلك: ', 'Your job: ') + mainName(main)) + '</h2>' +
      '<ul class="jask__do">' + MAIN[main][3].map(function (x) { return '<li>' + icon('check') + '<span>' + esc(T(x[0], x[1])) + '</span></li>'; }).join('') + '</ul>' +
      (n.length ? '<p>' + esc(T('مستنيك دلوقتي: ', 'Waiting for you now: ')) + n.map(function (w) { return '<b>' + w.ads[0].left + '</b> ' + esc(kindName(w.kind)); }).join(' · ') + '</p>' : '') +
      '<p class="u-small u-muted">' + esc(T('كل مهمة ليها واحد بس. لو زميلك بدأها قبلك، اعمل واحدة تانية.', 'Each task has one person. If a colleague started it first, do another one.')) + '</p>' +
      '<button class="btn btn--gold" type="button">' + esc(T('يلا نبدأ', 'Start')) + '</button></div>';
    DARAK.hydrateIcons(m);
    const b = $('button', m);
    b.addEventListener('click', function () { m.remove(); tab('jobs'); const w = $('.jwork'); if (w) w.scrollIntoView({ block: 'start' }); });
    b.focus();
  }

  /* --------------------------------------------------------------- drawing */
  function workPanel() {
    const mj = S.d.my_job;
    if (!mj.main && mj.ask) return '<section class="panel jwork"><h2>' + esc(T('مستنيين صاحب المكتب يأكّد شغلك', 'Waiting for the owner to confirm your job')) + '</h2><p class="panel__note">' + esc(T('إنت قلت: ', 'You said: ') + mainName(mj.ask) + T('. أول ما يأكّد، المهام بتاعتك هتظهر هنا. لحد ساعتها تقدر تشتغل على العملاء والمواعيد عادي.', '. Once it is confirmed your tasks show here. Until then clients and appointments work as normal.')) + '</p></section>';
    if (!mj.main) return '<section class="panel jwork"><h2>' + esc(T('لسه مقلتش شغلك إيه', 'You have not said what your job is')) + '</h2><button class="ibtn ibtn--go" type="button" data-jask>' + esc(T('قول شغلك إيه', 'Say what you do')) + '</button></section>';
    const W = S.d.work;
    let on = W.filter(function (w) { return w.kind === S.kind && w.ads.length; })[0] || W.filter(function (w) { return w.ads.length; })[0];
    const from = on ? (S.from || 0) % on.ads.length : 0;
    const show = on ? on.ads.slice(from, from + 4) : [];
    return '<section class="panel jwork"><header class="panel__h"><h2>' + esc(T('إعلانات محتاجة شغل منك', 'Adverts that need work from you')) + '</h2><span class="chip2">' + icon(MAIN[mj.main][2]) + esc(mainName(mj.main)) + '</span>' +
        (S.d.may.rules ? '<button class="jwork__ch" type="button" data-jask>' + esc(T('غيّر شغلي', 'Change my job')) + '</button>' : '') + '</header>' +
      (on ? '<p class="panel__note">' + esc(T('دي وحدات معروضة عندنا ومحتاجة: ', 'These are units we have listed, and they need: ') + kindName(on.kind) + T('. دوس «', '. Press "') + doName(on.kind) + T('» على اللي هتعمله، فاسمك يتكتب عليه ومحدش يكرّر نفس الشغل. الوحدة نفسها مبتتغيرش ولسه معروضة للبيع.', '" on the one you will do: your name goes on it and nobody repeats the work. The unit itself does not change and stays listed.')) + '</p>' : '') +
      '<ul class="jwork__do">' + MAIN[mj.main][3].map(function (x) { return '<li>' + icon('check') + '<span>' + esc(T(x[0], x[1])) + '</span></li>'; }).join('') + '</ul>' +
      (W.length ? '<div class="jwork__k">' + W.map(function (w) {
        return '<button type="button" class="chip2" data-jkind="' + w.kind + '" aria-pressed="' + (on === w) + '"' + (w.ads.length ? '' : ' disabled') + '>' + esc(kindName(w.kind)) + ' <b>' + (w.ads.length ? w.ads[0].left : 0) + '</b></button>';
      }).join('') + '</div>' : '') +
      (on ? '<ul class="jads">' + show.map(function (a) {
        const t = DARAK.arabicOf(T(a.ar || a.en, a.en || a.ar));
        const note = a.kind === 'confirm' ? T('إعلانها اتشال من المواقع. اسأل المالك.', 'Its advert came down on the portals. Ask the owner.')
          : a.kind === 'photos' ? T('عليها ', 'It has ') + a.nimg + T(' صور بس', ' photos only')
          : a.kind === 'price' ? T('معروضة من ', 'Listed since ') + a.since : '#' + a.code;
        return '<li class="jad"><img src="' + esc(DARAK.photoUrl({ pref: a.pref, imgs: a.img ? [a.img] : [] }, 0)) + '" alt="" loading="lazy" width="96" height="72"><div><a href="inventory.html#unit=' + esc(a.code) + '">' + esc(t) + '</a><small>' + esc(note) + (a.agent ? ' · ' + esc(DARAK_PEOPLE.agent(a.agent)) : '') + '</small></div>' +
          '<button type="button" class="ibtn ibtn--go" data-jclaim="' + esc(a.kind) + '" data-code="' + esc(a.code) + '">' + esc(doName(a.kind)) + '</button></li>';
      }).join('') + '</ul>' + (on.ads.length > 4 ? '<button type="button" class="ibtn" data-jmore>' + esc(T('إعلانات تانية', 'Other adverts')) + '</button>' : '')
        : W.length ? '<p class="wsempty">' + icon('checkcircle') + esc(T('مفيش إعلان محتاج منك حاجة دلوقتي.', 'No advertisement needs you right now.')) + '</p>' : '') + '</section>';
  }

  /* How we know a finished job was really done. */
  const PROOF = { system: ['اتأكد من النظام', 'Checked by the system'], link: ['عليه لينك', 'Has a link'], checked: ['راجعه زميل', 'Checked by a colleague'], said: ['بكلمته بس', 'Their word only'] };
  function proof(j) { const p = j.status === 'done' && PROOF[j.proof]; return p ? '<span class="jproof jproof--' + j.proof + '">' + icon(j.proof === 'said' ? 'user' : 'shield') + esc(T(p[0], p[1])) + '</span>' : ''; }
  function late(j) { return j.status === 'taken' && j.due_at && new Date(j.due_at) < new Date(); }

  function card(j) {
    const mine = j.holder && j.holder.person === S.d.me;
    const boss = S.d.may.give, on = S.open === j.id, act = [];
    const b = function (what, a, e, go) { return '<button type="button" class="ibtn' + (go ? ' ibtn--go' : '') + '" data-jdo="' + what + '" data-id="' + j.id + '">' + esc(T(a, e)) + '</button>'; };
    if (j.status === 'open') {
      act.push('<button type="button" class="ibtn ibtn--go" data-jtake="' + j.id + '">' + icon('user') + '<span>' + esc(doName(j.kind)) + '</span></button>');
      if (boss) act.push(b('give', 'ادّيها لحد من الفريق', 'Give to somebody'));
      if (boss || (j.created_by && j.created_by.person === S.d.me)) act.push(b('drop', 'الغيها', 'Cancel'));
    } else if (j.status === 'taken' && mine) {
      if (j.kind === 'confirm') act.push(b('yes', 'لسه متاحة', 'Still available', true), b('gone', 'مش متاحة', 'No longer available'));
      else act.push(b('done', 'خلّصتها', 'Done', true));
      act.push(b('give', 'سلّمها لزميل', 'Hand to a colleague'), b('back', 'مش هقدر أعملها', 'I cannot do it'));
    } else if (j.status === 'taken') {
      /* The button is there on purpose. Hiding it would hide the rule; the
         person who presses it is told whose job it is and what theirs is. */
      act.push('<button type="button" class="ibtn" data-jtake="' + j.id + '">' + esc(T('مين بيعملها؟', 'Who is doing it?')) + '</button>');
      if (boss) act.push(b('give', 'انقلها لحد تاني', 'Reassign'), b('drop', 'الغيها', 'Cancel'));
    } else if (j.status === 'check' && (boss || (j.created_by && j.created_by.person === S.d.me)) && !(j.done_by && j.done_by.person === S.d.me)) {
      act.push(b('ok', 'تمام، اتقفلت', 'Approve', true), b('redo', 'رجّعها تتعمل صح', 'Send back'));
    }

    const about = j.about_kind === 'unit'
      ? '<a class="job__about" href="inventory.html#unit=' + esc(j.about_ref) + '">' + icon('key') + esc(T('وحدة ', 'Unit ') + j.about_ref) + '</a>'
      : j.about_kind === 'client' ? '<span class="job__about">' + icon('user') + esc(T('عميل ', 'Client ') + '#' + j.about_ref) + '</span>' : '';
    const dueTxt = !j.due_at ? '' : late(j)
      ? '<span class="job__due job__due--late">' + icon('clock') + esc(T('متأخرة ', 'Late by ') + span(Date.now() - new Date(j.due_at))) + '</span>'
      : '<span class="job__due">' + icon('clock') + esc(when(j.due_at)) + '</span>';
    const who = j.status === 'done' || j.status === 'check'
      ? T('خلّصها ', 'Done by ') + nm(j.done_by) + ' · ' + when(j.done_at)
      : j.status === 'dropped' ? T('ألغاها ', 'Cancelled by ') + nm(j.done_by)
      : j.holder ? (mine ? T('معاك إنت', 'With you') : T('مع ', 'With ') + nm(j.holder)) + (j.taken_at ? T(' من ', ' for ') + span(Date.now() - new Date(j.taken_at)) : '')
      : T('محدش بدأها لسه', 'Nobody has started it');

    return '<li class="job job--' + esc(j.status) + (late(j) ? ' job--late' : '') + (mine ? ' job--mine' : '') + '" data-job="' + j.id + '">' +
      '<div class="job__top"><button type="button" class="job__t" data-jopen="' + j.id + '" aria-expanded="' + on + '">' + esc(jobTitle(j)) + '</button>' +
        proof(j) + (j.priority === 1 ? '<span class="job__p">' + esc(T(PRI[1][0], PRI[1][1])) + '</span>' : '') + '</div>' +
      '<div class="job__meta"><span class="job__who">' + (j.holder ? '<span class="face">' + esc(nm(j.holder).trim().charAt(0)) + '</span>' : '') + esc(who) + '</span>' + dueTxt + about + '</div>' +
      (j.result && j.status !== 'open' && j.status !== 'taken' ? '<p class="job__res">' + esc(j.result) + '</p>' : '') +
      (on ? '<div class="job__more">' + (j.detail ? '<p>' + esc(j.detail) + '</p>' : '') +
        '<p class="u-muted u-small">' + esc(T('كتبها ', 'Written by ') + nm(j.created_by) + ' · ' + when(j.created_at) + (j.needs_check ? T(' · محتاجة مراجعة بعد ما تخلص', ' · needs a check when done') : '')) + '</p>' +
        '<ol class="job__log" data-jlog="' + j.id + '"></ol></div>' : '') +
      (act.length ? '<div class="acts">' + act.join('') + '</div>' : '') +
      (S.form && S.form.id === j.id ? miniForm(j) : '') +
    '</li>';
  }

  function peopleOptions(skip) {
    return '<option value="">' + esc(T('اختار الاسم', 'Choose a name')) + '</option>' + S.d.people.filter(function (p) { return p.person !== skip; }).map(function (p) {
      return '<option value="' + esc(p.person) + '">' + esc(nm(p) + ' — ' + p.holds + T(' مهمة', ' tasks') + ' · ' + p.clients + T(' عميل', ' clients') + (p.late ? ' · ' + p.late + T(' متأخر', ' late') : '')) + '</option>';
    }).join('');
  }

  function miniForm(j) {
    const w = S.form.what;
    const Q = {
      yes:  ['ملاحظة (اختياري)', 'A note (optional)', 'السعر اتغيّر؟ المالك قال إيه؟', 'Did the price change? What did the owner say?', 'أيوه، لسه متاحة', 'Yes, still available'],
      gone: ['ملاحظة (اختياري)', 'A note (optional)', 'اتباعت؟ اتأجرت؟ المالك غيّر رأيه؟', 'Sold? Rented? Changed their mind?', 'مش متاحة، شيلها من الموقع', 'Gone, take it off the site'],
      done: ['حصل إيه؟', 'What happened?', 'النتيجة، والمطلوب بعد كده لو فيه', 'The result, and what is needed next if anything', 'خلّصتها', 'Finish it'],
      back: ['مش هتقدر تعملها ليه؟', 'Why can you not do it?', 'عشان اللي يعملها بعدك يفهم', 'So whoever does it next understands', 'رجّعها للقايمة', 'Put it back in the list'],
      give: ['السبب', 'Why?', 'وصلت لفين، وفاضل إيه', 'Where it stands, and what is left', 'سلّمها', 'Hand it over'],
      ok:   ['ملاحظة (اختياري)', 'A note (optional)', '', '', 'تمام، اقفلها', 'Approve and close'],
      redo: ['إيه اللي ناقص؟', 'What is missing?', '', '', 'رجّعها', 'Send back'],
      drop: ['بتلغيها ليه؟', 'Why cancel it?', '', '', 'الغيها', 'Cancel the task']
    }[w];
    return '<form class="job__form" data-jform="' + j.id + '">' +
      (w === 'give' ? '<label class="logf__row"><span class="logf__l">' + esc(T('لمين؟ (قدام كل اسم اللي معاه دلوقتي)', 'To whom? (each name shows what they hold)')) + '</span><select class="input input--sm" name="person" required>' + peopleOptions(j.holder && j.holder.person) + '</select></label>' : '') +
      '<label class="logf__row"><span class="logf__l">' + esc(T(Q[0], Q[1])) + '</span><textarea class="input" rows="2" name="note" maxlength="2000" placeholder="' + esc(T(Q[2], Q[3])) + '"></textarea></label>' +
      '<div class="acts"><button class="ibtn ibtn--go" type="submit">' + esc(T(Q[4], Q[5])) + '</button><button class="ibtn" type="button" data-jcancel>' + esc(T('لأ، سيبها', 'Never mind')) + '</button><small class="err" data-jerr hidden></small></div></form>';
  }

  function addForm() {
    const boss = S.d.may.give;
    return '<form class="logf job-new" data-jnew><h2>' + esc(T('مهمة جديدة', 'New task')) + '</h2><p class="panel__note">' + esc(T('اكتب حاجة محتاجة تتعمل، واختار مين يعملها. بتظهر عنده في «المهام»، ولما تخلص بيكتب عملها إزاي.', 'Write something that needs doing and choose who does it. It shows in their Tasks, and when it is finished they write how.')) + '</p>' +
      '<label class="logf__row"><span class="logf__l">' + esc(T('نوع الشغل', 'Kind of work')) + '</span><select class="input input--sm" name="kind"><option value="">' + esc(T('حاجة تانية، هكتبها', 'Something else, I will write it')) + '</option>' +
        Object.keys(KIND).map(function (k) { return '<option value="' + k + '">' + esc(kindName(k)) + '</option>'; }).join('') + '</select></label>' +
      '<label class="logf__row"><span class="logf__l">' + esc(T('المهمة إيه؟ اكتبها في سطر', 'What is the task? One line')) + '</span><input class="input" name="title" maxlength="160" required placeholder="' + esc(T('صوّر الشقة من جديد', 'Take new photos of the flat')) + '"></label>' +
      '<label class="logf__row"><span class="logf__l">' + esc(T('تفاصيل (اختياري)', 'Details (optional)')) + '</span><textarea class="input" name="detail" rows="2" maxlength="2000"></textarea></label>' +
      '<div class="logf__grid">' +
        '<label class="logf__row"><span class="logf__l">' + esc(T('كود الوحدة (لو عن وحدة)', 'Unit code (if about a unit)')) + '</span><input class="input input--sm" name="unit" inputmode="numeric" dir="ltr"></label>' +
        '<label class="logf__row"><span class="logf__l">' + esc(T('تخلص إمتى', 'Due')) + '</span><input class="input input--sm" type="datetime-local" name="due"></label>' +
        '<label class="logf__row"><span class="logf__l">' + esc(T('أهميتها', 'How urgent')) + '</span><select class="input input--sm" name="priority">' +
          [2, 1, 3].map(function (k) { return '<option value="' + k + '">' + esc(T(PRI[k][0], PRI[k][1])) + '</option>'; }).join('') + '</select></label>' +
        '<label class="logf__row"><span class="logf__l">' + esc(T('مين يعملها؟', 'Who does it?')) + '</span><select class="input input--sm" name="person">' +
          (boss ? peopleOptions().replace(/^<option value="">[^<]*/, '<option value="">' + esc(T('أي حد فاضي من الفريق', 'Anyone who is free')))
                : '<option value="">' + esc(T('أي حد فاضي من الفريق', 'Anyone who is free')) + '</option><option value="' + esc(S.d.me) + '">' + esc(T('أنا', 'Me')) + '</option>') + '</select></label>' +
      '</div>' +
      '<label class="check"><input type="checkbox" name="check"><span>' + esc(T('لازم حد تاني يراجعها قبل ما تتقفل', 'Somebody else must check it before it closes')) + '</span></label>' +
      '<div class="acts"><button class="ibtn ibtn--go" type="submit">' + esc(T('احفظ', 'Save')) + '</button><button class="ibtn" type="button" data-jcancel>' + esc(T('الغي', 'Cancel')) + '</button><small class="err" data-jerr hidden></small></div></form>';
  }

  function group(title, note, list, empty) {
    if (!list.length && !empty) return '';
    return '<section class="panel"><header class="panel__h"><h2>' + esc(title) + '</h2><b class="cnt">' + list.length + '</b></header>' +
      (note ? '<p class="panel__note">' + esc(note) + '</p>' : '') +
      (list.length ? '<ul class="jobs">' + list.map(card).join('') + '</ul>' : '<p class="wsempty">' + icon('checkcircle') + esc(empty) + '</p>') + '</section>';
  }

  function drawStrip() {
    const host = $('#desk-next');
    if (!host) return;
    const y = S.d && S.d.yours;
    host.hidden = !y;
    if (!y) return;
    const title = yTitle(y);
    const isLate = y.due_at && new Date(y.due_at) < new Date();
    host.innerHTML = '<span class="nextup__k">' + esc(y.mine ? T('ابدأ بدي', 'Start with this') : T('محدش بيعملها، تعملها إنت؟', 'Nobody is on it. Will you?')) + '</span>' +
      '<b>' + esc(title) + '</b>' + (y.due_at ? '<small class="' + (isLate ? 'is-late' : '') + '">' + esc((isLate ? T('متأخر · ', 'late · ') : '') + when(y.due_at)) + '</small>' : '') +
      '<button type="button" class="ibtn ibtn--go" data-go="' + esc(y.kind) + '" data-id="' + esc(y.id) + '" data-work="' + esc(y.work || '') + '"' + (y.mine ? '' : ' data-free') + '>' + esc(y.mine ? T('افتحها', 'Open it') : doName(y.work)) + '</button>';
  }

  function draw() {
    drawStrip();
    const host = $('#desk-jobs');
    if (!host) return;
    if (!S.d) {
      host.innerHTML = S.err ? '<div class="panel"><p class="wsempty">' + esc(why(S.err)) + '</p></div>' : '<div class="skel"><span></span><span></span></div>';
      return;
    }
    const home = $('#home-work');
    if (home) {
      /* Somebody whose job is clients sees their clients first; somebody
         whose job is adverts sees the adverts first. */
      const m = S.d.my_job.main;
      home.innerHTML = m && S.d.work.some(function (w) { return w.ads.length; }) ? workPanel() : '';
      home.classList.toggle('is-second', /^(sales|rent|desk|manage)$/.test(m || ''));
      DARAK.hydrateIcons(home);
    }
    const J = S.d.jobs, me = S.d.me;
    const is = function (st) { return J.filter(function (j) { return j.status === st; }); };
    const mine = is('taken').filter(function (j) { return j.holder.person === me; });
    const theirs = is('taken').filter(function (j) { return j.holder.person !== me; });
    const done = is('done').concat(is('dropped')).sort(function (a, b) { return new Date(b.done_at) - new Date(a.done_at); });
    host.innerHTML =
      '<div class="job-bar"><button type="button" class="btn btn--sm btn--gold" data-jadd>' + icon('plus') + '<span>' + esc(T('مهمة جديدة', 'New task')) + '</span></button></div>' +
      (S.adding ? addForm() : '') +
      /* What somebody already holds comes before what they could pick up. */
      (mine.length ? '<div class="jobgrid">' + group(T('مهامي', 'My tasks'), '', mine) + '</div>' : '') + workPanel() +
      '<div class="jobgrid">' +
        (mine.length ? '' : group(T('مهامي', 'My tasks'), '', mine, T('مفيش مهام باسمك دلوقتي.', 'No tasks in your name right now.'))) +
        group(T('محتاجة حد يعملها', 'Needs somebody'), '', is('open'), T('مفيش مهام مستنية حد.', 'No task is waiting for somebody.')) +
        group(T('خلصت ومستنية مراجعة', 'Finished, waiting for a check'), T('لازم يراجعها حد غير اللي عملها.', 'Somebody other than the person who did it must check.'), is('check')) +
        group(T('زمايلك بيعملوها', 'Colleagues are on these'), '', theirs) +
        group(T('خلصت في آخر 14 يوم', 'Finished, last 14 days'), '', done.slice(0, 20)) +
      '</div>' +
      (S.d.may.rules ? '<form class="panel job-rule" data-jrule><h2>' + esc(T('قاعدة العميل المنسي', 'The forgotten client rule')) + '</h2>' +
        '<label class="check"><input type="checkbox" name="on"' + (S.d.rules.return_on ? ' checked' : '') + '><span>' + esc(T('لو حد خد عميل ومكلّمهوش، العميل يرجع متاح للكل بعد', 'If somebody takes a client and never contacts them, hand the client back to everybody after')) + '</span></label>' +
        '<input class="input input--sm" type="number" name="hours" min="1" max="60" value="' + S.d.rules.return_hours + '" aria-label="' + esc(T('ساعات', 'hours')) + '"> <span>' + esc(T('ساعات شغل (السبت لحد الخميس، 10 ص لـ 9 م)', 'working hours (Saturday to Thursday, 10am to 9pm)')) + '</span>' +
        '<button class="ibtn" type="submit">' + esc(T('احفظ', 'Save')) + '</button></form>' : '');
    DARAK_TEAM.count('jobs', mine.length + (S.d.may.give ? is('check').length : 0));
    DARAK_TEAM.cal();
    DARAK.hydrateIcons(host);
    if (S.open) story(S.open);
  }

  const LOG = {
    'new': ['كتبها', 'wrote it'], take: ['بدأ فيها', 'started it'], give: ['سلّمها لـ ', 'gave it to '], back: ['رجّعها للقايمة', 'put it back'],
    done: ['خلّصها', 'finished it'], ok: ['راجعها ووافق', 'checked and approved'], redo: ['رجّعها تتعمل صح', 'sent it back'], drop: ['ألغاها', 'cancelled it']
  };
  function story(id) {
    const box = $('[data-jlog="' + id + '"]');
    if (!box) return;
    const put = function (rows) {
      box.innerHTML = rows.map(function (l) {
        const w = LOG[l.what] || [l.what, l.what];
        return '<li><b>' + esc(nm(l.who)) + '</b> ' + esc(T(w[0], w[1]) + (l.what === 'give' ? nm(l.to) : l.what === 'new' && l.to ? T(' وسلّمها لـ ', ' and gave it to ') + nm(l.to) : '')) +
          (l.note ? ' — ' + esc(l.note) : '') + ' <small>' + esc(when(l.at)) + '</small></li>';
      }).join('');
    };
    if (S.story[id]) { put(S.story[id]); return; }
    C.deskJobStory(id).then(function (r) { if (r && r.ok && r.log) { S.story[id] = r.log; const b = $('[data-jlog="' + id + '"]'); if (b) put(r.log); } });
  }

  /* ---------------------------------------------------------------- wiring */
  function wire() {
    const host = $('#desk-jobs'), strip = $('#desk-next');
    if (strip) strip.addEventListener('click', function (e) {
      const g = e.target.closest('[data-go]');
      if (g) goTo(g.dataset.go, g.dataset.id, g.hasAttribute('data-free'), g.dataset.work);
    });
    /* The same buttons on Home and on My record as on this page. */
    document.addEventListener('click', function (e) {
      const t = e.target;
      if (!t.closest('#desk-jobs, #home-work, #t-me')) return;
      let b;
      if ((b = t.closest('[data-jclaim]'))) { b.disabled = true; claim(b.dataset.jclaim, b.dataset.code); }
      else if (t.closest('[data-jask]')) ask(!!S.d.my_job.main);
      else if ((b = t.closest('[data-jkind]'))) { S.kind = b.dataset.jkind; S.from = 0; draw(); }
      else if (t.closest('[data-jmore]')) { S.from = (S.from || 0) + 4; draw(); }
      else if ((b = t.closest('[data-jtake]'))) { b.disabled = true; take(b.dataset.jtake); }
      else if ((b = t.closest('[data-jdo]'))) {
        S.form = { id: Number(b.dataset.id), what: b.dataset.jdo }; draw();
        const f = $('[data-jform] select, [data-jform] textarea', host); if (f) f.focus();
      }
      else if (t.closest('[data-jcancel]')) { S.form = null; S.adding = false; draw(); }
      else if (t.closest('[data-jadd]')) { S.adding = !S.adding; draw(); const f = $('[data-jnew] [name=title]', host); if (f) f.focus(); }
      else if ((b = t.closest('[data-jopen]'))) { const id = Number(b.dataset.jopen); S.open = S.open === id ? null : id; draw(); }
    });
    document.addEventListener('change', function (e) {
      if (!e.target.closest('#desk-jobs')) return;
      const t = e.target;
      if (t.name === 'kind' && t.form && t.form.hasAttribute('data-jnew')) {
        const was = Object.keys(KIND).some(function (k) { return t.form.title.value === kindName(k); });
        if (t.value && (!t.form.title.value || was)) t.form.title.value = kindName(t.value);
      }
    });
    host.addEventListener('submit', function (e) {
      e.preventDefault();
      const f = e.target, d = new FormData(f), err = $('[data-jerr]', f);
      const go = $('[type=submit]', f);
      go.disabled = true;
      const fail = function (r) { go.disabled = false; if (r && !r.ok && !r.job && err) { err.textContent = why(r); err.hidden = false; } };
      if (f.hasAttribute('data-jform')) {
        const w = S.form.what;
        (w === 'yes' || w === 'gone' ? C.deskJobAnswer(f.dataset.jform, w === 'yes', d.get('note')) : C.deskJobDo(f.dataset.jform, w, d.get('note'), d.get('person'))).then(function (r) {
          if (r && !r.ok && !r.job) { fail(r); return; }
          answer(Promise.resolve(r), { done: T('خلصت. تسلم إيدك.', 'Done. Well done.'), yes: T('اتأكدت. التنبيه اتشال من الموقع.', 'Confirmed. The notice is off the site.'), gone: T('اتشالت من الموقع.', 'It is off the site.'), back: T('رجعت للقايمة', 'It is back in the list'), give: T('اتسلّمت', 'Handed over'),
            ok: T('اتقفلت', 'Closed'), redo: T('رجعت لصاحبها', 'Sent back'), drop: T('اتلغت', 'Cancelled') }[w]);
        });
      } else if (f.hasAttribute('data-jnew')) {
        const unit = String(d.get('unit') || '').replace(/[٠-٩]/g, function (c) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(c); }).trim();
        C.deskJobAdd({ kind: d.get('kind') || null, title: d.get('title'), detail: d.get('detail'), about_kind: unit ? 'unit' : null, about_ref: unit || null,
                       priority: Number(d.get('priority')), due: fromLocal(d.get('due')), person: d.get('person') || null, check: !!d.get('check') }).then(function (r) {
          if (r && !r.ok && !r.job) { fail(r); return; }
          if (r && r.ok) S.adding = false; else go.disabled = false;
          answer(Promise.resolve(r), T('اتسجّلت', 'Saved'));
        });
      } else {
        C.deskRuleSet(!!d.get('on'), Number(d.get('hours'))).then(function (r) { go.disabled = false; answer(Promise.resolve(r), T('اتحفظت', 'Saved')); });
      }
    });
  }

  function start() {
    if (!$('#desk-jobs')) return;
    if (S.started) { draw(); return; }
    S.started = true;
    wire();
    draw();
    const fromHash = function () { const m = /#job=(\d+)/.exec(location.hash); if (m) goTo('job', m[1], false); };
    load().then(function () { fromHash(); if (location.hash === '#jobs') tab('jobs'); });
    window.addEventListener('hashchange', fromHash);
    setInterval(function () { if (!S.form && !S.adding && !$('#job-ask') && !document.hidden) load(); }, 60000);
  }

  return { start: start, load: load, refused: refused, twin: twin, main: mainName, mains: Object.keys(MAIN), mainIcon: function (m) { return MAIN[m] ? MAIN[m][2] : 'user'; }, kind: kindName, title: jobTitle,
           duties: function (m) { return MAIN[m] ? MAIN[m][3].map(function (x) { return T(x[0], x[1]); }) : []; },
           data: function () { return S.d; }, show: function (id) { goTo('job', id, false); } };
})();
