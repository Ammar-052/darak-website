/* Helpers for a page served by tests/standin/server.js: load /__scan.js, then
   await SEED() and AS(JSON.parse(localStorage.K).ammar).
   SCAN finds Latin words a person would see or hear while the site is in Arabic */
window.SCAN = async function (urls, wait, prep) {
  const out = {};
  const OK = /^(https?:|www\.|darak|darakmadinaty|com|html|code|MZ-?|[A-Z]{0,3}\d+[A-Z\d]*|B\d+|VG\d*|PDF|EN|m²|JPG|PNG|MP4|HD|GB|MB|KB|WhatsApp|Wi|Fi|QR)$/i;
  const latin = s => (String(s).replace(/https?:\/\/\S+|\S+@\S+|\S+\.(html|com)\S*/g, '').match(/[A-Za-z][A-Za-z'’\-]+/g) || []).filter(w => !OK.test(w));
  for (const u of urls) {
    const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;inset:0;width:1200px;height:900px;z-index:99999;background:#fff;opacity:.02;pointer-events:none'; f.src = u; document.body.appendChild(f);
    await new Promise(r => { f.onload = r; setTimeout(r, 8000); }); await new Promise(r => setTimeout(r, wait || 1800));
    const W = f.contentWindow, d = f.contentDocument, hit = {}; if (!d || !d.body) { out[u] = 'NO DOC'; f.remove(); continue; }
    if (prep) { try { await prep(W, d); } catch (e) { hit['PREP ' + e.message] = 1; } }
    const add = (k, s) => { const w = latin(s); if (w.length) { const key = k + ': ' + String(s).trim().replace(/\s+/g, ' ').slice(0, 90); hit[key] = (hit[key] || 0) + 1; } };
    const tw = d.createTreeWalker(d.body, NodeFilter.SHOW_TEXT); let n;
    while ((n = tw.nextNode())) { const p = n.parentElement; if (!p || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(p.tagName) || p.closest('[data-raw],.pcard__title,.lz__t')) continue; add(p.tagName.toLowerCase() + (p.closest('[hidden]') ? '(hidden)' : ''), n.nodeValue); }
    d.querySelectorAll('[aria-label],[placeholder],[title],[alt]').forEach(e => { ['aria-label', 'placeholder', 'title', 'alt'].forEach(a => { if (e.getAttribute(a)) add('@' + a, e.getAttribute(a)); }); });
    add('TITLE', d.title); if (d.documentElement.lang !== 'ar' || d.documentElement.dir !== 'rtl') hit['LANG ' + d.documentElement.lang + '/' + d.documentElement.dir] = 1;
    out[u] = hit; f.remove();
  }
  return out;
};
window.AS = function (w) { localStorage.setItem('darak.desk.token', w.token); localStorage.setItem('darak.role', 'staff'); localStorage.setItem('darak.deals.on', '1'); localStorage.setItem('darak.who', JSON.stringify({ person: w.person, name: w.name_ar, name_ar: w.name_ar, name_en: w.name_en, role: w.role, may: w.may, desk: true })); };
window.SEED = async function () {
  const rpc = (f, b) => fetch('/__db/rpc/' + f, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json());
  const K = {}; for (const p of ['osama', 'rana', 'hisham', 'basmala', 'mohamed', 'ammar']) K[p] = await rpc('desk_in', { p_person: p, p_password: 'local-test', p_owner: 'local-test' });
  localStorage.K = JSON.stringify(K); const tm = n => new Date(Date.now() + n * 36e5).toISOString(), out = [], C = DARAK_CLOUD;
  AS(K.hisham);
  out.push(await C.deskLeadNew({ name: 'منى تجربة', phone: '01000000002', next_at: tm(20), message: 'عايزة فيلا 4 غرف في VG بحدود 25 مليون' }));
  out.push(await C.deskLeadNew({ name: 'سامي تجربة', phone: '01000000001', next_at: tm(-1), code: '131621700', message: 'سأل عن الوحدة' }));
  out.push(await C.deskEventSave(null, { title: 'معاينة مع سامي', kind: 'visit', at: tm(3), mins: 60, client: 'سامي تجربة', phone: '01000000001', unit: '131621700' }));
  out.push(await C.deskUnitKey(131621700, 'take', 'معاينة الساعة 5')); out.push(await C.deskUnitAgree(131621700, tm(200).slice(0, 10), true));
  out.push(await C.deskDealSave(null, { kind: 'sale', unit: '131621700', title: 'فيلا جاردنز 195 م', buyer: 'سامي تجربة', buyer_phone: '01000000001', seller: 'مالك تجربة', price: 23000000, com_buyer: 230000, com_seller: 230000, day: tm(0).slice(0, 10), parts: [{ person: 'hisham', part: 'client' }, { person: 'osama', part: 'show' }, { person: 'rana', part: 'unit' }], source: 'facebook' }));
  /* a client who asked about a unit that has since been taken off the site */
  const off = await fetch('/__db/rpc/public_units_changed', { method: 'POST', body: '{}' }).then(r => r.json());
  out.push(await C.deskLeadNew({ name: 'هاني تجربة', phone: '01000000004', next_at: tm(5), code: String(off.rows[0].code), message: 'سأل عن وحدة اتشالت' }));
  AS(K.ammar);
  out.push(await C.deskJobAdd({ title: 'صوّر الوحدة 131621700', kind: 'photos', person: 'basmala', due: tm(24), check: true, about_kind: 'unit', about_ref: '131621700' }));
  out.push(await C.deskNoticeDo('add', { title: 'اجتماع الفريق', body: 'الخميس الساعة 12 في المكتب', pinned: true }));
  return JSON.stringify(out.map(x => (x && x.ok ? 'ok' : JSON.stringify(x))));
};
/* every page: sideways scroll, page errors, help line, buttons without a name, small tap targets, broken pictures of ours */
window.SWEEP = async function (urls, w, wait, lang) {
  const out = {}; if (lang) localStorage.setItem('darak_lang', lang);
  for (const u of urls) {
    const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;top:0;left:0;width:' + w + 'px;height:820px;z-index:99999;background:#fff;opacity:.02;pointer-events:none;border:0'; document.body.appendChild(f);
    const errs = []; f.src = u;
    const t = setInterval(() => { try { const W = f.contentWindow; if (W && W.location.href !== 'about:blank' && !W.__h) { W.__h = 1; W.addEventListener('error', e => { if (e.message) errs.push(e.message + ' @' + String(e.filename).split('/').pop() + ':' + e.lineno); }); W.addEventListener('unhandledrejection', e => errs.push('PROMISE ' + (e.reason && e.reason.message || e.reason))); const ce = W.console.error; W.console.error = function () { errs.push('console ' + [].join.call(arguments, ' ').slice(0, 120)); ce.apply(W.console, arguments); }; } } catch (e) { } }, 1);
    await new Promise(r => { f.onload = r; setTimeout(r, 9000); }); await new Promise(r => setTimeout(r, wait || 1500)); clearInterval(t);
    const W = f.contentWindow, d = f.contentDocument, x = [], de = d.documentElement; const vis = e => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && W.getComputedStyle(e).visibility !== 'hidden'; };
    const over = de.scrollWidth - de.clientWidth; if (over > 1) { const big = [...d.querySelectorAll('body *')].filter(e => { const b = e.getBoundingClientRect(); return vis(e) && (b.right > w + 1 || b.left < -1) && W.getComputedStyle(e).position !== 'fixed'; }).slice(0, 3).map(e => e.tagName + '.' + String(e.className).slice(0, 30)); x.push('SIDEWAYS ' + over + ' ' + big.join(',')); }
    if (errs.length) x.push('ERR ' + [...new Set(errs)].join(' || '));
    const noname = [...d.querySelectorAll('button,a[href]')].filter(e => vis(e) && !e.textContent.trim() && !e.getAttribute('aria-label') && !e.title && !e.querySelector('img[alt]:not([alt=""])')); if (noname.length) x.push('NONAME ' + noname.length + ' ' + noname[0].outerHTML.slice(0, 90));
    if (d.body.classList.contains('team')) { const h = d.querySelector('#t-help'); x.push('help:' + (h && vis(h) ? h.innerText.trim().split('\n')[0].slice(0, 60) : 'NONE')); }
    if (lang === 'en') { const A = []; const tw = d.createTreeWalker(d.querySelector('main') || d.body, NodeFilter.SHOW_TEXT); let n; while ((n = tw.nextNode())) { const p = n.parentElement; if (!/^(SCRIPT|STYLE)$/.test(p.tagName) && vis(p) && /[\u0621-\u064A]{2}/.test(n.nodeValue) && !/تجربة/.test(n.nodeValue)) A.push(n.nodeValue.trim().slice(0, 50)); } if (A.length) x.push('ARABIC-IN-EN ' + A.length + ': ' + [...new Set(A)].slice(0, 6).join(' / ')); }
    const h1 = d.querySelectorAll('h1').length; if (h1 !== 1) x.push('h1=' + h1);
    out[u] = x.join(' ; ') || 'ok'; f.remove();
  }
  return JSON.stringify(out, null, 1);
};
window.PUB = ['index.html', 'properties.html', 'property.html?code=133131265', 'add-property.html', 'prices.html', 'owners.html', 'saved.html', 'my.html', 'contact.html', 'about.html', 'visit.html', '404.html', 'join.html'];
window.TEAM = ['staff.html#today', 'staff.html#jobs', 'staff.html#clients', 'staff.html#lead=2', 'staff.html#calendar', 'staff.html#deals', 'staff.html#requests', 'staff.html#units', 'staff.html#team', 'staff.html#notices', 'staff.html#tools', 'staff.html#me', 'staff.html#numbers', 'inventory.html', 'inventory.html#unit=131621700', 'call.html', 'owner.html', 'admin.html'];
window.OUT = () => ['darak.role', 'darak.who', 'darak.desk.token'].forEach(k => localStorage.removeItem(k));
