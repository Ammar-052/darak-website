/* =============================================================================
   match.js -- WHICH UNITS FIT THIS CLIENT, AND WHO WANTS THIS UNIT

   Every Gulf system we studied (PropSpace, Pixxi, Goyzer) does this: the client
   says what they want once, and the system lists what to send them. Here it is
   one function, used from both sides:
     staff.html      a client's card: up to six units, tick, send on WhatsApp
     inventory.html  a unit's page: the clients it would suit

   It reads what the form says (budget, bedrooms, buy or rent) and what the
   person actually SAID: "3 غرف في B6 بحدود 7 مليون" is a budget, a number of
   rooms and a group, whether or not anybody filled the boxes in.
   Each suggestion says why. Nothing is sent by itself.
   ========================================================================== */
window.DARAK_MATCH = (function () {
  'use strict';
  function ar() { return I18N.lang === 'ar'; }
  function T(a, e) { return ar() ? a : e; }
  function esc(s) { return DARAK.esc(s == null ? '' : String(s)); }
  function D() { return window.DARAK_DATA || {}; }
  function flat(s) {
    return ' ' + String(s || '').toLowerCase()
      .replace(/[٠-٩]/g, function (c) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(c); }).replace(/٫/g, '.')
      .replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[ًٌٍَُِّْـ]/g, '')
      .replace(/بي\s?(\d{1,2})(?!\d)/g, 'b$1').replace(/\s+/g, ' ') + ' ';
  }
  function group(d) { const p = DARAK.lk.purpose(d && d.purpose); return p ? p.group : ''; }
  function price(d) { return Number(group(d) === 'rent' ? (d.rent && d.rent.monthly) : d.price || (d.installment && d.installment.total)) || 0; }

  /** What this client wants, from the boxes and from their own words. */
  function wants(r) {
    const t = flat([r.message, r.next_step].join(' ')), w = { why: [] };
    const ref = r.property_code ? (D().properties || []).filter(function (p) { return String(p.code) === String(r.property_code); })[0] : null;
    w.group = r.purpose === 'rent' ? 'rent' : r.purpose ? 'sale' : /ايجار|للايجار|\brent/.test(t) ? 'rent' : /شراء|اشتري|يشتري|تمليك|\bbuy/.test(t) ? 'sale' : ref ? group(ref) : '';
    w.budget = Number(r.budget) || 0;
    if (!w.budget) {
      const m = /(\d+(?:\.\d+)?)\s*(مليون|ملايين|million|m )/.exec(t), k = /(\d+(?:\.\d+)?)\s*(الف|thousand|k )/.exec(t);
      if (m) w.budget = Number(m[1]) * 1e6; else if (k) w.budget = Number(k[1]) * 1e3;
    }
    w.beds = Number(r.beds) || 0;
    if (!w.beds) { const b = /(\d)\s*(غرف|غرفه|اوض|bed)/.exec(t); w.beds = b ? Number(b[1]) : /غرفتين|اوضتين/.test(t) ? 2 : 0; }
    w.phases = (D().phases || []).filter(function (p) { return new RegExp('(^|[^a-z0-9])' + String(p.id).toLowerCase().replace(/[^a-z0-9]/g, '') + '(?![a-z0-9])').test(t); }).map(function (p) { return p.id; });
    w.types = (D().types || []).filter(function (x) { return t.indexOf(flat(x.ar).trim()) >= 0 || t.indexOf(' ' + x.en.toLowerCase()) >= 0; }).map(function (x) { return x.id; });
    if (ref) { w.ref = ref; if (!w.budget) w.budget = price(ref); if (!w.beds) w.beds = Number(ref.beds) || 0; if (!w.types.length && ref.type) w.types = [ref.type]; w.near = ref.phase; }
    w.enough = !!(w.budget || w.beds || w.phases.length || w.ref);
    return w;
  }

  /** 0 means "do not suggest it". Otherwise a score, and the reasons in words. */
  function fit(w, d) {
    if (!w.enough || !d) return null;
    if (w.group && group(d) !== w.group) return null;
    if (w.ref && String(d.code) === String(w.ref.code)) return null;
    if (w.types.length && !w.types.some(function (t) { return DARAK.isType(t, d.type); })) return null;
    let s = 0; const why = [], p = price(d);
    if (w.budget) {
      if (!p || p > w.budget * 1.1 || p < w.budget * .5) return null;
      s += 45 * (1 - Math.min(1, Math.abs(w.budget - p) / w.budget));
      why.push(p <= w.budget ? T('في حدود الميزانية', 'within budget') : T('أعلى من الميزانية بسيط', 'slightly over budget'));
    }
    if (w.beds) {
      const g = Math.abs((Number(d.beds) || 0) - w.beds);
      if (!d.beds || g > 1) return null;
      s += g ? 6 : 28; if (!g) why.push(T(w.beds === 1 ? 'غرفة واحدة' : w.beds === 2 ? 'غرفتين' : w.beds + ' غرف', w.beds + (w.beds === 1 ? ' bedroom' : ' bedrooms')));
    }
    if (w.phases.length) { if (w.phases.indexOf(d.phase) >= 0) { s += 30; const g = /^B\d+$/.test(d.phase) ? d.phase : DARAK.label(D().phases, d.phase) || d.phase; why.push(T('في ' + g, 'in ' + g)); } else s -= 12; }
    else if (w.near && d.phase === w.near) { s += 14; why.push(T('في نفس المجموعة', 'in the same group')); }
    if (w.ref && d.area && w.ref.area && Math.abs(d.area - w.ref.area) / w.ref.area < .15) { s += 8; why.push(T('مساحة قريبة', 'a similar size')); }
    if ((d.imgs || []).length >= 5) s += 3;
    return s > 12 ? { score: s, why: why } : null;
  }

  function forClient(r, n) {
    const w = wants(r);
    if (!w.enough) return { ask: true, rows: [] };
    const L = (D().properties || []).filter(function (p) { return DARAK.isOpen(p); }).map(function (p) { const f = fit(w, p); return f ? { p: p, why: f.why, score: f.score } : null; }).filter(Boolean);
    L.sort(function (a, b) { return b.score - a.score; });
    /* six different units, not the same flat advertised six times */
    const seen = {}, out = [];
    L.forEach(function (x) { const k = [x.p.phase, x.p.area, price(x.p)].join('/'); if (!seen[k] && out.length < (n || 6)) { seen[k] = 1; out.push(x); } });
    return { rows: out, all: L.length };
  }

  function priceWord(d) { const p = price(d); return p ? p.toLocaleString('en-US') + T(' ج', ' EGP') + (group(d) === 'rent' ? T(' في الشهر', ' a month') : '') : T('السعر عند الطلب', 'Price on request'); }
  function url(code) { try { return new URL('property.html?code=' + code, /^(localhost|127\.)/.test(location.hostname) ? 'https://darakmadinaty.com/' : location.href).href; } catch (e) { return ''; } }

  /** The part inside a client's card. */
  function block(r, me) {
    const m = forClient(r, 6);
    const head = '<summary>' + DARAK.icon('home') + esc(T('وحدات تناسبه', 'Units that fit')) + (m.rows.length ? ' <span class="tn">' + m.rows.length + '</span>' : '') + '</summary>';
    if (m.ask) return '<details class="dsec">' + head + '<p class="u-small u-muted mt__no">' + esc(T('اكتب ميزانيته أو عدد الغرف أو المجموعة، وهنرشّح له من المخزون.', 'Write their budget, bedrooms or group, and we will suggest units from the inventory.')) + '</p></details>';
    if (!m.rows.length) return '<details class="dsec">' + head + '<p class="u-small u-muted mt__no">' + esc(T('مفيش وحدة معروضة دلوقتي بالمواصفات دي. جرّب ميزانية أو مجموعة قريبة.', 'Nothing on the market matches right now. Try a nearby budget or group.')) + '</p></details>';
    return '<details class="dsec" data-mt="' + r.id + '"><summary>' + head.replace(/^<summary>|<\/summary>$/g, '') + '</summary><p class="u-small u-muted">' + esc(T('علّم على اللي عايز تبعته، والرسالة هتتكتب لوحدها.', 'Tick what you want to send, and the message writes itself.')) + '</p><ul class="mt">' +
      m.rows.map(function (x, i) {
        return '<li><label><input type="checkbox" value="' + esc(x.p.code) + '"' + (i < 3 ? ' checked' : '') + '><img src="' + esc(DARAK.photoUrl(x.p, 0, 'card')) + '" alt="" loading="lazy" onerror="this.style.visibility=\'hidden\'"><span><b>' + esc(DARAK.unitTitle(x.p)) + '</b><em>' + esc(priceWord(x.p)) + '</em><small>' + esc(x.why.join(T('، ', ', '))) + '</small></span></label><a href="' + esc(DARAK.propertyUrl(x.p.code)) + '" target="_blank" rel="noopener" aria-label="' + esc(T('افتح الوحدة', 'Open the unit')) + '">' + DARAK.icon('eye') + '</a></li>';
      }).join('') + '</ul>' + (r.phone ? '<a class="btn btn--sm btn--wa" target="_blank" rel="noopener" data-mtsend data-contact="whatsapp" data-id="' + r.id + '" href="' + esc(send(r, m.rows.slice(0, 3).map(function (x) { return x.p.code; }), me)) + '">' + DARAK.icon('whatsapp') + esc(T('ابعت المختار على واتساب', 'Send the ticked ones on WhatsApp')) + '</a>' : '') + '</details>';
  }
  function send(r, codes, me) {
    const L = codes.map(function (c) { return (D().properties || []).filter(function (p) { return String(p.code) === String(c); })[0]; }).filter(Boolean);
    const nm = String(r.name || '').trim().split(/\s+/)[0], who = me ? String(T(me.name_ar, me.name_en) || '').split(/\s+/)[0] : '';
    return DARAK.waLink(T('أهلاً ' + nm + '، ' + (who ? 'معاك ' + who + ' من دارك. ' : '') + (L.length === 1 ? 'لقيت وحدة قريبة من طلبك:' : 'لقيت لحضرتك وحدات قريبة من طلبك:'), 'Hello ' + nm + ', ' + (who ? 'this is ' + who + ' from Darak. ' : '') + 'I found ' + (L.length === 1 ? 'a unit' : 'some units') + ' close to what you asked for:') + '\n\n' +
      L.map(function (p, i) { return (L.length > 1 ? (i + 1) + ') ' : '') + DARAK.unitTitle(p) + '\n' + priceWord(p) + '\n' + url(p.code); }).join('\n\n') + '\n\n' + T('تحب نحدد معاد تشوف أي واحدة فيهم؟', 'Would you like to see any of them?'), r.phone);
  }
  document.addEventListener('change', function (e) {
    const box = e.target.closest && e.target.closest('[data-mt]'); if (!box || !window.DARAK_CRM) return;
    const r = DARAK_CRM._s.rows.filter(function (x) { return String(x.id) === box.dataset.mt; })[0], a = box.querySelector('[data-mtsend]');
    const codes = Array.prototype.map.call(box.querySelectorAll('input:checked'), function (i) { return i.value; });
    if (a && r) { a.href = send(r, codes, DARAK_CRM._s.me); a.classList.toggle('is-off', !codes.length); if (codes.length) a.removeAttribute('aria-disabled'); else a.setAttribute('aria-disabled', 'true'); }
  });

  /** The other side: which open clients this unit would suit. */
  function forUnit(d, leads) {
    return leads.filter(function (r) { return /^(new|working|viewing|offer)$/.test(r.status || ''); }).map(function (r) { const f = fit(wants(r), d); return f ? { r: r, why: f.why, score: f.score } : null; }).filter(Boolean).sort(function (a, b) { return b.score - a.score; }).slice(0, 12);
  }

  return { wants: wants, fit: fit, forClient: forClient, forUnit: forUnit, block: block, send: send, url: url, priceWord: priceWord };
})();
