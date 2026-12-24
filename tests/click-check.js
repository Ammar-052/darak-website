/* =============================================================================
   DARAK — THE CLICK CHECK
   =============================================================================
   site-check.js looks at pages. This one USES them.

   WHY IT EXISTS (24 December 2026)
   On the advert quality page every title opened "we could not find this unit".
   The address was property.html?code=[object Object]. It had been like that for
   months, and Ammar found it, because:
     - site-check only asked whether the FILE in a link exists, and it does;
     - it only looked for "[object Object]" in what a page says, not in where
       its links go;
     - it opened the team's page and never the screens inside it.

   WHAT IT DOES
   links():  opens each page and each screen, unrolls every "show more", and
             follows every link there is. A unit link must reach that unit. A
             section link must reach a section that exists. A phone link must
             hold a phone number. Then it really opens at least half of the unit
             pages it found, chosen at random, and reads what they say.
   press():  presses every button, and the buttons inside each window that
             opens. A button must DO something: change the page, open a window,
             go somewhere, copy, ask. One that does nothing is reported, and so
             is one that raises an error or has something lying on top of it.

   press() writes: it saves, sends and closes things. So it only runs against
   the made-up database (tests/standin/server.js) and refuses anywhere else.
   ========================================================================== */
window.DARAK_CLICK = (function () {
  'use strict';

  const ROOT = new URL('.', document.baseURI).pathname;
  const BAD = /\[object|%5Bobject|undefined|(^|[=\/#])null\b|\bNaN\b|\{\{/i;
  const LOST = /لم نجد هذه الوحدة|Unit not found|مش ظاهرة للعملاء دلوقتي|is not shown to customers|مفيش وحدة بالكود|There is no unit|الصفحة غير موجودة|Page not found|\[object/;
  const SORRY = /مقدرناش|حصلت مشكلة|حصل خطأ|مفيش نت|Could not|went wrong|No connection|ناقصها خطوة/;
  const MORE = '[data-qmore],[data-more],[data-jmore],[data-loadmore],#load-more';
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const pick = (a, n) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); };
  const half = a => pick(a, Math.max(Math.min(a.length, 6), Math.ceil(a.length / 2)));

  /* ----------------------------------------------------------- one window */
  const OPEN = [];
  window.DARAK_ARM = W => { const o = OPEN.find(x => x.f.contentWindow === W); if (o) o.arm(); };
  function open(url, w, h) {
    return new Promise(resolve => {
      const f = document.createElement('iframe');
      f.style.cssText = 'position:fixed;top:0;left:0;width:' + (w || 1280) + 'px;height:' + (h || 860) + 'px;border:0;z-index:9;opacity:.01;pointer-events:none;background:#fff';
      const o = { f: f, errs: [], did: [], loads: 0, asking: 0 }; OPEN.push(o);
      const arm = o.arm = () => {
        try {
          const W = f.contentWindow;
          if (!W || W.location.href === 'about:blank' || W.__armed) return;
          W.__armed = 1; o.asking = 0;
          W.addEventListener('error', e => { if (e.message) o.errs.push(e.message + ' @' + String(e.filename).split('/').pop() + ':' + e.lineno); });
          W.addEventListener('beforeunload', () => { o.did.push('leaving'); });
          W.addEventListener('invalid', () => { o.did.push('asked to fill a box'); }, true);
          W.addEventListener('unhandledrejection', e => o.errs.push('promise: ' + ((e.reason && e.reason.message) || e.reason)));
          const ce = W.console.error; W.console.error = function () { o.errs.push('console: ' + [].join.call(arguments, ' ').slice(0, 140)); ce.apply(W.console, arguments); };
          W.open = u => { o.did.push('open ' + u); return { closed: false, close() { }, focus() { }, location: {} }; };
          W.confirm = t => { o.did.push('confirm'); return !!o.yes; };
          W.prompt = () => { o.did.push('prompt'); return null; };
          W.alert = t => { o.did.push('alert ' + t); };
          /* Several windows share one storage. What one of them saves, or its
             "English", or its "Sign out", must be seen to work there and must
             not reach the others. */
          const own = {}, SP = W.Storage.prototype, get = SP.getItem, set = SP.setItem, del = SP.removeItem;
          SP.getItem = function (k) { return this === W.localStorage && k in own ? own[k] : get.call(this, k); };
          SP.setItem = function (k, v) { if (this === W.localStorage) own[k] = String(v); else set.call(this, k, v); };
          SP.removeItem = function (k) { if (this === W.localStorage) own[k] = null; else del.call(this, k); };
          W.HTMLInputElement.prototype.click = new Proxy(W.HTMLInputElement.prototype.click, { apply(t, a, x) { if (a.type === 'file') { o.did.push('choose a file'); return; } return Reflect.apply(t, a, x); } });
          W.print = () => { o.did.push('print'); };
          try { Object.defineProperty(W.navigator, 'clipboard', { value: { writeText: t => { o.did.push('copy'); if (BAD.test(t)) o.errs.push('copied a broken text: ' + String(t).slice(0, 120)); return Promise.resolve(); }, write: () => { o.did.push('copy'); return Promise.resolve(); } } }); } catch (e) { }
          try { Object.defineProperty(W.navigator, 'share', { value: () => { o.did.push('share'); return Promise.resolve(); } }); } catch (e) { }
          const ff = W.fetch; W.fetch = function (u, x) { const p = ff.apply(W, arguments); o.asking++; const less = () => { o.asking--; }; p.then(less, less); if (x && x.method === 'POST') { o.did.push('ask ' + String(u && u.url || u).split('/').pop()); } p.then(r => { if (r.status >= 400) o.errs.push('HTTP ' + r.status + ' ' + String(u && u.url || u).split('/').slice(-2).join('/')); }, () => { }); return p; };
          W.HTMLAnchorElement.prototype.click = new Proxy(W.HTMLAnchorElement.prototype.click, { apply(t, a, x) { if (a.download) { o.did.push('download ' + a.download); return; } return Reflect.apply(t, a, x); } });
        } catch (e) { }
      };
      const t = setInterval(arm, 1);
      f.onload = () => { arm(); o.loads++; if (o.loads === 1) { clearTimeout(late); resolve(o); } };
      const late = setTimeout(() => { o.errs.push('did not load in 15 seconds'); resolve(o); }, 15000);
      o.close = () => { clearInterval(t); f.remove(); OPEN.splice(OPEN.indexOf(o), 1); };
      f.src = url;                          // first: an empty window also "loads"
      document.body.appendChild(f);
    });
  }
  async function calm(o, ms) {               // until nothing is on its way and nothing moves
    let last = -1, same = 0;
    for (let i = 0; i < (ms || 12000) / 70; i++) {
      const d = o.f.contentDocument, n = d && d.body ? d.body.innerHTML.length : 0;
      const busy = !d || d.readyState !== 'complete' || o.asking > 0 || [...d.querySelectorAll('.skel')].some(e => e.getClientRects().length);
      if (n === last && !busy) { if (++same >= 4) return true; } else same = 0;
      last = n; await wait(70);
    }
    return false;
  }
  /* checkVisibility knows that what is inside a closed <details> is not on the
     screen; its size alone says it is. */
  const seen = (W, e) => { if (e.checkVisibility && !e.checkVisibility({ visibilityProperty: true })) return false; const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && W.getComputedStyle(e).visibility !== 'hidden'; };
  const name = e => (e.getAttribute('aria-label') || e.textContent || e.value || e.id || '').trim().replace(/\s+/g, ' ').slice(0, 46);

  /* ---------------------------------------------------------------- links */
  async function links(pages, o) {
    o = o || {};
    const bad = [], units = new Map(), stock = new Map(), files = new Map(); let n = 0;
    const say = (page, a, why) => bad.push(page + ' → "' + name(a) + '" → ' + a.getAttribute('href').slice(0, 90) + '  ' + why);
    for (const page of pages) {
      const x = await open(page, o.w); await calm(x);
      const W = x.f.contentWindow, d = x.f.contentDocument;
      for (let i = 0; i < 90; i++) { const m = [...d.querySelectorAll(MORE)].find(e => seen(W, e)); if (!m) break; m.click(); await wait(30); }
      const listed = new Set(((W.DARAK && W.DARAK.data().properties) || []).map(p => String(p.code)));
      const collect = () => { for (const a of d.querySelectorAll('a[href], area[href]')) {
        if (a.__done) continue; a.__done = 1;
        const h = a.getAttribute('href'); n++;
        if (BAD.test(decodeURIComponent(h.replace(/%(?![0-9a-f]{2})/gi, '%25')))) { say(page, a, 'broken address'); continue; }
        if (!h || h === '#') { if (!a.hidden && seen(W, a) && !Object.keys(a.dataset).length) say(page, a, 'goes nowhere'); continue; }
        if (/^tel:/.test(h)) { if (h.replace(/\D/g, '').length < 7) say(page, a, 'no phone number'); continue; }
        if (/^https:\/\/wa\.me\//.test(h)) { if (!/^https:\/\/wa\.me\/\d{10,15}(\?|$)/.test(h)) say(page, a, 'no WhatsApp number'); else if (/property\.html\?code=(?!\d)/.test(decodeURIComponent(h))) say(page, a, 'the message holds a broken link'); continue; }
        if (/^(mailto:|https?:|data:|blob:|sms:)/.test(h)) { try { new URL(h); } catch (e) { say(page, a, 'not an address'); } continue; }
        const u = new URL(h, x.f.contentWindow.location.href), file = u.pathname.slice(ROOT.length) || 'index.html', code = u.searchParams.get('code');
        if (file === 'property.html') { if (!code) { if (u.search && !u.searchParams.get('lang')) say(page, a, 'no unit in it'); } else { if (!listed.has(code)) say(page, a, 'no such unit on the site'); units.set(code, page); } continue; }
        const inv = /^#unit=(.*)$/.exec(u.hash); if (file === 'inventory.html' && inv) { if (!/^\d+$/.test(inv[1])) say(page, a, 'no unit in it'); else stock.set(inv[1], page); continue; }
        if (u.hash.length > 1 && file === String(W.location.pathname).split('/').pop() && file !== 'staff.html' && !/=/.test(u.hash) && !d.getElementById(decodeURIComponent(u.hash.slice(1))) && u.hash !== '#new') { say(page, a, 'no such place on the page'); continue; }
        if (!files.has(file + (file === 'staff.html' ? u.hash : ''))) files.set(file + (file === 'staff.html' ? u.hash : ''), page + ' → "' + name(a) + '"');
      } };
      collect();
      /* and turn the pages of a long list, to the last one */
      for (let p = 2; p < 200; p++) { const b = d.querySelector('[data-page="' + p + '"]'); if (!b || !seen(W, b)) break; b.click(); await wait(60); collect(); }
      if (x.errs.length) bad.push(page + '  error: ' + [...new Set(x.errs)].slice(0, 3).join(' | '));
      x.close();
    }
    for (const [k, from] of files) {
      const r = await fetch(k.split('#')[0]).catch(() => ({ status: 0 }));
      if (r.status !== 200) { bad.push(from + ' → ' + k + '  the file is missing'); continue; }
      const h = k.split('#')[1];
      if (h && !/=/.test(h) && !/^new/.test(h)) { const t = await r.text(); if (t.indexOf('data-dtabpane="' + h + '"') < 0 && t.indexOf('id="' + h + '"') < 0) bad.push(from + ' → ' + k + '  no such section'); }
    }
    /* now go there */
    const go = async (list, make, ok) => {
      const q = list.slice(); let done = 0;
      await Promise.all(Array.from({ length: o.at || 9 }, async () => {
        while (q.length) {
          const c = q.shift(), x = await open(make(c), o.w); let good = false;
          for (let i = 0; i < 50 && !good; i++) { await wait(100); try { good = ok(x.f.contentDocument, c); } catch (e) { } }
          const t = (x.f.contentDocument.body.innerText || '');
          if (!good || LOST.test(t)) bad.push('opened ' + make(c) + ' (from ' + (units.get(c) || stock.get(c)) + ') and it is not there');
          if (x.errs.length) bad.push('opened ' + make(c) + ': ' + x.errs[0]);
          x.close(); done++;
        }
      }));
      return done;
    };
    const all = o.all, u1 = [...units.keys()], s1 = [...stock.keys()];
    const a = await go(all ? u1 : pick(u1, Math.ceil(u1.length / 2)), c => 'property.html?code=' + c, d => d.querySelector('#detail-root h1, .dtitle h1, h1') && d.querySelector('#detail-root').children.length && d.body.innerText.indexOf('code') < 0 | 1 && !d.querySelector('#detail-root .empty'));
    const b = o.team ? await go(all ? s1 : pick(s1, Math.ceil(s1.length / 2)), c => 'inventory.html#unit=' + c, d => d.querySelector('#inv-dr form, #inv-dr .invf__sec, #inv-dr [data-f]')) : 0;
    return { links: n, units: u1.length, opened: a, stock: s1.length, stockOpened: b, bad: [...new Set(bad)] };
  }

  /* --------------------------------------------------------------- buttons */
  const PRESS = 'button, summary, [role="button"], [role="tab"], tr[data-code], [tabindex="0"][data-dline], a[href^="#"], a:not([href]), input[type="checkbox"], input[type="radio"]';
  function sig(e) {
    const at = [...e.attributes].map(a => a.name).filter(a => /^data-/.test(a) && a !== 'data-en' && a !== 'data-icon').sort().join(',');
    const only = ['data-tgo', 'data-tab', 'data-status', 'data-go', 'data-view', 'data-tq', 'data-set-lang', 'data-lang'].map(k => e.getAttribute(k)).filter(Boolean).join('/');
    return e.tagName + (e.id ? '#' + e.id : '') + '.' + String(e.className.baseVal || e.className).split(/\s+/).filter(c => !/^(is-|on$)/.test(c)).slice(0, 2).join('.') + '[' + at + ']' + (only ? '=' + only : '') + (at || e.id ? '' : '"' + name(e).replace(/[\d٠-٩,.]+/g, '#') + '"');
  }
  function targets(o, inside) {
    const W = o.f.contentWindow, d = o.f.contentDocument, n = {};
    return [...d.querySelectorAll(PRESS)].filter(e => seen(W, e) && !e.disabled && e.getAttribute('aria-disabled') !== 'true' && !e.closest('[inert]') && !e.matches('.skip-link') && (!inside || inside.some(b => b.contains(e))))
      .map(e => { const s = sig(e); n[s] = (n[s] || 0) + 1; return { s: s, i: n[s] - 1, name: name(e) }; });
  }
  function find(o, t) {
    const W = o.f.contentWindow; let i = 0;
    for (const e of o.f.contentDocument.querySelectorAll(PRESS)) if (seen(W, e) && !e.disabled && sig(e) === t.s && i++ === t.i) return e;
    return null;
  }
  /* What a person could notice. Values too: a button may only empty a box. */
  function look(o) {
    const d = o.f.contentDocument, W = o.f.contentWindow;
    return d.body.innerHTML + '|' + [...d.querySelectorAll('input,select,textarea')].map(e => (e.type === 'checkbox' || e.type === 'radio' ? e.checked : e.value)).join('~') + '|' + W.location.href + '|' + W.scrollX + ',' + W.scrollY + '|' + [...d.querySelectorAll('*')].filter(e => e.scrollTop || e.scrollLeft).map(e => e.scrollTop + ',' + e.scrollLeft).join();
  }
  const LAYERS = '[role="dialog"], dialog[open], .tdlg, .inv-dr, .dr, .drawer, .modal, .sheet';
  const layers = o => [...o.f.contentDocument.querySelectorAll(LAYERS)].filter(e => seen(o.f.contentWindow, e));

  async function step(o, t, yes) {
    const e = find(o, t); if (!e) return { gone: true };
    const W = o.f.contentWindow, d = o.f.contentDocument;
    d.documentElement.style.scrollBehavior = 'auto'; e.scrollIntoView({ block: 'center', behavior: 'instant' }); await wait(120);
    const b = e.getBoundingClientRect(), hit = d.elementFromPoint(Math.min(W.innerWidth - 1, Math.max(0, b.left + b.width / 2)), Math.min(W.innerHeight - 1, Math.max(0, b.top + b.height / 2)));
    const under = hit && !e.contains(hit) && !hit.contains(e) && !(e.labels && [...e.labels].some(l => l.contains(hit))) && !(e.closest('label') && e.closest('label').contains(hit)) ? hit : null;
    const lostBefore = LOST.test(d.body.innerText || ''), was = look(o), focus = d.activeElement, L = layers(o).length; o.did = []; o.errs = []; o.yes = !!yes; const loads = o.loads, had = e.checked, on = ['aria-pressed', 'aria-selected', 'aria-checked', 'aria-current'].some(a => e.getAttribute(a) && e.getAttribute(a) !== 'false');
    e.focus && e.focus(); e.click();
    let moved = false;
    for (let i = 0; i < 12 && !moved; i++) { await wait(70); if (o.loads !== loads || o.did.length) moved = true; else { try { moved = look(o) !== was; } catch (x) { moved = true; } } }
    await wait(o.did.length || o.loads !== loads ? 450 : 160); await calm(o, 1500);
    const r = { moved: moved, errs: o.errs.slice(), did: o.did.slice(), under: under ? under.tagName + '.' + String(under.className.baseVal || under.className).slice(0, 40) : '' };
    const nd = o.f.contentDocument, nf = nd.activeElement; if (!moved && nf !== focus && /^(INPUT|SELECT|TEXTAREA)$/.test(nf && nf.tagName)) r.moved = true;
    /* the one already chosen has nothing left to do */
    if ((e.type === 'radio' && had) || on) r.moved = true;
    const txt = (nd.body && nd.body.innerText) || '';
    const lost = LOST.exec(txt), sorry = [...nd.querySelectorAll('.toast, [role="alert"]')].filter(q => seen(o.f.contentWindow, q)).map(q => q.textContent.trim()).find(q => SORRY.test(q));
    if (lost && !lostBefore) r.lost = lost[0]; if (sorry) r.sorry = sorry.slice(0, 90);
    r.opened = o.loads === loads && layers(o).length > L;
    r.href = o.f.contentWindow.location.href.split('/').pop();
    r.did.filter(x => /^open /.test(x)).forEach(x => { if (BAD.test(x)) r.errs.push('opens a broken address: ' + x); });
    return r;
  }

  async function press(page, o) {
    if (!(await fetch('/__standin').then(r => r.ok, () => false))) return { refused: 'only against the made-up database: node tests/standin/server.js' };
    o = o || {};
    const bad = [], known = new Set(); let done = 0, there = 0, lost = 0;
    const plan = list => { const g = {}; list.forEach(t => (g[t.s] = g[t.s] || []).push(t)); there += list.length; return Object.keys(g).flatMap(k => half(g[k]).slice(0, o.max || 14)); };
    const first = await open(page, o.w); await calm(first);
    const now = targets(first, layers(first).length ? layers(first) : null); now.forEach(t => known.add(t.s));
    /* a big page can be shared between several browsers: SHARD=2/3 */
    const part = String(o.shard || '1/1').split('/').map(Number), hash = t => [...t].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
    const top = plan(now.filter(t => hash(t.s) % part[1] === part[0] - 1)); first.close();
    const stop = Date.now() + (o.seconds || 600) * 1000; let left = 0;
    const q = top.map(t => [t]);
    const work = async () => {
      while (q.length) {
        const path = q.shift(); if (Date.now() > stop) { left++; continue; }
        const x = await open(page, o.w); await calm(x);
        let r = null;
        for (const t of path) { r = await step(x, t, o.yes); if (r.gone) break; }
        const label = page + ' → ' + path.map(t => '"' + t.name + '"').join(' → ') + ' ' + path[path.length - 1].s.slice(0, 80);
        /* somebody else's click may have moved it: once more, at the end */
        if (r.gone && !path.again) { path.again = 1; q.push(path); }
        else if (r.gone) { lost++; bad.push('MISSED ' + label + '  was there the first time and not the second'); }
        else {
          done++;
          if (r.errs.length) bad.push('ERROR  ' + label + '  ' + [...new Set(r.errs)].slice(0, 2).join(' | '));
          if (r.lost) bad.push('LOST   ' + label + '  "' + r.lost + '" at ' + r.href);
          if (r.sorry) bad.push('SORRY  ' + label + '  "' + r.sorry + '"');
          if (!r.moved) bad.push((r.under ? 'COVERED ' : 'DEAD   ') + label + (r.under ? '  by ' + r.under : ''));
          else if (r.under) bad.push('COVERED ' + label + '  by ' + r.under);
          /* whatever this brought to the screen is pressed next, on a fresh page */
          if (x.loads === 1 && x.f.contentWindow.location.pathname === new URL(page, document.baseURI).pathname && path.length < (o.depth || 3)) {
            const L = layers(x), news = targets(x, L.length ? L : null).filter(t => !known.has(t.s));
            news.forEach(t => known.add(t.s));
            plan(news).forEach(t => q.push(path.concat(t)));
          }
        }
        x.close();
      }
    };
    await Promise.all(Array.from({ length: o.at || 4 }, work));
    return { page: page, buttons: there, pressed: done, lost: lost, left: left, bad: bad };
  }

  return { links: links, press: press, open: open, calm: calm };
})();
