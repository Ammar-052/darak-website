/* ==========================================================================
   THE DESK, DRAWN

   desk.js does the arithmetic and returns plain objects. This draws them.
   Split so the numbers can be read, argued with and checked without
   wading through markup — and so a mistake in a sentence can never be a
   mistake in a figure.

   The order of the page is the order of urgency, not the order the code
   was written in:

     1. Money going out for nothing      act today
     2. The week so far                  the shape of things
     3. Who did what                     the scoreboard Ammar asked for
     4. Is each upgrade earning its keep per paid advert
     5. Adverts written badly            a queue to work through

   Every count opens the listings behind it. A number nobody can check is
   a number nobody acts on.
   ========================================================================== */
(function () {
  'use strict';

  const $ = (s, r) => (r || document).querySelector(s);
  const DESK = () => window.DARAK_DESK;
  const ar = () => I18N.lang === 'ar';
  const t = (a, e) => (ar() ? a : e);
  const esc = s => DARAK.esc(s);
  const n = v => I18N.num(v);
  /* "Nothing is wrong" is an answer too. This went missing in a cleanup while
     three panels still used it, so the reward for good adverts was a crash. */
  const allWell = s => '<p class="wsempty">' + DARAK.icon('checkcircle') + esc(s) + '</p>';

  /* A listing, small, with the one number this panel is about -- and the
     way to act on it. Every row in an alert panel needs the same next
     step, "go and change this listing", so the link to the editor is on
     the row rather than somewhere the reader has to go and find. An
     alert you cannot act on from where you read it is a nag. */
  function chip(p, extra) {
    return '<div class="dchip">' +
      '<a class="dchip__go" href="' + DARAK.propertyUrl(p) + '">' +
        '<b>' + esc(DARAK.unitTitle(p)) + '</b>' +
        '<span class="dchip__meta u-small u-muted">' +
          I18N.t('code') + ' ' + p.code +
          (p.agent ? ' · ' + esc(DARAK_PEOPLE.agent(p.agent)) : '') +
          (extra ? ' · ' + extra : '') +
        '</span>' +
      '</a>' +
      '<a class="btn btn--sm btn--ghost dchip__fix" href="inventory.html#unit=' +
        encodeURIComponent(p.code) + '">' + esc(t('عدّلها', 'Fix')) + '</a>' +
    '</div>';
  }

  /* The listings behind a count, shut until you want them, so five alerts
     do not become five walls of flats. */
  function drawer(tone, title, items, line) {
    if (!items.length) return '';
    return '<details class="dpanel dpanel--' + tone + '">' +
      '<summary><b>' + n(items.length) + '</b> ' + esc(title) + '</summary>' +
      '<div class="dpanel__body">' +
        items.slice(0, 40).map(line).join('') +
        (items.length > 40
          ? '<p class="u-small u-muted">' +
            t('و' + n(items.length - 40) + ' غيرها.',
              'and ' + n(items.length - 40) + ' more.') + '</p>'
          : '') +
      '</div></details>';
  }

  /* ----------------------- THE CHECKLIST TABLE -------------------------
     Every check gets a row, ALWAYS, including the ones that come back
     zero. Hiding a clean check saves a line and costs the only thing this
     panel is for: knowing it was looked at.

     A heading with nothing under it cannot be read. Is it clean? Still
     loading? Broken? Ammar should not have to guess which, and a person
     who has to guess stops trusting the page -- at which point every
     other number on it is wasted work too. A row saying 0 is an answer.
     Blank space is not.

     The same reason the count column never goes blank: "—" with a reason
     beside it when something genuinely cannot be computed, never an empty
     cell and never a 0 standing in for "we do not know".
  ------------------------------------------------------------------- */
  function checklist(checks) {
    const head = [t('اللي اتشاف', 'What was checked'),
                  t('كام', 'How many'),
                  t('الحال', 'Where it stands')];

    const rows = checks.map(function (c) {
      const off  = c.off === true;                 // cannot be computed
      const many = off ? null : c.items.length;
      const tone = off ? 'na' : (many ? c.tone : 'good');
      const say  = off ? esc(t(c.offAr, c.offEn))
                 : many ? esc(t('محتاجة تتعمل', 'needs doing'))
                        : esc(t('سليم', 'clear'));
      return '<tr class="dcheck--' + tone + '">' +
        '<th scope="row">' + esc(t(c.ar, c.en)) +
          '<span class="dcheck__why u-small u-muted">' +
            esc(t(c.whyAr, c.whyEn)) + '</span></th>' +
        '<td class="dcheck__n">' + (off ? '—' : n(many)) + '</td>' +
        '<td><span class="qpip qpip--' + tone + '">' + say + '</span></td>' +
      '</tr>';
    }).join('');

    return '<div class="dtable-wrap"><table class="dtable dcheck">' +
      '<thead><tr>' + head.map(h => '<th scope="col">' + esc(h) + '</th>').join('') +
      '</tr></thead><tbody>' + rows + '</tbody></table></div>';
  }

  /* ======================================================================
     1. MONEY GOING OUT FOR NOTHING
  ====================================================================== */
  function renderMoney() {
    const m  = DESK().money();
    const D  = DARAK.data();
    const on = DESK().VIEWS.on();

    const checks = [
      {
        tone: 'bad', items: m.wasted,
        ar: 'مدفوع عليها إعلان وهي مش معروضة',
        en: 'Paid for, and not actually for sale',
        whyAr: 'بتكلّف مرتين: الترقية، والمشتري اللي بيتصل على شقة اتباعت',
        whyEn: 'Costs twice — the upgrade, and the buyer who rings about a flat that has gone',
        line: p => chip(p, esc(DARAK.label(D.statuses, DARAK.statusOf(p))) +
                           ' · ' + esc(DARAK.label(D.tiers, DARAK.tierNow(p))))
      },
      {
        tone: 'bad', items: m.stillListed,
        ar: 'مقفولة من غير تاريخ قفل',
        en: 'Closed, but with no closing date',
        whyAr: 'من غير تاريخ مش بتظهر في حساب الأسبوع ولا الشهر',
        whyEn: 'With no date they vanish from every weekly and monthly figure',
        line: p => chip(p, '')
      },
      {
        tone: 'warn', items: m.noEnd,
        ar: 'إعلان مدفوع من غير تاريخ نهاية',
        en: 'Paid adverts with no end date',
        whyAr: 'محدش عارف الترقية دي بتقف إمتى، ولا بندفع عليها لحد إمتى',
        whyEn: 'Nobody knows when these stop running, or stop costing',
        line: p => chip(p, esc(DARAK.label(D.tiers, DARAK.tierNow(p))))
      },
      {
        tone: 'warn', items: m.soon,
        ar: 'إعلان مدفوع هيخلص خلال ٣ أيام',
        en: 'Paid adverts lapsing within three days',
        whyAr: 'جدّدها أو سيبها تقف — بس بقرار، مش بالغفلة',
        whyEn: 'Renew or let it lapse — but decide, rather than find out later',
        line: function (p) {
          const left = DARAK.tierDaysLeft(p);
          return chip(p, left === 0
            ? t('آخر يوم النهارده', 'last day is today')
            : t('باقي ' + n(left) + ' يوم', n(left) + ' days left'));
        }
      },
      {
        tone: 'warn', items: m.quiet, off: !on,
        ar: 'مدفوع بقاله أسبوع والمشاهدات أقل من ١٠',
        en: 'Paid a week or more, still under 10 views',
        whyAr: 'إعلان مدفوع محدش بيفتحه يبقى فلوس بتتحرق',
        whyEn: 'A paid advert nobody opens is money burning',
        offAr: 'العدّاد مش شغال', offEn: 'counter not running',
        line: p => chip(p, n((DESK().VIEWS.get(p.code) || {}).total) +
                           t(' مشاهدة', ' views'))
      }
    ];

    let out = checklist(checks);

    /* The listings sit under the table, in the same order as its rows, so
       the eye goes count -> list without hunting. */
    checks.forEach(function (c) {
      if (c.off) return;
      out += drawer(c.tone, t(c.ar, c.en), c.items, c.line);
    });

    out += '<p class="u-small u-muted">' + esc(
      m.paidNow.length
        ? t(n(m.paidNow.length) + ' إعلان مدفوع شغال دلوقتي.',
            n(m.paidNow.length) + ' paid adverts are running right now.')
        : t('مفيش إعلانات مدفوعة شغالة دلوقتي.',
            'No paid adverts are running at the moment.')) + '</p>';
    return out;
  }

  /* ======================================================================
     2. THE WEEK SO FAR
  ====================================================================== */
  function tile(big, small, tone) {
    return '<div class="stat' + (tone ? ' stat--' + tone : '') + '">' +
      '<b>' + big + '</b><span>' + esc(small) + '</span></div>';
  }

  function renderPulse() {
    const u = DESK().pulse();
    return '' +
      tile(n(u.addedToday), t('إعلان النهارده', 'put up today')) +
      tile(n(u.addedWeek),  t('الأسبوع ده', 'this week')) +
      tile(n(u.addedMonth), t('الشهر ده', 'this month')) +
      tile(n(u.soldWeek),   t('اتباعت الأسبوع ده', 'closed this week'), u.soldWeek ? 'good' : '') +
      tile(n(u.soldMonth),  t('اتباعت الشهر ده', 'closed this month')) +
      tile(n(u.paidNow),    t('إعلان مدفوع شغال', 'paid adverts running')) +
      tile(n(u.premiumNow), t('منهم بريميوم', 'of them Premium')) +
      tile(n(u.live),       t('وحدة معروضة', 'units for sale'));
  }

  /* ======================================================================
     3. WHO DID WHAT

     A table, because this is the one thing on the page people compare
     across rows, and bars cannot be compared across eight columns.
  ====================================================================== */
  /* --------------------------- THE ROLL --------------------------------

     This was a ten-column table: fourteen people by ten numbers is a
     hundred and forty figures with no hierarchy, and the eye has nowhere
     to land. Nobody reads it, which makes it worse than nothing, because
     it looks like the question was answered.

     So: a ranked list. One line per person, the name big, the volume as
     a bar you compare by length instead of by arithmetic, and the three
     facts that cost or make money -- paid, premium, closed -- as tags.

     What it is ranked BY is a button, not a decision made here. "Who is
     best" is not a thing this file knows: an agent with forty old
     listings and an agent who closed three deals this month are both
     good at different things, and picking one as THE order would be
     this code quietly making Ammar's management decisions for him. He
     picks the column; the ranking follows.

     The full table is still underneath, shut. Nothing was taken away --
     it stopped being the first thing on the screen.
  --------------------------------------------------------------------- */
  const ROLL_SORTS = [
    { key: 'total',     ar: 'الإجمالي',    en: 'Total' },
    { key: 'month',     ar: 'الشهر ده',    en: 'This month' },
    { key: 'soldMonth', ar: 'اتباعوا',     en: 'Closed' },
    { key: 'paid',      ar: 'مدفوعة شغالة', en: 'Paid live' },
    { key: 'quality',   ar: 'جودة الإعلان', en: 'Advert quality' }
  ];
  let rollSort = 'total';

  function renderRoll(rows) {
    const spec = ROLL_SORTS.find(s => s.key === rollSort) || ROLL_SORTS[0];
    const sorted = rows.slice().sort(function (a, b) {
      const d = (b[spec.key] || 0) - (a[spec.key] || 0);
      /* Ties broken by total, then by name, so the order never shuffles
         between two draws of the same numbers. */
      return d || (b.total - a.total) || String(a.name).localeCompare(String(b.name));
    });
    const top = sorted.reduce((mx, r) => Math.max(mx, r[spec.key] || 0), 0) || 1;

    const buttons = ROLL_SORTS.map(s =>
      '<button type="button" class="chip" data-rollsort="' + s.key + '"' +
      ' aria-pressed="' + (s.key === rollSort) + '">' +
      esc(t(s.ar, s.en)) + '</button>').join('');

    /* This line used to read "today 0 · week 0 · month 28" on every row,
       every day. Two of those three numbers were zero for all fourteen
       people almost all the time, because what they count is listings
       DATED today -- and a listing gets dated the day it is put up, which
       for most people is not most days. Twenty-eight zeros on one screen
       read as an accusation rather than a measurement, and they pushed
       the one figure that means something to the end of the line.

       So: say what is being counted, and print a period only when it has
       something in it. The month is always there because it is the figure
       the ranking uses. */
    function when(r) {
      const bits = [];
      if (r.today) bits.push(n(r.today) + ' ' + esc(t('النهارده', 'today')));
      if (r.week)  bits.push(n(r.week)  + ' ' + esc(t('الأسبوع', 'this week')));
      bits.push(n(r.month) + ' ' + esc(t('الشهر ده', 'this month')));
      return esc(t('إعلانات', 'listings')) + ': ' + bits.join(' · ');
    }

    const list = sorted.map(function (r, i) {
      const g = DESK().grade(r.quality);
      const val = r[spec.key] || 0;
      const tags = [];
      if (r.paid)      tags.push('<span class="dtag dtag--paid">' + n(r.paid) + ' ' + esc(t('مدفوعة', 'paid')) + '</span>');
      if (r.premium)   tags.push('<span class="dtag dtag--prem">' + n(r.premium) + ' ' + esc(t('بريميوم', 'premium')) + '</span>');
      if (r.soldMonth) tags.push('<span class="dtag dtag--sold">' + n(r.soldMonth) + ' ' + esc(t('اتباعوا الشهر ده', 'closed this month')) + '</span>');
      if (!tags.length) tags.push('<span class="dtag dtag--none">' + esc(t('مفيش مدفوع ولا اتباع', 'nothing paid, nothing closed')) + '</span>');

      const face = String(DARAK_PEOPLE.agent(r.name) || '?').trim().charAt(0) || '?';
      return '<li class="droll__row' + (i < 3 ? ' droll__row--top' : '') + '">' +
        '<span class="droll__rank">' + n(i + 1) + '</span>' +
        '<span class="droll__face" aria-hidden="true">' + esc(face) + '</span>' +
        '<span class="droll__who">' +
          '<b>' + esc(DARAK_PEOPLE.agent(r.name)) + '</b>' +
          '<span class="droll__when u-small u-muted">' + when(r) + '</span>' +
        '</span>' +
        '<span class="droll__tags">' + tags.join('') + '</span>' +
        /* Ranked by quality, the figure is already in the pip at the end
           of the row; printing it twice in one line reads as two numbers
           that happen to agree. The bar still earns its place -- it is
           the comparison, which a single number never is. */
        '<span class="droll__vol">' +
          (rollSort === 'quality' ? '' : '<b>' + n(val) + '</b>') +
          '<i class="dbar" style="width:' + Math.round(val / top * 100) + '%"></i>' +
        '</span>' +
        '<span class="qpip qpip--' + g.key + '" title="' +
          esc(t(g.ar, g.en)) + '">' + n(r.quality) + '</span>' +
      '</li>';
    }).join('');

    return '<div class="droll">' +
      '<div class="droll__sort">' +
        '<span class="u-small u-muted">' + esc(t('رتّب حسب', 'Rank by')) + '</span>' +
        buttons +
      '</div>' +
      '<ol class="droll__list">' + list + '</ol>' +
    '</div>';
  }

  function renderTeam() {
    const rows = DESK().team();
    const views = DESK().VIEWS.on();
    const top = rows.reduce((mx, r) => Math.max(mx, r.total), 0) || 1;

    const head = [
      t('الفريق', 'Who'),
      t('النهارده', 'Today'),
      t('الأسبوع', 'Week'),
      t('الشهر', 'Month'),
      t('مدفوع شغال', 'Paid live'),
      t('بريميوم', 'Premium'),
      t('مدفوع الشهر ده', 'Paid this month'),
      t('اتباع الشهر ده', 'Closed this month'),
      t('الإجمالي', 'Total'),
      t('جودة الإعلان', 'Advert quality')
    ];
    if (views) head.splice(9, 0, t('مشاهدات', 'Views'));

    const body = rows.map(function (r) {
      const g = DESK().grade(r.quality);
      const cells = [
        '<th scope="row">' + esc(DARAK_PEOPLE.agent(r.name)) + '</th>',
        '<td>' + n(r.today) + '</td>',
        '<td>' + n(r.week) + '</td>',
        '<td>' + n(r.month) + '</td>',
        '<td>' + n(r.paid) + '</td>',
        '<td>' + n(r.premium) + '</td>',
        '<td>' + n(r.paidMonth) + '</td>',
        '<td>' + n(r.soldMonth) + '</td>',
        '<td class="dbarcell">' + n(r.total) +
          '<i class="dbar" style="width:' + Math.round(r.total / top * 100) + '%"></i></td>',
        '<td><span class="qpip qpip--' + g.key + '">' + n(r.quality) + '</span> ' +
          '<span class="u-small u-muted">' + esc(t(g.ar, g.en)) + '</span></td>'
      ];
      if (views) {
        cells.splice(9, 0, '<td>' + (r.viewsKnown ? n(r.views) : '—') + '</td>');
      }
      return '<tr>' + cells.join('') + '</tr>';
    }).join('');

    return renderRoll(rows) +
      '<details class="dmore">' +
        '<summary>' + esc(t('كل الأرقام في جدول', 'Every number, as a table')) + '</summary>' +
        '<div class="dtable-wrap"><table class="dtable">' +
        '<thead><tr>' + head.map(h => '<th scope="col">' + esc(h) + '</th>').join('') +
        '</tr></thead><tbody>' + body + '</tbody></table></div>' +
      '</details>' +
      '<p class="u-small u-muted">' + esc(t(
        'الأسبوع بيبدأ السبت. «مدفوع شغال» يعني الترقية لسه سارية النهارده، مش اللي خلصت. «اتباع» محسوبة من تاريخ القفل، فلازم تتحط.',
        'The week starts on Saturday. "Paid live" counts upgrades still running today, not ones that have lapsed. "Closed" is counted from the closing date, so it has to be filled in.')) + '</p>';
  }

  /* ======================================================================
     4. IS EACH UPGRADE EARNING ITS KEEP
  ====================================================================== */
  const VERDICT = {
    working: { ar: 'شغّال',        en: 'Working',     tone: 'good' },
    ok:      { ar: 'ماشي',         en: 'Fair',        tone: 'ok'   },
    quiet:   { ar: 'مفيش حد بيبص', en: 'Quiet',       tone: 'bad'  },
    unknown: { ar: 'بدري',         en: 'Too early',   tone: 'na'   }
  };

  /* One head, two callers: with view counts and without. */
  function worthTable(body) {
    return '<div class="dtable-wrap"><table class="dtable">' +
      '<thead><tr>' + [
        t('الوحدة', 'Unit'), t('المستوى', 'Tier'), t('يوم', 'Days'),
        t('مشاهدات', 'Views'), t('في اليوم', 'Per day'),
        t('باقي', 'Left'), t('الحكم', 'Verdict')
      ].map(h => '<th scope="col">' + esc(h) + '</th>').join('') +
      '</tr></thead><tbody>' + body + '</tbody></table></div>';
  }

  function renderWorth() {
    const w = DESK().worth();
    const V = DESK().VIEWS;

    /* No view counter yet. The VERDICT stays unknown -- that part really
       is unknowable and inventing it would have somebody cancel an upgrade
       that was working. But everything else about each paid advert is
       known right now: which unit, which tier, how long it has been
       running, how many days are left. So the table is drawn with those
       filled in and the two view columns honestly empty, rather than
       replaced by a paragraph. A table with a gap in it shows the shape of
       what is missing; a paragraph shows nothing at all. */
    if (!w) {
      const paid = DESK().money().paidNow;
      if (!paid.length) {
        return allWell(t('مفيش إعلانات مدفوعة شغالة دلوقتي.',
                         'No paid adverts are running at the moment.'));
      }
      const body = paid.map(function (p) {
        const left = DARAK.tierDaysLeft(p);
        const days = DESK().daysBetween(DARAK.tierFrom(p), DESK().periods().today);
        return '<tr>' +
          '<th scope="row"><a href="' + DARAK.propertyUrl(p) + '">' +
            esc(DARAK.unitTitle(p)) + '</a></th>' +
          '<td>' + esc(DARAK.label(DARAK.data().tiers, DARAK.tierNow(p))) + '</td>' +
          '<td>' + (days === null ? '—' : n(days)) + '</td>' +
          '<td class="u-muted">—</td>' +
          '<td class="u-muted">—</td>' +
          '<td>' + (left === null
            ? '<span class="u-small u-muted">' + esc(t('بلا تاريخ', 'no date')) + '</span>'
            : n(left)) + '</td>' +
          '<td><span class="qpip qpip--na">' + esc(t('مش معروف', 'not known')) +
            '</span></td>' +
        '</tr>';
      }).join('');

      return '<p class="dnote">' + esc(V.note || t(
          'عدّاد المشاهدات لسه مش شغال، فعمودين المشاهدات فاضيين.',
          'The view counter is not running yet, so the two view columns are empty.')) +
        '</p>' + worthTable(body) +
        '<p class="u-small u-muted">' + esc(t(
          'الباقي كله معروف دلوقتي. المشاهدات هي اللي ناقصة، ومن غيرها مفيش طريقة أمينة نقول بيها إن الإعلان جاب نتيجة ولا لأ — فمكتوب «مش معروف»، مش صفر.',
          'Everything else is known today. Views are what is missing, and without them there is no honest way to say whether an advert worked — so it reads "not known", not zero.')) +
        '</p>';
    }

    if (!w.rows.length) {
      return allWell(t('مفيش إعلانات مدفوعة شغالة دلوقتي.',
                       'No paid adverts are running at the moment.'));
    }

    const base = w.base;
    const rows = w.rows.map(function (r) {
      const v = VERDICT[r.verdict];
      return '<tr>' +
        '<th scope="row"><a href="' + DARAK.propertyUrl(r.p) + '">' +
          esc(DARAK.unitTitle(r.p)) + '</a></th>' +
        '<td>' + esc(DARAK.label(DARAK.data().tiers, DARAK.tierNow(r.p))) + '</td>' +
        '<td>' + (r.days === null ? '—' : n(r.days)) + '</td>' +
        '<td>' + (r.views === null ? '—' : n(r.views)) + '</td>' +
        '<td>' + (r.rate === null ? '—' : r.rate.toFixed(1)) + '</td>' +
        '<td>' + (r.left === null
          ? '<span class="u-small u-muted">' + esc(t('بلا تاريخ', 'no date')) + '</span>'
          : n(r.left)) + '</td>' +
        '<td><span class="qpip qpip--' + v.tone + '">' + esc(t(v.ar, v.en)) + '</span></td>' +
      '</tr>';
    }).join('');

    return worthTable(rows) +
      '<p class="u-small u-muted">' + esc(
        base === null
          ? t('لسه مفيش إعلان عادي بمشاهدات نقارن بيه.',
              'No ordinary advert has enough views yet to compare against.')
          : t('المقارنة مع الإعلان العادي: وسيط ' + base.toFixed(1) +
              ' مشاهدة في اليوم. «شغّال» يعني ضعف ده على الأقل. أقل من ٣ أيام بنقول عليها بدري — مش عدد كافي للحكم.',
              'Measured against an ordinary advert, which gets a median of ' +
              base.toFixed(1) + ' views a day. "Working" means at least double that. ' +
              'Under three days is called too early, because it is not enough to judge on.')) +
      '</p>';
  }

  /* ======================================================================
     5. ADVERTS WRITTEN BADLY
  ====================================================================== */
  /* Ammar: "it says the quality is bad, on what basis?" So the sum is on
     the page, in the order the points are given (desk.js, quality()). */
  const SUM = [
    ['facts', 45, 'البيانات', 'The details', 'المساحة 8، الغرف 7، والحمامات والدور والتشطيب والفيو والاتجاه والفرش كل واحدة 5. ولو مفيش سعر بينقص 10.', 'Area 8, bedrooms 7, and 5 each for bathrooms, floor, finishing, view, direction and furnishing. No price costs 10.', 'المشتري بيفلتر بيها. الناقص بيختفي من بحثه.', 'Buyers filter by these. What is missing drops out of their search.'],
    ['photos', 20, 'الصور', 'The photos', '8 صور أو أكتر = 20. من 5 لـ 7 = 15. 3 أو 4 = 8. أقل من كده = صفر.', '8 or more = 20. 5 to 7 = 15. 3 or 4 = 8. Fewer = 0.', 'أول حاجة بيبص عليها قبل ما يقرا.', 'The first thing they look at, before reading.'],
    ['title', 20, 'العنوان', 'The title', 'من 4 لـ 16 كلمة = 20. أطول = 10. أقصر = 6. علامات مكررة زي !!! بتنقص 5.', '4 to 16 words = 20. Longer = 10. Shorter = 6. Repeated marks like !!! cost 5.', 'مثال كويس: شقة 120 متر، 3 غرف، دور تاني، فيو جاردن، B8.', 'A good one: 120 m\u00b2 flat, 3 bedrooms, second floor, garden view, B8.'],
    ['text', 15, 'الوصف', 'The description', 'نقط قصيرة = 15. أقل من 15 كلمة = 8. فقرة أطول من 80 كلمة = 5. مفيش وصف = صفر.', 'Short points = 15. Under 15 words = 8. A paragraph over 80 words = 5. None = 0.', 'محدش بيقرا بلوك كلام على الموبايل.', 'Nobody reads a block of text on a phone.']
  ];
  let qMine = null, qShow = 12, qOdd = 6, qPay = 5;
  function myAgent() {
    const w = window.DARAK_ACCOUNT && DARAK_ACCOUNT.who && DARAK_ACCOUNT.who();
    const p = w && window.DARAK_PEOPLE && DARAK_PEOPLE.byId(w.person);
    return (p && p.agent) || '';
  }
  function renderQuality() {
    const all = (DARAK.data().properties || []).filter(DARAK.isOpen);
    const me = myAgent().trim().toLowerCase();
    const isMine = p => me && String(p.agent || '').trim().toLowerCase() === me;
    const mineN = all.filter(isMine).length;
    if (qMine === null) qMine = mineN > 0 && !(window.DARAK_TEAM && DARAK_TEAM.boss && DARAK_TEAM.boss());
    const scored = all.filter(p => !qMine || isMine(p)).map(p => ({ p: p, q: DESK().quality(p) }))
                      .sort((a, b) => a.q.score - b.q.score);
    const avg = scored.length
      ? Math.round(scored.reduce((s, r) => s + r.q.score, 0) / scored.length) : 0;
    const band = [['good', 85, 101], ['ok', 65, 85], ['weak', 45, 65], ['bad', 0, 45]].map(b => {
      const g = DESK().grade(b[1]);
      return '<span class="qband"><i class="qpip qpip--' + b[0] + '">' + n(scored.filter(r => r.q.score >= b[1] && r.q.score < b[2]).length) + '</i>' +
        esc(t(g.ar, g.en) + ' (' + (b[0] === 'bad' ? t('أقل من 45', 'under 45') : b[0] === 'good' ? t('85 أو أكتر', '85 or more') : b[1] + '–' + (b[2] - 1)) + ')') + '</span>';
    }).join('');

    const how = '<section class="panel qsum"><header class="panel__h"><h2>' + esc(t('الدرجة دي على أساس إيه؟', 'What is the mark based on?')) + '</h2></header>' +
      '<p class="panel__note">' + esc(t('الموقع بيحسبها لوحده من الإعلان نفسه، من 100. مش رأي حد في الشقة ولا في المسؤول عنها. دي بتقيس الإعلان مكتوب كويس ولا لأ.',
        'The site works it out from the advert itself, out of 100. It is nobody\'s opinion of the flat or of the consultant. It measures whether the advert is written well.')) + '</p><ul>' +
      SUM.map(x => '<li><b class="qsum__n">' + x[1] + '</b><div><b>' + esc(t(x[2], x[3])) + '</b><p>' + esc(t(x[4], x[5])) + '</p><small>' + esc(t(x[6], x[7])) + '</small></div></li>').join('') + '</ul></section>';

    const head = '<div class="ws-bar">' + (mineN ? '<div class="seg"><button type="button" class="seg__b" data-qmine="1" aria-pressed="' + qMine + '">' + esc(t('إعلاناتي ', 'Mine ')) + n(mineN) + '</button><button type="button" class="seg__b" data-qmine="0" aria-pressed="' + !qMine + '">' + esc(t('كل الإعلانات ', 'All ')) + n(all.length) + '</button></div>' : '') +
      '<span class="qavg">' + esc(t('المتوسط ', 'Average ')) + '<b>' + n(avg) + '</b>' + esc(t(' من 100', ' of 100')) + '</span></div><div class="qbands">' + band + '</div>';

    /* Found on 27 December 2026: about fifty live adverts called themselves a villa
       and were filed as a flat, or said B14 and were filed under B12. */
    const odd = window.DARAK_ADVERT ? scored.map(r => ({ p: r.p, c: DARAK_ADVERT.clash(r.p) })).filter(r => r.c.length) : [];
    const nm = (k, v) => k === 'type' ? DARAK.typeLabel(v) : k === 'phase' ? DARAK.label(DARAK.data().phases, v) : n(v) + t(' م²', ' m²');
    /* December 2026: 145 of our own "cash" adverts say in their text that instalments
       are still owed. The site already shows them as what they are (ui.js); here is
       the list, so the record itself is put right. */
    const pay = scored.filter(r => r.p.was === 'sale_cash');
    const payBox = !pay.length ? '' : '<section class="panel qodd"><header class="panel__h"><h2>' + esc(t('مسجّلة كاش، والإعلان بيقول عليها أقساط', 'Recorded as cash, and the advert says instalments are left')) + ' <small>(' + n(pay.length) + ')</small></h2></header>' +
      '<p class="panel__note">' + esc(t('الموقع بيعرضها للعميل صح لوحده. بس صلّح المسجّل: افتح الوحدة، واتأكد من المالك، ودوس "خليها تقسيط".', 'The site already shows them correctly to customers. Put the record right too: open the unit, check with the owner, and press "Make it instalments".')) + '</p><ul class="qodd__l">' +
      pay.slice(0, qPay).map(r => { const i = r.p.installment || {}; return '<li><a href="inventory.html#unit=' + esc(r.p.code) + '"><b>' + esc(DARAK.unitTitle(r.p)) + '</b><small>' + esc((i.is === 'now' ? t('المطلوب دلوقتي ', 'Needed now ') + n(i.down) : i.is === 'ask' ? t('مش واضح السعر شامل الباقي ولا لأ', 'Unclear whether the price includes the rest') : t('الإجمالي ', 'Total ') + n(i.total)) + ' · ' + DARAK_PEOPLE.agent(r.p.agent)) + '</small></a></li>'; }).join('') + '</ul>' +
      (pay.length > qPay ? '<button type="button" class="btn btn--sm btn--ghost" data-qpay>' + esc(t('وريني الباقي (', 'Show the rest (') + (pay.length - qPay) + ')') + '</button>' : '') + '</section>';
    const low40 = scored.filter(r => r.p.was !== 'sale_cash' && DARAK.oddPrice(r.p));
    const lowBox = !low40.length ? '' : '<section class="panel qodd"><header class="panel__h"><h2>' + esc(t('سعرها أقل بكتير من اللي زيها', 'Priced far under units like it')) + ' <small>(' + n(low40.length) + ')</small></h2></header>' +
      '<p class="panel__note">' + esc(t('غالبًا ده المقدّم مكتوب في خانة السعر، أو رقم ناقص. اسأل المالك وصلّحها. لحد ما تتصلّح، الموقع بيقول للعميل إن السعر محتاج تأكيد.', 'Usually a down payment in the price box, or a digit missing. Ask the owner and correct it. Until then the site tells customers the price has to be confirmed.')) + '</p><ul class="qodd__l">' +
      low40.map(r => '<li><a href="inventory.html#unit=' + esc(r.p.code) + '"><b>' + esc(DARAK.unitTitle(r.p)) + '</b><small>' + esc(n(r.p.price) + t(' ج.م · المتر بـ ', ' EGP · per m² ') + n(Math.round(r.p.price / r.p.area)) + ' · ' + DARAK_PEOPLE.agent(r.p.agent)) + '</small></a></li>').join('') + '</ul></section>';
    const oddBox = lowBox + payBox + (!odd.length ? '' : '<section class="panel qodd"><header class="panel__h"><h2>' + esc(t('العنوان بيقول حاجة، والمسجّل حاجة تانية', 'The title says one thing, the record another')) + ' <small>(' + n(odd.length) + ')</small></h2></header>' +
      '<p class="panel__note">' + esc(t('العميل بيفلتر بالمسجّل، فلو مكتوب "فيلا" ومسجّلة شقة، اللي بيدوّر على فيلا مش هيشوفها. افتحها وهتلاقي زرار يصلّحها بضغطة، أو صلّح العنوان لو المسجّل هو الصح.', 'Customers filter by the record. If it reads "villa" and is filed as a flat, nobody looking for a villa sees it. Open it and press the button, or correct the title if the record is right.')) + '</p><ul class="qodd__l">' +
      odd.slice(0, qOdd).map(r => '<li><a href="inventory.html#unit=' + esc(r.p.code) + '"><b>' + esc(DARAK.unitTitle(r.p)) + '</b><small>' + esc(r.c.map(c => t('العنوان: ', 'Title: ') + nm(c.k, c.says) + t(' · المسجّل: ', ' · Record: ') + nm(c.k, c.has)).join(t('، ', ', ')) + ' · ' + DARAK_PEOPLE.agent(r.p.agent)) + '</small></a></li>').join('') + '</ul>' +
      (odd.length > qOdd ? '<button type="button" class="btn btn--sm btn--ghost" data-qodd>' + esc(t('وريني الباقي (', 'Show the rest (') + (odd.length - qOdd) + ')') + '</button>' : '') + '</section>');

    const low = scored.filter(r => r.q.score < 85);
    if (!low.length) return oddBox + how + head + allWell(t('كل الإعلانات دي مكتوبة كويس.', 'All of these are written well.'));

    return oddBox + how + head + '<h2 class="section__title u-mt3">' + esc(t('ابدأ بدول: أقل درجة الأول', 'Start with these: lowest first')) + '</h2><div class="dfix">' + low.slice(0, qShow).map(function (r) {
      const g = DESK().grade(r.q.score);
      return '<div class="dfix__row">' +
        '<a class="dfix__t" href="inventory.html#unit=' + esc(r.p.code) + '">' + esc(DARAK.unitTitle(r.p)) + '</a>' +
        '<span class="qpip qpip--' + g.key + '">' + n(r.q.score) + '</span>' +
        '<span class="u-small u-muted dfix__who">' + esc(DARAK_PEOPLE.agent(r.p.agent)) + '</span>' +
        '<p class="dfix__parts">' + SUM.map(x => '<span class="' + (r.q.parts[x[0]] >= x[1] ? 'ok' : r.q.parts[x[0]] <= x[1] / 2 ? 'bad' : '') + '">' + esc(t(x[2], x[3])) + ' <b>' + n(r.q.parts[x[0]]) + '/' + x[1] + '</b></span>').join('') + '</p>' +
        '<ul class="dfix__list u-small">' + r.q.faults.map(f => '<li>' + esc(f) + '</li>').join('') + '</ul>' +
        '<div class="dfix__go"><a class="ibtn ibtn--go" href="inventory.html#unit=' + esc(r.p.code) + '">' + esc(t('افتحه وصلّحه', 'Open it and fix it')) + '</a>' +
        '<a class="ibtn" href="' + DARAK.propertyUrl(r.p) + '" target="_blank" rel="noopener">' + DARAK.icon('eye') + esc(t('شوفه زي العميل', 'See it as a customer')) + '</a></div></div>';
    }).join('') + '</div>' +
    (low.length > qShow ? '<button type="button" class="btn btn--sm btn--ghost" data-qmore>' + esc(t('وريني ', 'Show ') + Math.min(12, low.length - qShow) + t(' كمان (باقي ', ' more (') + (low.length - qShow) + t(')', ' left)')) + '</button>' : '');
  }

  /* ======================================================================
     DRAW, AND DRAW AGAIN WHEN THE VIEW COUNTS LAND
  ====================================================================== */
  function paint() {
    const put = (sel, html) => { const el = $(sel); if (el) el.innerHTML = html; };
    put('#desk-money',   renderMoney());
    put('#desk-pulse',   renderPulse());
    put('#desk-team',    renderTeam());
    put('#desk-worth',   renderWorth());
    put('#desk-quality', renderQuality());
    DARAK.hydrateIcons();
  }

  function start() {
    if (!$('#desk-team')) return;          // not the staff page
    paint();                               // everything that needs no network
    DESK().VIEWS.load(paint);              // then again, with the counts
    document.addEventListener('darak:lang', paint);
    document.addEventListener('darak:units', paint);    // the inventory answered late

    /* Delegated from the panel, not bound to the buttons, because paint()
       throws the buttons away and builds new ones every time the view
       counts land or the language changes. */
    const ql = $('#desk-quality');
    if (ql) ql.addEventListener('click', function (e) {
      const m = e.target.closest('[data-qmine]');
      if (m) { qMine = m.dataset.qmine === '1'; qShow = 12; }
      else if (e.target.closest('[data-qmore]')) qShow += 12;
      else if (e.target.closest('[data-qodd]')) qOdd = 1000;
      else if (e.target.closest('[data-qpay]')) qPay = 1000;
      else return;
      ql.innerHTML = renderQuality(); DARAK.hydrateIcons();
    });
    const host = $('#desk-team');
    host.addEventListener('click', function (e) {
      const b = e.target.closest('[data-rollsort]');
      if (!b) return;
      rollSort = b.getAttribute('data-rollsort');
      host.innerHTML = renderTeam();
      DARAK.hydrateIcons();
    });
  }

  window.DARAK_DESK_UI = { start: start, paint: paint };
})();
