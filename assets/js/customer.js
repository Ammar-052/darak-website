/* =============================================================================
   DARAK — THE CUSTOMER VERSION (window.DARAK_ME)

   One site, two versions. The team's half is team.js; this is the other half,
   and it is on every public page:

     - the bar under the thumb on a phone: Home, Search, Saved, My space, Menu
     - what this visitor did here: units they opened, the price each one had
       when they kept it, the requests they sent
     - "My space" (my.html), which shows all of it, says where each request has
       got to, and lets the customer answer: confirm a viewing, ask for another
       time, cancel, or say that nobody called
     - for a member of the team who opened the customer version, one strip with
       the way back

   NO ACCOUNT. A request gets a random id (a uuid) when it is sent, this browser
   keeps it, and the database gives the state of a request only to whoever holds
   that id. The page says so, and it can be opened on a second phone by link.
   ========================================================================== */
window.DARAK_ME = (function () {
  'use strict';

  const K_TRACK = 'darak.tracks', K_SEEN = 'darak_recent', K_PRICE = 'darak_prices', K_LAST = 'darak.my.last';
  const $ = function (s, r) { return (r || document).querySelector(s); };
  const T = function (a, b) { return I18N.lang === 'ar' ? a : b; };
  const esc = function (s) { return DARAK.esc(s == null ? '' : String(s)); };
  const PAGE = (location.pathname.split('/').pop() || 'index.html').replace(/\.html$/, '') || 'index';

  function get(k, d) { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
  function put(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function cloud() { const C = window.DARAK_CLOUD; return C && C.on && C.on() ? C : null; }
  function unit(code) { return DARAK.data().properties.find(function (p) { return String(p.code) === String(code); }); }

  /** Is this browser a member of the team looking at the customer version? */
  function staff() { try { return !!localStorage.getItem('darak.desk.token'); } catch (e) { return false; } }

  /* ------------------------------------------------------------ REMEMBER */
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  function newTrack() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    const h = Array.prototype.map.call(b, function (x) { return (x + 256).toString(16).slice(1); }).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }
  function tracks() { return get(K_TRACK, []).filter(function (t) { return t && UUID.test(t.t); }); }
  function track(id, code) {
    if (!UUID.test(id)) return;
    const all = tracks().filter(function (t) { return t.t !== id; });
    all.unshift({ t: id, code: code || null, at: Date.now() });
    put(K_TRACK, all.slice(0, 40));
    try { sessionStorage.removeItem(K_LAST); } catch (e) { /* none */ }
  }
  function seen() { return get(K_SEEN, []).filter(function (x) { return x && x.c; }); }
  function sawUnit(p) {
    if (!p || !p.code) return;
    const all = seen().filter(function (x) { return String(x.c) !== String(p.code); });
    all.unshift({ c: String(p.code), at: Date.now() });
    put(K_SEEN, all.slice(0, 24));
  }
  /* The price a unit had the day it was kept, so a drop can be shown. */
  function savedCodes() { return window.DARAK_SHORTLIST ? DARAK_SHORTLIST.list() : get('darak_saved', []); }
  function notePrices() {
    const now = savedCodes(), old = get(K_PRICE, {}), next = {};
    now.forEach(function (c) {
      const p = unit(c), v = old[c] || (p && DARAK.effectivePrice(p));
      if (v) next[c] = v;
    });
    put(K_PRICE, next);
  }
  function moved(p) {
    const was = Number(get(K_PRICE, {})[String(p.code)]), is = DARAK.effectivePrice(p);
    return was && is && was !== is ? { was: was, is: is, down: is < was } : null;
  }

  /* ------------------------------------------------------------ REQUESTS */
  let R = null;                                    // the answer from my_requests
  async function load(force) {
    const C = cloud(), ts = tracks();
    if (!C || !ts.length) { R = []; return R; }
    if (!force) {
      try {
        const c = JSON.parse(sessionStorage.getItem(K_LAST) || 'null');
        if (c && Date.now() - c.at < 120000) { R = c.r; return R; }
      } catch (e) { /* ask again */ }
    }
    try {
      R = (await C.myRequests(ts.map(function (t) { return t.t; }))) || [];
      try { sessionStorage.setItem(K_LAST, JSON.stringify({ at: Date.now(), r: R })); } catch (e) { /* fine */ }
    } catch (e) { R = null; }
    return R;
  }
  /* The office gave a time and is waiting for a yes. A request the customer
     has only just sent, or a time they asked to change, is not that. */
  function needsYes(r) {
    return r.stage === 'asked' && !!r.who && !past(r) && !askedMove(r);
  }
  function askedMove(r) {
    const mine = tracks().find(function (t) { return t.t === r.track; }) || {};
    return r.state === 'moved' && mine.m === (r.date || '') + (r.time || '');
  }
  function past(r) { return !!r.date && String(r.date).slice(0, 10) < DARAK.today(); }
  function waiting() { return (R || []).filter(function (r) { return needsYes(r) || r.claims; }).length; }

  /* ----------------------------------------------------------- THE FRAME */
  function drawFrame() {
    /* the way back, for the team */
    let s = $('#cstaff');
    if (staff()) {
      if (!s) { s = document.createElement('div'); s.id = 'cstaff'; s.className = 'cstaff'; document.body.insertBefore(s, document.body.firstChild); }
      const code = PAGE === 'property' ? DARAK.params().get('code') : '';
      s.innerHTML = '<span>' + DARAK.icon('eye') + '<b>' + esc(T('دي نسخة العميل', 'This is the customer version')) + '</b></span>' +
        '<span class="cstaff__go">' +
        (code ? '<a href="inventory.html#unit=' + esc(code) + '">' + esc(T('افتح الوحدة في المخزون', 'Open this unit in the inventory')) + '</a>' : '') +
        '<a class="cstaff__b" href="staff.html">' + esc(T('ارجع لنسخة الفريق', 'Back to the team version')) + '</a></span>';
    } else if (s) s.remove();

    /* the phone bar; a unit's own page has its call-and-WhatsApp bar there */
    if (!document.body.classList.contains('has-mobilebar')) {
      let b = $('#cbar');
      if (!b) {
        b = document.createElement('nav'); b.id = 'cbar'; b.className = 'cbar';
        document.body.appendChild(b); document.body.classList.add('has-cbar');
        b.addEventListener('click', function (e) {
          if (!e.target.closest('[data-cmenu]')) return;
          const o = $('[data-drawer-open]'); if (o) o.click();
        });
      }
      b.setAttribute('aria-label', T('القائمة السريعة', 'Quick menu'));
      const n = savedCodes().length, w = waiting();
      const it = function (page, href, ico, label, badge, hot) {
        return '<a href="' + href + '"' + (PAGE === page ? ' aria-current="page"' : '') + '>' + DARAK.icon(ico) + '<span>' + esc(label) + '</span>' +
          (badge ? '<b class="' + (hot ? 'is-hot' : '') + '">' + I18N.num(badge) + '</b>' : '') + '</a>';
      };
      b.innerHTML = it('index', 'index.html', 'home', T('الرئيسية', 'Home')) +
        it('properties', 'properties.html', 'search', T('ابحث', 'Search')) +
        it('saved', 'saved.html', 'star', T('المحفوظات', 'Saved'), n) +
        it('my', 'my.html', 'user', T('مساحتي', 'My space'), w, true) +
        '<button type="button" data-cmenu>' + DARAK.icon('menu') + '<span>' + esc(T('القائمة', 'Menu')) + '</span></button>';
    }
    const dot = $('#my-link .mydot');
    if (dot) { dot.hidden = !waiting(); dot.textContent = I18N.num(waiting()); }
  }

  /* ------------------------------------------------------------ PIECES */
  function mini(code, extra) {
    const p = unit(code); if (!p) return '';
    const m = moved(p);
    return '<a class="mini" href="' + esc(DARAK.propertyUrl(p.code)) + '">' +
      '<img src="' + esc(DARAK.photoUrl(p, 0)) + '" alt="" width="260" height="170" loading="lazy" decoding="async">' +
      '<span class="mini__t">' + esc(DARAK.unitTitle(p)) + '</span>' +
      '<span class="mini__p">' + esc(I18N.money(DARAK.effectivePrice(p))) + '</span>' +
      (m && m.down ? '<span class="mini__d">' + esc(T('نزل السعر ', 'Price down by ') + I18N.money(m.was - m.is)) + '</span>' : '') +
      '<span class="mini__w">' + esc(DARAK.locationLine(p)) + '</span>' + (extra || '') + '</a>';
  }
  function row(html) { return '<div class="minis">' + html + '</div>'; }

  /* Units like the ones they opened and kept: same purpose and type, within a
     quarter of the middle price. Says why, or it is just an advert. */
  function forYou() {
    const codes = savedCodes().concat(seen().map(function (x) { return x.c; })).filter(function (c, i, a) { return a.indexOf(c) === i; });
    const mine = codes.map(unit).filter(Boolean);
    if (mine.length < 2) return null;
    const most = function (f) {
      const n = {}; mine.forEach(function (p) { const k = p[f]; if (k) n[k] = (n[k] || 0) + 1; });
      return Object.keys(n).sort(function (a, b) { return n[b] - n[a]; })[0];
    };
    const purpose = most('purpose'), type = most('type');
    const like = mine.filter(function (p) { return p.purpose === purpose && p.type === type; });
    const pr = like.map(DARAK.effectivePrice).filter(Boolean).sort(function (a, b) { return a - b; });
    const mid = pr[Math.floor(pr.length / 2)];
    if (!mid) return null;
    const city = {}; like.forEach(function (p) { city[p.city] = 1; });
    const out = DARAK.search({ purpose: purpose, type: [type] }, 'new').filter(function (p) {
      const v = DARAK.effectivePrice(p);
      return codes.indexOf(String(p.code)) < 0 && city[p.city] && v >= mid * .75 && v <= mid * 1.25 && DARAK.isOpen(p);
    }).slice(0, 8);
    if (!out.length) return null;
    return {
      units: out,
      why: T('لأنك تصفّحت ', 'Because you looked at ') + DARAK.typeLabel(type) + ' · ' + DARAK.label(DARAK.data().purposes, purpose) + T(' بسعر قريب من ', ' at around ') + I18N.money(mid)
    };
  }

  /* --------------------------------------------------------------- HOME */
  function drawHome() {
    const h = $('#home-mine'); if (!h) return;
    const next = (R || []).filter(function (r) { return (r.stage === 'visit' || r.stage === 'asked') && !past(r); })[0];
    const s = seen().filter(function (x) { return unit(x.c); }).slice(0, 8);
    if (!next && s.length < 2) { h.hidden = true; h.innerHTML = ''; return; }
    h.hidden = false;
    h.innerHTML = '<div class="container">' +
      '<div class="section-head"><div class="section-head__text"><h2>' + esc(T('أكمل من حيث توقفت', 'Pick up where you left off')) + '</h2></div>' +
      '<a class="arrowlink" href="my.html"><span>' + esc(T('افتح مساحتي', 'Open my space')) + '</span>' + DARAK.icon('arrow') + '</a></div>' +
      (next ? '<a class="homenext" href="my.html">' + DARAK.icon('calendar') + '<b>' + esc(next.stage === 'visit' ? T('معاينتك: ', 'Your viewing: ') : T('طلبت معاينة: ', 'You asked for a viewing: ')) + '</b><span>' + esc(whenWord(next)) + '</span></a>' : '') +
      (s.length > 1 ? row(s.map(function (x) { return mini(x.c); }).join('')) : '') + '</div>';
  }

  /* ----------------------------------------------------------- MY SPACE */
  const SLOT = { any: ['أي وقت', 'any time'], morning: ['صباحاً', 'morning'], afternoon: ['بعد الظهر', 'afternoon'], evening: ['مساءً', 'evening'] };
  function timeWord(t) {
    if (!t) return '';
    if (SLOT[t]) return T(SLOT[t][0], SLOT[t][1]);
    const m = /^(\d{1,2}):(\d{2})/.exec(t); if (!m) return t;
    const h = Number(m[1]);
    return (h % 12 || 12) + ':' + m[2] + ' ' + (h < 12 ? T('ص', 'AM') : T('م', 'PM'));
  }
  function whenWord(r) {
    if (!r.date) return '';
    const d = new Date(String(r.date).slice(0, 10) + 'T12:00:00');
    return d.toLocaleDateString(I18N.lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) + (r.time ? ' · ' + timeWord(r.time) : '');
  }
  const STEPS = [['وصلنا طلبك', 'We have it'], ['مع مستشار', 'With a consultant'], ['تم التواصل', 'In touch'], ['المعاينة', 'Viewing']];
  const AT = { sent: 0, taken: 1, talking: 2, asked: 2, visit: 3, visited: 3, closed: 3 };
  function steps(r) {
    /* A viewing time the customer asked for in the form is not "in touch". */
    const n = r.stage === 'asked' && !r.who ? 0 : r.stage === 'asked' && !(r.claims || r.called) ? 1 : AT[r.stage];
    return '<ol class="mysteps">' + STEPS.map(function (s, i) {
      return '<li class="' + (i < n || (i === n) ? 'is-on' : '') + (i === n ? ' is-now' : '') + '">' + esc(T(s[0], s[1])) + '</li>';
    }).join('') + '</ol>';
  }
  function say(r) {
    const who = r.who ? T(r.who.ar, r.who.en) : '';
    if (r.stage === 'closed') return T('هذا الطلب انتهى. أرسل طلباً جديداً في أي وقت.', 'This request is finished. Send a new one any time.');
    if (r.stage === 'visited') return T('تمت المعاينة. ما رأيك؟ اكتب لنا.', 'You have seen it. What did you think? Write to us.');
    if (r.stage === 'visit') return T('موعدك مؤكد: ', 'Confirmed: ') + whenWord(r) + (who ? T(' مع ', ' with ') + who : '');
    if (r.stage === 'asked' && needsYes(r)) return T('الموعد المقترح للمعاينة: ', 'Proposed viewing time: ') + whenWord(r) + (who ? T(' مع ', ' with ') + who : '');
    if (r.stage === 'asked' && askedMove(r)) return T('طلبت موعداً آخر. ستصلك مكالمة بالموعد الجديد.', 'You asked for another time. We will call you with a new one.');
    if (r.stage === 'asked') return T('طلبت معاينة: ', 'You asked for a viewing: ') + whenWord(r) + T('. سيتصل بك مستشار ليؤكد الوقت.', '. A consultant will call to confirm the time.');
    if (r.stage === 'talking') return who ? T('طلبك مع ', 'Your request is with ') + who + '.' : T('طلبك قيد المتابعة.', 'Your request is being handled.');
    if (r.stage === 'taken') return T('طلبك الآن مع ', 'Your request is now with ') + who + T('. ستصلك مكالمة.', '. You will get a call.');
    return T('وصلنا طلبك. سيتصل بك مستشار في مواعيد العمل.', 'We have your request. A consultant will call you during working hours.');
  }
  let OPEN = null;                                 // which request has its message box open
  function req(r) {
    const p = r.code && unit(r.code);
    const b = function (what, label, cls) { return '<button type="button" class="btn btn--sm ' + (cls == null ? 'btn--ghost' : cls) + '" data-myact="' + what + '" data-t="' + esc(r.track) + '">' + esc(label) + '</button>'; };
    const live = r.stage !== 'closed', visit = live && r.date && !past(r) && (r.stage === 'visit' || r.stage === 'asked');
    return '<article class="myreq' + (needsYes(r) || r.claims ? ' is-hot' : '') + '" data-req="' + esc(r.track) + '">' +
      (p ? '<a class="myreq__u" href="' + esc(DARAK.propertyUrl(p.code)) + '"><img src="' + esc(DARAK.photoUrl(p, 0)) + '" alt="" width="120" height="90" loading="lazy"><span><b>' + esc(DARAK.unitTitle(p)) + '</b><small>' + esc(T('كود ', 'Ref ') + r.code) + ' · ' + esc(I18N.date(String(r.at).slice(0, 10))) + '</small></span></a>'
        : '<div class="myreq__u"><span><b>' + esc(r.code ? T('وحدة كود ', 'Unit ref ') + r.code : T('طلب مساعدة في البحث', 'Help with a search')) + '</b><small>' + esc(I18N.date(String(r.at).slice(0, 10))) + '</small></span></div>') +
      steps(r) + '<p class="myreq__s">' + esc(say(r)) + '</p>' +
      (r.claims ? '<div class="myreq__q"><b>' + esc(T('هل اتصل بك أحد من دارك؟', 'Did somebody from Darak call you?')) + '</b>' + b('called', T('نعم', 'Yes'), '') + b('notcalled', T('لا، لم يتصل أحد', 'No, nobody did')) + '</div>' : '') +
      (r.called === false ? '<p class="myreq__n">' + esc(T('أبلغنا المكتب أن أحداً لم يتصل بك. ستصلك مكالمة.', 'The office knows nobody called you. You will hear from us.')) + '</p>' : '') +
      (live ? '<div class="myreq__a">' +
        (needsYes(r) ? b('confirm', T('مناسب، أكّد الموعد', 'That works, confirm'), '') : '') +
        (visit && r.stage === 'visit' ? '<button type="button" class="btn btn--sm" data-myics="' + esc(r.track) + '">' + DARAK.icon('calendar') + esc(T('أضفه لتقويمك', 'Add to calendar')) + '</button>' : '') +
        (visit ? b('move', T('موعد آخر', 'Another time')) + b('cancel', T('إلغاء المعاينة', 'Cancel the viewing')) : '') +
        b('ask', T('اكتب لنا', 'Write to us')) + '</div>' : '') +
      (OPEN && OPEN.t === r.track ? '<form class="myreq__f" data-myform="' + esc(OPEN.what) + '" data-t="' + esc(r.track) + '"><label class="field"><span>' +
        esc(OPEN.what === 'move' ? T('ما الوقت المناسب لك؟', 'What time suits you?') : T('رسالتك للمستشار', 'Your message to the consultant')) +
        '</span><textarea class="textarea" name="note" rows="2" maxlength="300" required></textarea></label><small class="err" hidden></small><button class="btn btn--sm">' + esc(T('أرسل', 'Send')) + '</button></form>' : '') +
      '</article>';
  }
  function block(id, title, body, more) {
    return body ? '<section class="myblock" id="' + id + '"><header><h2>' + esc(title) + '</h2>' + (more || '') + '</header>' + body + '</section>' : '';
  }
  function link(href, label) { return '<a class="arrowlink" href="' + href + '"><span>' + esc(label) + '</span>' + DARAK.icon('arrow') + '</a>'; }

  function drawMine() {
    const h = $('#my'); if (!h) return;
    const ts = tracks(), saved = savedCodes().filter(unit), sn = seen().filter(function (x) { return unit(x.c); });
    const W = window.DARAK_WATCH ? DARAK_WATCH.list() : [], own = window.DARAK_ACCOUNT ? DARAK_ACCOUNT.allUnits() : [];
    const fy = forYou();
    const drops = saved.map(unit).filter(function (p) { const m = moved(p); return m && m.down; }).length;
    const reqs = R && R.length ? R.map(req).join('')
      : ts.length && R === null ? '<div class="empty"><h3>' + esc(T('لم نتمكن من قراءة طلباتك الآن', 'We could not read your requests just now')) + '</h3><button class="btn btn--sm" type="button" data-myagain>' + esc(T('حاول مرة أخرى', 'Try again')) + '</button></div>'
      : '<div class="empty"><h3>' + esc(T('لا توجد طلبات بعد', 'No requests yet')) + '</h3><p>' + esc(T('افتح أي وحدة تعجبك واطلب معاينة. تتابع هنا أين وصل طلبك ومن يتابعه.', 'Open a unit you like and ask for a viewing. You follow it here: where it has got to, and who has it.')) + '</p><a class="btn btn--sm" href="properties.html">' + esc(T('تصفّح الوحدات', 'Browse the units')) + '</a></div>';

    h.innerHTML =
      '<div class="mygo">' +
        '<a href="properties.html">' + DARAK.icon('search') + '<b>' + esc(T('ابحث عن وحدة', 'Find a unit')) + '</b></a>' +
        '<a href="saved.html">' + DARAK.icon('star') + '<b>' + esc(T('قارن المحفوظات', 'Compare saved units')) + '</b></a>' +
        '<a href="add-property.html">' + DARAK.icon('keys') + '<b>' + esc(T('اعرض وحدتك', 'List your unit')) + '</b></a>' +
        '<a href="contact.html">' + DARAK.icon('phone') + '<b>' + esc(T('ساعدوني في البحث', 'Search for me')) + '</b></a></div>' +
      block('my-req', T('طلباتي ومعايناتي', 'My requests and viewings'), reqs) +
      block('my-saved', T('وحدات حفظتها', 'Units I saved'), saved.length ? (drops ? '<p class="mynote">' + DARAK.icon('checkcircle') + esc(T('نزل سعر وحدة أو أكثر منذ حفظتها.', 'The price of one or more has dropped since you saved it.')) + '</p>' : '') + row(saved.slice(0, 8).map(function (c) { return mini(c); }).join('')) : '', link('saved.html', T('قارن بينها', 'Compare them'))) +
      block('my-watch', T('عمليات بحث أتابعها', 'Searches I follow'), W.length ? '<ul class="mywatch">' + W.map(function (w) {
        const n = DARAK_WATCH.fresh(w).length;
        return '<li><a href="properties.html?' + esc(DARAK_WATCH.query(w.f)) + '"><b>' + esc(DARAK_WATCH.describe(w.f)) + '</b>' + (n ? '<em>' + esc(I18N.num(n) + T(' جديد', ' new')) + '</em>' : '<small>' + esc(T('لا جديد', 'Nothing new')) + '</small>') + '</a></li>';
      }).join('') + '</ul>' : '', link('saved.html', T('كل عمليات البحث', 'All searches'))) +
      block('my-for', T('قد يناسبك', 'You may like'), fy ? '<p class="mynote mynote--why">' + esc(fy.why) + '</p>' + row(fy.units.map(function (p) { return mini(p.code); }).join('')) : '') +
      block('my-seen', T('شاهدتها مؤخراً', 'Seen recently'), sn.length ? row(sn.slice(0, 12).map(function (x) { return mini(x.c); }).join('')) : '') +
      block('my-own', T('وحداتي المعروضة للبيع أو الإيجار', 'Units I am offering'), own.length ? '<ul class="mywatch">' + own.map(function (u) {
        return '<li><a href="owners.html"><b>' + esc(u.summary || u.ref) + '</b><small>' + esc(u.ref) + '</small></a></li>';
      }).join('') + '</ul>' : '<p class="myown">' + esc(T('عندك وحدة للبيع أو الإيجار؟ أرسلها وتابعها من هنا.', 'Have a unit to sell or let? Send it and follow it from here.')) + '</p>', link(own.length ? 'owners.html' : 'add-property.html', own.length ? T('منطقة المُلّاك', 'Owner area') : T('اعرض وحدتك', 'List your unit'))) +
      '<section class="myblock myblock--dev"><header><h2>' + esc(T('هذه الصفحة على هذا الجهاز فقط', 'This page lives on this device')) + '</h2></header><p>' +
        esc(T('لا تحتاج إلى حساب أو كلمة مرور. لذلك يحفظ متصفحك ما فعلته هنا، ولن تراه على جهاز آخر إلا بالرابط.', 'There is no account and no password. Your browser keeps what you did here, so another device shows it only through the link.')) + '</p><div class="myreq__a">' +
        (ts.length ? '<button type="button" class="btn btn--sm btn--ghost" data-mylink>' + esc(T('انسخ رابط طلباتي لهاتف آخر', 'Copy my requests link for another phone')) + '</button>' : '') +
        '<button type="button" class="btn btn--sm btn--ghost" data-mywipe>' + esc(T('امسح كل شيء من هذا الجهاز', 'Erase everything from this device')) + '</button></div></section>';
  }

  const NO = {
    wait: ['وصلتنا إجابتك للتو. انتظر لحظات ثم حاول.', 'We have just received your answer. Wait a moment, then try again.'],
    closed: ['هذا الطلب انتهى.', 'This request is finished.'],
    novisit: ['لا يوجد موعد لتأكيده.', 'There is no time to confirm.'],
    empty: ['اكتب رسالتك أولاً.', 'Write your message first.']
  };
  async function answer(t, what, note) {
    const C = cloud(); if (!C) return;
    let r; try { r = await C.myRequestSay(t, what, note); } catch (e) { r = null; }
    if (!r || !r.ok) { const n = NO[r && r.why] || ['لم يصل ردك. حاول مرة أخرى أو اتصل بنا.', 'Your answer did not arrive. Try again or call us.']; DARAK.toast(T(n[0], n[1])); return false; }
    if (what === 'move') {
      const q = (R || []).find(function (x) { return x.track === t; }) || {};
      put(K_TRACK, tracks().map(function (x) { if (x.t === t) x.m = (q.date || '') + (q.time || ''); return x; }));
    }
    OPEN = null;
    DARAK.toast(T({ confirm: 'تم تأكيد الموعد', move: 'أبلغنا المستشار، سيتصل بك بموعد جديد', cancel: 'أُلغيت المعاينة', called: 'شكراً لك', notcalled: 'أبلغنا المكتب، ستصلك مكالمة', ask: 'وصلت رسالتك' }[what],
      { confirm: 'Viewing confirmed', move: 'The consultant knows and will call with a new time', cancel: 'Viewing cancelled', called: 'Thank you', notcalled: 'The office has been told. You will get a call', ask: 'Your message has arrived' }[what]));
    await load(true); drawMine(); drawFrame();
    return true;
  }
  function ics(r) {
    const d = String(r.date).slice(0, 10).replace(/-/g, ''), m = /^(\d{1,2}):(\d{2})/.exec(r.time || '');
    const p = unit(r.code), L = window.DARAK_CONFIG.contact || {};
    const hh = m ? ('0' + m[1]).slice(-2) + m[2] + '00' : '';
    const end = m ? ('0' + Math.min(23, Number(m[1]) + 1)).slice(-2) + m[2] + '00' : '';
    const text = function (s) { return String(s || '').replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n'); };
    const f = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Darak//Viewing//AR', 'BEGIN:VEVENT', 'UID:' + r.track + '@darakmadinaty.com',
      'DTSTAMP:' + new Date().toISOString().replace(/[-:]|\.\d+/g, ''),
      m ? 'DTSTART;TZID=Africa/Cairo:' + d + 'T' + hh : 'DTSTART;VALUE=DATE:' + d].concat(m ? ['DTEND;TZID=Africa/Cairo:' + d + 'T' + end] : [], [
      'SUMMARY:' + text(T('معاينة مع دارك', 'Viewing with Darak') + (r.code ? ' · ' + r.code : '')),
      'LOCATION:' + text(p ? DARAK.locationLine(p) : ''),
      'DESCRIPTION:' + text((p ? DARAK.unitTitle(p) + '\n' : '') + ((L.phones && L.phones[0] && L.phones[0].display) || '')),
      'BEGIN:VALARM', 'TRIGGER:-PT2H', 'ACTION:DISPLAY', 'DESCRIPTION:Darak', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR']);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([f.join('\r\n')], { type: 'text/calendar' }));
    a.download = 'darak-viewing.ics'; document.body.appendChild(a); a.click(); a.remove();
  }

  function wireMine() {
    const h = $('#my'); if (!h) return;
    h.addEventListener('click', async function (e) {
      const t = e.target; let b;
      if ((b = t.closest('[data-myact]'))) {
        const what = b.dataset.myact, id = b.dataset.t;
        if (what === 'move' || what === 'ask') { OPEN = OPEN && OPEN.t === id && OPEN.what === what ? null : { t: id, what: what }; drawMine(); const f = $('[data-myform] textarea'); if (f) f.focus(); return; }
        if (what === 'cancel' && !confirm(T('هل تريد إلغاء المعاينة؟', 'Cancel this viewing?'))) return;
        b.disabled = true; if (!await answer(id, what)) b.disabled = false;
      } else if ((b = t.closest('[data-myics]'))) {
        const r = (R || []).find(function (x) { return x.track === b.dataset.myics; }); if (r) ics(r);
      } else if (t.closest('[data-myagain]')) { await load(true); drawMine(); drawFrame(); }
      else if (t.closest('[data-mylink]')) {
        const url = location.origin + location.pathname + '#k=' + tracks().map(function (x) { return x.t; }).join('.');
        try { await navigator.clipboard.writeText(url); DARAK.toast(T('تم النسخ. الرابط يفتح طلباتك، فلا ترسله لغيرك.', 'Copied. This link opens your requests, so keep it to yourself.')); }
        catch (x) { prompt(T('انسخ الرابط', 'Copy the link'), url); }
      } else if (t.closest('[data-mywipe]')) {
        if (!confirm(T('سيُمسح كل ما حفظته هنا من هذا الجهاز: الطلبات والمحفوظات وعمليات البحث وما شاهدته. طلباتك تبقى عند المكتب. هل تريد المتابعة؟', 'This erases what this device kept: requests, saved units, searches and history. The office still has your requests. Continue?'))) return;
        [K_TRACK, K_SEEN, K_PRICE, 'darak_saved', 'darak_watch'].forEach(function (k) { try { localStorage.removeItem(k); } catch (x) { /* fine */ } });
        try { sessionStorage.removeItem(K_LAST); } catch (x) { /* fine */ }
        location.reload();
      }
    });
    h.addEventListener('submit', async function (e) {
      const f = e.target.closest('[data-myform]'); if (!f) return;
      e.preventDefault();
      const note = f.note.value.trim(), er = $('.err', f), btn = $('button', f);
      if (!note) { er.textContent = T('اكتب رسالتك أولاً.', 'Write your message first.'); er.hidden = false; return; }
      btn.disabled = true; if (!await answer(f.dataset.t, f.dataset.myform, note)) btn.disabled = false;
    });
    /* Opened by link from the first phone: take the ids, then clean the
       address so the link is not left in the history bar. */
    const m = /^#k=([0-9a-f.-]+)$/i.exec(location.hash);
    if (m) {
      m[1].split('.').reverse().forEach(function (id) { if (!tracks().some(function (x) { return x.t === id; })) track(id); });
      history.replaceState(null, '', location.pathname + location.search);
    }
  }

  function draw() { drawFrame(); drawHome(); drawMine(); }
  function init() {
    if (document.body.classList.contains('team')) return;
    if (PAGE === 'property') sawUnit(unit(DARAK.params().get('code')));
    notePrices(); wireMine(); draw();
    if (tracks().length) load(PAGE === 'my').then(draw);
    document.addEventListener('darak:saved', function () { notePrices(); drawFrame(); if (!OPEN) drawMine(); });
    document.addEventListener('darak:lang', draw);
    document.addEventListener('darak:account', drawFrame);
    if (PAGE === 'my') setInterval(function () { if (!document.hidden && !OPEN && tracks().length) load(true).then(draw); }, 60000);
  }

  return { init: init, frame: function () { if (!document.body.classList.contains('team')) drawFrame(); }, track: track, newTrack: newTrack, tracks: tracks, staff: staff, load: load, timeWord: timeWord };
})();

DARAK.boot(function () { DARAK_ME.init(); });
DARAK_ME.frame();                 // the bar does not wait for the prices
