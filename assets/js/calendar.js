/* =============================================================================
   calendar.js -- APPOINTMENTS (supabase/0017)

   Ammar: "لما ادوس على اليوم يديني الاوبشن ... اكتب عنوان مقابلة عميل الفيلا
   رقم كذا، وبعدين تفاصيل ... ونتأكد ان الحاجات هتوصل له."

   So: press any day and write one. Then the card keeps saying how far it got:
   the colleague saw it, the message was opened in WhatsApp, the client opened
   the link, the client said yes. Each of those is written by the thing
   happening. None of them is a box somebody ticks.

     #t-cal        the week and the month
     #home-events  Home: my appointments today and tomorrow
   ========================================================================== */
window.DARAK_CAL = (function () {
  'use strict';
  const C = window.DARAK_CLOUD;
  const $ = function (s, r) { return (r || document).querySelector(s); };
  const $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function ar() { return !!(window.I18N && I18N.lang === 'ar'); }
  function T(a, e) { return ar() ? a : e; }
  function esc(s) { return DARAK.esc(s == null ? '' : String(s)); }
  function icon(n) { return DARAK.icon(n); }
  function nm(p) { return p ? T(p.ar || p.en, p.en || p.ar) || '' : ''; }
  function loc() { return ar() ? 'ar-EG-u-nu-latn' : 'en-GB'; }
  const TZ = 'Africa/Cairo';

  const S = { view: 'week', shift: 0, scope: '', rows: null, err: null, people: [], others: false, me: '', mine: [] };

  const KIND = {
    meet:   ['مقابلة عميل', 'Meet a client', 'users'],
    visit:  ['معاينة وحدة', 'Viewing', 'key'],
    call:   ['مكالمة تليفون', 'Phone call', 'phone'],
    video:  ['مكالمة فيديو', 'Video call', 'video'],
    owner:  ['مقابلة مالك', 'Meet an owner', 'user'],
    office: ['اجتماع المكتب', 'Office meeting', 'building'],
    other:  ['حاجة تانية', 'Something else', 'calendar']
  };
  const HINT = {
    meet: ['مقابلة عميل، الفيلا رقم 12', 'Client meeting, villa 12'], visit: ['معاينة شقة B8', 'Viewing, flat in B8'], call: ['أكلّم العميل عن السعر', 'Call about the price'],
    video: ['معاينة فيديو لعميل بره مصر', 'Video viewing for a client abroad'], owner: ['استلام مفتاح من المالك', 'Collect a key from the owner'],
    office: ['اجتماع الفريق', 'Team meeting'], other: ['اكتب المعاد عن إيه', 'What is it about']
  };
  const WHY = {
    title: ['اكتب عنوان للمعاد.', 'Give the appointment a title.'], noday: ['اختار اليوم.', 'Choose the day.'], past: ['اليوم ده عدّى. اختار يوم جاي.', 'That day has passed. Choose a later one.'],
    nounit: ['مفيش وحدة بالكود ده.', 'There is no unit with that code.'], nogive: ['تحط معاد لزميل؟ ده للإدارة بس.', 'Only management can give a colleague an appointment.'],
    nobody: ['اختار اسم من الفريق.', 'Choose somebody on the team.'], nottheirs: ['المعاد ده مش بتاعك.', 'This appointment is not yours.'], closed: ['المعاد ده اتقفل خلاص.', 'This appointment is already closed.'],
    noresult: ['اكتب حصل إيه في سطر.', 'Write what happened, one line.'], notyet: ['المعاد لسه مجاش.', 'It has not happened yet.'], nosuch: ['مش لاقيه. يمكن اتلغى.', 'Not found. It may have been cancelled.'],
    gone: ['الجلسة قفلت. سجّل دخول تاني.', 'Your session closed. Sign in again.'], out: ['سجّل دخول الأول.', 'Sign in first.'], offline: ['مفيش نت. جرّب تاني.', 'No connection. Try again.']
  };
  function why(r) { const w = WHY[r && r.why] || ['محصلش. جرّب تاني.', 'That did not go through. Try again.']; return T(w[0], w[1]); }
  function kindName(k) { return KIND[k] ? T(KIND[k][0], KIND[k][1]) : ''; }

  /* ----------------------------------------------------------------- time */
  const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
  function dayOf(d) { return dayFmt.format(d instanceof Date ? d : new Date(d)); }
  function add(key, n) { const d = new Date(key + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function at(key, hm) {
    const guess = new Date(key + 'T' + hm + ':00Z');
    const p = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false, day: '2-digit' }).formatToParts(guess);
    const g = {}; p.forEach(function (x) { g[x.type] = x.value; });
    let off = (Number(g.hour) % 24) * 60 + Number(g.minute) - (guess.getUTCHours() * 60 + guess.getUTCMinutes());
    if (off < -720) off += 1440; if (off > 720) off -= 1440;
    return new Date(guess.getTime() - off * 60000);
  }
  function hm(d) { return new Date(d).toLocaleTimeString(loc(), { timeZone: TZ, hour: 'numeric', minute: '2-digit' }); }
  function hm24(d) { return new Date(d).toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }); }
  function word(key, o) { return new Date(key + 'T12:00:00Z').toLocaleDateString(loc(), Object.assign({ timeZone: 'UTC' }, o)); }
  function today() { return dayOf(new Date()); }
  function dayLine(key) { return (key === today() ? T('النهارده، ', 'Today, ') : key === add(today(), 1) ? T('بكرة، ', 'Tomorrow, ') : '') + word(key, { weekday: 'long', day: 'numeric', month: 'long' }); }
  function whenLine(e) { return dayLine(dayOf(e.at)) + (e.timed ? T('، الساعة ', ', ') + hm(e.at) : ''); }

  /* --------------------------------------------------------------- loading */
  function range() {
    const t = today();
    if (S.view === 'month') {
      const d = new Date(t.slice(0, 8) + '01T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() + S.shift);
      const first = d.toISOString().slice(0, 10), lead = (d.getUTCDay() + 1) % 7, from = add(first, -lead);
      const next = new Date(d); next.setUTCMonth(next.getUTCMonth() + 1);
      const len = Math.ceil((lead + Math.round((next - d) / 864e5)) / 7) * 7;
      return { from: from, n: len, month: first.slice(0, 7) };
    }
    /* the Egyptian week starts on Saturday */
    return { from: add(t, -((new Date(t + 'T12:00:00Z').getUTCDay() + 1) % 7) + S.shift * 7), n: 7 };
  }
  function load() {
    if (!C || !C.atDesk || !C.atDesk()) return Promise.resolve();
    const r = range(), key = r.from + r.n;
    return C.deskEvents(at(r.from, '00:00').toISOString(), at(add(r.from, r.n), '00:00').toISOString()).then(function (x) {
      const now = range(); if (now.from + now.n !== key) return;       // moved on while asking
      if (x && x.ok) { S.rows = x.rows; S.people = x.people || []; S.others = x.others; S.me = x.me; S.err = null; }
      else { S.err = x || { why: 'offline' }; if (!S.rows) S.rows = []; }
      draw();
    });
  }
  function sees() { return !!(window.DARAK_TEAM && DARAK_TEAM.sees && DARAK_TEAM.sees()); }

  /* Appointments, viewings customers asked for, follow-ups and task dates:
     one list, so nobody has to look in four places. */
  function items() {
    const crm = window.DARAK_CRM, out = [];
    const team = S.scope === 'team';
    (S.rows || []).forEach(function (e) {
      if (!team && e.who && e.who.person !== S.me && !(e.by && e.by.person === S.me)) return;
      out.push({ key: dayOf(e.at), at: new Date(e.at), kind: 'event', k: e.kind, id: e.id, a: e.title, b: e.who_name || kindName(e.kind), time: e.timed ? hm(e.at) : T('طول اليوم', 'All day'),
        who: nm(e.who), other: e.who && e.who.person !== S.me, unit: e.unit, done: e.state === 'done', yes: e.answer === 'yes', move: e.answer === 'move', client: e.client });
    });
    if (crm && crm._s.loaded) crm.cal.items(team ? 'team' : 'mine').forEach(function (a) {
      if (out.some(function (x) { return x.kind === 'event' && x.client && Number(x.client) === Number(a.r.id) && Math.abs(x.at - a.at) < 6e4; })) return;
      const v = a.kind === 'visit';
      out.push({ key: a.key, at: a.at, kind: a.kind, id: a.r.id, a: a.r.name || T('عميل', 'Client'), b: v ? T('معاينة', 'Viewing') + (a.r.property_code ? ' #' + a.r.property_code : '') : (a.r.next_step || T('متابعة', 'Follow up')),
        time: (v && crm.cal.part(a.r.visit_time)) || hm(a.at), who: a.r.assigned_to || '', free: !a.r.assigned_to, unit: v ? a.r.property_code : '', yes: v && a.r.visit_state === 'confirmed' });
    });
    const J = window.DARAK_JOBS && DARAK_JOBS.data && DARAK_JOBS.data();
    if (J) J.jobs.forEach(function (j) {
      if (j.status !== 'taken' || !j.due_at || (!team && j.holder.person !== J.me)) return;
      out.push({ key: dayOf(j.due_at), at: new Date(j.due_at), kind: 'job', id: j.id, a: DARAK_JOBS.title(j), b: T('آخر معاد للمهمة', 'Task due'), time: hm(j.due_at), who: nm(j.holder) });
    });
    out.sort(function (x, y) { return x.at - y.at; });
    /* Two people taking two clients to the same flat inside the same hour. */
    out.forEach(function (x) { x.clash = !!x.unit && !x.done && out.some(function (y) { return y !== x && !y.done && String(y.unit) === String(x.unit) && y.key === x.key && Math.abs(y.at - x.at) < 36e5; }); });
    return out;
  }

  /* --------------------------------------------------------------- drawing */
  function itemHtml(i) {
    return '<button type="button" class="tcal__i k-' + i.kind + (i.clash ? ' is-clash' : '') + (i.done ? ' is-done' : '') + '" data-cal="' + i.kind + '" data-id="' + esc(i.id) + '">' +
      '<time>' + (i.kind === 'event' && KIND[i.k] ? icon(KIND[i.k][2]) : '') + esc(i.time) + '</time><b>' + esc(i.a) + '</b>' + (i.b && i.b !== i.a ? '<small>' + esc(i.b) + '</small>' : '') +
      ((S.scope === 'team' || i.other) && i.who ? '<small>' + esc(i.who) + '</small>' : '') +
      (i.done ? '<small class="ok">' + esc(T('تم', 'Done')) + '</small>' : i.yes ? '<small class="ok">' + esc(T('العميل أكّد', 'Client confirmed')) + '</small>' : '') +
      (i.move ? '<em>' + esc(T('العميل عايز معاد تاني', 'The client wants another time')) + '</em>' : '') +
      (i.free && i.kind !== 'job' ? '<em>' + esc(T('لسه محدش مسؤول عنه', 'Nobody is on it yet')) + '</em>' : '') +
      (i.clash ? '<em>' + esc(T('نفس الوحدة في نفس الساعة', 'Same unit, same hour')) + '</em>' : '') + '</button>';
  }
  /* The page can only remind somebody who has it open. The phone's own
     calendar reminds them anywhere, which is what the button in each
     appointment is for; this line says both, so nobody relies on the wrong one. */
  function remind() {
    if (!('Notification' in window) || Notification.permission === 'denied') return '';
    return '<p class="tcal__note">' + (Notification.permission === 'granted'
      ? '<span>' + esc(T('التنبيه شغال على الجهاز ده: قبل المعاد بساعة، طول ما نسخة الفريق مفتوحة. وعشان ينبّهك وهي مقفولة، افتح المعاد ودوس «حطّه على موبايلي بمنبّه».', 'Reminders are on for this device: an hour before, while the team version is open. For one that works when it is closed, open the appointment and press "Put it on my phone".')) + '</span>'
      : '<span>' + esc(T('عايز الجهاز ده ينبّهك قبل المعاد بساعة؟', 'Want this device to remind you an hour before?')) + '</span><button type="button" class="ibtn" data-cbell>' + esc(T('فعّل التنبيه', 'Turn reminders on')) + '</button>') + '</p>';
  }

  function draw() {
    const host = $('#t-cal');
    if (!host || !window.DARAK_TEAM || DARAK_TEAM.tab() !== 'calendar') return;
    if (!S.scope) S.scope = sees() ? 'team' : 'mine';
    if (S.rows === null) { host.innerHTML = '<div class="skel"><span></span><span></span><span></span></div>'; return; }
    const R = range(), t = today(), all = items(), days = [];
    for (let n = 0; n < R.n; n++) days.push(add(R.from, n));
    const inside = all.filter(function (i) { return i.key >= days[0] && i.key <= days[days.length - 1]; });
    const head = S.view === 'month' ? word(R.month + '-15', { month: 'long', year: 'numeric' }) : word(days[0], { day: 'numeric', month: 'long' }) + ' – ' + word(days[6], { day: 'numeric', month: 'long' });
    host.innerHTML =
      '<p class="lede">' + esc(T('دوس على أي يوم واكتب المعاد. لو كتبت رقم العميل، هتقدر تبعتله المعاد على واتساب وتعرف لو فتحه وأكّد.', 'Press any day and write the appointment. With the client\u2019s number you can send it on WhatsApp and see when they open it and confirm.')) + '</p>' +
      (S.err ? '<p class="note note--bad">' + esc(why(S.err)) + '</p>' : '') +
      '<div class="ws-bar tcal__bar">' +
        '<button type="button" class="btn btn--sm btn--gold" data-cnew="">' + icon('plus') + '<span>' + esc(T('معاد جديد', 'New appointment')) + '</span></button>' +
        '<div class="seg"><button type="button" class="seg__b" data-cshift="-1" aria-label="' + esc(T('اللي فات', 'Previous')) + '">' + icon(ar() ? 'right' : 'left') + '</button>' +
          '<button type="button" class="seg__b" data-cshift="0" aria-pressed="' + (S.shift === 0) + '">' + esc(S.view === 'month' ? T('الشهر ده', 'This month') : T('الأسبوع ده', 'This week')) + '</button>' +
          '<button type="button" class="seg__b" data-cshift="1" aria-label="' + esc(T('اللي جاي', 'Next')) + '">' + icon(ar() ? 'left' : 'right') + '</button></div>' +
        '<b class="tcal__when">' + esc(head) + '</b>' +
        '<div class="seg"><button type="button" class="seg__b" data-cview="week" aria-pressed="' + (S.view === 'week') + '">' + esc(T('أسبوع', 'Week')) + '</button><button type="button" class="seg__b" data-cview="month" aria-pressed="' + (S.view === 'month') + '">' + esc(T('شهر', 'Month')) + '</button></div>' +
        (sees() ? '<div class="seg"><button type="button" class="seg__b" data-cscope="mine" aria-pressed="' + (S.scope === 'mine') + '">' + esc(T('بتوعي', 'Mine')) + '</button><button type="button" class="seg__b" data-cscope="team" aria-pressed="' + (S.scope === 'team') + '">' + esc(T('الفريق كله', 'Whole team')) + '</button></div>' : '') +
      '</div>' +
      (S.view === 'month' ? monthHtml(days, inside, R.month, t) : weekHtml(days, inside, t)) +
      '<p class="tcal__key"><i class="k-event"></i>' + esc(T('معاد', 'Appointment')) + '<i class="k-visit"></i>' + esc(T('معاينة طلبها عميل من الموقع', 'Viewing a customer asked for')) + '<i class="k-next"></i>' + esc(T('متابعة عميل', 'Client follow-up')) + '<i class="k-job"></i>' + esc(T('آخر معاد لمهمة', 'Task due')) + '</p>' + remind();
    DARAK.hydrateIcons(host);
  }
  function weekHtml(days, list, t) {
    return '<div class="tcal">' + days.map(function (d) {
      const L = list.filter(function (i) { return i.key === d; }), past = d < t;
      return '<section class="tcal__d' + (d === t ? ' is-today' : '') + (past ? ' is-past' : ' is-open') + (L.length ? '' : ' is-empty') + '" data-cday="' + d + '"><h2><span>' + esc(d === t ? T('النهارده', 'Today') : word(d, { weekday: 'long' })) + '</span><b>' + esc(word(d, { day: 'numeric' })) + '</b></h2>' +
        L.map(itemHtml).join('') +
        (past ? (L.length ? '' : '<p>' + esc(T('عدّى', 'Past')) + '</p>') : '<button type="button" class="tcal__add" data-cnew="' + d + '" aria-label="' + esc(T('معاد جديد، ', 'New appointment, ') + dayLine(d)) + '">' + icon('plus') + '<span>' + esc(L.length ? T('معاد كمان', 'Another') : T('اكتب معاد', 'Add')) + '</span></button>') + '</section>';
    }).join('') + '</div>';
  }
  function monthHtml(days, list, month, t) {
    return '<div class="mcal"><div class="mcal__h">' + days.slice(0, 7).map(function (d) { return '<span>' + esc(word(d, { weekday: 'short' })) + '</span>'; }).join('') + '</div><div class="mcal__g">' + days.map(function (d) {
      const L = list.filter(function (i) { return i.key === d; });
      return '<button type="button" class="mcal__d' + (d === t ? ' is-today' : '') + (d < t ? ' is-past' : '') + (d.slice(0, 7) === month ? '' : ' is-out') + '" data-mday="' + d + '" aria-label="' + esc(dayLine(d) + T('، ', ', ') + L.length + T(' مواعيد', ' appointments')) + '"><b>' + esc(word(d, { day: 'numeric' })) + '</b>' +
        L.slice(0, 3).map(function (i) { return '<span class="mcal__i k-' + i.kind + '">' + esc(i.a) + '</span>'; }).join('') + (L.length > 3 ? '<small>+' + (L.length - 3) + '</small>' : '') + '</button>';
    }).join('') + '</div></div>';
  }

  /* ---------------------------------------------------------- the dialog */
  let box = null, back = null;
  function open(html, label, cls) {
    close();
    back = document.activeElement;
    box = document.createElement('div');
    box.className = 'tdlg'; box.innerHTML = '<div class="tdlg__in ' + (cls || '') + '" role="dialog" aria-modal="true" aria-label="' + esc(label) + '">' + html + '</div>';
    document.body.appendChild(box); document.body.classList.add('ws-locked');
    DARAK.hydrateIcons(box);
    return box;
  }
  function close() { if (!box) return; box.remove(); box = null; if (!$('.drawer2:not([hidden]), .modal2:not([hidden])')) document.body.classList.remove('ws-locked'); if (back && back.isConnected) back.focus(); }
  function headHtml(t) { return '<header class="tdlg__h"><h2>' + esc(t) + '</h2><button type="button" class="dr__x" data-tclose aria-label="' + esc(T('اقفل', 'Close')) + '">' + icon('close') + '</button></header>'; }

  function dayBox(d) {
    const L = items().filter(function (i) { return i.key === d; });
    if (!L.length && d >= today()) { form({ day: d }); return; }
    open(headHtml(dayLine(d)) + '<div class="tdlg__b">' + (L.length ? L.map(itemHtml).join('') : '<p class="wsempty">' + esc(T('مكنش فيه مواعيد اليوم ده.', 'There was nothing that day.')) + '</p>') + '</div>' +
      (d >= today() ? '<footer class="tdlg__f"><button type="button" class="btn btn--sm btn--gold" data-cnew="' + d + '">' + icon('plus') + '<span>' + esc(T('معاد جديد في اليوم ده', 'New appointment on this day')) + '</span></button></footer>' : ''), dayLine(d));
  }

  /** The form. `p` prefills: {day, time, kind, title, client, name, phone, unit} or {ev} to edit. */
  function form(p) {
    p = p || {};
    const e = p.ev, now = new Date(), t = today();
    if (!S.me && C.atDesk()) { C.deskEvents(now.toISOString(), now.toISOString()).then(function (x) { if (x && x.ok) { S.people = x.people || []; S.others = x.others; S.me = x.me; } form(p); }); if (!S.asked) { S.asked = true; return; } }
    const day = e ? dayOf(e.at) : p.day || t;
    let time = e ? (e.timed ? hm24(e.at) : '') : p.time;
    if (time === undefined) { const h = Number(hm24(now).slice(0, 2)) + 1; time = day === t && h >= 10 && h <= 21 ? String(h).padStart(2, '0') + ':00' : '12:00'; }
    const v = { kind: e ? e.kind : p.kind || 'meet', title: e ? e.title : p.title || '', detail: e ? e.detail || '' : p.detail || '', name: e ? e.who_name || '' : p.name || '', phone: e ? e.who_phone || '' : p.phone || '',
      client: e ? e.client || '' : p.client || '', unit: e ? e.unit || '' : p.unit || '', place: e ? e.place || '' : p.place || '', mins: e ? e.mins : 60, person: e ? e.who.person : p.person || S.me };
    const F = function (l, inner, small) { return '<label class="field"><span>' + esc(l) + '</span>' + inner + (small ? '<small class="u-small u-muted">' + esc(small) + '</small>' : '') + '</label>'; };
    open('<form data-evform novalidate>' + headHtml(e ? T('عدّل المعاد', 'Change the appointment') : T('معاد جديد', 'New appointment')) + '<div class="tdlg__b">' +
      '<div class="chips2" role="radiogroup" aria-label="' + esc(T('نوع المعاد', 'Kind')) + '">' + Object.keys(KIND).map(function (k) { return '<label class="chip2 evk"><input type="radio" name="kind" value="' + k + '"' + (k === v.kind ? ' checked' : '') + '>' + icon(KIND[k][2]) + '<span>' + esc(kindName(k)) + '</span></label>'; }).join('') + '</div>' +
      F(T('العنوان', 'Title'), '<input class="input" name="title" maxlength="160" value="' + esc(v.title) + '" placeholder="' + esc(T(HINT[v.kind][0], HINT[v.kind][1])) + '" autocomplete="off">') +
      '<div class="tdlg__g">' + F(T('اليوم', 'Day'), '<input class="input" type="date" name="day" value="' + esc(day) + '"' + (e ? '' : ' min="' + t + '"') + '>') +
        F(T('الساعة', 'Time'), '<input class="input" type="time" name="time" step="300" value="' + esc(time) + '">', T('سيبها فاضية لو مش محددة', 'Leave empty if not fixed')) +
        F(T('هياخد قد إيه', 'How long'), '<select class="input" name="mins">' + [[30, 'نص ساعة', '30 min'], [60, 'ساعة', '1 hour'], [90, 'ساعة ونص', '1.5 hours'], [120, 'ساعتين', '2 hours'], [180, '3 ساعات', '3 hours']].map(function (m) { return '<option value="' + m[0] + '"' + (m[0] === v.mins ? ' selected' : '') + '>' + esc(T(m[1], m[2])) + '</option>'; }).join('') + '</select>') + '</div>' +
      '<div class="tdlg__g tdlg__g--2" data-evwho><label class="field evname"><span data-evl>' + esc(T('اسم العميل', 'Client\u2019s name')) + '</span><input class="input" name="name" maxlength="120" autocomplete="off" value="' + esc(v.name) + '"><ul class="evsug" hidden></ul></label>' +
        F(T('الموبايل', 'Mobile'), '<input class="input" name="phone" type="tel" inputmode="tel" dir="ltr" placeholder="01xxxxxxxxx" autocomplete="off" value="' + esc(v.phone) + '">') + '</div>' +
      '<input type="hidden" name="client" value="' + esc(v.client) + '">' +
      F(T('التفاصيل', 'Details'), '<textarea class="input" name="detail" rows="3" maxlength="4000" placeholder="' + esc(T('العميل عايز إيه؟ ميزانيته؟ إيه اللي لازم تجهّزه؟', 'What do they want? Their budget? What should be ready?')) + '">' + esc(v.detail) + '</textarea>', T('للفريق بس. العميل مش بيشوفها.', 'For the team only. The client does not see it.')) +
      '<div class="tdlg__g tdlg__g--2">' + F(T('المكان', 'Where'), '<input class="input" name="place" maxlength="200" value="' + esc(v.place) + '" placeholder="' + esc(T('مكتب دارك، B12', 'Darak office, B12')) + '">') +
        F(T('كود الوحدة (لو فيه)', 'Unit code (if any)'), '<input class="input" name="unit" inputmode="numeric" dir="ltr" value="' + esc(v.unit) + '">') + '</div>' +
      (S.others ? F(T('مين هيروح المعاد؟', 'Who is it for?'), '<select class="input" name="person">' + S.people.map(function (x) { return '<option value="' + esc(x.person) + '"' + (x.person === v.person ? ' selected' : '') + '>' + esc(nm(x) + (x.person === S.me ? T(' (أنا)', ' (me)') : '')) + '</option>'; }).join('') + '</select>', T('لو اخترت زميل، هيظهر له أول ما يفتح الموقع، وهتعرف إنه شافه.', 'A colleague sees it as soon as they open the site, and you see that they did.')) : '') +
      '</div><footer class="tdlg__f"><p class="err" data-everr hidden role="alert"></p><button type="submit" class="btn btn--gold">' + esc(T('احفظ المعاد', 'Save')) + '</button><button type="button" class="btn btn--ghost" data-tclose>' + esc(T('إلغاء', 'Cancel')) + '</button></footer></form>', T('معاد جديد', 'New appointment'));
    const f = $('form', box);
    f.dataset.id = e ? e.id : '';
    kindChanged(f);
    if (!matchMedia('(max-width: 720px)').matches || e) f.elements.title.focus();
    /* Pressed outside or Escape after typing: do not throw the words away. */
    f.addEventListener('input', function () { f.dataset.dirty = '1'; });
  }
  function kindChanged(f) {
    const k = f.elements.kind.value;
    f.elements.title.placeholder = T(HINT[k][0], HINT[k][1]);
    $('[data-evl]', f).textContent = k === 'owner' ? T('اسم المالك', 'Owner\u2019s name') : T('اسم العميل', 'Client\u2019s name');
    $('[data-evwho]', f).hidden = k === 'office';
  }
  function suggest(f) {
    const ul = $('.evsug', f), q = f.elements.name.value.trim().toLowerCase(), crm = window.DARAK_CRM;
    const rows = q.length > 1 && crm && crm._s.loaded ? crm._s.rows.filter(function (r) { return String(r.name || '').toLowerCase().indexOf(q) >= 0; }).slice(0, 5) : [];
    ul.hidden = !rows.length;
    ul.innerHTML = rows.map(function (r) { return '<li><button type="button" data-evpick="' + r.id + '"><b>' + esc(r.name) + '</b><small dir="ltr">' + esc(r.phone || '') + '</small></button></li>'; }).join('');
  }
  function save(f, force) {
    const d = new FormData(f), err = $('[data-everr]', f), go = $('[type=submit]', f);
    const say = function (html) { err.innerHTML = html; err.hidden = false; };
    const kind = d.get('kind'), time = d.get('time');
    const title = String(d.get('title') || '').trim() || kindName(kind) + (d.get('name') ? T('، ', ', ') + d.get('name') : '');
    if (!d.get('day')) { say(esc(why({ why: 'noday' }))); return; }
    go.disabled = true;
    C.deskEventSave(f.dataset.id ? Number(f.dataset.id) : null, {
      kind: kind, title: title, detail: d.get('detail'), at: at(d.get('day'), time || '12:00').toISOString(), timed: time ? 'true' : 'false', mins: d.get('mins'), place: d.get('place'), unit: d.get('unit'),
      name: kind === 'office' ? '' : d.get('name'), phone: kind === 'office' ? '' : d.get('phone'), client: d.get('client') || null, person: d.get('person') || null, force: force ? 'true' : 'false'
    }).then(function (r) {
      go.disabled = false;
      if (r && r.ok) {
        f.dataset.dirty = '';
        S.rows = (S.rows || []).filter(function (x) { return x.id !== r.event.id; }).concat(r.event);
        detail(r.event, true); load(); if (window.DARAK_TEAM) DARAK_TEAM.pulse();
        if (window.DARAK_CRM && r.event.client) DARAK_CRM.reload(true);
        return;
      }
      if (r && r.why === 'clash') { say(esc(nm(r.who) + T(' عنده معاد تاني في نفس الوقت: ', ' already has something then: ') + r.with + ' (' + hm(r.at) + '). ') + '<button type="button" class="linkish" data-evforce>' + esc(T('احفظ برضه', 'Save anyway')) + '</button>'); return; }
      if (r && r.why === 'theirs') { say(esc(T('الرقم ده عميل متسجّل مع ', 'That number is a client already with ') + r.with + '. ') + '<button type="button" class="linkish" data-evforce>' + esc(T('احفظ المعاد برضه', 'Save anyway')) + '</button>'); return; }
      say(esc(why(r)));
    });
  }

  /* ------------------------------------------- one appointment, opened */
  function find(id) { return (S.rows || []).concat(S.mine || []).filter(function (e) { return String(e.id) === String(id); })[0]; }
  function link(e) { return new URL('visit.html#' + e.key, location.href).href; }
  function clientText(e) {
    const D = window.DARAK_TEAM && DARAK_TEAM.me(), me = nm(D && D.name_ar ? { ar: D.name_ar, en: D.name_en } : e.who).split(' ')[0];
    const first = String(e.who_name || '').trim().split(/\s+/)[0];
    const what = { meet: T('مقابلتنا', 'our meeting'), visit: T('معاينة الوحدة', 'the viewing'), call: T('مكالمتنا', 'our call'), video: T('مكالمة الفيديو', 'the video call'), owner: T('مقابلتنا', 'our meeting') }[e.kind] || T('معادنا', 'our appointment');
    return T('أهلاً بحضرتك' + (first ? ' يا ' + first : '') + '، مع حضرتك ' + me + ' من دارك. بأكّد معاد ' + what + ': ' + whenPlain(e) + (e.place ? '، في ' + e.place : '') + '. من هنا تفاصيل المعاد وتأكيد حضرتك: ',
      'Hello' + (first ? ' ' + first : '') + ', this is ' + me + ' from Darak. Confirming ' + what + ': ' + whenPlain(e) + (e.place ? ', at ' + e.place : '') + '. Details and your confirmation are here: ') + link(e);
  }
  function whenPlain(e) { return word(dayOf(e.at), { weekday: 'long', day: 'numeric', month: 'long' }) + (e.timed ? T(' الساعة ', ' at ') + hm(e.at) : ''); }
  function mateText(e) { return T('معاد ليك يا ', 'An appointment for you, ') + nm(e.who).split(' ')[0] + ': ' + e.title + '. ' + whenPlain(e) + (e.place ? T('، في ', ', at ') + e.place : '') + (e.who_name ? T('. العميل: ', '. Client: ') + e.who_name : '') + (e.detail ? '. ' + e.detail : '') + '\n' + new URL('staff.html#calendar', location.href).href; }
  function track(e) {
    const mate = e.who && e.by && e.who.person !== e.by.person;
    const L = [[true, T('اتسجّل', 'Saved') + (e.by ? ' · ' + nm(e.by) : ''), e.created_at]];
    if (mate) L.push([!!e.seen_at, e.seen_at ? nm(e.who) + T(' فتح المعاد', ' opened it') : T('لسه ', 'Not opened yet by ') + nm(e.who) + T(' مفتحش المعاد', ''), e.seen_at]);
    if (e.who_phone && e.kind !== 'office') {
      L.push([!!e.told_at, e.told_at ? T('فتحت رسالة العميل على واتساب', 'WhatsApp message to the client opened') : T('لسه متبعتش للعميل', 'Not sent to the client yet'), e.told_at]);
      L.push([!!e.opened_at, e.opened_at ? T('العميل فتح المعاد', 'The client opened it') : T('العميل لسه مفتحش المعاد', 'The client has not opened it yet'), e.opened_at]);
      L.push([e.answer === 'yes', e.answer === 'yes' ? T('العميل أكّد إنه جاي', 'The client confirmed') : e.answer === 'move' ? T('العميل عايز معاد تاني', 'The client wants another time') + (e.answer_note ? ': ' + e.answer_note : '') : T('العميل لسه مأكّدش', 'The client has not confirmed yet'), e.answer_at, e.answer === 'move']);
    }
    return '<ol class="evtrack">' + L.map(function (x) { return '<li class="' + (x[3] ? 'is-bad' : x[0] ? 'is-ok' : '') + '">' + icon(x[3] ? 'clock' : x[0] ? 'check' : 'clock') + '<span>' + esc(x[1]) + '</span>' + (x[2] ? '<small>' + esc(new Date(x[2]).toLocaleString(loc(), { timeZone: TZ, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })) + '</small>' : '') + '</li>'; }).join('') + '</ol>';
  }
  function detail(e, fresh) {
    const mate = e.who && e.who.person !== S.me, live = e.state === 'planned', past = new Date(e.at) < new Date();
    const row = function (ic, h) { return '<li>' + icon(ic) + '<div>' + h + '</div></li>'; };
    open(headHtml(fresh ? T('المعاد اتسجّل', 'Appointment saved') : kindName(e.kind)) + '<div class="tdlg__b evd" data-ev="' + e.id + '">' +
      '<h3>' + esc(e.title) + '</h3><ul class="evfacts">' + row('calendar', '<b>' + esc(whenLine(e)) + '</b>') +
        (e.who_name || e.who_phone ? row('user', '<b>' + esc(e.who_name || '') + '</b>' + (e.who_phone ? ' <a dir="ltr" href="tel:' + esc(e.who_phone.replace(/[^\d+]/g, '')) + '">' + esc(e.who_phone) + '</a>' : '') + (e.client ? ' <button type="button" class="linkish" data-evclient="' + e.client + '">' + esc(T('افتح كارت العميل', 'Open the client')) + '</button>' : '')) : '') +
        (e.place ? row('pin', esc(e.place)) : '') + (e.unit ? row('key', '<a href="inventory.html#unit=' + esc(e.unit) + '">' + esc(T('وحدة ', 'Unit ') + e.unit) + '</a>') : '') +
        (mate || (e.by && e.by.person !== S.me) ? row('users', esc(T('مسؤول عنه: ', 'For: ') + nm(e.who))) : '') + (e.detail ? row('list', esc(e.detail).replace(/\n/g, '<br>')) : '') + (e.result ? row('checkcircle', esc(e.result)) : '') + '</ul>' + track(e) +
      (live ? '<div class="evacts">' +
        (e.who_phone && e.kind !== 'office' ? '<a class="btn btn--sm btn--wa" target="_blank" rel="noopener" data-evtold="' + e.id + '" href="' + esc(DARAK.waLink(clientText(e), e.who_phone)) + '">' + icon('whatsapp') + '<span>' + esc(e.told_at ? T('ابعته للعميل تاني', 'Send to the client again') : T('ابعته للعميل على واتساب', 'Send to the client on WhatsApp')) + '</span></a>' : '') +
        (mate ? '<a class="btn btn--sm btn--ghost" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(mateText(e)) + '">' + icon('whatsapp') + '<span>' + esc(T('ابعته لـ ', 'Send to ') + nm(e.who).split(' ')[0]) + '</span></a>' : '') +
        (e.kind === 'video' ? '<button type="button" class="btn btn--sm btn--gold" data-evcall="' + e.id + '">' + icon('video') + '<span>' + esc(T('افتح المكالمة', 'Open the call')) + '</span></button>' : '') +
        '<button type="button" class="btn btn--sm btn--ghost" data-evphone="' + e.id + '">' + icon('bell') + '<span>' + esc(T('حطّه على موبايلي بمنبّه', 'Add to my phone with an alarm')) + '</span></button></div>' : '') + '</div>' +
      '<footer class="tdlg__f">' + (live && !fresh ? (past ? '<button type="button" class="btn btn--sm btn--gold" data-evdo="done" data-id="' + e.id + '">' + esc(T('خلص، اكتب حصل إيه', 'It happened: write the result')) + '</button>' : '') +
        '<button type="button" class="btn btn--sm btn--ghost" data-evedit="' + e.id + '">' + esc(T('عدّل', 'Change')) + '</button><button type="button" class="btn btn--sm btn--ghost" data-evdo="cancel" data-id="' + e.id + '">' + esc(T('الغي المعاد', 'Cancel it')) + '</button>' : '<button type="button" class="btn btn--sm btn--gold" data-tclose>' + esc(T('تمام', 'Done')) + '</button>') + '</footer>', e.title, 'evbox');
    if (!mate && !e.seen_at) C.deskEventDo(e.id, 'seen');
    const b = $('.evacts a, .evacts button, .tdlg__f button', box); if (b) b.focus({ preventScroll: true });
  }
  function ask(id, what) {
    const e = find(id); if (!e) return;
    const done = what === 'done';
    open('<form data-evend="' + what + '" data-id="' + id + '">' + headHtml(done ? T('حصل إيه في المعاد؟', 'What happened?') : T('تلغي المعاد؟', 'Cancel this appointment?')) + '<div class="tdlg__b"><p><b>' + esc(e.title) + '</b><br>' + esc(whenLine(e)) + '</p>' +
      '<label class="field"><span>' + esc(done ? T('اكتب النتيجة', 'The result') : T('السبب (اختياري)', 'Why (optional)')) + '</span><textarea class="input" name="note" rows="3" maxlength="2000" placeholder="' + esc(done ? T('عجبته الشقة وعايز يفكّر، هكلّمه الأحد', 'Liked it, wants to think, I will call on Sunday') : '') + '"></textarea></label>' +
      (!done && e.told_at ? '<p class="note note--plain">' + esc(T('العميل اتبعتله المعاد. كلّمه وقوله إنه اتلغى.', 'The client was sent this appointment. Call them and say it is cancelled.')) + '</p>' : '') + '</div>' +
      '<footer class="tdlg__f"><p class="err" data-everr hidden role="alert"></p><button class="btn btn--sm btn--gold" type="submit">' + esc(done ? T('احفظ النتيجة', 'Save the result') : T('أيوه، الغيه', 'Yes, cancel it')) + '</button><button class="btn btn--sm btn--ghost" type="button" data-tclose>' + esc(T('رجوع', 'Back')) + '</button></footer></form>', e.title);
    $('textarea', box).focus();
  }

  /* On the phone, with its own alarm: works when this page is closed. */
  function toPhone(e) {
    const a = new Date(e.at), b = new Date(a.getTime() + e.mins * 6e4), z = function (d) { return d.toISOString().replace(/[-:]|\.\d{3}/g, ''); };
    const about = [e.who_name, e.who_phone, e.detail].filter(Boolean).join('\n');
    if (/Android/i.test(navigator.userAgent)) {
      window.open('https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(e.title) + '&dates=' + z(a) + '/' + z(b) + '&details=' + encodeURIComponent(about) + '&location=' + encodeURIComponent(e.place || ''), '_blank', 'noopener');
      return;
    }
    const x = function (s) { return String(s || '').replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n'); };
    const txt = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Darak//Team//AR', 'BEGIN:VEVENT', 'UID:darak-' + e.id + '@darakmadinaty.com', 'DTSTAMP:' + z(new Date()), 'DTSTART:' + z(a), 'DTEND:' + z(b), 'SUMMARY:' + x(e.title),
      'LOCATION:' + x(e.place), 'DESCRIPTION:' + x(about), 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + x(e.title), 'TRIGGER:-PT1H', 'END:VALARM', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + x(e.title), 'TRIGGER:-PT15M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    const l = document.createElement('a'); l.href = URL.createObjectURL(new Blob([txt], { type: 'text/calendar;charset=utf-8' })); l.download = 'darak-' + dayOf(e.at) + '.ics';
    document.body.appendChild(l); l.click(); l.remove(); setTimeout(function () { URL.revokeObjectURL(l.href); }, 4000);
    DARAK.toast(T('افتح الملف اللي نزل، والموبايل هينبّهك قبلها بساعة.', 'Open the file that was saved; your phone will remind you an hour before.'));
  }

  /* ------------------------------------------------------------------ home */
  function home(list) {
    if (list) S.mine = list;
    const host = $('#home-events');
    if (!host) return;
    const t = today(), L = S.mine.filter(function (e) { return e.state === 'planned' && dayOf(e.at) <= add(t, 1); });
    host.innerHTML = '<section class="panel hev"><header class="panel__h"><h2>' + esc(T('مواعيدي النهارده وبكرة', 'My appointments today and tomorrow')) + '</h2><b class="cnt">' + L.length + '</b><button type="button" class="ibtn" data-cnew="">' + icon('plus') + '<span>' + esc(T('معاد جديد', 'New')) + '</span></button></header>' +
      (L.length ? '<ul>' + L.map(function (e) {
        const late = new Date(e.at).getTime() + e.mins * 6e4 < Date.now();
        return '<li><button type="button" data-cal="event" data-id="' + e.id + '"><time>' + esc((dayOf(e.at) === t ? T('النهارده', 'Today') : dayOf(e.at) < t ? word(dayOf(e.at), { weekday: 'long' }) : T('بكرة', 'Tomorrow')) + (e.timed ? ' ' + hm(e.at) : '')) + '</time><b>' + esc(e.title) + '</b><small>' + esc([e.who_name, e.place].filter(Boolean).join(' · ')) + '</small>' +
          (late ? '<em>' + esc(T('اكتب حصل إيه', 'Write what happened')) + '</em>' : e.answer === 'yes' ? '<span class="ok">' + esc(T('العميل أكّد', 'Confirmed')) + '</span>' : e.answer === 'move' ? '<em>' + esc(T('عايز معاد تاني', 'Wants another time')) + '</em>' : '') + '</button></li>';
      }).join('') + '</ul>' : '<p class="wsempty">' + icon('calendar') + esc(T('مفيش مواعيد. دوس «معاد جديد» واكتب أول واحد.', 'Nothing yet. Press "New" to write the first one.')) + '</p>') + '</section>';
    DARAK.hydrateIcons(host);
  }

  function show(id) {
    const e = find(id);
    if (e) { detail(e); return; }
    load().then(function () { const x = find(id); if (x) detail(x); else DARAK.toast(why({ why: 'nosuch' })); });
  }

  /* ---------------------------------------------------------------- wiring */
  function wire() {
    document.addEventListener('click', function (ev) {
      const t = ev.target; let b;
      if (!t.closest) return;
      if (t === box) { const f = $('[data-evform]', box); if (!f || !f.dataset.dirty) close(); return; }
      if (t.closest('[data-tclose]')) { close(); return; }
      if (t.closest('[data-cbell]')) { Notification.requestPermission().then(function (x) { DARAK.toast(x === 'granted' ? T('التنبيه اشتغل', 'Reminders are on') : T('المتصفح منع التنبيه. تقدر تسمح بيه من القفل جنب العنوان.', 'The browser blocked it. Allow it from the lock beside the address.')); draw(); }); return; }
      if ((b = t.closest('[data-cnew]'))) { form({ day: b.dataset.cnew }); return; }
      if ((b = t.closest('[data-cshift]'))) { const n = Number(b.dataset.cshift); S.shift = n ? S.shift + n : 0; S.rows = null; draw(); load(); return; }
      if ((b = t.closest('[data-cview]'))) { S.view = b.dataset.cview; S.shift = 0; S.rows = null; try { localStorage.setItem('darak.cal.view', S.view); } catch (e) { } draw(); load(); return; }
      if ((b = t.closest('[data-cscope]'))) { S.scope = b.dataset.cscope; draw(); return; }
      if ((b = t.closest('[data-mday]'))) { dayBox(b.dataset.mday); return; }
      if ((b = t.closest('[data-cal]'))) {
        if (b.dataset.cal === 'event') { show(b.dataset.id); return; }
        close();
        if (b.dataset.cal === 'job') { DARAK_TEAM.go('jobs'); DARAK_JOBS.show(b.dataset.id); } else DARAK_CRM.open(b.dataset.id);
        return;
      }
      /* the empty part of a day is the biggest button on the page */
      if ((b = t.closest('[data-cday]')) && b.classList.contains('is-open')) { form({ day: b.dataset.cday }); return; }
      if ((b = t.closest('[data-evpick]'))) {
        const f = b.closest('form'), r = DARAK_CRM._s.rows.filter(function (x) { return String(x.id) === b.dataset.evpick; })[0];
        f.elements.name.value = r.name || ''; f.elements.phone.value = r.phone || ''; f.elements.client.value = r.id; if (!f.elements.unit.value && r.property_code) f.elements.unit.value = r.property_code;
        $('.evsug', f).hidden = true; return;
      }
      if (t.closest('[data-evforce]')) { save(t.closest('form'), true); return; }
      if ((b = t.closest('[data-evedit]'))) { form({ ev: find(b.dataset.evedit) }); return; }
      if ((b = t.closest('[data-evdo]'))) { ask(b.dataset.id, b.dataset.evdo); return; }
      if ((b = t.closest('[data-evclient]'))) { const id = b.dataset.evclient; close(); if (window.DARAK_CRM) { DARAK_TEAM.go('clients'); DARAK_CRM.open(id); } else location.href = 'staff.html#lead=' + id; return; }
      if ((b = t.closest('[data-evphone]'))) { toPhone(find(b.dataset.evphone)); return; }
      if ((b = t.closest('[data-evtold]'))) { const id = b.dataset.evtold; C.deskEventDo(id, 'told').then(function () { load().then(function () { const e = find(id); if (e && box && $('[data-ev="' + id + '"]', box)) { e.told_at = e.told_at || new Date().toISOString(); detail(e); } }); }); return; }
      if ((b = t.closest('[data-evcall]'))) { b.disabled = true; C.deskCallOpen(true, null, Number(b.dataset.evcall)).then(function (r) { if (r && r.ok) location.href = 'call.html#c=' + r.id; else { b.disabled = false; DARAK.toast(why(r)); } }); }
    });
    document.addEventListener('change', function (ev) { const f = ev.target.closest && ev.target.closest('[data-evform]'); if (f && ev.target.name === 'kind') kindChanged(f); });
    document.addEventListener('input', function (ev) {
      const f = ev.target.closest && ev.target.closest('[data-evform]'); if (!f) return;
      if (ev.target.name === 'name') { f.elements.client.value = ''; suggest(f); }
      if (ev.target.name === 'phone') f.elements.client.value = '';
    });
    document.addEventListener('submit', function (ev) {
      const f = ev.target;
      if (f.matches('[data-evform]')) { ev.preventDefault(); save(f, false); return; }
      if (!f.matches('[data-evend]')) return;
      ev.preventDefault();
      const err = $('[data-everr]', f), go = $('[type=submit]', f); go.disabled = true;
      C.deskEventDo(Number(f.dataset.id), f.dataset.evend, f.elements.note.value).then(function (r) {
        go.disabled = false;
        if (!r || !r.ok) { err.textContent = why(r); err.hidden = false; return; }
        close(); DARAK.toast(f.dataset.evend === 'done' ? T('اتسجّلت النتيجة', 'Result saved') : T('المعاد اتلغى', 'Cancelled')); load();
        if (window.DARAK_TEAM) DARAK_TEAM.pulse(); if (window.DARAK_CRM) DARAK_CRM.reload(true);
      });
    });
    document.addEventListener('keydown', function (ev) {
      if (!box) return;
      if (ev.key === 'Escape') { ev.stopPropagation(); const f = $('[data-evform]', box); if (!f || !f.dataset.dirty) close(); return; }
      if (ev.key !== 'Tab') return;
      const f = $$('a[href], button, input:not([type=hidden]), select, textarea', box).filter(function (x) { return !x.disabled && x.offsetParent; }), a = f[0], z = f[f.length - 1];
      if (ev.shiftKey && document.activeElement === a) { ev.preventDefault(); z.focus(); } else if (!ev.shiftKey && document.activeElement === z) { ev.preventDefault(); a.focus(); }
    }, true);
    document.addEventListener('darak:lang', function () { close(); draw(); home(); });
  }
  try { if (localStorage.getItem('darak.cal.view') === 'month') S.view = 'month'; } catch (e) { }
  wire();
  if (window.DARAK_TEAM && DARAK_TEAM.on) DARAK_TEAM.onShow('calendar', function () { draw(); load(); });

  return { draw: draw, load: load, form: form, show: show, home: home, close: close, dialog: open, head: headHtml, _s: S };
})();
