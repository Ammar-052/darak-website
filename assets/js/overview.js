/* =============================================================================
   OVERVIEW.JS -- the top of owner.html: how the business is doing
   =============================================================================
   What the owner of a brokerage asks every morning, in the order he asks it
   (RESEARCH.md: Shopify's home, Stripe's dashboard, Plecto, Follow Up Boss's
   agent report, the ITAG CRM Ammar pointed at):

     1. One sentence: what happened in the period, against the one before.
     2. Six numbers, each with its change and its days: new clients, how
        fast we answer, who is waiting now, viewings, sales, open work.
     3. What needs me -- a list of clients, each one a link that opens it.
     4. The funnel: of everyone who wrote, how many got a reply, a viewing,
        an offer, a sale.
     5. The team, one row a person: the same columns for everybody.
     6. Where the work sits, where clients come from, why we lose them.

   Every number comes from desk_overview() (supabase/0011), which counts in
   the database. The page adds nothing up itself, so it cannot disagree
   with the database.

   Charts: each is one series, so one colour (gold) and the number written
   on it; red and green only ever mean late and on time, always with a word
   beside them. Every bar has a hover title, and every chart sits next to
   the numbers it was drawn from.
   ========================================================================== */
window.DARAK_OVERVIEW = (function () {
  'use strict';

  const C = window.DARAK_CLOUD;
  const $ = function (s, r) { return (r || document).querySelector(s); };
  function ar() { return !!(window.I18N && I18N.lang === 'ar'); }
  function T(a, e) { return ar() ? a : e; }
  function esc(s) { return DARAK.esc(s == null ? '' : String(s)); }
  function icon(n) { return DARAK.icon(n); }
  function loc() { return ar() ? 'ar-EG-u-nu-latn' : 'en-GB'; }
  const TZ = 'Africa/Cairo';

  let data = null, err = null, days = 30, asked = 0, mates = null;

  /* ---- words and numbers ------------------------------------------------ */
  function num(n) { return Number(n || 0).toLocaleString(loc()); }
  function money(n) {
    n = Number(n) || 0;
    if (!n) return '0';
    if (n >= 1e6) return (Math.round(n / 1e4) / 100).toLocaleString(loc()) + T(' مليون', 'M');
    if (n >= 1e3) return Math.round(n / 1e3).toLocaleString(loc()) + T(' ألف', 'K');
    return num(n);
  }
  function mins(m) {
    if (m == null) return '—';
    m = Number(m);
    if (m < 1) return T('أقل من دقيقة', 'under 1 min');
    if (m < 60) return (Math.round(m * 10) / 10).toLocaleString(loc()) + T(' د', ' min');
    const h = m / 60;
    if (h < 24) return (Math.round(h * 10) / 10).toLocaleString(loc()) + T(' س', ' h');
    return (Math.round(h / 24 * 10) / 10).toLocaleString(loc()) + T(' يوم', ' days');
  }
  function since(iso) {
    if (!iso) return '';
    /* "How long ago" in whole units: 10 days, not 10.1 days. */
    const m = (Date.now() - new Date(iso)) / 60000;
    if (m < 60) return mins(Math.round(m));
    if (m < 1440) return mins(Math.round(m / 60) * 60);
    return mins(Math.round(m / 1440) * 1440);
  }
  function hours(m) {
    m = Math.round(Number(m) || 0);
    const h = Math.floor(m / 60), r = m % 60;
    return h ? h + T(' س ', 'h ') + (r ? r + T(' د', 'm') : '') : r + T(' د', 'm');
  }
  /** "14.2 د" -> the number big and the unit small beside it. */
  function unitSmall(txt) {
    const m = /^([\d.,]+)\s*(.*)$/.exec(String(txt));
    return m ? esc(m[1]) + (m[2] ? ' <small>' + esc(m[2]) + '</small>' : '') : esc(txt);
  }
  function pct(a, b) { return b ? Math.round(a / b * 100) : 0; }
  function name(p) { return T(p.name_ar || p.name_en, p.name_en || p.name_ar) || ''; }
  function mate(label) {
    const l = String(label || '').trim().toLowerCase();
    if (!l) return T('من غير صاحب', 'Unclaimed');
    /* assigned_to holds the label desk_label() wrote -- the agent's
       display name, or the person's Arabic name. desk_me() lists every
       teammate with that label, so the match is exact. */
    const m = (mates || []).concat(data.team || []).find(function (x) {
      return [x.label, x.name_ar, x.name_en].some(function (v) { return String(v || '').trim().toLowerCase() === l; });
    });
    return m ? name(m) : label;
  }

  /** "+3 vs the 30 days before", coloured by whether up is good. */
  function delta(now, before, upIsGood, unit) {
    if (before == null || now == null) return '';
    now = Number(now); before = Number(before);
    if (!before && !now) return '<span class="dl dl--flat">' + esc(T('زي اللي قبلها', 'same as before')) + '</span>';
    const d = now - before;
    if (Math.abs(d) < 0.05) return '<span class="dl dl--flat">' + esc(T('زي اللي قبلها', 'same as before')) + '</span>';
    const good = upIsGood ? d > 0 : d < 0;
    const txt = (d > 0 ? '+' : '−') + (unit === 'min' ? mins(Math.abs(d)) : num(Math.abs(Math.round(d * 10) / 10)));
    return '<span class="dl dl--' + (good ? 'up' : 'down') + '" title="' + esc(T('اللي قبلها: ', 'Before: ') + (unit === 'min' ? mins(before) : num(before))) + '">' +
      '<i aria-hidden="true">' + (d > 0 ? '▲' : '▼') + '</i>' + esc(txt) + ' <span>' + esc(T('عن الـ' + days + ' يوم اللي قبلها', 'vs the ' + days + ' days before')) + '</span></span>';
  }

  /** Bars, one a day -- a sparkline with a hover title on every day. */
  function spark(rows) {
    if (!rows || !rows.length) return '';
    const max = Math.max.apply(null, rows.map(function (r) { return r.n; }).concat([1]));
    const w = 100 / rows.length;
    return '<svg class="spk" viewBox="0 0 100 28" preserveAspectRatio="none" role="img" aria-label="' + esc(T('كل يوم', 'Per day')) + '">' +
      rows.map(function (r, i) {
        const h = r.n ? Math.max(2, r.n / max * 26) : 0.8;
        const d = new Date(r.day + 'T12:00:00Z').toLocaleDateString(loc(), { day: 'numeric', month: 'short', timeZone: 'UTC' });
        return '<rect x="' + (i * w + w * .15).toFixed(2) + '" y="' + (28 - h).toFixed(2) + '" width="' + (w * .7).toFixed(2) + '" height="' + h.toFixed(2) + '" rx="0.6"' +
          (r.n ? '' : ' class="spk__zero"') + '><title>' + esc(d + ': ' + r.n) + '</title></rect>';
      }).join('') + '</svg>';
  }

  function kpi(o) {
    return '<article class="okpi' + (o.tone ? ' okpi--' + o.tone : '') + '">' +
      '<header class="okpi__h">' + icon(o.icon) + '<span>' + esc(o.label) + '</span></header>' +
      '<p class="okpi__n">' + o.value + '</p>' +
      (o.delta || '') +
      (o.sub ? '<p class="okpi__s">' + o.sub + '</p>' : '') +
      (o.chart || '') +
    '</article>';
  }

  /** A horizontal bar row: label, bar, number. One hue -- it is one series. */
  function bars(rows, opts) {
    opts = opts || {};
    const max = Math.max.apply(null, rows.map(function (r) { return r.n; }).concat([1]));
    return '<ul class="obars">' + rows.map(function (r) {
      return '<li class="obars__r" title="' + esc(r.label + ': ' + num(r.n) + (r.tip ? ' · ' + r.tip : '')) + '">' +
        '<span class="obars__l">' + esc(r.label) + '</span>' +
        '<span class="obars__t"><span class="obars__b' + (r.tone ? ' obars__b--' + r.tone : '') + '" style="inline-size:' + Math.max(r.n ? 2 : 0, r.n / max * 100).toFixed(1) + '%"></span></span>' +
        '<b class="obars__n">' + esc(opts.fmt ? opts.fmt(r) : num(r.n)) + '</b>' +
      '</li>';
    }).join('') + '</ul>';
  }

  const STAGE = { 'new': ['جديد', 'New'], working: ['بنتكلم', 'Talking'], viewing: ['معاينة', 'Viewing'], offer: ['فيه عرض', 'Offer'], won: ['اتباعت', 'Won'], lost: ['ضاعت', 'Lost'] };
  const FORM = { 'unit-enquiry': ['صفحة وحدة', 'Unit page'], contact: ['صفحة التواصل', 'Contact page'], desk: ['اتصل بالتليفون', 'Phoned in'], site: ['الموقع', 'Website'], '': ['مش معروف', 'Unknown'] };
  const ROLE = { owner: ['المالك', 'Owner'], manager: ['مدير', 'Manager'], lead: ['مشرف', 'Team lead'], agent: ['مستشار', 'Consultant'] };
  function w(map, k) { const v = map[k] || map[''] || [k, k]; return T(v[0], v[1]); }

  /* ---- drawing ---------------------------------------------------------- */
  function sentence(d) {
    const bits = [];
    bits.push(T('آخر ' + d.days + ' يوم: ', 'Last ' + d.days + ' days: ') +
      num(d.leads) + T(d.leads === 1 ? ' عميل جديد' : ' عميل جديد', d.leads === 1 ? ' new client' : ' new clients') +
      (d.leads_prev != null ? T(' (كانوا ' + num(d.leads_prev) + ')', ' (' + num(d.leads_prev) + ' before)') : ''));
    if (d.won && d.won.n) bits.push(T('اتباع ' + num(d.won.n) + (d.won.value ? ' بـ ' + money(d.won.value) : ''), num(d.won.n) + ' won' + (d.won.value ? ', worth ' + money(d.won.value) : '')));
    else bits.push(T('ولسه مفيش بيعة اتقفلت', 'no sale closed yet'));
    if (d.reply && d.reply.median != null) bits.push(T('أول رد بيوصل في ' + mins(d.reply.median) + ' في المتوسط', 'first reply in ' + mins(d.reply.median) + ' on median'));
    let s = bits.join(T('، ', '; ')) + '.';
    if (d.waiting && d.waiting.n) s += ' ' + T('دلوقتي ' + num(d.waiting.n) + ' مستنيين أول رد، أقدمهم من ' + since(d.waiting.oldest) + '.', 'Right now ' + num(d.waiting.n) + ' are waiting for a first reply, the oldest for ' + since(d.waiting.oldest) + '.');
    else s += ' ' + T('ومفيش حد مستني رد دلوقتي.', 'Nobody is waiting for a reply right now.');
    return s;
  }

  function draw() {
    const host = $('#owner-overview');
    if (!host) return;
    const line = $('#ov-line');
    if (err) {
      host.innerHTML = '<p class="wsempty">' + esc(err === 'no'
        ? T('الأرقام دي للي بيشوف شغل الكل بس.', 'These numbers are for people who can see everybody\u2019s work.')
        : err === 'gone' ? T('الجلسة قفلت. اخرج وادخل تاني.', 'The session closed. Sign out and in again.')
        : T('مقدرتش أجيب الأرقام. جرّب تاني بعد شوية.', 'Could not fetch the numbers. Try again in a moment.')) + '</p>';
      if (line) line.textContent = '';
      return;
    }
    if (!data) { host.innerHTML = '<div class="skel"><span></span><span></span><span></span></div>'; return; }
    const d = data;
    if (line) line.textContent = sentence(d);

    const r = d.reply || {}, v = d.viewings || {}, wn = d.won || {}, wt = d.waiting || {}, h = d.health || {};
    const pipeOpen = (d.pipeline || []).reduce(function (s, p) { return s + Number(p.value || 0); }, 0);
    const pipeW = (d.pipeline || []).reduce(function (s, p) { return s + Number(p.value || 0) * Number(p.weight || 0); }, 0);
    const waitMin = wt.oldest ? (Date.now() - new Date(wt.oldest)) / 60000 : 0;

    const tiles = [
      kpi({ icon: 'users', label: T('عملاء جداد', 'New clients'), value: num(d.leads),
            delta: delta(d.leads, d.leads_prev, true), chart: spark(d.by_day) }),
      kpi({ icon: 'clock', label: T('أول رد (المتوسط)', 'First reply (median)'), value: unitSmall(mins(r.median)),
            delta: delta(r.median, r.median_prev, false, 'min'),
            sub: esc(T(num(r.in5) + ' من ' + num(r.answered) + ' اترد عليهم في أول 5 دقايق', num(r.in5) + ' of ' + num(r.answered) + ' answered inside 5 minutes') +
                 (r.wrote_in > r.answered ? T(' · ' + num(r.wrote_in - r.answered) + ' لسه محدش رد', ' · ' + num(r.wrote_in - r.answered) + ' not yet') : '')),
            tone: r.median == null ? '' : r.median <= 5 ? 'good' : r.median <= 30 ? 'warn' : 'bad' }),
      kpi({ icon: 'mail', label: T('مستنيين رد دلوقتي', 'Waiting now'), value: num(wt.n),
            sub: esc(wt.n ? T('أقدمهم من ', 'oldest for ') + since(wt.oldest) : T('كله اترد عليه', 'everyone has a reply')),
            tone: !wt.n ? 'good' : waitMin < 30 ? 'warn' : 'bad' }),
      kpi({ icon: 'key', label: T('معاينات تمت', 'Viewings done'), value: num(v.done),
            sub: esc(T('مجاش ' + num(v.no_show) + ' · النهارده ' + num(v.today) + ' · الأسبوع ده ' + num(v.week), num(v.no_show) + ' no-show · ' + num(v.today) + ' today · ' + num(v.week) + ' this week') +
                 (v.no_outcome ? T(' · ' + num(v.no_outcome) + ' فاتت ومحدش كتب حصل إيه', ' · ' + num(v.no_outcome) + ' passed with no outcome') : '')),
            tone: v.no_outcome ? 'warn' : '' }),
      kpi({ icon: 'handshake', label: T('اتباع', 'Won'), value: num(wn.n) + (wn.value ? ' <small>' + esc(money(wn.value)) + '</small>' : ''),
            delta: delta(wn.n, wn.n_prev, true) }),
      kpi({ icon: 'money', label: T('شغل مفتوح', 'Open work'), value: unitSmall(money(pipeOpen)),
            sub: esc(T('المتوقّع حسب المرحلة: ', 'Weighted by stage: ') + money(pipeW) + T(' · من غير الإيجار', ' · rent excluded')) })
    ].join('');

    /* What needs the owner: each row opens the client on the team page. */
    const KIND = {
      waiting: ['مستني أول رد', 'No reply yet', 'bad'],
      overdue: ['متابعة متأخرة', 'Follow-up late', 'bad'],
      visit:   ['معاينة فاتت من غير نتيجة', 'Viewing with no outcome', 'warn'],
      idle:    ['واقف من غير خطوة', 'Stalled, no next step', 'warn']
    };
    const needs = d.needs || [];
    const needsHtml = needs.length
      ? '<ul class="oneeds">' + needs.slice(0, 12).map(function (n) {
          const k = KIND[n.kind] || ['', '', ''];
          return '<li><a class="oneed" href="staff.html#lead=' + n.id + '">' +
            '<span class="oneed__k oneed__k--' + k[2] + '"><i class="sdot sdot--' + (k[2] === 'bad' ? 'late' : 'today') + '"></i>' + esc(T(k[0], k[1])) + '</span>' +
            '<b class="oneed__n">' + esc(n.name || '—') + '</b>' +
            '<span class="oneed__m">' + esc(mate(n.assigned_to) + (n.step ? ' · ' + n.step : '') + (n.code ? T(' · كود ', ' · unit ') + n.code : '')) + '</span>' +
            '<span class="oneed__t">' + esc(n.kind === 'visit' ? String(n.since).slice(0, 10) : T('من ', '') + since(n.since) + T('', ' ago')) + '</span>' +
            icon('arrow') + '</a></li>';
        }).join('') + '</ul>' +
        (needs.length > 12 ? '<p class="u-small u-muted">' + esc(T('و' + num(needs.length - 12) + ' كمان في صفحة الفريق.', 'and ' + num(needs.length - 12) + ' more on the team page.')) + '</p>' : '')
      : '<p class="wsempty">' + icon('checkcircle') + esc(T('مفيش حاجة واقعة. كل عميل عليه حد وعليه خطوة.', 'Nothing has slipped. Every client has someone and a next step.')) + '</p>';

    const f = d.funnel || {};
    const steps = [
      ['leads', T('كتبوا أو اتصلوا', 'Came in')],
      ['contacted', T('اتكلمنا معاهم', 'Got a reply')],
      ['viewing', T('عملوا معاينة', 'Viewed')],
      ['offer', T('قدّموا عرض', 'Made an offer')],
      ['won', T('اشتروا', 'Bought')]
    ];
    const fmax = Math.max(1, f.leads || 0);
    const funnel = '<ol class="ofun">' + steps.map(function (s, i) {
      const n = f[s[0]] || 0;
      const prev = i ? (f[steps[i - 1][0]] || 0) : null;
      return '<li class="ofun__r" title="' + esc(s[1] + ': ' + num(n)) + '">' +
        '<span class="ofun__l">' + esc(s[1]) + '</span>' +
        '<span class="ofun__t"><span class="ofun__b" style="inline-size:' + Math.max(n ? 3 : 0, n / fmax * 100).toFixed(1) + '%"></span></span>' +
        '<b class="ofun__n">' + num(n) + '</b>' +
        '<span class="ofun__p">' + (prev != null ? esc(pct(n, prev) + '%') : '') + '</span>' +
      '</li>';
    }).join('') + '</ol>' +
      '<p class="u-small u-muted">' + esc(T('النسبة = من الخطوة اللي قبلها. ضاعت في نفس الفترة: ', 'Percent = of the step before. Lost in the period: ') + num(f.lost)) + '</p>';

    const team = (d.team || []).slice().sort(function (a, b) { return (b.won - a.won) || (b.contacts - a.contacts); });
    const teamHtml = team.length
      ? '<div class="tablewrap"><table class="ctable oteam"><thead><tr>' +
          [T('الاسم', 'Name'), T('مفتوح معاه', 'Open'), T('جاله', 'New'), T('تواصل', 'Contacts'), T('أول رد', 'First reply'), T('معاينات', 'Viewings'), T('اتباع', 'Won'), T('متأخر', 'Late'), T('فاتح الموقع', 'Signed in for'), T('آخر حركة', 'Last action')]
            .map(function (x) { return '<th>' + esc(x) + '</th>'; }).join('') +
        '</tr></thead><tbody>' + team.map(function (p) {
          return '<tr>' +
            '<td><span class="oteam__who">' + (p.live ? '<i class="sdot sdot--ok" title="' + esc(T('موجود دلوقتي', 'Signed in now')) + '"></i>' : '<i class="sdot sdot--none"></i>') +
              '<b>' + esc(name(p)) + '</b></span><span class="oteam__role u-small u-muted">' + esc(w(ROLE, p.role)) + '</span></td>' +
            '<td>' + num(p.open) + '</td><td>' + num(p.got) + '</td><td>' + num(p.contacts) + '</td>' +
            '<td>' + esc(mins(p.reply)) + '</td><td>' + num(p.viewings) + '</td>' +
            '<td>' + num(p.won) + (p.won_value ? '<br><span class="u-small u-muted">' + esc(money(p.won_value)) + '</span>' : '') + '</td>' +
            '<td' + (p.overdue ? ' class="oteam__bad"' : '') + '>' + num(p.overdue) + '</td>' +
            '<td>' + esc(hours(p.minutes)) + '</td>' +
            '<td class="u-small">' + esc(p.last_at ? T('من ', '') + since(p.last_at) + T('', ' ago') : '—') + '</td>' +
          '</tr>';
        }).join('') + '</tbody></table></div>'
      : '<p class="wsempty">' + esc(T('محدش عمل حاجة في الفترة دي.', 'Nobody did anything in this period.')) + '</p>';

    const pipe = bars((d.pipeline || []).map(function (p) {
      return { label: w(STAGE, p.status), n: p.n, value: p.value, tip: money(p.value) };
    }), { fmt: function (x) { return num(x.n) + (x.value ? ' · ' + money(x.value) : ''); } });
    const src = (d.sources || []).length ? bars(d.sources.map(function (s) {
      return { label: w(FORM, s.form || ''), n: s.n, won: s.won, tip: T('اتباع ', 'won ') + s.won };
    }), { fmt: function (x) { return num(x.n) + (x.won ? T(' · اتباع ', ' · won ') + num(x.won) : ''); } })
      : '<p class="wsempty">' + esc(T('مفيش عملاء في الفترة دي.', 'No clients in this period.')) + '</p>';
    const lost = (d.lost_why || []).length ? bars(d.lost_why.map(function (l) { return { label: l.reason, n: l.n }; }))
      : '<p class="wsempty">' + esc(T('مفيش عميل ضاع في الفترة دي.', 'No client was lost in this period.')) + '</p>';

    const health = [
      ['open', T('مفتوحين', 'Open'), ''],
      ['overdue', T('متابعتهم متأخرة', 'Follow-up late'), 'bad'],
      ['no_next', T('من غير خطوة جاية', 'No next step'), 'warn'],
      ['idle', T('ساكتين 7 أيام', 'Quiet 7 days'), 'warn'],
      ['unassigned', T('من غير صاحب', 'Unclaimed'), 'warn']
    ].map(function (x) {
      const n = h[x[0]] || 0;
      return '<span class="ohl' + (n && x[2] ? ' ohl--' + x[2] : '') + '"><b>' + num(n) + '</b>' + esc(x[1]) + '</span>';
    }).join('');

    host.innerHTML =
      '<div class="okpis">' + tiles + '</div>' +
      '<div class="ohealth" aria-label="' + esc(T('حالة العملاء المفتوحين دلوقتي', 'Open clients, right now')) + '">' + health + '</div>' +
      '<div class="ovgrid">' +
        '<section class="panel"><header class="panel__h"><h2>' + esc(T('محتاج تدخّلك', 'Needs you')) + '</h2><b class="cnt">' + num(needs.length) + '</b>' +
          '<a class="linkish" href="staff.html">' + esc(T('صفحة الفريق', 'Team page')) + '</a></header>' +
          '<p class="panel__note">' + esc(T('دوس على أي اسم يفتحلك العميل بكل اللي حصل معاه.', 'Click a name to open the client and everything that happened.')) + '</p>' +
          needsHtml + '</section>' +
        '<section class="panel"><header class="panel__h"><h2>' + esc(T('من أول ما كتبوا لحد ما اشتروا', 'From first message to sale')) + '</h2></header>' +
          '<p class="panel__note">' + esc(T('العملاء اللي وصلوا في الفترة دي.', 'Clients who arrived in this period.')) + '</p>' + funnel + '</section>' +
      '</div>' +
      '<section class="panel"><header class="panel__h"><h2>' + esc(T('الفريق', 'The team')) + '</h2></header>' +
        '<p class="panel__note">' + esc(T('نفس الأعمدة لكل واحد، في نفس الفترة. «تواصل» = مكالمات وواتساب ومقابلات اتسجّلت. «أول رد» = المتوسط لعملاؤه.', 'The same columns for everyone, same period. Contacts = calls, WhatsApp and meetings logged. First reply = median for their clients.')) + '</p>' +
        teamHtml + '</section>' +
      '<div class="ovgrid ovgrid--3">' +
        '<section class="panel"><header class="panel__h"><h2>' + esc(T('الشغل واقف فين', 'Where the open work sits')) + '</h2></header>' + pipe + '</section>' +
        '<section class="panel"><header class="panel__h"><h2>' + esc(T('العملاء جايين منين', 'Where clients come from')) + '</h2></header>' + src + '</section>' +
        '<section class="panel"><header class="panel__h"><h2>' + esc(T('بنخسرهم ليه', 'Why we lose them')) + '</h2></header>' + lost + '</section>' +
      '</div>';
    DARAK.hydrateIcons(host);
  }

  function head(person) {
    const hello = $('#ov-hello'), date = $('#ov-date');
    const now = new Date();
    const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hour12: false }).format(now));
    const nm = person ? String(T(person.name_ar, person.name_en) || '').split(/\s+/)[0] : '';
    if (hello) hello.textContent = (h < 12 ? T('صباح الخير', 'Good morning') : h < 17 ? T('يومك سعيد', 'Good afternoon') : T('مساء الخير', 'Good evening')) + (nm ? T(' يا ', ', ') + nm : '');
    if (date) date.textContent = now.toLocaleDateString(loc(), { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  }

  function load(n) {
    days = n || days;
    if (!C || !C.deskOverview || !C.atDesk || !C.atDesk()) return;
    const me = ++asked;
    if (data && data.days !== days) { data = null; draw(); }
    const who = mates ? Promise.resolve(null) : C.deskMe().then(function (m) {
      if (m && m.ok) { mates = m.mates || []; head(m); }
    });
    Promise.all([C.deskOverview(days), who]).then(function (both) {
      const r = both[0];
      if (me !== asked) return;
      if (r && r.ok) { data = r; err = null; } else { err = (r && r.why) || 'offline'; }
      draw();
    });
  }

  return { load: load, draw: draw, head: head };
})();
