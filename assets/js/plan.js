/* =============================================================================
   plan.js -- THE MONTH'S PLAN (supabase/0019)

   Ammar: "I want an option to set a plan for the next month, and only top
   people put it in: what should be done by this month, what should be sold,
   what is the percentage of our gain, and who is responsible to do what. You
   build the entire graph that people should walk in. The one responsible for
   the advertisement has to enter every day, advertise this amount of things,
   check if the advertisement is on the first page, second page, third page."

   One page, five parts, in the order a person needs them:
     1. yours today      what I do today, ticked in one press
     2. the goals        what the month should bring, and how far it is
     3. the road         every step on the days of the month, one lane a person
     4. every day        who did their daily duty, one square a day
     5. where we stand   the page our advert was found on, portal by portal

   Money is sent by the database to the owner alone; the eye covers it on the
   screen. Where an advert stands is typed by a person who looked. Nothing here
   reads another company's site.
   ========================================================================== */
window.DARAK_PLAN = (function () {
  'use strict';
  const C = window.DARAK_CLOUD;
  const $ = function (s, r) { return (r || document).querySelector(s); };
  const $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function ar() { return !!(window.I18N && I18N.lang === 'ar'); }
  function T(a, e) { return ar() ? a : e; }
  function U(v) { return '<bdi>' + esc(v) + '</bdi>'; }      // typed by a person: keeps its own direction
  function W(p) { return p ? T(p[0], p[1]) : ''; }
  function esc(s) { return DARAK.esc(s == null ? '' : String(s)); }
  function icon(n) { return DARAK.icon(n); }
  function nm(p) { return p ? T(p.ar || p.en, p.en || p.ar) || '' : ''; }
  function loc() { return ar() ? 'ar-EG-u-nu-latn' : 'en-GB'; }
  function latin(s) { return String(s == null ? '' : s).replace(/[٠-٩]/g, function (c) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(c); }).replace(/٫/g, '.'); }
  function num(v) { const n = latin(v).replace(/[^\d.]/g, ''); return n === '' ? null : Number(n); }
  function n2(v) { return Number(v || 0).toLocaleString('en-US', { maximumFractionDigits: 2 }); }
  function egp(v) { return n2(Math.round(Number(v) || 0)) + T(' ج', ' EGP'); }
  function utc(d) { return new Date(d + 'T12:00:00Z'); }
  function plus(d, n) { const x = utc(d); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
  function gap(a, b) { return Math.round((utc(b) - utc(a)) / 864e5); }
  function dow(d) { return utc(d).getUTCDay(); }
  function dayWord(d, o) { return d ? utc(d).toLocaleDateString(loc(), Object.assign({ timeZone: 'UTC', day: 'numeric', month: 'short' }, o || {})) : ''; }
  function monthWord(d) { return dayWord(d, { day: undefined, month: 'long', year: 'numeric' }); }
  function monthOnly(d) { return dayWord(d, { day: undefined, month: 'long' }); }
  function near(d, t) { const n = gap(d, t); return n === 0 ? T('النهارده', 'today') : n === 1 ? T('امبارح', 'yesterday') : n > 1 && n < 7 ? T('من ' + n + ' أيام', n + ' days ago') : dayWord(d); }

  /* ------------------------------------------------------------------ words */
  const GOAL = {
    sale:    ['وحدات تتباع', 'units sold', 'home', 'بيتعد من الصفقات اللي اتوافق عليها.', 'Counted from approved deals.'],
    rent:    ['وحدات تتأجر', 'units let', 'key', 'بيتعد من صفقات الإيجار اللي اتوافق عليها.', 'Counted from approved lets.'],
    units:   ['وحدات جديدة في المخزون', 'new units in the inventory', 'building', 'بيتعد من المخزون.', 'Counted from the inventory.'],
    clients: ['عملاء جداد', 'new clients', 'users', 'بيتعد من صفحة العملاء.', 'Counted from the clients page.'],
    visits:  ['معاينات تتم', 'viewings done', 'pin', 'بيتعد من المعاينات اللي تمت.', 'Counted from viewings that happened.'],
    ads:     ['إعلانات تتنشر', 'adverts published', 'sparkle', 'بيتعد من الشغل اليومي بتاع النشر.', 'Counted from the daily publishing duty.'],
    other:   ['حاجة تانية', 'something else', 'checkcircle', 'اللي مسؤول عنه بيكتب وصل لكام.', 'Whoever holds it writes how far it is.']
  };
  const DUTY = {
    ads:   ['ينشر إعلانات', 'Publish adverts', 'sparkle', 'انشر إعلانات جديدة', 'Publish new adverts'],
    check: ['يشوف مكاننا على المواقع', 'Check where our adverts stand', 'search', 'شوف إعلاناتنا في أنهي صفحة', 'Check which page our adverts are on'],
    calls: ['يكلّم عملاء', 'Contact clients', 'phone', 'كلّم عملاء', 'Contact clients'],
    other: ['حاجة تانية', 'Something else', 'checkcircle', '', '']
  };
  const PORTAL = {
    propertyfinder: ['بروبرتي فايندر', 'Property Finder', 'https://www.propertyfinder.eg/'], bayut: ['بيوت', 'Bayut', 'https://www.bayut.eg/'], dubizzle: ['دوبيزل', 'Dubizzle', 'https://www.dubizzle.com.eg/'],
    aqarmap: ['عقار ماب', 'Aqarmap', 'https://aqarmap.com.eg/'], facebook: ['فيسبوك', 'Facebook', 'https://www.facebook.com/'], instagram: ['إنستجرام', 'Instagram', ''], google: ['جوجل', 'Google', 'https://www.google.com/'], site: ['موقع دارك', 'The Darak site', ''], other: ['موقع تاني', 'Another site', '']
  };
  const CHECKED = ['propertyfinder', 'bayut', 'dubizzle', 'aqarmap', 'facebook', 'google', 'other'];
  const PAGE_ = { 1: ['الصفحة 1', 'Page 1'], 2: ['الصفحة 2', 'Page 2'], 3: ['الصفحة 3', 'Page 3'], 4: ['بعد الصفحة 3', 'After page 3'], 0: ['مش ظاهر', 'Not found'] };
  const STATE = { todo: ['لسه', 'Not started'], doing: ['شغال عليها', 'Under way'], done: ['خلصت', 'Done'], stuck: ['واقفة', 'Stuck'], late: ['متأخرة', 'Late'] };
  const DAYS = [[6, 'السبت', 'Sat'], [0, 'الأحد', 'Sun'], [1, 'الاتنين', 'Mon'], [2, 'التلات', 'Tue'], [3, 'الأربع', 'Wed'], [4, 'الخميس', 'Thu'], [5, 'الجمعة', 'Fri']];
  const WHY = {
    norules: ['كتابة الخطة لصاحب المكتب واللي هو يسمحله بس.', 'Only the owner, and whoever the owner allows, may write the plan.'], past: ['الشهر ده خلص. خطته بتتقري بس.', 'That month is over. Its plan can only be read.'],
    empty: ['الخطة فاضية. ضيف هدف أو خطوة أو شغل يومي الأول.', 'The plan is empty. Add a goal, a step or a daily duty first.'], notempty: ['الشهر ده مكتوب فيه خطة خلاص.', 'That month already has a plan.'], noqty: ['اكتب رقم أكبر من صفر.', 'Write a number above zero.'],
    title: ['اكتب إيه المطلوب.', 'Write what is wanted.'], toolong: ['الكلام طويل أوي. اختصره شوية.', 'That is too long. Shorten it a little.'], badday: ['اليوم لازم يكون جوه الشهر ده.', 'The day must be inside this month.'], backwards: ['آخر يوم لازم يبقى بعد أول يوم.', 'The last day must be after the first.'],
    noperson: ['اختار مين المسؤول.', 'Choose who is responsible.'], nobody: ['الاسم ده مش في الفريق دلوقتي.', 'That person is not in the team now.'], nodays: ['اختار يوم واحد على الأقل.', 'Choose at least one day.'], badpct: ['راجع النسبة. البيع من 0 لـ 20%، والإيجار نسبة من شهر واحد.', 'Check the percentage. A sale is 0 to 20%; a let is a share of one month.'],
    badafter: ['اختار خطوة تانية تبدأ بعدها.', 'Choose another step to start after.'], ring: ['كده الخطوتين مستنيين بعض ومحدش هيبدأ. غيّر «تبدأ بعد إيه».', 'These steps would wait for each other and never start. Change what it starts after.'],
    nottheirs: ['ده مكتوب باسم حد تاني.', 'This is in somebody else\u2019s name.'], notlive: ['الخطة لسه مسودة. انشرها الأول.', 'The plan is still a draft. Publish it first.'], noresult: ['اكتب عملت إيه، في كلمتين.', 'Write what you did, in a few words.'], noreason: ['اكتب إيه اللي موقّفها.', 'Write what is holding it up.'],
    closedday: ['اليوم ده اتقفل. ينفع تكتب النهارده وامبارح بس.', 'That day is closed. You can fill in today and yesterday only.'], notthatday: ['اليوم ده مفيهوش الشغل ده.', 'This duty is not on that day.'], counts: ['الهدف ده بيتعد لوحده.', 'This goal counts itself.'],
    noportal: ['اختار الموقع.', 'Choose the site.'], nopage: ['اختار لقيته في أنهي صفحة.', 'Choose which page you found it on.'], nothing: ['اكتب بحثت عن إيه، أو كود الوحدة.', 'Write what you searched for, or the unit code.'], nounit: ['مفيش وحدة بالكود ده.', 'There is no unit with that code.'],
    nosuch: ['مش موجودة دلوقتي. حدّث الصفحة.', 'It is not there now. Refresh the page.'], nomonth: ['اختار شهر قريب.', 'Choose a nearer month.'], gone: ['الجلسة قفلت. سجّل دخول تاني.', 'Your session closed. Sign in again.'], offline: ['مفيش نت. جرّب تاني.', 'No connection. Try again.']
  };
  function why(r) {
    if (r && r.why === 'notyet') return T('لسه بدري: «' + r.first + '» لازم تخلص الأول' + (r.who ? ' (عند ' + nm(r.who) + ')' : '') + '.', 'Not yet: "' + r.first + '" has to be finished first' + (r.who ? ' (' + nm(r.who) + ' has it)' : '') + '.');
    return W(WHY[r && r.why] || WHY.offline);
  }
  function placeList() { return ((window.DARAK_DATA || {}).cities || []).map(function (c) { return [c.id, c.ar, c.en]; }).concat([['capital', 'العاصمة الإدارية الجديدة', 'New Capital'], ['other', 'أي مكان تاني', 'Anywhere else']]); }
  function placeName(k) { const p = placeList().filter(function (x) { return x[0] === k; })[0]; return p ? T(p[1], p[2]) : ''; }
  function goalName(g) { const n = g.title || W(GOAL[g.kind]) + (g.place ? T(' في ', ' in ') + placeName(g.place) : ''); return n.charAt(0).toUpperCase() + n.slice(1); }
  function daysWord(L) {
    if (L.length === 7) return T('كل يوم', 'Every day');
    if (L.length === 6) { const off = DAYS.filter(function (d) { return L.indexOf(d[0]) < 0; })[0]; return T('كل يوم ما عدا ' + off[1], 'Every day but ' + off[2]); }
    return DAYS.filter(function (d) { return L.indexOf(d[0]) >= 0; }).map(function (d) { return T(d[1], d[2]); }).join(T('، ', ', '));
  }

  /* ------------------------------------------------------------------ state */
  const S = { d: null, now: null, err: null, month: null, eye: false };
  function host() { return $('#t-plan'); }
  function dlg() { return window.DARAK_CAL; }
  function cash(v) { return S.eye ? '<span class="mny">' + esc(egp(v)) + '</span>' : '<span class="mny is-shut" aria-label="' + esc(T('المبلغ مخفي', 'Amount hidden')) + '">••••</span>'; }
  function bar(p, mark) { p = Math.max(0, Math.min(100, Math.round(p))); return '<span class="dl__bar mp__bar" role="img" aria-label="' + p + '%"><i style="inline-size:' + p + '%"></i>' + (mark != null && mark > 0 && mark < 100 ? '<u style="inset-inline-start:' + mark + '%"></u>' : '') + '</span>'; }
  function live(D) { return !!(D && D.plan && D.plan.state === 'live'); }
  function stepState(s, t) { return (s.state === 'todo' || s.state === 'doing') && s.to < t ? 'late' : s.state; }

  function load() {
    if (!C || !C.atDesk || !C.atDesk() || !C.deskPlan) return Promise.resolve();
    return C.deskPlan(S.month).then(function (r) {
      if (r && r.ok) { S.d = r; S.month = r.month; S.err = null; if (r.month.slice(0, 7) === r.today.slice(0, 7)) S.now = r; }
      else S.err = r || { why: 'offline' };
      draw(); drawHome();
      return r;
    });
  }
  /* Home asks about this month whatever month the page is looking at. */
  function home() {
    if (!C || !C.atDesk || !C.atDesk() || !C.deskPlan) return Promise.resolve();
    return C.deskPlan(null).then(function (r) { if (r && r.ok) { S.now = r; if (!S.d || S.d.month === r.month) S.d = r; } drawHome(); });
  }

  /* ---------------------------------------------------------- 1. yours today */
  function mine(D) {
    if (!live(D) || D.month.slice(0, 7) !== D.today.slice(0, 7)) return [];
    const t = D.today, y = plus(t, -1), L = [];
    D.duties.forEach(function (d) {
      if (!d.who || d.who.person !== D.me || !d.log) return;
      const a = d.log.filter(function (x) { return x.day === t; })[0], b = d.log.filter(function (x) { return x.day === y; })[0];
      if (a) L.push({ k: 'duty', d: d, n: a.n, ok: a.n >= d.amount, back: b && b.n < d.amount ? b : null });
      else if (b && b.n < d.amount) L.push({ k: 'duty', d: d, n: null, ok: true, back: b });
    });
    D.steps.forEach(function (s) { if (s.who && s.who.person === D.me && s.state !== 'done' && (s.from <= t || s.state !== 'todo')) L.push({ k: 'step', s: s, ok: false }); });
    D.goals.forEach(function (g) { if (g.kind === 'other' && g.who && g.who.person === D.me && g.done < g.qty) L.push({ k: 'goal', g: g, ok: true }); });
    return L;
  }
  function mineHtml(L, D) {
    return '<ul class="mp__mine">' + L.map(function (x) {
      if (x.k === 'step') {
        const s = x.s, st = stepState(s, D.today), wait = s.after && D.steps.filter(function (q) { return q.id === s.after && q.state !== 'done'; })[0];
        return '<li class="mp__m is-' + st + '"><div><button type="button" class="mp__o" data-mpstep="' + s.id + '">' + U(s.title) + '</button><small>' + esc((st === 'late' ? T('كان آخرها ', 'Was due ') : T('لحد ', 'Until ')) + dayWord(s.to, { weekday: 'long' }) + (s.state === 'stuck' ? T(' · واقفة: ', ' · stuck: ') + (s.said || '') : wait ? T(' · مستنية: ', ' · waiting for: ') + wait.title : '')) + '</small></div>' +
          '<div class="mp__acts">' + (wait ? '' : (s.state === 'todo' || s.state === 'stuck' ? '<button type="button" class="ibtn" data-mpdo="doing" data-id="' + s.id + '">' + esc(s.state === 'stuck' ? T('كمّلت فيها', 'Moving again') : T('بدأت', 'Started')) + '</button>' : '') + '<button type="button" class="ibtn ibtn--go" data-mpdo="done" data-id="' + s.id + '">' + icon('check') + esc(T('خلصت', 'Done')) + '</button>') +
          (s.state === 'stuck' ? '' : '<button type="button" class="ibtn" data-mpdo="stuck" data-id="' + s.id + '">' + esc(T('واقفة', 'Stuck')) + '</button>') + '</div></li>';
      }
      if (x.k === 'goal') {
        const g = x.g;
        return '<li class="mp__m"><div><b>' + U(goalName(g)) + '</b><small>' + esc(T('هدف الشهر: ', 'Goal for the month: ') + n2(g.done) + T(' من ', ' of ') + n2(g.qty)) + '</small></div><div class="mp__acts"><button type="button" class="ibtn" data-mpgoaln="' + g.id + '">' + esc(T('حدّث الرقم', 'Update the number')) + '</button></div></li>';
      }
      const d = x.d, back = x.back ? '<button type="button" class="linkish" data-mpback="' + d.id + '">' + esc(T('امبارح ' + x.back.n + ' من ' + d.amount + '، كمّله', 'Yesterday ' + x.back.n + ' of ' + d.amount + ', fill it in')) + '</button>' : '';
      if (x.n === null) return '<li class="mp__m"><div><b>' + U(d.title) + '</b><small>' + back + '</small></div></li>';
      const act = d.kind === 'check' ? '<button type="button" class="ibtn' + (x.ok ? '' : ' ibtn--go') + '" data-mpcheck="' + (d.portals[0] || '') + '">' + icon('search') + esc(T('سجّل مكان إعلان', 'Record a position')) + '</button>'
        : d.kind === 'calls' ? '<a class="ibtn' + (x.ok ? '' : ' ibtn--go') + '" href="staff.html#clients">' + icon('phone') + esc(T('افتح العملاء', 'Open clients')) + '</a><button type="button" class="ibtn" data-mpnum="' + d.id + '">' + esc(T('اكتب رقم', 'Type a number')) + '</button>'
          : (x.ok ? '' : '<button type="button" class="ibtn ibtn--go" data-mpadd="' + d.id + '">+1</button><button type="button" class="ibtn" data-mpall="' + d.id + '">' + icon('check') + esc(T('خلصت كله', 'All done')) + '</button>') + '<button type="button" class="ibtn" data-mpnum="' + d.id + '">' + esc(T('اكتب رقم', 'Type a number')) + '</button>';
      return '<li class="mp__m' + (x.ok ? ' is-done' : '') + '"><div><b>' + U(d.title) + '</b><small>' + (d.portals.length ? esc(d.portals.map(function (p) { return W(PORTAL[p]); }).join(T('، ', ', '))) + (d.detail || back ? ' · ' : '') : '') + esc(d.detail || '') + (d.detail && back ? ' · ' : '') +
        (d.kind === 'calls' ? esc(T('بيتعد لوحده لما تدوس «سجّل» بعد المكالمة', 'Counts itself when you press "Log" after a call')) + (back ? ' · ' : '') : '') + back + '</small></div>' +
        '<span class="mp__n" aria-label="' + esc(T('اتعمل ', 'Done ') + x.n + T(' من ', ' of ') + d.amount) + '"><b>' + x.n + '</b> / ' + d.amount + '</span><div class="mp__acts">' + act + '</div></li>';
    }).join('') + '</ul>';
  }
  function drawHome() {
    const h = $('#t-plan-home'), D = S.now; if (!h) return;
    const L = D ? mine(D) : [], left = L.filter(function (x) { return !x.ok; }).length;
    h.hidden = !L.length;
    h.innerHTML = L.length ? '<section class="panel mp__home"><div class="panel__h"><h2>' + esc(T('عليك النهارده من خطة الشهر', 'Yours today, from the month\u2019s plan')) + '</h2>' + (left ? '<b class="tn tn--in">' + left + '</b>' : '<span class="mp__ok">' + icon('checkcircle') + esc(T('خلصت اللي عليك', 'All done')) + '</span>') + '<a class="linkish" href="staff.html#plan">' + esc(T('افتح الخطة', 'Open the plan')) + '</a></div>' + mineHtml(L, D) + '</section>' : '';
  }

  /* --------------------------------------------------------------- 2. goals */
  function goalsHtml(D) {
    if (!D.goals.length && !D.may) return '';
    const all = gap(D.month, D.last) + 1, past = D.today < D.month ? 0 : D.today > D.last ? all : gap(D.month, D.today) + 1;
    const cards = D.goals.map(function (g) {
      const end = g.by_day ? gap(D.month, g.by_day) + 1 : all, want = Math.min(100, Math.round(past / end * 100)), p = g.done / g.qty * 100, ok = p >= 100;
      const say = ok ? ['تم', 'Reached', 'ok'] : !live(D) || !past ? ['لسه مبدأش', 'Not started yet', ''] : p + 12 >= want ? ['ماشي مع الشهر', 'On time', 'ok'] : ['ورا الشهر', 'Behind the month', 'bad'];
      return '<article class="mp__goal' + (ok ? ' is-done' : '') + '"><header>' + icon(GOAL[g.kind][2]) + '<h3>' + U(goalName(g)) + '</h3>' + (D.may && !D.over ? '<button type="button" class="mp__e" data-mpedit="goal" data-id="' + g.id + '" aria-label="' + esc(T('عدّل: ', 'Change: ') + goalName(g)) + '">' + icon('file') + '</button>' : '') + '</header>' +
        '<p class="mp__big"><b>' + n2(g.done) + '</b> ' + esc(T('من ', 'of ') + n2(g.qty)) + ' <em class="' + (say[2] ? 'is-' + say[2] : '') + '">' + esc(T(say[0], say[1])) + '</em></p>' + bar(p, live(D) ? want : null) +
        '<small>' + esc((g.who ? nm(g.who) : T('الفريق كله', 'The whole team')) + (g.by_day ? T(' · لحد ', ' · by ') + dayWord(g.by_day) : '')) + '</small>' +
        (g.gain != null ? '<small class="mp__gain">' + esc(T('العمولة لو اتحقق: ', 'Commission if reached: ')) + cash(g.gain) + '</small>' : D.owner && /^(sale|rent)$/.test(g.kind) ? '<small class="mp__gain">' + esc(g.price == null ? T('اكتب سعر تقريبي تعرف هنكسب كام', 'Add a usual price to see the gain') : T('اكتب نسبة العمولة تعرف هنكسب كام', 'Add the commission to see the gain')) + '</small>' : '') +
        (g.kind === 'other' && live(D) && (D.may || (g.who && g.who.person === D.me)) ? '<button type="button" class="ibtn" data-mpgoaln="' + g.id + '">' + esc(T('حدّث الرقم', 'Update the number')) + '</button>' : '') + '</article>';
    }).join('');
    return '<section class="panel"><div class="panel__h"><h2>' + esc(T('الهدف: عايزين نوصل لإيه', 'The goals: where we want to be')) + '</h2>' + add(D, 'goal', T('ضيف هدف', 'Add a goal')) + '</div>' + (live(D) && past ? '<p class="panel__note">' + esc(T('الخط الرفيع هو المفروض نكون وصلنا لفين النهارده.', 'The thin line is where we should be today.')) + '</p>' : '') +
      (cards ? '<div class="mp__goals">' + cards + '</div>' : '<p class="wsempty">' + esc(T('مثلاً: نبيع 3 في مدينتي و1 في العاصمة.', 'For example: sell 3 in Madinaty and 1 in the New Capital.')) + '</p>') + '</section>';
  }
  function add(D, what, words) { return D.may && !D.over && D.plan ? '<button type="button" class="ibtn mp__add" data-mpadd2="' + what + '">' + icon('plus') + esc(words) + '</button>' : ''; }
  function moneyHtml(D) {
    if (!D.owner || !D.plan) return '';
    const L = D.goals.filter(function (g) { return /^(sale|rent)$/.test(g.kind); }), known = L.filter(function (g) { return g.gain != null; }); if (!L.length) return '';
    const sum = known.reduce(function (a, g) { return a + g.gain; }, 0), value = L.filter(function (g) { return g.kind === 'sale' && g.price != null; }).reduce(function (a, g) { return a + g.price * g.qty; }, 0), got = D.got || { n: 0, gain: 0, value: 0 };
    const t = function (l, v, s, c) { return '<div class="dl__t' + (c ? ' ' + c : '') + '"><span>' + esc(l) + '</span><b>' + v + '</b>' + (s ? '<small>' + s + '</small>' : '') + '</div>'; };
    return '<section class="panel"><div class="panel__h"><h2>' + esc(T('هنكسب كام لو الخطة اتحققت', 'What we gain if the plan is met')) + '</h2><button type="button" class="ibtn mp__add" data-mpeye aria-pressed="' + S.eye + '">' + icon('eye') + esc(S.eye ? T('غطّي المبالغ', 'Cover the amounts') : T('ورّيني المبالغ', 'Show the amounts')) + '</button></div><p class="panel__note">' + icon('shield') + ' ' + esc(T('الجزء ده ظاهر ليك إنت بس.', 'Only you see this part.')) + '</p><div class="dl__ts mp__ts">' +
      t(T('مبيعات الخطة', 'Sales in the plan'), value ? cash(value) : '—', esc(L.reduce(function (a, g) { return a + (g.kind === 'sale' ? g.qty : 0); }, 0) + T(' وحدة بيع', ' units sold'))) + t(T('العمولة المتوقعة', 'Expected commission'), known.length ? cash(sum) : '—', known.length < L.length ? esc(T('فيه هدف ناقصه سعر أو نسبة', 'A goal lacks its price or percentage')) : esc(T('العدد × السعر × النسبة', 'count × price × percentage')), 'is-go') +
      t(T('اللي جه فعلاً الشهر ده', 'What really came in'), cash(got.gain), esc(T('من صفقات اتوافق عليها: ', 'From approved deals: ') + got.n) + (known.length && sum ? bar(got.gain / sum * 100) : '')) + '</div>' +
      (known.length ? '<details class="mp__how"><summary>' + esc(T('اتحسبت إزاي', 'How it is worked out')) + '</summary><ul>' + known.map(function (g) { return '<li>' + esc(goalName(g) + ': ' + n2(g.qty) + ' × ') + cash(g.price) + esc(' × ' + n2((Number(g.pct_buyer) || 0) + (Number(g.pct_seller) || 0)) + '% = ') + cash(g.gain) + '</li>'; }).join('') + '</ul></details>' : '') + '</section>';
  }

  /* ---------------------------------------------------------------- 3. road */
  function lanes(D) {
    const by = {}, L = [];
    const lane = function (w) { const k = w ? w.person : ''; if (!by[k]) { by[k] = { who: w, steps: [], duties: [] }; L.push(by[k]); } return by[k]; };
    D.steps.forEach(function (s) { lane(s.who).steps.push(s); }); D.duties.forEach(function (d) { lane(d.who).duties.push(d); });
    return L.sort(function (a, b) { return (b.who && b.who.person === D.me ? 1 : 0) - (a.who && a.who.person === D.me ? 1 : 0); });
  }
  function roadHtml(D) {
    if (!D.steps.length && !D.duties.length && !D.may) return '';
    const n = gap(D.month, D.last) + 1, cols = [], t = D.today; for (let i = 0; i < n; i++) cols.push(plus(D.month, i));
    const inM = t >= D.month && t <= D.last, tcol = inM ? gap(D.month, t) + 1 : 0, L = lanes(D);
    const head = '<div class="mp__lane mp__lane--h"><span></span><div class="mp__track">' + cols.map(function (d, i) { return '<span class="mp__d' + (d === t ? ' is-now' : '') + (dow(d) === 5 ? ' is-off' : '') + '" style="grid-column:' + (i + 1) + '" title="' + esc(dayWord(d, { weekday: 'long' })) + '">' + (i + 1) + '</span>'; }).join('') + '</div></div>';
    const rows = L.map(function (l) {
      const ends = []; let html = '';
      l.steps.forEach(function (s) {
        const a = gap(D.month, s.from), b = gap(D.month, s.to), len = b - a + 1, words = Math.ceil(s.title.length * 7.4 / 25) + 1, need = Math.min(n, len >= words + 1 ? len : len + words), flip = len < need && a + need > n;
        const x = flip ? Math.max(0, b + 1 - need) : a, w = flip ? b + 1 - x : need; let r = 0; while (ends[r] > x) r++; ends[r] = x + w;
        const st = stepState(s, t);
        html += '<button type="button" class="mp__s is-' + st + (len < need ? ' is-short' : '') + (flip ? ' is-flip' : '') + '" data-mpstep="' + s.id + '" style="grid-column:' + (x + 1) + ' / span ' + w + ';grid-row:' + (r + 1) + '" aria-label="' + esc(s.title + '، ' + nm(s.who) + '، ' + dayWord(s.from) + ' - ' + dayWord(s.to) + '، ' + W(STATE[st])) + '"><i data-mpbar="' + s.id + '" style="inline-size:' + (len / w * 100) + '%">' + (st === 'done' ? icon('check') : st === 'late' ? icon('clock') : st === 'stuck' ? icon('close') : '') + (len < need ? '' : '<span>' + U(s.title) + '</span>') + '</i>' + (len < need ? '<span>' + U(s.title) + '</span>' : '') + '</button>';
      });
      let r = ends.length;
      l.duties.forEach(function (d) { r++; html += '<span class="mp__du" style="grid-column:' + (gap(D.month, d.from) + 1) + ' / ' + (gap(D.month, d.to) + 2) + ';grid-row:' + r + '"><b>' + U(d.title) + ' × ' + d.amount + '</b> <small>' + esc(daysWord(d.days)) + '</small></span>'; });
      return '<div class="mp__lane"><span class="mp__who"><i class="face">' + esc((nm(l.who) || '؟').charAt(0)) + '</i><b>' + esc(nm(l.who) || T('محدش', 'Nobody')) + '</b></span><div class="mp__track">' + (tcol ? '<i class="mp__now" style="grid-column:' + tcol + ' / ' + (tcol + 1) + '"></i>' : '') + html + '</div></div>';
    }).join('');
    /* The phone walks the same road from top to bottom, a week at a time. */
    const wk = [], put = {}; D.steps.forEach(function (s) { const k = Math.min(4, Math.floor(gap(D.month, s.from) / 7)); if (!put[k]) { put[k] = []; wk.push(k); } put[k].push(s); });
    const road = wk.sort().map(function (k) {
      const a = plus(D.month, k * 7), b = k === 4 ? D.last : [plus(a, 6), D.last].sort()[0];
      return '<li class="mp__wk' + (t >= a && t <= b ? ' is-now' : '') + '"><h3>' + esc(T('الأسبوع ', 'Week ') + (k + 1)) + ' <small>' + esc(dayWord(a, { month: undefined }) + ' - ' + dayWord(b)) + '</small></h3><ol>' + put[k].map(function (s) { const st = stepState(s, t); return '<li class="mp__st is-' + st + '"><button type="button" data-mpstep="' + s.id + '"><b>' + U(s.title) + '</b><small>' + esc((nm(s.who) || T('محدش', 'Nobody')) + ' · ' + dayWord(s.from) + (s.to === s.from ? '' : ' - ' + dayWord(s.to))) + '</small><em>' + esc(W(STATE[st])) + '</em></button></li>'; }).join('') + '</ol></li>';
    }).join('');
    const daily = D.duties.length ? '<li class="mp__wk"><h3>' + esc(T('كل يوم', 'Every day')) + '</h3><ol>' + D.duties.map(function (d) { return '<li class="mp__st is-daily"><div><b>' + U(d.title) + ' × ' + d.amount + '</b><small>' + esc((nm(d.who) || '') + ' · ' + daysWord(d.days)) + '</small></div></li>'; }).join('') + '</ol></li>' : '';
    return '<section class="panel"><div class="panel__h"><h2>' + esc(T('الطريق: مين يعمل إيه وإمتى', 'The road: who does what, and when')) + '</h2>' + add(D, 'step', T('ضيف خطوة', 'Add a step')) + '</div>' +
      (L.length ? '<p class="panel__note">' + esc(T('كل سطر حد من الفريق. دوس على أي خطوة تفتحها. السهم يعني لازم اللي قبلها تخلص الأول.', 'Each line is one person. Press a step to open it. An arrow means the one before it has to be finished first.')) + '</p>' +
        '<div class="mp__g" style="--n:' + n + '" data-mpg>' + head + rows + '<svg class="mp__w" aria-hidden="true"></svg></div><ol class="mp__road">' + daily + road + '</ol>' +
        '<p class="mp__key">' + ['todo', 'doing', 'done', 'late', 'stuck'].map(function (k) { return '<span class="is-' + k + '"><i></i>' + esc(W(STATE[k])) + '</span>'; }).join('') + '</p>'
        : '<p class="wsempty">' + esc(T('مثلاً: «صوّر 20 شقة» لرنا في أول أسبوع، وبعدها «انشرهم» لمحمد.', 'For example: "Photograph 20 flats" for Rana in week one, then "Publish them" for Mohamed.')) + '</p>') + '</section>';
  }
  /* The arrows are measured from the bars as they really came out. */
  function wires() {
    const g = $('[data-mpg]', host()), D = S.d, svg = g && $('.mp__w', g); if (!svg || !g.offsetParent) return;
    const o = g.getBoundingClientRect(), rtl = getComputedStyle(g).direction === 'rtl', at = function (id) { const b = $('[data-mpbar="' + id + '"]', g); return b && b.getBoundingClientRect(); };
    svg.setAttribute('viewBox', '0 0 ' + o.width + ' ' + o.height);
    svg.innerHTML = D.steps.map(function (s) {
      const a = s.after && at(s.after), b = at(s.id); if (!a || !b) return '';
      const from = D.steps.filter(function (x) { return x.id === s.after; })[0], x1 = (rtl ? a.left : a.right) - o.left, x2 = (rtl ? b.right : b.left) - o.left, y1 = a.top + a.height / 2 - o.top, y2 = b.top + b.height / 2 - o.top, k = rtl ? -1 : 1, m = x1 + 7 * k, h = 5 * k;
      const go = k * (x2 - x1) > 16, mid = (y1 + y2) / 2 + (y2 > y1 ? 6 : -6);
      const p = go ? 'M' + x1 + ' ' + y1 + 'H' + m + 'V' + y2 + 'H' + (x2 - h) : 'M' + x1 + ' ' + y1 + 'H' + m + 'V' + mid + 'H' + (x2 - 9 * k) + 'V' + y2 + 'H' + (x2 - h);
      return '<g class="' + (from && from.state === 'done' ? 'is-ok' : '') + '"><path d="' + p + '"/><path class="tip" d="M' + x2 + ' ' + y2 + 'l' + (-6 * k) + ' -4v8z"/></g>';
    }).join('');
  }

  /* --------------------------------------------------------------- 4. daily */
  function dailyHtml(D) {
    const L = D.duties.filter(function (d) { return d.log; }); if (!L.length && !D.may) return '';
    const t = D.today;
    const rows = L.map(function (d) {
      const all = d.log.length, done = d.log.reduce(function (a, x) { return a + Math.min(x.n, d.amount); }, 0), full = d.log.filter(function (x) { return x.n >= d.amount; }).length, passed = d.log.filter(function (x) { return x.day < t || x.n >= d.amount; }).length;
      const cells = d.log.map(function (x) {
        const c = x.n >= d.amount ? 'full' : x.day === t ? 'now' : x.n ? 'part' : 'none', say = dayWord(x.day, { weekday: 'long' }) + ': ' + x.n + T(' من ', ' of ') + d.amount + (x.late ? T('، اتكتب متأخر', ', written late') : '') + (x.note ? ' (' + x.note + ')' : '');
        return '<span class="mp__c is-' + c + '" role="img" title="' + esc(say) + '" aria-label="' + esc(say) + '"><small>' + Number(x.day.slice(8)) + '</small><b>' + x.n + '</b></span>';
      }).join('');
      return '<li class="mp__du2"><div class="mp__duh"><i class="face">' + esc((nm(d.who) || '؟').charAt(0)) + '</i><div><b>' + U(d.title) + '</b><small>' + esc(nm(d.who) + ' · ' + d.amount + T(' في اليوم · ', ' a day · ') + daysWord(d.days)) + '</small></div>' +
        '<span class="mp__sum">' + (all ? esc(T('أيام كاملة: ', 'Full days: ') + full + T(' من ', ' of ') + passed) : esc(T('لسه مبدأش', 'Not started yet'))) + '</span>' + (D.may && !D.over ? '<button type="button" class="mp__e" data-mpedit="duty" data-id="' + d.id + '" aria-label="' + esc(T('عدّل: ', 'Change: ') + d.title) + '">' + icon('file') + '</button>' : '') + '</div>' + (all ? '<div class="mp__cs">' + cells + '</div>' : '') + (done && d.kind === 'ads' ? '<small class="u-muted">' + esc(T('اتنشر الشهر ده: ', 'Published this month: ') + d.log.reduce(function (a, x) { return a + x.n; }, 0)) + '</small>' : '') + '</li>';
    }).join('');
    return '<section class="panel"><div class="panel__h"><h2>' + esc(D.may ? T('الشغل اليومي: مين عمل اللي عليه', 'Every day: who did their part') : T('شغلك اليومي', 'Your daily part')) + '</h2>' + add(D, 'duty', T('ضيف شغل يومي', 'Add a daily duty')) + '</div>' +
      (rows ? '<p class="panel__note">' + esc(T('كل مربع يوم. الرقم الكبير اتعمل كام. اليوم بيتقفل بعده بيوم، فمحدش يملا أسبوع فات.', 'One square a day; the large number is how many were done. A day closes one day later, so nobody fills in last week.')) + '</p><ul class="mp__dus">' + rows + '</ul>'
        : '<p class="wsempty">' + esc(T('مثلاً: هشام ينشر 5 إعلانات كل يوم، ويشوف 3 إعلانات في أنهي صفحة.', 'For example: Hisham publishes 5 adverts a day, and checks which page 3 of them are on.')) + '</p>') + '</section>';
  }

  /* -------------------------------------------------------- 5. where we stand */
  function spots(D) {
    const by = {}, L = [];
    D.checks.forEach(function (c) { const k = c.portal + '|' + (c.code || '') + '|' + String(c.term || '').trim().toLowerCase(); if (!by[k]) { by[k] = { last: c, all: [] }; L.push(by[k]); } by[k].all.push(c); });
    return L;
  }
  function badPage(p) { return p === 0 || p > 2; }
  function standHtml(D) {
    const L = spots(D), t = D.today, one = L.filter(function (x) { return x.last.page === 1; }).length, bad = L.filter(function (x) { return badPage(x.last.page); }).length;
    const sort = L.slice().sort(function (a, b) { const v = function (x) { return x.last.page === 0 ? 9 : x.last.page; }; return v(b) - v(a); });
    const rows = sort.map(function (x, i) {
      const c = x.last, h = x.all.slice(0, 8).reverse(), old = gap(c.day, t) > 3;
      const prev = x.all[1], rank = function (p) { return p === 0 ? 9 : p; }, move = !prev ? '' : rank(c.page) < rank(prev.page) ? ['طلع', 'moved up', 'ok'] : rank(c.page) > rank(prev.page) ? ['نزل', 'moved down', 'bad'] : ['زي ما هو', 'same', ''];
      return '<li class="mp__sp"' + (i > 7 ? ' data-mpmore hidden' : '') + '><span class="mp__pg is-p' + c.page + '">' + esc(W(PAGE_[c.page])) + '</span><div><b>' + esc(W(PORTAL[c.portal])) + (c.term ? ': ' + U(c.term) : '') + '</b><small>' + (c.code ? '<a class="linkish" href="inventory.html#unit=' + esc(c.code) + '">' + esc(T('الوحدة ', 'Unit ') + c.code) + '</a> · ' : '') + esc(near(c.day, t) + ' · ' + nm(c.who) + (c.rank ? T(' · ترتيبه ', ' · position ') + c.rank : '') + (c.note ? ' · ' + c.note : '')) + (move ? ' · <em class="' + (move[2] ? 'is-' + move[2] : '') + '">' + esc(T(move[0], move[1])) + '</em>' : '') + '</small>' +
        (h.length > 1 ? '<span class="mp__tr" role="img" aria-label="' + esc(h.map(function (z) { return dayWord(z.day) + ' ' + W(PAGE_[z.page]); }).join(T('، ', ', '))) + '">' + h.map(function (z) { return '<i class="is-p' + z.page + '" title="' + esc(dayWord(z.day) + ': ' + W(PAGE_[z.page])) + '">' + (z.page === 0 ? '×' : z.page === 4 ? '+3' : z.page) + '</i>'; }).join('') + '</span>' : '') + '</div>' +
        '<div class="mp__acts">' + (badPage(c.page) && c.code ? '<a class="ibtn ibtn--go" href="inventory.html#unit=' + esc(c.code) + '">' + esc(T('حسّن الإعلان', 'Improve the advert')) + '</a>' : '') + '<button type="button" class="ibtn' + (old ? ' ibtn--go' : '') + '" data-mpagain="' + c.id + '">' + esc(T('شوفه تاني', 'Check again')) + '</button>' + (c.mine && c.day === t ? '<button type="button" class="ibtn" data-mpundo="' + c.id + '">' + esc(T('غلطة، شيلها', 'A slip, remove it')) + '</button>' : '') + '</div></li>';
    }).join('');
    return '<section class="panel"><div class="panel__h"><h2>' + esc(T('إعلاناتنا في أنهي صفحة', 'Which page our adverts are on')) + '</h2><button type="button" class="ibtn ibtn--go mp__add" data-mpcheck="">' + icon('plus') + esc(T('سجّل مكان إعلان', 'Record a position')) + '</button></div>' +
      '<p class="panel__note">' + esc(T('العميل بيشوف أول صفحة، وتاني صفحة، ويمكن التالتة. بعد كده إعلانك كأنه مش موجود.', 'A buyer looks at page one, page two, maybe page three. After that an advert may as well not exist.')) + '</p>' +
      (L.length ? '<div class="dl__ts mp__ts"><div class="dl__t"><span>' + esc(T('في الصفحة الأولى', 'On page one')) + '</span><b>' + one + ' <em>' + esc(T('من ', 'of ') + L.length) + '</em></b></div><div class="dl__t"><span>' + esc(T('محتاج شغل: الصفحة 3 أو أبعد', 'Needs work: page 3 or further')) + '</span><b>' + bad + '</b></div><div class="dl__t"><span>' + esc(T('آخر مرة حد شاف', 'Last looked at')) + '</span><b>' + esc(near(D.checks[0].day, t)) + '</b></div></div><ul class="mp__sps">' + rows + '</ul>' + (sort.length > 8 ? '<button type="button" class="linkish" data-mpall2>' + esc(T('اعرض الباقي ', 'Show the other ') + (sort.length - 8)) + '</button>' : '')
        : '<p class="wsempty">' + esc(T('محدش سجّل حاجة لسه. ابحث على الموقع زي العميل، واكتب لقيت إعلاننا في أنهي صفحة.', 'Nothing recorded yet. Search the site the way a buyer does, and write which page our advert is on.')) + '</p>') + '</section>';
  }

  /* --------------------------------------------------------------- the page */
  function draw() {
    const h = host(), D = S.d;
    if (!h || !window.DARAK_TEAM || DARAK_TEAM.tab() !== 'plan') return;
    if (S.err && S.err.why === 'notready') { h.innerHTML = '<div class="note note--plain"><strong>' + esc(T('الصفحة دي جاهزة، وناقصها خطوة واحدة', 'This page is ready, with one step left')) + '</strong><p>' + esc(T('لازم يتشغّل تحديث قاعدة البيانات رقم 0019. لحد ما ده يحصل مفيش خطة هتتحفظ.', 'Database update 0019 has to be switched on. Until then no plan can be saved.')) + '</p></div>'; return; }
    if (!D) { h.innerHTML = S.err ? '<p class="wsempty">' + esc(why(S.err)) + '</p><button type="button" class="btn btn--sm" data-mpretry>' + esc(T('جرّب تاني', 'Try again')) + '</button>' : '<div class="skel"><span></span><span></span><span></span></div>'; return; }
    D.over = D.last < D.today;
    const nowM = D.today.slice(0, 8) + '01', nextM = plus(D.month, 32).slice(0, 8) + '01', nx = plus(nowM, 32).slice(0, 8) + '01', P = D.plan, L = mine(D);
    const hasNext = D.months.some(function (m) { return m.month === nx; });
    const top = '<div class="ws-bar dl__bar0"><div class="seg"><button type="button" class="seg__b" data-mpm="' + (plus(D.month, -1).slice(0, 8) + '01') + '" aria-label="' + esc(T('الشهر اللي فات', 'Previous month')) + '">' + icon(ar() ? 'right' : 'left') + '</button><span class="seg__b mp__mon" aria-live="polite">' + esc(monthWord(D.month)) + '</span><button type="button" class="seg__b" data-mpm="' + nextM + '" aria-label="' + esc(T('الشهر اللي جاي', 'Next month')) + '">' + icon(ar() ? 'left' : 'right') + '</button></div>' +
      (D.month === nowM ? (D.may || hasNext ? '<button type="button" class="btn btn--sm btn--ghost" data-mpm="' + nx + '">' + icon('calendar') + '<span>' + esc((hasNext ? T('خطة ', 'Plan for ') : T('اكتب خطة ', 'Write the plan for ')) + monthOnly(nx)) + '</span></button>' : '') : '<button type="button" class="btn btn--sm btn--ghost" data-mpm="' + nowM + '"><span>' + esc(T('ارجع للشهر ده', 'Back to this month')) + '</span></button>') +
      (P && D.may && !D.over ? '<button type="button" class="btn btn--sm btn--ghost" data-mphead>' + icon('file') + '<span>' + esc(T('العنوان والملاحظة', 'Title and note')) + '</span></button>' : '') +
      (D.owner ? '<button type="button" class="btn btn--sm btn--ghost" data-mpwho>' + icon('shield') + '<span>' + esc(T('مين يكتب الخطة', 'Who writes the plan')) + '</span></button>' : '') + '</div>';
    let body;
    if (!P) {
      const from = D.may ? D.months.filter(function (m) { return m.month !== D.month; }).pop() : null;
      body = '<section class="panel mp__empty">' + icon('flag') + '<h2>' + esc(T('مفيش خطة لشهر ', 'No plan for ') + monthOnly(D.month) + T(D.may ? ' لسه' : ' منشورة لسه', D.may ? ' yet' : ' has been published yet')) + '</h2>' +
        (D.may && !D.over ? '<p>' + esc(T('هتكتب: عايزين نبيع كام، مين يعمل إيه وإمتى، وإيه اللي يتعمل كل يوم. محدش هيشوفها غير لما تنشرها.', 'You write what to sell, who does what and when, and what is done every day. Nobody sees it until you publish it.')) + '</p><div class="mp__acts"><button type="button" class="btn btn--gold" data-mpstart>' + icon('plus') + '<span>' + esc(T('ابدأ خطة جديدة', 'Start a new plan')) + '</span></button>' +
          (from ? '<button type="button" class="btn btn--ghost" data-mpcopy="' + from.month + '">' + icon('copy') + '<span>' + esc(T('ابدأ من خطة ', 'Start from ') + monthOnly(from.month)) + '</span></button>' : '') + '</div>' : '<p>' + esc(D.over ? T('الشهر ده خلص من غير خطة مكتوبة.', 'That month ended without a written plan.') : T('أول ما الإدارة تنشرها هتلاقي هنا اللي عليك.', 'As soon as management publishes it, your part shows here.')) + '</p>') + '</section>';
    } else {
      const stuck = D.may ? D.steps.filter(function (s) { return s.state === 'stuck'; }) : [];
      body = (P.state === 'draft' ? '<div class="note note--warn mp__draft"><div><strong>' + esc(T('دي مسودة: محدش من الفريق شايفها', 'This is a draft: nobody in the team sees it')) + '</strong><p>' + esc(T('كمّلها براحتك، ولما تبقى جاهزة انشرها.', 'Finish it in your own time, and publish it when it is ready.')) + '</p></div><button type="button" class="btn btn--gold" data-mppub>' + icon('check') + '<span>' + esc(T('انشرها للفريق', 'Publish it to the team')) + '</span></button></div>' : '') +
        (P.title || P.note ? '<header class="mp__t">' + (P.title ? '<h2>' + U(P.title) + '</h2>' : '') + (P.note ? '<p dir="auto">' + esc(P.note) + '</p>' : '') + '</header>' : '') +
        (stuck.length ? '<section class="panel mp__stuck"><div class="panel__h"><h2>' + esc(T('واقف ومحتاج منك', 'Stuck, and needs you')) + '</h2><b class="tn tn--in">' + stuck.length + '</b></div><ul class="mp__mine">' + stuck.map(function (s) { return '<li class="mp__m is-stuck"><div><b>' + U(s.title) + '</b><small>' + esc(nm(s.who) + ': ') + U(s.said || '') + '</small></div><div class="mp__acts"><button type="button" class="ibtn ibtn--go" data-mpstep="' + s.id + '">' + esc(T('افتحها', 'Open')) + '</button></div></li>'; }).join('') + '</ul></section>' : '') +
        (L.length ? '<section class="panel mp__home"><div class="panel__h"><h2>' + esc(T('عليك النهارده', 'Yours today')) + '</h2></div>' + mineHtml(L, D) + '</section>' : '') +
        goalsHtml(D) + moneyHtml(D) + roadHtml(D) + dailyHtml(D);
    }
    h.innerHTML = top + body + (D.month === nowM || !P ? standHtml(D) : '') +
      (P && P.state === 'live' && D.may && !D.over ? '<p class="u-small u-muted">' + esc(T('الخطة منشورة. أي تعديل بيظهر للفريق على طول.', 'The plan is published. Any change shows to the team at once.')) + ' <button type="button" class="linkish" data-mpunpub>' + esc(T('رجّعها مسودة', 'Make it a draft again')) + '</button></p>' : '');
    DARAK.hydrateIcons(h); wires();
  }

  /* ---------------------------------------------------------------- windows */
  function F(l, inner, small, cls) { return '<label class="field' + (cls ? ' ' + cls : '') + '"><span>' + esc(l) + '</span>' + inner + (small ? '<small class="u-small u-muted">' + esc(small) + '</small>' : '') + '</label>'; }
  function G(l, inner, small, attr) { return '<fieldset class="mp__fs"' + (attr || '') + '><legend>' + esc(l) + '</legend><div class="mp__chs">' + inner + '</div>' + (small ? '<small class="u-small u-muted">' + esc(small) + '</small>' : '') + '</fieldset>'; }
  function chip(type, name, value, on, words) { return '<label class="mp__ch"><input type="' + type + '" name="' + name + '" value="' + esc(value) + '"' + (on ? ' checked' : '') + '><span>' + esc(words) + '</span></label>'; }
  function people(v, blank) { return '<select class="input" name="person"><option value="">' + esc(blank) + '</option>' + S.d.mates.map(function (p) { return '<option value="' + esc(p.person) + '"' + (p.person === v ? ' selected' : '') + '>' + esc(nm(p)) + '</option>'; }).join('') + '</select>'; }
  function inp(name, v, more) { return '<input class="input" name="' + name + '" value="' + esc(v == null ? '' : v) + '" autocomplete="off" ' + (more || '') + '>'; }
  function dayIn(name, v) { return '<input class="input" type="date" name="' + name + '" value="' + esc(v || '') + '" min="' + S.d.month + '" max="' + S.d.last + '">'; }
  /** o: {title, text, body, go, run(form), drop:{words, sure, run}} */
  function ask(o) {
    dlg().dialog('<form data-mpask novalidate>' + dlg().head(o.title) + '<div class="tdlg__b">' + (o.text ? '<p>' + esc(o.text) + '</p>' : '') + (o.body || '') + '</div><footer class="tdlg__f"><p class="err" data-derr hidden role="alert"></p><button type="submit" class="btn btn--gold">' + esc(o.go) + '</button><button type="button" class="btn btn--ghost" data-tclose>' + esc(T('إلغاء', 'Cancel')) + '</button>' + (o.drop ? '<button type="button" class="btn btn--ghost mp__drop" data-mpdrop>' + esc(o.drop.words) + '</button>' : '') + '</footer></form>', o.title);
    const f = $('[data-mpask]'); f._run = o.run; f._drop = o.drop; if (o.ready) o.ready(f);
    const i = $('input:not([type=radio]):not([type=checkbox]):not([type=date]), textarea', f); if (i && !o.quiet && window.innerWidth > 700) i.focus();
    return f;
  }
  function after(p, words) {
    return p.then(function (r) {
      const e = $('.tdlg [data-derr]');
      if (!r || !r.ok) { if (e) { e.textContent = why(r); e.hidden = false; } else DARAK.toast(why(r)); return r; }
      const w = typeof words === 'function' ? words(r) : words; if (w) DARAK.toast(w);
      if (e) dlg().close();
      if (window.DARAK_TEAM) DARAK_TEAM.pulse();
      return (host() && DARAK_TEAM.tab() === 'plan' ? load() : home()).then(function () { return r; });
    });
  }
  function saved() { return T('اتحفظ', 'Saved'); }
  function val(f, k) { const e = f.elements[k]; return e ? String(e.value || '').trim() : ''; }
  function on(f, k) { return $$('[name="' + k + '"]:checked', f).map(function (x) { return x.value; }); }

  function goalForm(g) {
    const D = S.d, x = g || { kind: 'sale', place: 'madinaty' }, pr = D.rates || {};
    const usual = function (k) { return pr[k] || pr.other || {}; };
    const paint = function (f) {
      const k = on(f, 'kind')[0], money = k === 'sale' || k === 'rent';
      $('[data-k=place]', f).hidden = k !== 'sale'; $('[data-k=money]', f).hidden = !money; $('[data-k=title]', f).hidden = k !== 'other';
      $('[data-mpsay]', f).textContent = T(GOAL[k][3], GOAL[k][4]);
      if (D.owner) {
        if (!f.dataset.pct) { const u = k === 'sale' ? usual(val(f, 'place')) : {}; f.elements.pct_buyer.value = u.buyer == null ? '' : u.buyer; f.elements.pct_seller.value = u.seller == null ? '' : u.seller; }
        $('[data-l=pb]', f).textContent = k === 'rent' ? T('من المستأجر % من شهر', 'From the tenant, % of a month') : T('من المشتري %', 'From the buyer %'); $('[data-l=ps]', f).textContent = k === 'rent' ? T('من المالك % من شهر', 'From the owner, % of a month') : T('من البايع %', 'From the seller %');
        const q = num(val(f, 'qty')), p = num(val(f, 'price')), a = num(val(f, 'pct_buyer')), b = num(val(f, 'pct_seller')), has = a != null || b != null;
        $('[data-mpgain]', f).innerHTML = !money ? '' : q && p && has ? esc(T('العمولة المتوقعة: ', 'Expected commission: ')) + '<b>' + esc(egp(q * p * ((a || 0) + (b || 0)) / 100)) + '</b> <small>' + esc(n2(q) + ' × ' + n2(p) + ' × ' + n2((a || 0) + (b || 0)) + '%') + '</small>' : esc(T('اكتب العدد والسعر والنسبة، والعمولة هتتحسب هنا.', 'Fill in the count, the price and the percentage, and the commission shows here.'));
      }
      $('[data-l=price]', f).textContent = k === 'rent' ? T('إيجار الشهر تقريباً (ج)', 'Usual monthly rent (EGP)') : T('سعر الوحدة تقريباً (ج)', 'Usual price of one (EGP)');
    };
    const f = ask({
      title: g ? T('عدّل الهدف', 'Change the goal') : T('هدف جديد', 'New goal'), go: T('احفظ', 'Save'), quiet: true,
      body: G(T('عايزين إيه؟', 'What do we want?'), Object.keys(GOAL).map(function (k) { return chip('radio', 'kind', k, x.kind === k, W(GOAL[k])); }).join('')) + '<p class="u-small u-muted" data-mpsay></p>' +
        '<div data-k="title">' + F(T('الهدف بالكلام', 'The goal in words'), inp('title', x.title, 'maxlength="160"')) + '</div>' +
        '<div class="tdlg__g tdlg__g--2">' + F(T('العدد', 'How many'), inp('qty', x.qty == null ? '' : x.qty, 'inputmode="numeric"')) + '<div data-k="place">' + F(T('المكان', 'Place'), '<select class="input" name="place">' + '<option value="">' + esc(T('أي مكان', 'Any place')) + '</option>' + placeList().map(function (p) { return '<option value="' + esc(p[0]) + '"' + (p[0] === x.place ? ' selected' : '') + '>' + esc(T(p[1], p[2])) + '</option>'; }).join('') + '</select>') + '</div></div>' +
        '<div data-k="money"><div class="tdlg__g' + (D.owner ? '' : ' tdlg__g--2') + '"><label class="field"><span data-l="price"></span>' + inp('price', x.price == null ? '' : n2(x.price), 'inputmode="numeric"') + '</label>' + (D.owner ? '<label class="field"><span data-l="pb"></span>' + inp('pct_buyer', x.pct_buyer, 'inputmode="decimal"') + '</label><label class="field"><span data-l="ps"></span>' + inp('pct_seller', x.pct_seller, 'inputmode="decimal"') + '</label>' : '') + '</div>' + (D.owner ? '<p class="mp__calc" data-mpgain></p><small class="u-small u-muted">' + esc(T('النسبة والعمولة ظاهرين ليك إنت بس. النسبة بتتملي من «الصفقات ← النسب» لكل مكان.', 'Only you see the percentage and the commission. It is filled from "Deals, Percentages" for each place.')) + '</small>' : '') + '</div>' +
        '<div class="tdlg__g tdlg__g--2">' + F(T('مين المسؤول؟', 'Who is responsible?'), people(x.who && x.who.person, T('الفريق كله', 'The whole team'))) + F(T('لحد يوم (اختياري)', 'By this day (optional)'), dayIn('by_day', x.by_day)) + '</div>',
      run: function (f) { return after(C.deskPlanItem(D.plan.id, 'goal', g && g.id, { kind: on(f, 'kind')[0], title: on(f, 'kind')[0] === 'other' ? val(f, 'title') : '', place: val(f, 'place'), qty: num(val(f, 'qty')), price: num(val(f, 'price')), pct_buyer: num(val(f, 'pct_buyer')), pct_seller: num(val(f, 'pct_seller')), person: val(f, 'person'), by_day: val(f, 'by_day') }), saved()); },
      drop: g && { words: T('شيل الهدف', 'Remove the goal'), sure: T('تشيل الهدف ده من الخطة؟', 'Remove this goal from the plan?'), run: function () { return after(C.deskPlanItem(D.plan.id, 'goal', g.id, { del: true }), T('اتشال', 'Removed')); } }
    });
    if (g) f.dataset.pct = '1';
    f.addEventListener('input', function (e) { if (/^pct_/.test(e.target.name)) f.dataset.pct = '1'; paint(f); }); f.addEventListener('change', function (e) { if (e.target.name === 'price' && num(e.target.value)) e.target.value = n2(num(e.target.value)); paint(f); }); paint(f);
  }

  function stepForm(s) {
    const D = S.d, x = s || {}, n = gap(D.month, D.last) + 1, start = D.today > D.month && D.today <= D.last ? D.today : D.month;
    const weeks = [0, 1, 2, 3].map(function (k) { return [plus(D.month, k * 7), k === 3 ? D.last : plus(D.month, k * 7 + 6)]; });
    const f = ask({
      title: s ? T('عدّل الخطوة', 'Change the step') : T('خطوة جديدة', 'New step'), go: T('احفظ', 'Save'),
      body: F(T('إيه اللي يتعمل؟', 'What has to be done?'), inp('title', x.title, 'maxlength="160" placeholder="' + esc(T('صوّر 20 شقة في B8', 'Photograph 20 flats in B8')) + '"')) +
        '<div class="tdlg__g tdlg__g--2">' + F(T('مين يعملها؟', 'Who does it?'), people(x.who && x.who.person, T('اختار', 'Choose'))) + F(T('تبدأ بعد إيه؟ (اختياري)', 'Starts after what? (optional)'), '<select class="input" name="after"><option value="">' + esc(T('مش مستنية حاجة', 'It waits for nothing')) + '</option>' + D.steps.filter(function (q) { return q.id !== x.id; }).map(function (q) { return '<option value="' + q.id + '"' + (q.id === x.after ? ' selected' : '') + '>' + esc(q.title + ' (' + nm(q.who) + ')') + '</option>'; }).join('') + '</select>') + '</div>' +
        '<div class="mp__chs">' + weeks.map(function (w, k) { return '<button type="button" class="chip2" data-mpwk="' + w.join('|') + '">' + esc(T('أسبوع ', 'Week ') + (k + 1)) + '</button>'; }).join('') + '<button type="button" class="chip2" data-mpwk="' + D.month + '|' + D.last + '">' + esc(T('الشهر كله', 'The whole month')) + '</button></div>' +
        '<div class="tdlg__g tdlg__g--2">' + F(T('من يوم', 'From'), dayIn('from', x.from || start)) + F(T('لحد يوم', 'Until'), dayIn('to', x.to || [plus(start, 6), D.last].sort()[0])) + '</div>' +
        F(T('تفاصيل (اختياري)', 'Details (optional)'), '<textarea class="input" name="detail" rows="3" maxlength="1000">' + esc(x.detail || '') + '</textarea>'),
      run: function (f) { return after(C.deskPlanItem(D.plan.id, 'step', s && s.id, { title: val(f, 'title'), person: val(f, 'person'), after: num(val(f, 'after')), from: val(f, 'from'), to: val(f, 'to'), detail: val(f, 'detail') }), saved()); },
      drop: s && { words: T('شيل الخطوة', 'Remove the step'), sure: T('تشيل الخطوة دي من الخطة؟', 'Remove this step from the plan?'), run: function () { return after(C.deskPlanItem(D.plan.id, 'step', s.id, { del: true }), T('اتشالت', 'Removed')); } }
    });
    f.dataset.n = n;
  }

  function dutyForm(d) {
    const D = S.d, x = d || { kind: 'ads', amount: 5, days: [0, 1, 2, 3, 4, 6], portals: ['propertyfinder', 'bayut'], title: '' };
    const paint = function (f) {
      const k = on(f, 'kind')[0], u = DUTY[k], t = f.elements.title;
      if (!f.dataset.t) t.value = T(u[3], u[4]);
      $('[data-k=portals]', f).hidden = k === 'calls' || k === 'other';
      $('[data-l=amount]', f).textContent = k === 'ads' ? T('كام إعلان في اليوم؟', 'How many adverts a day?') : k === 'check' ? T('كام إعلان يشوفه في اليوم؟', 'How many to check a day?') : k === 'calls' ? T('كام عميل في اليوم؟', 'How many clients a day?') : T('كام مرة في اليوم؟', 'How many times a day?');
      $('[data-mpsay]', f).textContent = k === 'calls' ? T('بيتعد لوحده من زرار «سجّل» بعد كل مكالمة.', 'Counts itself from the "Log" button after each call.') : k === 'check' ? T('بيبحث زي العميل، وبيكتب إعلاننا في الصفحة 1 ولا 2 ولا 3. كل تسجيل بيتعد.', 'They search the way a buyer does and write whether our advert is on page 1, 2 or 3. Each one recorded counts.') : T('بيدوس +1 مع كل واحدة يخلصها.', 'They press +1 for each one they finish.');
    };
    const f = ask({
      title: d ? T('عدّل الشغل اليومي', 'Change the daily duty') : T('شغل يومي جديد', 'New daily duty'), go: T('احفظ', 'Save'), quiet: true,
      body: G(T('يعمل إيه كل يوم؟', 'What is done every day?'), Object.keys(DUTY).map(function (k) { return chip('radio', 'kind', k, x.kind === k, W(DUTY[k])); }).join('')) + '<p class="u-small u-muted" data-mpsay></p>' +
        F(T('بالكلام', 'In words'), inp('title', x.title, 'maxlength="160"')) +
        '<div class="tdlg__g tdlg__g--2">' + F(T('مين المسؤول؟', 'Who is responsible?'), people(x.who && x.who.person, T('اختار', 'Choose'))) + '<label class="field"><span data-l="amount"></span>' + inp('amount', x.amount, 'inputmode="numeric"') + '</label></div>' +
        G(T('فين؟', 'Where?'), Object.keys(PORTAL).map(function (k) { return chip('checkbox', 'portals', k, x.portals.indexOf(k) >= 0, W(PORTAL[k])); }).join(''), '', ' data-k="portals"') +
        G(T('أنهي أيام؟', 'Which days?'), DAYS.map(function (q) { return chip('checkbox', 'days', q[0], x.days.indexOf(q[0]) >= 0, T(q[1], q[2])); }).join('')) +
        '<div class="tdlg__g tdlg__g--2">' + F(T('من يوم', 'From'), dayIn('from', x.from || D.month)) + F(T('لحد يوم', 'Until'), dayIn('to', x.to || D.last)) + '</div>' +
        F(T('تفاصيل (اختياري)', 'Details (optional)'), inp('detail', x.detail, 'maxlength="1000"')),
      run: function (f) { const k = on(f, 'kind')[0]; return after(C.deskPlanItem(D.plan.id, 'duty', d && d.id, { kind: k, title: val(f, 'title'), detail: val(f, 'detail'), person: val(f, 'person'), amount: num(val(f, 'amount')), days: on(f, 'days').map(Number), portals: k === 'ads' || k === 'check' ? on(f, 'portals') : [], from: val(f, 'from'), to: val(f, 'to') }), saved()); },
      drop: d && { words: T('وقّف الشغل ده', 'Stop this duty'), sure: T('توقّفه؟ الأيام اللي اتعملت بتفضل في السجل.', 'Stop it? The days already worked stay in the record.'), run: function () { return after(C.deskPlanItem(D.plan.id, 'duty', d.id, { del: true }), T('اتوقّف', 'Stopped')); } }
    });
    if (d) f.dataset.t = '1';
    f.addEventListener('input', function (e) { if (e.target.name === 'title') f.dataset.t = '1'; }); f.addEventListener('change', function () { paint(f); }); paint(f);
  }

  function checkForm(p) {
    p = p || {};
    ask({
      title: T('إعلاننا في أنهي صفحة؟', 'Which page is our advert on?'), go: T('سجّله', 'Record it'), quiet: true,
      text: T('افتح الموقع، ابحث زي ما العميل بيبحث، وقلّب لحد ما تلاقي إعلان دارك.', 'Open the site, search the way a buyer does, and turn the pages until you find a Darak advert.'),
      body: G(T('أنهي موقع؟', 'Which site?'), CHECKED.map(function (k) { return chip('radio', 'portal', k, p.portal === k, W(PORTAL[k])); }).join('') ) + '<p class="u-small" data-mpopen></p>' +
        F(T('بحثت عن إيه؟', 'What did you search for?'), inp('term', p.term, 'maxlength="160" placeholder="' + esc(T('شقة 3 غرف في مدينتي', 'a 3-bedroom flat in Madinaty')) + '"'), T('اكتبها زي كل مرة، عشان نقارن باللي قبله.', 'Write it the same way each time, so it can be compared with the last one.')) +
        G(T('لقيته فين؟', 'Where did you find it?'), [1, 2, 3, 4, 0].map(function (k) { return chip('radio', 'page', k, false, W(PAGE_[k])); }).join('')) +
        '<div class="tdlg__g tdlg__g--2">' + F(T('كود الوحدة (اختياري)', 'Unit code (optional)'), inp('code', p.code, 'inputmode="numeric" dir="ltr"')) + F(T('ترتيبه في الصفحة (اختياري)', 'Its place on that page (optional)'), inp('rank', '', 'inputmode="numeric"')) + '</div>' + F(T('ملاحظة (اختياري)', 'Note (optional)'), inp('note', '', 'maxlength="500"')),
      ready: function (f) { const paint = function () { const u = PORTAL[on(f, 'portal')[0]]; $('[data-mpopen]', f).innerHTML = u && u[2] ? '<a class="linkish" href="' + u[2] + '" target="_blank" rel="noopener">' + esc(T('افتح ', 'Open ') + W(u)) + '</a>' : ''; }; f.addEventListener('change', paint); paint(); },
      run: function (f) {
        const pg = on(f, 'page')[0];
        return after(C.deskAdCheck({ portal: on(f, 'portal')[0] || '', term: val(f, 'term'), code: latin(val(f, 'code')).replace(/\D/g, ''), page: pg == null ? null : Number(pg), rank: num(val(f, 'rank')), note: val(f, 'note') }), function (r) {
          const v = function (x) { return x === 0 ? 9 : x; }, n = Number(pg);
          return r.was == null ? T('اتسجّل', 'Recorded') : v(n) < v(r.was) ? T('اتسجّل. طلع عن المرة اللي فاتت', 'Recorded. It moved up') : v(n) > v(r.was) ? T('اتسجّل. نزل عن المرة اللي فاتت، محتاج شغل', 'Recorded. It moved down and needs work') : T('اتسجّل. زي المرة اللي فاتت', 'Recorded. Same as last time');
        });
      }
    });
  }

  function openStep(id) {
    const D = [S.d, S.now].filter(function (x) { return x && x.steps && x.steps.some(function (y) { return y.id === Number(id); }); })[0]; if (!D) return;
    const s = D.steps.filter(function (x) { return x.id === Number(id); })[0];
    const st = stepState(s, D.today), b = s.after && D.steps.filter(function (x) { return x.id === s.after; })[0], next = D.steps.filter(function (x) { return x.after === s.id; }), can = live(D) && (D.may || (s.who && s.who.person === D.me));
    const facts = [[T('مين', 'Who'), nm(s.who) || T('محدش', 'Nobody')], [T('إمتى', 'When'), dayWord(s.from, { weekday: 'long' }) + ' - ' + dayWord(s.to, { weekday: 'long' })], [T('الحالة', 'State'), W(STATE[st])], [T('بعد', 'After'), b ? b.title + ' (' + W(STATE[stepState(b, D.today)]) + ')' : ''], [T('مستنيينها', 'Waiting for it'), next.map(function (x) { return x.title + ' (' + nm(x.who) + ')'; }).join(T('، ', ', '))], [s.state === 'stuck' ? T('موقّفها إيه', 'What is holding it') : T('اتقال', 'Said'), s.said ? s.said + (s.said_by ? ' (' + nm(s.said_by) + ')' : '') : '']]
      .filter(function (x) { return x[1]; }).map(function (x) { return '<dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1]) + '</dd>'; }).join('');
    const btn = function (k, w, gold) { return '<button type="button" class="btn' + (gold ? ' btn--gold' : ' btn--ghost') + '" data-mpdo="' + k + '" data-id="' + s.id + '">' + esc(w) + '</button>'; };
    dlg().dialog(dlg().head(s.title) + '<div class="tdlg__b">' + (s.detail ? '<p>' + esc(s.detail) + '</p>' : '') + '<dl class="facts">' + facts + '</dl></div><footer class="tdlg__f"><p class="err" data-derr hidden role="alert"></p>' +
      (can && s.state !== 'done' ? btn('done', T('خلصت', 'Done'), true) + (s.state === 'doing' ? '' : btn('doing', s.state === 'stuck' ? T('كمّلت فيها', 'Moving again') : T('بدأت', 'Started'))) + (s.state === 'stuck' ? '' : btn('stuck', T('واقفة', 'Stuck'))) : '') + (can && s.state === 'done' ? btn('todo', T('مخلصتش، رجّعها', 'It is not done, put it back')) : '') +
      (D.may && !D.over ? '<button type="button" class="btn btn--ghost" data-mpedit="step" data-id="' + s.id + '">' + esc(T('عدّل', 'Change')) + '</button>' : '') + '<button type="button" class="btn btn--ghost" data-tclose>' + esc(T('اقفل', 'Close')) + '</button></footer>', s.title);
  }
  function stepDo(id, what) {
    if (what === 'done' || what === 'stuck') {
      const D = S.now && S.now.steps && S.now.steps.some(function (x) { return x.id === id; }) ? S.now : S.d, s = D.steps.filter(function (x) { return x.id === id; })[0] || {};
      ask({ title: s.title || '', go: what === 'done' ? T('خلصت', 'Done') : T('ابعتها للإدارة', 'Tell management'), body: F(what === 'done' ? T('عملت إيه؟', 'What did you do?') : T('إيه اللي موقّفها؟', 'What is holding it up?'), '<textarea class="input" name="note" rows="3" maxlength="1000"></textarea>', what === 'done' ? '' : T('هيظهر فوق في صفحة الإدارة على طول.', 'It shows at the top of management\u2019s page at once.')),
        run: function (f) { return after(C.deskStepDo(id, what, val(f, 'note')), what === 'done' ? T('تمام، خلصت', 'Well done') : T('وصلت للإدارة', 'Management can see it')); } });
      return;
    }
    after(C.deskStepDo(id, what), what === 'doing' ? T('بالتوفيق', 'Good luck') : T('رجعت لـ«لسه»', 'Back to not started'));
  }
  function dutyOf(id) { return [S.now, S.d].reduce(function (a, D) { return a || (D && D.duties && D.duties.filter(function (x) { return x.id === id; })[0]); }, null); }
  function dutyLog(d, day) { return (d.log.filter(function (x) { return x.day === day; })[0] || { n: 0 }); }
  function dutyNum(d, day) {
    const D = S.now || S.d, x = dutyLog(d, day);
    ask({ title: d.title, text: day === D.today ? T('المطلوب النهارده ', 'Wanted today: ') + d.amount : T('امبارح، ', 'Yesterday, ') + dayWord(day, { weekday: 'long' }) + T('. هيتكتب إنه اتسجّل متأخر.', '. It will be marked as written late.'), go: T('احفظ', 'Save'),
      body: F(T('عملت كام؟', 'How many did you do?'), inp('n', x.n || '', 'inputmode="numeric"')) + F(T('ملاحظة (اختياري)', 'Note (optional)'), inp('note', x.note, 'maxlength="500"')),
      run: function (f) { return after(C.deskDutyDo(d.id, num(val(f, 'n')), val(f, 'note'), day), function (r) { return r.n >= r.amount ? T('تمام، خلصت اللي عليك', 'Well done, that is all of it') : saved(); }); } });
  }

  function publish() {
    const D = S.d;
    ask({ title: T('تنشر خطة ', 'Publish the plan for ') + monthOnly(D.month) + T('؟', '?'), go: T('انشرها', 'Publish'),
      text: T('كل الفريق هيشوف الأهداف والطريق، وكل واحد هيلاقي اللي عليه في صفحته الرئيسية. الفلوس والنسب بتفضل عندك إنت بس.', 'Everybody sees the goals and the road, and finds their own part on their Home page. The money and percentages stay with the owner.'),
      body: '<ul class="mp__pre"><li>' + [T('أهداف: ', 'Goals: ') + D.goals.length, T('خطوات: ', 'Steps: ') + D.steps.length, T('شغل يومي: ', 'Daily duties: ') + D.duties.length].map(esc).join('</li><li>') + '</li></ul><label class="check"><input type="checkbox" name="tell" checked><span>' + esc(T('اكتب تنبيه للفريق إن الخطة نزلت', 'Write the team a notice that the plan is out')) + '</span></label>',
      run: function (f) {
        const tell = f.elements.tell.checked;
        return after(C.deskPlanSave(D.month, { state: 'live' }).then(function (r) {
          if (r && r.ok && tell) return C.deskNoticeDo('add', { title: T('خطة ', 'The plan for ') + monthOnly(D.month) + T(' نزلت', ' is out'), body: T('افتح «خطة الشهر» وشوف اللي عليك.', 'Open "Month plan" and see your part.'), pinned: false }).then(function () { return r; }, function () { return r; });
          return r;
        }), T('اتنشرت. الفريق شايفها دلوقتي', 'Published. The team can see it now'));
      } });
  }
  function writersForm() {
    const D = S.d;
    ask({ title: T('مين يكتب الخطة', 'Who writes the plan'), go: T('احفظ', 'Save'), text: T('إنت دايماً تقدر. اختار لو عايز حد تاني يكتبها أو يعدّلها معاك. مش هيشوف نسب العمولة ولا هنكسب كام.', 'You always can. Choose anybody else who may write or change it. They do not see commission percentages or the gain.'),
      body: '<div class="mp__chs">' + D.mates.filter(function (p) { return p.person !== D.me; }).map(function (p) { return chip('checkbox', 'w', p.person, D.writers.indexOf(p.person) >= 0, nm(p)); }).join('') + '</div>',
      run: function (f) {
        const now = on(f, 'w'), all = D.mates.map(function (p) { return p.person; }).filter(function (p) { return (now.indexOf(p) >= 0) !== (D.writers.indexOf(p) >= 0); });
        return after(all.reduce(function (q, p) { return q.then(function (r) { return r.ok ? C.deskPlanWriter(p, now.indexOf(p) >= 0) : r; }); }, Promise.resolve({ ok: true })), saved());
      } });
  }

  /* ------------------------------------------------------------------ press */
  function wire() {
    document.addEventListener('click', function (e) {
      const t = e.target, q = function (s) { return t.closest(s); }; let b;
      if (q('[data-mpretry]')) { S.err = null; draw(); load(); return; }
      if ((b = q('[data-mpm]'))) { S.month = b.dataset.mpm; b.disabled = true; load(); return; }
      if (q('[data-mpeye]')) { S.eye = !S.eye; draw(); return; }
      if (q('[data-mpstart]')) { b = q('[data-mpstart]'); b.disabled = true; after(C.deskPlanSave(S.d.month, {}), T('ابدأ بهدف: عايزين نبيع كام؟', 'Start with a goal: how many do we want to sell?')); return; }
      if ((b = q('[data-mpcopy]'))) { b.disabled = true; after(C.deskPlanCopy(b.dataset.mpcopy, S.d.month), T('اتنسخت. عدّل اللي محتاج تعديل، وبعدين انشرها', 'Copied. Change what needs changing, then publish it')); return; }
      if (q('[data-mppub]')) { publish(); return; }
      if (q('[data-mpunpub]')) { if (window.confirm(T('ترجّعها مسودة؟ الفريق مش هيشوفها لحد ما تنشرها تاني. اللي اتعمل مش بيضيع.', 'Make it a draft? The team will not see it until you publish it again. Nothing done is lost.'))) after(C.deskPlanSave(S.d.month, { state: 'draft' }), T('بقت مسودة', 'It is a draft now')); return; }
      if (q('[data-mphead]')) { const P = S.d.plan; ask({ title: T('العنوان والملاحظة', 'Title and note'), go: T('احفظ', 'Save'), body: F(T('الشهر ده عن إيه؟', 'What is this month about?'), inp('title', P.title, 'maxlength="160"')) + F(T('كلمة للفريق', 'A word to the team'), '<textarea class="input" name="note" rows="4" maxlength="2000">' + esc(P.note || '') + '</textarea>'), run: function (f) { return after(C.deskPlanSave(S.d.month, { title: val(f, 'title'), note: val(f, 'note') }), saved()); } }); return; }
      if (q('[data-mpwho]')) { writersForm(); return; }
      if ((b = q('[data-mpadd2]'))) { ({ goal: goalForm, step: stepForm, duty: dutyForm })[b.dataset.mpadd2](); return; }
      if ((b = q('[data-mpedit]'))) { const k = b.dataset.mpedit, id = Number(b.dataset.id), x = S.d[k === 'goal' ? 'goals' : k === 'step' ? 'steps' : 'duties'].filter(function (z) { return z.id === id; })[0]; if (x) ({ goal: goalForm, step: stepForm, duty: dutyForm })[k](x); return; }
      if ((b = q('[data-mpstep]'))) { openStep(b.dataset.mpstep); return; }
      if ((b = q('[data-mpdo]'))) { stepDo(Number(b.dataset.id), b.dataset.mpdo); return; }
      if ((b = q('[data-mpwk]'))) { const w = b.dataset.mpwk.split('|'), f = b.closest('form'); f.elements.from.value = w[0]; f.elements.to.value = w[1]; f.dataset.dirty = '1'; $$('[data-mpwk]', f).forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); return; }
      if ((b = q('[data-mpadd],[data-mpall]'))) { const d = dutyOf(Number(b.dataset.mpadd || b.dataset.mpall)), D = S.now || S.d, n = dutyLog(d, D.today).n; b.disabled = true; after(C.deskDutyDo(d.id, b.dataset.mpall ? d.amount : n + 1, null, D.today), function (r) { return r.n >= r.amount ? T('تمام، خلصت اللي عليك', 'Well done, that is all of it') : r.n + T(' من ', ' of ') + r.amount; }); return; }
      if ((b = q('[data-mpnum]'))) { dutyNum(dutyOf(Number(b.dataset.mpnum)), (S.now || S.d).today); return; }
      if ((b = q('[data-mpback]'))) { dutyNum(dutyOf(Number(b.dataset.mpback)), plus((S.now || S.d).today, -1)); return; }
      if ((b = q('[data-mpgoaln]'))) { const id = Number(b.dataset.mpgoaln), g = [S.d, S.now].reduce(function (a, D) { return a || (D && D.goals && D.goals.filter(function (x) { return x.id === id; })[0]); }, null); ask({ title: goalName(g), text: T('المطلوب ', 'Wanted: ') + n2(g.qty), go: T('احفظ', 'Save'), body: F(T('وصلنا لكام؟', 'How many so far?'), inp('n', g.done, 'inputmode="numeric"')), run: function (f) { return after(C.deskGoalSay(id, num(val(f, 'n'))), saved()); } }); return; }
      if ((b = q('[data-mpcheck]'))) { checkForm({ portal: b.dataset.mpcheck }); return; }
      if ((b = q('[data-mpagain]'))) { const c = S.d.checks.filter(function (x) { return x.id === Number(b.dataset.mpagain); })[0]; checkForm(c); return; }
      if ((b = q('[data-mpundo]'))) { b.disabled = true; after(C.deskAdCheck({ undo: Number(b.dataset.mpundo) }), T('اتشالت', 'Removed')); return; }
      if ((b = q('[data-mpall2]'))) { $$('[data-mpmore]', host()).forEach(function (x) { x.hidden = false; }); b.remove(); return; }
      if ((b = q('[data-mpdrop]'))) { const f = b.closest('form'); if (window.confirm(f._drop.sure)) { b.disabled = true; f._drop.run().then(function () { b.disabled = false; }); } }
    });
    document.addEventListener('input', function (e) { const f = e.target.closest && e.target.closest('[data-mpask]'); if (f) { const x = $('[data-derr]', f); if (x) x.hidden = true; } });
    document.addEventListener('submit', function (e) { const f = e.target; if (!f.matches('[data-mpask]')) return; e.preventDefault(); const g = $('[type=submit]', f); g.disabled = true; f._run(f).then(function () { g.disabled = false; }); });
    document.addEventListener('darak:lang', function () { draw(); drawHome(); });
    let rs; window.addEventListener('resize', function () { clearTimeout(rs); rs = setTimeout(function () { if (host() && !host().closest('[hidden]') && S.d && S.d.plan) wires(); }, 120); });
  }
  if (host() || $('#t-plan-home')) {
    wire();
    if (window.DARAK_TEAM && DARAK_TEAM.on) DARAK_TEAM.onShow('plan', function () { S.eye = false; S.month = null; draw(); load(); });
  }
  return { load: load, home: home, _s: S };
})();
