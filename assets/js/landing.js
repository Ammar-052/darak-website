/* =============================================================================
   landing.js -- ONE PAGE FOR EACH THING PEOPLE TYPE INTO GOOGLE

   "شقق للبيع في مدينتي", "شقق B12", "شقق مفروشة للإيجار في مدينتي". Each has a
   page with its own address and title, how many we have, what they start from,
   a table by rooms and by size, and the newest units. Every figure comes from
   the units on offer: tools/build-pages.js writes the pages from this file, so
   a search engine reads real numbers, and the browser draws them again from the
   live inventory, so a visitor never reads old ones.

   A price here is an asking price. Units where only the amount needed now is
   known, or where it is unclear whether instalments are inside the price, are
   counted and shown, and left out of "from" and "half ask less than".
   ========================================================================== */
window.DARAK_LANDING = (function () {
  'use strict';
  const M = { city: 'madinaty' }, FLAT = ['apartment'], HOUSE = ['villa', 'townhouse', 'twinhouse', 'ivilla'];
  const APT = [['شقة', 'شقتان', 'شقق', 'شقة'], ['apartment', 'apartments']], VIL = [['فيلا', 'فيلتان', 'فيلات', 'فيلا'], ['villa', 'villas']], UNIT = [['وحدة', 'وحدتان', 'وحدات', 'وحدة'], ['unit', 'units']];
  const P = function (id, ar, en, noun, f, tables) { return { id: id, h: [ar, en], noun: noun, f: f, tables: tables }; };
  const LIST = [
    P('madinaty-apartments-for-sale', 'شقق للبيع في مدينتي', 'Apartments for sale in Madinaty', APT, Object.assign({ group: 'sale', type: FLAT }, M), ['beds', 'sizes', 'groups']),
    P('madinaty-apartments-for-rent', 'شقق للإيجار في مدينتي', 'Apartments for rent in Madinaty', APT, Object.assign({ group: 'rent', type: FLAT }, M), ['beds', 'budget', 'groups']),
    P('madinaty-furnished-rent', 'شقق مفروشة للإيجار في مدينتي', 'Furnished apartments for rent in Madinaty', APT, Object.assign({ group: 'rent', type: FLAT, purpose: 'rent_furnished' }, M), ['beds', 'budget', 'groups']),
    P('madinaty-villas-for-sale', 'فيلات للبيع في مدينتي', 'Villas for sale in Madinaty', VIL, Object.assign({ group: 'sale', type: HOUSE }, M), ['beds', 'groups']),
    P('madinaty-apartments-instalments', 'شقق بالتقسيط في مدينتي', 'Apartments on instalments in Madinaty', APT, Object.assign({ group: 'sale', type: FLAT, purpose: 'sale_installment' }, M), ['down', 'beds', 'sizes']),
    P('madinaty-ground-floor-garden', 'شقق أرضي بحديقة خاصة في مدينتي', 'Ground-floor apartments with a private garden in Madinaty', APT, Object.assign({ group: 'sale', type: FLAT, garden: '1' }, M), ['beds', 'sizes', 'groups'])
  ].concat(['B1', 'B2', 'B3', 'B6', 'B8', 'B10', 'B11', 'B12', 'B14'].map(function (b) {
    return Object.assign(P('madinaty-' + b.toLowerCase(), 'شقق ' + b + ' مدينتي للبيع', 'Apartments for sale in ' + b + ', Madinaty', APT, { group: 'sale', type: FLAT, zones: [b] }, ['beds', 'sizes']), { zone: b });
  })).concat([
    Object.assign(P('madinaty-privado', 'شقق بريفادو مدينتي للبيع', 'Apartments for sale in Privado, Madinaty', APT, { group: 'sale', type: FLAT, zones: ['PRIVADO'] }, ['beds', 'sizes']), { zone: 'PRIVADO' }),
    P('noor-city', 'وحدات للبيع في مدينة نور', 'Homes for sale in Noor City', UNIT, { group: 'sale', city: 'noor' }, ['beds', 'sizes'])
  ]);

  const ar = function () { return I18N.lang === 'ar'; }, T = function (a, e) { return ar() ? a : e; }, esc = function (s) { return DARAK.esc(s); };
  const count = function (n, noun) {
    if (!ar()) return I18N.num(n) + ' ' + noun[1][n === 1 ? 0 : 1];
    const w = noun[0]; return n === 1 ? w[0] + ' واحدة' : n === 2 ? w[1] : I18N.num(n) + ' ' + (n % 100 >= 3 && n % 100 <= 10 ? w[2] : w[3]);
  };
  const half = function (a) { const s = a.slice().sort(function (x, y) { return x - y; }), m = s.length >> 1; return !s.length ? null : s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const href = function (f, more) {
    const o = Object.assign({}, f, more || {}), q = []; if (o.group === 'sale') delete o.group;
    Object.keys(o).forEach(function (k) { if (o[k] !== undefined && o[k] !== '') q.push(k + '=' + [].concat(o[k]).map(encodeURIComponent).join(',')); });
    return 'properties.html?' + q.join('&');
  };
  const find = function (f) { return DARAK.search(Object.assign({}, f), 'new'); };
  /** Those of a list that also answer this: no second walk through the whole inventory */
  const within = function (all, s, more) { const f = Object.assign({}, s.f, more); return all.filter(function (p) { return DARAK.matches(p, f); }); };
  /** The units whose whole price is known, with their price, and without the prices that need confirming */
  function priced(list) {
    const L = list.filter(function (p) { return DARAK.priceOf(p) && !DARAK.partOnly(p) && !(p.installment && p.installment.is === 'ask') && !DARAK.oddPrice(p); });
    return L;
  }
  function figures(list) {
    const v = priced(list).map(DARAK.priceOf);
    return { n: list.length, priced: v.length, from: v.length ? Math.min.apply(null, v) : null, mid: v.length >= 4 ? half(v) : null };
  }
  const perM = function (list) { const v = priced(list).filter(function (p) { return p.area && p.purpose === 'sale_cash'; }).map(function (p) { return p.price / p.area; }); return v.length >= 4 ? Math.round(half(v) / 100) * 100 : null; };
  const short = function (v, rent) { return v === null ? '—' : rent ? I18N.money(Math.round(v / 500) * 500) : I18N.money(v >= 1e6 ? Math.round(v / 10000) * 10000 : v, { short: true }); };

  /* ------------------------------------------------------------- the tables */
  function rowsFor(kind, s, all) {
    const row = function (label, more, to) { const L = within(all, s, more); return { label: label, fig: figures(L), href: to || href(s.f, more) }; };
    if (kind === 'beds') return [1, 2, 3, 4, 5].map(function (b) { return row(b === 1 ? T('غرفة واحدة', '1 bedroom') : b === 2 ? T('غرفتان', '2 bedrooms') : b === 5 ? T('5 غرف أو أكثر', '5 bedrooms or more') : T(b + ' غرف', b + ' bedrooms'), { beds: String(b) }); });
    if (kind === 'budget') return [20000, 25000, 30000, 35000, 50000].map(function (b) { return row(T('حتى ', 'Up to ') + I18N.money(b), { price_max: String(b) }); });
    if (kind === 'down') return [1500000, 2000000, 3000000, 5000000].map(function (b) { return row(T('المطلوب الآن حتى ', 'Needed now: up to ') + I18N.money(b, { short: true }), { max_down: String(b) }); });
    if (kind === 'sizes') {
      const tally = {}; all.forEach(function (p) { if (p.area) tally[p.area] = (tally[p.area] || 0) + 1; }); const got = [];
      Object.keys(tally).map(Number).sort(function (a, b) { return tally[b] - tally[a]; }).forEach(function (a) { if (got.length < 8 && !got.some(function (g) { return Math.abs(g - a) <= 4; })) got.push(a); });
      return got.sort(function (a, b) { return a - b; }).map(function (a) { return row(I18N.num(a) + T(' م²', ' m²'), { area_min: String(a - 2), area_max: String(a + 2) }); });
    }
    if (kind === 'groups') {
      const seen = {}; all.forEach(function (p) { if (p.phase) seen[p.phase] = (seen[p.phase] || 0) + 1; });
      return Object.keys(seen).sort(function (a, b) { return seen[b] - seen[a]; }).slice(0, 12).map(function (z) {
        const own = s.id === LIST[0].id && LIST.filter(function (x) { return x.zone === z; })[0];
        return row(DARAK.label(DARAK.data().phases, z), { zones: [z] }, own ? own.id + '.html' : '');
      });
    }
    return [];
  }
  const HEAD = { beds: ['حسب عدد الغرف', 'By bedrooms'], sizes: ['حسب المساحة', 'By size'], groups: ['حسب المجموعة', 'By group'], budget: ['حسب الميزانية', 'By budget'], down: ['حسب المطلوب الآن', 'By what is needed now'] };
  function table(kind, s, all) {
    const rent = s.f.group === 'rent', R = rowsFor(kind, s, all).filter(function (r) { return r.fig.n > 0; }); if (!R.length) return '';
    const td = function (l, v) { return '<td data-l="' + esc(l) + '">' + v + '</td>'; }, c = [T('المعروض', 'On offer'), T('تبدأ من', 'From'), T('نصفها أقل من', 'Half ask less than')];
    return '<section class="land__t"><h2>' + esc(T(HEAD[kind][0], HEAD[kind][1])) + '</h2><table class="prtab"><thead><tr><th>' + esc(T(HEAD[kind][0].replace('حسب ', ''), HEAD[kind][1].replace('By ', ''))) + '</th>' + c.map(function (x) { return '<th>' + esc(x) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      R.map(function (r) { return '<tr><th scope="row"><a href="' + esc(r.href) + '">' + esc(r.label) + '</a></th>' + td(c[0], esc(count(r.fig.n, s.noun))) + td(c[1], esc(short(r.fig.from, rent))) + td(c[2], esc(short(r.fig.mid, rent))) + '</tr>'; }).join('') + '</tbody></table></section>';
  }

  /* ------------------------------------------- questions, answered from data */
  function answers(s, all) {
    const rent = s.f.group === 'rent', g = figures(all), m = perM(all), out = [], q = function (a, b) { out.push([a, b]); };
    if (g.mid) q(T('كم السعر الآن؟', 'What do they ask now?'), T('نصف المعروض يطلب أقل من ' + short(g.mid, rent) + (rent ? ' في الشهر' : '') + '، والأقل يبدأ من ' + short(g.from, rent) + '. هذه أسعار مطلوبة في ' + count(g.priced, s.noun) + '، وليست أسعار صفقات تمت.', 'Half ask less than ' + short(g.mid, rent) + (rent ? ' a month' : '') + ', and the lowest starts from ' + short(g.from, rent) + '. These are asking prices in ' + count(g.priced, s.noun) + ', not completed deals.'));
    if (m) {
      const whole = s.zone ? perM(find(LIST[0].f)) : null;
      q(T('كم سعر المتر؟', 'What is the price per m²?'), T('الأوسط ' + I18N.money(m) + ' للمتر في الوحدات المعروضة كاش' + (whole ? '، والأوسط في شقق مدينتي كلها ' + I18N.money(whole) : '') + '. الدور والإطلالة والتشطيب تغيّر السعر.', 'The median is ' + I18N.money(m) + ' per m² among units offered for cash' + (whole ? '; across all Madinaty apartments it is ' + I18N.money(whole) : '') + '. Floor, view and finishing move it.'));
    }
    if (!rent) q(T('هل السعر يشمل الأقساط المتبقية؟', 'Does the price include the instalments left?'), T('نكتب ذلك على كل وحدة: «المطلوب الآن» هو ما تدفعه عند التعاقد، و«إجمالي السعر» هو المطلوب الآن مع الباقي. وإن لم يوضح الإعلان ذلك، نكتب أنه غير واضح ونسأل المالك لك.', 'Each unit says so: "needed now" is what you pay at the contract, and "total price" is that and the rest together. Where the advert does not make it clear, we say so and ask the owner for you.'));
    else q(T('ما الذي أسأل عنه قبل المعاينة؟', 'What should I ask before a viewing?'), T('كم شهر تأمين ومقدم، وما أقل مدة للعقد، ومن يدفع الصيانة والمرافق، وما الفرش والأجهزة الموجودة. في صفحة كل وحدة قائمة بهذه الأسئلة ترسلها لنا بضغطة.', 'How many months of deposit and advance, the shortest lease, who pays maintenance and utilities, and exactly what furniture is there. Each unit\'s page has these questions ready to send in one press.'));
    if (!rent) q(T('ما الذي أسأل عنه قبل المعاينة؟', 'What should I ask before a viewing?'), T('هل وديعة الصيانة مدفوعة، وهل هناك فروق صيانة، وهل اشتراك النادي ينتقل إليك، وهل العقد من الشركة أم تخصيص. في صفحة كل وحدة قائمة بهذه الأسئلة ترسلها لنا بضغطة.', 'Whether the maintenance deposit is paid, whether any maintenance difference is owed, whether the club membership passes to you, and whether the contract is from the developer or an allocation. Each unit\'s page has these questions ready to send in one press.'));
    return out;
  }

  /* --------------------------------------------------------------- the page */
  function title(s) {
    const g = figures(find(s.f)), rent = s.f.group === 'rent';
    return T(s.h[0], s.h[1]) + ' | ' + count(g.n, s.noun) + (g.from ? T(' تبدأ من ', ' from ') + short(g.from, rent) : '') + ' | ' + T('دارك', 'Darak');
  }
  function lede(s) {
    const g = figures(find(s.f)), rent = s.f.group === 'rent';
    return T(count(g.n, s.noun) + ' مسجّلة لدينا' + (g.from ? '، تبدأ من ' + short(g.from, rent) + (rent ? ' في الشهر' : '') : '') + '. محسوبة من وحدات الموقع يوم ' + I18N.date(DARAK.today()) + '.',
      count(g.n, s.noun) + ' on our books' + (g.from ? ', from ' + short(g.from, rent) + (rent ? ' a month' : '') : '') + '. Worked out from the units on this site on ' + I18N.date(DARAK.today()) + '.');
  }
  function narrow(s, all) {
    const rent = s.f.group === 'rent', out = [];
    const add = function (a, e, more) { if (Object.keys(more).some(function (k) { return s.f[k] !== undefined && k !== 'group'; })) return; const n = within(all, s, more).length; if (n > 0 && n < all.length) out.push('<a class="chip" href="' + esc(href(s.f, more)) + '">' + esc(T(a, e)) + '<span class="chip__n">' + I18N.num(n) + '</span></a>'); };
    add('دور متكرر', 'Typical floor', { floor: 'typ' }); add('أرضي بحديقة', 'Ground with a garden', { garden: '1' }); add('فيو جاردن', 'Garden view', { view: 'garden' }); add('فيو مفتوح', 'Open view', { view: 'open' });
    if (rent) add('مفروشة', 'Furnished', { purpose: 'rent_furnished' });
    else { add('كاش', 'Cash', { purpose: 'sale_cash' }); add('بالتقسيط', 'Instalments', { purpose: 'sale_installment' }); add('تشطيب الشركة', 'Developer finish', { finishing: 'company' }); add('حجز قديم', 'An old booking', { booked: '1' }); add('استلام فوري', 'Ready now', { ready: '1' }); }
    return out.join('');
  }
  function html(s, plain) {
    const all = find(s.f), first = all.slice(0, plain ? 24 : matchMedia('(max-width: 760px)').matches ? 6 : 12);
    const others = LIST.filter(function (x) { return x !== s; });
    return '<div class="land__bar"><a class="btn" href="' + esc(href(s.f)) + '">' + esc(T('اعرض الكل (', 'See them all (') + I18N.num(all.length) + ')') + '</a><a class="btn btn--ghost" target="_blank" rel="noopener" href="' + esc(DARAK.waLink(T('السلام عليكم، أبحث عن: ' + s.h[0] + '. المساحة والميزانية: ', 'Hello, I am looking for: ' + s.h[1] + '. Size and budget: '))) + '">' + DARAK.icon('whatsapp') + '<span>' + esc(T('اكتب لنا ما تريده', 'Tell us what you want')) + '</span></a></div>' +
      '<div class="chips land__n">' + narrow(s, all) + '</div>' +
      '<div class="land__ts">' + s.tables.map(function (k) { return table(k, s, all); }).join('') + '</div>' +
      '<h2>' + esc(T('أحدث المعروض', 'The newest on offer')) + '</h2>' +
      (plain ? '<ul class="land__plain">' + first.map(function (p) { return '<li><a href="' + esc(DARAK.propertyUrl(p.code)) + '">' + esc(DARAK.unitTitle(p)) + '</a> <span>' + esc(DARAK.priceOf(p) ? I18N.money(DARAK.priceOf(p)) + (DARAK.partOnly(p) ? ' ' + I18N.t('need_now') : '') : I18N.t('price_on_request')) + '</span></li>'; }).join('') + '</ul>'
        : '<div class="cards land__cards">' + first.map(function (p) { return DARAK.card(p); }).join('') + '</div>') +
      (all.length > first.length ? '<p class="land__all"><a class="btn btn--ghost" href="' + esc(href(s.f)) + '">' + esc(T('اعرض الكل (', 'See them all (') + I18N.num(all.length) + ')') + '</a></p>' : '') +
      '<section class="land__q"><h2>' + esc(T('أسئلة يسألها من يبحث هنا', 'What people looking here ask')) + '</h2>' + answers(s, all).map(function (x, i) { return '<details' + (i ? '' : ' open') + '><summary>' + esc(x[0]) + '</summary><p>' + esc(x[1]) + '</p></details>'; }).join('') +
        '<p><a class="arrowlink" href="prices.html' + (s.zone ? '#' + s.zone : '') + '">' + esc(T('قارن أسعار المجموعات', 'Compare prices between groups')) + DARAK.icon('arrow') + '</a></p></section>' +
      '<nav class="land__o" aria-label="' + esc(T('صفحات أخرى', 'Other pages')) + '"><h2>' + esc(T('ابحث أيضًا في', 'Look also at')) + '</h2><div class="chips">' + others.map(function (x) { return '<a class="chip" href="' + x.id + '.html">' + esc(T(x.h[0], x.h[1])) + '</a>'; }).join('') + '</div></nav>';
  }

  function draw() {
    const host = document.getElementById('land'); if (!host) return;
    const s = LIST.filter(function (x) { return x.id === host.dataset.land; })[0]; if (!s) return;
    document.title = title(s); document.getElementById('land-lede').textContent = lede(s);
    host.innerHTML = html(s, false); DARAK.hydrateIcons(host); if (window.DARAK_SHORTLIST) DARAK_SHORTLIST.paint();
  }
  return { LIST: LIST, html: html, title: title, lede: lede, draw: draw };
})();
if (typeof document !== 'undefined' && window.DARAK && DARAK.boot) DARAK.boot(function () {
  DARAK_LANDING.draw(); document.addEventListener('darak:lang', DARAK_LANDING.draw); document.addEventListener('darak:units', DARAK_LANDING.draw);
});
