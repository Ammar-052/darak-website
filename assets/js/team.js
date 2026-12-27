/* =============================================================================
   team.js -- THE TEAM VERSION

   One site, two versions (Ammar, 23 December 2026): "a version for the
   customers, a version for the team". The customer version has the header,
   the search and the footer. This file is the other one: its own menu, its
   own home, its own phone bar, and no customer furniture at all.

   staff.html, inventory.html, owner.html and call.html all carry <body
   class="ws team" data-team="desk|inventory|owner|call"> and an empty #tshell. This draws the
   shell into it, once, before ui.js boots -- so the language switch and the
   icons treat it like any other part of the page.

   Also here: the search that finds a client, a unit or a page (Ctrl+K), the
   office notices, the tools page, and the once-a-minute question to the
   database: is anybody calling, is an appointment near, did a client answer.
   Appointments are calendar.js, the people are crew.js, and the day itself --
   what is done, what is open, who came -- is day.js.
   ========================================================================== */
window.DARAK_TEAM = (function () {
  'use strict';
  const C = window.DARAK_CLOUD, A = window.DARAK_ACCOUNT;
  const PAGE = document.body.getAttribute('data-team');
  if (!PAGE) return { on: false, go: function () {}, count: function () {}, onShow: function () {} };

  const $ = function (s, r) { return (r || document).querySelector(s); };
  const $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function ar() { return !!(window.I18N && I18N.lang === 'ar'); }
  function T(a, e) { return ar() ? a : e; }
  function esc(s) { return DARAK.esc(s == null ? '' : String(s)); }
  function icon(n) { return DARAK.icon(n); }
  function nm(p) { return p ? T(p.ar || p.name_ar || p.en, p.en || p.name_en || p.ar) || '' : ''; }
  function latin(s) { return String(s || '').replace(/[٠-٩]/g, function (c) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(c); }); }

  const S = { me: null, notices: null, tab: '', hooks: {}, leads: null, pulse: null, pulsed: 0 };

  /* ------------------------------------------------------------------ menu */
  const MENU = [
    ['شغلي', 'My work', [
      ['today', 'home', 'الرئيسية', 'Home'],
      ['plan', 'flag', 'خطة الشهر', 'Month plan'],
      ['jobs', 'checkcircle', 'المهام', 'Tasks'],
      ['clients', 'users', 'العملاء', 'Clients'],
      ['calendar', 'calendar', 'المواعيد', 'Appointments'],
      ['deals', 'handshake', 'الصفقات', 'Deals']]],
    ['الوحدات', 'Units', [
      ['inventory', 'building', 'المخزون', 'Inventory'],
      ['requests', 'key', 'وحدات الملاك', "Owners' units"],
      ['spread', 'share', 'النشر على المواقع', 'Publish elsewhere'],
      ['units', 'sparkle', 'جودة الإعلانات', 'Advert quality']]],
    ['المكتب', 'The office', [
      ['team', 'user', 'الفريق', 'The team'],
      ['call', 'video', 'مكالمة فيديو', 'Video call'],
      ['notices', 'bell', 'تنبيهات الفريق', 'Team notices'],
      ['tools', 'calculator', 'أدوات بتساعدك', 'Handy tools'],
      ['me', 'clock', 'سجلي', 'My record']]],
    ['الإدارة', 'Management', [
      ['owner', 'shield', 'صفحة المالك', "Owner's page"],
      ['numbers', 'chart', 'الأرقام', 'Numbers']]]
  ];
  const ITEM = {};
  MENU.forEach(function (g) { g[2].forEach(function (i) { ITEM[i[0]] = i; }); });
  const OUT = { inventory: 'inventory.html', owner: 'owner.html', call: 'call.html' };
  function hrefOf(k) { return OUT[k] || 'staff.html#' + k; }
  function isDesk(k) { return !!ITEM[k] && !OUT[k]; }
  /* The last group is the owner's, and only the owner's. */
  const BOSSY = {};
  MENU[3][2].forEach(function (i) { BOSSY[i[0]] = 1; });

  /* One line on top of every page: what it is for, in plain words. Then
     "How?", which opens three short steps. The owner and the team see
     different steps where they do different things. */
  const HELP = {
    today: ['صفحتك كل يوم: إيه اللي عليك دلوقتي، ومين مستني ردك.', 'Your page every day: what you should do now, and who is waiting for you.',
      ['ابدأ بأول كارت: ده أهم حاجة دلوقتي.', 'كلّم اللي مستنيين رد، وبعد كل مكالمة دوس «سجّل» واكتب قال إيه.', 'حاجة جديدة حصلت؟ دوس على زرارها من فوق.'],
      ['Start with the first card: it matters most right now.', 'Contact whoever is waiting, and after each call press "Log" and write what they said.', 'Something new happened? Press its button at the top.']],
    plan: ['خطة الشهر: عايزين نوصل لإيه، ومين يعمل إيه وإمتى، وإيه اللي يتعمل كل يوم.', 'The month\'s plan: where we want to be, who does what and when, and what is done every day.',
      ['ابدأ بـ«عليك النهارده»: دوس +1 مع كل حاجة تخلصها.', 'خطوة خلصت؟ دوس «خلصت». حاجة موقّفاك؟ دوس «واقفة» واكتب إيه، والإدارة تشوفها على طول.', 'شغلك الإعلانات؟ ابحث على الموقع زي العميل، وسجّل إعلاننا في أنهي صفحة.'],
      ['Start with "Yours today": press +1 for each thing you finish.', 'Finished a step? Press "Done". Something holding you up? Press "Stuck" and write what; management sees it at once.', 'Is your work the adverts? Search the site the way a buyer does, and record which page ours is on.'],
      ['اختار الشهر، وابدأ بالهدف: هنبيع كام وفين. العمولة المتوقعة بتتحسب قدامك إنت بس.', 'ضيف الخطوات والشغل اليومي، وقدام كل واحدة اسم المسؤول.', 'دوس «انشرها للفريق». كل واحد هيلاقي اللي عليه في صفحته الرئيسية.'],
      ['Choose the month and start with the goal: how many to sell, and where. Only you see the expected commission.', 'Add the steps and the daily duties, each with the name of whoever is responsible.', 'Press "Publish it to the team". Everybody finds their own part on their Home page.']],
    jobs: ['المهمة حاجة محتاجة تتعمل: تصوير شقة، نشر إعلان، مكالمة مالك. كل مهمة ليها اسم واحد، فمفيش اتنين بيعملوا نفس الشغل.', 'A task is something that needs doing: photograph a flat, publish an advert, call an owner. Each task has one name on it, so two people never do the same work.',
      ['خد مهمة من اللي تناسب شغلك. اسمك بيتكتب عليها ومحدش غيرك ياخدها.', 'خلّصها، وبعدين دوس «خلصت» واكتب عملت إيه.', 'مش هتلحق؟ رجّعها، عشان حد تاني ياخدها.'],
      ['Take a task that fits your work. Your name goes on it and nobody else can take it.', 'Do it, press "Done", and write what you did.', 'No time for it? Put it back so somebody else can take it.']],
    clients: ['كل حد اتصل أو كتب من الموقع ليه كارت هنا. العمود هو وصل لفين.', 'Everybody who called or wrote has a card here. The column is how far they have got.',
      ['دوس على الكارت تفتح العميل: كلّمه، واكتب قال إيه، وحدد هتكلمه تاني إمتى.', 'لما يتقدّم، امسك الكارت واسحبه للعمود اللي بعده.', 'جوه الكارت هتلاقي «وحدات تناسبه»: ابعتهاله على واتساب بضغطة.'],
      ['Press a card to open the client: contact them, write what they said, and say when you will contact them next.', 'When they move on, hold the card and drag it to the next column.', 'Inside the card, "Units that fit" lists what to offer: send it on WhatsApp in one press.']],
    calendar: ['كل المواعيد في مكان واحد: مقابلات، معاينات، ومكالمات.', 'Every appointment in one place: meetings, viewings and calls.',
      ['دوس على أي يوم واكتب المعاد.', 'اكتب رقم العميل، وابعتله المعاد على واتساب من نفس الصفحة.', 'هتشوف هنا لو فتحه وأكّد، أو عايز معاد تاني.'],
      ['Press any day and write the appointment.', 'Add the client\'s number and send it to them on WhatsApp from the same page.', 'You will see here if they opened it, confirmed, or want another time.']],
    deals: ['كل بيعة أو إيجار بتتكتب هنا، وبتتقسم على كل اللي اشتغلوا عليها، مش على آخر واحد.', 'Every sale or let is written here and shared between everybody who worked on it, not only the last person.',
      ['قفلت صفقة؟ دوس «سجّل صفقة». الأسامي بتتقترح لوحدها من اللي اتسجّل قبل كده.', 'كل واحد اسمه مكتوب يأكد شغله، أو يقول فيه حاجة غلط.', 'المالك يوافق على التقسيم، ونصيبك يظهر ليك إنت بس.'],
      ['Closed a deal? Press "Write a deal". The names are proposed from what was recorded along the way.', 'Each person named confirms their part, or says something is wrong.', 'The owner approves the split, and your share shows to you alone.'],
      ['مرة واحدة: دوس «النسب» وحدد عمولتكم ونصيب الفريق.', 'افتح أي صفقة مستنية، راجع مين عمل إيه، غيّر لو محتاج، ووافق.', 'لما العمولة توصل سجّلها، وبعدها دوس «سلّمته» قدام كل اسم.'],
      ['Once: press "Percentages" and set what you charge and the team\'s part.', 'Open a waiting deal, check who did what, change it if needed, and approve.', 'Record the commission as it arrives, then press "Handed over" next to each name.']],
    inventory: ['كل وحدات الشركة في مكان واحد، ببيانات المالك.', 'Every unit the company has, with the owner\'s details.',
      ['دوّر بالكود أو بالفلاتر، ودوس على الوحدة تفتحها.', 'من جوه الوحدة: عدّلها، شوف مين معاه المفتاح، وابعت تقرير للمالك.', '«وحدة جديدة» بتتحفظ مسودة. العملاء مش بيشوفوها غير لما تتنشر.'],
      ['Search by code or with the filters, and press a unit to open it.', 'Inside it: change it, see who has the key, and send its owner a report.', 'A new unit is saved as a draft. Customers see it only once it is published.']],
    requests: ['ملاك ملوا بيانات وحداتهم على الموقع وعايزين دارك تعرضها.', 'Owners who filled in their unit on the site and want Darak to list it.',
      ['كلّم المالك الأول واتأكد من البيانات.', 'اقبل أو ارفض. المالك بيشوف ردك في صفحته.', 'لو قبلت، ضيف الوحدة من «المخزون».'],
      ['Call the owner first and check the details.', 'Accept or decline. The owner sees your answer on their page.', 'If you accept, add the unit from "Inventory".']],
    spread: ['من هنا إعلانك يروح لأي موقع تاني، وتعرف نازل فين وإيه اللي لازم يتشال.', 'From here your advert goes to any other site, and you see where it is and what must come down.',
      ['ابدأ بـ«محتاجة إيدك»: دوس «جهّزهالي» وانسخ البيانات والصور.', 'نزّلتها؟ دوس «نزّلتها هناك» والصق اللينك.', '«لازم تتشال»: وحدة اتباعت أو اتسحبت ولسه إعلانها هناك.'],
      ['Start with "Need your hand": press "Lay it out for me", then copy the details and the photos.', 'Put it up? Press "I put it there" and paste the link.', '"Must come down": the unit is sold or withdrawn, and its advert is still there.'],
      ['دوس «انشر وحدات»، اختارهم، واختار كل موقع عادي ولا مميّز.', 'كل موقع بيشتغل بالإيد لحد ما الشركة توافق. ساعتها دوس «اربط / عدّل» قدامه.', '«لازم تتشال» أهم حاجة: مشتري بيتصل على حاجة اتباعت.'],
      ['Press "Publish units", choose them, and choose plain or special for each site.', 'Every site works by hand until the company agrees. Then press "Link / change" beside it.', '"Must come down" matters most: a buyer is ringing about something that is sold.']],
    units: ['كل إعلان عليه درجة من 100. الدرجة القليلة يعني مشترين أقل بيشوفوه.', 'Every advert has a mark out of 100. A low mark means fewer buyers see it.',
      ['ابدأ من فوق: ده أضعف إعلان.', 'اقرا ناقصه إيه: صور، وصف، أو سعر.', 'افتحه في المخزون وصلّحه، والدرجة بتزيد لوحدها.'],
      ['Start at the top: that is the weakest advert.', 'Read what it lacks: photos, words or a price.', 'Open it in the inventory and fix it; the mark goes up by itself.']],
    team: ['مين في الفريق، ومين مسؤول عن إيه، ومين موجود دلوقتي.', 'Who is in the team, who is responsible for what, and who is here now.',
      ['دوّر على اللي شغله يخص سؤالك.', 'النقطة الخضرا يعني فاتح نسخة الفريق دلوقتي.'],
      ['Find the person whose job covers your question.', 'A green dot means they have the team version open now.'],
      ['دوس على أي حد تعدّل بياناته أو شغله.', '«ضيف حد» للموظف الجديد. «شيله من الفريق» لما حد يمشي، وشغله يتنقل لغيره.', 'اللي حد طلب يغيّر شغله بيظهر فوق ومستني موافقتك.'],
      ['Press anybody to change their details or their job.', '"Add somebody" for a new employee. "Remove from the team" when one leaves, and their work moves to someone else.', 'Anyone asking to change their job shows at the top, waiting for your yes.']],
    call: ['اتكلم صوت وصورة مع الفريق أو مع عميل، من غير ما حد ينزّل برنامج.', 'Talk face to face with the team or a client, with nothing to install.',
      ['اختار: مع الفريق، ولا مع عميل. العميل بيجيله لينك على واتساب.', '«سجّل» بتطلب موافقة كل اللي في المكالمة الأول، وبعدين تبدأ.', 'التسجيل بيتحفظ على جهازك إنت، ومش بيترفع على أي حتة.'],
      ['Choose: with the team, or with a client. A client gets a link on WhatsApp.', '"Record" asks everybody in the call first, then starts.', 'The recording is kept on your own device and is not uploaded anywhere.']],
    notices: ['هنا الإدارة بتكتب الحاجة اللي لازم الفريق كله يعرفها: اجتماع، إجازة، سعر اتغيّر.', 'Where management writes what the whole team must know: a meeting, a holiday, a price change.',
      ['اقرا التنبيه ودوس «قريتها».', 'بيفضل ظاهر على الرئيسية لحد ما تدوس، والإدارة بتشوف مين لسه مقراش.'],
      ['Read the notice and press "I have read it".', 'It stays on your Home until you do, and management sees who has not.']],
    tools: ['حاجات تستخدمها وإنت بتكلّم العميل. مفيش حاجة بتتسجل هنا.', 'Things to use while you talk to a client. Nothing is recorded here.',
      ['احسب القسط أو قارن السعر قدام العميل.', 'انسخ رسالة جاهزة، وكمّل الفراغات __ قبل ما تبعت.'],
      ['Work out an instalment or compare a price while the client waits.', 'Copy a ready message and fill in the blanks __ before you send it.']],
    me: ['اللي إنت خلّصته يوم بيوم. بيتكتب لوحده.', 'What you finished, day by day. It writes itself.',
      ['مش محتاج تملا حاجة: كل شغل بتسجّله في الموقع بينزل هنا.', 'فيه حاجة ناقصة؟ يبقى متسجّلتش في مكانها. سجّلها هناك وهتظهر.'],
      ['There is nothing to fill in: whatever you record on the site shows here.', 'Something missing? Then it was not recorded in its place. Record it there and it appears.']],
    owner: ['الصفحة دي ليك إنت بس: المكتب ماشي إزاي، ومين عمل إيه.', 'Only you see this page: how the office is doing, and who did what.',
      ['ابدأ بـ«محتاج منك»: دي الحاجات الواقفة.', 'من «الأيام» و«السجل» تشوف كل واحد عمل إيه وإمتى.', 'من «الناس» تدّي أو تشيل صلاحية.'],
      ['Start with what needs you: those are the things standing still.', '"Days" and "Log" show what each person did and when.', '"People" is where you give or take back a permission.']],
    numbers: ['أرقام الإعلانات والموقع. الصفحة دي ظاهرة ليك إنت بس.', 'Advert and site numbers. Only you see this page.',
      ['ابدأ بـ«فلوس بتضيع»: كل سطر هناك يتظبط النهارده.', 'بعدها شوف الأسبوع ماشي إزاي مقارنة باللي قبله.'],
      ['Start with "Money going out for nothing": every line there can be fixed today.', 'Then see how the week compares with the one before.']]
  };

  /* Static Arabic with data-en, exactly like the HTML pages, so i18n.js
     swaps it without this file having to listen. */
  function span(a, e) { return '<span data-en="' + esc2(e) + '">' + a + '</span>'; }
  function esc2(s) { return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;'); }
  function link(i, cls) {
    return '<a class="' + cls + '" href="' + hrefOf(i[0]) + '" data-tgo="' + i[0] + '"><i data-icon="' + i[1] + '"></i>' + span(i[2], i[3]) +
      '<b class="tn" data-dcount="' + i[0] + '" hidden></b></a>';
  }
  function shell() {
    const host = $('#tshell');
    if (!host) return;
    const groups = MENU.map(function (g, n) {
      return '<div class="tnav__g"' + (n === 3 ? ' data-boss hidden' : '') + '><h2 data-en="' + esc2(g[1]) + '">' + g[0] + '</h2>' +
        g[2].map(function (i) { return link(i, 'tnav__i'); }).join('') + '</div>';
    }).join('');
    const call = PAGE === 'desk'
      ? '<button class="btn btn--sm ttop__call" type="button" id="ws-new"><i data-icon="plus"></i>' + span('عميل جديد', 'New client') + '</button>'
      : '<a class="btn btn--sm ttop__call" href="staff.html#newclient"><i data-icon="plus"></i>' + span('عميل جديد', 'New client') + '</a>';
    host.innerHTML =
      '<aside class="tside" aria-label="قائمة الفريق" data-en-aria-label="Team menu">' +
        '<a class="tbrand" href="staff.html#today"><img src="assets/img/logo-mark.webp" alt="دارك" width="44" height="47"><span><b data-en="Darak">دارك</b><small data-en="Team version">نسخة الفريق</small></span></a>' +
        '<nav class="tnav">' + groups + '</nav>' +
        '<div class="tside__foot">' +
          '<a class="tswitch" href="index.html"><i data-icon="eye"></i>' + span('افتح نسخة العميل', 'Open the customer version') + '</a>' +
          '<div class="tme"><span class="face" data-tface>؟</span><div><b data-tname></b><small data-trole></small></div>' +
          '<button type="button" class="tme__out" data-tout><i data-icon="logout"></i><span class="sr-only" data-en="Sign out">خروج</span></button></div>' +
        '</div>' +
      '</aside>' +
      '<header class="ttop">' +
        '<a class="ttop__logo" href="staff.html#today"><img src="assets/img/logo-mark.webp" alt="دارك" width="34" height="36"></a>' +
        '<h1 class="ttop__t" data-ttitle></h1>' +
        '<button class="tfind" type="button" data-palette><i data-icon="search"></i>' + span('عميل، وحدة، أو صفحة', 'A client, a unit or a page') + '<kbd>Ctrl K</kbd></button>' +
        call +
        '<a class="tbell" href="staff.html#notices"><i data-icon="bell"></i><b class="tn" data-dcount="notices" hidden></b><span class="sr-only" data-en="Team notices">تنبيهات الفريق</span></a>' +
        '<div class="langswitch" role="group" aria-label="' + (ar() ? 'اللغة' : 'Language') + '"><button type="button" data-lang-btn="ar" aria-pressed="true">عربي</button><button type="button" data-lang-btn="en" aria-pressed="false">EN</button></div>' +
        '<a class="ttop__cust" href="index.html"><i data-icon="eye"></i>' + span('نسخة العميل', 'Customer version') + '</a>' +
      '</header>' +
      '<div class="tlive" id="tlive" role="status" hidden></div>' +
      '<nav class="tbar" aria-label="الأقسام">' +
        link(ITEM.today, 'tbar__i') + link(ITEM.calendar, 'tbar__i') +
        '<button type="button" class="tbar__i tbar__plus" data-tplus aria-expanded="false"><i data-icon="plus"></i>' + span('جديد', 'New') + '</button>' +
        link(ITEM.clients, 'tbar__i') +
        '<button type="button" class="tbar__i" data-tmore aria-expanded="false"><i data-icon="menu"></i>' + span('المزيد', 'More') + '</button>' +
      '</nav>' +
      '<div class="tsheet" id="tsheet" hidden></div>';
  }

  /* ------------------------------------------------------------- the sheet */
  function sheet(what) {
    const box = $('#tsheet');
    const same = !box.hidden && box.dataset.what === what;
    closeSheet();
    if (same) return;
    box.dataset.what = what;
    if (what === 'plus') {
      box.innerHTML = '<div class="tsheet__in" role="dialog" aria-modal="true" aria-label="' + esc(T('جديد', 'New')) + '"><h2>' + esc(T('هتسجّل إيه؟', 'What are you adding?')) + '</h2>' + quick('tsheet__q') + '</div>';
    } else {
      const skip = { today: 1, calendar: 1, clients: 1 };
      box.innerHTML = '<div class="tsheet__in" role="dialog" aria-modal="true" aria-label="' + esc(T('المزيد', 'More')) + '">' +
        MENU.map(function (g, n) {
          const list = g[2].filter(function (i) { return !skip[i[0]] && (i[0] !== 'deals' || dealsOn() || boss()) && (i[0] !== 'plan' || planOn() || boss()) && (i[0] !== 'spread' || spreadOn() || boss()); });
          if (!list.length || (n === 3 && !boss())) return '';
          return '<h2>' + esc(T(g[0], g[1])) + '</h2><div class="tsheet__g">' + list.map(function (i) {
            const c = $('.tnav [data-dcount="' + i[0] + '"]');
            return '<a class="tsheet__i" href="' + hrefOf(i[0]) + '" data-tgo="' + i[0] + '">' + icon(i[1]) + '<span>' + esc(T(i[2], i[3])) + '</span>' + (c && !c.hidden ? '<b class="tn">' + esc(c.textContent) + '</b>' : '') + '</a>';
          }).join('') + '</div>';
        }).join('') +
        '<div class="tsheet__foot"><a class="tswitch" href="index.html">' + icon('eye') + '<span>' + esc(T('افتح نسخة العميل', 'Open the customer version')) + '</span></a>' +
        '<button type="button" class="tswitch" data-tout>' + icon('logout') + '<span>' + esc(T('خروج', 'Sign out')) + '</span></button></div></div>';
    }
    box.hidden = false;
    document.body.classList.add('ws-locked');
    const b = $(what === 'plus' ? '[data-tplus]' : '[data-tmore]');
    if (b) b.setAttribute('aria-expanded', 'true');
    const f = $('a, button', box);
    if (f) f.focus();
  }
  function closeSheet() {
    const box = $('#tsheet');
    if (!box || box.hidden) return;
    box.hidden = true;
    document.body.classList.remove('ws-locked');
    $$('[data-tplus], [data-tmore]').forEach(function (b) { b.setAttribute('aria-expanded', 'false'); });
  }
  /* The things that get written down all day. */
  function quick(cls) {
    return '<div class="' + cls + '">' + [
      ['client', 'user', 'عميل جديد', 'New client', 'حد اتصل أو جه المكتب', 'Someone called or walked in'],
      ['event', 'calendar', 'معاد جديد', 'New appointment', 'مقابلة، معاينة، أو مكالمة', 'A meeting, a viewing or a call'],
      ['unit', 'building', 'وحدة جديدة', 'New unit', 'مالك عايز يبيع أو يأجر', 'An owner wants to sell or rent'],
      ['deal', 'handshake', 'صفقة اتقفلت', 'A closed deal', 'بيع أو إيجار تم', 'A sale or a let is agreed'],
      ['job', 'checkcircle', 'مهمة جديدة', 'New task', 'حاجة محتاجة تتعمل', 'Something that needs doing'],
      ['video', 'video', 'مكالمة فيديو', 'Video call', 'مع الفريق أو مع عميل', 'With the team or a client'],
      ['notice', 'bell', 'تنبيه للفريق', 'Tell the team', 'وتشوف مين قراه', 'And see who has read it']
    ].filter(function (q) { return q[0] === 'notice' ? S.notices && S.notices.may : q[0] === 'deal' ? dealsOn() : true; }).map(function (q) {
      return '<button type="button" data-tq="' + q[0] + '">' + icon(q[1]) + '<b>' + esc(T(q[2], q[3])) + '</b><small>' + esc(T(q[4], q[5])) + '</small></button>';
    }).join('') + '</div>';
  }
  function doQuick(k) {
    closeSheet();
    if (k === 'unit') { location.href = 'inventory.html#new'; if (PAGE === 'inventory') location.hash = '#new'; return; }
    if (k === 'video') { location.href = 'call.html'; return; }
    if (PAGE !== 'desk') { location.href = 'staff.html#new' + k; return; }
    if (k === 'client') { const b = $('#ws-new'); if (b) b.click(); return; }
    if (k === 'event') { DARAK_CAL.form({}); return; }
    if (k === 'deal') { DARAK_DEALS.form({}); return; }
    if (k === 'job') {
      go('jobs');
      /* Coming from another page the list is still loading: wait for its button. */
      let n = 0;
      const t = setInterval(function () { const b = $('[data-jadd]'); if (b) { clearInterval(t); if (!$('[data-jnew]')) b.click(); } else if (++n > 50) clearInterval(t); }, 120);
      return;
    }
    go('notices'); S.writing = true; drawNotices();
    const t = $('#t-notices [name="title"]'); if (t) t.focus();
  }

  /* --------------------------------------------------------- which section */
  function title(k) {
    const i = ITEM[k] || ITEM.today;
    const h = $('[data-ttitle]');
    if (h) h.textContent = T(i[2], i[3]);
    document.title = T(i[2], i[3]) + (ar() ? ' | فريق دارك' : ' | Darak team');
    $$('[data-tgo]').forEach(function (a) {
      if (a.dataset.tgo === k) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }
  function show(k) {
    if (BOSSY[k] && !boss()) k = 'today';
    if (!isDesk(k) || !$('[data-dtabpane="' + k + '"]')) k = 'today';
    const changed = S.tab !== k;
    S.tab = k;
    $$('.dtabpane').forEach(function (p) { p.hidden = p.dataset.dtabpane !== k; });
    title(k);
    help(k);
    if (k === 'notices') drawNotices();
    if (k === 'tools') drawTools();
    (S.hooks[k] || []).forEach(function (f) { f(); });
    if (changed) window.scrollTo(0, 0);
    DARAK.hydrateIcons();
  }
  function help(k) {
    let p = $('#t-help');
    const h = HELP[k];
    if (!p) {                                   // inventory, owner and call: their own files
      const main = $('main .container') || $('main');
      if (!main) return;
      p = document.createElement('div'); p.id = 't-help'; p.className = 'thelp'; main.insertBefore(p, main.firstChild);
    }
    p.hidden = !h || !signedIn() || (k === 'owner' && !boss());
    if (!h) return;
    const key = k + I18N.lang + boss() + dealsOn();
    if (p.dataset.key === key) return;
    p.dataset.key = key;
    let steps = boss() && h[4] ? T(h[4], h[5]) : T(h[2], h[3]);
    /* The key log and the owner's report arrive with supabase/0018. */
    if (k === 'inventory' && !dealsOn()) steps = [steps[0], T('من جوه الوحدة: عدّلها، شوف مين ممكن ياخدها، واطبع ورقتها.', 'Inside it: change it, see who might want it, and print its sheet.'), steps[2]];
    p.innerHTML = '<p>' + esc(T(h[0], h[1])) + '</p><details><summary>' + esc(T('إزاي؟', 'How?')) + '</summary><ol>' + steps.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol></details>';
  }
  /** Open a section from code. On another page this is a real navigation. */
  function go(k) {
    closeSheet();
    if (PAGE !== 'desk' || !isDesk(k)) { location.href = hrefOf(k); return; }
    if (location.hash === '#' + k) { show(k); return; }
    location.hash = '#' + k;         // hashchange shows it, and Back works
    show(k);
  }
  function fromHash() {
    closeSheet();
    const h = (location.hash || '').slice(1);
    if (/^lead=/.test(h)) return show('clients');
    if (/^job=/.test(h)) return show('jobs');
    if (/^event=\d+$/.test(h)) {
      show('calendar');
      history.replaceState(null, '', location.pathname + location.search + '#calendar');
      setTimeout(function () { if (window.DARAK_CAL) DARAK_CAL.show(h.slice(6)); }, 60);
      return;
    }
    /* a deal, straight from the unit or the client it is about */
    const nd = /^newdeal(?:=(\d*)(?:\/(\d+))?)?$/.exec(h);
    if (nd) {
      show('deals');
      history.replaceState(null, '', location.pathname + location.search + '#deals');
      setTimeout(function () { DARAK_DEALS.form({ unit: nd[1] || '', client: nd[2] || '' }); }, 60);
      return;
    }
    const mk = /^new(client|event|job|notice)$/.exec(h);
    if (mk) {
      show(mk[1] === 'event' ? 'calendar' : 'today');
      history.replaceState(null, '', location.pathname + location.search + '#' + S.tab);
      setTimeout(function () { doQuick(mk[1]); }, 400);
      return;
    }
    show(h || 'today');
  }
  function onShow(k, f) { (S.hooks[k] = S.hooks[k] || []).push(f); }

  /* The number beside a menu item. Kept for the other team pages, which do
     not load the clients or the jobs themselves. */
  function count(k, n) {
    n = Number(n) || 0;
    $$('[data-dcount="' + k + '"]').forEach(function (el) { el.textContent = n || ''; el.hidden = !n; });
    try {
      const all = JSON.parse(sessionStorage.getItem('darak.counts') || '{}');
      all[k] = n; sessionStorage.setItem('darak.counts', JSON.stringify(all));
    } catch (e) { }
  }

  /* ------------------------------------------------------------- who I am */
  const ROLE = { owner: ['صاحب المكتب', 'Owner'], manager: ['مدير', 'Manager'], lead: ['قائد فريق', 'Team lead'], agent: ['مستشار', 'Consultant'] };
  function me() { return S.me || (A && A.who && A.who()) || null; }
  /* The owner. Nobody else: not a manager, not somebody who may see everybody. */
  function boss() { const w = me(); return !!(w && w.role === 'owner'); }
  /* Whose calendar and clients may be looked at: that one can be given. */
  function sees() { return boss() || !!(S.me && S.me.may && S.me.may.see_all); }
  function drawMe() {
    const w = me();
    const name = w ? nm(w) : '';
    $$('[data-tname]').forEach(function (e) { e.textContent = name; });
    $$('[data-tface]').forEach(function (e) { e.textContent = name.trim().charAt(0) || '؟'; });
    $$('[data-trole]').forEach(function (e) { const r = w && ROLE[w.role]; e.textContent = r ? T(r[0], r[1]) : ''; });
    $$('[data-boss]').forEach(function (e) { e.hidden = !boss(); });
    dealsMenu();
  }
  function signedIn() { return !!(A && A.role && A.role() === A.STAFF); }
  function state() {
    const inn = signedIn();
    document.body.classList.toggle('team--out', !inn);
    if (!inn) {
      const h = $('[data-ttitle]'); if (h) h.textContent = T('نسخة الفريق', 'Team version');
      S.me = null; S.asked = false;
      return;
    }
    drawMe();
    if (PAGE === 'desk') fromHash(); else { title(PAGE); help(PAGE); }
    try { const all = JSON.parse(sessionStorage.getItem('darak.counts') || '{}'); Object.keys(all).forEach(function (k) { count(k, all[k]); }); } catch (e) { }
    if (S.asked || !(C && C.atDesk && C.atDesk())) return;
    S.asked = true;
    C.deskMe().then(function (r) { if (r && r.ok) { S.me = r; drawMe(); if (S.tab === 'tools') drawTools(); if (BOSSY[S.tab] && !boss()) show('today'); if (window.DARAK_CAL) DARAK_CAL.draw(); } });
    loadNotices();
    pulse();
  }

  /* ---------------------------------------------------------- the minute

     Once a minute while somebody is looking at the page: who is calling,
     which appointment is close, what a client answered. It is also what
     tells the team page who has the site open right now.                */
  function pulse() {
    if (!signedIn() || !C || !C.deskPulse || !C.atDesk()) return Promise.resolve();
    S.pulsed = Date.now();
    return C.deskPulse().then(function (r) {
      if (!r || !r.ok) return;
      const had = dealsOn();
      S.pulse = r;
      if ('deals' in r) { try { localStorage.setItem('darak.deals.on', '1'); } catch (e) { } count('deals', r.deals); }
      const hadPlan = S.planOn; S.planOn = planOn();
      if ('plan' in r) {
        try { localStorage.setItem('darak.plan.on', '1'); } catch (e) { }
        S.planOn = true; count('plan', r.plan);
        if (S.tab === 'today' && window.DARAK_PLAN && (S.planN !== r.plan || !hadPlan)) DARAK_PLAN.home();
        S.planN = r.plan;
      }
      const hadSpread = S.spreadOn; S.spreadOn = spreadOn();
      if ('spread' in r) { try { localStorage.setItem('darak.spread.on', '1'); } catch (e) { } S.spreadOn = true; count('spread', r.spread); }
      if (had !== dealsOn() || hadPlan !== S.planOn || hadSpread !== S.spreadOn) dealsMenu();
      count('team', r.asks);
      count('calendar', r.events.filter(function (e) { return new Date(e.at) > Date.now() - 36e5 && new Date(e.at) < Date.now() + 12 * 36e5; }).length);
      if (window.DARAK_CAL) DARAK_CAL.home(r.events);
      live();
    });
  }
  /* The deals page needs supabase/0018. Until the database has it nobody is
     sent to a page that cannot work; the owner alone sees it, and why. */
  function dealsOn() { try { return !!(S.pulse && 'deals' in S.pulse) || localStorage.getItem('darak.deals.on') === '1'; } catch (e) { return !!(S.pulse && 'deals' in S.pulse); } }
  /* The same for the month's plan and supabase/0019. */
  function planOn() { try { return !!(S.pulse && 'plan' in S.pulse) || localStorage.getItem('darak.plan.on') === '1'; } catch (e) { return !!(S.pulse && 'plan' in S.pulse); } }
  /* The same for publishing elsewhere and supabase/0020. */
  function spreadOn() { try { return !!(S.pulse && 'spread' in S.pulse) || localStorage.getItem('darak.spread.on') === '1'; } catch (e) { return !!(S.pulse && 'spread' in S.pulse); } }
  function dealsMenu() {
    $$('[data-tgo="spread"]').forEach(function (a) { a.hidden = !spreadOn() && !boss(); });
    $$('[data-tgo="plan"]').forEach(function (a) { a.hidden = !planOn() && !boss(); });
    $$('[data-tgo="deals"]').forEach(function (a) { a.hidden = !dealsOn() && !boss(); });
    const q = $('#t-quick'); if (q) q.innerHTML = quick('tq');
  }
  function shut() { try { return JSON.parse(localStorage.getItem('darak.live.shut') || '[]'); } catch (e) { return []; } }
  function clock(t) { return new Date(t).toLocaleTimeString(ar() ? 'ar-EG-u-nu-latn' : 'en-GB', { timeZone: 'Africa/Cairo', hour: 'numeric', minute: '2-digit' }); }
  function live() {
    const host = $('#tlive'), P = S.pulse;
    if (!host || !P) return;
    const off = shut(), L = [], now = Date.now(), mine = (me() || {}).person;
    P.calls.forEach(function (c) {
      const inside = c.in || [];
      if (!inside.length || (PAGE === 'call' && inside.some(function (p) { return p.person === mine; }))) return;
      L.push(['c' + c.id, 'video', T('مكالمة فيديو شغالة دلوقتي', 'A video call is on now') + (c.title ? ': ' + c.title : ''), T('جواها ', 'In it: ') + inside.map(nm).join(T('، ', ', ')), 'call.html#c=' + c.id, T('ادخل', 'Join')]);
    });
    if (P.deals && !boss()) L.push(['d' + P.deals + new Date().toDateString(), 'handshake', T('صفقة مكتوب فيها اسمك', 'A deal has your name on it'), T('راجع اللي مكتوب إنك عملته وأكّده', 'Check what it says you did, and confirm'), 'staff.html#deals', T('افتحها', 'Open')]);
    P.events.forEach(function (e) {
      const at = new Date(e.at).getTime(), min = Math.round((at - now) / 6e4);
      if (!e.seen_at && e.by && e.by.person !== mine) L.push(['n' + e.id, 'calendar', T('معاد جديد ليك من ', 'A new appointment for you from ') + nm(e.by) + ': ' + e.title, when(e.at), 'staff.html#event=' + e.id, T('افتحه', 'Open')]);
      else if (e.timed && min <= 60 && min > -15) L.push(['s' + e.id + e.at, 'clock', e.title, min > 0 ? T('كمان ', 'In ') + min + T(' دقيقة، الساعة ', ' minutes, at ') + clock(e.at) : T('معاده دلوقتي', 'It is now'), 'staff.html#event=' + e.id, T('افتحه', 'Open')]);
      if (e.timed && min <= 30 && min > 0) buzz(e, min);
    });
    P.said.forEach(function (x) {
      L.push(['a' + x.id + x.said_at, x.answer === 'yes' ? 'checkcircle' : 'clock', (x.name || T('العميل', 'The client')) + (x.answer === 'yes' ? T(' أكّد المعاد', ' confirmed') : T(' عايز معاد تاني', ' wants another time')) + (x.note ? ': ' + x.note : ''), x.title + ' · ' + when(x.at), 'staff.html#event=' + x.id, T('افتحه', 'Open')]);
    });
    const list = L.filter(function (x) { return off.indexOf(x[0]) < 0; }).slice(0, 3);
    host.hidden = !list.length;
    const html = list.map(function (x) {
      return '<div class="tlive__i">' + icon(x[1]) + '<div><b>' + esc(x[2]) + '</b><small>' + esc(x[3]) + '</small></div><a class="ibtn ibtn--go" href="' + esc(x[4]) + '" data-lshut="' + (x[0].charAt(0) === 'c' ? '' : esc(x[0])) + '">' + esc(x[5]) + '</a>' +
        '<button type="button" class="tlive__x" data-lclose="' + esc(x[0]) + '" aria-label="' + esc(T('شيل التنبيه', 'Dismiss')) + '">' + icon('close') + '</button></div>';
    }).join('');
    if (host.dataset.was !== html) { host.dataset.was = html; host.innerHTML = html; }
  }
  function hideLive(k) {
    if (!k) return;
    const off = shut().concat(k).slice(-60);
    try { localStorage.setItem('darak.live.shut', JSON.stringify(off)); } catch (e) { }
    live();
  }
  /* A notification from the browser itself, if this person allowed it.
     The page has to be open somewhere; the phone's own alarm does not. */
  function buzz(e, min) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const k = 'darak.buzz.' + e.id + '.' + e.at;
    try { if (localStorage.getItem(k)) return; localStorage.setItem(k, '1'); } catch (x) { return; }
    try {
      const n = new Notification(T('معاد كمان ', 'Appointment in ') + min + T(' دقيقة', ' minutes'), { body: e.title + (e.who_name ? '\n' + e.who_name : ''), icon: 'assets/img/favicon.png', tag: 'darak-' + e.id });
      n.onclick = function () { window.focus(); location.href = 'staff.html#event=' + e.id; n.close(); };
    } catch (x) { /* phones refuse this; the strip on the page is still there */ }
  }

  /* ------------------------------------------------------- find everything */
  let pal = null, hits = [], at = 0;
  function openPal() {
    closeSheet();
    if (pal) { closePal(); return; }
    pal = document.createElement('div');
    pal.className = 'tpal';
    pal.innerHTML = '<div class="tpal__in" role="dialog" aria-modal="true" aria-label="' + esc(T('بحث', 'Search')) + '">' +
      '<label class="tpal__q">' + icon('search') + '<input type="search" autocomplete="off" spellcheck="false" placeholder="' + esc(T('اسم عميل، رقم موبايل، كود وحدة، أو صفحة', 'A name, a phone number, a unit code or a page')) + '" aria-label="' + esc(T('بحث', 'Search')) + '"></label>' +
      '<ul class="tpal__l" role="listbox"></ul></div>';
    document.body.appendChild(pal);
    document.body.classList.add('ws-locked');
    const q = $('input', pal);
    q.addEventListener('input', function () { at = 0; drawPal(q.value); });
    q.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        at = (at + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % (hits.length || 1);
        $$('.tpal__l a', pal).forEach(function (a, i) { a.setAttribute('aria-selected', String(i === at)); if (i === at) a.scrollIntoView({ block: 'nearest' }); });
      }
      if (e.key === 'Enter' && hits[at]) { e.preventDefault(); pick(hits[at]); }
    });
    pal.addEventListener('click', function (e) {
      if (e.target === pal) { closePal(); return; }
      const a = e.target.closest('[data-hit]');
      if (a) { e.preventDefault(); pick(hits[Number(a.dataset.hit)]); }
    });
    drawPal('');
    q.focus();
    if (!S.leads && C && C.atDesk()) {
      const crm = window.DARAK_CRM;
      if (crm && crm._s && crm._s.loaded) S.leads = crm._s.rows;
      else C.deskLeads('all', 500).then(function (r) { S.leads = (r && r.rows) || []; if (pal) drawPal(q.value); });
    }
  }
  function closePal() { if (pal) { pal.remove(); pal = null; document.body.classList.remove('ws-locked'); } }
  function find(raw) {
    const q = latin(raw).trim().toLowerCase();
    const out = [];
    MENU.forEach(function (g, n) {
      if (n === 3 && !boss()) return;
      g[2].forEach(function (i) { if (!q || i[2].indexOf(raw.trim()) >= 0 || i[3].toLowerCase().indexOf(q) >= 0) out.push({ t: 'page', k: i[0], ic: i[1], a: T(i[2], i[3]), b: T('صفحة', 'Page') }); });
    });
    if (!q) return out;
    const dig = q.replace(/\D/g, ''), crm = window.DARAK_CRM;
    const leads = (crm && crm._s && crm._s.loaded ? crm._s.rows : S.leads) || [];
    const cl = leads.filter(function (r) {
      return String(r.name || '').toLowerCase().indexOf(q) >= 0 || (dig.length > 3 && String(r.phone || '').replace(/\D/g, '').indexOf(dig.replace(/^0+/, '')) >= 0);
    }).slice(0, 6).map(function (r) { return { t: 'lead', k: r.id, ic: 'user', a: r.name || T('من غير اسم', 'No name'), b: [T('عميل', 'Client'), r.assigned_to || T('من غير صاحب', 'unclaimed')].join(' · ') }; });
    const units = DARAK.data() && DARAK.data().properties || [];
    const words = q.split(/\s+/);
    const un = units.filter(function (p) {
      if (dig && String(p.code).indexOf(dig) === 0) return true;
      if (dig && !/[^\d\s]/.test(q)) return false;
      const hay = ((p.title_ar || '') + ' ' + (p.title_en || '') + ' ' + (p.agent || '') + ' ' + DARAK_PEOPLE.agent(p.agent) + ' ' + DARAK.arabicOf(p.title_ar || '')).toLowerCase();
      return words.every(function (w) { return hay.indexOf(w) >= 0; });
    }).slice(0, 7).map(function (p) { return { t: 'unit', k: p.code, ic: 'building', a: DARAK.unitTitle(p), b: '#' + p.code + (p.agent ? ' · ' + DARAK_PEOPLE.agent(p.agent) : '') }; });
    return cl.concat(un, out);
  }
  function drawPal(v) {
    hits = find(v);
    $('.tpal__l', pal).innerHTML = hits.length ? hits.map(function (h, i) {
      return '<li role="presentation"><a role="option" href="#" data-hit="' + i + '" aria-selected="' + (i === at) + '">' + icon(h.ic) + '<b>' + esc(h.a) + '</b><small>' + esc(h.b) + '</small></a></li>';
    }).join('') : '<li class="tpal__no">' + esc(T('مفيش حاجة بالاسم ده. جرّب جزء من الاسم أو آخر أرقام الموبايل.', 'Nothing by that name. Try part of the name or the last digits of the phone.')) + '</li>';
  }
  function pick(h) {
    closePal();
    if (h.t === 'page') { go(h.k); return; }
    if (h.t === 'unit') { location.href = 'inventory.html#unit=' + h.k; return; }
    if (PAGE === 'desk' && window.DARAK_CRM) { go('clients'); DARAK_CRM.open(h.k); return; }
    location.href = 'staff.html#lead=' + h.k;
  }

  /* --------------------------------------------------------------- notices */
  function loadNotices() {
    if (!C || !C.deskNotices) return;
    C.deskNotices().then(function (r) {
      if (!r || !r.ok) return;
      S.notices = r;
      count('notices', r.rows.filter(function (n) { return !n.read; }).length);
      if (S.tab === 'notices' && !S.writing) drawNotices();
      drawBanner();
      const q = $('#t-quick'); if (q) { q.innerHTML = quick('tq'); }
    });
  }
  function when(t) { return new Date(t).toLocaleString(ar() ? 'ar-EG-u-nu-latn' : 'en-GB', { timeZone: 'Africa/Cairo', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }); }
  function noticeCard(n) {
    const N = S.notices;
    return '<article class="panel tnote' + (n.read ? '' : ' is-new') + '"><header><b>' + (n.pinned ? icon('pin') : '') + esc(n.title) + '</b><small>' + esc(nm(n.by) + ' · ' + when(n.at)) + '</small></header>' +
      (n.body ? '<p>' + esc(n.body).replace(/\n/g, '<br>') + '</p>' : '') +
      '<footer>' + (n.read ? '' : '<button type="button" class="ibtn ibtn--go" data-nread="' + n.id + '">' + icon('check') + '<span>' + esc(T('قريتها', 'I have read it')) + '</span></button>') +
      (N.may ? '<details><summary>' + esc(T('قراها ', 'Read by ') + n.readers + T(' من ', ' of ') + Math.max(0, N.team - 1)) + '</summary><p>' + esc(n.missing && n.missing.length ? T('لسه مقراهاش: ', 'Not yet: ') + n.missing.map(nm).join(T('، ', ', ')) : T('الكل قراها', 'Everybody has read it')) + '</p></details>' +
        '<button type="button" class="linkish" data-ndrop="' + n.id + '">' + esc(T('شيلها', 'Take it down')) + '</button>' : '') + '</footer></article>';
  }
  /* "I do not know what to write here": so here is what offices write. */
  const NOTE = [
    ['اجتماع', 'Meeting', 'اجتماع الفريق يوم __ الساعة __', 'Team meeting on __ at __', 'المكان: \nهنتكلم في: \nاللي مش هيقدر ييجي يبلّغ قبلها.', 'Where: \nAbout: \nIf you cannot come, say so before.'],
    ['إجازة', 'Holiday', 'المكتب إجازة يوم __', 'The office is closed on __', 'هنرجع يوم: \nمين هيرد على العملاء في الإجازة: ', 'We are back on: \nWho answers clients meanwhile: '],
    ['سعر اتغيّر', 'Price change', 'سعر الوحدة __ اتغيّر', 'The price of unit __ has changed', 'السعر الجديد: \nلو معاك عميل عليها بلّغه بالسعر الجديد.', 'The new price: \nIf you have a client on it, tell them.'],
    ['وحدة راحت', 'A unit has gone', 'الوحدة __ مش متاحة خلاص', 'Unit __ is no longer available', 'محدش يعرضها تاني. لو معاك عميل عليها رشّحله بديل.', 'Do not offer it any more. If you have a client on it, suggest another.'],
    ['مفتاح', 'A key', 'مفتاح الوحدة __ مع __', 'The key of unit __ is with __', 'لو محتاجه: ', 'If you need it: '],
    ['تعليمات جديدة', 'New instructions', 'من النهارده: __', 'From today: __', '', '']
  ];
  function drawNotices() {
    const host = $('#t-notices'), N = S.notices;
    if (!host) return;
    if (!N) { host.innerHTML = '<div class="skel"><span></span><span></span></div>'; return; }
    host.innerHTML = (N.may ? (S.writing
      ? '<form class="panel tnew" data-nform><p class="panel__note">' + esc(T('اختار موضوع وكمّل الفراغات، أو اكتب من عندك.', 'Pick a subject and fill in the blanks, or write your own.')) + '</p><div class="chips2 chips2--tight">' + NOTE.map(function (x, i) { return '<button type="button" class="chip2" data-ntpl="' + i + '">' + esc(T(x[0], x[1])) + '</button>'; }).join('') + '</div>' +
        '<label class="field"><span>' + esc(T('العنوان', 'Title')) + '</span><input class="input" name="title" required minlength="3" maxlength="140"></label>' +
        '<label class="field"><span>' + esc(T('التفاصيل (اختياري)', 'Details (optional)')) + '</span><textarea class="input" name="body" rows="4" maxlength="4000"></textarea></label>' +
        '<label class="check"><input type="checkbox" name="pinned"><span>' + esc(T('ثبّتها فوق', 'Keep it at the top')) + '</span></label>' +
        '<div class="ws-bar"><button class="btn btn--sm" type="submit">' + esc(T('ابعتها للفريق', 'Send to the team')) + '</button><button class="btn btn--sm btn--ghost" type="button" data-ncancel>' + esc(T('إلغاء', 'Cancel')) + '</button></div></form>'
      : '<div class="ws-bar"><button type="button" class="btn btn--sm" data-nnew>' + icon('plus') + '<span>' + esc(T('اكتب تنبيه للفريق', 'Write to the team')) + '</span></button></div>') : '') +
      (N.rows.length ? N.rows.map(noticeCard).join('') : '<p class="wsempty">' + icon('bell') + esc(N.may ? T('مفيش تنبيهات. مثال: «اجتماع الفريق السبت الساعة 11» أو «سعر الوحدة 1234 نزل».', 'No notices. For example: "Team meeting Saturday at 11" or "The price of unit 1234 is down".') : T('مفيش تنبيهات من الإدارة دلوقتي.', 'No notices from management right now.')) + '</p>');
  }
  /* On Home: only what this person has not read yet. */
  function drawBanner() {
    const host = $('#t-banner');
    if (!host || !S.notices) return;
    const n = S.notices.rows.filter(function (x) { return !x.read; });
    host.hidden = !n.length;
    host.innerHTML = n.slice(0, 2).map(noticeCard).join('');
  }

  /* ----------------------------------------------------------------- tools */
  const MSG = [
    ['أول رد على عميل', 'First reply to a client', 'أهلاً بحضرتك، مع حضرتك {me} من دارك للتسويق العقاري بمدينتي. وصلني طلب حضرتك. حضرتك بتدوّر على سكن ولا استثمار؟ وإيه الميزانية والمساحة المناسبين؟ وأنا أبعت لحضرتك أنسب اختيارات متاحة دلوقتي.',
      'Hello, this is {me} from Darak Real Estate in Madinaty. I have your request. Is it to live in or to invest? What budget and size suit you? I will send the best options available now.'],
    ['تأكيد معاينة', 'Confirm a viewing', 'أهلاً بحضرتك، بأكّد على معاينة بكرة إن شاء الله الساعة __ في __. هستنى حضرتك عند __. لو المعاد محتاج يتغيّر بلّغني.',
      'Hello, confirming tomorrow\'s viewing at __ in __. I will meet you at __. If the time needs to change, let me know.'],
    ['بعد المعاينة', 'After a viewing', 'شكراً لوقت حضرتك النهارده. إيه رأي حضرتك في الوحدة؟ أكتر حاجة عجبتك وأكتر حاجة وقفتك، عشان لو مش مناسبة أرشّح لحضرتك أقرب منها.',
      'Thank you for your time today. What did you think of the unit? Tell me what you liked most and what held you back, so I can suggest something closer if it is not right.'],
    ['اسأل المالك: لسه متاحة؟', 'Ask the owner: still available?', 'أهلاً بحضرتك، مع حضرتك {me} من دارك. بأكّد على وحدة حضرتك في __: لسه متاحة؟ والسعر زي ما هو __ ولا فيه تعديل؟',
      'Hello, this is {me} from Darak. Checking on your unit in __: is it still available? Is the price still __, or has it changed?'],
    ['مراجعة السعر مع المالك', 'Review the price with the owner', 'أهلاً بحضرتك، وحدة حضرتك معروضة بقالها فترة. الوحدات المشابهة في نفس المرحلة معروضة دلوقتي حوالين __. تحب نعدّل السعر عشان تتباع أسرع، ولا نسيبه زي ما هو؟',
      'Hello, your unit has been listed for a while. Similar units in the same phase are asking around __. Would you like to adjust the price to sell faster, or leave it as it is?'],
    ['عميل ساكت من فترة', 'A client gone quiet', 'أهلاً بحضرتك، لسه بتدوّر على وحدة في مدينتي؟ نزل عندنا اختيارات جديدة قريبة من طلب حضرتك. لو لقيت خلاص، ألف مبروك وبلّغني أقفل الطلب.',
      'Hello, are you still looking in Madinaty? We have new options close to what you asked for. If you have found one, congratulations, and tell me so I can close the request.']
  ];
  const LISTS = [
    ['قبل ما تاخد وحدة من مالك', 'Before taking a unit from an owner', [['الكود والعمارة والدور', 'Unit, building and floor number'], ['المساحة من العقد، مش بالتقريب', 'The area from the contract, not a guess'], ['السعر النهائي ولا فيه تفاوض', 'Final price, or is there room'], ['متشطبة ولا نص تشطيب، ومفروشة ولا لأ', 'Finishing level, furnished or not'], ['لو تقسيط: المدفوع والقسط والمتبقي', 'If on instalments: paid, instalment, remaining'], ['المفتاح مع مين ومواعيد المعاينة', 'Who has the key, and when it can be seen'], ['صور من كل أوضة والفيو بالنهار', 'Photos of every room and the view, by day']]],
    ['قبل المعاينة', 'Before a viewing', [['كلّم المالك وأكّد إنها متاحة', 'Call the owner: still available'], ['أكّد المعاد مع العميل', 'Confirm the time with the client'], ['المفتاح معاك', 'You have the key'], ['جهّز وحدتين بديل قريبين', 'Have two close alternatives ready'], ['روح قبل العميل بربع ساعة: نور وتهوية', 'Arrive 15 minutes early: lights and air']]],
    ['قبل أي توقيع', 'Before anybody signs', [['عقد الملكية أو التخصيص باسم البايع', 'Ownership or allocation contract in the seller\'s name'], ['بطاقة البايع أو توكيل ساري', 'Seller\'s ID, or a valid power of attorney'], ['إيصالات المدفوع للشركة المالكة', 'Receipts of what was paid to the developer'], ['مفيش متأخرات صيانة أو مرافق', 'No unpaid maintenance or utilities'], ['مسؤول العقود راجع الورق', 'The contracts person has checked the papers']]]
  ];
  function drawTools() {
    const host = $('#t-tools');
    if (!host || (host.dataset.lang === I18N.lang && host.dataset.boss === String(boss()))) return;
    host.dataset.lang = I18N.lang; host.dataset.boss = String(boss());
    const me = nm(S.me || (A.who && A.who()) || {}).split(' ')[0] || T('زميلك', 'your consultant');
    const D = DARAK.data();
    host.innerHTML =
      '<section class="panel"><header class="panel__h"><h2>' + esc(T('السعر ده مناسب؟', 'Is this price right?')) + '</h2></header>' +
        '<p class="panel__note">' + esc(T('إمتى؟ مالك طلب سعر، أو عميل سأل «ده غالي؟». اكتب المساحة والسعر، والموقع يقارن بالوحدات المعروضة عندنا.', 'When? An owner names a price, or a client asks "is that a lot?". Type the area and the price; it is compared with what we have listed.')) + '</p>' +
        '<form class="tcalc" data-fair><label class="field"><span>' + esc(T('النوع', 'Type')) + '</span><select class="input" name="type">' + D.types.map(function (t) { return '<option value="' + esc(t.id) + '"' + (t.id === 'apartment' ? ' selected' : '') + '>' + esc(DARAK.typeLabel(t.id)) + '</option>'; }).join('') + '</select></label>' +
        '<label class="field"><span>' + esc(T('الغرض', 'Purpose')) + '</span><select class="input" name="purpose">' + D.purposes.map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(I18N.pick(p)) + '</option>'; }).join('') + '</select></label>' +
        '<label class="field"><span>' + esc(T('المساحة (م²)', 'Area (m²)')) + '</span><input class="input" name="area" inputmode="numeric"></label>' +
        '<label class="field"><span>' + esc(T('السعر المطلوب (جنيه)', 'Asking price (EGP)')) + '</span><input class="input" name="price" inputmode="numeric"></label></form><p class="tcalc__o" data-fairout></p></section>' +
      '<section class="panel"><header class="panel__h"><h2>' + esc(T('حاسبة القسط', 'Instalment calculator')) + '</h2></header><p class="panel__note">' + esc(T('إمتى؟ عميل سأل «القسط هيبقى كام؟». الحساب من غير فوايد.', 'When? A client asks "what would I pay a month?". Worked out without interest.')) + '</p>' +
        '<form class="tcalc" data-inst><label class="field"><span>' + esc(T('السعر الكلي', 'Total price')) + '</span><input class="input" name="total" inputmode="numeric"></label>' +
        '<label class="field"><span>' + esc(T('المقدم %', 'Down payment %')) + '</span><input class="input" name="down" inputmode="numeric" value="10"></label>' +
        '<label class="field"><span>' + esc(T('عدد السنين', 'Years')) + '</span><input class="input" name="years" inputmode="numeric" value="7"></label></form><p class="tcalc__o" data-instout></p></section>' +
      '<section class="panel tools__msg"><header class="panel__h"><h2>' + esc(T('رسايل جاهزة', 'Ready messages')) + '</h2></header><p class="panel__note">' + esc(T('إمتى؟ قبل ما تبعت لعميل أو مالك على واتساب. دوس على العنوان تقراها، انسخها، وكمّل الفراغات __', 'When? Before you message a client or an owner. Press the title to read it, copy it, fill in the blanks __')) + '</p>' +
        MSG.map(function (m, i) { return '<details class="tmsg"><summary><b>' + esc(T(m[0], m[1])) + '</b><button type="button" class="ibtn" data-copy="' + i + '">' + icon('copy') + '<span>' + esc(T('انسخ', 'Copy')) + '</span></button></summary><p>' + esc(T(m[2], m[3]).replace('{me}', me)) + '</p></details>'; }).join('') + '</section>' +
      '<section class="panel tools__lists"><header class="panel__h"><h2>' + esc(T('راجع قبل ما تنزل', 'Check before you go')) + '</h2></header><p class="panel__note">' + esc(T('إمتى؟ قبل المعاينة أو التوقيع، عشان متنساش حاجة. العلامات ليك إنت بس ومش بتتحفظ.', 'When? Before a viewing or a signature, so nothing is forgotten. The ticks are only for you and are not kept.')) + '</p>' + LISTS.map(function (l) {
        return '<details class="tmsg"><summary><b>' + esc(T(l[0], l[1])) + '</b></summary><ul>' + l[2].map(function (x) { return '<li><label class="check"><input type="checkbox"><span>' + esc(T(x[0], x[1])) + '</span></label></li>'; }).join('') + '</ul></details>';
      }).join('') + '</section>' +
      (boss() ? '<section class="panel"><header class="panel__h"><h2>' + esc(T('افحص الموقع', 'Check the site')) + '</h2></header><p class="panel__note">' + esc(T('كل صفحة باللغتين على الموبايل والكمبيوتر، وكل الفلاتر.', 'Every page in both languages on phone and laptop, and every filter.')) + '</p><div class="ws-bar"><a class="btn btn--sm btn--ghost" href="tests/site-check.html">' + esc(T('الموقع كله', 'The whole site')) + '</a><a class="btn btn--sm btn--ghost" href="tests/filter-check.html">' + esc(T('الفلاتر', 'The filters')) + '</a></div></section>' : '');
  }
  function num(v) { return Number(latin(v).replace(/[^\d.]/g, '')) || 0; }
  function money(n) { return I18N.num(Math.round(n)) + T(' جنيه', ' EGP'); }
  function calc(form) {
    const v = function (n) { return form.elements[n].value; };
    if (form.hasAttribute('data-inst')) {
      const total = num(v('total')), down = Math.min(100, num(v('down'))), y = num(v('years')), out = $('[data-instout]');
      out.textContent = total && y ? T('مقدم ', 'Down ') + money(total * down / 100) + T(' · قسط شهري ', ' · monthly ') + money(total * (1 - down / 100) / (y * 12)) + T(' · ربع سنوي ', ' · quarterly ') + money(total * (1 - down / 100) / (y * 4)) : '';
      return;
    }
    const area = num(v('area')), price = num(v('price')), out = $('[data-fairout]');
    const same = DARAK.data().properties.filter(function (p) { return p.type === v('type') && p.purpose === v('purpose') && p.area && DARAK.effectivePrice(p) && (!area || Math.abs(p.area - area) <= area * 0.25); })
      .map(function (p) { return DARAK.effectivePrice(p) / p.area; }).sort(function (a, b) { return a - b; });
    if (!area) { out.textContent = ''; return; }
    if (same.length < 5) { out.textContent = T('عندنا ', 'Only ') + same.length + T(' وحدات مشابهة بس، قليل عشان نقارن.', ' similar units listed, too few to compare.'); return; }
    const mid = same[Math.floor(same.length / 2)];
    const base = T('سعر المتر المعتاد عندنا ', 'Usual price per metre here ') + money(mid) + T(' (من ', ' (from ') + same.length + T(' وحدة مشابهة). يعني حوالي ', ' similar units). That is about ') + money(mid * area) + '. ';
    const d = price ? Math.round((price / area / mid - 1) * 100) : 0;
    out.textContent = base + (!price ? '' : Math.abs(d) <= 5 ? T('السعر المطلوب في المتوسط.', 'The asking price is average.') : d > 0 ? T('المطلوب أعلى من المعتاد بـ ', 'The asking price is above usual by ') + d + '%.' : T('المطلوب أقل من المعتاد بـ ', 'The asking price is below usual by ') + (-d) + '%.');
  }

  /* ---------------------------------------------------------------- wiring */
  function wire() {
    document.addEventListener('click', function (e) {
      const t = e.target;
      const m = t.closest('[data-tgo]');
      if (m && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
        if (PAGE === 'desk' && isDesk(m.dataset.tgo)) { e.preventDefault(); go(m.dataset.tgo); } else closeSheet();
        return;
      }
      if (t.closest('[data-palette]')) { openPal(); return; }
      if (t.closest('[data-tplus]')) { sheet('plus'); return; }
      if (t.closest('[data-tmore]')) { sheet('more'); return; }
      if (t.id === 'tsheet') { closeSheet(); return; }
      if (t.closest('[data-tout]')) { A.signOut(); location.href = 'staff.html'; return; }
      const q = t.closest('[data-tq]'); if (q) { doQuick(q.dataset.tq); return; }
      const lc = t.closest('[data-lclose]'); if (lc) { hideLive(lc.dataset.lclose); return; }
      const ls = t.closest('[data-lshut]'); if (ls) { hideLive(ls.dataset.lshut); }
      const nt = t.closest('[data-ntpl]'); if (nt) { const f = nt.closest('form'), x = NOTE[Number(nt.dataset.ntpl)]; f.elements.title.value = T(x[2], x[3]); f.elements.body.value = T(x[4], x[5]); f.elements.title.focus(); return; }
      if (t.closest('[data-nnew]')) { S.writing = true; drawNotices(); $('#t-notices [name="title"]').focus(); return; }
      if (t.closest('[data-ncancel]')) { S.writing = false; drawNotices(); return; }
      const r = t.closest('[data-nread]'); if (r) { r.disabled = true; C.deskNoticeDo('read', { id: Number(r.dataset.nread) }).then(function (x) { if (!x.ok) { r.disabled = false; DARAK.toast(T('مفيش نت. جرّب تاني.', 'No connection. Try again.')); } loadNotices(); }); return; }
      const dr = t.closest('[data-ndrop]'); if (dr) { if (window.confirm(T('تشيل التنبيه ده من عند الكل؟', 'Take this notice down for everybody?'))) C.deskNoticeDo('drop', { id: Number(dr.dataset.ndrop) }).then(loadNotices); return; }
      const cp = t.closest('[data-copy]');
      if (cp) {
        e.preventDefault();
        const txt = $('p', cp.closest('details')).textContent;
        const ok = function () { DARAK.toast(T('اتنسخت', 'Copied')); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(ok, function () { cp.closest('details').open = true; DARAK.toast(T('علّم على النص وانسخه', 'Select the text and copy it')); });
        else { cp.closest('details').open = true; }
      }
    });
    document.addEventListener('submit', function (e) {
      if (e.target.matches('[data-fair], [data-inst]')) { e.preventDefault(); return; }
      if (!e.target.matches('[data-nform]')) return;
      e.preventDefault();
      const f = e.target, b = $('[type=submit]', f);
      b.disabled = true;
      C.deskNoticeDo('add', { title: f.title.value || f.elements.title.value, body: f.elements.body.value, pinned: f.elements.pinned.checked }).then(function (r) {
        if (!r.ok) { b.disabled = false; DARAK.toast(r.why === 'title' ? T('اكتب عنوان واضح', 'Write a clear title') : T('مبعتتش. جرّب تاني.', 'Not sent. Try again.')); return; }
        S.writing = false; DARAK.toast(T('وصلت للفريق', 'Sent to the team')); drawNotices(); loadNotices();
      });
    });
    document.addEventListener('input', function (e) { const f = e.target.closest('[data-fair], [data-inst]'); if (f) calc(f); });
    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === 'k' && signedIn()) { e.preventDefault(); openPal(); return; }
      if (e.key === 'Escape') { if (pal) { e.stopPropagation(); closePal(); } else closeSheet(); }
    }, true);
    if (PAGE === 'desk') window.addEventListener('hashchange', fromHash);
    document.addEventListener('darak:lang', function () {
      closeSheet(); closePal(); state(); drawBanner(); live();
      const q = $('#t-quick'); if (q) q.innerHTML = quick('tq');
    });
    document.addEventListener('darak:account', state);
    setInterval(function () { if (!document.hidden && signedIn() && S.asked) loadNotices(); }, 180000);
    /* Hidden: nobody is looking, so say nothing to the database, but still
       check the list already here, because that is when a reminder matters. */
    setInterval(function () { if (!signedIn() || !S.asked) return; if (document.hidden) live(); else pulse(); }, 60000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden && S.asked && Date.now() - S.pulsed > 30000) pulse(); });
  }

  shell();
  wire();
  if (!signedIn()) document.body.classList.add('team--out');
  /* After ui.js has booted and set the language. */
  document.addEventListener('DOMContentLoaded', function () {
    state();
    const q = $('#t-quick'); if (q) q.innerHTML = quick('tq');
  });

  return { on: true, page: PAGE, go: go, count: count, onShow: onShow, state: state, tab: function () { return S.tab; }, me: function () { return S.me; }, boss: boss, sees: sees, pulse: pulse, fresh: dealsOn,
           cal: function () { if (window.DARAK_CAL) DARAK_CAL.draw(); } };
})();
