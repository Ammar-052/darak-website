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
          (p.agent ? ' · ' + esc(p.agent) : '') +
          (extra ? ' · ' + extra : '') +
        '</span>' +
      '</a>' +
      '<a class="btn btn--sm btn--ghost dchip__fix" href="admin.html?edit=' +
        encodeURIComponent(p.code) + '">' + esc(t('عدّلها', 'Fix')) + '</a>' +
    '</div>';
  }

  /* A panel that stays shut until you want it, so five alerts do not
     become five walls of listings. The count is in the summary, which is
     the bit somebody reads at a glance. */
  function panel(tone, title, items, line) {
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

  function allWell(msg) {
    return '<p class="dwell">' + esc(msg) + '</p>';
  }

  /* ======================================================================
     1. MONEY GOING OUT FOR NOTHING
  ====================================================================== */
  function renderMoney() {
    const m = DESK().money();
    let out = '';

    out += panel('bad',
      t('وحدة مدفوع عليها إعلان وهي مش معروضة أصلاً',
        'paid for, and not actually for sale'),
      m.wasted,
      p => chip(p, esc(DARAK.label(DARAK.data().statuses, DARAK.statusOf(p))) +
                   ' · ' + esc(DARAK.label(DARAK.data().tiers, DARAK.tierNow(p)))));

    out += panel('bad',
      t('وحدة مقفولة من غير تاريخ قفل',
        'closed, but with no date — they vanish from every weekly and monthly figure'),
      m.stillListed, p => chip(p, ''));

    out += panel('warn',
      t('إعلان مدفوع من غير تاريخ نهاية',
        'paid adverts with no end date — nobody knows when these stop costing'),
      m.noEnd,
      p => chip(p, esc(DARAK.label(DARAK.data().tiers, DARAK.tierNow(p)))));

    out += panel('warn',
      t('إعلان مدفوع هيخلص خلال ٣ أيام',
        'paid adverts lapsing within three days'),
      m.soon,
      function (p) {
        const left = DARAK.tierDaysLeft(p);
        return chip(p, left === 0
          ? t('آخر يوم النهارده', 'last day is today')
          : t('باقي ' + n(left) + ' يوم', n(left) + ' days left'));
      });

    if (DESK().VIEWS.on()) {
      out += panel('warn',
        t('إعلان مدفوع بقاله أسبوع والمشاهدات أقل من ١٠',
          'paid for a week or more and still under 10 views'),
        m.quiet,
        p => chip(p, n(DESK().VIEWS.get(p.code).total) + t(' مشاهدة', ' views')));
    }

    if (!out) {
      out = allWell(m.paidNow.length
        ? t('مفيش فلوس بتضيع. ' + n(m.paidNow.length) +
            ' إعلان مدفوع شغال، كلهم بتاريخ نهاية وكلهم لوحدات معروضة.',
            'Nothing is being wasted. All ' + n(m.paidNow.length) +
            ' paid adverts are running, dated, and on units that are actually for sale.')
        : t('مفيش إعلانات مدفوعة دلوقتي.', 'No paid adverts are running at the moment.'));
    }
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
  function renderTeam() {
    const rows = DESK().team();
    const views = DESK().VIEWS.on();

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
        '<th scope="row">' + esc(r.name) + '</th>',
        '<td>' + n(r.today) + '</td>',
        '<td>' + n(r.week) + '</td>',
        '<td>' + n(r.month) + '</td>',
        '<td>' + n(r.paid) + '</td>',
        '<td>' + n(r.premium) + '</td>',
        '<td>' + n(r.paidMonth) + '</td>',
        '<td>' + n(r.soldMonth) + '</td>',
        '<td>' + n(r.total) + '</td>',
        '<td><span class="qpip qpip--' + g.key + '">' + n(r.quality) + '</span> ' +
          '<span class="u-small u-muted">' + esc(t(g.ar, g.en)) + '</span></td>'
      ];
      if (views) {
        cells.splice(9, 0, '<td>' + (r.viewsKnown ? n(r.views) : '—') + '</td>');
      }
      return '<tr>' + cells.join('') + '</tr>';
    }).join('');

    return '<div class="dtable-wrap"><table class="dtable">' +
      '<thead><tr>' + head.map(h => '<th scope="col">' + esc(h) + '</th>').join('') +
      '</tr></thead><tbody>' + body + '</tbody></table></div>' +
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

  function renderWorth() {
    const w = DESK().worth();
    const V = DESK().VIEWS;

    if (!w) {
      return '<p class="dnote">' + esc(V.note || t(
        'عدّاد المشاهدات لسه مش شغال.', 'The view counter is not running yet.')) +
        '</p><p class="u-small u-muted">' + esc(t(
          'من غير العدّاد مفيش طريقة أمينة نقول بيها إن الإعلان المدفوع جاب نتيجة ولا لأ. الصفحة بتفضل ساكتة بدل ما تخمّن.',
          'Without it there is no honest way to say whether a paid advert worked, so this stays quiet rather than guessing.')) +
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

    return '<div class="dtable-wrap"><table class="dtable">' +
      '<thead><tr>' + [
        t('الوحدة', 'Unit'), t('المستوى', 'Tier'), t('يوم', 'Days'),
        t('مشاهدات', 'Views'), t('في اليوم', 'Per day'),
        t('باقي', 'Left'), t('الحكم', 'Verdict')
      ].map(h => '<th scope="col">' + esc(h) + '</th>').join('') +
      '</tr></thead><tbody>' + rows + '</tbody></table></div>' +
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
  function renderQuality() {
    const all = (DARAK.data().properties || []).filter(DARAK.isOpen);
    const scored = all.map(p => ({ p: p, q: DESK().quality(p) }))
                      .sort((a, b) => a.q.score - b.q.score);

    const bad = scored.filter(r => r.q.score < 65);
    const avg = scored.length
      ? Math.round(scored.reduce((s, r) => s + r.q.score, 0) / scored.length) : 0;

    const head = '<p class="u-small u-muted">' + esc(t(
      'متوسط جودة الإعلانات المعروضة ' + n(avg) + ' من ١٠٠. ' + n(bad.length) +
        ' إعلان تحت ٦٥ — دول اللي بيضيعوا مكالمات.',
      'Average quality across units for sale is ' + n(avg) + ' out of 100. ' +
        n(bad.length) + ' are under 65 — those are the ones losing calls.')) + '</p>';

    if (!bad.length) return head + allWell(t('مفيش إعلان محتاج شغل.',
                                             'Nothing needs rewriting.'));

    return head + '<div class="dfix">' + bad.slice(0, 25).map(function (r) {
      const g = DESK().grade(r.q.score);
      return '<div class="dfix__row">' +
        '<a class="dfix__t" href="' + DARAK.propertyUrl(r.p) + '">' +
          esc(DARAK.unitTitle(r.p)) + '</a>' +
        '<span class="qpip qpip--' + g.key + '">' + n(r.q.score) + '</span>' +
        '<span class="u-small u-muted dfix__who">' + esc(r.p.agent || '') + '</span>' +
        '<ul class="dfix__list u-small">' +
          r.q.faults.map(f => '<li>' + esc(f) + '</li>').join('') +
        '</ul></div>';
    }).join('') +
    (bad.length > 25
      ? '<p class="u-small u-muted">' + esc(t('و' + n(bad.length - 25) + ' غيرها.',
          'and ' + n(bad.length - 25) + ' more.')) + '</p>'
      : '') + '</div>';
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
  }

  window.DARAK_DESK_UI = { start: start, paint: paint };
})();
