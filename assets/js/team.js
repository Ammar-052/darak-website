/* =============================================================================
   team.js -- THE TEAM VERSION

   One site, two versions (Ammar, 23 December 2026): "a version for the
   customers, a version for the team". The customer version has the header,
   the search and the footer. This file is the other one: its own menu, its
   own home, its own phone bar, and no customer furniture at all.

   staff.html, inventory.html and owner.html all carry <body class="ws team"
   data-team="desk|inventory|owner"> and an empty #tshell. This draws the
   shell into it, once, before ui.js boots -- so the language switch and the
   icons treat it like any other part of the page.

   Also here: the search that finds a client, a unit or a page (Ctrl+K), the
   week calendar, the office notices, and the tools page. The day itself --
   what is done, what is open, who came -- is day.js.
   ========================================================================== */
window.DARAK_TEAM = (function () {
  'use strict';
  const C = window.DARAK_CLOUD, A = window.DARAK_ACCOUNT;
  const PAGE = document.body.getAttribute('data-team');
  if (!PAGE) return { on: false, go: function () {}, count: function () {} };

  const $ = function (s, r) { return (r || document).querySelector(s); };
  const $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function ar() { return !!(window.I18N && I18N.lang === 'ar'); }
  function T(a, e) { return ar() ? a : e; }
  function esc(s) { return DARAK.esc(s == null ? '' : String(s)); }
  function icon(n) { return DARAK.icon(n); }
  function nm(p) { return p ? T(p.ar || p.name_ar || p.en, p.en || p.name_en || p.ar) || '' : ''; }
  function latin(s) { return String(s || '').replace(/[٠-٩]/g, function (c) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(c); }); }

  const S = { me: null, notices: null, tab: '', hooks: {}, week: 0, calScope: '', leads: null };

  /* ------------------------------------------------------------------ menu */
  const MENU = [
    ['شغلي', 'My work', [
      ['today', 'home', 'الرئيسية', 'Home'],
      ['jobs', 'checkcircle', 'الشغل', 'Jobs'],
      ['clients', 'users', 'العملاء', 'Clients'],
      ['calendar', 'calendar', 'المواعيد', 'Calendar']]],
    ['الوحدات', 'Units', [
      ['inventory', 'building', 'المخزون', 'Inventory'],
      ['requests', 'key', 'وحدات الملاك', "Owners' units"],
      ['units', 'sparkle', 'جودة الإعلانات', 'Advert quality']]],
    ['المكتب', 'The office', [
      ['notices', 'bell', 'لوحة المكتب', 'Notices'],
      ['team', 'user', 'الفريق', 'The team'],
      ['tools', 'calculator', 'أدوات', 'Tools'],
      ['me', 'clock', 'سجلي', 'My record']]],
    ['الإدارة', 'Management', [
      ['owner', 'shield', 'صفحة المالك', "Owner's page"],
      ['numbers', 'chart', 'الأرقام', 'Numbers']]]
  ];
  const ITEM = {};
  MENU.forEach(function (g) { g[2].forEach(function (i) { ITEM[i[0]] = i; }); });
  function hrefOf(k) { return k === 'inventory' ? 'inventory.html' : k === 'owner' ? 'owner.html' : 'staff.html#' + k; }
  function isDesk(k) { return !!ITEM[k] && k !== 'inventory' && k !== 'owner'; }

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
      ? '<button class="btn btn--sm ttop__call" type="button" id="ws-new"><i data-icon="phone"></i>' + span('حد اتصل', 'Someone called') + '</button>'
      : '<a class="btn btn--sm ttop__call" href="staff.html#call"><i data-icon="phone"></i>' + span('حد اتصل', 'Someone called') + '</a>';
    host.innerHTML =
      '<aside class="tside" aria-label="قائمة الفريق">' +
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
        '<a class="tbell" href="staff.html#notices"><i data-icon="bell"></i><b class="tn" data-dcount="notices" hidden></b><span class="sr-only" data-en="Notices">لوحة المكتب</span></a>' +
        '<div class="langswitch" role="group" aria-label="Language"><button type="button" data-lang-btn="ar" aria-pressed="true">عربي</button><button type="button" data-lang-btn="en" aria-pressed="false">EN</button></div>' +
        '<a class="ttop__cust" href="index.html"><i data-icon="eye"></i>' + span('نسخة العميل', 'Customer version') + '</a>' +
      '</header>' +
      '<nav class="tbar" aria-label="الأقسام">' +
        link(ITEM.today, 'tbar__i') + link(ITEM.jobs, 'tbar__i') +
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
      const skip = { today: 1, jobs: 1, clients: 1 };
      box.innerHTML = '<div class="tsheet__in" role="dialog" aria-modal="true" aria-label="' + esc(T('المزيد', 'More')) + '">' +
        MENU.map(function (g, n) {
          const list = g[2].filter(function (i) { return !skip[i[0]]; });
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
  /* The four things that get written down all day. */
  function quick(cls) {
    return '<div class="' + cls + '">' + [
      ['call', 'phone', 'حد اتصل', 'Someone called', 'سجّل العميل وهو على الخط', 'Record the client while they are on the line'],
      ['unit', 'building', 'وحدة جديدة', 'A new unit', 'تتسجل في المخزون', 'Goes into the inventory'],
      ['job', 'checkcircle', 'شغلانة', 'A job', 'لنفسك أو لزميل', 'For you or a colleague'],
      ['notice', 'bell', 'كلمة للفريق', 'A word to the team', 'بيعلّم مين قراها', 'Shows who has read it']
    ].filter(function (q) { return q[0] !== 'notice' || (S.notices && S.notices.may); }).map(function (q) {
      return '<button type="button" data-tq="' + q[0] + '">' + icon(q[1]) + '<b>' + esc(T(q[2], q[3])) + '</b><small>' + esc(T(q[4], q[5])) + '</small></button>';
    }).join('') + '</div>';
  }
  function doQuick(k) {
    closeSheet();
    if (k === 'unit') { location.href = 'inventory.html#new'; if (PAGE === 'inventory') location.hash = '#new'; return; }
    if (PAGE !== 'desk') { location.href = 'staff.html#' + ({ call: 'call', job: 'newjob', notice: 'newnotice' })[k]; return; }
    if (k === 'call') { const b = $('#ws-new'); if (b) b.click(); return; }
    if (k === 'job') { go('jobs'); setTimeout(function () { const b = $('[data-jadd]'); if (b && !$('[data-jnew]')) b.click(); }, 60); return; }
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
    if (!isDesk(k) || !$('[data-dtabpane="' + k + '"]')) k = 'today';
    const changed = S.tab !== k;
    S.tab = k;
    $$('.dtabpane').forEach(function (p) { p.hidden = p.dataset.dtabpane !== k; });
    title(k);
    if (k === 'calendar') drawCal();
    if (k === 'notices') drawNotices();
    if (k === 'tools') drawTools();
    (S.hooks[k] || []).forEach(function (f) { f(); });
    if (changed) window.scrollTo(0, 0);
    DARAK.hydrateIcons();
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
    if (h === 'call' || h === 'newjob' || h === 'newnotice') {
      show('today');
      history.replaceState(null, '', location.pathname + location.search + '#today');
      setTimeout(function () { doQuick(h === 'call' ? 'call' : h === 'newjob' ? 'job' : 'notice'); }, 400);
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
  function boss() { return !!(S.me && (S.me.role === 'owner' || (S.me.may && S.me.may.see_all))); }
  function drawMe() {
    const w = S.me || (A && A.who && A.who()) || null;
    const name = w ? nm(w) : '';
    $$('[data-tname]').forEach(function (e) { e.textContent = name; });
    $$('[data-tface]').forEach(function (e) { e.textContent = name.trim().charAt(0) || '؟'; });
    $$('[data-trole]').forEach(function (e) { const r = w && ROLE[w.role]; e.textContent = r ? T(r[0], r[1]) : ''; });
    $$('[data-boss]').forEach(function (e) { e.hidden = !(S.me ? boss() : w && (w.role === 'owner' || w.role === 'manager')); });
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
    if (PAGE === 'desk') fromHash(); else title(PAGE);
    try { const all = JSON.parse(sessionStorage.getItem('darak.counts') || '{}'); Object.keys(all).forEach(function (k) { count(k, all[k]); }); } catch (e) { }
    if (S.asked || !(C && C.atDesk && C.atDesk())) return;
    S.asked = true;
    C.deskMe().then(function (r) { if (r && r.ok) { S.me = r; drawMe(); if (S.tab === 'tools') drawTools(); } });
    loadNotices();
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
      const hay = ((p.title_ar || '') + ' ' + (p.title_en || '') + ' ' + (p.agent || '')).toLowerCase();
      return words.every(function (w) { return hay.indexOf(w) >= 0; });
    }).slice(0, 7).map(function (p) { return { t: 'unit', k: p.code, ic: 'building', a: DARAK.unitTitle(p), b: '#' + p.code + (p.agent ? ' · ' + p.agent : '') }; });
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

  /* -------------------------------------------------------------- calendar */
  function drawCal() {
    const host = $('#t-cal'), crm = window.DARAK_CRM;
    if (!host) return;
    if (!crm || !crm._s.loaded) { host.innerHTML = '<div class="skel"><span></span><span></span><span></span></div>'; return; }
    const cal = crm.cal, today = cal.day(new Date());
    if (!S.calScope) S.calScope = boss() ? 'team' : 'mine';
    /* the Egyptian week starts on Saturday */
    const dow = new Date(today + 'T12:00:00Z').getUTCDay();
    const start = cal.add(today, -((dow + 1) % 7) + S.week * 7);
    const days = [0, 1, 2, 3, 4, 5, 6].map(function (n) { return cal.add(start, n); });
    const items = cal.items(S.calScope).map(function (a) {
      return { key: a.key, at: a.at, kind: a.kind, id: a.r.id, a: a.r.name || T('عميل', 'Client'), b: a.kind === 'visit' ? T('معاينة', 'Viewing') + (a.r.property_code ? ' #' + a.r.property_code : '') : (a.r.next_step || T('متابعة', 'Follow up')),
        part: a.kind === 'visit' ? cal.part(a.r.visit_time) : '', free: !a.r.assigned_to, who: a.r.assigned_to || '', unit: a.kind === 'visit' ? a.r.property_code : '', state: a.r.visit_state };
    });
    const J = window.DARAK_JOBS && DARAK_JOBS.data && DARAK_JOBS.data();
    if (J) J.jobs.forEach(function (j) {
      if (j.status !== 'taken' || !j.due_at || (S.calScope === 'mine' && j.holder.person !== J.me)) return;
      items.push({ key: cal.day(new Date(j.due_at)), at: new Date(j.due_at), kind: 'job', id: j.id, a: DARAK_JOBS.title(j), b: T('آخر معاد', 'Due'), who: nm(j.holder) });
    });
    items.sort(function (x, y) { return x.at - y.at; });
    /* Two people taking two clients to the same flat inside the same hour. */
    items.forEach(function (x) {
      if (!x.unit) return;
      x.clash = items.some(function (y) { return y !== x && y.unit === x.unit && y.key === x.key && Math.abs(y.at - x.at) < 36e5; });
    });
    const loc = ar() ? 'ar-EG-u-nu-latn' : 'en-GB';
    const word = function (k, o) { return new Date(k + 'T12:00:00Z').toLocaleDateString(loc, Object.assign({ timeZone: 'UTC' }, o)); };
    const inWeek = items.filter(function (i) { return i.key >= days[0] && i.key <= days[6]; });
    host.innerHTML =
      '<div class="ws-bar tcal__bar">' +
        '<div class="seg"><button type="button" class="seg__b" data-week="-1" aria-label="' + esc(T('الأسبوع اللي فات', 'Last week')) + '">' + icon(ar() ? 'right' : 'left') + '</button>' +
          '<button type="button" class="seg__b" data-week="0" aria-pressed="' + (S.week === 0) + '">' + esc(T('الأسبوع ده', 'This week')) + '</button>' +
          '<button type="button" class="seg__b" data-week="1" aria-label="' + esc(T('الأسبوع الجاي', 'Next week')) + '">' + icon(ar() ? 'left' : 'right') + '</button></div>' +
        '<b class="tcal__when">' + esc(word(days[0], { day: 'numeric', month: 'long' }) + ' – ' + word(days[6], { day: 'numeric', month: 'long' })) + '</b>' +
        (boss() ? '<div class="seg"><button type="button" class="seg__b" data-calscope="mine" aria-pressed="' + (S.calScope === 'mine') + '">' + esc(T('بتوعي', 'Mine')) + '</button><button type="button" class="seg__b" data-calscope="team" aria-pressed="' + (S.calScope === 'team') + '">' + esc(T('الفريق كله', 'Whole team')) + '</button></div>' : '') +
        '<span class="tcal__key"><i class="k-visit"></i>' + esc(T('معاينة', 'Viewing')) + '<i class="k-next"></i>' + esc(T('متابعة', 'Follow-up')) + '<i class="k-job"></i>' + esc(T('شغلانة', 'Job')) + '</span>' +
      '</div>' +
      '<div class="tcal">' + days.map(function (d) {
        const list = inWeek.filter(function (i) { return i.key === d; });
        return '<section class="tcal__d' + (d === today ? ' is-today' : '') + (d < today ? ' is-past' : '') + (list.length ? '' : ' is-empty') + '"><h2><span>' + esc(word(d, { weekday: 'long' })) + '</span><b>' + esc(word(d, { day: 'numeric' })) + '</b></h2>' +
          (list.length ? list.map(function (i) {
            return '<button type="button" class="tcal__i k-' + i.kind + (i.clash ? ' is-clash' : '') + '" data-cal="' + i.kind + '" data-id="' + esc(i.id) + '"><time>' + esc(i.part || cal.time(i.at)) + '</time><b>' + esc(i.a) + '</b><small>' + esc(i.b) + '</small>' +
              (S.calScope === 'team' && i.who ? '<small>' + esc(i.who) + '</small>' : '') + (i.state === 'confirmed' ? '<small class="ok">' + esc(T('متأكدة', 'Confirmed')) + '</small>' : '') +
              (i.free && i.kind !== 'job' ? '<em>' + esc(T('محدش مسكها', 'Nobody has it')) + '</em>' : '') +
              (i.clash ? '<em>' + esc(T('نفس الوحدة في نفس الساعة', 'Same unit, same hour')) + '</em>' : '') + '</button>';
          }).join('') : '<p>' + esc(T('فاضي', 'Free')) + '</p>') + '</section>';
      }).join('') + '</div>' +
      (inWeek.length ? '' : '<p class="wsempty">' + icon('calendar') + esc(T('مفيش مواعيد الأسبوع ده. أي معاينة أو متابعة تسجّلها لعميل هتظهر هنا لوحدها.', 'Nothing this week. Any viewing or follow-up you record for a client appears here by itself.')) + '</p>');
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
  function drawNotices() {
    const host = $('#t-notices'), N = S.notices;
    if (!host) return;
    if (!N) { host.innerHTML = '<div class="skel"><span></span><span></span></div>'; return; }
    host.innerHTML = (N.may ? (S.writing
      ? '<form class="panel tnew" data-nform><label class="field"><span>' + esc(T('العنوان', 'Title')) + '</span><input class="input" name="title" required minlength="3" maxlength="140"></label>' +
        '<label class="field"><span>' + esc(T('التفاصيل (اختياري)', 'Details (optional)')) + '</span><textarea class="input" name="body" rows="4" maxlength="4000"></textarea></label>' +
        '<label class="check"><input type="checkbox" name="pinned"><span>' + esc(T('ثبّتها فوق', 'Keep it at the top')) + '</span></label>' +
        '<div class="ws-bar"><button class="btn btn--sm" type="submit">' + esc(T('ابعتها للفريق', 'Send to the team')) + '</button><button class="btn btn--sm btn--ghost" type="button" data-ncancel>' + esc(T('إلغاء', 'Cancel')) + '</button></div></form>'
      : '<div class="ws-bar"><button type="button" class="btn btn--sm" data-nnew>' + icon('plus') + '<span>' + esc(T('كلمة للفريق', 'A word to the team')) + '</span></button></div>') : '') +
      (N.rows.length ? N.rows.map(noticeCard).join('') : '<p class="wsempty">' + icon('bell') + esc(T('مفيش حاجة على اللوحة. لما الإدارة تكتب حاجة هتظهر هنا وعلى الرئيسية لحد ما تدوس «قريتها».', 'Nothing on the board. When management writes something it shows here and on Home until you press "I have read it".')) + '</p>');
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
        '<p class="panel__note">' + esc(T('قارن سعر المتر بالوحدات المعروضة عندنا من نفس النوع.', 'Compare the price per metre with the same kind of unit we have listed.')) + '</p>' +
        '<form class="tcalc" data-fair><label class="field"><span>' + esc(T('النوع', 'Type')) + '</span><select class="input" name="type">' + D.types.map(function (t) { return '<option value="' + esc(t.id) + '"' + (t.id === 'apartment' ? ' selected' : '') + '>' + esc(DARAK.typeLabel(t.id)) + '</option>'; }).join('') + '</select></label>' +
        '<label class="field"><span>' + esc(T('الغرض', 'Purpose')) + '</span><select class="input" name="purpose">' + D.purposes.map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(I18N.pick(p)) + '</option>'; }).join('') + '</select></label>' +
        '<label class="field"><span>' + esc(T('المساحة (م²)', 'Area (m²)')) + '</span><input class="input" name="area" inputmode="numeric"></label>' +
        '<label class="field"><span>' + esc(T('السعر المطلوب (جنيه)', 'Asking price (EGP)')) + '</span><input class="input" name="price" inputmode="numeric"></label></form><p class="tcalc__o" data-fairout></p></section>' +
      '<section class="panel"><header class="panel__h"><h2>' + esc(T('حاسبة القسط', 'Instalment calculator')) + '</h2></header>' +
        '<form class="tcalc" data-inst><label class="field"><span>' + esc(T('السعر الكلي', 'Total price')) + '</span><input class="input" name="total" inputmode="numeric"></label>' +
        '<label class="field"><span>' + esc(T('المقدم %', 'Down payment %')) + '</span><input class="input" name="down" inputmode="numeric" value="10"></label>' +
        '<label class="field"><span>' + esc(T('عدد السنين', 'Years')) + '</span><input class="input" name="years" inputmode="numeric" value="7"></label></form><p class="tcalc__o" data-instout></p></section>' +
      '<section class="panel tools__msg"><header class="panel__h"><h2>' + esc(T('رسايل جاهزة', 'Ready messages')) + '</h2></header><p class="panel__note">' + esc(T('انسخها وكمّل الفراغات __', 'Copy one and fill in the blanks __')) + '</p>' +
        MSG.map(function (m, i) { return '<details class="tmsg"><summary><b>' + esc(T(m[0], m[1])) + '</b><button type="button" class="ibtn" data-copy="' + i + '">' + icon('copy') + '<span>' + esc(T('انسخ', 'Copy')) + '</span></button></summary><p>' + esc(T(m[2], m[3]).replace('{me}', me)) + '</p></details>'; }).join('') + '</section>' +
      '<section class="panel tools__lists"><header class="panel__h"><h2>' + esc(T('قوايم متتنسيش', 'Checklists')) + '</h2></header>' + LISTS.map(function (l) {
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
      const w = t.closest('[data-week]'); if (w) { const n = Number(w.dataset.week); S.week = n ? S.week + n : 0; drawCal(); return; }
      const cs = t.closest('[data-calscope]'); if (cs) { S.calScope = cs.dataset.calscope; drawCal(); return; }
      const ci = t.closest('[data-cal]'); if (ci) { if (ci.dataset.cal === 'job') { go('jobs'); DARAK_JOBS.show(ci.dataset.id); } else DARAK_CRM.open(ci.dataset.id); return; }
      if (t.closest('[data-nnew]')) { S.writing = true; drawNotices(); $('#t-notices [name="title"]').focus(); return; }
      if (t.closest('[data-ncancel]')) { S.writing = false; drawNotices(); return; }
      const r = t.closest('[data-nread]'); if (r) { r.disabled = true; C.deskNoticeDo('read', { id: Number(r.dataset.nread) }).then(function (x) { if (!x.ok) { r.disabled = false; DARAK.toast(T('مفيش نت. جرّب تاني.', 'No connection. Try again.')); } loadNotices(); }); return; }
      const dr = t.closest('[data-ndrop]'); if (dr) { if (window.confirm(T('تشيلها من اللوحة؟', 'Take it off the board?'))) C.deskNoticeDo('drop', { id: Number(dr.dataset.ndrop) }).then(loadNotices); return; }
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
      closeSheet(); closePal(); state(); drawBanner();
      const q = $('#t-quick'); if (q) q.innerHTML = quick('tq');
    });
    document.addEventListener('darak:account', state);
    setInterval(function () { if (!document.hidden && signedIn() && S.asked) loadNotices(); }, 180000);
  }

  shell();
  wire();
  if (!signedIn()) document.body.classList.add('team--out');
  /* After ui.js has booted and set the language. */
  document.addEventListener('DOMContentLoaded', function () {
    state();
    const q = $('#t-quick'); if (q) q.innerHTML = quick('tq');
  });

  return { on: true, page: PAGE, go: go, count: count, onShow: onShow, state: state, tab: function () { return S.tab; }, me: function () { return S.me; }, boss: boss,
           cal: function () { if (S.tab === 'calendar') drawCal(); } };
})();
