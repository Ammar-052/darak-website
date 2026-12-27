/* =============================================================================
   day.js -- THE DAY, AS THE DATABASE SAW IT (supabase/0015)

   Ammar: "I want the system to be absolute ... you cannot say I did while you
   didn't." So nothing on these screens is typed by the person it is about.
   What is finished is counted from work the database itself recorded; what is
   open is read from the jobs and clients that are still open.

     #day-card    Home: how far along today is, and what is still open
     #t-me        My record: the same facts the owner sees about me
     #owner-days  The owner's board: everybody, today and this month

   The attendance code is built and switched OFF. The owner turns it on from
   the board when the office knows who does what; until then the day opens by
   itself when somebody opens the team version, and nobody is asked anything.
   No page here mentions money.
   ========================================================================== */
window.DARAK_DAY = (function () {
  'use strict';
  const C = window.DARAK_CLOUD;
  const $ = function (s, r) { return (r || document).querySelector(s); };
  function ar() { return !!(window.I18N && I18N.lang === 'ar'); }
  function T(a, e) { return ar() ? a : e; }
  function esc(s) { return DARAK.esc(s == null ? '' : String(s)); }
  function icon(n) { return DARAK.icon(n); }
  function nm(p) { return p ? T(p.ar || p.en, p.en || p.ar) || '' : ''; }
  function loc() { return ar() ? 'ar-EG-u-nu-latn' : 'en-GB'; }
  function hm(t) { return t ? new Date(t).toLocaleTimeString(loc(), { timeZone: 'Africa/Cairo', hour: 'numeric', minute: '2-digit' }) : ''; }
  function dayWord(d, o) { return new Date(d + 'T12:00:00Z').toLocaleDateString(loc(), Object.assign({ timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }, o || {})); }
  const S = { d: null, b: null, days: 30, line: null, err: null, leaving: false, codeT: null };

  /* what counts as finished work, in words */
  const DID = {
    'lead-log': ['تواصل مع عميل', 'client contacts'], 'lead-new': ['عميل جديد اتسجّل', 'new clients recorded'], 'lead-add': ['عميل جديد اتسجّل', 'new clients recorded'],
    'lead-visit': ['معاينة اترتبت', 'viewings arranged'], 'job-done': ['مهمة خلصت', 'tasks finished'], 'job-ok': ['مهمة اتراجعت', 'tasks checked'], 'event-done': ['معاد تم', 'appointments kept'],
    'unit-new': ['وحدة جديدة', 'new units'], 'unit-edit': ['وحدة اتعدّلت', 'units updated'], 'unit-status': ['حالة وحدة اتغيّرت', 'unit statuses changed'],
    'unit-channels': ['نشر على المواقع', 'portal listings'], 'request-decide': ['رد على مالك', 'owner requests decided'], 'request-reply': ['رسالة لمالك', 'messages to owners'],
    'ad-out': ['إعلان نزل على موقع تاني', 'adverts put on other sites'], 'ad-down': ['إعلان اتشال من موقع تاني', 'adverts taken down elsewhere'],
    'deal-new': ['صفقة اتسجّلت', 'deals written'], 'duty-done': ['شغل يومي خلص', 'daily duties finished'], 'step-done': ['خطوة من الخطة خلصت', 'plan steps finished'], 'ad-check': ['مكان إعلان اتسجّل', 'advert positions recorded']
  };
  const HOW = {
    code: ['بالكود', 'with the code'], self: ['من غير كود (إدارة)', 'no code (management)'], outside: ['بره المكتب', 'outside the office'],
    silent: ['اشتغل من غير ما يسجّل', 'worked without signing in'], app: ['فتح نسخة الفريق', 'opened the team version']
  };
  const WHY = {
    needcode: ['اكتب الكود اللي على شاشة المكتب.', 'Type the code on the office screen.'], badcode: ['الكود غلط أو قديم. بيتغيّر كل دقيقة.', 'That code is wrong or old. It changes every minute.'],
    wait: ['محاولات كتير غلط. استنى عشر دقايق أو كلّم الإدارة.', 'Too many wrong tries. Wait ten minutes or ask management.'], short: ['اكتب السبب في جملة واضحة.', 'Write the reason in a clear sentence.'],
    norules: ['ده لصاحب المكتب بس.', 'Only the owner can do this.'], noreason: ['اكتب إيه المشكلة.', 'Write what the problem is.'], ownwork: ['مينفعش تحكم على يومك بنفسك.', 'You cannot judge your own day.'],
    hours: ['راجع الأرقام.', 'Check the numbers.'], gone: ['الجلسة قفلت. سجّل دخول تاني.', 'Your session closed. Sign in again.'], offline: ['مفيش نت. جرّب تاني.', 'No connection. Try again.']
  };
  /* every line the log can hold, as a person would say it */
  window.DARAK_SAYS = {
    'sign-in':        ['سجّل دخول',            'signed in'],
    'sign-out':       ['سجّل خروج',            'signed out'],
    'listing-add':    ['ضاف وحدة',             'added a unit'],
    'listing-edit':   ['عدّل وحدة',            'edited a unit'],
    'request-decide': ['اتخذ قرار في طلب',     'decided on a request'],
    'request-reply':  ['ردّ على مالك',          'replied to an owner'],
    'role-change':    ['غيّر دور',              'changed a role'],
    'enquiry-handle': ['ردّ على استفسار',      'handled an enquiry'],
    'photo-add':      ['رفع صور',              'added photographs'],
    /* Added with supabase/0008. Without these the log printed the raw
       key -- "lead-move" -- at a person who never chose that word. */
    'lead-add':       ['سجّل عميل جديد',        'wrote down a new client'],
    'lead-take':      ['خد عميل',               'took a client'],
    'lead-move':      ['حرّك عميل',             'moved a client'],
    'lead-visit':     ['ظبط معاينة',            'set a viewing'],
    'auto-return':    ['نسي عميل فرجع متاح',    'left a client uncalled, so it went back'],
    'job-new':        ['كتب مهمة',              'wrote a task'],
    'job-take':       ['خد مهمة',               'took a task'],
    'job-done':       ['خلّص مهمة',             'finished a task'],
    'job-back':       ['رجّع مهمة',             'put a task back'],
    'job-give':       ['سلّم مهمة لزميل',       'handed a task over'],
    'job-ok':         ['راجع مهمة ووافق',       'approved a task'],
    'job-redo':       ['رجّع مهمة تتعمل صح',    'sent a task back'],
    'job-drop':       ['ألغى مهمة',             'cancelled a task'],
    'my-job':         ['حدد شغل أساسي',         'set a main job'],
    'job-ask':        ['كتب شغله إيه، ومستني تأكيد', 'said what their job is, waiting for a yes'],
    'person-add':     ['ضاف حد للفريق',         'added somebody to the team'],
    'person-edit':    ['عدّل بيانات حد',        'changed somebody\'s details'],
    'person-remove':  ['شال حد من الفريق',      'removed somebody from the team'],
    'person-back':    ['رجّع حد للفريق',        'brought somebody back'],
    'event-new':      ['حدد معاد',              'made an appointment'],
    'event-edit':     ['عدّل معاد',             'changed an appointment'],
    'event-done':     ['سجّل نتيجة معاد',       'wrote the result of an appointment'],
    'event-cancel':   ['ألغى معاد',             'cancelled an appointment'],
    'call-open':      ['فتح مكالمة فيديو',      'opened a video call'],
    'rule-set':       ['غيّر قاعدة',            'changed a rule'],
    'right-change':   ['غيّر صلاحية',           'changed a permission'],
    'view':           ['فتح صفحة',              'opened a page'],
    'search':         ['دوّر',                  'searched'],
    'job-self':       ['كتب مهمة لنفسه وقفلها بكلمته', 'closed a task on their own word'],
    'job-claim':      ['خد مهمة على إعلان',     'took a task on an advert'],
    'lead-new':       ['سجّل عميل جديد',        'recorded a new client'],
    'lead-log':       ['تواصل مع عميل',         'contacted a client'],
    'lead-next':      ['حدد الخطوة الجاية',     'set the next step'],
    'lead-assign':    ['سلّم عميل لزميل',       'handed a client over'],
    'unit-new':       ['ضاف وحدة',              'added a unit'],
    'unit-edit':      ['عدّل وحدة',             'edited a unit'],
    'unit-status':    ['غيّر حالة وحدة',        'changed a unit status'],
    'unit-channels':  ['حدّث نشر وحدة على المواقع', 'updated portal listings'],
    'unit-delete':    ['مسح وحدة',              'deleted a unit'],
    'units-export':   ['نزّل ملف الوحدات',      'saved the units file'],
    'day-in':         ['سجّل حضور',             'signed in for the day'],
    'day-out':        ['سجّل انصراف',           'signed out for the day'],
    'day-verdict':    ['رد على يوم حد',         'answered somebody\'s day'],
    'notice-add':     ['كتب تنبيه للفريق',      'wrote to the team'],
    'notice-drop':    ['شال تنبيه',             'took a notice down'],
    'deal-new':       ['سجّل صفقة',             'wrote a deal'],
    'deal-edit':      ['عدّل صفقة',             'changed a deal'],
    'deal-say':       ['رد على دوره في صفقة',   'answered about their part in a deal'],
    'deal-claim':     ['قال إنه اشتغل على صفقة', 'said they worked on a deal'],
    'deal-ok':        ['وافق على صفقة',         'approved a deal'],
    'deal-no':        ['لغى صفقة',              'cancelled a deal'],
    'deal-again':     ['فتح صفقة تاني',         'reopened a deal'],
    'deal-in':        ['سجّل عمولة وصلت',       'recorded commission received'],
    'deal-out':       ['سجّل تسليم نصيب',       'recorded a share handed over'],
    'deal-undo':      ['شال سطر فلوس',          'removed a money line'],
    'deal-paper':     ['علّم على ورق صفقة',     'ticked a deal paper'],
    'money-rules':    ['غيّر نسب العمولة',      'changed the commission percentages'],
    'goal-set':       ['حدد هدف شهر لحد',       'set somebody\'s monthly goal'],
    'cost-add':       ['سجّل مصروف',            'recorded a cost'],
    'deals-export':   ['نزّل ملف الصفقات',      'saved the deals file'],
    'plan-new':       ['بدأ خطة شهر',           'started a month\'s plan'],
    'plan-live':      ['نشر خطة الشهر',         'published the month\'s plan'],
    'plan-draft':     ['رجّع الخطة مسودة',      'made the plan a draft again'],
    'plan-edit':      ['عدّل خطة الشهر',        'changed the month\'s plan'],
    'step-doing':     ['بدأ خطوة من الخطة',     'started a step of the plan'],
    'step-done':      ['خلّص خطوة من الخطة',    'finished a step of the plan'],
    'step-stuck':     ['قال إن خطوة واقفة',     'said a step is stuck'],
    'step-todo':      ['رجّع خطوة',             'put a step back'],
    'ad-out':         ['نزّل إعلان على موقع تاني', 'put an advert on another site'],
    'ad-down':        ['شال إعلان من موقع تاني', 'took an advert down from another site'],
    'ad-undo':        ['رجع في تسجيل إعلان', 'took back a recorded advert'],
    'site-link':      ['عدّل ربط موقع', 'changed how a site is linked'],
    'duty-done':      ['خلّص شغله اليومي',      'finished a daily duty'],
    'goal-count':     ['حدّث رقم هدف',          'updated a goal\'s number'],
    'ad-check':       ['سجّل مكان إعلان',       'recorded an advert\'s position'],
    'lead-edit':      ['عدّل بيانات عميل',      'changed a client\'s details'],
    'key-take':       ['خد مفتاح وحدة',         'took a unit\'s key'],
    'key-back':       ['رجّع مفتاح وحدة',       'returned a unit\'s key'],
    'unit-agree':     ['حدّث اتفاق مع مالك',    'updated an owner\'s agreement'],
    'call-rec':       ['سجّل جزء من مكالمة',    'recorded part of a call']
  };

  function said(a) { const w = window.DARAK_SAYS[a.what]; return w ? T(w[0], w[1]) : a.what; }
  /* What a line about the month's plan was about, in words: its number means
     nothing to anybody. The owner's log uses it too. */
  const SITE = { propertyfinder: ['بروبرتي فايندر', 'Property Finder'], bayut: ['بيوت', 'Bayut'], dubizzle: ['دوبيزل', 'Dubizzle'], aqarmap: ['عقار ماب', 'Aqarmap'], facebook: ['فيسبوك', 'Facebook'], google: ['جوجل', 'Google'], other: ['موقع تاني', 'Another site'] };
  function more(what, m) {
    m = m || {}; const L = [];
    if (/^(step|duty|goal)-/.test(what) && m.title) L.push('«' + m.title + '»');
    if (/^step-/.test(what) && m.note) L.push(m.note);
    if (what === 'duty-done' && m.n != null) L.push(String(m.n));
    if (/^(ad-out|ad-down|ad-undo|site-link)$/.test(what) && m.site) L.push(T(m.site, m.site_en || m.site));
    if (/^plan-/.test(what) && m.month) L.push(dayWord(String(m.month).slice(0, 10), { weekday: undefined, day: undefined, month: 'long', year: 'numeric' }));
    if (what === 'ad-check') L.push(SITE[m.portal] ? T(SITE[m.portal][0], SITE[m.portal][1]) : '', Number(m.page) === 0 ? T('مش ظاهر', 'not found') : Number(m.page) === 4 ? T('بعد الصفحة 3', 'after page 3') : T('الصفحة ', 'page ') + m.page);
    return L.filter(Boolean).join(' · ');
  }
  window.DARAK_SAYMORE = more;
  function why(r) { const w = WHY[r && r.why] || WHY.offline; return T(w[0], w[1]); }

  function openTitle(u) {
    if (u.what === 'job') return T('مهمة: ', 'Task: ') + (u.kind && window.DARAK_JOBS && DARAK_JOBS.kind ? DARAK_JOBS.kind(u.kind) + (u.ref ? ' #' + u.ref : '') : u.title);
    if (u.what === 'client') return (u.step || T('كلّم', 'Contact')) + ' · ' + (u.title || T('عميل', 'client'));
    if (u.what === 'event') return T('معاد: ', 'Appointment: ') + (u.title || '');
    if (u.what === 'newclient') return T('محدش كلّمه لسه: ', 'Not contacted yet: ') + (u.title || T('عميل', 'client'));
    return T('المطلوب في اليوم ', 'Daily target ') + u.need + T('، اتعمل ', ', done ') + u.have;
  }
  function openHref(u) { return u.what === 'job' ? 'staff.html#job=' + u.id : u.what === 'event' ? 'staff.html#event=' + u.id : u.what === 'target' ? 'staff.html#jobs' : 'staff.html#lead=' + u.id; }
  function openList(list, max) {
    return '<ul class="dopen">' + list.slice(0, max || 40).map(function (u) {
      const late = u.due && new Date(u.due) < new Date() && u.what !== 'target';
      return '<li' + (late ? ' class="is-late"' : '') + '><a href="' + openHref(u) + '" data-dopen="' + u.what + '" data-id="' + esc(u.id || '') + '">' + esc(openTitle(u)) + '</a>' + (u.due ? '<small>' + esc((late ? T('متأخر · ', 'late · ') : '') + new Date(u.due).toLocaleString(loc(), { timeZone: 'Africa/Cairo', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })) + '</small>' : '') + '</li>';
    }).join('') + '</ul>';
  }
  function didList(by) {
    const k = Object.keys(by || {}).filter(function (x) { return DID[x]; });
    return k.length ? k.map(function (x) { return '<span class="chip2">' + esc(T(DID[x][0], DID[x][1])) + ' <b>' + by[x] + '</b></span>'; }).join('') : '';
  }
  function ring(n, of) {
    const r = 34, c = 2 * Math.PI * r, p = Math.min(1, of ? n / of : 1);
    return '<svg class="dring" viewBox="0 0 80 80" role="img" aria-label="' + n + ' / ' + of + '"><circle cx="40" cy="40" r="' + r + '"/><circle class="on" cx="40" cy="40" r="' + r + '" stroke-dasharray="' + (c * p).toFixed(1) + ' ' + c.toFixed(1) + '" transform="rotate(-90 40 40)"/><text x="40" y="46">' + n + '</text></svg>';
  }

  /* ------------------------------------------------------------------ home */
  function drawCard() {
    const host = $('#day-card'), D = S.d;
    if (!host) return;
    if (!D) { host.innerHTML = S.err ? '' : '<div class="skel"><span></span></div>'; return; }
    const t = D.today, need = D.need, isIn = t && !t.left_at && !(need && (t.came_how === 'silent' || t.came_how === 'app'));
    const boss = !D.need && D.on && !t;
    if (boss) { host.innerHTML = ''; return; }
    if (need && D.explain.length) {
      const x = D.explain[0];
      host.innerHTML = '<form class="panel dcard dcard--ask" data-dexplain="' + x.day + '"><h2>' + esc(T('مقفلتش يوم ', 'You did not sign out on ') + dayWord(x.day)) + '</h2><p>' + esc(T('اليوم اتقفل لوحده. اكتب إيه اللي حصل، وبعدين تبدأ يومك.', 'The day closed by itself. Write what happened, then start today.')) + '</p>' +
        (x.undone.length ? openList(x.undone, 6) : '') + '<textarea class="input" name="why" rows="2" required minlength="10"></textarea><small class="err" data-derr hidden></small><button class="btn btn--sm" type="submit">' + esc(T('ابعت', 'Send')) + '</button></form>';
      return;
    }
    if (need && !isIn) {
      host.innerHTML = '<form class="panel dcard dcard--in" data-din><h2>' + esc(t && t.left_at ? T('رجعت تاني؟', 'Back again?') : T('سجّل حضورك', 'Sign in for the day')) + '</h2><p>' + esc(T('الكود على شاشة المكتب، وبيتغيّر كل دقيقة.', 'The code is on the office screen and changes every minute.')) + '</p>' +
        '<div class="ws-bar"><input class="input dcode" name="code" inputmode="numeric" autocomplete="off" maxlength="4" placeholder="0000" aria-label="' + esc(T('الكود', 'Code')) + '"><button class="btn btn--sm" type="submit">' + esc(T('دخول', 'Sign in')) + '</button></div>' +
        '<details><summary>' + esc(T('أنا بره المكتب', 'I am outside the office')) + '</summary><input class="input" name="note" maxlength="300" placeholder="' + esc(T('فين وبتعمل إيه؟ مثلاً: معاينة في B12', 'Where, and doing what? For example: a viewing in B12')) + '"><button class="btn btn--sm btn--ghost" type="submit" data-out>' + esc(T('سجّل إني بره', 'Record me as outside')) + '</button></details><small class="err" data-derr hidden></small></form>';
      return;
    }
    const n = D.done.n, of = D.rules.target, open = D.undone.filter(function (u) { return u.what !== 'target'; });
    const all = !D.undone.length;
    host.innerHTML = '<section class="panel dcard' + (all ? ' is-done' : '') + '">' + ring(n, of) +
      '<div class="dcard__t"><h2>' + esc(all ? T('يومك تمام', 'Your day is complete') : n && of ? T('خلّصت ', 'Finished ') + n + T(' من ', ' of ') + of + T(' النهارده', ' today') : n ? T(n === 1 ? 'خلّصت حاجة النهارده' : n === 2 ? 'خلّصت حاجتين النهارده' : 'خلّصت ' + n + (n < 11 ? ' حاجات' : ' حاجة') + ' النهارده', 'Finished ' + n + ' today') : T('لسه مفيش حاجة خلصت النهارده', 'Nothing finished yet today')) + '</h2>' +
        '<div class="dcard__did">' + (didList(D.done.by) || '<small>' + esc(T('كلّم عميل، خلّص مهمة، أو حدّث وحدة. كله بيتحسب لوحده.', 'Contact a client, finish a task or update a unit. It is all counted by itself.')) + '</small>') + '</div></div>' +
      (open.length ? '<div class="dcard__open"><b>' + esc(T('لسه مفتوح ', 'Still open ') + open.length) + '</b>' + openList(open, 4) + (open.length > 4 ? '<small>' + esc(T('و', 'and ') + (open.length - 4) + T(' كمان', ' more')) + '</small>' : '') + '</div>' : '') +
      (D.on && isIn && need ? (S.leaving
        ? '<form class="dcard__leave" data-dleave>' + (D.undone.length ? '<p>' + esc(T('لسه فيه شغل مفتوح. خلّصه، أو اكتب السبب وهيوصل للإدارة مع القايمة.', 'There is work still open. Finish it, or write why; the reason and the list go to management.')) + '</p>' + openList(D.undone, 8) + '<textarea class="input" name="why" rows="2" minlength="10" required></textarea>' : '<p>' + esc(T('كله خلص. تصبح على خير.', 'Everything is done. Good night.')) + '</p>') +
          '<small class="err" data-derr hidden></small><div class="ws-bar"><button class="btn btn--sm" type="submit">' + esc(T('سجّل انصراف', 'Sign out for the day')) + '</button><button class="btn btn--sm btn--ghost" type="button" data-dstay>' + esc(T('لسه قاعد', 'I am staying')) + '</button></div></form>'
        : '<div class="dcard__leave"><small>' + esc(T('دخلت ', 'In since ') + hm(t.came_at)) + '</small><button type="button" class="ibtn" data-dgo>' + esc(T('ماشي', 'I am leaving')) + '</button></div>') : '') +
      '</section>';
  }

  /* ------------------------------------------------------------- my record */
  function drawMe() {
    const host = $('#t-me'), D = S.d;
    if (!host) return;
    if (!D) { host.innerHTML = '<div class="skel"><span></span><span></span></div>'; return; }
    const J = window.DARAK_JOBS && DARAK_JOBS.data && DARAK_JOBS.data();
    const main = J && J.my_job && J.my_job.main;
    const M = D.month, work = M.reduce(function (n, x) { return n + (x.day === D.day ? D.done.n : (x.done.n || 0)); }, 0);
    const bad = M.filter(function (x) { return x.verdict === 'problem'; }).length;
    host.innerHTML =
      '<section class="panel"><header class="panel__h"><h2>' + esc(T('أنا مسؤول عن', 'What I am responsible for')) + '</h2>' + (main ? '<span class="chip2">' + esc(DARAK_JOBS.main(main)) + '</span>' : '') + '</header>' +
        (main ? '<ul class="jwork__do">' + DARAK_JOBS.duties(main).map(function (x) { return '<li>' + icon('check') + '<span>' + esc(x) + '</span></li>'; }).join('') + '</ul><p class="panel__note">' + esc(T('التغيير من صاحب المكتب.', 'The owner of the office changes this.')) + '</p>'
          : '<p class="wsempty">' + esc(J && J.my_job.ask ? T('قلت إن شغلك: ', 'You said your job is: ') + DARAK_JOBS.main(J.my_job.ask) + T('. مستني صاحب المكتب يأكّد.', '. Waiting for the owner to confirm.') : T('لسه مقلتش شغلك إيه.', 'You have not said what you do yet.')) + (J && !J.my_job.ask ? ' <button type="button" class="linkish" data-jask>' + esc(T('قول دلوقتي', 'Say it now')) + '</button>' : '') + '</p>') + '</section>' +
      '<div class="ktiles"><div class="ktile ktile--gold"><span class="ktile__ic">' + icon('checkcircle') + '</span><span class="ktile__n">' + work + '</span><span class="ktile__l">' + esc(T('حاجة خلصت آخر 30 يوم', 'things finished, last 30 days')) + '</span></div>' +
        '<div class="ktile ktile--ok"><span class="ktile__ic">' + icon('calendar') + '</span><span class="ktile__n">' + M.length + '</span><span class="ktile__l">' + esc(T('يوم اشتغلت', 'days worked')) + '</span></div>' +
        '<div class="ktile ktile--' + (D.undone.length ? 'warn' : 'calm') + '"><span class="ktile__ic">' + icon('clock') + '</span><span class="ktile__n">' + D.undone.length + '</span><span class="ktile__l">' + esc(T('لسه مفتوح النهارده', 'still open today')) + '</span></div>' +
        '<div class="ktile ktile--' + (bad ? 'bad' : 'calm') + '"><span class="ktile__ic">' + icon('shield') + '</span><span class="ktile__n">' + bad + '</span><span class="ktile__l">' + esc(T('يوم عليه ملاحظة من الإدارة', 'days marked by management')) + '</span></div></div>' +
      '<section class="panel"><header class="panel__h"><h2>' + esc(T('أيامي', 'My days')) + '</h2></header>' +
        (M.length ? '<div class="daytbl"><table><thead><tr><th>' + [T('اليوم', 'Day'), T('أول ما فتحت', 'First opened'), T('خلّصت', 'Finished'), T('سبت مفتوح', 'Left open'), T('رد الإدارة', 'Management')].map(esc).join('</th><th>') + '</th></tr></thead><tbody>' + M.map(function (x) {
          const now = x.day === D.day, un = now ? D.undone : x.undone;
          return '<tr data-dline="' + x.day + '" tabindex="0"><td><b>' + esc(dayWord(x.day, { year: undefined })) + '</b></td><td>' + esc(hm(x.came_at)) + '</td><td>' + (now ? D.done.n : x.done.n || 0) + '</td><td>' + (un.length ? '<span class="bad">' + un.length + '</span>' : '0') + '</td><td>' + verdict(x) + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<p class="wsempty">' + esc(T('أول يوم ليك هيظهر هنا.', 'Your first day will show here.')) + '</p>') + '<div id="dline-me"></div></section>' +
      '<section class="panel"><header class="panel__h"><h2>' + esc(T('إيه اللي بيتسجّل عليك؟', 'What is recorded about you?')) + '</h2></header><ul class="ticks2">' + [
        ['كل حاجة بتعملها هنا: اسمك والوقت والحاجة نفسها', 'Everything you do here: your name, the time, and the thing itself'],
        ['«خلصت» بتتأكد من النظام: صور الوحدة زادت، البيانات كملت، لينك البوست موجود', '"Done" is checked by the system: the unit has more photos, the details are complete, the post has a link'],
        ['محدش يقدر يغيّر أو يمسح السجل، لا إنت ولا زمايلك', 'Nobody can change or erase the record, neither you nor your colleagues'],
        ['مش بيتسجّل: مكانك، شاشتك، ولا تليفونك', 'Not recorded: where you are, your screen, or your phone']
      ].map(function (x) { return '<li>' + icon('check') + '<span>' + esc(T(x[0], x[1])) + '</span></li>'; }).join('') + '</ul></section>';
  }
  function verdict(x) {
    if (x.verdict === 'problem') return '<span class="bad">' + esc(T('مشكلة: ', 'Problem: ') + (x.verdict_note || '')) + '</span>';
    if (x.verdict === 'ok') return '<span class="ok">' + esc(T('تمام', 'Fine')) + '</span>';
    return '<span class="u-muted">–</span>';
  }

  /* ------------------------------------------- one day, minute by minute */
  function showLine(hostSel, person, day) {
    const host = $(hostSel);
    if (!host) return;
    host.innerHTML = '<div class="skel"><span></span></div>';
    C.deskDayLine(person, day).then(function (r) {
      if (!r.ok) { host.innerHTML = '<p class="wsempty">' + esc(why(r)) + '</p>'; return; }
      let prev = null;
      host.innerHTML = '<div class="dline"><header><b>' + esc(nm(r.who) + ' · ' + dayWord(day)) + '</b><button type="button" class="linkish" data-dlineclose>' + esc(T('اقفل', 'Close')) + '</button></header>' +
        (r.line.length ? '<ol>' + r.line.map(function (a) {
          const gap = prev ? Math.round((new Date(a.at) - prev) / 60000) : 0; prev = new Date(a.at);
          return (gap >= 60 ? '<li class="dline__gap">' + esc(T('مفيش حاجة اتسجلت ', 'Nothing recorded for ') + (gap >= 120 ? Math.floor(gap / 60) + T(' ساعات', ' hours') : T('ساعة', 'an hour'))) + '</li>' : '') +
            '<li><time>' + esc(hm(a.at)) + '</time><span>' + esc(said(a)) + (more(a.what, a.meta) ? ' <small>' + esc(more(a.what, a.meta)) + '</small>' : '') + (a.ref && !/^(plan|goal|step|duty|portal)$/.test(a.subject || '') ? ' <small>#' + esc(a.ref) + '</small>' : '') + '</span></li>';
        }).join('') + '</ol>' : '<p class="wsempty">' + esc(T('مفيش ولا حاجة اتسجلت اليوم ده.', 'Nothing was recorded that day.')) + '</p>') + '</div>';
      host.scrollIntoView({ block: 'nearest' });
    });
  }

  /* ----------------------------------------------------- the owner's board */
  function drawBoard() {
    const host = $('#owner-days'), B = S.b;
    if (!host) return;
    if (!B) { host.innerHTML = '<div class="skel"><span></span><span></span><span></span></div>'; return; }
    if (!B.ok) { host.innerHTML = '<p class="wsempty">' + esc(why(B)) + '</p>'; return; }
    const on = B.on;
    const P = B.people.slice().sort(function (a, b) { return b.work - a.work; });
    host.innerHTML =
      '<section class="panel"><header class="panel__h"><h2>' + esc(T('النهارده', 'Today')) + '</h2><b class="cnt">' + B.today.filter(function (x) { return x.row; }).length + ' / ' + B.today.length + '</b></header>' +
        '<div class="daytbl"><table><thead><tr><th>' + [T('الاسم', 'Name'), T('مسؤول عن', 'Responsible for'), on ? T('حضر', 'Came') : T('أول ما فتح', 'First opened'), T('خلّص', 'Finished'), T('لسه مفتوح', 'Still open'), T('آخر حاجة عملها', 'Last thing done')].map(esc).join('</th><th>') + '</th></tr></thead><tbody>' +
        B.today.map(function (x) {
          const r = x.row, main = x.main && window.DARAK_JOBS ? DARAK_JOBS.main(x.main) : '';
          const real = (x.undone || []).filter(function (u) { return u.what !== 'target'; }).length;
          return '<tr data-dline="' + B.day + '" data-who="' + esc(x.person) + '" tabindex="0"><td><span class="job__who"><span class="face">' + esc(nm(x).trim().charAt(0)) + '</span><b>' + esc(nm(x)) + '</b></span></td>' +
            '<td>' + (main ? esc(main) : '<span class="u-muted">' + esc(T('لسه مش محدد', 'Not set yet')) + '</span>') + '</td>' +
            '<td>' + (r ? esc(hm(r.came_at)) + (on || r.came_how === 'silent' ? ' <small class="u-muted">' + esc(T(HOW[r.came_how][0], HOW[r.came_how][1])) + '</small>' : '') + (r.late_min ? ' <span class="bad">' + esc(T('متأخر ', 'late ') + r.late_min + T(' د', ' min')) + '</span>' : '') : '<span class="u-muted">' + esc(T('لسه', 'Not yet')) + '</span>') + '</td>' +
            '<td>' + (x.done.n >= B.rules.target ? '<span class="ok">' : '<span>') + x.done.n + ' / ' + B.rules.target + '</span></td><td>' + (real ? '<span class="bad">' + real + '</span>' : '0') + '</td><td>' + (x.done.last ? esc(hm(x.done.last)) : '<span class="u-muted">–</span>') + '</td></tr>';
        }).join('') + '</tbody></table></div><p class="panel__note">' + esc(T('دوس على أي اسم تشوف يومه دقيقة بدقيقة.', 'Press a name to see the day minute by minute.')) + '</p><div id="dline-own"></div></section>' +
      (B.denied.length ? '<section class="panel dask"><header class="panel__h"><h2>' + esc(T('عملاء بيقولوا محدش كلّمهم', 'Clients who say nobody called them')) + '</h2><b class="cnt cnt--bad">' + B.denied.length + '</b></header><ul class="dopen">' + B.denied.map(function (x) {
        return '<li class="is-late"><a href="staff.html#lead=' + x.id + '">' + esc((x.name || T('عميل', 'Client')) + ' · ' + (x.who || '')) + '</a><small>' + esc(T('اتكتب إنه اتكلّم ', 'Contact was recorded ') + new Date(x.claimed).toLocaleString(loc(), { timeZone: 'Africa/Cairo', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })) + '</small></li>';
      }).join('') + '</ul></section>' : '') +
      '<section class="panel dask"><header class="panel__h"><h2>' + esc(T('أيام خلصت وعليها شغل مفتوح', 'Days that ended with work open')) + '</h2><b class="cnt">' + B.ask.length + '</b></header>' +
        (B.ask.length ? '<ul class="djudge">' + B.ask.slice(0, 20).map(function (x) {
          return '<li><div><b>' + esc(nm(x.who)) + '</b> <small>' + esc(dayWord(x.day)) + '</small><p>' + esc(T('خلّص ', 'Finished ') + (x.done.n || 0) + T('، وساب ', ', left ') + x.undone.length) + (x.reason ? ' · <q>' + esc(x.reason) + '</q>' : '') + '</p>' + (x.undone.length ? '<details><summary>' + esc(T('إيه اللي ساب؟', 'What was left?')) + '</summary>' + openList(x.undone, 12) + '</details>' : '') + '</div>' +
            (B.may.judge ? '<form data-djudge="' + esc(x.person) + '" data-day="' + x.day + '"><input class="input input--sm" name="note" maxlength="500" placeholder="' + esc(T('ملاحظة (لازمة لو مشكلة)', 'Note (needed for a problem)')) + '" aria-label="' + esc(T('ملاحظة', 'Note')) + '"><button class="ibtn" type="submit" value="ok">' + esc(T('تمام', 'Fine')) + '</button><button class="ibtn ibtn--bad" type="submit" value="problem">' + esc(T('مشكلة', 'Problem')) + '</button><small class="err" data-derr hidden></small></form>' : '') + '</li>';
        }).join('') + '</ul>' : '<p class="wsempty">' + icon('checkcircle') + esc(T('مفيش يوم مستني ردك.', 'No day is waiting for you.')) + '</p>') + '</section>' +
      '<section class="panel"><header class="panel__h"><h2>' + esc(T('آخر 30 يوم', 'The last 30 days')) + '</h2></header><div class="daytbl"><table><thead><tr><th>' +
        [T('الاسم', 'Name'), T('خلّص', 'Finished'), T('أيام شغل', 'Days worked'), T('أيام ناقصة', 'Unfinished days'), T('مشاكل', 'Problems')].concat(on ? [T('غياب', 'Absent'), T('تأخير', 'Late'), T('بره', 'Outside'), T('نسي يقفل', 'Forgot to leave'), T('ساعات في اليوم', 'Hours a day')] : []).map(esc).join('</th><th>') + '</th></tr></thead><tbody>' +
        P.map(function (p) {
          const c = function (n) { return '<td>' + (n ? '<span class="bad">' + n + '</span>' : '0') + '</td>'; };
          return '<tr><td><b>' + esc(nm(p)) + '</b></td><td>' + p.work + '</td><td>' + p.days + '</td>' + c(p.undone) + c(p.problem) + (on ? c(p.absent) + c(p.late) + '<td>' + p.outside + '</td>' + c(p.forgot) + '<td>' + p.hours + '</td>' : '') + '</tr>';
        }).join('') + '</tbody></table></div></section>' +
      (B.may.rules ? '<section class="panel"><header class="panel__h"><h2>' + esc(T('القواعد', 'The rules')) + '</h2></header><p class="panel__note">' + esc(T('إنت بس اللي تقدر تغيّرها. الفريق شايفها ومش قادر يعدّل فيها.', 'Only you can change them. The team can see them and cannot edit them.')) + '</p>' +
        '<form class="tcalc" data-drules><label class="field"><span>' + esc(T('أقل شغل في اليوم للواحد', 'Least work per person per day')) + '</span><input class="input" type="number" name="target" min="0" max="50" value="' + B.rules.target + '"></label>' +
        '<label class="field"><span>' + esc(T('بداية اليوم', 'The day starts')) + '</span><input class="input" type="time" name="start" value="' + B.rules.start + '"></label>' +
        '<label class="field"><span>' + esc(T('دقايق السماح', 'Minutes of grace')) + '</span><input class="input" type="number" name="grace" min="0" max="180" value="' + B.rules.grace + '"></label>' +
        '<label class="check"><input type="checkbox" name="on"' + (on ? ' checked' : '') + '><span>' + esc(T('شغّل الحضور والانصراف بالكود', 'Turn on arriving and leaving with a code')) + '<small>' + esc(T('خليها مقفولة لحد ما تعرف كل واحد مسؤول عن إيه. لما تشغّلها، هيظهرلك هنا كود بيتغيّر كل دقيقة، ومحدش هيقفل يومه وعليه شغل من غير ما يكتب السبب.', 'Leave it off until you know who does what. Once on, a code that changes every minute appears here, and nobody can close a day with open work without writing why.')) + '</small></span></label>' +
        '<small class="err" data-derr hidden></small><button class="btn btn--sm" type="submit">' + esc(T('احفظ القواعد', 'Save the rules')) + '</button></form>' +
        (on ? '<div class="dwall"><small>' + esc(T('كود الحضور دلوقتي', 'The attendance code now')) + '</small><b id="dwall">····</b><i id="dwall-left"></i></div>' : '') + '</section>' : '');
    if (on && B.may.rules) wall(); else if (S.codeT) { clearInterval(S.codeT); S.codeT = null; }
  }
  function wall() {
    if (S.codeT) clearInterval(S.codeT);
    let left = 0;
    const step = function () {
      const b = $('#dwall'), l = $('#dwall-left');
      if (!b) { clearInterval(S.codeT); S.codeT = null; return; }
      if (left <= 0) { left = 60; C.deskDayCode().then(function (r) { if (r.ok && $('#dwall')) { $('#dwall').textContent = r.code; left = r.left; } }); }
      l.style.inlineSize = (left / 60 * 100) + '%'; left--;
    };
    step(); S.codeT = setInterval(step, 1000);
  }

  /* ---------------------------------------------------------------- loading */
  function load() {
    if (!C || !C.atDesk || !C.atDesk()) return Promise.resolve();
    return C.deskDay().then(function (r) {
      if (!r || !r.ok) { S.err = r; drawCard(); return; }
      S.d = r; S.err = null;
      if (!S.leaving) drawCard();
      if (window.DARAK_TEAM && DARAK_TEAM.tab() === 'me') drawMe();
    });
  }
  function board() { return C.deskDayBoard(S.days).then(function (r) { S.b = r; drawBoard(); }); }

  function wire() {
    document.addEventListener('click', function (e) {
      const t = e.target;
      const o = t.closest('[data-dopen]');
      if (o && window.DARAK_TEAM && DARAK_TEAM.page === 'desk') {
        e.preventDefault();
        if (o.dataset.dopen === 'job') { DARAK_TEAM.go('jobs'); DARAK_JOBS.show(o.dataset.id); }
        else if (o.dataset.dopen === 'target') DARAK_TEAM.go('jobs');
        else if (o.dataset.dopen === 'event') DARAK_CAL.show(o.dataset.id);
        else DARAK_CRM.open(o.dataset.id);
        return;
      }
      if (t.closest('[data-dgo]')) { load().then(function () { S.leaving = true; drawCard(); }); return; }
      if (t.closest('[data-dstay]')) { S.leaving = false; drawCard(); return; }
      if (t.closest('[data-dlineclose]')) { t.closest('.dline').parentNode.innerHTML = ''; return; }
      const l = t.closest('[data-dline]');
      if (l && !t.closest('a, button')) showLine(l.dataset.who ? '#dline-own' : '#dline-me', l.dataset.who || null, l.dataset.dline);
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.matches && e.target.matches('[data-dline]')) e.target.click(); });
    document.addEventListener('submit', function (e) {
      const f = e.target, err = $('[data-derr]', f);
      const done = function (msg, next) { return function (r) { if (!r.ok) { if (err) { err.textContent = why(r); err.hidden = false; } if (r.why === 'undone') load(); return; } if (msg) DARAK.toast(msg); next(); }; };
      if (f.matches('[data-din]')) {
        e.preventDefault();
        const out = e.submitter && e.submitter.hasAttribute('data-out');
        C.deskDayIn(out ? null : f.elements.code.value, out ? f.elements.note.value : null).then(done(T('اتسجّل حضورك', 'You are signed in'), load));
      } else if (f.matches('[data-dexplain]')) {
        e.preventDefault(); C.deskDayExplain(f.dataset.dexplain, f.elements.why.value).then(done(T('وصل للإدارة', 'Sent to management'), load));
      } else if (f.matches('[data-dleave]')) {
        e.preventDefault(); C.deskDayOut(f.elements.why ? f.elements.why.value : null).then(done(T('اتسجّل انصرافك', 'You are signed out for the day'), function () { S.leaving = false; load(); }));
      } else if (f.matches('[data-djudge]')) {
        e.preventDefault();
        const v = (e.submitter && e.submitter.value) || 'ok';
        C.deskDayVerdict(f.dataset.djudge, f.dataset.day, v, f.elements.note.value).then(done(T('اتسجّل', 'Recorded'), board));
      } else if (f.matches('[data-drules]')) {
        e.preventDefault();
        C.deskDayRules({ start: f.elements.start.value, grace: f.elements.grace.value, target: f.elements.target.value, on: f.elements.on.checked }).then(done(T('اتحفظت', 'Saved'), board));
      }
    });
    document.addEventListener('darak:lang', function () { drawCard(); drawMe(); if (S.b) drawBoard(); });
  }
  let started = false;
  function start() {
    if (started) { drawCard(); return; }
    started = true;
    wire(); drawCard();
    if ($('#day-card')) {
      load();
      setInterval(function () { if (!document.hidden && !S.leaving) load(); }, 90000);
      DARAK_TEAM.onShow('me', function () { drawMe(); load(); });
      DARAK_TEAM.onShow('today', load);
    }
  }
  return { start: start, load: load, board: board, _s: S };
})();
