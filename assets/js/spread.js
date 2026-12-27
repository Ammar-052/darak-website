/* =============================================================================
   spread.js -- ONE BUTTON TO EVERYWHERE (supabase/0020)

   Ammar: "When I have the advertisement on my website, you can just click a
   button and it will go straight away with the same details to the websites or
   the application or whatever that I linked it to. And I can choose if it goes
   here or there, or just here and not there, and if it's a special
   advertisement or not."

     DARAK_SPREAD.panel(el, unit)   in a unit's own form: a switch a site, plain
                                    or special, and the one gold button
     DARAK_SPREAD.offer(code)       the same, offered the moment a unit goes live
     #t-spread on staff.html        what still needs a hand, what is out of
                                    date, what must come down; and, for the
                                    owner, the sites themselves

   Three ways to reach a site: we send it, it reads a file of ours, or a person
   puts it there with everything laid out to copy. The page never says "posted"
   for anything that nobody has confirmed. Nothing here fills in another
   company's forms or works around their rules.
   ========================================================================== */
window.DARAK_SPREAD = (function () {
  'use strict';
  const C = window.DARAK_CLOUD;
  const $ = function (s, r) { return (r || document).querySelector(s); };
  const $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function ar() { return !!(window.I18N && I18N.lang === 'ar'); }
  function T(a, e) { return ar() ? a : e; }
  function W(p) { return p ? T(p[0], p[1]) : ''; }
  function esc(s) { return DARAK.esc(s == null ? '' : String(s)); }
  function icon(n) { return DARAK.icon(n); }
  function nm(l) { return l ? T(l.ar, l.en || l.ar) : ''; }
  function n2(v) { return Number(v || 0).toLocaleString('en-US'); }
  function latin(s) { return String(s == null ? '' : s).replace(/[٠-٩]/g, function (c) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(c); }); }
  const S = { links: null, may: false, owner: false, d: null, err: null, tab: null, boxes: [], pick: {} };

  /* ------------------------------------------------------------------ words */
  const NEED = {
    'do':    ['محتاجة إيدك', 'Needs your hand', 'gold'],
    failed:  ['مراحتش', 'Did not go', 'bad'],
    sending: ['بتتبعت دلوقتي', 'On its way', 'gold'],
    ok:      ['نازلة هناك', 'Up there', 'ok'],
    file:    ['في الملف اللي الموقع بيقراه', 'In the file that site reads', 'ok'],
    old:     ['نازلة ببيانات قديمة', 'Up there with old details', 'warn'],
    down:    ['لازم تتشال من هناك', 'Must come down there', 'bad'],
    wait:    ['مستنية تتنشر على موقعنا', 'Waits until it is live on our site', ''],
    off:     ['مش رايحة', 'Not going', '']
  };
  const WHY = {
    offline: ['مفيش نت، أو السيرفر مش بيرد. جرّب تاني.', 'No connection, or the server did not answer. Try again.'], out: ['سجّل دخولك الأول.', 'Sign in first.'], gone: ['سجّل دخولك تاني.', 'Sign in again.'],
    notready: ['ناقص تحديث قاعدة البيانات رقم 0020.', 'Database update 0020 is not on yet.'], nopublish: ['النشر لصاحب صلاحية النشر.', 'Publishing is for those allowed to publish.'], norules: ['ده للمالك بس.', 'Only the owner can do this.'],
    notyours: ['دي مش وحدتك.', 'Not your unit.'], nosuch: ['مش موجودة.', 'It does not exist.'], notlive: ['لازم تتنشر على موقعنا الأول.', 'It has to be live on our site first.'], notthere: ['مش متسجّلة إنها نازلة هناك.', 'It is not recorded as being there.'],
    badlink: ['اللينك ده مش كامل. انسخه من فوق في المتصفح.', 'That link is not complete. Copy it from the top of the browser.'], badhook: ['العنوان لازم يبدأ بـ https وميكونش فيه مسافات.', 'The address must start with https and have no spaces.'],
    nohook: ['حط العنوان اللي هنبعت عليه الأول.', 'Add the address we send to first.'], noname: ['اكتب اسم الموقع.', 'Write the name of the site.'], toomany: ['50 وحدة بالكتير في المرة الواحدة.', '50 units at most at a time.'],
    nothing: ['اختار وحدة وموقع على الأقل.', 'Choose at least one unit and one site.'], nonet: ['الإرسال التلقائي مش شغال على قاعدة البيانات لسه.', 'Automatic sending is not on in the database yet.'], slow: ['لسه باعتين حالاً. استنى ثواني.', 'We just sent one. Wait a few seconds.'], badwhat: ['حصل خطأ. جرّب تاني.', 'Something went wrong. Try again.']
  };
  const MISS = { purpose: ['الغرض', 'purpose'], type: ['النوع', 'type'], city: ['المدينة', 'city'], area: ['المساحة', 'area'], price: ['السعر', 'price'], title: ['العنوان', 'title'], photos: ['الصور', 'photos'] };
  const WAY = {
    hook: ['بتتبعت لوحدها', 'Sent by itself', 'أول ما تدوس الزرار، الإعلان بيتبعت للعنوان اللي إنت حاططه.', 'The moment you press the button, the advert is sent to the address you gave.'],
    feed: ['الموقع بيقرا ملفنا', 'The site reads our file', 'الموقع بيفتح ملف من عندنا كل شوية وياخد منه الإعلانات. دي الطريقة اللي بيوت ودوبيزل وبروبرتي فايندر بيشتغلوا بيها مع المكاتب.', 'The site opens a file of ours from time to time and takes the adverts from it. This is how Bayut, Dubizzle and Property Finder work with offices.'],
    hand: ['بالإيد، وكل حاجة جاهزة', 'By hand, with everything ready', 'حد من الفريق بينزّله هناك، والبيانات والصور جاهزة للنسخ. مفيش ربط ولا تصريح مطلوب.', 'Someone in the team puts it there, with the details and photos ready to copy. No link or permission needed.']
  };
  function why(r) { return W(WHY[r && r.why] || WHY.offline); }
  function when(at) {
    if (!at) return '';
    const m = Math.round((Date.now() - new Date(at)) / 6e4), h = Math.round(m / 60), d = Math.round(h / 24);
    if (m < 2) return T('دلوقتي', 'just now');
    if (m < 60) return T('من ' + m + ' دقيقة', m + ' min ago');
    if (h < 24) return T(h === 1 ? 'من ساعة' : h === 2 ? 'من ساعتين' : h < 11 ? 'من ' + h + ' ساعات' : 'من ' + h + ' ساعة', h + (h === 1 ? ' hour ago' : ' hours ago'));
    if (d < 30) return T(d === 1 ? 'من يوم' : d === 2 ? 'من يومين' : d < 11 ? 'من ' + d + ' أيام' : 'من ' + d + ' يوم', d + (d === 1 ? ' day ago' : ' days ago'));
    return new Date(at).toLocaleDateString(ar() ? 'ar-EG-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  }
  function units(n) { return T(n === 1 ? 'وحدة واحدة' : n === 2 ? 'وحدتين' : n < 11 ? n + ' وحدات' : n + ' وحدة', n + (n === 1 ? ' unit' : ' units')); }
  function link(id) { return (S.links || []).filter(function (l) { return l.id === id; })[0]; }
  function levelName(l, k) { const x = ((l && l.levels) || []).filter(function (v) { return v.k === k; })[0]; return x ? nm(x) : T('عادي', 'Plain'); }

  /* --------------------------------------------------------------- database */
  function ask(code) {
    return C.deskSpread(code).then(function (r) {
      if (r && r.ok) { S.links = r.links; S.may = r.may; S.owner = r.owner; S.ready = true; }
      else if (r && r.why === 'notready') S.ready = false;
      return r;
    });
  }
  /* The names of the sites, for a list that only holds their ids. */
  function names() { return S.links ? Promise.resolve(S.links) : ask(0).then(function () { return S.links || []; }); }

  /* ----------------------------------------------------------- small window */
  let box = null, back = null;
  function open(html, label) {
    close(); back = document.activeElement;
    box = document.createElement('div'); box.className = 'tdlg tdlg--sp';
    box.innerHTML = '<div class="tdlg__in" role="dialog" aria-modal="true" aria-label="' + esc(label) + '">' + html + '</div>';
    document.body.appendChild(box); document.body.classList.add('ws-locked');
    const f = $('button, input, a[href]', box); if (f) f.focus({ preventScroll: true });
    return box;
  }
  function close() {
    if (!box) return; box.remove(); box = null;
    if (!$('.drawer2:not([hidden]), .modal2:not([hidden]), .tdlg')) document.body.classList.remove('ws-locked');
    if (back && back.isConnected) back.focus({ preventScroll: true });
  }
  function head(t) { return '<header class="tdlg__h"><h2>' + esc(t) + '</h2><button type="button" class="dr__x" data-spx aria-label="' + esc(T('اقفل', 'Close')) + '">' + icon('close') + '</button></header>'; }

  /* ------------------------------------------------------------ the switches
     One row a site: does it go, plain or special, and what is true there. */
  function rowHtml(l, r, b) {
    const on = b.want[l.id].on, lv = b.want[l.id].level || '', need = r && r.need !== 'off' ? r.need : on ? '' : 'off', w = NEED[need];
    const say = r && r.at && /^(ok|old|down)$/.test(need) ? T(nmWho(r) ? 'نزّلها ' + nmWho(r) + ' ' : 'نزلت ', nmWho(r) ? nmWho(r) + ' put it there ' : 'went up ') + when(r.at) : need === 'failed' ? T('الموقع مردّش كويس', 'That site did not accept it') + (r.note && /^\d+$/.test(r.note) ? ' (' + r.note + ')' : '') : '';
    const act = { 'do': [T('جهّزهالي', 'Lay it out for me'), 'put'], old: l.way === 'hook' && l.on ? null : [T('شوف الجديد وعدّله هناك', 'See the new details'), 'fix'], down: [T('شيلها من هناك', 'Take it down there'), 'drop'], failed: [T('نزّلها بالإيد', 'Put it there by hand'), 'put'] }[need];
    return '<li class="sp__s' + (on ? ' is-on' : '') + '">' +
      '<label class="sp__sw"><input type="checkbox" role="switch" data-spon="' + esc(l.id) + '"' + (on ? ' checked' : '') + (S.may ? '' : ' disabled') + '><i aria-hidden="true"></i><b>' + esc(nm(l)) + '</b></label>' +
      (l.levels && l.levels.length && on ? '<div class="seg seg--wrap sp__lv" role="group" aria-label="' + esc(T('نوع الإعلان على ', 'Kind of advert on ') + nm(l)) + '">' + [{ k: '', ar: 'عادي', en: 'Plain' }].concat(l.levels).map(function (v) { return '<button type="button" class="seg__b" data-splv="' + esc(l.id) + '" data-k="' + esc(v.k) + '" aria-pressed="' + (lv === v.k) + '"' + (S.may ? '' : ' disabled') + '>' + esc(nm(v)) + '</button>'; }).join('') + '</div>' : '') +
      '<p class="sp__st">' + (w && need !== 'off' ? '<span class="sp__pill' + (w[2] ? ' is-' + w[2] : '') + '">' + esc(W(w)) + '</span>' : on ? '<small>' + esc(l.on ? W(WAY[l.way]) : T('هننزّلها بالإيد، وهنجهّزلك كل حاجة', 'Goes up by hand; we lay everything out')) + '</small>' : '') +
        (say ? '<small>' + esc(say) + '</small>' : '') + (r && r.url ? '<a class="linkish" href="' + esc(r.url) + '" target="_blank" rel="noopener">' + esc(T('افتح الإعلان', 'Open the advert')) + '</a>' : '') + '</p>' +
      (act ? '<button type="button" class="ibtn' + (need === 'do' ? ' ibtn--go' : '') + '" data-sphelp="' + esc(l.id) + '" data-what="' + act[1] + '">' + esc(act[0]) + '</button>' : '') +
      '</li>';
  }
  function nmWho(r) { return T(r.who || r.who_en || '', r.who_en || r.who || ''); }

  /* The sentence over the button: exactly what this press will do. */
  function plan(b) {
    const self = [], hand = [], file = [], down = [], wait = !/^(live|reserved)$/.test(b.status || 'live');
    (S.links || []).filter(shown).forEach(function (l) {
      const w = b.want[l.id], r = b.rows[l.id], there = r && /^(ok|old|sending)$/.test(r.need), t = nm(l) + (w.on && w.level ? ' (' + levelName(l, w.level) + ')' : '');
      if (w.on) { if (l.way === 'feed' && l.on) { if (!r || r.need !== 'file' || (r.level || '') !== w.level) file.push(t); } else if (l.way === 'hook' && l.on) { if (!there || r.need === 'old') self.push(t); } else if (!there) hand.push(t); }
      else if (there || (r && r.need === 'down')) down.push(nm(l));
    });
    const J = T('، ', ', '), out = [];
    if (self.length) out.push(T('هتتبعت لوحدها: ', 'Sent by itself: ') + self.join(J));
    if (file.length) out.push(T('هتدخل الملف اللي بيقراه: ', 'Goes into the file read by: ') + file.join(J));
    if (hand.length) out.push(T('هنجهّزهالك تنزّلها بإيدك: ', 'Laid out for you to put up: ') + hand.join(J));
    if (down.length) out.push(T('لازم تتشال من: ', 'Has to come down from: ') + down.join(J));
    const change = b.many || (S.links || []).filter(shown).some(function (l) { const w = b.want[l.id], r = b.rows[l.id]; return r ? !!r.on !== w.on || (w.on && (r.level || '') !== w.level) : w.on; });
    return { self: self, hand: hand, file: file, down: down, wait: wait, text: out, change: change || self.length > 0 };
  }
  function shown(l) { return l.shown !== false; }

  function drawBox(b) {
    const el = b.el; if (!el || !el.isConnected) return;
    if (b.err) { el.innerHTML = '<p class="wsempty">' + esc(why(b.err)) + '</p>'; return; }
    const p = plan(b), miss = b.missing || [], L = (S.links || []).filter(function (l) { return shown(l) || b.rows[l.id]; });
    const go = p.self.length + p.hand.length + p.file.length;
    el.innerHTML = '<section class="sp"><h3 class="sp__h">' + icon('share') + '<span>' + esc(b.many ? T('تروح فين؟', 'Where do they go?') : T('انشرها على مواقع تانية', 'Put it on other sites')) + '</span></h3>' +
      (S.may ? '<p class="sp__p">' + esc(T('شغّل المواقع اللي عايزها، واختار عادي ولا مميّز، ودوس الزرار مرة واحدة.', 'Switch on the sites you want, choose plain or special, and press once.')) + '</p>' : '<p class="sp__p">' + esc(T('اختيار المواقع لصاحب صلاحية النشر. إنت تقدر تشوف نازلة فين.', 'Choosing the sites is for those allowed to publish. You can see where it is.')) + '</p>') +
      (miss.length ? '<p class="sp__miss">' + icon('flag') + '<span>' + esc(T('مش هينفع تنزل في أي حتة قبل ما تكمّل: ', 'It cannot go anywhere until you add: ') + miss.map(function (k) { return W(MISS[k]) || k; }).join(T('، ', ', '))) + '</span></p>' : '') +
      '<ul class="sp__l">' + L.map(function (l) { return rowHtml(l, b.rows[l.id], b); }).join('') + '</ul>' +
      (S.may ? '<div class="sp__go"><p>' + (p.text.length ? p.text.map(esc).join('<br>') : esc(b.many ? T('لسه مشغّلتش أي موقع.', 'No site is switched on yet.') : Object.keys(b.rows).some(function (k) { return b.rows[k].on; }) ? T('كل اللي شغّلته نازل خلاص.', 'Everything you switched on is already up.') : T('مش رايحة لأي موقع تاني دلوقتي.', 'It is not going to any other site right now.'))) + (p.wait && go ? '<br><b>' + esc(T('الوحدة لسه مش منشورة على موقعنا. الاختيار هيتحفظ، ويروح أول ما تتنشر.', 'This unit is not live on our site yet. Your choice is kept and goes out the moment it is published.')) + '</b>' : '') + '</p>' +
        (!p.change ? '' : '<button type="button" class="btn btn--gold" data-spgo' + (miss.length ? ' disabled' : '') + '>' + icon('share') + '<span>' + esc(p.wait ? T('احفظ الاختيار', 'Keep this choice') : p.self.length + p.file.length + p.hand.length ? T('انشر دلوقتي', 'Publish now') : T('احفظ', 'Save')) + '</span></button>') + '</div>' : '') +
      '<p class="sp__done" data-spsaid role="status"></p></section>';
    if (b.said) $('[data-spsaid]', el).textContent = b.said;
  }
  function fill(b, r) {
    b.rows = {}; (r.rows || []).forEach(function (x) { b.rows[x.ch] = x; });
    b.want = {}; (S.links || []).forEach(function (l) { const x = b.rows[l.id]; b.want[l.id] = { on: x ? !!x.on : !!l.preset, level: (x && x.level) || '' }; });
  }

  /** The panel in a unit's form. Resolves false when the database is not ready. */
  function panel(el, u) {
    const b = { el: el, codes: [Number(u.code)], status: u.status, missing: u.missing || [], unit: u };
    S.boxes = S.boxes.filter(function (x) { return x.el && x.el.isConnected && x.el !== el; }).concat([b]);
    el._sp = b;
    return ask(Number(u.code)).then(function (r) {
      if (!r || !r.ok) { if (r && r.why === 'notready') return false; b.err = r; b.rows = {}; b.want = {}; drawBox(b); return true; }
      fill(b, r); drawBox(b); if (Object.keys(b.rows).some(function (k) { return b.rows[k].need === 'sending'; })) again(b); return true;
    });
  }
  /* An answer from the other side takes a few seconds: look again, a few times. */
  function again(b) {
    b.tries = (b.tries || 0) + 1; if (b.tries > 8) return;
    setTimeout(function () { if (!b.el || !b.el.isConnected) return; ask(b.codes[0]).then(function (r) { if (!r || !r.ok) return; const w = b.want; fill(b, r); b.want = Object.assign(b.want, w); drawBox(b); if (Object.keys(b.rows).some(function (k) { return b.rows[k].need === 'sending'; })) again(b); }); }, 2500);
  }

  function press(b, btn) {
    const p = plan(b), to = {};
    (S.links || []).filter(shown).forEach(function (l) { const w = b.want[l.id], r = b.rows[l.id]; if (w.on || r) to[l.id] = { on: w.on, level: w.level || null }; });
    if (!Object.keys(to).length || (b.many && !b.codes.length)) { DARAK.toast(why({ why: 'nothing' })); return; }
    btn.disabled = true;
    C.deskSpreadSet(b.codes, to, true).then(function (r) {
      btn.disabled = false;
      if (!r || !r.ok) { DARAK.toast(why(r)); return; }
      const short = r.short || [];
      b.said = p.wait ? T('اتحفظ. هيروح أول ما الوحدة تتنشر على موقعنا.', 'Saved. It goes out the moment the unit is live on our site.')
        : [p.self.length ? T('اتبعتت، ومستنيين رد الموقع.', 'Sent; waiting for that site to answer.') : '', p.file.length ? T('دخلت الملف. الموقع هياخدها لما يقراه المرة الجاية.', 'It is in the file. That site takes it the next time it reads.') : '', p.hand.length ? T('دوس «جهّزهالي» قدام كل موقع محتاج إيدك.', 'Press "Lay it out for me" beside each site that needs your hand.') : ''].filter(Boolean).join(' ') || T('اتحفظ.', 'Saved.');
      if (short.length) b.said = T(units(short.length) + ' ناقصها بيانات ومتبعتتش: ', units(short.length) + ' had details missing and did not go: ') + short.map(function (x) { return x.code; }).join(T('، ', ', '));
      DARAK.toast(short.length ? b.said : p.wait ? T('اتحفظ', 'Saved') : T('تمام', 'Done'));
      if (b.many) { close(); page(); if (short.length) DARAK.toast(b.said); return; }
      b.tries = 0;
      return ask(b.codes[0]).then(function (x) { if (x && x.ok) { fill(b, x); drawBox(b); if (p.self.length) again(b); } if ($('#t-spread')) page(); document.dispatchEvent(new CustomEvent('darak:spread', { detail: { code: b.codes[0] } })); });
    });
  }

  /** "It is live. Where else?" Only for somebody who may publish, and only once
      there is a site to choose. */
  function offer(code) {
    return ask(Number(code)).then(function (r) {
      if (!r || !r.ok || !r.may || !r.links.some(shown)) return false;
      return C.deskUnit(Number(code)).then(function (u) {
        if (!u || u.ok === false) return false;
        open(head(T('الوحدة على الموقع. تروح فين كمان؟', 'It is live on our site. Where else?')) + '<div class="tdlg__b"><div data-spoffer></div></div><footer class="tdlg__f"><button type="button" class="btn btn--ghost" data-spx>' + esc(T('مش دلوقتي', 'Not now')) + '</button></footer>', T('النشر على مواقع تانية', 'Put it on other sites'));
        return panel($('[data-spoffer]', box), u);
      });
    });
  }

  /* --------------------------------------------------- laid out, ready to copy */
  function lbl(list, id) { const x = ((window.DARAK_DATA || {})[list] || []).filter(function (o) { return o.id === id; })[0]; return x ? T(x.ar, x.en) : id || ''; }
  function price(d) { return d.ask ? null : d.price || (d.rent && d.rent.monthly) || (d.installment && (d.installment.total || d.installment.down)) || null; }
  function facts(u) {
    const d = u.data || {}, v = price(d), rent = /^rent/.test(d.purpose || ''), F = [];
    const add = function (a, e, x) { if (x != null && String(x).trim() !== '') F.push([T(a, e), String(x)]); };
    add('العنوان', 'Title', d.title_ar || d.title_en); if (d.title_en && /[a-z]{3}/i.test(d.title_en) && d.title_en !== d.title_ar) add('العنوان بالإنجليزي', 'Title in English', d.title_en);
    add('الغرض', 'Purpose', lbl('purposes', d.purpose)); add('النوع', 'Type', lbl('types', d.type)); add('المكان', 'Place', [lbl('cities', d.city), lbl('phases', d.phase), d.sub].filter(Boolean).join(T('، ', ', ')));
    add(rent ? 'الإيجار في الشهر' : 'السعر', rent ? 'Rent a month' : 'Price', v || (d.ask ? T('عند الطلب', 'On request') : null));
    if (d.installment) { add('المقدّم', 'Down payment', d.installment.down); add('عدد سنين القسط', 'Years', d.installment.years); }
    add('المساحة بالمتر', 'Area in metres', d.area); add('الغرف', 'Bedrooms', d.beds); add('الحمامات', 'Bathrooms', d.baths); add('الدور', 'Floor', d.floor);
    add('التشطيب', 'Finishing', lbl('finishing', d.finishing)); add('المميزات', 'Features', (d.amenities || []).map(function (a) { return lbl('amenities', a); }).join(T('، ', ', ')));
    add('الوصف', 'Description', u.desc_ar || u.desc_en); add('كود الوحدة عندنا', 'Our unit code', u.code); add('لينك الوحدة على موقعنا', 'Its link on our site', 'https://darakmadinaty.com/property.html?code=' + u.code);
    return F;
  }
  function post(u) {
    const d = u.data || {}, v = price(d), ph = (((DARAK.cfg() || {}).contact) || {}).phone_primary_display || '';
    const A = function (l, id) { const x = ((window.DARAK_DATA || {})[l] || []).filter(function (o) { return o.id === id; })[0]; return x ? x.ar : id; };
    return [d.title_ar || d.title_en, [A('cities', d.city), d.phase ? A('phases', d.phase) : ''].filter(Boolean).join(' · '), [d.area ? d.area + ' م²' : '', d.beds ? d.beds + ' غرف' : '', d.baths ? d.baths + ' حمام' : ''].filter(Boolean).join(' · '),
      v ? 'السعر: ' + n2(v) + ' ج.م' + (/^rent/.test(d.purpose) ? ' في الشهر' : d.purpose === 'sale_installment' ? ' بالتقسيط' : '') : 'السعر عند الطلب', '', 'التفاصيل وكل الصور: https://darakmadinaty.com/property.html?code=' + u.code, ph ? 'للتواصل: ' + ph : '', '#دارك #مدينتي #عقارات_مدينتي'].filter(function (x, i) { return x || i === 4; }).join('\n');
  }
  function help(code, id, what) {
    const l = link(id); if (!l) return;
    open(head(nm(l)) + '<div class="tdlg__b"><div class="skel"><span></span><span></span><span></span></div></div>', nm(l));
    Promise.all([C.deskUnit(Number(code)), ask(Number(code))]).then(function (z) {
      let u = z[0]; const r = z[1];
      if (!u || u.ok === false || !r || !r.ok) { if (box) $('.tdlg__b', box).innerHTML = '<p class="wsempty">' + esc(why(u && u.ok === false ? u : r)) + '</p>'; return; }
      const row = (r.rows || []).filter(function (x) { return x.ch === id; })[0] || {};
      const long = u.source === 'pf-import' && !u.desc_ar && !u.desc_en ? fetch('assets/data/desc/' + encodeURIComponent(u.code) + '.json').then(function (x) { return x.ok ? x.json() : null; }).then(function (x) { if (x) u = Object.assign({}, u, { desc_ar: x.ar, desc_en: x.en }); }).catch(function () { }) : Promise.resolve();
      long.then(function () { if (box) drawHelp(u, l, row, what); });
    });
  }
  function drawHelp(u, l, row, what) {
    const social = /facebook|instagram/.test(l.id) || l.id === 'whatsapp', d = u.data || {}, n = (d.imgs || []).length, title = { put: T('نزّلها على ', 'Put it on ') + nm(l), fix: T('عدّلها على ', 'Change it on ') + nm(l), drop: T('شيلها من ', 'Take it down from ') + nm(l) }[what];
    const step = function (i, t, html) { return '<li><span class="sp__no">' + i + '</span><div><b>' + esc(t) + '</b>' + (html || '') + '</div></li>'; };
    const site = row.url || l.home, openIt = site ? '<a class="btn btn--sm" href="' + esc(site) + '" target="_blank" rel="noopener">' + icon('arrow') + '<span>' + esc(row.url ? T('افتح الإعلان هناك', 'Open the advert there') : T('افتح ', 'Open ') + nm(l)) + '</span></a>' : '<p class="u-small u-muted">' + esc(T('افتح الموقع أو التطبيق من عندك.', 'Open the site or the app yourself.')) + '</p>';
    let i = 1, steps = step(i++, T('افتح الموقع', 'Open the site'), openIt);
    if (what !== 'drop') {
      if (social) steps += step(i++, T('انسخ البوست', 'Copy the post'), '<pre class="inv-post" dir="rtl" data-sppost>' + esc(post(u)) + '</pre><button type="button" class="btn btn--sm btn--ghost" data-spcopy="post">' + icon('copy') + '<span>' + esc(T('انسخ البوست', 'Copy the post')) + '</span></button>');
      else {
        const F = facts(u); box._facts = F;
        steps += step(i++, what === 'fix' ? T('عدّل اللي اتغيّر. دي البيانات زي ما هي عندنا دلوقتي', 'Change what is different. These are our details now') : T('انسخ البيانات خانة خانة', 'Copy the details, field by field'),
          '<ul class="sp__f">' + F.map(function (f, k) { return '<li><small>' + esc(f[0]) + '</small><span>' + esc(f[1].length > 90 ? f[1].slice(0, 90) + '…' : f[1]) + '</span><button type="button" class="ibtn" data-spcopy="' + k + '" aria-label="' + esc(T('انسخ ', 'Copy ') + f[0]) + '">' + icon('copy') + '</button></li>'; }).join('') + '</ul><button type="button" class="btn btn--sm btn--ghost" data-spcopy="all">' + icon('copy') + '<span>' + esc(T('انسخ الكل', 'Copy everything')) + '</span></button>');
      }
      if (n) steps += step(i++, T('خد الصور (' + n + ')', 'Take the photos (' + n + ')'), '<button type="button" class="btn btn--sm btn--ghost" data-spphotos>' + icon('camera') + '<span>' + esc(T('نزّل الصور على الجهاز', 'Save the photos to this device')) + '</span></button><p class="u-small u-muted" data-spph role="status"></p>');
      if (l.levels && l.levels.length) steps += step(i++, T('اختار نوع الإعلان هناك: ', 'Choose the kind of advert there: ') + levelName(l, row.level));
    } else steps += step(i++, T('امسح الإعلان أو وقّفه هناك', 'Delete the advert there, or stop it'), '<p class="u-small u-muted">' + esc({ sold: T('الوحدة اتباعت، ومشتري هيتصل على حاجة مش موجودة.', 'This unit is sold; a buyer would ring about something that is gone.'), rented: T('الوحدة اتأجرت.', 'This unit is let.') }[u.status] || T('الوحدة مش معروضة هناك خلاص حسب اختياركم.', 'You chose for it not to be there any more.')) + '</p>');
    if (what !== 'drop') steps += step(i++, T('الصق لينك الإعلان بعد ما ينزل (لو تقدر)', 'Paste the link of the advert once it is up (if you can)'), '<input class="input" type="url" inputmode="url" dir="ltr" data-spurl placeholder="https://" value="' + esc(row.url || '') + '" aria-label="' + esc(T('لينك الإعلان', 'Link of the advert')) + '">');
    box.innerHTML = '<div class="tdlg__in" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' + head(title) + '<div class="tdlg__b"><p class="u-muted">' + esc(d.title_ar || d.title_en || '') + ' · <bdi>' + esc(u.code) + '</bdi></p><ol class="sp__steps">' + steps + '</ol></div><footer class="tdlg__f"><p class="err" data-sperr hidden role="alert"></p><button type="button" class="btn btn--gold" data-spmark="' + { put: 'there', fix: 'fixed', drop: 'gone' }[what] + '">' + icon('check') + '<span>' + esc({ put: T('نزّلتها هناك', 'I put it there'), fix: T('عدّلتها هناك', 'I changed it there'), drop: T('شلتها من هناك', 'I took it down') }[what]) + '</span></button><button type="button" class="btn btn--ghost" data-spx>' + esc(T('مش دلوقتي', 'Not now')) + '</button></footer></div>';
    box._u = u; box._l = l;
    const f = $('[data-spx]', box); if (f) f.focus({ preventScroll: true });
  }
  function photos(btn) {
    const u = box._u, d = u.data || {}, say = $('[data-spph]', box), P = window.DARAK_PHOTOS, n = Math.min((d.imgs || []).length, 20); btn.disabled = true;
    const files = []; let k = 0, bad = 0;
    const next = function () {
      if (k >= n) return Promise.resolve();
      const i = k++; if (say) say.textContent = T('بنجهّز الصور: ', 'Getting the photos: ') + (i + 1) + ' / ' + n;
      return fetch(DARAK.photoUrl(d, i, 'full')).then(function (r) { if (!r.ok) throw 0; return r.blob(); }).then(function (b) { files.push({ i: i, blob: b, name: 'darak-' + u.code + '-' + String(i + 1).padStart(2, '0') + '.jpg' }); }, function () { bad++; }).then(next);
    };
    Promise.all([next(), next(), next()]).then(function () {
      files.sort(function (a, b) { return a.i - b.i; }); btn.disabled = false;
      if (!files.length) { if (say) say.textContent = T('الصور مجتش. جرّب تاني.', 'The photos did not come. Try again.'); return; }
      const F = files.map(function (f) { return new File([f.blob], f.name, { type: f.blob.type || 'image/jpeg' }); });
      const words = T(files.length + ' صورة نزلت على جهازك', files.length + ' photos saved to your device') + (bad ? T('، و' + bad + ' مجتش', ', ' + bad + ' did not come') : '') + '.';
      const phone = matchMedia('(pointer: coarse)').matches;
      const done = function () { P.save(files); if (say) say.textContent = words; };
      if (phone && P.canShare(F)) P.share(F, d.title_ar || '').then(function (ok) { if (ok) { if (say) say.textContent = T('اختار التطبيق اللي هتنزّل عليه.', 'Choose the app to post on.'); } else done(); }); else done();
    });
  }
  function copy(text) {
    const ok = function () { DARAK.toast(T('اتنسخ', 'Copied')); };
    const old = function () { const a = document.createElement('textarea'); a.value = text; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select(); let y = false; try { y = document.execCommand('copy'); } catch (e) { } a.remove(); if (y) ok(); else DARAK.toast(T('المتصفح منع النسخ. علّم على الكلام وانسخه بإيدك.', 'The browser blocked copying. Select the text and copy it.')); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, old); else old();
  }
  function mark(btn) {
    const i = $('[data-spurl]', box), v = i ? i.value.trim() : '', e = $('[data-sperr]', box), code = Number(box._u.code), id = box._l.id; btn.disabled = true;
    C.deskSpreadMark(code, id, btn.dataset.spmark, v || null).then(function (r) {
      btn.disabled = false;
      if (!r || !r.ok) { e.textContent = why(r); e.hidden = false; return; }
      DARAK.toast(T('اتسجّل باسمك', 'Recorded under your name')); close(); page();
      S.boxes.forEach(function (b) { if (b.el && b.el.isConnected && b.codes[0] === code) ask(code).then(function (x) { if (x && x.ok) { b.said = ''; fill(b, x); drawBox(b); } }); });
      document.dispatchEvent(new CustomEvent('darak:spread', { detail: { code: code } }));
    });
  }

  /* ----------------------------------------------------------------- the page */
  const TABS = [
    ['hand', ['محتاجة إيدك', 'Need your hand'], ['do', 'failed'], ['مفيش إعلان مستني إيدك.', 'No advert is waiting for your hand.']],
    ['down', ['لازم تتشال', 'Must come down'], ['down'], ['مفيش إعلان قديم سايبينه في موقع تاني.', 'No old advert is left on another site.']],
    ['old', ['اتغيّرت هنا', 'Changed here'], ['old'], ['كل اللي برّه زي اللي عندنا بالظبط.', 'Everything out there matches what we have.']],
    ['up', ['نازلة', 'Up there'], ['ok', 'file', 'sending'], ['لسه مفيش وحدة متسجّلة على موقع تاني.', 'No unit is recorded on another site yet.']],
    ['wait', ['جاية', 'Coming'], ['wait'], ['مفيش وحدة مستنية تتنشر.', 'No unit is waiting to be published.']]
  ];
  function host() { return $('#t-spread'); }
  function page() {
    if (!host()) return Promise.resolve();
    return ask(null).then(function (r) { S.err = r && r.ok ? null : r; if (r && r.ok) S.d = r; drawPage(); });
  }
  function titleOf(r) { const p = ((window.DARAK_DATA || {}).properties || []).filter(function (x) { return String(x.code) === String(r.code); })[0]; return p && !ar() ? DARAK.unitTitle(p) : r.title || (p ? DARAK.unitTitle(p) : T('وحدة ', 'Unit ') + r.code); }
  function drawPage() {
    const h = host(); if (!h || !window.DARAK_TEAM || DARAK_TEAM.tab() !== 'spread') return;
    const D = S.d;
    if (S.err && S.err.why === 'notready') { h.innerHTML = '<div class="note note--plain"><strong>' + esc(T('الصفحة دي جاهزة، وناقصها خطوة واحدة', 'This page is ready, with one step left')) + '</strong><p>' + esc(T('لازم يتشغّل تحديث قاعدة البيانات رقم 0020. لحد ما ده يحصل مفيش حاجة هتتبعت.', 'Database update 0020 has to be switched on. Until then nothing can be sent.')) + '</p></div>'; return; }
    if (!D) { h.innerHTML = S.err ? '<p class="wsempty">' + esc(why(S.err)) + '</p><button type="button" class="btn btn--sm" data-spretry>' + esc(T('جرّب تاني', 'Try again')) + '</button>' : '<div class="skel"><span></span><span></span><span></span></div>'; return; }
    const of = function (t) { return D.rows.filter(function (r) { return t[2].indexOf(r.need) >= 0; }); };
    if (!S.tab) { const f = TABS.filter(function (t) { return of(t).length; })[0]; S.tab = f ? f[0] : 'hand'; }
    const t = TABS.filter(function (x) { return x[0] === S.tab; })[0], L = of(t);
    h.innerHTML = '<div class="dl__bar0">' + (D.may ? '<button type="button" class="btn btn--gold" data-spmany>' + icon('plus') + '<span>' + esc(T('انشر وحدات', 'Publish units')) + '</span></button>' : '') + (D.owner ? '<button type="button" class="btn btn--ghost" data-spsite="">' + icon('plus') + '<span>' + esc(T('ضيف موقع أو تطبيق', 'Add a site or app')) + '</span></button>' : '') + '</div>' +
      '<section class="panel"><div class="chips2 sp__tabs" role="group" aria-label="' + esc(T('حالة الإعلانات', 'State of the adverts')) + '">' + TABS.map(function (x) { const n = of(x).length; return '<button type="button" class="chip2' + (n && x[0] === 'down' ? ' chip2--alert' : '') + '" data-sptab="' + x[0] + '" aria-pressed="' + (x[0] === S.tab) + '">' + esc(W(x[1])) + ' <b>' + n + '</b></button>'; }).join('') + '</div>' +
        (L.length ? '<ul class="sp__rows">' + L.slice(0, S.more ? 500 : 30).map(boardRow).join('') + '</ul>' + (L.length > 30 && !S.more ? '<button type="button" class="btn btn--sm btn--ghost" data-spmore>' + esc(T('اعرض الباقي (' + (L.length - 30) + ')', 'Show the rest (' + (L.length - 30) + ')')) + '</button>' : '') : '<p class="wsempty">' + icon('check') + esc(W(t[3])) + '</p>') + '</section>' +
      '<section class="panel"><div class="panel__h"><h2>' + esc(T('المواقع', 'The sites')) + '</h2></div><p class="u-small u-muted">' + esc(D.owner ? T('كل موقع بيشتغل بالإيد من دلوقتي. لما الشركة توافق، افتحه وغيّر الطريقة، ومن ساعتها يروحلها لوحده.', 'Every site works by hand from today. When the company agrees, open it and change the way; from then on it goes by itself.') : T('دي المواقع اللي إعلاناتنا بتروحلها، وإزاي.', 'These are the sites our adverts go to, and how.')) + '</p><ul class="sp__sites">' + (D.links || []).map(siteRow).join('') + '</ul></section>';
    if (window.DARAK_TEAM) DARAK_TEAM.count('spread', D.rows.filter(function (r) { return /^(do|failed|down|old)$/.test(r.need); }).length);
  }
  function boardRow(r) {
    const l = link(r.ch), w = NEED[r.need] || NEED.off, by = nmWho(r), act = { 'do': 'put', failed: 'put', old: l && l.way === 'hook' && l.on ? '' : 'fix', down: 'drop' }[r.need];
    return '<li class="sp__r"><div><a class="sp__t" href="inventory.html#unit=' + esc(r.code) + '">' + esc(titleOf(r)) + '</a><small><bdi>' + esc(r.code) + '</bdi> · <b>' + esc(nm(l) || r.ch) + '</b>' + (r.level ? ' · ' + esc(levelName(l, r.level)) : '') + (r.at && r.need !== 'do' ? ' · ' + esc((by ? by + ' ' : '') + when(r.at)) : '') + '</small></div><span class="sp__pill' + (w[2] ? ' is-' + w[2] : '') + '">' + esc(W(w)) + '</span>' +
      '<div class="mp__acts">' + (r.url ? '<a class="ibtn" href="' + esc(r.url) + '" target="_blank" rel="noopener">' + esc(T('افتح الإعلان', 'Open the advert')) + '</a>' : '') +
      (act ? '<button type="button" class="ibtn ibtn--go" data-spopen="' + r.code + '" data-ch="' + esc(r.ch) + '" data-what="' + act + '">' + esc({ put: T('جهّزهالي', 'Lay it out for me'), fix: T('شوف الجديد', 'See the new details'), drop: T('شيلها', 'Take it down') }[act]) + '</button>' : r.need === 'old' && S.may ? '<button type="button" class="ibtn ibtn--go" data-spresend="' + r.code + '" data-ch="' + esc(r.ch) + '">' + esc(T('ابعت الجديد', 'Send the change')) + '</button>' : '') + '</div></li>';
  }
  function siteRow(l) {
    const st = l.shown === false ? [T('موقّف', 'Switched off'), ''] : l.on ? [W(WAY[l.way]), 'ok'] : l.way === 'hand' ? [T('بالإيد', 'By hand'), ''] : [T('لسه متربطش', 'Not linked yet'), 'gold'];
    return '<li><div><b>' + esc(nm(l)) + '</b>' + (l.preset ? '<small>' + esc(T('متعلّم لوحده مع كل وحدة جديدة', 'Ticked by itself for every new unit')) + '</small>' : '') + '</div><span class="sp__pill' + (st[1] ? ' is-' + st[1] : '') + '">' + esc(st[0]) + '</span>' + (S.owner ? '<button type="button" class="ibtn" data-spsite="' + esc(l.id) + '">' + esc(T('اربط / عدّل', 'Link / change')) + '</button>' : '') + '</li>';
  }

  /* ------------------------------------------------------ many units at a time */
  function manyForm() {
    S.pick = {};
    open(head(T('انشر وحدات', 'Publish units')) + '<div class="tdlg__b"><label class="field"><span class="field__l">' + esc(T('دوّر بالكود أو الاسم أو المجموعة', 'Search by code, title or group')) + '</span><input class="input" type="search" data-spq autocomplete="off" placeholder="' + esc(T('مثلاً: B8 أو 98007558', 'e.g. B8 or 98007558')) + '"></label><p class="u-small u-muted" data-spcount role="status"></p><ul class="sp__pick" data-splist></ul><div data-spoffer></div></div><footer class="tdlg__f"><button type="button" class="btn btn--ghost" data-spx>' + esc(T('إلغاء', 'Cancel')) + '</button></footer>', T('انشر وحدات', 'Publish units'));
    const b = { el: $('[data-spoffer]', box), codes: [], status: 'live', missing: [], many: true, rows: {} }; fill(b, { rows: [] }); b.el._sp = b; S.many = b;
    list(''); drawBox(b);
  }
  function list(q) {
    q = latin(q).trim().toLowerCase();
    const all = (window.DARAK_DATA || {}).properties || [], out = {};
    ((S.d && S.d.rows) || []).forEach(function (r) { out[r.code] = 1; });
    const keep = all.filter(function (p) { return S.pick[p.code]; }), L = all.filter(function (p) { return !S.pick[p.code] && (!q ? !out[p.code] : (p.code + ' ' + (p.phase || '') + ' ' + (p.title_ar || '') + ' ' + DARAK.unitTitle(p)).toLowerCase().indexOf(q) >= 0); });
    if (!q) L.sort(function (a, b) { return String(b.added || '').localeCompare(String(a.added || '')); });
    $('[data-splist]', box).innerHTML = keep.concat(L.slice(0, 25)).map(function (p) { return '<li><label><input type="checkbox" data-spcode="' + p.code + '"' + (S.pick[p.code] ? ' checked' : '') + '><img src="' + esc(DARAK.photoUrl(p, 0)) + '" alt="" loading="lazy" width="56" height="42"><span>' + esc(DARAK.unitTitle(p)) + '<small><bdi>' + p.code + '</bdi>' + (p.phase ? ' · ' + esc(p.phase) : '') + '</small></span></label></li>'; }).join('') || '<li class="wsempty">' + esc(T('مفيش وحدة بالكلام ده.', 'No unit matches that.')) + '</li>';
    count(L.length, q);
  }
  function count(n, q) {
    const k = Object.keys(S.pick).length; if (n != null) S.found = [n, q]; const f = S.found || [0, ''];
    $('[data-spcount]', box).textContent = (k ? T('اخترت ' + units(k) + '. ', units(k) + ' chosen. ') : '') + (f[1] ? T('لقينا ' + units(f[0]) + (f[0] > 25 ? '، دي أول 25.' : '.'), 'Found ' + units(f[0]) + (f[0] > 25 ? '; these are the first 25.' : '.')) : T('دي أحدث الوحدات اللي لسه مراحتش أي موقع.', 'These are the newest units that have not gone to any site.'));
  }

  /* -------------------------------------------------------- the owner's sites */
  function feedUrl(l) { const c = (DARAK.cfg() || {}).cloud || {}; return String(c.url || '').replace(/\/+$/, '') + '/rest/v1/rpc/portal_feed?k=' + l.key + '&apikey=' + c.anon_key; }
  function letter(l) {
    return T('السلام عليكم،\nأنا من شركة دارك للعقارات في مدينتي، وعندنا حساب عندكم.\nعايزين إعلاناتنا تنزل عندكم أوتوماتيك من النظام بتاعنا عن طريق ملف (XML).\nده لينك الملف:\n' + feedUrl(l) + '\n\nمحتاجين منكم:\n1. تفعّلوا قراءة الملف على حسابنا.\n2. تبعتولنا مواصفات الملف عندكم (أسماء الخانات المطلوبة).\n3. تقولولنا الملف بيتقرا كل قد إيه، والإعلان المميّز بيتكتب إزاي.\nشكراً.',
      'Hello,\nI am from Darak Real Estate in Madinaty; we have an account with you.\nWe would like our adverts to reach you automatically from our own system through an XML file.\nThe file is here:\n' + feedUrl(l) + '\n\nPlease:\n1. Switch on reading this file for our account.\n2. Send us your file specification (the field names you need).\n3. Tell us how often the file is read, and how a featured advert is written in it.\nThank you.');
  }
  function siteForm(id) {
    const l = link(id) || { id: '', ar: '', en: '', way: 'hand', levels: [], shown: true, on: false }, way = l.way || 'hand';
    open('<form data-spsitef novalidate>' + head(id ? nm(l) : T('موقع أو تطبيق جديد', 'A new site or app')) + '<div class="tdlg__b">' +
      '<div class="tdlg__g tdlg__g--2"><label class="field"><span class="field__l">' + esc(T('الاسم', 'Name')) + '</span><input class="input" name="ar" maxlength="40" value="' + esc(l.ar || '') + '" autocomplete="off"></label><label class="field"><span class="field__l">' + esc(T('لينك الموقع (اختياري)', 'Its address (optional)')) + '</span><input class="input" name="home" dir="ltr" type="url" value="' + esc(l.home || '') + '" placeholder="https://" autocomplete="off"></label></div>' +
      '<fieldset class="sp__ways"><legend>' + esc(T('الإعلان بيوصل هناك إزاي؟', 'How does an advert get there?')) + '</legend>' + ['hand', 'hook', 'feed'].map(function (w) { return '<label><input type="radio" name="way" value="' + w + '"' + (way === w ? ' checked' : '') + '><span><b>' + esc(W(WAY[w])) + '</b><small>' + esc(T(WAY[w][2], WAY[w][3])) + '</small></span></label>'; }).join('') + '</fieldset>' +
      '<div data-spfor="hook"' + (way === 'hook' ? '' : ' hidden') + '><label class="field"><span class="field__l">' + esc(T('العنوان اللي هنبعت عليه', 'The address we send to')) + '</span><input class="input" name="hook" dir="ltr" type="url" value="' + esc(l.hook || '') + '" placeholder="https://" autocomplete="off"></label><p class="u-small u-muted">' + esc(T('مثال لفيسبوك وإنستجرام: اعمل حساب على موقع اسمه ميك، اربطه بصفحتك، وخد منه عنوان يبدأ بـ https والصقه هنا.', 'For Facebook and Instagram, for example: open an account on Make (make.com), connect your page there, take the webhook address it gives you and paste it here.')) + '</p>' + (id && l.way === 'hook' && l.hook ? '<button type="button" class="btn btn--sm btn--ghost" data-sptry="' + esc(id) + '">' + esc(T('جرّب: ابعت إعلان تجريبي', 'Try it: send a test advert')) + '</button><p class="u-small" data-sptried role="status"></p>' : '') + '</div>' +
      '<div data-spfor="feed"' + (way === 'feed' ? '' : ' hidden') + '>' + (id && l.key ? '<p class="u-small u-muted">' + esc(T('ابعت الرسالة دي لمدير حسابك في الشركة. فيها لينك الملف والمطلوب منهم. لو قالولك أسماء خانات مختلفة، ابعتهالي وأظبطها.', 'Send this message to your account manager there. It has the link of the file and what we need. If they ask for different field names, send them to me and I will match them.')) + '</p><pre class="inv-post" data-spletter>' + esc(letter(l)) + '</pre><button type="button" class="btn btn--sm btn--ghost" data-spcopy="letter">' + icon('copy') + '<span>' + esc(T('انسخ الرسالة', 'Copy the message')) + '</span></button>' : '<p class="u-small u-muted">' + esc(T('احفظ الأول، وبعدين افتحه تاني تلاقي لينك الملف والرسالة.', 'Save first, then open it again to find the file link and the message.')) + '</p>') + '</div>' +
      '<label class="check sp__ck" data-spfor="hook feed"' + (way === 'hand' ? ' hidden' : '') + '><input type="checkbox" name="on"' + (l.on ? ' checked' : '') + '><span>' + esc(T('الربط شغال: الشركة وافقت أو العنوان اتجرّب', 'The link works: the company agreed, or the address was tried')) + '</span></label>' +
      '<label class="field"><span class="field__l">' + esc(T('أنواع الإعلان المميّز هناك (افصل بينهم بفاصلة، أو سيبها فاضية)', 'Kinds of special advert there (separate with a comma, or leave empty)')) + '</span><input class="input" name="levels" value="' + esc((l.levels || []).map(function (v) { return nm(v); }).join(T('، ', ', '))) + '" autocomplete="off"></label>' +
      '<label class="check sp__ck"><input type="checkbox" name="preset"' + (l.preset ? ' checked' : '') + '><span>' + esc(T('علّمه لوحده مع كل وحدة جديدة', 'Tick it by itself for every new unit')) + '</span></label><label class="check sp__ck"><input type="checkbox" name="shown"' + (l.shown === false ? '' : ' checked') + '><span>' + esc(T('ظاهر للفريق', 'Shown to the team')) + '</span></label>' +
      '</div><footer class="tdlg__f"><p class="err" data-sperr hidden role="alert"></p><button type="submit" class="btn btn--gold">' + esc(T('احفظ', 'Save')) + '</button><button type="button" class="btn btn--ghost" data-spx>' + esc(T('إلغاء', 'Cancel')) + '</button></footer></form>', T('الموقع', 'The site'));
    const f = $('[data-spsitef]', box); f._id = id || null; f._l = l;
  }
  function saveSite(f) {
    const v = function (k) { return f.elements[k].value.trim(); }, l = f._l, way = (f.querySelector('[name=way]:checked') || {}).value, old = l.levels || [], b = $('[type=submit]', f), e = $('[data-sperr]', f);
    const lv = v('levels').split(/[,،]/).map(function (x) { return x.trim(); }).filter(Boolean).map(function (x) { const o = old.filter(function (y) { return y.ar === x || y.en === x; })[0]; return o || { ar: x, en: x }; });
    /* A new name must not take the key of one that is still there. */
    lv.forEach(function (x, i) { if (!x.k) { let n = i + 1; while (lv.concat(old).some(function (y) { return y.k === 'l' + n; })) n++; x.k = 'l' + n; } });
    const p = { ar: v('ar'), way: way, home: v('home'), hook: v('hook'), on: way !== 'hand' && f.elements.on.checked, levels: lv, preset: f.elements.preset.checked, shown: f.elements.shown.checked };
    b.disabled = true;
    C.deskSiteSave(f._id, p).then(function (r) { b.disabled = false; if (!r || !r.ok) { e.textContent = why(r); e.hidden = false; return; } DARAK.toast(T('اتحفظ', 'Saved')); close(); page(); });
  }
  function trySite(id, btn) {
    const say = $('[data-sptried]', box); btn.disabled = true; say.textContent = T('بنبعت…', 'Sending…');
    const end = function (t, ok) { btn.disabled = false; if (say.isConnected) { say.textContent = t; say.className = 'u-small ' + (ok ? 'is-ok' : 'is-bad'); } };
    C.deskSiteTry(id, false).then(function (r) {
      if (!r || !r.ok) return end(why(r));
      let k = 0; const look = function () { setTimeout(function () { C.deskSiteTry(id, true).then(function (x) {
        if (!x || !x.ok) return end(why(x)); if (x.state === 'sending' && k++ < 14) return look();
        end(x.state === 'good' ? T('وصل والعنوان رد كويس. علّم «الربط شغال» واحفظ.', 'It arrived and the address answered well. Tick "The link works" and save.') : x.state === 'bad' ? T('العنوان رد بخطأ', 'The address answered with an error') + (x.code ? ' (' + x.code + ')' : '') + '.' : T('العنوان مردّش. راجع إنه منسوخ صح وشغال.', 'No answer. Check that it is copied right and switched on.'), x.state === 'good');
      }); }, 2000); }; look();
    });
  }

  /* -------------------------------------------------------------------- press */
  function boxOf(t) { const s = t.closest('.sp'); return s && s.parentNode._sp; }
  function wire() {
    document.addEventListener('click', function (e) {
      const t = e.target, q = function (s) { return t.closest(s); }; let b;
      if (q('[data-spx]')) { close(); return; }
      if ((b = q('[data-splv]'))) { const x = boxOf(b); x.want[b.dataset.splv].level = b.dataset.k; x.said = ''; drawBox(x); const n = $$('[data-splv="' + b.dataset.splv + '"]', x.el).filter(function (z) { return z.dataset.k === b.dataset.k; })[0]; if (n) n.focus(); return; }
      if ((b = q('[data-spgo]'))) { press(boxOf(b), b); return; }
      if ((b = q('[data-sphelp]'))) { help(boxOf(b).codes[0], b.dataset.sphelp, b.dataset.what); return; }
      if ((b = q('[data-spopen]'))) { help(b.dataset.spopen, b.dataset.ch, b.dataset.what); return; }
      if ((b = q('[data-spresend]'))) { const to = {}, r = S.d.rows.filter(function (x) { return String(x.code) === b.dataset.spresend && x.ch === b.dataset.ch; })[0] || {}; to[b.dataset.ch] = { on: true, level: r.level || null }; b.disabled = true; C.deskSpreadSet([Number(b.dataset.spresend)], to, true).then(function (x) { DARAK.toast(x && x.ok ? T('اتبعت', 'Sent') : why(x)); page(); }); return; }
      if ((b = q('[data-spmark]'))) { mark(b); return; }
      if ((b = q('[data-spphotos]'))) { photos(b); return; }
      if ((b = q('[data-spcopy]'))) { const k = b.dataset.spcopy; copy(k === 'post' ? $('[data-sppost]', box).textContent : k === 'letter' ? $('[data-spletter]', box).textContent : k === 'all' ? box._facts.map(function (f) { return f[0] + ': ' + f[1]; }).join('\n') : box._facts[Number(k)][1]); return; }
      if ((b = q('[data-sptab]'))) { S.tab = b.dataset.sptab; S.more = false; drawPage(); const n = $('[data-sptab="' + S.tab + '"]'); if (n) n.focus(); return; }
      if (q('[data-spmore]')) { S.more = true; drawPage(); return; }
      if (q('[data-spretry]')) { S.err = null; drawPage(); page(); return; }
      if (q('[data-spmany]')) { manyForm(); return; }
      if ((b = q('[data-spsite]'))) { siteForm(b.dataset.spsite); return; }
      if ((b = q('[data-sptry]'))) { trySite(b.dataset.sptry, b); return; }
    });
    document.addEventListener('change', function (e) {
      const t = e.target; if (!t.matches) return;
      if (t.matches('[data-spon]')) { const x = boxOf(t); x.want[t.dataset.spon].on = t.checked; if (!t.checked) x.want[t.dataset.spon].level = ''; x.said = ''; drawBox(x); const n = $('[data-spon="' + t.dataset.spon + '"]', x.el); if (n) n.focus(); }
      else if (t.matches('[data-spcode]')) { if (t.checked && Object.keys(S.pick).length >= 50) { t.checked = false; DARAK.toast(why({ why: 'toomany' })); return; } if (t.checked) S.pick[t.dataset.spcode] = 1; else delete S.pick[t.dataset.spcode]; S.many.codes = Object.keys(S.pick).map(Number); count(); }
      else if (t.matches('[data-spsitef] [name=way]')) { const f = t.form; $$('[data-spfor]', f).forEach(function (d) { d.hidden = d.dataset.spfor.split(' ').indexOf(t.value) < 0; }); }
    });
    let qt; document.addEventListener('input', function (e) { if (e.target.matches && e.target.matches('[data-spq]')) { clearTimeout(qt); const v = e.target.value; qt = setTimeout(function () { if (box) list(v); }, 150); } const f = e.target.closest && e.target.closest('.tdlg--sp'); if (f) { const x = $('[data-sperr]', f); if (x) x.hidden = true; } });
    document.addEventListener('submit', function (e) { if (!e.target.matches('[data-spsitef]')) return; e.preventDefault(); saveSite(e.target); });
    document.addEventListener('keydown', function (e) {
      if (!box) return;
      if (e.key === 'Escape') { e.stopPropagation(); close(); return; }
      if (e.key === 'Tab') { const F = $$('button:not(:disabled), a[href], input, textarea, select', box).filter(function (x) { return x.offsetParent; }); if (!F.length) return; const a = F[0], z = F[F.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
    }, true);
    document.addEventListener('darak:lang', function () { close(); drawPage(); S.boxes.forEach(function (b) { if (b.want && b.el.isConnected) drawBox(b); }); });
  }
  wire();
  if (host() && window.DARAK_TEAM && DARAK_TEAM.on) DARAK_TEAM.onShow('spread', function () { S.tab = null; drawPage(); page(); });
  return { panel: panel, offer: offer, names: names, name: function (id) { return nm(link(id)) || id; }, page: page, close: close, _s: S };
})();
