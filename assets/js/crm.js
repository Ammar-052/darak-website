/* =============================================================================
   CRM.JS -- the team's workspace on staff.html
   =============================================================================
   Built after studying 32 sites (RESEARCH.md). The ideas, and where each
   one came from:

     * The day first, as a sentence, then four tiles: late / today /
       coming up / done today.            Attio, Lofty, ITAG, Dribbble
     * "Waiting for a first reply", longest wait first, with a clock that
       goes amber at 5 minutes and red at 30.
                                          Kommo, Intercom, Property Finder
     * One colour code everywhere: green planned, amber today, red late,
       grey nothing planned.              Odoo, Pipedrive
     * A board of clients, count and value per column; a card goes stale
       after days with no contact.        ITAG, Pipedrive, Nawy
     * Smart lists that keep themselves up to date.   Follow Up Boss
     * Log what happened and set the next step in ONE save; an open client
       cannot be left without a next step, a lost one not without a reason.
                                          Odoo "Done & schedule next", Zoho
     * WhatsApp text already written.     Property Finder
     * "/" searches, "n" is a new client, Esc closes.   Linear

   Every write goes to the database through a desk token (supabase/0011).
   The rules are enforced there; this file only explains the refusals.
   ========================================================================== */
window.DARAK_CRM = (function () {
  'use strict';

  const C = window.DARAK_CLOUD;
  const $  = function (s, r) { return (r || document).querySelector(s); };
  const $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  function ar() { return !!(window.I18N && I18N.lang === 'ar'); }
  function T(a, e) { return ar() ? a : e; }
  function esc(s) { return DARAK.esc(s == null ? '' : String(s)); }
  function icon(n) { return DARAK.icon(n); }

  /* --------------------------------------------------------------------
     WORDS
     ------------------------------------------------------------------ */
  const STAGES = ['new', 'working', 'viewing', 'offer', 'won', 'lost'];
  const OPEN = { 'new': 1, working: 1, viewing: 1, offer: 1 };
  const STAGE = {
    'new':   ['جديد', 'New'],
    working: ['بنتكلم', 'Talking'],
    viewing: ['معاينة', 'Viewing'],
    offer:   ['فيه عرض', 'Offer'],
    won:     ['اتباعت', 'Won'],
    lost:    ['ضاعت', 'Lost']
  };
  const TEMP = {
    hot:  ['سخن', 'Hot'],
    warm: ['دافي', 'Warm'],
    cold: ['بارد', 'Cold']
  };
  const HOW = {
    call:     ['مكالمة', 'Call', 'phone'],
    whatsapp: ['واتساب', 'WhatsApp', 'whatsapp'],
    meeting:  ['مقابلة', 'Met', 'users'],
    noanswer: ['مردّش', 'No answer', 'clock'],
    note:     ['ملاحظة', 'Note', 'file']
  };
  const VISIT = {
    asked:     ['طلب معاينة', 'Asked'],
    confirmed: ['متأكدة', 'Confirmed'],
    moved:     ['اتأجلت', 'Moved'],
    done:      ['تمت', 'Done'],
    no_show:   ['مجاش', 'No show'],
    none:      ['', '']
  };
  const FORM = {
    'unit-enquiry': ['من صفحة وحدة', 'Unit page'],
    contact:        ['من صفحة التواصل', 'Contact page'],
    desk:           ['اتصل بالتليفون', 'Phoned in'],
    site:           ['من الموقع', 'Website']
  };
  const LOST = [
    ['السعر أعلى من ميزانيته', 'Price above budget'],
    ['لقى حاجة تانية', 'Found something else'],
    ['مش جاد / بيتفرج', 'Not serious'],
    ['مبيردش خالص', 'Never answers'],
    ['أجّل الشرا', 'Put the purchase off'],
    ['مش عميل: رقم غلط أو سمسار', 'Not a client: wrong number or a broker']
  ];
  const WHY = {
    gone:      ['الجلسة قفلت. سجّل دخول تاني.', 'Your session closed. Sign in again.'],
    out:       ['إنت مش مسجّل دخول.', 'You are not signed in.'],
    offline:   ['مفيش نت. جرّب تاني.', 'No connection. Try again.'],
    nottheirs: ['العميل ده مع زميل. اللي بيعدّل شغل غيره بس يقدر يغيّره.', 'This client is a colleague\u2019s. Only someone who may edit others\u2019 work can change it.'],
    nosuch:    ['مش لاقيه. يمكن اتمسح.', 'Not found \u2014 it may have been removed.'],
    nonext:    ['لازم تحدد الخطوة الجاية: إمتى هتكلمه تاني؟', 'Set the next step: when will you contact them again?'],
    pastnext:  ['معاد الخطوة الجاية فات. اختار وقت جاي.', 'That time has passed. Pick a time ahead.'],
    noreason:  ['قول ضاعت ليه — ده اللي بيعلّمنا.', 'Say why it was lost \u2014 that is how we learn.'],
    empty:     ['اكتب حاجة الأول.', 'Write something first.'],
    closed:    ['العميل ده اتقفل (اتباع أو ضاع).', 'This client is closed (won or lost).'],
    badhow:    ['اختار حصل إزاي.', 'Choose how it happened.'],
    nobody:    ['الاسم ده مش في الفريق.', 'That name is not on the team.']
  };
  function why(r) {
    const w = WHY[r && r.why];
    return w ? T(w[0], w[1]) : T('محصلش. جرّب تاني.', 'That did not go through. Try again.');
  }
  function pick(map, k) { const v = map[k]; return v ? T(v[0], v[1]) : (k || ''); }

  /* --------------------------------------------------------------------
     TIME -- Cairo's, always
     ------------------------------------------------------------------ */
  const TZ = 'Africa/Cairo';
  const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
  function cairoDay(d) { return dayFmt.format(d instanceof Date ? d : new Date(d)); }
  function addDays(key, n) {
    const d = new Date(key + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  function loc() { return ar() ? 'ar-EG-u-nu-latn' : 'en-GB'; }
  function hhmm(d) {
    return new Date(d).toLocaleTimeString(loc(), { timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: true });
  }
  function dateWord(key) {
    const today = cairoDay(new Date());
    if (key === today) return T('النهارده', 'Today');
    if (key === addDays(today, 1)) return T('بكرة', 'Tomorrow');
    if (key === addDays(today, -1)) return T('امبارح', 'Yesterday');
    return new Date(key + 'T12:00:00Z').toLocaleDateString(loc(), { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  }
  /** "3 min", "2 h 10", "4 days" -- a duration, no direction. */
  function span(ms) {
    const m = Math.max(0, Math.round(ms / 60000));
    if (m < 1) return T('أقل من دقيقة', 'under a minute');
    if (m < 60) return m + T(' د', ' min');
    const h = Math.floor(m / 60);
    if (h < 24) return h + T(' س', ' h') + (m % 60 && h < 6 ? ' ' + (m % 60) + T(' د', 'm') : '');
    const d = Math.floor(h / 24);
    return d === 1 ? T('يوم', '1 day') : d === 2 ? T('يومين', '2 days') : d + T(' أيام', ' days');
  }
  function ago(iso) { return iso ? T('من ', '') + span(Date.now() - new Date(iso)) + T('', ' ago') : ''; }
  /** When a next step is due, in words. */
  function due(iso) {
    const d = new Date(iso);
    const late = d < new Date();
    if (late) return T('متأخر ', 'late by ') + span(Date.now() - d);
    return dateWord(cairoDay(d)) + ' ' + hhmm(d);
  }
  /** A Cairo wall-clock time, as a Date. Egypt moves its clocks, so the
      offset is read for that day rather than assumed. */
  function cairoAt(key, hm) {
    const guess = new Date(key + 'T' + (hm || '11:00') + ':00Z');
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour12: false, hour: '2-digit', minute: '2-digit', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(guess);
    const get = function (t) { return Number((parts.find(function (p) { return p.type === t; }) || {}).value); };
    const asIf = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour') % 24, get('minute'));
    return new Date(guess.getTime() - (asIf - guess.getTime()));
  }
  /* The customer's form offers a part of the day, not an hour. It has to
     land somewhere on the calendar: the start of that part. */
  const PART = { any: '12:00', morning: '10:00', afternoon: '13:00', evening: '17:00' };
  const PART_AR = { any: 'أي وقت', morning: 'الصبح', afternoon: 'بعد الضهر', evening: 'بالليل' };
  function clockOf(t) { return PART[t] || (/^\d{2}:\d{2}/.test(t || '') ? t.slice(0, 5) : '12:00'); }
  function timeOf(t) { return PART[t] ? T(PART_AR[t], t === 'any' ? 'any time' : t) : (t || ''); }
  /** The five quick choices every reference CRM offers for "when next". */
  function quickWhen(k) {
    const now = new Date();
    const today = cairoDay(now);
    if (k === '2h')  return new Date(now.getTime() + 2 * 3600e3);
    if (k === 'eve') return cairoAt(today, '19:00') > now ? cairoAt(today, '19:00') : cairoAt(addDays(today, 1), '11:00');
    if (k === 'tom') return cairoAt(addDays(today, 1), '11:00');
    if (k === '3d')  return cairoAt(addDays(today, 3), '11:00');
    if (k === 'wk')  return cairoAt(addDays(today, 7), '11:00');
    return null;
  }
  const QUICK = [
    ['2h',  'بعد ساعتين', 'In 2 hours'],
    ['eve', 'بالليل 7', 'Tonight 7pm'],
    ['tom', 'بكرة 11 الصبح', 'Tomorrow 11am'],
    ['3d',  'بعد 3 أيام', 'In 3 days'],
    ['wk',  'الأسبوع الجاي', 'Next week']
  ];
  /** For <input type=datetime-local>, in Cairo time. */
  function localValue(d) {
    if (!d) return '';
    const p = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(d);
    const g = function (t) { return (p.find(function (x) { return x.type === t; }) || {}).value; };
    return g('year') + '-' + g('month') + '-' + g('day') + 'T' + (g('hour') === '24' ? '00' : g('hour')) + ':' + g('minute');
  }
  function fromLocal(v) {
    if (!v) return null;
    const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(v);
    return m ? cairoAt(m[1], m[2]) : null;
  }

  /* --------------------------------------------------------------------
     MONEY AND PHONES
     ------------------------------------------------------------------ */
  function money(n, rent) {
    n = Number(n);
    if (!isFinite(n) || n <= 0) return '';
    let s;
    if (n >= 1e6) s = (Math.round(n / 1e4) / 100).toString().replace(/\.0+$/, '') + T(' مليون', 'M');
    else if (n >= 1e3) s = Math.round(n / 1e3) + T(' ألف', 'K');
    else s = String(Math.round(n));
    return rent ? s + T(' / شهر', ' / mo') : s;
  }
  function digits(ph) { return String(ph || '').replace(/[^\d+]/g, ''); }
  function telHref(ph) { return 'tel:' + digits(ph); }

  /* --------------------------------------------------------------------
     STATE
     ------------------------------------------------------------------ */
  const S = {
    me: null, rows: [], loaded: false, err: null,
    scope: 'mine',        // mine | team | free
    tile: null,           // late | today | soon | null
    list: 'open',         // see LISTS
    q: '',
    view: 'board',
    open: null,           // the client in the drawer
    story: null,
    busy: false
  };
  const ROOT = {};

  function myLabel() { return String((S.me && S.me.label) || '').trim().toLowerCase(); }
  function isMine(r) { return String(r.assigned_to || '').trim().toLowerCase() === myLabel(); }
  function isFree(r) { return !String(r.assigned_to || '').trim(); }
  function seesAll() { return !!(S.me && S.me.may && S.me.may.see_all); }
  function editsOthers() { return !!(S.me && S.me.may && S.me.may.edit_others); }
  function mateName(label) {
    const l = String(label || '').trim().toLowerCase();
    if (!l) return '';
    const m = ((S.me && S.me.mates) || []).find(function (x) { return String(x.label || '').trim().toLowerCase() === l; });
    if (!m) return label;
    return T(m.name_ar || m.name_en, m.name_en || m.name_ar);
  }
  function firstName(r) { return String(r.name || '').replace(/^TEST\s+/, '').trim().split(/\s+/)[0] || ''; }
  function byId(id) { return S.rows.find(function (r) { return Number(r.id) === Number(id); }); }

  function inScope(r) {
    if (S.scope === 'team') return true;
    if (S.scope === 'free') return isFree(r);
    return isMine(r) || isFree(r);
  }

  /* --------------------------------------------------------------------
     WHAT IS DUE
     ------------------------------------------------------------------ */
  /** One row per thing somebody has to do, with its colour. */
  function agenda(rows) {
    const now = new Date();
    const today = cairoDay(now);
    const soonEnd = addDays(today, 7);
    const out = [];
    rows.forEach(function (r) {
      if (!OPEN[r.status]) return;
      if (r.next_at) {
        const at = new Date(r.next_at);
        const key = cairoDay(at);
        out.push({
          kind: 'next', r: r, at: at, key: key,
          when: at < now ? 'late' : key === today ? 'today' : key <= soonEnd ? 'soon' : 'later'
        });
      }
      if (r.visit_date && /^(asked|confirmed|moved)$/.test(r.visit_state || '')) {
        const key = String(r.visit_date).slice(0, 10);
        const at = cairoAt(key, clockOf(r.visit_time));
        out.push({
          kind: 'visit', r: r, at: at, key: key,
          when: key < today ? 'late' : key === today ? 'today' : key <= soonEnd ? 'soon' : 'later'
        });
      }
    });
    out.sort(function (a, b) { return a.at - b.at; });
    return out;
  }

  function dot(r) {
    if (!OPEN[r.status]) return 'none';
    if (!r.next_at) return 'none';
    const at = new Date(r.next_at);
    if (at < new Date()) return 'late';
    return cairoDay(at) === cairoDay(new Date()) ? 'today' : 'ok';
  }
  function idleDays(r) {
    const t = r.last_touch_at || r.handled_at || r.created_at;
    return t ? Math.floor((Date.now() - new Date(t)) / 864e5) : 0;
  }
  function waiting(r) { return r.status === 'new' && !r.first_reply_at; }
  function waitTone(r) {
    const m = (Date.now() - new Date(r.created_at)) / 60000;
    return m < 5 ? 'ok' : m < 30 ? 'warn' : 'bad';
  }

  /* --------------------------------------------------------------------
     SMART LISTS (Follow Up Boss)
     ------------------------------------------------------------------ */
  const LISTS = [
    ['open',    'كل المفتوح', 'All open',          function (r) { return !!OPEN[r.status]; }],
    ['waiting', 'محدش رد', 'No reply yet',          waiting],
    ['late',    'متأخرين', 'Overdue',               function (r) { return OPEN[r.status] && r.next_at && new Date(r.next_at) < new Date(); }],
    ['nonext',  'من غير خطوة جاية', 'No next step', function (r) { return OPEN[r.status] && r.status !== 'new' && !r.next_at; }],
    ['hot',     'سخن', 'Hot',                       function (r) { return OPEN[r.status] && r.temperature === 'hot'; }],
    ['visits',  'معاينات الأسبوع', 'Viewings this week', function (r) {
      if (!r.visit_date || !/^(asked|confirmed|moved)$/.test(r.visit_state || '')) return false;
      const t = cairoDay(new Date());
      const k = String(r.visit_date).slice(0, 10);
      return k >= t && k <= addDays(t, 7);
    }],
    ['stale',   'ساكتين 7 أيام', 'Quiet 7 days',    function (r) { return OPEN[r.status] && idleDays(r) >= 7; }],
    ['won',     'اتباعت', 'Won',                    function (r) { return r.status === 'won'; }],
    ['lost',    'ضاعت', 'Lost',                     function (r) { return r.status === 'lost'; }]
  ];

  function search(r) {
    const q = S.q.trim().toLowerCase();
    if (!q) return true;
    const qd = q.replace(/\D/g, '');
    const hay = [r.name, r.property_code, r.message, r.next_step, r.assigned_to].join(' ').toLowerCase();
    if (hay.indexOf(q) !== -1) return true;
    return qd.length >= 3 && digits(r.phone).replace(/\D/g, '').indexOf(qd) !== -1;
  }

  /* --------------------------------------------------------------------
     LOADING
     ------------------------------------------------------------------ */
  let refreshTimer = null;
  let tickTimer = null;

  function load(quiet) {
    if (!C || !C.atDesk || !C.atDesk()) return Promise.resolve();
    if (!quiet) S.err = null;
    return Promise.all([C.deskMe(), C.deskLeads('all', 500)]).then(function (res) {
      const me = res[0], leads = res[1];
      if (!me || !me.ok) { S.err = me && me.why || 'offline'; render(); return; }
      if (!leads || !leads.ok) { S.err = leads && leads.why || 'offline'; render(); return; }
      S.me = me;
      S.rows = leads.rows || [];
      S.loaded = true;
      S.err = null;
      if (!S.scopeSet) {
        S.scopeSet = true;
        /* A supervisor's first view is the whole team: that is what they
           opened the page to see. A consultant's is their own desk. */
        S.scope = seesAll() ? 'team' : 'mine';
      }
      render();
      /* The open card is redrawn with the fresh data -- unless somebody
         has started filling it in. A refresh that wipes a half-written
         note is worse than a card that is a minute old. */
      if (S.open && ROOT.drawer && !ROOT.drawer.hidden && !S.dirty) drawDrawer();
    });
  }

  /* --------------------------------------------------------------------
     THE HEADER: hello, the date, the day in one sentence
     ------------------------------------------------------------------ */
  function drawHead() {
    const hello = $('#ws-hello'), line = $('#ws-line'), date = $('#ws-date');
    if (!hello) return;
    const now = new Date();
    const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hour12: false }).format(now));
    const nm = S.me ? String(T(S.me.name_ar, S.me.name_en) || '').split(/\s+/)[0] : '';
    hello.textContent = (h < 12 ? T('صباح الخير', 'Good morning') : h < 17 ? T('يومك سعيد', 'Good afternoon') : T('مساء الخير', 'Good evening')) +
      (nm ? T(' يا ', ', ') + nm : '');
    if (date) date.textContent = now.toLocaleDateString(loc(), { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' });
    if (!line) return;
    if (!S.loaded) { line.textContent = ''; return; }

    const rows = S.rows.filter(function (r) { return S.scope === 'team' ? true : isMine(r) || isFree(r); });
    const ag = agenda(rows);
    const late = ag.filter(function (a) { return a.when === 'late'; }).length;
    const todayN = ag.filter(function (a) { return a.when === 'today'; }).length;
    const visits = ag.filter(function (a) { return a.when === 'today' && a.kind === 'visit'; }).length;
    const wait = rows.filter(waiting).sort(function (a, b) { return new Date(a.created_at) - new Date(b.created_at); });
    const bits = [];
    if (todayN) bits.push(T('عندك ' + (todayN === 1 ? 'حاجة واحدة' : todayN === 2 ? 'حاجتين' : todayN > 10 ? todayN + ' حاجة' : todayN + ' حاجات') + ' النهارده', 'You have ' + todayN + (todayN === 1 ? ' thing today' : ' things today')) +
      (visits ? T(' منهم ', ', ') + visits + T(visits === 1 ? ' معاينة' : ' معاينات', visits === 1 ? ' viewing' : ' viewings') : ''));
    if (late) bits.push(late + T(late === 1 ? ' متأخرة' : ' متأخرين', ' overdue'));
    if (wait.length) bits.push(wait.length + T(wait.length === 1 ? ' عميل مستني أول رد' : ' عملاء مستنيين أول رد', ' waiting for a first reply') +
      T('، أقدمهم ', ', the oldest wrote ') + ago(wait[0].created_at));
    line.textContent = bits.length
      ? bits.join(T('، و', '; ')) + T('.', '.')
      : T('مفيش حاجة متأخرة ولا حد مستني. لو حد اتصل دوس «عميل جديد»، ولو اتفقت على حاجة دوس «معاد جديد».',
          'Nothing late, nobody waiting. When somebody calls press "New client"; when you agree on something press "New appointment".');
  }

  /* --------------------------------------------------------------------
     TODAY
     ------------------------------------------------------------------ */
  function scopeBar() {
    const opts = [['mine', 'بتوعي', 'Mine']];
    if (seesAll()) opts.push(['team', 'الفريق كله', 'Whole team']);
    opts.push(['free', 'من غير صاحب', 'Unclaimed']);
    return '<div class="seg" role="group" aria-label="' + esc(T('بتوع مين', 'Whose')) + '">' +
      opts.map(function (o) {
        return '<button type="button" class="seg__b" data-scope="' + o[0] + '" aria-pressed="' + (S.scope === o[0]) + '">' + esc(T(o[1], o[2])) + '</button>';
      }).join('') + '</div>';
  }

  function tile(key, n, label, sub, tone, ic) {
    return '<button type="button" class="ktile ktile--' + tone + '" data-tile="' + key + '" aria-pressed="' + (S.tile === key) + '">' +
      '<span class="ktile__ic">' + icon(ic) + '</span>' +
      '<span class="ktile__n">' + n + '</span>' +
      '<span class="ktile__l">' + esc(label) + '</span>' +
      (sub ? '<span class="ktile__s">' + esc(sub) + '</span>' : '') +
    '</button>';
  }

  function acts(r, opts) {
    opts = opts || {};
    const out = [];
    if (r.phone) {
      out.push('<a class="ibtn" href="' + esc(telHref(r.phone)) + '" data-contact="call" data-id="' + r.id + '" title="' + esc(T('اتصل', 'Call')) + '">' + icon('phone') + '<span>' + esc(T('اتصل', 'Call')) + '</span></a>');
      out.push('<a class="ibtn ibtn--wa" href="' + esc(waFor(r, opts.tpl || 'first')) + '" target="_blank" rel="noopener" data-contact="whatsapp" data-id="' + r.id + '" title="WhatsApp">' + icon('whatsapp') + '<span>' + esc(T('واتساب', 'WhatsApp')) + '</span></a>');
    }
    out.push('<button type="button" class="ibtn ibtn--go" data-open="' + r.id + '" data-log="1">' + icon('check') + '<span>' + esc(T('سجّل', 'Log')) + '</span></button>');
    if (opts.later && OPEN[r.status]) {
      out.push('<span class="later"><button type="button" class="ibtn" data-later="' + r.id + '" aria-expanded="false">' + icon('clock') + '<span>' + esc(T('أجّل', 'Later')) + '</span></button>' +
        '<span class="later__menu" hidden>' + QUICK.map(function (q) {
          return '<button type="button" data-postpone="' + q[0] + '" data-id="' + r.id + '">' + esc(T(q[1], q[2])) + '</button>';
        }).join('') + '</span></span>');
    }
    if (opts.take && isFree(r)) {
      out.push('<button type="button" class="ibtn" data-take="' + r.id + '">' + icon('user') + '<span>' + esc(T('هتابعه أنا', 'I will follow up')) + '</span></button>');
    }
    return '<div class="acts">' + out.join('') + '</div>';
  }

  function tempChip(r) {
    return r.temperature ? '<span class="tchip tchip--' + r.temperature + '">' + esc(pick(TEMP, r.temperature)) + '</span>' : '';
  }
  function what(r) {
    const bits = [];
    if (r.property_code) bits.push(T('كود ', 'Unit ') + r.property_code);
    if (r.beds) bits.push(r.beds + T(' غرف', ' bd'));
    const m = money(r.budget, r.purpose === 'rent');
    if (m) bits.push(m);
    return bits.join(' · ');
  }

  function waitRow(r) {
    const tone = waitTone(r);
    return '<li class="wrow2" data-row="' + r.id + '">' +
      '<span class="clock clock--' + tone + '" data-since="' + esc(r.created_at) + '">' + esc(span(Date.now() - new Date(r.created_at))) + '</span>' +
      '<div class="wrow2__main">' +
        '<button type="button" class="wrow2__name" data-open="' + r.id + '">' + esc(r.name || T('بدون اسم', 'No name')) + '</button>' +
        '<span class="wrow2__sub">' + esc([pick(FORM, r.form || 'site'), what(r)].filter(Boolean).join(' · ')) + '</span>' +
        (r.message ? '<span class="wrow2__msg">\u201C' + esc(String(r.message).slice(0, 140)) + '\u201D</span>' : '') +
      '</div>' +
      acts(r, { tpl: 'first', take: true }) +
    '</li>';
  }

  function agendaRow(a) {
    const r = a.r;
    const tone = a.when === 'late' ? 'late' : a.when === 'today' ? 'today' : 'ok';
    const whenTxt = a.when === 'late'
      ? (a.kind === 'visit' ? T('معاينة فاتت', 'Viewing passed') : T('متأخر ', 'Late ') + span(Date.now() - a.at))
      : (a.when === 'today' ? '' : dateWord(a.key) + ' ') + hhmm(a.at);
    const title = a.kind === 'visit'
      ? T('معاينة', 'Viewing') + (r.property_code ? T(' · كود ', ' · unit ') + r.property_code : '') + (r.visit_state ? ' · ' + pick(VISIT, r.visit_state) : '')
      : (r.next_step || T('متابعة', 'Follow up'));
    let extra = '';
    if (a.kind === 'visit') {
      extra = '<div class="acts acts--visit">' +
        ['done', 'no_show', 'moved'].map(function (st) {
          return '<button type="button" class="ibtn' + (st === 'done' ? ' ibtn--go' : '') + '" data-visit="' + st + '" data-id="' + r.id + '">' + esc(pick(VISIT, st)) + '</button>';
        }).join('') + '</div>';
    }
    return '<li class="arow arow--' + tone + '" data-row="' + r.id + '">' +
      '<span class="arow__time"><i class="sdot sdot--' + tone + '"></i>' + esc(whenTxt) + '</span>' +
      '<div class="arow__main">' +
        '<span class="arow__what">' + icon(a.kind === 'visit' ? 'key' : 'phone') + esc(title) + '</span>' +
        '<span class="arow__who"><button type="button" class="linkish" data-open="' + r.id + '">' + esc(r.name || T('بدون اسم', 'No name')) + '</button>' +
          tempChip(r) +
          '<span class="u-muted"> · ' + esc(pick(STAGE, r.status)) + (S.scope === 'team' && r.assigned_to ? ' · ' + esc(mateName(r.assigned_to)) : '') + '</span></span>' +
      '</div>' +
      acts(r, { tpl: a.kind === 'visit' ? 'visit' : 'follow', later: a.kind === 'next' }) +
      extra +
    '</li>';
  }

  function drawToday() {
    const host = ROOT.today;
    if (!host) return;
    if (!S.loaded) { host.innerHTML = state(); return; }

    const rows = S.rows.filter(inScope);
    const ag = agenda(rows);
    const n = { late: 0, today: 0, soon: 0 };
    ag.forEach(function (a) { if (n[a.when] !== undefined) n[a.when]++; });
    const wait = rows.filter(waiting).sort(function (a, b) { return new Date(a.created_at) - new Date(b.created_at); });

    let list = ag.filter(function (a) { return S.tile ? a.when === S.tile : (a.when === 'late' || a.when === 'today'); });
    const heading = S.tile === 'soon' ? T('الأيام الجاية', 'Coming up') : S.tile === 'late' ? T('متأخرين', 'Overdue') : S.tile === 'today' ? T('النهارده', 'Today') : T('المتأخر واللي النهارده', 'Overdue and today');

    host.innerHTML =
      '<div class="ws-bar">' + scopeBar() + '</div>' +
      '<div class="ktiles ktiles--3">' +
        tile('late', n.late, T('متأخرين', 'Overdue'), T('معاد عدّى ومحدش عمل حاجة', 'Due and not done'), n.late ? 'bad' : 'calm', 'clock') +
        tile('today', n.today, T('النهارده', 'Today'), T('متابعات ومعاينات', 'Follow-ups and viewings'), n.today ? 'warn' : 'calm', 'calendar') +
        tile('soon', n.soon, T('الأسبوع الجاي', 'Next 7 days'), T('متخطط ومتسجّل', 'Planned'), 'ok', 'list') +
      '</div>' +
      '<div class="wsgrid">' +
        '<section class="panel panel--wait">' +
          '<header class="panel__h"><h2>' + esc(T('مستنيين أول رد', 'Waiting for a first reply')) + '</h2><b class="cnt">' + wait.length + '</b></header>' +
          '<p class="panel__note">' + esc(T('الأقدم فوق. اللي بيرد في أول 5 دقايق بيكسب العميل — الساعة بتصفر بعد 5 وتحمر بعد 30.', 'Oldest first. Whoever answers inside five minutes usually wins the client \u2014 the clock turns amber at 5 and red at 30.')) + '</p>' +
          (wait.length ? '<ul class="wlist2">' + wait.map(waitRow).join('') + '</ul>'
            : '<p class="wsempty">' + icon('checkcircle') + esc(T('كل اللي كتبوا اترد عليهم.', 'Everyone who wrote in has had a reply.')) + '</p>') +
        '</section>' +
        '<section class="panel panel--agenda">' +
          '<header class="panel__h"><h2>' + esc(heading) + '</h2><b class="cnt">' + list.length + '</b>' +
            (S.tile ? '<button type="button" class="linkish" data-tile="' + S.tile + '">' + esc(T('رجّع الكل', 'Show all')) + '</button>' : '') + '</header>' +
          (list.length ? '<ul class="alist">' + list.map(agendaRow).join('') + '</ul>'
            : '<p class="wsempty">' + icon('checkcircle') + esc(S.tile === 'soon' ? T('مفيش حاجة متخططة الأسبوع ده.', 'Nothing planned this week.') : T('مفيش حاجة متأخرة ولا عليها معاد النهارده.', 'Nothing overdue or due today.')) + '</p>') +
        '</section>' +
      '</div>';

    DARAK_TEAM.count('today', n.late + n.today + wait.length);
    DARAK.hydrateIcons(host);
  }

  function state() {
    if (S.err) {
      return '<div class="panel"><p class="wsempty">' + esc(why({ why: S.err })) + '</p>' +
        '<button type="button" class="btn btn--sm" data-reload>' + esc(T('جرّب تاني', 'Try again')) + '</button></div>';
    }
    return '<div class="skel"><span></span><span></span><span></span><span></span></div>';
  }

  /* --------------------------------------------------------------------
     CLIENTS: the board
     ------------------------------------------------------------------ */
  function card(r) {
    const d = dot(r);
    const idle = OPEN[r.status] ? idleDays(r) : 0;
    const next = r.next_at
      ? '<span class="card2__next card2__next--' + d + '"><i class="sdot sdot--' + d + '"></i>' + esc(due(r.next_at)) + (r.next_step ? ' · ' + esc(r.next_step) : '') + '</span>'
      : (OPEN[r.status]
          ? '<span class="card2__next card2__next--none"><i class="sdot sdot--none"></i>' + esc(waiting(r) ? T('محدش رد ', 'No reply ') + ago(r.created_at) : T('من غير خطوة جاية', 'No next step')) + '</span>'
          : (r.status === 'lost' && r.lost_reason ? '<span class="card2__next card2__next--none">' + esc(r.lost_reason) + '</span>' : ''));
    const who = r.assigned_to ? mateName(r.assigned_to) : T('من غير صاحب', 'Unclaimed');
    return '<article class="card2' + (idle >= 7 ? ' card2--stale' : '') + '" data-card="' + r.id + '" tabindex="0">' +
      '<div class="card2__top"><b class="card2__name">' + esc(r.name || T('بدون اسم', 'No name')) + '</b>' + tempChip(r) + '</div>' +
      (what(r) ? '<span class="card2__what">' + esc(what(r)) + '</span>' : '') +
      next +
      '<div class="card2__foot"><span class="face" title="' + esc(who) + '">' + esc(String(who).trim().charAt(0) || '?') + '</span>' +
        '<span class="card2__who">' + esc(who) + '</span>' +
        (idle >= 3 && OPEN[r.status] ? '<span class="card2__idle" title="' + esc(T('آخر تواصل', 'Last contact')) + '">' + icon('clock') + esc(span(idle * 864e5)) + '</span>' : '') +
      '</div>' +
    '</article>';
  }

  /* An empty column says what belongs in it, not only "drop here". */
  const HERE = {
    'new':   ['اللي لسه محدش كلّمه', 'Nobody has spoken to them yet'],
    working: ['كلّمته وبتدوّر له على حاجة تناسبه', 'You have spoken and are looking for them'],
    viewing: ['هيشوف وحدة أو شافها', 'Seeing a unit, or has seen one'],
    offer:   ['عرض سعر أو بيتفاوض', 'Made an offer or negotiating'],
    won:     ['اشترى أو أجّر', 'Bought or rented'],
    lost:    ['صرف نظر. هتكتب السبب', 'Not going ahead. You write why']
  };
  function drawClients() {
    const host = ROOT.clients;
    if (!host) return;
    if (!S.loaded) { host.innerHTML = state(); return; }

    const base = S.rows.filter(inScope).filter(search);
    const L = LISTS.find(function (l) { return l[0] === S.list; }) || LISTS[0];
    const rows = base.filter(L[3]);

    const chips = LISTS.map(function (l) {
      const c = base.filter(l[3]).length;
      return '<button type="button" class="chip2' + (l[0] === 'late' || l[0] === 'waiting' ? (c ? ' chip2--alert' : '') : '') + '" data-list="' + l[0] + '" aria-pressed="' + (S.list === l[0]) + '">' +
        esc(T(l[1], l[2])) + '<b>' + c + '</b></button>';
    }).join('');

    let body;
    if (S.view === 'list') {
      body = rows.length ? '<div class="tablewrap"><table class="ctable"><thead><tr>' +
        [T('العميل', 'Client'), T('المرحلة', 'Stage'), T('الخطوة الجاية', 'Next step'), T('مع مين', 'Owner'), T('آخر تواصل', 'Last contact'), T('وصل', 'Arrived')].map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('') +
        '</tr></thead><tbody>' + rows.map(function (r) {
          const d = dot(r);
          return '<tr data-open="' + r.id + '" tabindex="0">' +
            '<td><b>' + esc(r.name || '—') + '</b> ' + tempChip(r) + '<br><span class="u-muted u-small" dir="ltr">' + esc(r.phone || '') + '</span></td>' +
            '<td><span class="stg stg--' + r.status + '">' + esc(pick(STAGE, r.status)) + '</span></td>' +
            '<td>' + (r.next_at ? '<i class="sdot sdot--' + d + '"></i> ' + esc(due(r.next_at)) + (r.next_step ? '<br><span class="u-small u-muted">' + esc(r.next_step) + '</span>' : '') : '<span class="u-muted">—</span>') + '</td>' +
            '<td>' + esc(r.assigned_to ? mateName(r.assigned_to) : T('من غير صاحب', 'Unclaimed')) + '</td>' +
            '<td>' + esc(r.last_touch_at ? ago(r.last_touch_at) : '—') + '</td>' +
            '<td>' + esc(ago(r.created_at)) + '</td></tr>';
        }).join('') + '</tbody></table></div>'
        : '<p class="wsempty">' + esc(T('مفيش عملاء هنا.', 'No clients here.')) + '</p>';
    } else {
      /* All six columns, always: won and lost are where a card is dropped
         to close it, even when the list on show is only the open ones. */
      const cols = STAGES;
      body = '<div class="board">' + cols.map(function (s) {
        /* Under "all open", the won and lost columns still show who was
           won and lost -- a column reading 0 beside a chip reading 1 is
           a page contradicting itself. */
        const inCol = (S.list === 'open' && !OPEN[s] ? base : rows).filter(function (r) { return r.status === s; });
        const val = inCol.reduce(function (sum, r) { return sum + (r.purpose === 'rent' ? 0 : (Number(r.budget) || 0)); }, 0);
        return '<section class="bcol bcol--' + s + '" data-col="' + s + '">' +
          '<header class="bcol__h"><span class="stg stg--' + s + '">' + esc(pick(STAGE, s)) + '</span><b>' + inCol.length + '</b>' +
            (val ? '<span class="bcol__v">' + esc(money(val)) + '</span>' : '') + '</header>' +
          '<div class="bcol__list">' + (inCol.length ? inCol.map(card).join('') : '<p class="bcol__empty">' + esc(HERE[s] ? T(HERE[s][0], HERE[s][1]) : '') + '</p>') + '</div>' +
          (s === 'new' ? '<button type="button" class="bcol__add" data-cadd>' + icon('plus') + '<span>' + esc(T('ضيف عميل', 'Add a client')) + '</span></button>' : '') +
        '</section>';
      }).join('') + '</div>';
    }

    host.innerHTML =
      '<div class="ws-bar"><button type="button" class="btn btn--sm btn--gold" data-cadd>' + icon('plus') + '<span>' + esc(T('ضيف عميل', 'Add a client')) + '</span></button>' + scopeBar() +
        '<label class="find2">' + icon('search') + '<input type="search" data-q value="' + esc(S.q) + '" placeholder="' + esc(T('اسم، رقم، كود وحدة', 'Name, phone, unit code')) + '" autocomplete="off"></label>' +
        '<div class="seg"><button type="button" class="seg__b" data-view="board" aria-pressed="' + (S.view === 'board') + '">' + icon('grid') + esc(T('لوحة', 'Board')) + '</button>' +
          '<button type="button" class="seg__b" data-view="list" aria-pressed="' + (S.view === 'list') + '">' + icon('list') + esc(T('جدول', 'Table')) + '</button></div>' +
      '</div>' +
      '<div class="chips2" role="group" aria-label="' + esc(T('قوايم جاهزة', 'Smart lists')) + '">' + chips + '</div>' +
      '<p class="u-small u-muted board__hint">' + esc(rows.length + (S.view === 'list'
        ? T(' عميل · دوس على أي صف يفتح العميل', ' clients · click a row to open the client')
        : T(' عميل · دوس على الكارت يفتح، أو امسكه واسحبه لعمود تاني (على الموبايل: ثبّت صباعك عليه ثانية)', ' clients · press a card to open it, or hold it and drag it to another column (on a phone: keep your finger on it for a second)'))) + '</p>' +
      body;

    const qi = $('[data-q]', host);
    if (qi && S.focusQ) { qi.focus(); qi.setSelectionRange(qi.value.length, qi.value.length); S.focusQ = false; }
    DARAK_TEAM.count('clients', S.rows.filter(inScope).filter(function (r) { return OPEN[r.status]; }).length);
    DARAK.hydrateIcons(host);
  }

  /* --------------------------------------------------------------------
     WHATSAPP, ALREADY WRITTEN (Property Finder's templates)
     ------------------------------------------------------------------ */
  function unitLine(r) {
    return r.property_code ? T('الوحدة كود ', 'unit ') + r.property_code : T('طلبك', 'your enquiry');
  }
  function unitUrl(r) {
    if (!DARAK.isListed(r.property_code)) return '';     // never send a client a page that is not there
    try { return new URL(DARAK.propertyUrl(r.property_code), location.href).href; } catch (e) { return ''; }
  }
  function waText(r, tpl) {
    const me = S.me ? String(T(S.me.name_ar, S.me.name_en) || '').split(/\s+/)[0] : '';
    const nm = firstName(r);
    const hi = T('أهلاً ' + nm + '، ', 'Hello ' + nm + ', ');
    const who = T('معاك ' + me + ' من دارك للتسويق العقاري. ', 'this is ' + me + ' from Darak Real Estate. ');
    const link = unitUrl(r);
    if (tpl === 'visit') {
      const when = r.visit_date ? dateWord(String(r.visit_date).slice(0, 10)) + (r.visit_time ? (PART[r.visit_time] ? ' ' : T(' الساعة ', ' at ')) + timeOf(r.visit_time) : '') : '';
      return hi + who + T('بأكد معاد معاينة ' + unitLine(r) + (when ? ' ' + when : '') + '. لو حصل أي تغيير ابعتلي هنا.',
                          'Confirming your viewing of ' + unitLine(r) + (when ? ' ' + when : '') + '. If anything changes, message me here.') + (link ? '\n' + link : '');
    }
    if (tpl === 'follow') {
      return hi + who + T('حبيت أطمّن عليك بخصوص ' + unitLine(r) + '. لسه بتدوّر؟ عندي اختيارات جديدة ممكن تعجبك.',
                          'Checking in about ' + unitLine(r) + '. Still looking? I have a few new options you may like.');
    }
    if (tpl === 'after') {
      return hi + T('شكراً إنك جيت المعاينة. إيه رأيك؟ لو حابب أبعتلك اختيارات قريبة في نفس الميزانية قولي.',
                    'thank you for coming to the viewing. What did you think? I can send similar options in the same budget.');
    }
    return hi + who + T('وصلني ' + unitLine(r) + '. إمتى يناسبك أكلمك دقيقتين؟', 'I have ' + unitLine(r) + '. When suits you for a two-minute call?') + (link ? '\n' + link : '');
  }
  function waFor(r, tpl) { return DARAK.waLink(waText(r, tpl), r.phone); }

  /* --------------------------------------------------------------------
     THE DRAWER: one client, everything
     ------------------------------------------------------------------ */
  function openDrawer(id, opts) {
    S.dirty = false;
    S.open = Number(id);
    S.openOpts = opts || {};
    S.story = null;
    ROOT.drawer.hidden = false;
    ROOT.scrim.hidden = false;
    document.body.classList.add('ws-locked');
    drawDrawer();
    C.deskLeadStory(S.open).then(function (r) {
      if (Number(S.open) !== Number(id)) return;
      S.story = r && r.ok ? r : { ok: false, why: r && r.why };
      if (r && r.ok && r.lead) {
        const i = S.rows.findIndex(function (x) { return Number(x.id) === Number(id); });
        if (i !== -1) S.rows[i] = Object.assign({}, S.rows[i], r.lead);
      }
      drawStory();
    });
    try { history.replaceState(null, '', '#lead=' + id); } catch (e) { }
  }
  function closeDrawer() {
    if (!ROOT.drawer || ROOT.drawer.hidden) return;
    ROOT.drawer.hidden = true;
    ROOT.scrim.hidden = true;
    document.body.classList.remove('ws-locked');
    S.open = null;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { }
  }

  function seg(name, map, keys, value) {
    return '<div class="seg seg--wrap" role="radiogroup">' + keys.map(function (k) {
      const v = map[k];
      return '<button type="button" class="seg__b" data-' + name + '="' + k + '" aria-pressed="' + (value === k) + '">' +
        (v[2] ? icon(v[2]) : '') + esc(T(v[0], v[1])) + '</button>';
    }).join('') + '</div>';
  }

  function drawDrawer() {
    const r = byId(S.open);
    const host = ROOT.drawerBody;
    if (!r) { host.innerHTML = '<p class="wsempty">' + esc(T('مش لاقي العميل ده.', 'Client not found.')) + '</p>'; return; }
    const mayEdit = r.may_edit !== false;
    const o = S.openOpts || {};
    const preHow = o.how || (r.status === 'new' ? 'call' : 'call');
    const preStatus = o.status || '';
    const unit = r.property_code ? '<a href="' + esc(DARAK.teamUnitUrl(r.property_code)) + '" target="_blank" rel="noopener">' + esc(T('كود ', 'Unit ') + r.property_code) + '</a>' : '';

    const mates = ((S.me && S.me.mates) || []);
    const who = r.assigned_to ? mateName(r.assigned_to) : T('من غير صاحب', 'Unclaimed');
    const whoCtl = (editsOthers() || (isFree(r)))
      ? '<select class="input input--sm" data-assign>' +
          (isFree(r) ? '<option value="">' + esc(T('من غير صاحب', 'Unclaimed')) + '</option>' : '') +
          mates.filter(function (m) { return editsOthers() || m.person === S.me.person; }).map(function (m) {
            const sel = String(m.label || '').trim().toLowerCase() === String(r.assigned_to || '').trim().toLowerCase();
            return '<option value="' + esc(m.person) + '"' + (sel ? ' selected' : '') + '>' + esc(T(m.name_ar, m.name_en)) + '</option>';
          }).join('') + '</select>'
      : '<b>' + esc(who) + '</b>';

    const d = dot(r);
    const nextBox = OPEN[r.status]
      ? '<div class="nextbox nextbox--' + d + '">' +
          '<span class="nextbox__l">' + esc(T('الخطوة الجاية', 'Next step')) + '</span>' +
          (r.next_at
            ? '<b><i class="sdot sdot--' + d + '"></i>' + esc(due(r.next_at)) + '</b><span>' + esc(r.next_step || '') + '</span>'
            : '<b><i class="sdot sdot--none"></i>' + esc(T('مفيش — حدد واحدة تحت', 'None \u2014 set one below')) + '</b>') +
          (mayEdit ? '<span class="nextbox__later">' + QUICK.map(function (q) {
            return '<button type="button" class="chip2 chip2--sm" data-postpone="' + q[0] + '" data-id="' + r.id + '">' + esc(T(q[1], q[2])) + '</button>';
          }).join('') + '</span>' : '') +
        '</div>'
      : '<div class="nextbox nextbox--closed"><b>' + esc(pick(STAGE, r.status)) + '</b>' + (r.lost_reason ? '<span>' + esc(r.lost_reason) + '</span>' : '') + '</div>';

    const asked = [
      r.message ? '<p class="asked__msg">\u201C' + esc(r.message) + '\u201D</p>' : '',
      '<dl class="facts">' +
        (unit ? '<dt>' + esc(T('الوحدة', 'Unit')) + '</dt><dd>' + unit + '</dd>' : '') +
        (r.budget ? '<dt>' + esc(T('الميزانية', 'Budget')) + '</dt><dd>' + esc(money(r.budget, r.purpose === 'rent')) + '</dd>' : '') +
        (r.beds ? '<dt>' + esc(T('الغرف', 'Bedrooms')) + '</dt><dd>' + esc(r.beds) + '</dd>' : '') +
        (r.purpose ? '<dt>' + esc(T('عايز', 'Wants')) + '</dt><dd>' + esc(r.purpose === 'rent' ? T('إيجار', 'To rent') : T('شراء', 'To buy')) + '</dd>' : '') +
        '<dt>' + esc(T('جه منين', 'Came from')) + '</dt><dd>' + esc(r.source && window.DARAK_DEALS ? DARAK_DEALS.source(r.source) : pick(FORM, r.form || 'site')) + '</dd>' +
        '<dt>' + esc(T('وصل', 'Arrived')) + '</dt><dd>' + esc(new Date(r.created_at).toLocaleString(loc(), { timeZone: TZ, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })) + '</dd>' +
        (r.first_reply_at && r.form !== 'desk' ? '<dt>' + esc(T('أول رد بعد', 'First reply after')) + '</dt><dd>' + esc(span(new Date(r.first_reply_at) - new Date(r.created_at))) + '</dd>' : '') +
        (r.touches ? '<dt>' + esc(T('اتكلمنا معاه', 'Contacts')) + '</dt><dd>' + esc(r.touches) + T(' مرة', '') + '</dd>' : '') +
      '</dl>'
    ].join('');

    const visit = OPEN[r.status] && mayEdit
      ? '<details class="dsec"' + (o.visit ? ' open' : '') + '><summary>' + icon('key') + esc(T('معاينة', 'Viewing')) +
          (r.visit_date && r.visit_state !== 'none' ? ' · ' + esc(dateWord(String(r.visit_date).slice(0, 10)) + (r.visit_time ? ' ' + timeOf(r.visit_time) : '') + ' · ' + pick(VISIT, r.visit_state)) : '') + '</summary>' +
          '<div class="vrow"><input class="input input--sm" type="date" data-vdate value="' + esc(r.visit_date ? String(r.visit_date).slice(0, 10) : '') + '">' +
          '<input class="input input--sm" type="time" data-vtime value="' + esc(/^\d/.test(r.visit_time || '') ? r.visit_time : '') + '">' +
          '<button type="button" class="btn btn--sm" data-vbook="' + r.id + '">' + esc(T('احجز وأكّد', 'Book & confirm')) + '</button></div>' +
          (r.visit_date && /^(asked|confirmed|moved)$/.test(r.visit_state || '') ? '<div class="acts">' +
            ['done', 'no_show', 'moved'].map(function (st) {
              return '<button type="button" class="ibtn' + (st === 'done' ? ' ibtn--go' : '') + '" data-visit="' + st + '" data-id="' + r.id + '">' + esc(pick(VISIT, st)) + '</button>';
            }).join('') +
            (r.phone ? '<a class="ibtn ibtn--wa" target="_blank" rel="noopener" href="' + esc(waFor(r, 'visit')) + '">' + icon('whatsapp') + esc(T('ابعت تأكيد', 'Send confirmation')) + '</a>' : '') +
          '</div>' : '') +
        '</details>'
      : '';

    /* A client who already has a step ahead keeps it unless it is
       changed: the form starts with it filled in, so saving a call does
       not demand a date that is already on the card. */
    const keepAt = r.next_at && new Date(r.next_at) > new Date() ? localValue(new Date(r.next_at)) : '';
    const form = mayEdit ? (
      '<form class="logf" data-logf novalidate>' +
        '<h3 class="logf__h">' + esc(T('سجّل اللي حصل', 'Log what happened')) + '</h3>' +
        '<div class="logf__row"><span class="logf__l">' + esc(T('حصل إزاي', 'How')) + '</span>' + seg('how', HOW, ['call', 'whatsapp', 'meeting', 'noanswer', 'note'], preHow) + '</div>' +
        '<label class="logf__row"><span class="logf__l">' + esc(T('قال إيه / اتفقتوا على إيه', 'What was said or agreed')) + '</span>' +
          '<textarea class="input" name="note" rows="2" placeholder="' + esc(T('مثلاً: عايز دور تاني، فيو جاردن، ميزانيته 7 مليون كاش', 'e.g. wants a second floor, garden view, 7M cash')) + '"></textarea></label>' +
        '<div class="logf__grid">' +
          '<label class="logf__row"><span class="logf__l">' + esc(T('المرحلة', 'Stage')) + '</span>' +
            '<select class="input input--sm" name="status">' +
              '<option value="">' + esc(T('زي ما هي', 'Keep') + ' (' + pick(STAGE, r.status) + ')') + '</option>' +
              STAGES.filter(function (s) { return s !== r.status; }).map(function (s) {
                return '<option value="' + s + '"' + (preStatus === s ? ' selected' : '') + '>' + esc(pick(STAGE, s)) + '</option>';
              }).join('') + '</select></label>' +
          '<div class="logf__row"><span class="logf__l">' + esc(T('جدّي قد إيه؟', 'How serious?')) + '</span>' + seg('temp', TEMP, ['hot', 'warm', 'cold'], r.temperature || '') + '</div>' +
        '</div>' +
        '<label class="logf__row" data-lostbox' + (preStatus === 'lost' ? '' : ' hidden') + '><span class="logf__l">' + esc(T('ضاعت ليه؟', 'Why was it lost?')) + '</span>' +
          '<select class="input input--sm" name="reason"><option value="">' + esc(T('اختار', 'Choose')) + '</option>' +
            LOST.map(function (l) { return '<option>' + esc(T(l[0], l[1])) + '</option>'; }).join('') +
          '</select></label>' +
        '<fieldset class="logf__next" data-nextbox' + (preStatus === 'won' || preStatus === 'lost' ? ' hidden' : '') + '>' +
          '<legend>' + esc(T('الخطوة الجاية — إمتى؟', 'Next step \u2014 when?')) + '</legend>' +
          '<div class="chips2 chips2--tight">' + QUICK.map(function (q) {
            return '<button type="button" class="chip2" data-quick="' + q[0] + '">' + esc(T(q[1], q[2])) + '</button>';
          }).join('') + '</div>' +
          '<div class="logf__grid"><input class="input input--sm" type="datetime-local" name="next_at" value="' + esc(keepAt) + '">' +
          '<input class="input input--sm" name="next_step" value="' + esc(keepAt ? (r.next_step || '') : '') + '" placeholder="' + esc(T('هتعمل إيه؟ مثلاً: يبعتله 3 شقق B12', 'What will you do? e.g. send 3 flats in B12')) + '"></div>' +
          (keepAt ? '<small class="u-muted">' + esc(T('دي الخطوة الجاية الحالية. غيّرها لو اتفقتوا على حاجة تانية.', 'This is the current next step. Change it if you agreed something else.')) + '</small>' : '') +
        '</fieldset>' +
        '<div class="logf__acts"><button class="btn" type="submit">' + esc(T('احفظ', 'Save')) + '</button>' +
          '<small class="err" data-logerr hidden></small></div>' +
      '</form>'
    ) : '<p class="note note--plain">' + esc(T('العميل ده مع ' + who + '. تقدر تشوفه بس مش تعدّل عليه.', 'This client is with ' + who + '. You can see it but not change it.')) + '</p>';

    host.innerHTML =
      '<header class="dr__h">' +
        '<div><h2 class="dr__name">' + esc(r.name || T('بدون اسم', 'No name')) + '</h2>' +
          '<p class="dr__sub">' + (r.phone ? '<span dir="ltr">' + esc(r.phone) + '</span> · ' : '') + '<span class="stg stg--' + r.status + '">' + esc(pick(STAGE, r.status)) + '</span> ' + tempChip(r) + '</p></div>' +
        '<button type="button" class="dr__x" data-close aria-label="' + esc(T('اقفل', 'Close')) + '">' + icon('close') + '</button>' +
      '</header>' +
      '<div class="dr__acts">' +
        (r.phone ? '<a class="btn btn--sm" href="' + esc(telHref(r.phone)) + '" data-contact="call" data-id="' + r.id + '">' + icon('phone') + esc(T('اتصل', 'Call')) + '</a>' +
          '<a class="btn btn--sm btn--wa" target="_blank" rel="noopener" href="' + esc(waFor(r, r.status === 'new' ? 'first' : (r.visit_state === 'done' ? 'after' : 'follow'))) + '" data-contact="whatsapp" data-id="' + r.id + '">' + icon('whatsapp') + esc(T('واتساب', 'WhatsApp')) + '</a>' +
          '<button type="button" class="btn btn--sm btn--ghost" data-copy="' + esc(r.phone) + '">' + icon('copy') + esc(T('انسخ الرقم', 'Copy number')) + '</button>' : '') +
        (mayEdit && OPEN[r.status] ? '<button type="button" class="btn btn--sm btn--gold" data-cevent="' + r.id + '">' + icon('calendar') + esc(T('معاد جديد', 'Appointment')) + '</button>' : '') +
        '<span class="dr__who">' + esc(T('مسؤول عنه: ', 'With: ')) + whoCtl + '</span>' +
      '</div>' +
      nextBox +
      (r.status === 'won' && mayEdit && fresh() ? '<button type="button" class="btn btn--sm btn--gold crm__deal" data-crmdeal>' + icon('handshake') + esc(T('سجّل الصفقة ومين اشتغل عليها', 'Write the deal and who worked on it')) + '</button>' : '') +
      form +
      visit +
      (OPEN[r.status] && window.DARAK_MATCH ? DARAK_MATCH.block(r, S.me) : '') +
      '<details class="dsec" open><summary>' + icon('file') + esc(T('طلب إيه', 'What they asked for')) + '</summary>' + asked + (mayEdit && fresh() ? editForm(r) : '') + '</details>' +
      '<section class="dsec dsec--story"><h3>' + icon('list') + esc(T('اللي حصل لحد دلوقتي', 'Everything so far')) + '</h3><div data-story>' +
        '<div class="skel"><span></span><span></span></div></div></section>';
    if (S.story) drawStory();
    DARAK.hydrateIcons(host);
    if (o.focusLog) { const t = $('textarea[name=note]', host); if (t) t.focus(); }
  }

  function fresh() { return !!(window.DARAK_TEAM && DARAK_TEAM.fresh && DARAK_TEAM.fresh()); }

  /* A client's details, to correct or complete. Folded away: most days
     nobody needs it, and the card is long enough. */
  function editForm(r) {
    const f = function (l, inner) { return '<label class="logf__row"><span class="logf__l">' + esc(l) + '</span>' + inner + '</label>'; };
    const i = function (n, v, x) { return '<input class="input input--sm" name="' + n + '" value="' + esc(v == null ? '' : v) + '" autocomplete="off"' + (x || '') + '>'; };
    return '<details class="crm__ed"><summary class="linkish">' + esc(T('عدّل أو كمّل البيانات', 'Correct or complete the details')) + '</summary><form data-crmedit novalidate><div class="logf__grid">' +
      f(T('الاسم', 'Name'), i('name', r.name)) + f(T('التليفون', 'Phone'), i('phone', r.phone, ' type="tel" dir="ltr"')) +
      f(T('شراء ولا إيجار', 'Buy or rent'), '<select class="input input--sm" name="purpose">' + [['', 'مقالش', 'Did not say'], ['sale', 'شراء', 'Buy'], ['rent', 'إيجار', 'Rent']].map(function (o) { return '<option value="' + o[0] + '"' + ((r.purpose === 'rent' ? 'rent' : r.purpose ? 'sale' : '') === o[0] ? ' selected' : '') + '>' + esc(T(o[1], o[2])) + '</option>'; }).join('') + '</select>') +
      f(T('الميزانية (ج)', 'Budget (EGP)'), i('budget', r.budget ? Number(r.budget).toLocaleString('en-US') : '', ' inputmode="numeric"')) + f(T('غرف', 'Bedrooms'), i('beds', r.beds, ' inputmode="numeric"')) + f(T('كود وحدة', 'Unit code'), i('code', r.property_code, ' inputmode="numeric" dir="ltr"')) +
      f(T('عرفنا منين', 'How they heard of us'), '<select class="input input--sm" name="source">' + DARAK_DEALS.options(DARAK_DEALS.SOURCE, r.source, T('مش عارف', 'Not sure')) + '</select>') + '</div>' +
      f(T('عايز إيه', 'What they want'), '<textarea class="input" name="message" rows="2">' + esc(r.message || '') + '</textarea>') +
      '<div class="logf__acts"><button class="btn btn--sm" type="submit">' + esc(T('احفظ البيانات', 'Save the details')) + '</button><small class="err" data-ederr hidden></small></div></form></details>';
  }
  function submitEdit(form) {
    const f = new FormData(form), id = S.open, n = function (v) { return String(v || '').replace(/[٠-٩]/g, function (c) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(c); }).replace(/[^\d.]/g, ''); }, go = $('[type=submit]', form);
    go.disabled = true;
    C.deskLeadEdit(id, { name: f.get('name'), phone: f.get('phone'), purpose: f.get('purpose'), budget: n(f.get('budget')), beds: n(f.get('beds')), code: n(f.get('code')), source: f.get('source'), message: f.get('message') }).then(function (r) {
      go.disabled = false;
      if (!r || !r.ok) { const e = $('[data-ederr]', form); e.textContent = r && r.why === 'empty' ? T('لازم اسم أو تليفون.', 'A name or a phone is needed.') : why(r); e.hidden = false; return; }
      DARAK.toast(T('اتحفظت', 'Saved'));
      load(true).then(function () { if (S.open === id) { drawDrawer(); refreshStory(); } });
    });
  }
  function writeDeal(r) {
    const unit = r.property_code || '';
    closeDrawer();
    DARAK_DEALS.form({ client: r.id, name: r.name || '', phone: r.phone || '', unit: unit, kind: r.purpose === 'rent' ? 'rent' : '', source: r.source || '' });
  }

  const SAY = {
    'lead-edit':   ['عدّل بيانات العميل', 'changed the client\u2019s details', 'file'],
    'deal-new':    ['سجّل صفقة', 'wrote a deal', 'handshake'],
    'lead-new':    ['سجّل العميل', 'wrote the client down', 'plus'],
    'lead-add':    ['سجّل العميل', 'wrote the client down', 'plus'],
    'lead-take':   ['خد العميل', 'took the client', 'user'],
    'lead-move':   ['نقل المرحلة', 'moved the stage', 'arrow'],
    'lead-visit':  ['المعاينة', 'viewing', 'key'],
    'lead-next':   ['غيّر الخطوة الجاية', 'changed the next step', 'clock'],
    'lead-assign': ['سلّم العميل', 'handed the client over', 'users'],
    'lead-log':    ['', '', 'check'],
    'auto-return': ['خده ومكلّمهوش، فرجع متاح للكل', 'took the client and never called, so it went back to everybody', 'clock'],
    'event-new':   ['حدد معاد', 'made an appointment', 'calendar'],
    'event-edit':  ['عدّل المعاد', 'changed the appointment', 'calendar'],
    'event-done':  ['المعاد تم', 'the appointment happened', 'checkcircle'],
    'event-cancel': ['المعاد اتلغى', 'cancelled the appointment', 'close']
  };
  function storyLine(a) {
    const m = a.meta || {};
    const s = SAY[a.what] || [a.what, a.what, 'check'];
    const nm = T(a.name_ar || a.name_en, a.name_en || a.name_ar);
    let head = a.what === 'lead-log' ? (HOW[m.how] ? pick(HOW, m.how) : T('تحديث', 'Update')) : T(s[0], s[1]);
    const bits = [];
    if (a.what !== 'lead-assign' && STAGE[m.to]) {
      bits.push(STAGE[m.from] ? pick(STAGE, m.from) + T(' \u2190 ', ' \u2192 ') + pick(STAGE, m.to) : pick(STAGE, m.to));
    }
    if (a.what === 'lead-visit' && (m.state || m.date)) bits.push([m.date, pick(VISIT, m.state)].filter(Boolean).join(' · '));
    if (a.what === 'lead-assign' && m.to) {
      const mt = ((S.me && S.me.mates) || []).find(function (x) { return x.person === m.to; });
      bits.push(T('لـ ', 'to ') + (mt ? T(mt.name_ar, mt.name_en) : m.to));
    }
    if (m.temp) bits.push(pick(TEMP, m.temp));
    if (m.reason) bits.push(T('السبب: ', 'Why: ') + m.reason);
    if (m.next_at) bits.push(T('الجاية: ', 'Next: ') + dateWord(cairoDay(new Date(m.next_at))) + ' ' + hhmm(m.next_at) + (m.next_step ? ' \u2014 ' + m.next_step : ''));
    return '<li class="story__i">' +
      '<span class="story__ic">' + icon(a.what === 'lead-log' && HOW[m.how] ? HOW[m.how][2] : s[2]) + '</span>' +
      '<div><b>' + esc(head) + '</b> <span class="u-muted">' + esc(T('· ', '· ') + nm + ' · ' + ago(a.at)) + '</span>' +
        (m.note ? '<p class="story__note">' + esc(m.note) + '</p>' : '') +
        (bits.length ? '<p class="story__bits">' + esc(bits.join(' · ')) + '</p>' : '') +
      '</div></li>';
  }
  function drawStory() {
    const box = $('[data-story]', ROOT.drawerBody);
    if (!box) return;
    const r = byId(S.open);
    if (!S.story) return;
    if (!S.story.ok) { box.innerHTML = '<p class="u-muted u-small">' + esc(why(S.story)) + '</p>'; return; }
    const items = (S.story.story || []).map(storyLine);
    items.push('<li class="story__i story__i--first"><span class="story__ic">' + icon('mail') + '</span><div><b>' +
      esc(r && r.form === 'desk' ? T('اتصل', 'Phoned in') : T('كتب لنا', 'Wrote in')) + '</b> <span class="u-muted">· ' + esc(r ? ago(r.created_at) : '') + '</span>' +
      (r && r.message ? '<p class="story__note">' + esc(r.message) + '</p>' : '') + '</div></li>');
    box.innerHTML = '<ol class="story">' + items.join('') + '</ol>';
    DARAK.hydrateIcons(box);
  }

  /* --------------------------------------------------------------------
     A NEW CLIENT -- "someone called"
     ------------------------------------------------------------------ */
  function openNew(prefill) {
    const box = ROOT.newBox;
    box.hidden = false;
    ROOT.scrim.hidden = false;
    document.body.classList.add('ws-locked');
    const f = $('form', box);
    f.reset();
    $('[data-newerr]', box).hidden = true;
    $('[data-dup]', box).hidden = true;
    $$('[data-temp]', box).forEach(function (b) { b.setAttribute('aria-pressed', 'false'); });
    $$('[data-quick]', box).forEach(function (b) { b.setAttribute('aria-pressed', 'false'); });
    if (prefill) { const n = f.querySelector('[name=phone]'); if (n) n.value = prefill; }
    f.querySelector('[name=name]').focus();
  }
  function closeNew() {
    ROOT.newBox.hidden = true;
    if (ROOT.drawer.hidden) { ROOT.scrim.hidden = true; document.body.classList.remove('ws-locked'); }
  }

  function buildLayer() {
    if (ROOT.layer) return;
    const layer = document.createElement('div');
    layer.className = 'ws-layer';
    layer.innerHTML =
      '<div class="scrim" hidden data-scrim></div>' +
      '<aside class="drawer2" hidden role="dialog" aria-modal="true"><div class="drawer2__body"></div></aside>' +
      '<div class="modal2" hidden role="dialog" aria-modal="true">' +
        '<form class="modal2__card" novalidate>' +
          '<header class="dr__h"><h2 class="dr__name" data-t="new-h"></h2><button type="button" class="dr__x" data-closenew aria-label="' + esc(T('اقفل', 'Close')) + '">' + icon('close') + '</button></header>' +
          '<p class="u-small u-muted" data-t="new-p"></p>' +
          '<div class="logf__grid">' +
            '<label class="logf__row"><span class="logf__l" data-t="name"></span><input class="input" name="name" autocomplete="off"></label>' +
            '<label class="logf__row"><span class="logf__l" data-t="phone"></span><input class="input" name="phone" type="tel" inputmode="tel" dir="ltr" placeholder="01xxxxxxxxx" autocomplete="off"></label>' +
          '</div>' +
          '<label class="logf__row"><span class="logf__l" data-t="asked"></span><textarea class="input" name="message" rows="2"></textarea></label>' +
          '<div class="logf__grid logf__grid--4">' +
            '<label class="logf__row"><span class="logf__l" data-t="code"></span><input class="input input--sm" name="code" dir="ltr" autocomplete="off"></label>' +
            '<label class="logf__row"><span class="logf__l" data-t="budget"></span><input class="input input--sm" name="budget" type="number" inputmode="numeric" min="0" step="50000"></label>' +
            '<label class="logf__row"><span class="logf__l" data-t="beds"></span><input class="input input--sm" name="beds" type="number" inputmode="numeric" min="0" max="10"></label>' +
            '<label class="logf__row"><span class="logf__l" data-t="purpose"></span><select class="input input--sm" name="purpose"><option value=""></option><option value="sale"></option><option value="rent"></option></select></label>' +
          '</div>' +
          '<div class="logf__grid"><div class="logf__row"><span class="logf__l" data-t="temp"></span><div data-tempseg></div></div>' +
            '<label class="logf__row" data-srcbox hidden><span class="logf__l" data-t="source"></span><select class="input input--sm" name="source"></select></label></div>' +
          '<fieldset class="logf__next"><legend data-t="next"></legend>' +
            '<div class="chips2 chips2--tight" data-quicks></div>' +
            '<div class="logf__grid"><input class="input input--sm" type="datetime-local" name="next_at"><input class="input input--sm" name="next_step"></div>' +
          '</fieldset>' +
          '<div class="dup" data-dup hidden></div>' +
          '<div class="logf__acts"><button class="btn" type="submit" data-t="save"></button><small class="err" data-newerr hidden></small></div>' +
        '</form>' +
      '</div>';
    document.body.appendChild(layer);
    ROOT.layer = layer;
    ROOT.scrim = $('[data-scrim]', layer);
    ROOT.drawer = $('.drawer2', layer);
    ROOT.drawerBody = $('.drawer2__body', layer);
    ROOT.newBox = $('.modal2', layer);
    wireLayer();
  }

  function wordsNew() {
    const box = ROOT.newBox;
    const x = box.querySelector('[data-closenew]');
    if (x) x.setAttribute('aria-label', T('اقفل', 'Close'));
    ROOT.drawer.setAttribute('aria-label', T('العميل', 'Client'));
    const W = {
      'new-h': T('عميل جديد', 'New client'),
      'new-p': T('حد اتصل، بعت، أو جه المكتب. الاسم أو الرقم كفاية عشان تبدأ. وحدد هتكلّمه تاني إمتى، عشان ميتنسيش.', 'Someone called, wrote or walked in. A name or a number is enough to start. Say when you will contact them again, so they are not forgotten.'),
      name: T('الاسم', 'Name'), phone: T('التليفون', 'Phone'),
      asked: T('عايز إيه؟ اكتب كل اللي قاله', 'What do they want? Write everything they said'), code: T('كود وحدة', 'Unit code'),
      budget: T('الميزانية', 'Budget'), beds: T('غرف', 'Bedrooms'), purpose: T('شراء ولا إيجار', 'Buy or rent'),
      source: T('عرفنا منين؟', 'How did they hear of us?'),
      temp: T('جدّي قد إيه؟', 'How serious?'), next: T('هتكلّمه تاني إمتى؟', 'When will you contact them next?'), save: T('احفظ', 'Save')
    };
    $$('[data-t]', box).forEach(function (el) { el.textContent = W[el.dataset.t] || ''; });
    const opts = $$('[name=purpose] option', box);
    opts[0].textContent = T('مقالش', 'Did not say'); opts[1].textContent = T('شراء', 'Buy'); opts[2].textContent = T('إيجار', 'Rent');
    $('[name=message]', box).placeholder = T('3 غرف، B6، جاهزة للسكن', 'Three bedrooms, B6, ready to move in');
    $('[name=next_step]', box).placeholder = T('هتعمل إيه؟ مثلاً: يبعتله 3 شقق', 'What will you do? e.g. send 3 flats');
    $('[data-tempseg]', box).innerHTML = seg('temp', TEMP, ['hot', 'warm', 'cold'], '');
    $('[data-srcbox]', box).hidden = !fresh() || !window.DARAK_DEALS;
    if (window.DARAK_DEALS) $('[name=source]', box).innerHTML = DARAK_DEALS.options(DARAK_DEALS.SOURCE, '', T('مش عارف', 'Not sure'));
    $('[data-quicks]', box).innerHTML = QUICK.map(function (q) {
      return '<button type="button" class="chip2" data-quick="' + q[0] + '">' + esc(T(q[1], q[2])) + '</button>';
    }).join('');
    ROOT.drawer.setAttribute('aria-label', T('العميل', 'Client'));
    ROOT.newBox.setAttribute('aria-label', T('عميل جديد', 'New client'));
    DARAK.hydrateIcons(ROOT.layer);
  }

  /* --------------------------------------------------------------------
     DOING THINGS
     ------------------------------------------------------------------ */
  /** A refusal. "Not yours" gets the full answer -- whose it is and what
      your own job is -- and the list is read again, because it was wrong. */
  function nope(r, id) {
    if (r && r.why === 'nottheirs' && id && window.DARAK_JOBS) { if (!seesAll()) closeDrawer(); DARAK_JOBS.refused('client', id); load(true); }
    else DARAK.toast(why(r));
  }

  function after(p, okMsg, id) {
    return p.then(function (r) {
      if (!r || !r.ok) { nope(r, id); return r; }
      if (window.DARAK_JOBS) DARAK_JOBS.load();   // "your job now" may have moved on
      if (okMsg) DARAK.toast(okMsg);
      return load(true).then(function () { return r; });
    });
  }

  function submitLog(form) {
    const r = byId(S.open);
    if (!r) return;
    const err = $('[data-logerr]', form);
    err.hidden = true;
    const how = ($('[data-how][aria-pressed="true"]', form) || {}).dataset;
    const temp = ($('[data-temp][aria-pressed="true"]', form) || {}).dataset;
    const f = new FormData(form);
    const status = f.get('status') || '';
    const body = {
      how: how ? how.how : 'call',
      note: f.get('note'),
      status: status || null,
      temp: temp ? temp.temp : null,
      reason: f.get('reason') || null,
      next_at: fromLocal(f.get('next_at')),
      next_step: f.get('next_step')
    };
    if (body.temp === (r.temperature || null)) body.temp = null;
    const go = $('[type=submit]', form);
    go.disabled = true;
    C.deskLeadLog(r.id, body).then(function (res) {
      go.disabled = false;
      if (!res || !res.ok) {
        err.textContent = why(res);
        err.hidden = false;
        if (res && res.why === 'nottheirs') nope(res, r.id);
        if (res && (res.why === 'nonext' || res.why === 'pastnext')) {
          const nb = $('[data-nextbox]', form); nb.hidden = false; nb.classList.add('shake');
          setTimeout(function () { nb.classList.remove('shake'); }, 600);
        }
        if (res && res.why === 'noreason') $('[data-lostbox]', form).hidden = false;
        return;
      }
      DARAK.toast(T('اتسجّل', 'Saved'));
      S.openOpts = {};
      S.dirty = false;
      /* Agreed: the next thing is who worked on it, while they are all here. */
      if (body.status === 'won' && fresh()) { load(true); writeDeal(r); return; }
      load(true).then(function () {
        C.deskLeadStory(r.id).then(function (s) { if (s && s.ok) { S.story = s; drawStory(); } });
      });
    });
  }

  function submitNew(form, force) {
    const err = $('[data-newerr]', form);
    err.hidden = true;
    const f = new FormData(form);
    const temp = ($('[data-temp][aria-pressed="true"]', form) || {}).dataset;
    const body = {
      name: f.get('name'), phone: f.get('phone'), message: f.get('message'),
      code: f.get('code'), budget: f.get('budget'), beds: f.get('beds'),
      purpose: f.get('purpose'), temp: temp ? temp.temp : null,
      next_at: fromLocal(f.get('next_at')), next_step: f.get('next_step'), force: !!force
    };
    const go = $('[type=submit]', form);
    go.disabled = true;
    C.deskLeadNew(body).then(function (res) {
      go.disabled = false;
      if (res && res.why === 'exists') {
        const dup = $('[data-dup]', form);
        dup.hidden = false;
        /* Somebody else's client: no "add anyway". The database refuses it
           too; this says so before anybody presses. */
        const other = res.assigned_to && String(res.assigned_to).trim().toLowerCase() !== myLabel() && !editsOthers();
        if (other) { dup.hidden = true; closeNew(); nope({ why: 'nottheirs' }, res.id); return; }
        dup.innerHTML = '<b>' + esc(T('الرقم ده موجود عندنا بالفعل', 'This number is already on file')) + ':</b> ' +
          esc((res.name || '') + (res.assigned_to ? T(' — مع ', ' \u2014 with ') + mateName(res.assigned_to) : '') + ' · ' + pick(STAGE, res.status)) +
          '<div class="acts"><button type="button" class="ibtn ibtn--go" data-opendup="' + res.id + '">' + esc(T('افتحه', 'Open it')) + '</button>' +
          '<button type="button" class="ibtn" data-forcenew>' + esc(T('سجّله جديد برضه', 'Add as new anyway')) + '</button></div>';
        return;
      }
      if (!res || !res.ok) {
        err.textContent = why(res); err.hidden = false;
        if (res && (res.why === 'nonext' || res.why === 'pastnext')) {
          const nb = $('.logf__next', form); nb.classList.add('shake');
          setTimeout(function () { nb.classList.remove('shake'); }, 600);
        }
        return;
      }
      closeNew();
      if (f.get('source') && fresh()) C.deskLeadEdit(res.id, { source: f.get('source'), quiet: true });
      DARAK.toast(T('اتسجّل باسمك', 'Saved under your name'));
      load(true).then(function () { openDrawer(res.id); });
    });
  }

  function wireLayer() {
    const layer = ROOT.layer;
    layer.addEventListener('click', function (ev) {
      const t = ev.target.closest ? ev.target : null;
      if (!t) return;
      if (t.closest('[data-scrim]')) { closeNew(); closeDrawer(); return; }
      if (t.closest('[data-close]')) { closeDrawer(); return; }
      if (t.closest('[data-closenew]')) { closeNew(); return; }
      if (t.closest('[data-crmdeal]')) { const w = byId(S.open); if (w) writeDeal(w); return; }
      const ce = t.closest('[data-cevent]');
      if (ce) { const r = byId(ce.dataset.cevent); if (r && window.DARAK_CAL) DARAK_CAL.form({ client: r.id, name: r.name || '', phone: r.phone || '', unit: r.property_code || '', kind: r.property_code ? 'visit' : 'meet' }); return; }
      const segB = t.closest('.seg__b[data-how], .seg__b[data-temp]');
      if (segB && segB.closest('[data-logf]')) S.dirty = true;
      if (segB) {
        const was = segB.getAttribute('aria-pressed') === 'true';
        $$('.seg__b', segB.parentNode).forEach(function (b) { b.setAttribute('aria-pressed', 'false'); });
        segB.setAttribute('aria-pressed', segB.dataset.temp && was ? 'false' : 'true');
        return;
      }
      const q = t.closest('[data-quick]');
      if (q && q.closest('[data-logf]')) S.dirty = true;
      if (q) {
        const form = q.closest('form');
        const when = quickWhen(q.dataset.quick);
        $('[name=next_at]', form).value = localValue(when);
        $$('[data-quick]', form).forEach(function (b) { b.setAttribute('aria-pressed', String(b === q)); });
        return;
      }
      const od = t.closest('[data-opendup]');
      if (od) { closeNew(); openDrawer(od.dataset.opendup); return; }
      if (t.closest('[data-forcenew]')) { submitNew($('form', ROOT.newBox), true); return; }
      const cp = t.closest('[data-copy]');
      if (cp) {
        try { navigator.clipboard.writeText(cp.dataset.copy); DARAK.toast(T('اتنسخ', 'Copied')); } catch (e) { }
        return;
      }
      const vb = t.closest('[data-vbook]');
      if (vb) {
        const sec = vb.closest('.dsec');
        const d = $('[data-vdate]', sec).value, tm = $('[data-vtime]', sec).value;
        if (!d) { DARAK.toast(T('اختار اليوم الأول.', 'Pick the day first.')); return; }
        vb.disabled = true;
        after(C.deskLeadVisit(vb.dataset.vbook, { date: d, time: tm, state: 'confirmed' }), T('المعاينة اتحجزت', 'Viewing booked'), vb.dataset.vbook)
          .then(function () { vb.disabled = false; S.openOpts = { visit: true }; drawDrawer(); refreshStory(); });
        return;
      }
      // the rest are shared with the page
      pageClick(ev, t);
    });
    layer.addEventListener('input', function (ev) {
      if (ev.target.closest && ev.target.closest('[data-logf]')) S.dirty = true;
    });
    layer.addEventListener('change', function (ev) {
      const t = ev.target;
      if (t.closest && t.closest('[data-logf]')) S.dirty = true;
      if (t.name === 'status' && t.closest('[data-logf]')) {
        const form = t.closest('form');
        $('[data-lostbox]', form).hidden = t.value !== 'lost';
        $('[data-nextbox]', form).hidden = t.value === 'won' || t.value === 'lost';
      }
      if (t.matches('[data-assign]')) {
        const r = byId(S.open);
        if (!t.value) return;
        after(C.deskLeadAssign(r.id, t.value), T('اتسلّم', 'Handed over'), r.id).then(function () { drawDrawer(); refreshStory(); });
      }
    });
    layer.addEventListener('submit', function (ev) {
      ev.preventDefault();
      const f = ev.target;
      if (f.matches('[data-logf]')) submitLog(f);
      else if (f.matches('[data-crmedit]')) submitEdit(f);
      else if (f.closest('.modal2')) submitNew(f, false);
    });
  }
  function refreshStory() {
    if (!S.open) return;
    const id = S.open;
    C.deskLeadStory(id).then(function (s) { if (s && s.ok && S.open === id) { S.story = s; drawStory(); } });
  }

  /** Clicks that work the same in the page and in the drawer. */
  function pageClick(ev, t) {
    const open = t.closest('[data-open]');
    const contact = t.closest('[data-contact]');
    if (contact) {
      /* The link still does its job -- the phone dials, WhatsApp opens --
         and the client's card opens behind it with the log form ready, so
         the call is written down while it is still fresh. */
      const id = contact.dataset.id;
      setTimeout(function () { openDrawer(id, { how: contact.dataset.contact, focusLog: false }); }, 50);
      return;
    }
    if (open && !t.closest('a')) {
      ev.preventDefault();
      openDrawer(open.dataset.open, open.dataset.log ? { focusLog: true } : {});
      return;
    }
    const take = t.closest('[data-take]');
    if (take) {
      take.disabled = true;
      after(C.deskLeadTake(take.dataset.take), T('بقى بتاعك', 'It is yours now'), take.dataset.take);
      return;
    }
    const lat = t.closest('[data-later]');
    if (lat) {
      const menu = lat.parentNode.querySelector('.later__menu');
      const was = !menu.hidden;
      $$('.later__menu').forEach(function (m) { m.hidden = true; });
      menu.hidden = was;
      lat.setAttribute('aria-expanded', String(!was));
      return;
    }
    const pp = t.closest('[data-postpone]');
    if (pp) {
      const when = quickWhen(pp.dataset.postpone);
      pp.disabled = true;
      after(C.deskLeadNext(pp.dataset.id, when), T('اتأجّلت لـ ', 'Moved to ') + dateWord(cairoDay(when)) + ' ' + hhmm(when), pp.dataset.id)
        .then(function () { if (S.open) { drawDrawer(); refreshStory(); } });
      return;
    }
    const v = t.closest('[data-visit]');
    if (v) {
      const st = v.dataset.visit;
      v.disabled = true;
      after(C.deskLeadVisit(v.dataset.id, { state: st }), st === 'done' ? T('المعاينة تمت — سجّل رأيه', 'Viewing done \u2014 log what they thought') : T('اتسجّل', 'Saved'), v.dataset.id)
        .then(function () {
          /* A viewing that happened is the moment to write down what the
             client thought and what comes next; open the card for it. */
          if (st === 'done' || st === 'no_show' || st === 'moved') openDrawer(v.dataset.id, { how: st === 'no_show' ? 'noanswer' : 'meeting', focusLog: true, visit: st === 'moved' });
        });
      return;
    }
  }

  /* --------------------------------------------------------------------
     WIRING THE PAGE
     ------------------------------------------------------------------ */
  function wirePage() {
    [ROOT.today, ROOT.clients].forEach(function (host) {
      if (!host || host.dataset.crm) return;
      host.dataset.crm = '1';
      host.addEventListener('click', function (ev) {
        if (S.swallowClick) { S.swallowClick = false; return; }
        const t = ev.target;
        const sc = t.closest('[data-scope]');
        if (sc) { S.scope = sc.dataset.scope; render(); return; }
        const tl = t.closest('[data-tile]');
        if (tl) { S.tile = S.tile === tl.dataset.tile ? null : tl.dataset.tile; drawToday(); return; }
        if (t.closest('[data-cadd]')) { openNew(); return; }
        const li = t.closest('[data-list]');
        if (li) { S.list = li.dataset.list; drawClients(); return; }
        const vw = t.closest('[data-view]');
        if (vw) { S.view = vw.dataset.view; try { localStorage.setItem('darak.crm.view', S.view); } catch (e) { } drawClients(); return; }
        if (t.closest('[data-reload]')) { load(); return; }
        const cd = t.closest('[data-card]');
        if (cd) { openDrawer(cd.dataset.card); return; }
        pageClick(ev, t);
      });
      host.addEventListener('keydown', function (ev) {
        if (ev.key !== 'Enter') return;
        const cd = ev.target.closest && ev.target.closest('[data-card], tr[data-open]');
        if (cd) openDrawer(cd.dataset.card || cd.dataset.open);
      });
    });
    ROOT.clients.addEventListener('input', function (ev) {
      if (!ev.target.matches('[data-q]')) return;
      S.q = ev.target.value;
      S.focusQ = true;
      drawClients();
    });

    /* Drag a card to another column (ITAG, Pipedrive). Done with pointer
       events rather than the browser's own drag-and-drop: the same code
       for a mouse and a pen, a card that follows the hand, and a click
       that still opens the card when the hand did not move. A finger
       scrolls the board, unless it rests on a card first: after 350 ms the
       card lifts and follows it, the way phones move an app icon. */
    let drag = null;
    const lift = function () {
      drag.on = true;
      const box = drag.card.getBoundingClientRect();
      drag.dx = drag.x - box.left; drag.dy = drag.y - box.top;
      drag.ghost = drag.card.cloneNode(true);
      drag.ghost.className += ' card2--ghost';
      drag.ghost.style.inlineSize = box.width + 'px';
      drag.ghost.style.transform = 'translate(' + box.left + 'px,' + box.top + 'px) rotate(-2deg)';
      document.body.appendChild(drag.ghost);
      drag.card.classList.add('is-drag');
      document.body.classList.add('ws-dragging');
    };
    ROOT.clients.addEventListener('pointerdown', function (ev) {
      if (ev.button !== 0) return;
      const cd = ev.target.closest && ev.target.closest('[data-card]');
      if (!cd) return;
      drag = { id: Number(cd.dataset.card), card: cd, x: ev.clientX, y: ev.clientY, on: false, ghost: null, touch: ev.pointerType === 'touch' };
      if (drag.touch) {
        const d = drag;
        d.wait = setTimeout(function () { if (drag !== d) return; lift(); if (navigator.vibrate) { try { navigator.vibrate(20); } catch (e) { } } }, 350);
      }
    });
    /* Once the card is up, the finger moves the card and not the page. */
    document.addEventListener('touchmove', function (ev) { if (drag && drag.on && ev.cancelable) ev.preventDefault(); }, { passive: false });
    ROOT.clients.addEventListener('contextmenu', function (ev) { if (drag && drag.touch) ev.preventDefault(); });
    document.addEventListener('pointermove', function (ev) {
      if (!drag) return;
      if (!drag.on) {
        if (Math.abs(ev.clientX - drag.x) + Math.abs(ev.clientY - drag.y) < 8) return;
        if (drag.touch) { clearTimeout(drag.wait); drag = null; return; }      // a scroll
        lift();
      }
      /* Near the edge of a phone the next column is off the screen: bring it. */
      const brd = $('.board', ROOT.clients);
      if (brd && drag.touch) { const e = 46; if (ev.clientX < e) brd.scrollLeft -= 14; else if (ev.clientX > innerWidth - e) brd.scrollLeft += 14; }
      drag.ghost.style.transform = 'translate(' + (ev.clientX - drag.dx) + 'px,' + (ev.clientY - drag.dy) + 'px) rotate(-2deg)';
      const under = document.elementFromPoint(ev.clientX, ev.clientY);
      const col = under && under.closest && under.closest('[data-col]');
      $$('.bcol.is-over').forEach(function (c) { if (c !== col) c.classList.remove('is-over'); });
      if (col) col.classList.add('is-over');
      ev.preventDefault();
    });
    document.addEventListener('pointerup', function (ev) {
      if (!drag) return;
      const d = drag;
      drag = null;
      clearTimeout(d.wait);
      if (!d.on) return;                       // a click: let it open the card
      d.card.classList.remove('is-drag');
      if (d.ghost) d.ghost.remove();
      document.body.classList.remove('ws-dragging');
      $$('.bcol.is-over').forEach(function (c) { c.classList.remove('is-over'); });
      S.swallowClick = true;                  // the click after a drop is not a click
      setTimeout(function () { S.swallowClick = false; }, 0);
      const under = document.elementFromPoint(ev.clientX, ev.clientY);
      const col = under && under.closest && under.closest('[data-col]');
      if (col) dropTo(d.id, col.dataset.col);
    });
    document.addEventListener('pointercancel', function () {
      if (!drag) return;
      clearTimeout(drag.wait);
      if (drag.ghost) drag.ghost.remove();
      if (drag.card) drag.card.classList.remove('is-drag');
      document.body.classList.remove('ws-dragging');
      drag = null;
    });

    document.addEventListener('click', function (ev) {
      if (!ev.target.closest || ev.target.closest('.later')) return;
      $$('.later__menu').forEach(function (m) { m.hidden = true; });
    });

    /* Linear's two-key rule, for the three things done all day. */
    document.addEventListener('keydown', function (ev) {
      if (!S.loaded) return;
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((ev.target.tagName || '')) || ev.target.isContentEditable;
      if (ev.key === 'Escape') { closeNew(); closeDrawer(); return; }
      if (typing || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (ev.key === '/') { ev.preventDefault(); focusFind(); }
      else if (ev.key === 'n' || ev.key === 'N' || ev.key === 'ى') { ev.preventDefault(); openNew(); }
    });

    const nb = $('#ws-new');
    if (nb && !nb.dataset.crm) { nb.dataset.crm = '1'; nb.addEventListener('click', function () { openNew(); }); }
  }
  function dropTo(id, to) {
    const r = byId(id);
    if (!r || r.status === to) return;
    if (r.may_edit === false) { nope({ why: 'nottheirs' }, id); return; }
    if (to === 'lost' || to === 'won' || (OPEN[to] && !(r.next_at && new Date(r.next_at) > new Date()))) {
      /* Lost needs a reason, won deserves a word, and an open client
         with no step ahead needs one: the card opens with the stage
         already chosen and asks for exactly that. */
      openDrawer(id, { status: to, how: 'note', focusLog: true });
      return;
    }
    const was = r.status;
    r.status = to; drawClients();
    C.deskLeadMove(id, to).then(function (res) {
      if (!res || !res.ok) { r.status = was; drawClients(); nope(res, id); return; }
      DARAK.toast(T('اتنقل لـ ', 'Moved to ') + pick(STAGE, to));
      load(true);
    });
  }

  function focusFind() {
    showTab('clients');
    const fi = $('#crm-clients [data-q]');
    if (fi) { fi.focus(); fi.select(); }
  }
  function showTab(name) { if (DARAK_TEAM.tab() !== name) DARAK_TEAM.go(name); }

  /* --------------------------------------------------------------------
     THE CLOCKS -- every waiting timer, without redrawing the page
     ------------------------------------------------------------------ */
  function tick() {
    $$('[data-since]').forEach(function (el) {
      const ms = Date.now() - new Date(el.dataset.since);
      el.textContent = span(ms);
      const m = ms / 60000;
      el.className = 'clock clock--' + (m < 5 ? 'ok' : m < 30 ? 'warn' : 'bad');
    });
    drawHead();
  }

  function render() {
    drawHead();
    drawToday();
    drawClients();
    DARAK_TEAM.cal();
  }

  /* --------------------------------------------------------------------
     START / STOP -- staff.js calls these from draw()
     ------------------------------------------------------------------ */
  function start() {
    /* staff.js calls this on every draw, including every language switch.
       Wire once; after that a call is a redraw. */
    if (S.started) { relang(); return; }
    ROOT.today = $('#crm-today');
    ROOT.clients = $('#crm-clients');
    if (!ROOT.today || !ROOT.clients) return;
    S.started = true;
    try { S.view = localStorage.getItem('darak.crm.view') || 'board'; } catch (e) { }
    if (window.matchMedia && window.matchMedia('(max-width: 720px)').matches && !localStorage.getItem('darak.crm.view')) S.view = 'list';
    buildLayer();
    wordsNew();
    wirePage();
    render();
    const fromHash = function () {
      const m = /#lead=(\d+)/.exec(location.hash);
      if (m && String(S.open) !== m[1]) openDrawer(m[1]);
    };
    load().then(fromHash);
    window.addEventListener('hashchange', fromHash);     // from search, the calendar, a notice
    if (refreshTimer) clearInterval(refreshTimer);
    refreshTimer = setInterval(function () {
      /* Never pull the page out from under somebody typing. */
      const busy = ROOT.drawer && !ROOT.drawer.hidden && document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
      if (!busy && ROOT.newBox && ROOT.newBox.hidden) load(true);
    }, 60000);
    if (tickTimer) clearInterval(tickTimer);
    tickTimer = setInterval(tick, 30000);
  }

  function relang() {
    if (!ROOT.layer) return;
    wordsNew();
    render();
    if (S.open && !ROOT.drawer.hidden) drawDrawer();
  }

  return { start: start, relang: relang, open: openDrawer, reload: load, _s: S,
           /* for the week calendar in team.js */
           cal: { day: cairoDay, add: addDays, time: hhmm, part: function (t) { return PART[t] ? timeOf(t) : ''; },
                  items: function (scope) {
                    /* A viewing nobody has taken is on everybody's calendar until somebody does. */
                    return agenda(S.rows.filter(function (r) { return scope === 'team' || isMine(r) || isFree(r); }))
                      .filter(function (a) { return scope === 'team' || isMine(a.r) || a.kind === 'visit'; });
                  } } };
})();
