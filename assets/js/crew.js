/* =============================================================================
   crew.js -- THE TEAM PAGE, TWICE (supabase/0017)

   Ammar: "عايز نسختين من الصفحة دي. نسخة اللي هو ما اقدرش ان انا اغير حاجة،
   ونسخة تانية اللي هو بتاع المالك."

   The team sees who is responsible for what and who has the site open. The
   owner sees the same people with the hours, what each one holds, and the
   buttons: change what somebody does, add a person, remove a person.

   Which one is drawn is not decided here. desk_team() sends an agent the
   names and nothing else, and refuses every one of the owner's buttons.
   ========================================================================== */
window.DARAK_CREW = (function () {
  'use strict';
  const C = window.DARAK_CLOUD;
  const $ = function (s, r) { return (r || document).querySelector(s); };
  function ar() { return !!(window.I18N && I18N.lang === 'ar'); }
  function T(a, e) { return ar() ? a : e; }
  function esc(s) { return DARAK.esc(s == null ? '' : String(s)); }
  function icon(n) { return DARAK.icon(n); }
  function nm(p) { return p ? T(p.ar || p.en, p.en || p.ar) || '' : ''; }
  function loc() { return ar() ? 'ar-EG-u-nu-latn' : 'en-GB'; }
  function hm(t) { return t ? new Date(t).toLocaleTimeString(loc(), { timeZone: 'Africa/Cairo', hour: 'numeric', minute: '2-digit' }) : ''; }
  function dayWord(d) { return new Date(d + 'T12:00:00Z').toLocaleDateString(loc(), { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'short' }); }
  function J() { return window.DARAK_JOBS; }
  function does(m) { return m ? J().main(m) : ''; }

  const S = { d: null, err: null, open: null };
  const ROLE = { owner: ['صاحب المكتب', 'Owner'], manager: ['مدير', 'Manager'], lead: ['قائد فريق', 'Team lead'], agent: ['مستشار', 'Consultant'] };
  const WHY = {
    norules: ['ده لصاحب المكتب بس.', 'Only the owner can do this.'], noname: ['اكتب الاسم كامل.', 'Write the full name.'],
    samename: ['فيه حد بنفس الاسم. ضيف اسم الأب أو العيلة.', 'Somebody already has this name. Add a family name.'],
    nomain: ['اختار مسؤول عن إيه.', 'Choose what they are responsible for.'], notyourself: ['مينفعش تعمل كده لنفسك.', 'You cannot do that to yourself.'],
    nobody: ['مش لاقي الاسم ده. حدّث الصفحة.', 'That person was not found. Refresh the page.'], gone: ['الجلسة قفلت. سجّل دخول تاني.', 'Your session closed. Sign in again.'],
    offline: ['مفيش نت. جرّب تاني.', 'No connection. Try again.']
  };
  function why(r) { const w = WHY[r && r.why] || ['محصلش. جرّب تاني.', 'That did not go through. Try again.']; return T(w[0], w[1]); }

  function load() {
    if (!C || !C.atDesk || !C.atDesk()) return Promise.resolve();
    return C.deskTeam().then(function (r) { if (r && r.ok) { S.d = r; S.err = null; } else S.err = r || { why: 'offline' }; draw(); });
  }

  /* --------------------------------------------------------------- drawing */
  function face(p) { return '<span class="face">' + esc(nm(p).trim().charAt(0)) + '</span>'; }
  function also(p) { return (p.also || []).length ? '<small>' + esc(T('وبيساعد في: ', 'Also helps with: ') + p.also.map(does).join(T('، ', ', '))) + '</small>' : ''; }
  function here(p) { return '<span class="crw__in' + (p.here ? ' is-in' : '') + '">' + esc(p.here ? T('موجود دلوقتي', 'Here now') : T('مش موجود', 'Not here')) + '</span>'; }

  function draw() {
    const host = $('#team-people'), D = S.d;
    if (!host) return;
    if (!D) { host.innerHTML = S.err ? '<p class="wsempty">' + esc(why(S.err)) + '</p>' : '<div class="skel"><span></span><span></span><span></span></div>'; return; }
    const inn = D.rows.filter(function (p) { return p.here; }).length;
    const head = '<b>' + D.rows.length + '</b> ' + esc(T('في الفريق، ', 'on the team, ')) + '<b>' + inn + '</b> ' + esc(T('موجودين دلوقتي', 'here now'));
    host.innerHTML = D.owner ? owner(D, head) : team(D, head);
    DARAK.hydrateIcons(host);
  }

  function team(D, head) {
    return '<p class="lede">' + esc(T('مين مسؤول عن إيه، ومين موجود. الصفحة دي للمعرفة بس، وأي تغيير من عند صاحب المكتب.', 'Who is responsible for what, and who is here. This page is for information only; changes come from the owner.')) + '</p>' +
      '<p class="crw__sum">' + head + '</p><ul class="crw">' + D.rows.map(function (p) {
        return '<li class="crw__p' + (p.person === D.me ? ' is-me' : '') + '"><div class="crw__top">' + face(p) + '<b>' + esc(nm(p)) + (p.person === D.me ? ' <small>' + esc(T('(إنت)', '(you)')) + '</small>' : '') + '</b>' + here(p) + '</div>' +
          '<p class="crw__job">' + (p.main ? icon(J().mainIcon(p.main)) + '<span>' + esc(does(p.main)) + '</span>' : '<span class="u-muted">' + esc(p.role === 'owner' ? T('صاحب المكتب', 'Owner') : T('لسه مش محدد', 'Not set yet')) + '</span>') + '</p>' + also(p) + '</li>';
      }).join('') + '</ul><p class="u-small u-muted">' + esc(T('«موجود دلوقتي» معناها إن نسخة الفريق مفتوحة قدامه في آخر ربع ساعة.', '"Here now" means they had the team version open in the last quarter of an hour.')) + '</p>';
  }

  function hours(p) {
    if (p.person === S.d.me) return '';
    if (!p.from) return '<span class="crw__h is-no">' + esc(T('مفيش دخول النهارده', 'Has not come in today')) + '</span>';
    return '<span class="crw__h">' + icon('clock') + esc(T('من ', 'From ') + hm(p.from)) + ' ' + (p.here ? '<em>' + esc(T('ولسه موجود', 'and still here')) + '</em>' : esc(T('لـ ', 'to ') + hm(p.to || p.from))) + '</span>';
  }
  function owner(D, head) {
    const asks = D.rows.filter(function (p) { return p.ask; });
    return '<p class="lede">' + esc(T('نسختك إنت: مين حاضر من الساعة كام لكام، ومين مسؤول عن إيه، وتغيّر وتضيف وتشيل. الفريق شايف الأسامي والمسؤوليات بس.', 'Your version: who is here from when to when, who is responsible for what, and the buttons to change, add and remove. The team sees only names and responsibilities.')) + '</p>' +
      '<div class="ws-bar"><button type="button" class="btn btn--sm btn--gold" data-cwadd>' + icon('plus') + '<span>' + esc(T('ضيف حد للفريق', 'Add a person')) + '</span></button><p class="crw__sum">' + head + '</p></div>' +
      (asks.length ? '<section class="panel crw__asks"><header class="panel__h"><h2>' + esc(T('مستنيين تأكيدك', 'Waiting for your yes')) + '</h2><b class="cnt">' + asks.length + '</b></header><p class="panel__note">' + esc(T('كل واحد كتب شغله إيه. مش هيبدأ غير لما تأكّد.', 'Each wrote what they do. They do not start until you confirm.')) + '</p><ul>' + asks.map(function (p) {
        return '<li>' + face(p) + '<div><b>' + esc(nm(p)) + '</b><span>' + esc(does(p.ask) + ((p.ask_also || []).length ? T('، وكمان ', ', and also ') + p.ask_also.map(does).join(T('، ', ', ')) : '')) + '</span></div><button type="button" class="ibtn ibtn--go" data-cwyes="' + esc(p.person) + '">' + esc(T('أكّد', 'Confirm')) + '</button><button type="button" class="ibtn" data-cwedit="' + esc(p.person) + '">' + esc(T('اختار حاجة تانية', 'Choose something else')) + '</button></li>';
      }).join('') + '</ul></section>' : '') +
      '<ul class="crw crw--own">' + D.rows.map(function (p) {
        const self = p.person === D.me, on = S.open === p.person;
        return '<li class="crw__p' + (self ? ' is-me' : '') + '"><div class="crw__top">' + face(p) + '<b>' + esc(nm(p)) + '<small>' + esc(ROLE[p.role] ? T(ROLE[p.role][0], ROLE[p.role][1]) : '') + '</small></b>' + here(p) + '</div>' + hours(p) +
          '<label class="crw__sel"><span>' + esc(T('مسؤول عن', 'Responsible for')) + '</span><select class="input input--sm" data-cwmain="' + esc(p.person) + '">' + (p.main ? '' : '<option value="">' + esc(T('لسه مش محدد', 'Not set yet')) + '</option>') +
            J().mains.map(function (k) { return '<option value="' + k + '"' + (p.main === k ? ' selected' : '') + '>' + esc(does(k)) + '</option>'; }).join('') + '</select></label>' + also(p) + (p.note ? '<small>' + esc(T('كتب: ', 'Wrote: ') + p.note) + '</small>' : '') +
          '<p class="crw__n"><span><b>' + p.clients + '</b> ' + esc(T('عميل', 'clients')) + '</span><span><b>' + p.units + '</b> ' + esc(T('إعلان', 'adverts')) + '</span><span><b>' + p.holds + '</b> ' + esc(T('مهمة', 'tasks')) + '</span><span><b>' + p.done + '</b> ' + esc(T('خلص النهارده', 'done today')) + '</span>' + (p.late ? '<span class="bad"><b>' + p.late + '</b> ' + esc(T('متأخر', 'late')) + '</span>' : '') + '</p>' +
          '<div class="acts">' + (self ? '' : '<button type="button" class="ibtn" data-cwdays="' + esc(p.person) + '" aria-expanded="' + on + '">' + esc(T('الحضور', 'Hours')) + '</button>') + '<button type="button" class="ibtn" data-cwedit="' + esc(p.person) + '">' + esc(T('عدّل', 'Edit')) + '</button>' +
            (self ? '' : '<button type="button" class="ibtn ibtn--bad" data-cwout="' + esc(p.person) + '">' + esc(T('شيل من الفريق', 'Remove')) + '</button>') + '</div>' +
          (on ? '<table class="crw__days"><thead><tr><th>' + [T('اليوم', 'Day'), T('من', 'From'), T('لـ', 'To'), T('خلّص', 'Done')].map(esc).join('</th><th>') + '</th></tr></thead><tbody>' + (p.days.length ? p.days.map(function (d) { return '<tr><td>' + esc(dayWord(d.day)) + '</td><td>' + esc(hm(d.from)) + '</td><td>' + esc(hm(d.to) || '–') + '</td><td>' + (d.done || 0) + '</td></tr>'; }).join('') : '<tr><td colspan="4">' + esc(T('مفيش دخول لحد دلوقتي.', 'Has not come in yet.')) + '</td></tr>') + '</tbody></table>' : '') + '</li>';
      }).join('') + '</ul>' +
      '<p class="u-small u-muted">' + esc(T('الساعات من أول ما نسخة الفريق اتفتحت عنده لآخر مرة كان قدامها. لو شغال بره من غير ما يفتحها، مش هيظهر.', 'The hours run from the first time they opened the team version to the last time they were on it. Work done outside without opening it does not show.')) + '</p>' +
      (D.left && D.left.length ? '<section class="panel crw__left"><header class="panel__h"><h2>' + esc(T('مشيوا من الفريق', 'Left the team')) + '</h2><b class="cnt">' + D.left.length + '</b></header><ul>' + D.left.map(function (p) {
        return '<li>' + face(p) + '<div><b>' + esc(nm(p)) + '</b><span>' + esc(p.on ? T('من ', 'since ') + dayWord(p.on) : '') + '</span></div><button type="button" class="ibtn" data-cwback="' + esc(p.person) + '">' + esc(T('رجوع للفريق', 'Bring back')) + '</button></li>';
      }).join('') + '</ul></section>' : '');
  }

  /* --------------------------------------------------------------- dialogs */
  function person(id) { return S.d.rows.filter(function (p) { return p.person === id; })[0]; }
  function editor(id) {
    const p = id ? person(id) : null, self = p && p.person === S.d.me, M = p ? p.main || p.ask : '', A = p ? (p.main ? p.also : p.ask_also) || [] : [];
    const f = function (l, inner, small) { return '<label class="field"><span>' + esc(l) + '</span>' + inner + (small ? '<small class="u-small u-muted">' + esc(small) + '</small>' : '') + '</label>'; };
    const box = DARAK_CAL.dialog('<form data-cwform="' + esc(id || '') + '" novalidate>' + DARAK_CAL.head(p ? nm(p) : T('ضيف حد للفريق', 'Add a person')) + '<div class="tdlg__b">' +
      '<div class="tdlg__g tdlg__g--2">' + f(T('الاسم بالعربي', 'Name in Arabic'), '<input class="input" name="ar" maxlength="80" autocomplete="off" value="' + esc(p ? p.ar : '') + '">') +
        f(T('الاسم بالإنجليزي', 'Name in English'), '<input class="input" name="en" maxlength="80" dir="ltr" autocomplete="off" value="' + esc(p ? p.en : '') + '">', p ? '' : T('زي ما بيتكتب في الإعلانات', 'As written on the adverts')) + '</div>' +
      f(T('مسؤول عن', 'Responsible for'), '<select class="input" name="main"><option value="">' + esc(T('اختار', 'Choose')) + '</option>' + J().mains.map(function (k) { return '<option value="' + k + '"' + (M === k ? ' selected' : '') + '>' + esc(does(k)) + '</option>'; }).join('') + '</select>', T('بيحدد المهام اللي بتظهر له.', 'Decides which tasks they are shown.')) +
      '<fieldset class="chips2 crw__also"><legend>' + esc(T('بيساعد في إيه كمان؟ (اختياري)', 'Also helps with (optional)')) + '</legend>' + J().mains.map(function (k) { return '<label class="chip2"><input type="checkbox" name="also" value="' + k + '"' + (A.indexOf(k) >= 0 ? ' checked' : '') + '> ' + esc(does(k)) + '</label>'; }).join('') + '</fieldset>' +
      (self ? '' : f(T('المستوى', 'Level'), '<select class="input" name="role">' + ['agent', 'lead', 'manager'].map(function (r) { return '<option value="' + r + '"' + ((p ? p.role : 'agent') === r ? ' selected' : '') + '>' + esc(T(ROLE[r][0], ROLE[r][1])) + '</option>'; }).join('') + '</select>', T('مستشار: شغله هو بس. قائد فريق ومدير: بيشوفوا شغل الكل، وبيتطلب منهم باسورد المشرف. محدش فيهم بيدخل صفحة المالك.', 'Consultant: their own work. Team lead and manager: see everybody\'s work and need the supervisor password. None of them can open the owner\'s page.'))) +
      (p ? '' : '<p class="note note--plain">' + esc(T('بعد الحفظ اسمه هيظهر في قايمة «إنت مين؟». ابعتله لينك نسخة الفريق وباسورد الموقع، ويختار اسمه ويدخل.', 'After saving, the name appears in the sign-in list. Send them the team link and the site password; they pick their name and sign in.')) + '</p>') +
      '</div><footer class="tdlg__f"><p class="err" data-cwerr hidden role="alert"></p><button class="btn btn--sm btn--gold" type="submit">' + esc(p ? T('احفظ', 'Save') : T('ضيفه', 'Add')) + '</button><button class="btn btn--sm btn--ghost" type="button" data-tclose>' + esc(T('إلغاء', 'Cancel')) + '</button></footer></form>', p ? nm(p) : T('ضيف حد للفريق', 'Add a person'));
    $(p ? '[name=main]' : '[name=ar]', box).focus();
  }
  function leaver(id) {
    const p = person(id); if (!p) return;
    const has = [[p.clients, T('عميل', 'clients')], [p.holds, T('مهمة', 'tasks')], [p.units, T('إعلان', 'adverts')]].filter(function (x) { return x[0]; }).map(function (x) { return x[0] + ' ' + x[1]; });
    const box = DARAK_CAL.dialog('<form data-cwleave="' + esc(id) + '">' + DARAK_CAL.head(T('تشيل ', 'Remove ') + nm(p) + T(' من الفريق؟', ' from the team?')) + '<div class="tdlg__b">' +
      '<p>' + esc(T('الدخول هيتقفل حالاً على كل الأجهزة. كل اللي عمله هيفضل في السجل، وتقدر ترجّعه في أي وقت.', 'They will not be able to sign in, and the session they have open closes now. Everything they did stays in the record, and you can bring them back at any time.')) + '</p>' +
      '<label class="field"><span>' + esc((has.length ? T('معاه ', 'They hold ') + has.join(T('، ', ', ')) + '. ' : '') + T('مين يستلم مكانه؟', 'Who takes over?')) + '</span><select class="input" name="to"><option value="">' + esc(T('محدش دلوقتي', 'Nobody for now')) + '</option>' + S.d.rows.filter(function (x) { return x.person !== id; }).map(function (x) { return '<option value="' + esc(x.person) + '">' + esc(nm(x) + (x.main ? ' (' + does(x.main) + ')' : '')) + '</option>'; }).join('') + '</select><small class="u-small u-muted">' + esc(T('لو اخترت اسم، كل حاجة بتتنقل له. لو «محدش»: العملاء والمهام بيرجعوا متاحين للفريق، المواعيد بتيجي لك، والإعلانات بتفضل باسمه.', 'If you choose a name, everything moves to them. If nobody: clients and tasks go back to the team, appointments come to you, and the adverts keep their name.')) + '</small></label>' +
      '<p class="note note--bad">' + esc(T('مهم: باسورد الموقع واحد للكل، واللي مشي لسه عارفه. غيّره من صفحة المالك، تبويب «الباسوردات».', 'Important: the site password is shared and they know it. After removing them, change it on the owner\'s page, under Passwords.')) + '</p>' +
      '</div><footer class="tdlg__f"><p class="err" data-cwerr hidden role="alert"></p><button class="btn btn--sm btn--bad" type="submit">' + esc(T('أيوه، شيل', 'Yes, remove')) + '</button><button class="btn btn--sm btn--ghost" type="button" data-tclose>' + esc(T('لأ، رجوع', 'No, keep')) + '</button></footer></form>', nm(p));
    $('select', box).focus();
  }

  /* After any change: this page, the tasks, and the sign-in list. */
  function after(msg) {
    DARAK.toast(msg);
    if (window.DARAK_PEOPLE && DARAK_PEOPLE.refresh) DARAK_PEOPLE.refresh();
    if (J()) J().load();
    if (window.DARAK_TEAM) DARAK_TEAM.pulse();
    return load();
  }

  function wire() {
    document.addEventListener('click', function (e) {
      const t = e.target; let b;
      if (!t.closest || !t.closest('#team-people')) return;
      if (t.closest('[data-cwadd]')) { editor(null); return; }
      if ((b = t.closest('[data-cwedit]'))) { editor(b.dataset.cwedit); return; }
      if ((b = t.closest('[data-cwout]'))) { leaver(b.dataset.cwout); return; }
      if ((b = t.closest('[data-cwdays]'))) { S.open = S.open === b.dataset.cwdays ? null : b.dataset.cwdays; draw(); return; }
      if ((b = t.closest('[data-cwyes]'))) {
        const p = person(b.dataset.cwyes); b.disabled = true;
        C.deskPersonSave(p.person, { main: p.ask, also: p.ask_also || [] }).then(function (r) { if (r && r.ok) after(T('اتأكد. مهام الشغل ده ظهرت على صفحته.', 'Confirmed. The tasks show for them now.')); else { b.disabled = false; DARAK.toast(why(r)); } });
        return;
      }
      if ((b = t.closest('[data-cwback]'))) { b.disabled = true; C.deskPersonBack(b.dataset.cwback).then(function (r) { if (r && r.ok) after(T('رجع الفريق', 'Back on the team')); else { b.disabled = false; DARAK.toast(why(r)); } }); }
    });
    document.addEventListener('change', function (e) {
      const s = e.target.closest && e.target.closest('[data-cwmain]');
      if (!s || !s.value) return;
      const p = person(s.dataset.cwmain); s.disabled = true;
      C.deskPersonSave(p.person, { main: s.value }).then(function (r) { if (r && r.ok) after(T('مسؤولية ' + nm(p) + ': ', nm(p) + ' is now responsible for: ') + does(s.value)); else { DARAK.toast(why(r)); load(); } });
    });
    document.addEventListener('submit', function (e) {
      const f = e.target, err = $('[data-cwerr]', f), go = $('[type=submit]', f);
      const bad = function (m) { go.disabled = false; err.textContent = m; err.hidden = false; };
      if (f.matches('[data-cwform]')) {
        e.preventDefault();
        const d = new FormData(f), id = f.dataset.cwform || null, was = id ? person(id) : null;
        const p = { ar: d.get('ar').trim(), en: d.get('en').trim(), also: d.getAll('also') };
        if (!id && (p.ar || p.en).length < 3) { bad(why({ why: 'noname' })); return; }
        if (d.get('main')) p.main = d.get('main'); else if (!id) { bad(why({ why: 'nomain' })); return; }
        if (d.get('role') && (!was || was.role !== d.get('role'))) p.role = d.get('role');
        go.disabled = true;
        C.deskPersonSave(id, p).then(function (r) { if (!r || !r.ok) { bad(why(r)); return; } DARAK_CAL.close(); after(id ? T('اتحفظ', 'Saved') : T('اتضاف للفريق. ابعت له اللينك وباسورد الموقع.', 'Added. Send them the link and the site password.')); });
      } else if (f.matches('[data-cwleave]')) {
        e.preventDefault(); go.disabled = true;
        C.deskPersonRemove(f.dataset.cwleave, f.elements.to.value).then(function (r) { if (!r || !r.ok) { bad(why(r)); return; } DARAK_CAL.close(); after(T('اتشال من الفريق. متنساش تغيّر باسورد الموقع.', 'Removed. Do not forget to change the site password.')); });
      }
    });
    document.addEventListener('darak:lang', draw);
    /* Hours and who is here move while the page is open. Never under a hand. */
    setInterval(function () { if (!document.hidden && DARAK_TEAM.tab() === 'team' && !$('.tdlg') && !(document.activeElement && document.activeElement.matches('[data-cwmain]'))) load(); }, 60000);
  }
  if (window.DARAK_TEAM && DARAK_TEAM.on) { wire(); DARAK_TEAM.onShow('team', function () { draw(); load(); }); }
  return { load: load, _s: S };
})();
