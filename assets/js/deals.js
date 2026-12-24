/* =============================================================================
   deals.js -- A DEAL BELONGS TO EVERYBODY WHO WORKED ON IT (supabase/0018)

   Ammar: "How is it divided so the credit don't go to the last one who made the
   last sentence? It goes to each and everyone who worked on selling what was
   sold." And: "it's not something that I want everyone to see, because you can
   easily get envy."

   The road a deal takes:
     1. whoever closed it writes it down; the page proposes who did which part,
        from what the log already recorded as it happened
     2. each person named says "yes, that was me" or "something is wrong"
     3. the owner looks at the split, changes it if needed, and approves
     4. the commission comes in, in one payment or ten, and each share becomes
        ready as it does; the owner hands it over and ticks it

   Who sees what is decided in the database, not here: a person is only ever
   SENT their own amounts. The eye button is for the screen over your shoulder.
   No page here says money will be taken from anybody.
   ========================================================================== */
window.DARAK_DEALS = (function () {
  'use strict';
  const C = window.DARAK_CLOUD;
  const $ = function (s, r) { return (r || document).querySelector(s); };
  const $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function ar() { return !!(window.I18N && I18N.lang === 'ar'); }
  function T(a, e) { return ar() ? a : e; }
  function esc(s) { return DARAK.esc(s == null ? '' : String(s)); }
  function icon(n) { return DARAK.icon(n); }
  function nm(p) { return p ? T(p.ar || p.en, p.en || p.ar) || '' : ''; }
  function loc() { return ar() ? 'ar-EG-u-nu-latn' : 'en-GB'; }
  function latin(s) { return String(s == null ? '' : s).replace(/[٠-٩]/g, function (c) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(c); }).replace(/٫/g, '.'); }
  function num(v) { return Number(latin(v).replace(/[^\d.]/g, '')) || 0; }
  function n2(v) { return Number(v || 0).toLocaleString('en-US', { maximumFractionDigits: 2 }); }
  function egp(v) { return n2(Math.round(Number(v) || 0)) + T(' ج', ' EGP'); }
  function day(d, o) { return d ? new Date(d + 'T12:00:00Z').toLocaleDateString(loc(), Object.assign({ timeZone: 'UTC', day: 'numeric', month: 'short' }, o || {})) : ''; }
  function monthWord(d) { return day(d, { day: undefined, month: 'long', year: 'numeric' }); }

  const PARTS = ['unit', 'client', 'show', 'close', 'ads', 'papers'];
  const PART = {
    unit:   ['جاب الوحدة', 'Brought the unit', 'building'],
    client: ['جاب العميل', 'Brought the client', 'user'],
    show:   ['عمل المعاينة', 'Did the viewing', 'key'],
    close:  ['اتفاوض وقفل', 'Negotiated and closed', 'handshake'],
    ads:    ['التصوير والإعلان', 'Photos and advert', 'camera'],
    papers: ['الورق والعقد', 'Papers and contract', 'file']
  };
  const FROM = {
    added: ['ضاف الوحدة', 'added the unit'], holds: ['مكتوب باسمه', 'in their name'], first: ['أول حد سجّل العميل', 'first to record the client'],
    visit: ['معاينة تمت باسمه', 'a viewing under their name'], photos: ['صوّرها', 'took the photos'], video: ['صوّر الفيديو', 'filmed it'], publish: ['نشر الإعلان', 'published the advert'],
    social: ['نشرها على السوشيال', 'posted it'], details: ['كتب بيانات الإعلان', 'wrote the advert'], contract: ['عمل العقد', 'did the contract']
  };
  const SOURCE = [['facebook', 'فيسبوك', 'Facebook'], ['instagram', 'إنستجرام', 'Instagram'], ['propertyfinder', 'بروبرتي فايندر', 'Property Finder'], ['bayut', 'بيوت', 'Bayut'],
    ['site', 'موقع دارك', 'The Darak site'], ['whatsapp', 'واتساب', 'WhatsApp'], ['friend', 'حد رشّحنا', 'Somebody recommended us'], ['old', 'عميل قديم', 'A past client'], ['office', 'يافطة أو جه المكتب', 'A sign, or walked in'], ['other', 'حاجة تانية', 'Something else']];
  const PAPER = [['contract', 'العقد اتمضى', 'Contract signed'], ['agreement', 'اتفاق العمولة مكتوب', 'Commission agreed in writing'], ['seller_id', 'بطاقة البايع أو توكيل ساري', 'Seller\u2019s ID or a valid power of attorney'],
    ['buyer_id', 'بطاقة المشتري', 'Buyer\u2019s ID'], ['receipts', 'إيصالات المدفوع', 'Receipts of what was paid'], ['transfer', 'التنازل أو نقل الملكية', 'Assignment or transfer'], ['handover', 'استلام الوحدة والمفاتيح', 'Unit and keys handed over']];
  const HOW = [['cash', 'كاش', 'Cash'], ['bank', 'تحويل بنكي', 'Bank transfer'], ['instapay', 'إنستاباي', 'InstaPay'], ['cheque', 'شيك', 'Cheque'], ['wallet', 'محفظة', 'Wallet']];
  const WHY = {
    title: ['اكتب اسم الصفقة أو كود الوحدة.', 'Write a name for the deal, or the unit code.'], noprice: ['اكتب السعر اللي اتفقتوا عليه.', 'Write the agreed price.'],
    nocom: ['اكتب العمولة، من المشتري أو البايع أو الاتنين.', 'Write the commission, from the buyer, the seller or both.'], bigcom: ['العمولة دي كبيرة أوي على السعر ده. راجع الأصفار.', 'That commission is very large for this price. Check the zeros.'],
    bigout: ['نصيب المكتب التاني أكبر من العمولة كلها.', 'The other office takes more than the whole commission.'], noday: ['راجع التاريخ. مينفعش يكون لسه جاي.', 'Check the date. It cannot be in the future.'], noend: ['نهاية العقد لازم تبقى بعد بدايته.', 'The contract must end after it starts.'],
    nounit: ['مفيش وحدة بالكود ده.', 'There is no unit with that code.'], nopeople: ['اختار مين اشتغل على الصفقة، على الأقل واحد.', 'Say who worked on it, at least one person.'], nobody: ['اختار حد من الفريق.', 'Choose somebody from the team.'],
    theirclient: ['العميل ده مع زميل تاني. خلّيه هو يسجّل الصفقة، أو اكتب الاسم بإيدك.', 'That client is with a colleague. Let them write the deal, or type the name by hand.'], nottheirs: ['الصفقة دي مش باسمك.', 'This deal is not in your name.'],
    closed: ['الصفقة دي اتوافق عليها خلاص. لو فيه غلط، كلّم المالك.', 'This deal is already approved. If something is wrong, tell the owner.'], noreason: ['اكتب السبب.', 'Write why.'], nodeal: ['محدش سجّل صفقة على الكود ده لسه. سجّلها إنت.', 'Nobody has written a deal for that code yet. Write it yourself.'],
    nopart: ['اختار عملت إيه.', 'Choose what you did.'], norules: ['ده للمالك بس.', 'Only the owner can do this.'], nopool: ['حدد الأول نصيب الفريق من العمولة كام في المية.', 'First set the team\u2019s part of the commission.'], badpool: ['نصيب الفريق رقم من 0 لـ 100.', 'The team\u2019s part is a number from 0 to 100.'],
    badpct: ['العمولة رقم من 0 لـ 10 في المية.', 'The commission is a number from 0 to 10 percent.'], not100: ['النسب لازم تجمع 100.', 'The parts must add up to 100.'], hascash: ['فيه فلوس متسجلة على الصفقة دي. شيلها الأول.', 'There is money recorded on this deal. Remove that first.'],
    hasout: ['فيه نصيب اتسلّم خلاص. شيل التسليم الأول.', 'A share has already been handed over. Remove that first.'], notok: ['وافق على الصفقة الأول.', 'Approve the deal first.'], noamount: ['اكتب المبلغ.', 'Write the amount.'],
    toomuch: ['المبلغ أكبر من الباقي.', 'That is more than what is left.'], gone: ['الجلسة قفلت. سجّل دخول تاني.', 'Your session closed. Sign in again.'], offline: ['مفيش نت. جرّب تاني.', 'No connection. Try again.']
  };
  function why(r) { const w = WHY[r && r.why] || WHY.offline; return T(w[0], w[1]) + (r && r.why === 'toomuch' && r.left != null ? T(' الباقي ', ' Left: ') + egp(r.left) + '.' : ''); }
  function srcName(s) { const x = SOURCE.filter(function (q) { return q[0] === s; })[0]; return x ? T(x[1], x[2]) : s || T('مش مكتوب', 'Not recorded'); }
  function options(list, v, blank) { return (blank === undefined ? '' : '<option value="">' + esc(blank) + '</option>') + list.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === v ? ' selected' : '') + '>' + esc(T(o[1], o[2])) + '</option>'; }).join(''); }

  /* The usual percentage is not one number: Madinaty is not the New Capital.
     The owner sets one per place; a place without its own uses "other". */
  function places() {
    return ((window.DARAK_DATA || {}).cities || []).map(function (c) { return [c.id, c.ar, c.en]; })
      .concat([['capital', 'العاصمة الإدارية الجديدة', 'New Capital'], ['other', 'أي مكان تاني', 'Anywhere else']]);
  }
  function placeName(k) { const p = places().filter(function (x) { return x[0] === k; })[0]; return p ? T(p[1], p[2]) : ''; }
  function rateOf(k) { const u = (S.d && S.d.usual) || {}; return u[k] || u.other || {}; }

  const S = { d: null, err: null, month: null, eye: false, busy: false };
  function host() { return $('#t-deals'); }
  function dlg() { return window.DARAK_CAL; }

  /* Money on the page stays covered until the eye is pressed. */
  function cash(v) { return S.eye ? '<span class="mny">' + esc(egp(v)) + '</span>' : '<span class="mny is-shut" aria-label="' + esc(T('المبلغ مخفي', 'Amount hidden')) + '">••••</span>'; }

  function load() {
    if (!C || !C.atDesk || !C.atDesk()) return Promise.resolve();
    return C.deskDeals(S.month).then(function (r) {
      if (r && r.ok) { S.d = r; S.month = r.month; S.err = null; }
      else S.err = r || { why: 'offline' };
      draw();
      return r;
    });
  }

  /* ---------------------------------------------------------------- the page */
  function tile(label, value, small, cls) { return '<div class="dl__t' + (cls ? ' ' + cls : '') + '"><span>' + esc(label) + '</span><b>' + value + '</b>' + (small ? '<small>' + small + '</small>' : '') + '</div>'; }
  function bar(part, whole) { const p = whole > 0 ? Math.min(100, Math.round(part / whole * 100)) : 0; return '<span class="dl__bar" role="img" aria-label="' + p + '%"><i style="inline-size:' + p + '%"></i></span>'; }

  function draw() {
    const h = host(), D = S.d;
    if (!h || !window.DARAK_TEAM || DARAK_TEAM.tab() !== 'deals') return;
    if (S.err && S.err.why === 'notready') {
      h.innerHTML = '<div class="note note--plain"><strong>' + esc(T('الصفحة دي جاهزة، وناقصها خطوة واحدة', 'This page is ready, with one step left')) + '</strong><p>' + esc(T('لازم يتشغّل تحديث قاعدة البيانات رقم 0018. لحد ما ده يحصل مفيش صفقات هتتحفظ.', 'Database update 0018 has to be switched on. Until then no deals can be saved.')) + '</p></div>';
      return;
    }
    if (!D) { h.innerHTML = S.err ? '<p class="wsempty">' + esc(why(S.err)) + '</p><button type="button" class="btn btn--sm" data-dlretry>' + esc(T('جرّب تاني', 'Try again')) + '</button>' : '<div class="skel"><span></span><span></span><span></span></div>'; return; }
    const now = D.month.slice(0, 7) === D.today.slice(0, 7);
    const wait = D.rows.filter(function (d) { return d.state === 'open' && d.parts.some(function (p) { return p.person === D.me && !p.said; }); });
    const open = D.rows.filter(function (d) { return d.state === 'open' && (D.owner || wait.indexOf(d) < 0); });
    const inMonth = function (d) { return d.day.slice(0, 7) === D.month.slice(0, 7); };
    const rest = D.rows.filter(function (d) { return d.state !== 'open' && inMonth(d); });
    const older = D.rows.filter(function (d) { return d.state === 'ok' && !inMonth(d); });

    h.innerHTML =
      '<div class="ws-bar dl__bar0">' +
        '<button type="button" class="btn btn--sm btn--gold" data-dlnew>' + icon('plus') + '<span>' + esc(T('سجّل صفقة', 'Write a deal')) + '</span></button>' +
        '<div class="seg"><button type="button" class="seg__b" data-dlm="-1" aria-label="' + esc(T('الشهر اللي فات', 'Previous month')) + '">' + icon(ar() ? 'right' : 'left') + '</button>' +
          '<b class="dl__m">' + esc(monthWord(D.month)) + '</b>' +
          '<button type="button" class="seg__b" data-dlm="1"' + (now ? ' disabled' : '') + ' aria-label="' + esc(T('الشهر اللي بعده', 'Next month')) + '">' + icon(ar() ? 'left' : 'right') + '</button></div>' +
        '<button type="button" class="btn btn--sm btn--ghost" data-dleye aria-pressed="' + S.eye + '">' + icon('eye') + '<span>' + esc(S.eye ? T('اخفي المبالغ', 'Hide amounts') : T('ورّيني المبالغ', 'Show amounts')) + '</span></button>' +
        (D.owner ? '<button type="button" class="btn btn--sm btn--ghost" data-dlrules>' + icon('calculator') + '<span>' + esc(T('النسب', 'Percentages')) + '</span></button>' +
          '<button type="button" class="btn btn--sm btn--ghost" data-dlcsv>' + icon('file') + '<span>' + esc(T('نزّل سجل الشهر', 'Save the month as a file')) + '</span></button>'
          : '<button type="button" class="btn btn--sm btn--ghost" data-dlclaim>' + icon('user') + '<span>' + esc(T('اشتغلت على صفقة ومش لاقي اسمي', 'I worked on one and my name is not there')) + '</span></button>') +
      '</div>' +
      (wait.length ? '<section class="panel"><header class="panel__h"><h2>' + esc(T('محتاجة ردك', 'Waiting for your answer')) + ' <span class="tn">' + wait.length + '</span></h2></header><p class="panel__note">' + esc(T('حد سجّل صفقة وكتب إنك اشتغلت فيها. راجع اللي مكتوب قدام اسمك.', 'Somebody wrote a deal and put your name on it. Check what it says next to your name.')) + '</p>' + wait.map(card).join('') + '</section>' : '') +
      (D.owner ? ownerTop(D) : myTop(D)) +
      (open.length ? '<section class="panel"><header class="panel__h"><h2>' + esc(D.owner ? T('مستنية موافقتك', 'Waiting for your approval') : T('مستنية موافقة المالك', 'Waiting for the owner')) + ' <span class="tn">' + open.length + '</span></h2></header>' + open.map(card).join('') + '</section>' : '') +
      (D.ends.length ? ends(D) : '') +
      (D.owner ? people(D) : '') +
      '<section class="panel"><header class="panel__h"><h2>' + esc(T('صفقات ', 'Deals in ') + monthWord(D.month)) + '</h2></header>' +
        (rest.length ? rest.map(card).join('') : '<p class="wsempty">' + esc(T('مفيش صفقات متوافق عليها في الشهر ده لسه.', 'No approved deals in this month yet.')) + '</p>') + '</section>' +
      (older.length ? '<section class="panel"><header class="panel__h"><h2>' + esc(T('من شهور تانية ولسه ليها باقي', 'From other months, still not fully settled')) + '</h2></header>' + older.map(card).join('') + '</section>' : '') +
      (D.owner ? ownerFoot(D) : '');
    DARAK.hydrateIcons(h);
    if (window.DARAK_TEAM) DARAK_TEAM.count('deals', D.owner ? open.length : wait.length);
  }

  function myTop(D) {
    const m = D.my, g = Number(m.goal) || 0;
    return '<section class="panel dl__mine"><header class="panel__h"><h2>' + esc(T('شهرك', 'Your month')) + '</h2></header>' +
      '<p class="panel__note">' + icon('shield') + ' ' + esc(T('الأرقام دي بتظهر ليك وللمالك بس. محدش من زمايلك يقدر يشوفها.', 'Only you and the owner can see these numbers. No colleague can.')) + '</p>' +
      '<div class="dl__ts">' +
        tile(T('صفقات شاركت فيها', 'Deals you worked on'), esc(m.n)) +
        tile(T('قيمة شغلك في المبيعات', 'Your part of the sales'), cash(m.value), g ? bar(m.value, g) + esc(T('هدفك ', 'Goal ')) + cash(g) : '') +
        tile(T('نصيبك من العمولة', 'Your commission'), cash(m.amount)) +
        tile(T('جاهز تستلمه', 'Ready to collect'), cash(m.ready), esc(T('اتسلّم قبل كده ', 'Already received ')) + cash(m.paid), Number(m.ready) > 0 ? 'is-go' : '') +
      '</div></section>';
  }

  function ownerTop(D) {
    const s = D.sum, team = Number(s.team), net = Number(s.net), costs = Number(s.costs);
    return (D.rules.pool == null ? '<section class="note note--warn dl__set"><strong>' + esc(T('ابدأ من هنا: حدد النسب', 'Start here: set the percentages')) + '</strong><p>' + esc(T('مرة واحدة بس: عمولتكم المعتادة كام، والفريق بياخد منها كام. من غيرها هتكتب الأرقام بإيدك في كل صفقة.', 'Once only: what you usually charge, and how much of it goes to the team. Without this you type the numbers in by hand on every deal.')) + '</p><button type="button" class="btn btn--sm" data-dlrules>' + esc(T('حدد النسب', 'Set the percentages')) + '</button></section>' : '') +
      '<section class="panel"><header class="panel__h"><h2>' + esc(monthWord(D.month)) + '</h2></header>' +
      '<p class="panel__note">' + icon('shield') + ' ' + esc(T('إنت بس اللي بتشوف الأرقام دي. كل واحد في الفريق بيشوف رقمه هو وبس.', 'Only you see these numbers. Each person in the team sees their own and nobody else\u2019s.')) + '</p>' +
      '<div class="dl__ts">' +
        tile(T('اتباع واتأجر', 'Sold and let'), esc(s.n) + ' <em>' + esc(T('صفقة', 'deals')) + '</em>', cash(s.value)) +
        tile(T('إجمالي العمولة', 'Total commission'), cash(net), esc(T('وصل منها الشهر ده ', 'Received this month ')) + cash(s.got)) +
        tile(T('نصيب الفريق', 'The team\u2019s part'), cash(team), Number(s.ready) > 0 ? esc(T('جاهز يتسلّم ', 'Ready to hand over ')) + cash(s.ready) : esc(T('اتسلّم الشهر ده ', 'Handed over this month ')) + cash(s.given)) +
        tile(T('الباقي للمكتب', 'Left for the office'), cash(net - team - costs), costs ? esc(T('بعد مصاريف ', 'After costs of ')) + cash(costs) : esc(T('قبل المصاريف', 'Before costs')), 'is-go') +
      '</div></section>';
  }

  function people(D) {
    const L = D.people.filter(function (p) { return Number(p.n) || Number(p.ready) || Number(p.goal); }), idle = D.people.length - L.length;
    return '<section class="panel"><header class="panel__h"><h2>' + esc(T('كل واحد باع بكام', 'What each person sold')) + '</h2></header>' +
      '<p class="panel__note">' + esc(T('البيعة بتتقسم على كل اللي اشتغلوا عليها، مش على آخر واحد. فمجموع الأعمدة هو نفس مبيعات الشهر.', 'A sale is shared between everybody who worked on it, not given to the last person. So the column adds up to the month\u2019s sales.')) + '</p>' +
      (L.length ? '<div class="dl__tab" role="table"><div class="dl__r dl__r--h" role="row">' + [T('الاسم', 'Name'), T('صفقات', 'Deals'), T('مبيعاته', 'Sales'), T('نصيبه', 'Share'), T('جاهز يستلم', 'Ready'), T('الهدف', 'Goal')].map(function (x) { return '<span role="columnheader">' + esc(x) + '</span>'; }).join('') + '</div>' +
        L.map(function (p) {
          return '<div class="dl__r" role="row"><b role="cell">' + esc(nm(p)) + '</b><span role="cell" data-l="' + esc(T('صفقات', 'Deals')) + '">' + esc(p.n) + '</span><span role="cell" data-l="' + esc(T('مبيعاته', 'Sales')) + '">' + cash(p.value) + '</span><span role="cell" data-l="' + esc(T('نصيبه', 'Share')) + '">' + cash(p.amount) + '</span>' +
            '<span role="cell" data-l="' + esc(T('جاهز يستلم', 'Ready')) + '"' + (Number(p.ready) ? ' class="is-go"' : '') + '>' + cash(p.ready) + '</span>' +
            '<span role="cell" data-l="' + esc(T('الهدف', 'Goal')) + '"><button type="button" class="linkish" data-dlgoal="' + esc(p.person) + '">' + (p.goal ? cash(p.goal) : esc(T('حدد هدف', 'Set a goal'))) + '</button>' + (p.goal ? bar(p.value, p.goal) : '') + '</span></div>';
        }).join('') + '</div>' : '<p class="wsempty">' + esc(T('أول ما توافق على صفقة، هتلاقي هنا كل واحد اشتغل بكام.', 'As soon as you approve a deal, each person\u2019s part shows here.')) + '</p>') +
      (idle ? '<details class="dl__idle"><summary>' + esc(T('باقي الفريق (', 'The rest of the team (') + idle + ')') + '</summary><div class="chips2">' + D.people.filter(function (p) { return L.indexOf(p) < 0; }).map(function (p) { return '<button type="button" class="chip2" data-dlgoal="' + esc(p.person) + '">' + esc(nm(p)) + '</button>'; }).join('') + '</div><small class="u-muted">' + esc(T('دوس على اسم عشان تحدد له هدف للشهر.', 'Press a name to set a monthly goal.')) + '</small></details>' : '') + '</section>';
  }

  function ownerFoot(D) {
    const top = Math.max.apply(null, D.months.map(function (m) { return Number(m.net); }).concat(1));
    const all = D.from.reduce(function (a, x) { return a + Number(x.net); }, 0);
    return '<div class="dl__two"><section class="panel"><header class="panel__h"><h2>' + esc(T('العمولة شهر بشهر', 'Commission, month by month')) + '</h2></header><div class="dl__mons">' +
        D.months.map(function (m) { const v = Number(m.net); return '<button type="button" class="dl__mon" data-dlgo="' + esc(m.month) + '"' + (m.month === D.month ? ' aria-current="true"' : '') + ' title="' + esc(monthWord(m.month) + ': ' + m.n + T(' صفقة', ' deals')) + '"><i style="block-size:' + Math.round(v / top * 100) + '%"></i><span>' + esc(day(m.month, { day: undefined, month: 'short' })) + '</span><small>' + (S.eye ? esc(short(v)) : '••') + '</small></button>'; }).join('') + '</div></section>' +
      '<section class="panel"><header class="panel__h"><h2>' + esc(T('الصفقات بتيجي منين', 'Where deals come from')) + '</h2></header><p class="panel__note">' + esc(T('آخر 12 شهر. اصرف على اللي بيجيب.', 'The last 12 months. Spend where it pays.')) + '</p>' +
        (D.from.length ? '<ul class="dl__src">' + D.from.map(function (x) { return '<li><span>' + esc(srcName(x.source)) + '</span>' + bar(x.net, all) + '<b>' + esc(x.n) + ' <small>' + cash(x.net) + '</small></b></li>'; }).join('') + '</ul>' : '<p class="wsempty">' + esc(T('لسه مفيش صفقات.', 'No deals yet.')) + '</p>') + '</section></div>' +
      '<section class="panel"><header class="panel__h"><h2>' + esc(T('مصاريف المكتب في الشهر', 'Office costs this month')) + '</h2></header><p class="panel__note">' + esc(T('إيجار، إعلانات، كهربا. اكتبها عشان تعرف الباقي الحقيقي.', 'Rent, adverts, electricity. Write them to see what is really left.')) + '</p>' +
        (D.costs.length ? '<ul class="dl__cost">' + D.costs.map(function (c) { return '<li><span>' + esc(c.what) + ' <small>' + esc(day(c.day)) + '</small></span><b>' + cash(c.amount) + '</b><button type="button" class="linkish" data-dlcostx="' + c.id + '">' + esc(T('شيل', 'Remove')) + '</button></li>'; }).join('') + '</ul>' : '') +
        '<form class="dl__costf" data-dlcost novalidate><input class="input" name="what" maxlength="160" placeholder="' + esc(T('مثلاً: إعلانات فيسبوك', 'e.g. Facebook adverts')) + '" aria-label="' + esc(T('المصروف', 'Cost')) + '"><input class="input" name="amount" inputmode="numeric" placeholder="' + esc(T('المبلغ', 'Amount')) + '" aria-label="' + esc(T('المبلغ', 'Amount')) + '"><button class="btn btn--sm" type="submit">' + esc(T('ضيف', 'Add')) + '</button><p class="err" data-derr hidden role="alert"></p></form></section>';
  }
  function short(v) { return v >= 1e6 ? (Math.round(v / 1e4) / 100) + T(' م', 'M') : v >= 1e3 ? Math.round(v / 1e3) + T(' ألف', 'K') : String(Math.round(v)); }

  function ends(D) {
    return '<section class="panel"><header class="panel__h"><h2>' + esc(T('عقود إيجار قربت تخلص', 'Lets that end soon')) + '</h2></header><p class="panel__note">' + esc(T('كلّم الساكن والمالك قبلها: تجديد، ولا نلاقي حد تاني؟', 'Talk to the tenant and the owner first: renew, or find somebody new?')) + '</p><ul class="dl__cost">' + D.ends.map(function (e) {
      const left = Math.round((new Date(e.ends_on) - new Date(D.today)) / 864e5);
      return '<li><span>' + esc(e.title) + ' <small>' + esc(e.buyer || '') + '</small></span><b>' + esc(left < 0 ? T('خلص من ', 'Ended ') + -left + T(' يوم', ' days ago') : left === 0 ? T('بيخلص النهارده', 'Ends today') : T('باقي ', '') + left + T(' يوم', ' days left')) + '</b>' +
        (e.phone ? '<a class="ibtn ibtn--go" href="tel:' + esc(String(e.phone).replace(/[^\d+]/g, '')) + '">' + icon('phone') + esc(T('كلّمه', 'Call')) + '</a>' : '<button type="button" class="linkish" data-dlopen="' + e.id + '">' + esc(T('افتح', 'Open')) + '</button>') + '</li>';
    }).join('') + '</ul></section>';
  }

  function face(p, live) { return '<span class="dl__p' + (p.said === 'yes' ? ' is-yes' : p.said === 'no' && live ? ' is-no' : '') + '">' + icon(PART[p.part][2]) + '<b>' + esc(nm(p)) + '</b><small>' + esc(T(PART[p.part][0], PART[p.part][1])) + '</small></span>'; }
  function card(d) {
    const D = S.d, mine = d.parts.filter(function (p) { return p.person === D.me; }), ask = d.state === 'open' && mine.some(function (p) { return !p.said; });
    const no = d.parts.filter(function (p) { return p.said === 'no'; }).length, left = d.parts.filter(function (p) { return !p.said; }).length;
    return '<article class="dl__c is-' + d.state + '"><button type="button" class="dl__ch" data-dlopen="' + d.id + '"><span><b>' + esc(d.title) + '</b><small>' + esc([d.kind === 'rent' ? T('إيجار', 'Let') : T('بيع', 'Sale'), egp(d.price), day(d.day), d.unit ? T('كود ', 'code ') + d.unit : ''].filter(Boolean).join(' · ')) + '</small></span>' +
        (d.state === 'ok' ? '<em class="is-ok">' + esc(T('اتوافق عليها', 'Approved')) + '</em>' : d.state === 'no' ? '<em class="is-bad">' + esc(T('اتلغت', 'Cancelled')) + '</em>' : no ? '<em class="is-bad">' + esc(T('فيه حد معترض', 'Somebody disagrees')) + '</em>' : left ? '<em>' + esc(T('مستني رد ', 'Waiting for ') + left) + '</em>' : '<em class="is-ok">' + esc(T('الكل أكّد', 'Everybody confirmed')) + '</em>') + '</button>' +
      '<div class="dl__ps">' + d.parts.map(function (p) { return face(p, d.state === 'open'); }).join('') + '</div>' +
      (D.owner && d.state === 'ok' ? '<p class="dl__got">' + bar(d.got, Number(d.com_buyer) + Number(d.com_seller)) + '<span>' + esc(T('وصل ', 'Received ')) + cash(d.got) + esc(T(' من ', ' of ')) + cash(Number(d.com_buyer) + Number(d.com_seller)) + '</span></p>' : '') +
      (!D.owner && d.mine ? '<p class="dl__got"><span>' + esc(T('نصيبك ', 'Your share ')) + cash(d.mine.amount) + (Number(d.mine.ready) ? esc(T(' · جاهز ', ' · ready ')) + cash(d.mine.ready) : '') + '</span></p>' : '') +
      (ask ? '<div class="acts"><button type="button" class="ibtn ibtn--go" data-dlyes="' + d.id + '">' + icon('check') + esc(T('أيوه، ده شغلي', 'Yes, that was me')) + '</button><button type="button" class="ibtn" data-dlno="' + d.id + '">' + esc(T('فيه حاجة غلط', 'Something is wrong')) + '</button></div>' : '') +
      (D.owner && d.state === 'open' ? '<div class="acts"><button type="button" class="ibtn ibtn--go" data-dlopen="' + d.id + '">' + esc(T('راجع ووافق', 'Review and approve')) + '</button></div>' : '') + '</article>';
  }

  /* --------------------------------------------------------------- one deal */
  function find(id) { return ((S.d && S.d.rows) || []).filter(function (d) { return String(d.id) === String(id); })[0]; }
  function F(l, inner, small, cls) { return '<label class="field' + (cls ? ' ' + cls : '') + '"><span>' + esc(l) + '</span>' + inner + (small ? '<small class="u-small u-muted">' + esc(small) + '</small>' : '') + '</label>'; }
  function openDeal(id) {
    const d = find(id), D = S.d;
    if (!d) return;
    S.openId = d.id;
    const total = Number(d.com_buyer || 0) + Number(d.com_seller || 0), know = d.com_buyer !== undefined;
    const facts = [[T('النوع', 'Kind'), d.kind === 'rent' ? T('إيجار', 'Let') : T('بيع', 'Sale')], [T('المكان', 'Place'), d.place && d.place !== 'other' ? placeName(d.place) : ''], [T('السعر', 'Price'), egp(d.price)], [T('التاريخ', 'Date'), day(d.day, { year: 'numeric', month: 'long' })],
      [T('الوحدة', 'Unit'), d.unit], [d.kind === 'rent' ? T('المستأجر', 'Tenant') : T('المشتري', 'Buyer'), [d.buyer, d.buyer_phone].filter(Boolean).join(' · ')], [T('المالك', 'Owner'), [d.seller, d.seller_phone].filter(Boolean).join(' · ')],
      [T('نهاية العقد', 'Contract ends'), day(d.ends_on, { year: 'numeric', month: 'long' })], [T('عرفنا منين', 'Heard of us from'), d.source ? srcName(d.source) : ''], [T('سجّلها', 'Written by'), nm(d.by)], [T('ملاحظة', 'Note'), d.note]]
      .filter(function (x) { return x[1]; }).map(function (x) { return '<dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1]) + '</dd>'; }).join('');
    const money = know ? '<section class="dl__sec"><h3>' + esc(T('العمولة', 'Commission')) + '</h3><p>' + [[d.com_buyer, d.kind === 'rent' ? T('من المستأجر ', 'From the tenant ') : T('من المشتري ', 'From the buyer ')], [d.com_seller, T('من المالك ', 'From the owner ')], [d.com_out, T('لمكتب تاني ', 'To another office ') + (d.out_name ? '(' + d.out_name + ') ' : '')]].filter(function (x) { return Number(x[0]); }).map(function (x) { return esc(x[1]) + '<b>' + esc(egp(x[0])) + '</b>'; }).join(' · ') + '</p></section>' : '';
    const said = d.parts.map(function (p) {
      return '<li class="dl__say"><span>' + icon(PART[p.part][2]) + '<b>' + esc(nm(p)) + '</b> ' + esc(T(PART[p.part][0], PART[p.part][1])) + '</span><em class="' + (p.said === 'yes' ? 'is-ok' : p.said === 'no' ? 'is-bad' : '') + '">' +
        esc(p.said === 'yes' ? (p.self ? T('ضاف نفسه', 'Added themself') : T('أكّد', 'Confirmed')) : p.said === 'no' ? T('معترض', 'Disagrees') : T('لسه مردش', 'No answer yet')) + '</em>' + (p.said_note ? '<small>' + esc(p.said_note) + '</small>' : '') + '</li>';
    }).join('');
    const papers = '<section class="dl__sec"><h3>' + esc(T('ورق الصفقة', 'The papers')) + ' <small>' + Object.keys(d.papers || {}).length + ' / ' + PAPER.length + '</small></h3><div class="dl__pap">' + PAPER.map(function (p) {
      const on = d.papers && d.papers[p[0]];
      return '<label class="check"><input type="checkbox" data-dlpaper="' + p[0] + '"' + (on ? ' checked' : '') + '><span>' + esc(T(p[1], p[2])) + (on ? ' <small class="u-muted">' + esc(nm(on)) + '</small>' : '') + '</span></label>';
    }).join('') + '</div></section>';
    dlg().dialog(dlg().head(d.title) + '<div class="tdlg__b dl__d">' + (d.why ? '<p class="note note--plain">' + esc(d.why) + '</p>' : '') + '<dl class="facts">' + facts + '</dl>' + money +
      (D.owner && d.state === 'open' ? splitForm(d) : D.owner && d.state === 'ok' ? settle(d, total) : '<section class="dl__sec"><h3>' + esc(T('مين اشتغل عليها', 'Who worked on it')) + '</h3><ul class="dl__says">' + said + '</ul></section>') +
      (!D.owner && d.mine ? '<section class="dl__sec"><h3>' + esc(T('نصيبك', 'Your share')) + '</h3><p><b>' + esc(egp(d.mine.amount)) + '</b> · ' + esc(T('جاهز ', 'ready ') + egp(d.mine.ready) + T(' · اتسلّم ', ' · received ') + egp(d.mine.paid)) + '</p><p class="u-small u-muted">' + esc(T('بيبقى جاهز على قد اللي وصل من العمولة.', 'It becomes ready as the commission comes in.')) + '</p></section>' : '') +
      papers + '</div>' +
      '<footer class="tdlg__f"><p class="err" data-derr hidden role="alert"></p>' +
        (D.owner && d.state === 'open' ? '<button type="button" class="btn btn--gold" data-dlok="' + d.id + '">' + icon('check') + '<span>' + esc(T('وافق على التقسيم', 'Approve the split')) + '</span></button>' : '') +
        (d.may_edit ? '<button type="button" class="btn btn--ghost" data-dledit="' + d.id + '">' + esc(T('عدّل', 'Change')) + '</button>' : '') +
        (D.owner && d.state !== 'open' ? '<button type="button" class="btn btn--ghost" data-dlagain="' + d.id + '">' + esc(T('افتحها تاني عشان أصلّحها', 'Open it again to correct it')) + '</button>' : '') +
        ((D.owner || d.may_drop) && d.state === 'open' ? '<button type="button" class="btn btn--ghost" data-dldrop="' + d.id + '">' + esc(T('الصفقة ماتمّتش', 'It did not happen')) + '</button>' : '') +
      '</footer>', d.title);
    if (D.owner && d.state === 'open') sums();
  }

  /* The owner's half: what goes to the team, and who gets which part of it. */
  function splitForm(d) {
    const pool = d.pool != null ? d.pool : S.d.rules.pool;
    return '<section class="dl__sec dl__split" data-net="' + esc(d.net) + '"><h3>' + esc(T('التقسيم', 'The split')) + '</h3>' +
      '<p class="u-small u-muted">' + esc(T('النسب محسوبة من اللي حددته. غيّر أي رقم لو حد تعب أكتر، بس المجموع يفضل 100.', 'Worked out from what you set. Change any number if somebody did more, as long as it adds up to 100.')) + '</p>' +
      '<label class="dl__pool"><span>' + esc(T('الفريق ياخد', 'The team gets')) + '</span><input class="input" data-dlpool inputmode="decimal" value="' + esc(pool == null ? '' : n2(pool)) + '" aria-label="' + esc(T('نصيب الفريق في المية', 'The team\u2019s part, percent')) + '"><span>% ' + esc(T('من ', 'of ')) + '<b>' + esc(egp(d.net)) + '</b></span><b data-dlteam></b></label>' +
      '<ul class="dl__sh">' + d.parts.map(function (p) {
        return '<li><span>' + icon(PART[p.part][2]) + '<b>' + esc(nm(p)) + '</b><small>' + esc(T(PART[p.part][0], PART[p.part][1])) + ' · ' + esc(p.said === 'yes' ? (p.self ? T('ضاف نفسه', 'added themself') : T('أكّد', 'confirmed')) : p.said === 'no' ? T('معترض', 'disagrees') : T('لسه مردش', 'no answer yet')) + '</small>' + (p.said_note ? '<small class="dl__obj">«' + esc(p.said_note) + '»</small>' : '') + '</span><label><input class="input" data-dlshare="' + p.id + '" inputmode="decimal" value="' + esc(n2(p.share)) + '" aria-label="' + esc(nm(p) + ', ' + T(PART[p.part][0], PART[p.part][1])) + ' %"><i>%</i></label><b data-dlamt></b></li>';
      }).join('') + '</ul><p class="dl__sum" data-dlsum></p></section>';
  }
  function sums() {
    const sec = $('.tdlg .dl__split'); if (!sec) return;
    const team = Number(sec.dataset.net) * num($('[data-dlpool]', sec).value) / 100;
    let all = 0;
    $$('[data-dlshare]', sec).forEach(function (i) { const v = num(i.value); all += v; $('[data-dlamt]', i.closest('li')).textContent = egp(Math.floor(team * v / 100)); });
    $('[data-dlteam]', sec).textContent = '= ' + egp(team);
    const s = $('[data-dlsum]', sec), good = Math.abs(all - 100) <= 0.5;
    s.className = 'dl__sum ' + (good ? 'is-ok' : 'is-bad');
    s.textContent = T('المجموع ', 'Total ') + n2(all) + '%' + (good ? T(' · تمام', ' · good') : all > 100 ? T(' · زيادة ', ' · over by ') + n2(all - 100) : T(' · ناقص ', ' · short by ') + n2(100 - all));
    const b = $('.tdlg [data-dlok]'); if (b) b.disabled = !good;
  }

  function settle(d, total) {
    const left = Math.max(0, total - Number(d.got));
    return '<section class="dl__sec"><h3>' + esc(T('العمولة اللي وصلت', 'Commission received')) + '</h3><p class="dl__got">' + bar(d.got, total) + '<span><b>' + esc(egp(d.got)) + '</b> ' + esc(T('من ', 'of ') + egp(total)) + '</span></p>' +
        (left > 0 ? '<form class="dl__pay" data-dlin="' + d.id + '" novalidate><input class="input" name="amount" inputmode="numeric" value="' + esc(n2(left)) + '" aria-label="' + esc(T('المبلغ', 'Amount')) + '"><select class="input" name="how" aria-label="' + esc(T('إزاي', 'How')) + '">' + options(HOW, 'cash') + '</select><input class="input" type="date" name="day" max="' + S.d.today + '" value="' + S.d.today + '" aria-label="' + esc(T('التاريخ', 'Date')) + '"><button class="btn btn--sm" type="submit">' + esc(T('سجّل مبلغ وصل', 'Record a payment')) + '</button></form>' : '<p class="is-ok">' + icon('checkcircle') + ' ' + esc(T('وصلت كلها.', 'All received.')) + '</p>') + '</section>' +
      '<section class="dl__sec"><h3>' + esc(T('نصيب كل واحد', 'Each person\u2019s share')) + '</h3><ul class="dl__sh">' + d.people.map(function (p) {
        const parts = d.parts.filter(function (x) { return x.person === p.person; }).map(function (x) { return T(PART[x.part][0], PART[x.part][1]) + ' ' + n2(x.share) + '%'; }).join(T('، ', ', '));
        return '<li><span><b>' + esc(nm(p)) + '</b><small>' + esc(parts) + '</small></span><b>' + esc(egp(p.amount)) + '</b>' + (Number(p.ready) > 0 ? '<button type="button" class="ibtn ibtn--go" data-dlout="' + d.id + '" data-who="' + esc(p.person) + '" data-amt="' + esc(p.ready) + '">' + esc(T('سلّمته ', 'Handed over ') + egp(p.ready)) + '</button>' : '<small class="u-muted">' + esc(Number(p.paid) >= Number(p.amount) && Number(p.amount) ? T('استلم كله', 'Fully paid') : Number(p.paid) ? T('استلم ', 'Received ') + egp(p.paid) : T('مستني العمولة توصل', 'Waiting for the commission')) + '</small>') + '</li>';
      }).join('') + '</ul></section>' +
      (d.cash.length ? '<section class="dl__sec"><h3>' + esc(T('حركة الفلوس', 'Money in and out')) + '</h3><ul class="dl__cost">' + d.cash.map(function (c) {
        const h = HOW.filter(function (x) { return x[0] === c.how; })[0];
        return '<li><span>' + esc(c.way === 'in' ? T('وصل للمكتب', 'Received') : T('اتسلّم لـ ', 'Handed to ') + nm(c.who)) + ' <small>' + esc(day(c.day) + (h ? ' · ' + T(h[1], h[2]) : '')) + '</small></span><b>' + esc(egp(c.amount)) + '</b><button type="button" class="linkish" data-dlundo="' + d.id + '" data-line="' + c.id + '">' + esc(T('غلطة؟ شيلها', 'A mistake? Remove')) + '</button></li>';
      }).join('') + '</ul></section>' : '');
  }

  /* --------------------------------------------------------- writing a deal */
  let people0 = [], hintKey = '';
  /** Open the form. `p` prefills {unit, client, name, phone, price, kind, source}, or {deal} to change one. */
  function form(p) {
    p = p || {};
    if (!S.d) { load().then(function (r) { if (r && r.ok) form(p); else DARAK.toast(r && r.why === 'notready' ? T('الصفقات لسه ما اتفعّلتش.', 'Deals are not switched on yet.') : why(r)); }); return; }
    const d = p.deal, D = S.d;
    const v = d || { kind: p.kind || 'sale', unit: p.unit || '', title: '', client: p.client || '', buyer: p.name || '', buyer_phone: p.phone || '', price: p.price || '', place: 'madinaty', com_buyer: 0, com_seller: 0, com_out: 0, day: D.today, source: p.source || '', parts: [] };
    people0 = v.parts.map(function (x) { return { person: x.person, part: x.part }; });
    hintKey = '';
    const pc = function (a) { return Number(v.price) && Number(a) ? n2(Math.round(a / v.price * 1e4) / 100) : ''; };
    const side = function (k, l) {
      const a = Number(v['com_' + k]) || 0, usual = d ? null : rateOf(v.place)[k];
      return '<fieldset class="dl__side"><legend>' + esc(l) + '</legend><label><input class="input" name="p_' + k + '" inputmode="decimal" value="' + esc(d ? pc(a) : usual == null ? '' : n2(usual)) + '" placeholder="' + (usual == null ? '' : n2(usual)) + '" aria-label="' + esc(l) + ' %"><i>%</i></label><label class="dl__side2"><input class="input" name="com_' + k + '" inputmode="numeric" value="' + esc(a ? n2(a) : '') + '" aria-label="' + esc(l + T('، المبلغ', ', amount')) + '"><i>' + esc(T('ج', 'EGP')) + '</i></label></fieldset>';
    };
    dlg().dialog('<form data-dlform novalidate>' + dlg().head(d ? T('عدّل الصفقة', 'Change the deal') : T('سجّل صفقة', 'Write a deal')) + '<div class="tdlg__b">' +
      '<div class="chips2" role="radiogroup" aria-label="' + esc(T('نوع الصفقة', 'Kind of deal')) + '">' + [['sale', 'بيع', 'Sale', 'handshake'], ['rent', 'إيجار', 'Let', 'key']].map(function (k) { return '<label class="chip2 evk"><input type="radio" name="kind" value="' + k[0] + '"' + (k[0] === v.kind ? ' checked' : '') + '>' + icon(k[3]) + '<span>' + esc(T(k[1], k[2])) + '</span></label>'; }).join('') + '</div>' +
      '<div class="tdlg__g tdlg__g--2">' + F(T('كود الوحدة', 'Unit code'), '<input class="input" name="unit" inputmode="numeric" dir="ltr" autocomplete="off" value="' + esc(v.unit || '') + '">', T('سيبه فاضي لو الوحدة مش عندنا', 'Leave empty if the unit is not ours')) +
        F(T('اسم الصفقة', 'Name of the deal'), '<input class="input" name="title" maxlength="200" autocomplete="off" value="' + esc(v.title) + '" placeholder="' + esc(T('شقة 120 متر، B12', 'Flat 120 m², B12')) + '">') + '</div>' +
      '<div class="tdlg__g tdlg__g--2"><label class="field evname"><span data-dlbuyer></span><input class="input" name="buyer" maxlength="120" autocomplete="off" value="' + esc(v.buyer || '') + '"><ul class="evsug" hidden></ul></label>' +
        F(T('الموبايل', 'Mobile'), '<input class="input" name="buyer_phone" type="tel" inputmode="tel" dir="ltr" autocomplete="off" value="' + esc(v.buyer_phone || '') + '">') + '</div><input type="hidden" name="client" value="' + esc(v.client || '') + '">' +
      '<div class="tdlg__g tdlg__g--2">' + F('', '<input class="input" name="price" inputmode="numeric" autocomplete="off" value="' + esc(v.price ? n2(v.price) : '') + '">', '', 'dl__price') + F(T('يوم الاتفاق', 'Day it was agreed'), '<input class="input" type="date" name="day" max="' + D.today + '" value="' + esc(v.day) + '">') + '</div>' +
      '<h3 class="dl__h">' + esc(T('العمولة', 'Commission')) + '</h3>' + F(T('المكان', 'Place'), '<select class="input" name="place">' + options(places(), v.place || 'other') + '</select>', T('النسبة بتتغيّر حسب المكان', 'The percentage depends on the place')) + '<p class="u-small u-muted" data-dlhelp></p><div class="tdlg__g tdlg__g--2">' + side('buyer', T('من المشتري', 'From the buyer')) + side('seller', T('من المالك', 'From the owner')) + '</div>' +
      '<h3 class="dl__h">' + esc(T('مين اشتغل عليها؟', 'Who worked on it?')) + '</h3><p class="u-small u-muted" data-dlhint>' + esc(T('كل اللي تعبوا، مش آخر واحد بس. سيب اللي محدش عمله فاضي.', 'Everybody who did something, not only the last person. Leave a part empty if nobody did it.')) + '</p><div data-dlpeople></div>' +
      '<details class="dsec"' + (v.ends_on || Number(v.com_out) || v.seller || v.note ? ' open' : '') + '><summary>' + icon('plus') + esc(T('تفاصيل زيادة (مش لازم)', 'More details (optional)')) + '</summary><div class="dl__more"><div class="tdlg__g tdlg__g--2">' +
        F(T('اسم المالك', 'Owner\u2019s name'), '<input class="input" name="seller" maxlength="120" autocomplete="off" value="' + esc(v.seller || '') + '">') + F(T('موبايل المالك', 'Owner\u2019s mobile'), '<input class="input" name="seller_phone" type="tel" dir="ltr" autocomplete="off" value="' + esc(v.seller_phone || '') + '">') +
        F(T('مكتب تاني بياخد (ج)', 'Another office takes (EGP)'), '<input class="input" name="com_out" inputmode="numeric" autocomplete="off" value="' + esc(Number(v.com_out) ? n2(v.com_out) : '') + '">') + F(T('اسم المكتب التاني', 'That office\u2019s name'), '<input class="input" name="out_name" maxlength="120" autocomplete="off" value="' + esc(v.out_name || '') + '">') +
        F(T('العميل عرفنا منين', 'How the client heard of us'), '<select class="input" name="source">' + options(SOURCE, v.source, T('مش عارف', 'Not sure')) + '</select>') + '<div data-dlends>' + F(T('عقد الإيجار بيخلص يوم', 'The let ends on'), '<input class="input" type="date" name="ends_on" value="' + esc(v.ends_on || '') + '">', T('هنفكّرك قبلها', 'We will remind you before')) + '</div></div>' +
        F(T('ملاحظة', 'Note'), '<textarea class="input" name="note" rows="2" maxlength="2000">' + esc(v.note || '') + '</textarea>') + '</div></details>' +
      '</div><footer class="tdlg__f"><p class="err" data-derr hidden role="alert"></p><button type="submit" class="btn btn--gold">' + esc(d ? T('احفظ', 'Save') : T('سجّل الصفقة', 'Save the deal')) + '</button><button type="button" class="btn btn--ghost" data-tclose>' + esc(T('إلغاء', 'Cancel')) + '</button></footer></form>', T('سجّل صفقة', 'Write a deal'));
    const f = $('[data-dlform]');
    f.dataset.id = d ? d.id : '';
    if (d || p.kind) f.dataset.kindset = '1';
    if (d) f.dataset.placeset = f.dataset.setbuyer = f.dataset.setseller = '1';
    kindWords(f); drawPeople(f); if (!d) amounts(f);
    if (!d && (p.unit || p.client)) unitOf(f);
  }
  /* A complaint about the form goes once the form is being put right. */
  function quiet(f) { const e = $('[data-derr]', f); if (e) e.hidden = true; }
  function kindWords(f) {
    const r = f.elements.kind.value === 'rent';
    $('[data-dlbuyer]', f).textContent = r ? T('اسم المستأجر', 'Tenant\u2019s name') : T('اسم المشتري', 'Buyer\u2019s name');
    $('.dl__price > span', f).textContent = r ? T('الإيجار في الشهر (ج)', 'Rent per month (EGP)') : T('سعر البيع (ج)', 'Sale price (EGP)');
    $('[data-dlends]', f).hidden = !r;
    const R = rateOf(f.elements.place.value), set = R.buyer != null || R.seller != null;
    f.elements.place.closest('.field').hidden = r;
    $('[data-dlhelp]', f).textContent = r ? T('اكتب المبلغ بالجنيه. المتعارف عليه إيجار شهر.', 'Write the amount. One month\u2019s rent is common.')
      : set ? T('المعتاد في ', 'Usual in ') + placeName(f.elements.place.value) + ': ' + [R.buyer != null ? n2(R.buyer) + T('% من المشتري', '% from the buyer') : '', R.seller != null ? n2(R.seller) + T('% من المالك', '% from the owner') : ''].filter(Boolean).join(T(' و', ' and ')) + T('. غيّرها لو الاتفاق مختلف، والمبلغ بيتحسب لوحده.', '. Change it if the agreement is different; the amount is worked out.')
      : T('مفيش نسبة محددة للمكان ده لسه. اكتب المتفق عليه: النسبة أو المبلغ، والتاني بيتحسب لوحده.', 'No percentage is set for this place yet. Write what was agreed: the percentage or the amount, and the other is worked out.');
    $$('.dl__side legend', f)[0].textContent = r ? T('من المستأجر', 'From the tenant') : T('من المشتري', 'From the buyer');
  }
  /* The place gives the percentage, unless somebody has typed their own. */
  function placeOf(f) {
    const R = rateOf(f.elements.place.value);
    if (!f.dataset.id && f.elements.kind.value !== 'rent') {
      ['buyer', 'seller'].forEach(function (k) { if (f.dataset['set' + k]) return; f.elements['p_' + k].value = R[k] == null ? '' : n2(R[k]); f.elements['com_' + k].value = ''; });
      amounts(f);
    }
    kindWords(f);
  }
  function amounts(f, from) {
    const price = num(f.elements.price.value);
    ['buyer', 'seller'].forEach(function (k) {
      const p = f.elements['p_' + k], a = f.elements['com_' + k];
      if (from === a) { p.value = price && num(a.value) ? n2(Math.round(num(a.value) / price * 1e4) / 100) : ''; return; }
      if (from && from !== p && from !== f.elements.price && from.name !== 'kind') return;
      if (!price) { if (p.value && f.elements.kind.value !== 'rent') a.value = ''; return; }
      /* a let is a month's rent, not a percentage of one */
      if (f.elements.kind.value === 'rent' && from !== p) { if (from && from.name === 'kind') { p.value = ''; a.value = ''; } return; }
      a.value = num(p.value) ? n2(Math.round(price * num(p.value) / 100)) : '';
    });
  }
  function drawPeople(f) {
    const box = $('[data-dlpeople]', f);
    box.innerHTML = '<div class="dl__who">' + PARTS.map(function (k) {
      const on = people0.filter(function (x) { return x.part === k; });
      return '<div class="dl__w"><span>' + icon(PART[k][2]) + esc(T(PART[k][0], PART[k][1])) + '</span><div>' + on.map(function (x) {
        const m = S.d.mates.filter(function (q) { return q.person === x.person; })[0];
        return '<span class="chip2 chip2--on" title="' + esc(x.why && FROM[x.why] ? T(FROM[x.why][0], FROM[x.why][1]) : '') + '">' + esc(nm(m) || x.person) + (x.why && FROM[x.why] ? '<small>' + esc(T(FROM[x.why][0], FROM[x.why][1])) + '</small>' : '') + '<button type="button" data-dlx="' + k + ':' + esc(x.person) + '" aria-label="' + esc(T('شيل ', 'Remove ') + nm(m)) + '">' + icon('close') + '</button></span>';
      }).join('') + '<select class="input input--sm" data-dladd="' + k + '" aria-label="' + esc(T(PART[k][0], PART[k][1])) + '"><option value="">' + esc(on.length ? T('+ حد كمان', '+ somebody else') : T('اختار', 'Choose')) + '</option>' +
        S.d.mates.filter(function (m) { return !on.some(function (x) { return x.person === m.person; }); }).map(function (m) { return '<option value="' + esc(m.person) + '">' + esc(nm(m)) + '</option>'; }).join('') + '</select></div></div>';
    }).join('') + '</div>';
    DARAK.hydrateIcons(box);
  }
  /* The code tells us the flat, its price and its owner; the log tells us who
     worked on it. What somebody typed is never replaced. What we filled in
     ourselves is: correct the code and the first unit's price must not stay. */
  function fill(f, name, v) {
    const i = f.elements[name];
    if (i.value && i.value !== i.dataset.auto) return false;
    i.value = i.dataset.auto = v == null ? '' : String(v);
    return true;
  }
  function unitOf(f) {
    const code = latin(f.elements.unit.value).replace(/\D/g, ''), client = Number(f.elements.client.value) || null, key = code + '/' + client;
    const none = function () { ['title', 'price', 'seller', 'seller_phone'].forEach(function (k) { fill(f, k, ''); }); amounts(f); };
    if (!code) { none(); if (!client && people0.some(function (y) { return y.why; })) { people0 = people0.filter(function (y) { return !y.why; }); drawPeople(f); } }
    if (key === hintKey || (!code && !client)) { hintKey = key; return; }
    hintKey = key;
    if (code) C.deskUnit(code).then(function (u) {
      if (!f.isConnected) return;
      if (!u || !u.ok) { none(); return; }
      const x = u.data || u.d || {}, rent = x.rent && x.rent.monthly;
      if (latin(f.elements.unit.value).replace(/\D/g, '') !== code) return;      // a slower answer about an earlier code
      fill(f, 'title', T(DARAK.arabicOf(x.title_ar || x.title_en || ''), x.title_en || x.title_ar || ''));
      if (!f.dataset.kindset) { const was = f.elements.kind.value; f.elements.kind.value = rent ? 'rent' : 'sale'; kindWords(f); if (was !== f.elements.kind.value) { ['p_buyer', 'p_seller', 'com_buyer', 'com_seller'].forEach(function (k) { f.elements[k].value = ''; }); delete f.dataset.setbuyer; delete f.dataset.setseller; placeOf(f); } }
      if (!f.dataset.placeset && x.city && places().some(function (p) { return p[0] === x.city; })) { f.elements.place.value = x.city; placeOf(f); }
      const price = rent || x.price || (x.installment && x.installment.total);
      if (fill(f, 'price', price ? n2(price) : '')) amounts(f);
      fill(f, 'seller', (u.priv || {}).owner_name); fill(f, 'seller_phone', (u.priv || {}).owner_phone);
    });
    C.deskDealHint(code || null, client).then(function (r) {
      if (!r || !r.ok || !f.isConnected) return;
      if (r.source && !f.elements.source.value) f.elements.source.value = r.source;
      let n = people0.length;
      people0 = people0.filter(function (y) { return !y.why; });      // proposed for an earlier code
      n -= people0.length;
      r.rows.forEach(function (x) { if (!people0.some(function (y) { return y.person === x.person && y.part === x.part; })) { people0.push({ person: x.person, part: x.part, why: x.why }); n++; } });
      if (n) { drawPeople(f); $('[data-dlhint]', f).textContent = T('الأسامي دي من السجل: مين ضاف الوحدة، مين سجّل العميل، مين عاين. راجعها وغيّر اللي محتاج.', 'These names come from the record: who added the unit, who wrote the client down, who did the viewing. Check them and change what is needed.'); }
    });
  }
  function save(f, force) {
    const d = new FormData(f), err = $('[data-derr]', f), go = $('[type=submit]', f), id = f.dataset.id ? Number(f.dataset.id) : null;
    const say = function (h) { err.innerHTML = h; err.hidden = false; err.scrollIntoView({ block: 'nearest' }); };
    const unit = latin(d.get('unit')).replace(/\D/g, '');
    go.disabled = true;
    C.deskDealSave(id, { kind: d.get('kind'), unit: unit, place: d.get('kind') === 'rent' ? '' : d.get('place'), title: String(d.get('title') || '').trim() || (unit ? T('وحدة ', 'Unit ') + unit : ''), client: d.get('client') || null, buyer: d.get('buyer'), buyer_phone: latin(d.get('buyer_phone')), seller: d.get('seller'), seller_phone: latin(d.get('seller_phone')),
      price: num(d.get('price')), com_buyer: num(d.get('com_buyer')), com_seller: num(d.get('com_seller')), com_out: num(d.get('com_out')), out_name: d.get('out_name'), day: d.get('day'), ends_on: d.get('kind') === 'rent' ? d.get('ends_on') : '', source: d.get('source'), note: d.get('note'),
      parts: people0.map(function (x) { return { person: x.person, part: x.part }; }), force: force ? 'true' : 'false' }).then(function (r) {
      go.disabled = false;
      if (r && r.ok) {
        dlg().close(); DARAK.toast(id ? T('اتحفظت', 'Saved') : T('الصفقة اتسجّلت، واللي اشتغلوا عليها وصلهم', 'Deal saved, and everybody named has been told'));
        const go2 = function () { if (window.DARAK_TEAM && DARAK_TEAM.tab() !== 'deals') DARAK_TEAM.go('deals'); };
        S.month = null; load().then(go2); if (window.DARAK_CRM) DARAK_CRM.reload(true); return;
      }
      if (r && r.why === 'twindeal') { say(esc(T('فيه صفقة على الكود ده متسجلة يوم ', 'A deal for this code was written on ') + day(r.day) + T(' بواسطة ', ' by ') + nm(r.who) + '. ') + '<button type="button" class="linkish" data-dlforce>' + esc(T('دي صفقة تانية، سجّلها', 'This is a different one, save it')) + '</button>'); return; }
      say(esc(why(r)));
    });
  }

  /* ------------------------------------------------- the owner's settings */
  function rates(keys, typed) {
    const G = typed || S.d.rules.rates || {}, rest = places().filter(function (p) { return keys.indexOf(p[0]) < 0; });
    const one = function (k, side, l) { const v = (G[k] || {})[side]; return '<label><input class="input" name="r_' + k + '_' + side + '" data-dlrate="' + k + ':' + side + '" inputmode="decimal" value="' + esc(v == null ? '' : typeof v === 'string' ? v : n2(v)) + '" aria-label="' + esc(placeName(k) + '، ' + l) + '"><i>%</i></label>'; };
    return '<div class="dl__rates"><b></b><b>' + esc(T('من المشتري', 'From the buyer')) + '</b><b>' + esc(T('من المالك', 'From the owner')) + '</b>' +
      keys.map(function (k) { return '<span>' + esc(placeName(k)) + '</span>' + one(k, 'buyer', T('من المشتري', 'from the buyer')) + one(k, 'seller', T('من المالك', 'from the owner')); }).join('') + '</div>' +
      (rest.length ? '<select class="input input--sm dl__addp" data-dladdp aria-label="' + esc(T('ضيف مكان', 'Add a place')) + '"><option value="">' + esc(T('+ ضيف مكان ليه نسبة مختلفة', '+ Add a place with its own percentage')) + '</option>' + options(rest) + '</select>' : '');
  }
  function readRates(f) {
    const o = {};
    $$('[data-dlrate]', f).forEach(function (i) { const k = i.dataset.dlrate.split(':'); (o[k[0]] = o[k[0]] || {})[k[1]] = i.value.trim(); });
    return o;
  }
  function rules() {
    const R = S.d.rules, W = R.weights || {}, G = R.rates || {};
    const shown = places().map(function (p) { return p[0]; }).filter(function (k) { return k === 'madinaty' || k === 'capital' || k === 'other' || G[k]; });
    const pct = function (name, v, l, small) { return '<label class="dl__rule"><span>' + esc(l) + (small ? '<small>' + esc(small) + '</small>' : '') + '</span><input class="input" name="' + name + '" inputmode="decimal" value="' + esc(v == null ? '' : n2(v)) + '"><i>%</i></label>'; };
    dlg().dialog('<form data-dlrulesf novalidate>' + dlg().head(T('النسب', 'Percentages')) + '<div class="tdlg__b">' +
      '<h3 class="dl__h">' + esc(T('1. عمولتكم المعتادة في كل مكان', '1. What you usually charge in each place')) + '</h3><p class="u-small u-muted">' + esc(T('النسبة بتختلف: مدينتي غير العاصمة. اكتب بتاخدوا كام من كل طرف. بتتكتب لوحدها في الصفقة، وتتغيّر لو الاتفاق مختلف.', 'It differs: Madinaty is not the New Capital. Write what you take from each side. It is filled in on the deal, and can be changed when the agreement is different.')) + '</p>' +
      '<div data-dlrates>' + rates(shown) + '</div>' +
      '<h3 class="dl__h">' + esc(T('2. الفريق بياخد كام من العمولة', '2. How much of it goes to the team')) + '</h3><p class="u-small u-muted">' + esc(T('الباقي للمكتب. محدش بيشوف الرقم ده غيرك. مش محدد لسه؟ سيبه فاضي وكمّله بعدين.', 'The rest is the office\u2019s. Nobody but you sees this number. Not decided yet? Leave it empty and come back.')) + '</p>' + pct('pool', R.pool, T('نصيب الفريق', 'The team\u2019s part')) +
      '<h3 class="dl__h">' + esc(T('3. نصيب الفريق بيتقسم إزاي', '3. How the team\u2019s part is shared')) + '</h3><p class="u-small u-muted">' + esc(T('كل شغلانة ليها وزن. اتنين عملوا نفس الحاجة بيقسموها، واللي محدش عملها بتتوزع على الباقي. المجموع 100.', 'Each part has a weight. Two people on one part share it; a part nobody did is spread over the others. They add up to 100.')) + '</p>' +
      PARTS.map(function (k) { return pct('w_' + k, W[k], T(PART[k][0], PART[k][1])); }).join('') + '<p class="dl__sum" data-dlwsum></p>' +
      '</div><footer class="tdlg__f"><p class="err" data-derr hidden role="alert"></p><button type="submit" class="btn btn--gold">' + esc(T('احفظ', 'Save')) + '</button><button type="button" class="btn btn--ghost" data-tclose>' + esc(T('إلغاء', 'Cancel')) + '</button></footer></form>', T('النسب', 'Percentages'));
    wsum();
  }
  function wsum() {
    const f = $('[data-dlrulesf]'); if (!f) return;
    const n = PARTS.reduce(function (a, k) { return a + num(f.elements['w_' + k].value); }, 0), s = $('[data-dlwsum]', f);
    s.className = 'dl__sum ' + (n === 100 ? 'is-ok' : 'is-bad'); s.textContent = T('المجموع ', 'Total ') + n2(n) + '%' + (n === 100 ? T(' · تمام', ' · good') : T(' · لازم يبقى 100', ' · must be 100'));
  }
  /* one short question in a box of its own */
  function ask(o) {
    dlg().dialog('<form data-dlask novalidate>' + dlg().head(o.title) + '<div class="tdlg__b">' + (o.text ? '<p>' + esc(o.text) + '</p>' : '') + o.body + '</div><footer class="tdlg__f"><p class="err" data-derr hidden role="alert"></p><button type="submit" class="btn btn--gold">' + esc(o.go) + '</button><button type="button" class="btn btn--ghost" data-tclose>' + esc(T('إلغاء', 'Cancel')) + '</button></footer></form>', o.title);
    const f = $('[data-dlask]'); f._run = o.run;
    const i = $('input:not([type=radio]), textarea', f); if (i) i.focus();
  }
  function after(p, words, reopen) {
    return p.then(function (r) {
      const e = $('.tdlg [data-derr]');
      if (!r || !r.ok) { if (e) { e.textContent = why(r); e.hidden = false; } else DARAK.toast(why(r)); return r; }
      if (words) DARAK.toast(words);
      if (window.DARAK_TEAM) DARAK_TEAM.pulse();
      return load().then(function () { if (reopen && find(reopen)) openDeal(reopen); else dlg().close(); return r; });
    });
  }

  /* The month as a file: the electronic record the brokerage rules ask for. */
  function csv() {
    const D = S.d, q = function (v) { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    const head = [T('رقم', 'No.'), T('التاريخ', 'Date'), T('النوع', 'Kind'), T('الصفقة', 'Deal'), T('الكود', 'Code'), T('السعر', 'Price'), T('المشتري أو المستأجر', 'Buyer or tenant'), T('المالك', 'Owner'), T('عمولة المشتري', 'Buyer commission'), T('عمولة المالك', 'Owner commission'), T('مكتب تاني', 'Other office'), T('وصل', 'Received'), T('نصيب الفريق', 'Team share'), T('مين اشتغل', 'Who worked on it'), T('الحالة', 'State')];
    const rows = D.rows.filter(function (d) { return d.day.slice(0, 7) === D.month.slice(0, 7); }).map(function (d) {
      return [d.id, d.day, d.kind === 'rent' ? T('إيجار', 'Let') : T('بيع', 'Sale'), d.title, d.unit, d.price, d.buyer, d.seller, d.com_buyer, d.com_seller, d.com_out, d.got, d.parts.reduce(function (a, p) { return a + Number(p.amount || 0); }, 0), d.parts.map(function (p) { return nm(p) + ' (' + T(PART[p.part][0], PART[p.part][1]) + (p.share != null ? ' ' + p.share + '%' : '') + ')'; }).join(' + '), d.state === 'ok' ? T('اتوافق عليها', 'Approved') : d.state === 'no' ? T('اتلغت', 'Cancelled') : T('مستنية', 'Waiting')].map(q).join(',');
    });
    if (!rows.length) { DARAK.toast(T('مفيش صفقات في الشهر ده.', 'No deals in this month.')); return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + [head.map(q).join(',')].concat(rows).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = 'darak-deals-' + D.month.slice(0, 7) + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    if (C.deskNote) C.deskNote('deals-export', 'deal', D.month.slice(0, 7), { rows: rows.length });
  }

  /* ----------------------------------------------------------------- wiring */
  function wire() {
    document.addEventListener('click', function (e) {
      const t = e.target, q = function (s) { return t.closest(s); };
      let b;
      if (q('[data-dlretry]')) { S.err = null; draw(); load(); return; }
      if (q('[data-dlnew]')) { form({}); return; }
      if ((b = q('[data-dlm]'))) { const d = new Date(S.d.month + 'T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() + Number(b.dataset.dlm)); S.month = d.toISOString().slice(0, 10); load(); return; }
      if ((b = q('[data-dlgo]'))) { S.month = b.dataset.dlgo; load(); return; }
      if (q('[data-dleye]')) { S.eye = !S.eye; draw(); return; }
      if (q('[data-dlrules]')) { rules(); return; }
      if (q('[data-dlcsv]')) { csv(); return; }
      if ((b = q('[data-dlyes]'))) { b.disabled = true; after(C.deskDealSay(Number(b.dataset.dlyes), true), T('شكراً، اتسجّل', 'Thank you, saved')); return; }
      if ((b = q('[data-dlno]'))) { const id = Number(b.dataset.dlno); ask({ title: T('إيه الغلط؟', 'What is wrong?'), text: T('المالك واللي سجّل الصفقة هيقروا اللي هتكتبه قبل أي موافقة.', 'The owner and whoever wrote the deal will read this before anything is approved.'), body: F(T('اكتبها في سطر', 'Say it in one line'), '<textarea class="input" name="note" rows="3" maxlength="500" placeholder="' + esc(T('مثلاً: أنا اللي عملت المعاينة كمان', 'e.g. I did the viewing as well')) + '"></textarea>'), go: T('ابعت', 'Send'), run: function (f) { return after(C.deskDealSay(id, false, f.elements.note.value), T('وصلت', 'Sent')); } }); return; }
      if (q('[data-dlclaim]')) { ask({ title: T('اشتغلت على صفقة ومش لاقي اسمي', 'I worked on one and my name is not there'), text: T('اسمك هيتضاف على الصفقة، والمالك هيشوف اللي كتبته قبل ما يوافق.', 'Your name goes on the deal, and the owner reads what you wrote before approving.'),
        body: F(T('كود الوحدة', 'Unit code'), '<input class="input" name="unit" inputmode="numeric" dir="ltr" autocomplete="off">') + F(T('عملت إيه؟', 'What did you do?'), '<select class="input" name="part">' + options(PARTS.map(function (k) { return [k, PART[k][0], PART[k][1]]; }), '', T('اختار', 'Choose')) + '</select>') + F(T('اشرح في سطر', 'Explain in one line'), '<textarea class="input" name="note" rows="2" maxlength="500"></textarea>'), go: T('ضيف اسمي', 'Add my name'),
        run: function (f) { return after(C.deskDealClaim(latin(f.elements.unit.value), f.elements.part.value || null, f.elements.note.value), T('اسمك اتضاف، والمالك هيراجعها', 'Your name is on it, and the owner will review it')); } }); return; }
      if ((b = q('[data-dlgoal]'))) { const p = S.d.people.filter(function (x) { return x.person === b.dataset.dlgoal; })[0]; ask({ title: T('هدف الشهر: ', 'Monthly goal: ') + nm(p), text: T('مبيعات الشهر المستهدفة. هو بس اللي بيشوفه معاك. سيبه فاضي عشان تشيله.', 'Sales to aim for in a month. Only they and you see it. Leave it empty to remove it.'), body: F(T('الهدف (ج)', 'Goal (EGP)'), '<input class="input" name="goal" inputmode="numeric" value="' + esc(p.goal ? n2(p.goal) : '') + '">'), go: T('احفظ', 'Save'), run: function (f) { return after(C.deskMoneySet('goal', { person: p.person, goal: num(f.elements.goal.value) }), T('اتحفظ', 'Saved')); } }); return; }
      if ((b = q('[data-dlcostx]'))) { if (window.confirm(T('تشيل المصروف ده؟', 'Remove this cost?'))) after(C.deskMoneySet('cost-drop', { id: Number(b.dataset.dlcostx) }), ''); return; }
      if ((b = q('[data-dlopen]'))) { openDeal(b.dataset.dlopen); return; }
      if ((b = q('[data-dledit]'))) { form({ deal: find(b.dataset.dledit) }); return; }
      if ((b = q('[data-dlok]'))) {
        const sec = $('.tdlg .dl__split'), id = Number(b.dataset.dlok), d = find(id), pool = $('[data-dlpool]', sec).value.trim(), err = $('.tdlg [data-derr]');
        if (!pool) { err.textContent = why({ why: 'nopool' }); err.hidden = false; $('[data-dlpool]', sec).focus(); return; }
        const quiet = d.parts.filter(function (p) { return p.said !== 'yes'; });
        if (quiet.length && !window.confirm(T('لسه فيه ' + quiet.length + ' ما أكدوش (' + quiet.map(nm).filter(function (x, i, a) { return a.indexOf(x) === i; }).join('، ') + '). توافق برضه؟', quiet.length + ' have not confirmed (' + quiet.map(nm).filter(function (x, i, a) { return a.indexOf(x) === i; }).join(', ') + '). Approve anyway?'))) return;
        b.disabled = true;
        after(C.deskDealDecide(id, 'ok', { pool: num(pool), shares: $$('[data-dlshare]', sec).map(function (i) { return { id: Number(i.dataset.dlshare), share: num(i.value) }; }) }), T('اتوافق عليها، وكل واحد شاف نصيبه', 'Approved. Each person can see their share'), id).then(function (r) { if (!r || !r.ok) b.disabled = false; });
        return;
      }
      if ((b = q('[data-dlagain]'))) { const id = Number(b.dataset.dlagain); ask({ title: T('تفتحها تاني؟', 'Open it again?'), text: T('الأنصبة هتتمسح وتتحسب من أول وجديد لما توافق.', 'The shares are cleared and worked out again when you approve.'), body: F(T('السبب', 'Why'), '<input class="input" name="why" maxlength="300">'), go: T('افتحها', 'Open it'), run: function (f) { return after(C.deskDealDecide(id, 'again', { why: f.elements.why.value }), T('اتفتحت', 'Opened'), id); } }); return; }
      if ((b = q('[data-dldrop]'))) { const id = Number(b.dataset.dldrop); ask({ title: T('الصفقة ماتمّتش؟', 'It did not happen?'), text: T('هتفضل في السجل مكتوب عليها «اتلغت»، والعميل يرجع لمرحلة التفاوض.', 'It stays on record as cancelled, and the client goes back to negotiating.'), body: F(T('السبب', 'Why'), '<input class="input" name="why" maxlength="300">'), go: T('الغيها', 'Cancel it'), run: function (f) { return after(C.deskDealDecide(id, 'no', { why: f.elements.why.value }), T('اتلغت', 'Cancelled')); } }); return; }
      if ((b = q('[data-dlout]'))) { const p = find(b.dataset.dlout).people.filter(function (x) { return x.person === b.dataset.who; })[0]; if (window.confirm(T('سلّمت ' + nm(p) + ' ' + egp(b.dataset.amt) + '؟', 'You gave ' + nm(p) + ' ' + egp(b.dataset.amt) + '?'))) { b.disabled = true; after(C.deskDealCash(Number(b.dataset.dlout), { way: 'out', person: b.dataset.who, amount: num(b.dataset.amt) }), T('اتسجّل', 'Saved'), b.dataset.dlout); } return; }
      if ((b = q('[data-dlundo]'))) { if (window.confirm(T('تشيل السطر ده؟', 'Remove this line?'))) after(C.deskDealCash(Number(b.dataset.dlundo), { way: 'undo', line: Number(b.dataset.line) }), '', b.dataset.dlundo); return; }
      if ((b = q('[data-dlx]'))) { const k = b.dataset.dlx.split(':'); people0 = people0.filter(function (x) { return !(x.part === k[0] && x.person === k[1]); }); drawPeople(b.closest('form')); return; }
      if (q('[data-dlforce]')) { save($('[data-dlform]'), true); return; }
      if ((b = q('[data-dlpick]'))) {
        const f = b.closest('form'), r = DARAK_CRM._s.rows.filter(function (x) { return String(x.id) === b.dataset.dlpick; })[0];
        f.elements.buyer.value = r.name || ''; f.elements.buyer_phone.value = r.phone || ''; f.elements.client.value = r.id; if (!f.elements.unit.value && r.property_code) f.elements.unit.value = r.property_code;
        b.closest('.evsug').hidden = true; unitOf(f);
      }
    });
    document.addEventListener('input', function (e) {
      const t = e.target;
      if (t.matches('[data-dlshare], [data-dlpool]')) { sums(); return; }
      if (t.closest('[data-dlrulesf]')) { wsum(); return; }
      const f = t.closest('[data-dlform]'); if (!f) return;
      quiet(f);
      if (/^(p|com)_(buyer|seller)$/.test(t.name)) f.dataset['set' + t.name.split('_')[1]] = '1';
      if (/^(price|p_buyer|p_seller|com_buyer|com_seller)$/.test(t.name)) amounts(f, t);
      if (t.name === 'buyer') {
        f.elements.client.value = '';
        const ul = $('.evsug', f), k = t.value.trim().toLowerCase(), crm = window.DARAK_CRM;
        const L = k.length > 1 && crm && crm._s.loaded ? crm._s.rows.filter(function (r) { return r.may_edit !== false && String(r.name || '').toLowerCase().indexOf(k) >= 0; }).slice(0, 5) : [];
        ul.hidden = !L.length;
        ul.innerHTML = L.map(function (r) { return '<li><button type="button" data-dlpick="' + r.id + '"><b>' + esc(r.name) + '</b><small dir="ltr">' + esc(r.phone || '') + '</small></button></li>'; }).join('');
      }
    });
    document.addEventListener('change', function (e) {
      const t = e.target;
      if (t.matches('[data-dladdp]')) {
        if (!t.value) return;
        const b = t.closest('[data-dlrates]'), G = readRates(b), keys = places().map(function (p) { return p[0]; }).filter(function (k) { return G[k] || k === t.value; }), k = t.value;
        b.innerHTML = rates(keys, G); $('[data-dlrate="' + k + ':buyer"]', b).focus(); return;
      }
      if (t.matches('[data-dlpaper]')) { const id = S.openId; t.disabled = true; C.deskDealPaper(id, t.dataset.dlpaper, t.checked).then(function (r) { t.disabled = false; if (!r || !r.ok) { t.checked = !t.checked; DARAK.toast(why(r)); return; } load(); }); return; }
      const f = t.closest('[data-dlform]'); if (!f) return;
      quiet(f);
      if (t.matches('[data-dladd]')) { if (t.value) { people0.push({ person: t.value, part: t.dataset.dladd }); drawPeople(f); } return; }
      if (t.name === 'kind') { f.dataset.kindset = '1'; kindWords(f); amounts(f, t); if (t.value !== 'rent') placeOf(f); return; }
      if (t.name === 'place') { f.dataset.placeset = '1'; placeOf(f); return; }
      if (t.name === 'unit') { unitOf(f); return; }
      if (/^(price|com_buyer|com_seller|com_out)$/.test(t.name) && num(t.value)) t.value = n2(num(t.value));
    });
    document.addEventListener('submit', function (e) {
      const f = e.target;
      if (f.matches('[data-dlform]')) { e.preventDefault(); save(f, false); return; }
      if (f.matches('[data-dlask]')) { e.preventDefault(); const g = $('[type=submit]', f); g.disabled = true; f._run(f).then(function () { g.disabled = false; }); return; }
      if (f.matches('[data-dlrulesf]')) {
        e.preventDefault(); const w = {}; PARTS.forEach(function (k) { w[k] = num(f.elements['w_' + k].value); });
        const p = f.elements.pool.value.trim(), R = readRates(f);
        Object.keys(R).forEach(function (k) { ['buyer', 'seller'].forEach(function (s) { R[k][s] = R[k][s] ? num(R[k][s]) : null; }); });
        after(C.deskMoneySet('rules', { pool: p ? num(p) : null, rates: R, weights: w }), T('اتحفظت', 'Saved')); return;
      }
      if (f.matches('[data-dlcost]')) { e.preventDefault(); C.deskMoneySet('cost', { what: f.elements.what.value, amount: num(f.elements.amount.value), day: S.d.month.slice(0, 7) === S.d.today.slice(0, 7) ? S.d.today : S.d.month }).then(function (r) { if (!r || !r.ok) { const x = $('[data-derr]', f); x.textContent = r && r.why === 'title' ? T('اكتب المصروف على إيه.', 'Write what it was for.') : why(r); x.hidden = false; return; } load(); }); return; }
      if (f.matches('[data-dlin]')) { e.preventDefault(); const id = f.dataset.dlin; after(C.deskDealCash(Number(id), { way: 'in', amount: num(f.elements.amount.value), how: f.elements.how.value, day: f.elements.day.value }), T('اتسجّل', 'Saved'), id); }
    });
    document.addEventListener('darak:lang', draw);
  }
  if (host()) {
    wire();
    if (window.DARAK_TEAM && DARAK_TEAM.on) DARAK_TEAM.onShow('deals', function () { S.eye = false; S.month = null; draw(); load(); });
  }

  return { form: form, load: load, SOURCE: SOURCE, source: srcName, options: options, _s: S };
})();
