/* =============================================================================
   health.js -- SITE HEALTH, on the owner's page only (supabase/0020)

   Two halves:
     what broke      every fault guard.js reported, in plain words, with the
                     page it happened on and how often. One press when it is
                     fixed; if it comes back, it opens again by itself.
     check it now    opens every page, file and link, asks the database, and
                     looks at units and photos chosen at random. It only reads.
   ========================================================================== */
window.DARAK_HEALTH = (function () {
  'use strict';
  const C = window.DARAK_CLOUD, $ = function (s, r) { return (r || document).querySelector(s); };
  function ar() { return !!(window.I18N && I18N.lang === 'ar'); }
  function T(a, e) { return ar() ? a : e; }
  function esc(s) { return DARAK.esc(s == null ? '' : String(s)); }
  const S = { d: null, err: null, run: null };
  const PAGE = { 'index.html': ['الرئيسية', 'Home'], 'properties.html': ['الوحدات', 'Units'], 'property.html': ['صفحة الوحدة', 'A unit\'s page'], 'prices.html': ['الأسعار', 'Prices'], 'owners.html': ['للملاك', 'For owners'], 'add-property.html': ['اعرض وحدتك', 'List your unit'], 'saved.html': ['المحفوظات', 'Saved'], 'my.html': ['حسابي', 'My page'], 'contact.html': ['اتصل بنا', 'Contact'], 'about.html': ['عن دارك', 'About'], 'visit.html': ['المعاينة', 'Viewing'], 'join.html': ['مكالمة العميل', 'Client call'], 'call.html': ['مكالمة الفريق', 'Team call'], 'staff.html': ['صفحة الفريق', 'Team page'], 'inventory.html': ['المخزون', 'Inventory'], 'owner.html': ['صفحة المالك', 'Owner\'s page'], '404.html': ['صفحة مش موجودة', 'Page not found'] };
  const KIND = {
    script: ['جزء من الصفحة وقف عن الشغل', 'Part of the page stopped working', 'bad'], file: ['ملف من ملفات الموقع مفتحش', 'One of the site\'s files did not open', 'bad'], photo: ['صور مفتحتش', 'Photos did not open', 'warn'],
    missing: ['لينك وصّل لوحدة مش موجودة', 'A link led to a unit that does not exist', 'bad'], db: ['قاعدة البيانات رفضت طلب', 'The database refused a request', 'bad'], watch: ['الفحص اليومي لقى مشكلة', 'The daily check found a problem', 'bad']
  };
  function pageName(p) { const w = PAGE[p]; return w ? T(w[0], w[1]) : p; }
  function when(t) {
    const m = Math.round((Date.now() - new Date(t)) / 6e4), h = Math.round(m / 60), d = Math.round(h / 24);
    return m < 2 ? T('دلوقتي', 'just now') : m < 60 ? T('من ' + m + ' دقيقة', m + ' min ago') : h < 24 ? T(h === 1 ? 'من ساعة' : h === 2 ? 'من ساعتين' : h < 11 ? 'من ' + h + ' ساعات' : 'من ' + h + ' ساعة', h + 'h ago') : T(d === 1 ? 'من يوم' : d === 2 ? 'من يومين' : d < 11 ? 'من ' + d + ' أيام' : 'من ' + d + ' يوم', d + (d === 1 ? ' day ago' : ' days ago'));
  }
  function host() { return $('#owner-health'); }
  function load() { return C.deskFaults().then(function (r) { S.err = r && r.ok ? null : r; if (r && r.ok) S.d = r; draw(); badge(); return r; }); }
  function badge() { const b = $('[data-hcount]'); if (!b) return; const n = S.d ? S.d.open : 0; b.hidden = !n; b.textContent = n; }

  function draw() {
    const h = host(); if (!h) return;
    const D = S.d, ready = !(S.err && S.err.why === 'notready'), open = D ? D.rows.filter(function (r) { return r.state === 'open'; }) : [], fixed = D ? D.rows.filter(function (r) { return r.state !== 'open'; }) : [];
    h.innerHTML = '<section class="panel hl__now"><div><h2>' + esc(T('افحص الموقع كله دلوقتي', 'Check the whole site now')) + '</h2><p>' + esc(T('بيفتح كل صفحة وكل ملف وكل لينك، ويسأل قاعدة البيانات، ويجرّب 40 وحدة بصورها بالصدفة. بيقرا بس ومش بيغيّر حاجة. دقيقة تقريباً.', 'It opens every page, file and link, asks the database, and tries 40 units and their photos at random. It only reads and changes nothing. About a minute.')) + '</p>' +
      (D && D.beat && D.beat.at ? '<p class="u-small ' + (D.beat.ok ? 'is-ok' : 'is-bad') + '">' + esc(T('آخر فحص لوحده: ', 'Last check by itself: ') + when(D.beat.at) + (D.beat.ok ? T('، وكله تمام.', ', all fine.') : T('، ولقى مشكلة.', ', and it found a problem.'))) + '</p>' : '') + '</div>' +
      '<button type="button" class="btn btn--gold" data-hrun' + (S.run && !S.run.end ? ' disabled' : '') + '>' + DARAK.icon('search') + '<span>' + esc(S.run && !S.run.end ? T('بيفحص…', 'Checking…') : T('افحص دلوقتي', 'Check now')) + '</span></button><div class="hl__out" data-hout aria-live="polite"></div></section>' +
      '<section class="panel"><div class="panel__h"><h2>' + esc(T('أعطال الموقع بلّغ عنها لوحده', 'Faults the site reported by itself')) + '</h2></div>' +
      (!ready ? '<p class="wsempty">' + esc(T('التبليغ التلقائي جاهز، ومستني تحديث قاعدة البيانات رقم 0020. الفحص اللي فوق شغال من دلوقتي.', 'Reporting by itself is ready and waits for database update 0020. The check above works already.')) + '</p>'
        : S.err ? '<p class="wsempty">' + esc(T('مش عارفين نوصل لقاعدة البيانات دلوقتي.', 'The database cannot be reached right now.')) + '</p>' : !D ? '<div class="skel"><span></span><span></span></div>'
        : open.length ? '<ul class="hl__l">' + open.map(row).join('') + '</ul>' + (open.length > 1 ? '<button type="button" class="btn btn--sm btn--ghost" data-hfix="0">' + esc(T('كلهم اتصلحوا', 'All of them are fixed')) + '</button>' : '') : '<p class="wsempty">' + DARAK.icon('check') + esc(T('مفيش أعطال. لو حاجة وقفت عند أي حد، هتلاقيها هنا.', 'No faults. If something stops working for anybody, it shows here.')) + '</p>') +
      (fixed.length ? '<details class="dl__idle"><summary>' + esc(T('اتصلحت آخر أسبوعين (', 'Fixed in the last two weeks (') + fixed.length + ')') + '</summary><ul class="hl__l">' + fixed.map(row).join('') + '</ul></details>' : '') + '</section>';
    out();
  }
  function row(r) {
    const k = KIND[r.kind] || KIND.script, u = r.kind === 'missing' && /(\d{4,})/.exec(r.what);
    return '<li><span class="sp__pill is-' + (r.state === 'open' ? k[2] : 'ok') + '">' + esc(T(k[0], k[1])) + '</span><div><b>' + esc(pageName(r.page)) + (u ? ' · <bdi>' + esc(u[1]) + '</bdi>' : '') + '</b><small>' + esc((r.kind === 'missing' && r.via ? (r.via === 'outside' ? T('جه من لينك من بره الموقع · ', 'from a link outside the site · ') : T('اللينك في: ', 'the link is on: ') + pageName(r.via) + ' · ') : '') + T(r.n === 1 ? 'مرة واحدة' : r.n === 2 ? 'مرتين' : r.n < 11 ? r.n + ' مرات' : r.n + ' مرة', r.n === 1 ? 'once' : r.n + ' times') + ' · ' + when(r.last) + ' · ' + (r.who === 'team' ? T('عند حد من الفريق', 'for the team') : T('عند عميل', 'for a customer')) + (r.back ? T(' · كانت اتصلحت ورجعت', ' · it was fixed and came back') : '')) + '</small>' +
      (r.kind === 'missing' ? '' : '<details><summary>' + esc(T('تفاصيل للمبرمج', 'Details for the developer')) + '</summary><code dir="ltr">' + esc(r.what) + ' [' + esc((r.device || '') + ' ' + (r.build || '')) + ']</code></details>') + '</div>' +
      (r.state === 'open' ? '<button type="button" class="ibtn" data-hfix="' + r.id + '">' + esc(T('اتصلحت', 'It is fixed')) + '</button>' : '') + '</li>';
  }

  /* ------------------------------------------------------------- check it now */
  function get(u, o) { return fetch(u, Object.assign({ cache: 'no-store' }, o || {})); }
  function pool(list, n, job) { let i = 0; const go = function () { if (i >= list.length) return Promise.resolve(); const x = list[i++]; return Promise.resolve(job(x)).catch(function () { }).then(go); }; return Promise.all(Array.from({ length: n }, go)); }
  function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function photo(url) { return new Promise(function (ok) { const i = new Image(), t = setTimeout(function () { ok(false); }, 15000); i.onload = function () { clearTimeout(t); ok(i.naturalWidth > 1); }; i.onerror = function () { clearTimeout(t); ok(false); }; i.src = url; }); }
  function step(id, a, e) { const s = { id: id, a: a, e: e, state: 'on', n: 0, bad: [] }; S.run.steps.push(s); out(); return s; }
  function end(s) { s.state = s.bad.length ? 'bad' : 'ok'; out(); }

  function run() {
    S.run = { steps: [], end: false }; draw();
    const R = S.run, names = Object.keys(PAGE), P = ((window.DARAK_DATA || {}).properties || []), html = {}, files = {};
    const a = step('pages', 'صفحات الموقع', 'pages');
    const pages = pool(names, 5, function (n) { return get(n).then(function (r) { a.n++; if (!r.ok) { a.bad.push(pageName(n)); return; } return r.text().then(function (t) { html[n] = t; (t.match(/(?:src|href)="(?!https?:|\/\/|data:|#|mailto:|tel:)([^"]+)"/g) || []).forEach(function (m) { const u = m.replace(/^\w+="|"$/g, '').split('#')[0]; if (u) files[u.split('?')[0]] = files[u.split('?')[0]] || { u: u, by: n }; }); }); }, function () { a.bad.push(pageName(n)); }); }).then(function () { end(a); });
    const links = pages.then(function () {
      const b = step('files', 'لينك وملف جوه الصفحات', 'links and files inside the pages'), L = Object.keys(files).filter(function (f) { return !html[f] && !/[+'{$<]/.test(f); });
      b.n = Object.keys(files).length;
      return pool(L, 8, function (f) { return get(files[f].u, { method: 'HEAD' }).then(function (r) { if (!r.ok) b.bad.push(f + ' (' + pageName(files[f].by) + ')'); }, function () { b.bad.push(f); }); }).then(function () { end(b); });
    });
    const data = (function () {
      const c = step('data', 'وحدة: عنوان وسعر ومكان', 'units: title, price and place'), codes = {};
      P.forEach(function (p) { c.n++; const miss = []; if (!(p.title_ar || p.title_en)) miss.push(T('عنوان', 'title')); if (!DARAK.priceOf(p) && !p.ask && !p.rent && !p.installment) miss.push(T('سعر', 'price')); if (!p.city) miss.push(T('مدينة', 'city')); if (codes[p.code]) miss.push(T('مكررة', 'twice')); codes[p.code] = 1; if (miss.length) c.bad.push(p.code + ': ' + miss.join('، ')); });
      if (!c.n) c.bad.push(T('مفيش وحدات خالص', 'there are no units at all')); end(c);
    })();
    const db = (function () {
      const d = step('db', 'سؤال لقاعدة البيانات', 'questions to the database'), Q = [['deskUnits', T('المخزون', 'inventory')], ['deskPulse', T('الرئيسية', 'home')], ['deskJobs', T('المهام', 'tasks')], ['deskTeam', T('الفريق', 'team')], ['deskSpread', T('النشر على المواقع', 'publishing')]].filter(function (q) { return C[q[0]]; });
      return pool(Q, 3, function (q) { const t = Date.now(); return C[q[0]]().then(function (r) { d.n++; if (!r || r.ok === false) { if (!(r && r.why === 'notready')) d.bad.push(q[1]); } else if (Date.now() - t > 8000) d.bad.push(q[1] + T(' بطيئة', ' is slow')); if (q[0] === 'deskUnits' && r && r.ok) R.live = r.rows; }, function () { d.bad.push(q[1]); }); }).then(function () { end(d); });
    })();
    const shots = (function () {
      const s = step('photos', 'وحدة بالصدفة: صورها بتفتح', 'units at random: their photos open'), L = shuffle(P.filter(function (p) { return DARAK.photoCount(p); })).slice(0, 40);
      return pool(L, 6, function (p) { const i = Math.floor(Math.random() * Math.min(3, DARAK.photoCount(p))); return photo(DARAK.photoUrl(p, i)).then(function (ok) { s.n++; if (!ok) s.bad.push(String(p.code)); if (s.n % 8 === 0) out(); }); }).then(function () { end(s); });
    })();
    return Promise.all([links, data, db, shots]).then(function () {
      if (R.live) {
        /* A unit that is live in the inventory must have a page a customer can open. */
        const v = step('live', 'وحدة معروضة: ليها صفحة تفتح', 'live units: each has a page that opens'), have = {}; P.forEach(function (p) { have[p.code] = 1; });
        const L = R.live.filter(function (r) { return r.status === 'live' && !have[r.code]; }); v.n = R.live.filter(function (r) { return r.status === 'live'; }).length;
        return pool(L.slice(0, 30), 4, function (r) { return C.publicUnit ? C.publicUnit(r.code).then(function (x) { if (!x) v.bad.push(String(r.code)); }) : null; }).then(function () { end(v); });
      }
    }).then(function () { R.end = Date.now(); draw(); });
  }
  function out() {
    const o = $('[data-hout]'), R = S.run; if (!o || !R) return;
    const bad = R.steps.filter(function (s) { return s.state === 'bad'; }).length;
    o.innerHTML = '<ul class="hl__s">' + R.steps.map(function (s) { return '<li class="is-' + s.state + '">' + (s.state === 'on' ? '<i class="hl__spin" aria-hidden="true"></i>' : DARAK.icon(s.state === 'ok' ? 'check' : 'flag')) + '<span><b>' + Number(s.n).toLocaleString('en-US') + '</b> ' + esc(T(s.a, s.e)) + (s.bad.length ? '<small>' + esc(T('فيها مشكلة: ', 'With a problem: ') + s.bad.slice(0, 8).join(T('، ', ', ')) + (s.bad.length > 8 ? T(' و' + (s.bad.length - 8) + ' كمان', ' and ' + (s.bad.length - 8) + ' more') : '')) + '</small>' : '') + '</span></li>'; }).join('') + '</ul>' +
      (R.end ? '<p class="hl__v ' + (bad ? 'is-bad' : 'is-ok') + '">' + esc(bad ? T('فيه ' + bad + ' حاجة محتاجة تتصلح. ابعتلي اللي مكتوب فوق.', bad + (bad === 1 ? ' thing needs' : ' things need') + ' fixing. Send me what is written above.') : T('كله تمام. مفيش ولا مشكلة.', 'All fine. Not one problem.')) + '</p>' : '');
  }

  document.addEventListener('click', function (e) {
    const t = e.target, b = t.closest && t.closest('[data-hrun],[data-hfix]'); if (!b) return;
    if (b.hasAttribute('data-hrun')) { run(); return; }
    b.disabled = true;
    C.deskFaultDo(b.dataset.hfix, 'fixed', (document.querySelector('script[src*="guard.js"]') || { src: '' }).src.split('v=')[1]).then(function (r) { if (r && r.ok) { DARAK.toast(T('تمام. لو رجعت هتلاقيها هنا تاني.', 'Done. If it comes back you will see it here again.')); load(); } else { b.disabled = false; DARAK.toast(T('متحفظتش. جرّب تاني.', 'Not saved. Try again.')); } });
  });
  document.addEventListener('darak:lang', function () { if (host() && host().firstChild) draw(); });
  return { show: function () { draw(); return load(); }, load: load, run: run, _s: S };
})();
