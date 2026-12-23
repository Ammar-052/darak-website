/* =============================================================================
   visit.js -- THE CLIENT'S SIDE OF AN APPOINTMENT (supabase/0017)

   Opened from the link the consultant sends on WhatsApp. It shows when,
   where and with whom, and two answers: "I am coming" and "I need another
   time". What the client presses is what the team sees; nobody at Darak can
   press it for them. The team's own notes are never sent to this page.
   ========================================================================== */
(function () {
  'use strict';
  const C = window.DARAK_CLOUD, host = document.getElementById('visit');
  if (!host) return;
  const TZ = 'Africa/Cairo', CFG = window.DARAK_CONFIG || {};
  const $ = function (s) { return host.querySelector(s); };
  function ar() { return I18N.lang === 'ar'; }
  function T(a, e) { return ar() ? a : e; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function nm(p) { return p ? T(p.ar || p.en, p.en || p.ar) || '' : ''; }
  const m = /^#([0-9a-f-]{36})$/.exec(location.hash), KEY = m ? m[1] : null;
  const S = { d: null, moving: false, err: '', busy: false };
  const KIND = { meet: ['معاد مقابلتنا', 'Our meeting'], visit: ['معاد المعاينة', 'Your viewing'], call: ['معاد مكالمتنا', 'Our phone call'], video: ['معاد مكالمة الفيديو', 'Our video call'], owner: ['معاد مقابلتنا', 'Our meeting'] };

  function when(o) { return new Date(S.d.at).toLocaleString(ar() ? 'ar-EG-u-nu-latn' : 'en-GB', Object.assign({ timeZone: TZ }, o)); }
  function wa(text) { const n = String((CFG.contact || {}).whatsapp || '').replace(/\D/g, ''); return 'https://wa.me/' + n + '?text=' + encodeURIComponent(text); }
  function tel() { return String((CFG.contact || {}).phone_primary || '').replace(/[^\d+]/g, ''); }

  function draw() {
    const d = S.d;
    if (!d || !d.ok) {
      host.innerHTML = d ? '<h1>' + esc(d.why === 'offline' ? T('لا يوجد اتصال بالإنترنت', 'No connection') : T('هذا المعاد غير متاح', 'This appointment is not available')) + '</h1><p>' + esc(d.why === 'offline' ? T('حدّث الصفحة عند رجوع الاتصال.', 'Refresh the page when you are back online.') : T('ربما مرّ وقته أو تم إلغاؤه. تواصل معنا لتحديد معاد جديد.', 'It may have passed or been cancelled. Contact us to set a new one.')) + '</p>' + contact() : '';
      return;
    }
    const off = d.state === 'cancelled', done = d.state === 'done', past = new Date(d.at).getTime() + d.mins * 6e4 < Date.now();
    const head = off ? T('تم إلغاء هذا المعاد', 'This appointment was cancelled') : done || past ? T('هذا المعاد انتهى', 'This appointment is over') : T(KIND[d.kind] ? KIND[d.kind][0] : 'معادنا', KIND[d.kind] ? KIND[d.kind][1] : 'Our appointment');
    host.innerHTML = '<h1>' + (d.name && !off ? esc(T('أهلاً ' + d.name, 'Hello ' + d.name)) + '<br>' : '') + esc(head) + '</h1>' +
      '<div class="vs__when"><b>' + esc(when({ weekday: 'long', day: 'numeric', month: 'long' })) + '</b>' + (d.timed ? '<span>' + esc(T('الساعة ', 'at ') + when({ hour: 'numeric', minute: '2-digit' }) + T(' بتوقيت القاهرة', ' Cairo time')) + '</span>' : '') +
        '<span>' + esc(T('مع: ', 'With: ') + nm(d.who)) + '</span>' + (d.place ? '<span>' + esc(T('المكان: ', 'Where: ') + d.place) + '</span>' : '') +
        (d.unit ? '<a href="property.html?code=' + encodeURIComponent(d.unit) + '">' + esc(T('شاهد الوحدة رقم ', 'See unit ') + d.unit) + '</a>' : '') + '</div>' +
      (off || done || past ? contact() : body(d));
  }
  function body(d) {
    if (S.moving) return '<form data-move><label class="field"><span>' + esc(T('ما الوقت الأنسب لحضرتك؟', 'What time suits you better?')) + '</span><textarea class="input" name="note" rows="2" maxlength="300" placeholder="' + esc(T('مثلاً: بعد المغرب، أو يوم الجمعة', 'For example: after sunset, or on Friday')) + '"></textarea></label><p class="err" ' + (S.err ? '' : 'hidden') + '>' + esc(S.err) + '</p><div class="vs__acts"><button class="btn btn--gold" type="submit">' + esc(T('أرسل', 'Send')) + '</button><button class="btn btn--ghost" type="button" data-v="back">' + esc(T('رجوع', 'Back')) + '</button></div></form>';
    const said = d.answer === 'yes' ? T('شكراً لحضرتك، تم تأكيد الحضور. في انتظارك.', 'Thank you, you are confirmed. We look forward to seeing you.') : d.answer === 'move' ? T('وصل طلبك بتغيير المعاد. سيتواصل معك مستشارك قريباً.', 'Your request for another time has reached us. Your consultant will contact you soon.') : '';
    return (d.kind === 'video' ? (d.call ? '<a class="btn btn--gold btn--lg" href="join.html#' + esc(d.call) + '">' + esc(T('ادخل مكالمة الفيديو الآن', 'Join the video call now')) + '</a>' : '<p>' + esc(T('زر الدخول إلى المكالمة سيظهر هنا وقت المعاد. اترك الصفحة مفتوحة أو ارجع إليها من نفس الرابط.', 'The button to join appears here at the time of the call. Leave this page open, or come back with the same link.')) + '</p>') : '') +
      (said ? '<p class="note note--plain" role="status">' + esc(said) + '</p>' : '') + (S.err ? '<p class="err" role="alert">' + esc(S.err) + '</p>' : '') +
      '<div class="vs__acts">' + (d.answer === 'yes' ? '' : '<button class="btn ' + (d.call ? 'btn--ghost' : 'btn--gold') + '" type="button" data-v="yes">' + esc(T('نعم، سأحضر', 'Yes, I will be there')) + '</button>') +
        '<button class="btn btn--ghost" type="button" data-v="move">' + esc(T('أحتاج معاداً آخر', 'I need another time')) + '</button></div>' +
      '<div class="vs__more"><button class="linkish" type="button" data-v="cal">' + esc(T('أضفه إلى تقويم الموبايل مع تنبيه', 'Add to my phone calendar with a reminder')) + '</button></div>' + contact();
  }
  function contact() { return '<div class="vs__more"><a class="linkish" href="' + esc(wa(T('أهلاً دارك، بخصوص المعاد…', 'Hello Darak, about my appointment…'))) + '" target="_blank" rel="noopener">' + esc(T('تواصل على واتساب', 'WhatsApp us')) + '</a><a class="linkish" href="tel:' + esc(tel()) + '">' + esc(T('اتصل بنا', 'Call us')) + '</a></div>'; }

  function load(quiet) {
    if (!KEY) { S.d = { ok: false, why: 'nosuch' }; draw(); return; }
    C.eventOpen(KEY).then(function (r) {
      if (quiet && (!r || !r.ok)) return;
      const was = JSON.stringify(S.d); S.d = r || { ok: false, why: 'offline' };
      if (!quiet || (!S.moving && JSON.stringify(S.d) !== was)) draw();
    });
  }
  function answer(what, note) {
    if (S.busy) return; S.busy = true; S.err = '';
    C.eventAnswer(KEY, what, note).then(function (r) {
      S.busy = false;
      if (!r || !r.ok) { S.err = r && r.why === 'closed' ? T('هذا المعاد لم يعد متاحاً. تواصل معنا.', 'This appointment is no longer open. Please contact us.') : r && r.why === 'wait' ? T('لحظة واحدة ثم حاول مرة أخرى.', 'One moment, then try again.') : T('لم يتم الإرسال. حاول مرة أخرى.', 'It was not sent. Please try again.'); draw(); return; }
      S.d.answer = what; S.moving = false; draw();
    });
  }
  function toCal() {
    const d = S.d, a = new Date(d.at), b = new Date(a.getTime() + d.mins * 6e4), z = function (x) { return x.toISOString().replace(/[-:]|\.\d{3}/g, ''); };
    const title = T('معاد مع دارك', 'Appointment with Darak') + (nm(d.who) ? T('، ', ', ') + nm(d.who) : '');
    if (/Android/i.test(navigator.userAgent)) { window.open('https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(title) + '&dates=' + z(a) + '/' + z(b) + '&location=' + encodeURIComponent(d.place || ''), '_blank', 'noopener'); return; }
    const x = function (s) { return String(s || '').replace(/([\\;,])/g, '\\$1'); };
    const l = document.createElement('a');
    l.href = URL.createObjectURL(new Blob([['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Darak//Client//AR', 'BEGIN:VEVENT', 'UID:' + KEY + '@darakmadinaty.com', 'DTSTAMP:' + z(new Date()), 'DTSTART:' + z(a), 'DTEND:' + z(b), 'SUMMARY:' + x(title), 'LOCATION:' + x(d.place), 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + x(title), 'TRIGGER:-PT1H', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n')], { type: 'text/calendar;charset=utf-8' }));
    l.download = 'darak.ics'; document.body.appendChild(l); l.click(); l.remove();
  }

  host.addEventListener('click', function (e) {
    const b = e.target.closest('[data-v]'); if (!b) return;
    if (b.dataset.v === 'yes') answer('yes');
    if (b.dataset.v === 'move') { S.moving = true; S.err = ''; draw(); $('textarea').focus(); }
    if (b.dataset.v === 'back') { S.moving = false; S.err = ''; draw(); }
    if (b.dataset.v === 'cal') toCal();
  });
  host.addEventListener('submit', function (e) { e.preventDefault(); answer('move', e.target.elements.note.value); });
  document.addEventListener('darak:lang', draw);
  I18N.init();
  load();
  setInterval(function () { if (!document.hidden && S.d && S.d.ok && S.d.kind === 'video' && !S.d.call) load(true); }, 20000);
})();
