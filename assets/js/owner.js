/* =============================================================================
   OWNER.HTML — the hours, and the log
   =============================================================================
   The desk answers "how is the business doing". This page answers a different
   question, and one no number on the desk can: "who was here, from when to
   when, and what did they touch".

   WHY THIS IS A SEPARATE PAGE
   Because its readership is one person. Attendance is not a team metric; it
   is a management record, and putting it where the team reads it changes the
   team rather than informing the owner. The research on brokerage dashboards
   is consistent about this — a ranking published to the whole office changes
   behaviour in ways you did not ask for. So the roll stays on the desk, where
   everybody competes, and the hours live here, where one person decides.

   WHAT THE PAGE DOES NOT DECIDE
   Nothing. Every question here is answered by the database, which checks the
   caller's role itself in supabase/0004-people-and-the-log.sql. Hiding the
   page from a non-owner is a courtesy to them, not a protection: the
   protection is that attendance() returns no rows to anybody who is not a
   boss, whatever page they ask from.
   ========================================================================== */
(function () {
  'use strict';

  const $  = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.prototype.slice.call((root || document).querySelectorAll(sel));

  const A = window.DARAK_ACCOUNT;
  const C = window.DARAK_CLOUD;

  function ar()  { return I18N.lang === 'ar'; }
  function t(a, e) { return ar() ? a : e; }

  /* State. `mine` is the signed-in person's own row; everything else is a
     cache so that switching tabs does not re-ask the database. */
  let mine = null;
  let days = 30;
  let whoFilter = null;          /* a staff id, or null for everybody */
  const cache = { hours: null, log: null, people: null, now: null };

  /* ----------------------------------------------------------------------
     TIME

     Every timestamp on this page is rendered in Cairo time, explicitly.
     The owner is in Cairo, the team is in Cairo, and a page that prints
     07:00 for a nine o'clock arrival because the laptop is set to UTC is
     worse than a page that prints nothing — it is confidently wrong, and
     somebody will act on it.
     ------------------------------------------------------------------- */
  const TZ = 'Africa/Cairo';

  /* Arabic words, Latin numerals -- the same pair I18N.date already uses, and
     the reason it does: a page that prints ٠٩:٠٥ next to a count printed 9
     looks like two different pages stitched together. */
  function loc() { return ar() ? 'ar-EG-u-nu-latn' : 'en-GB'; }

  function clock(iso) {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleTimeString(loc(),
        { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: ar() });
    } catch (e) { return ''; }
  }

  function dayName(iso) {
    if (!iso) return '';
    try {
      return new Date(iso + 'T12:00:00Z').toLocaleDateString(loc(),
        { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' });
    } catch (e) { return iso; }
  }

  /** Minutes as "6 س 20 د" / "6h 20m". Never as a decimal: nobody reads
      7.33 hours as "seven hours twenty", and the whole point of this page
      is that the exact minute matters. */
  function span(mins) {
    const m = Math.max(0, Math.round(Number(mins) || 0));
    const h = Math.floor(m / 60), r = m % 60;
    if (!h) return I18N.num(r) + t(' د', 'm');
    if (!r) return I18N.num(h) + t(' س', 'h');
    return I18N.num(h) + t(' س ', 'h ') + I18N.num(r) + t(' د', 'm');
  }

  /** Arabic counts a noun four different ways depending on the number, and
      "3 شخص" is the sort of mistake that tells a reader the page was written
      by somebody who does not speak their language. */
  function people_(n) {
    if (!ar()) return I18N.num(n) + (n === 1 ? ' person' : ' people');
    if (n === 1) return 'شخص واحد';
    if (n === 2) return 'شخصان';
    if (n <= 10) return I18N.num(n) + ' أشخاص';
    return I18N.num(n) + ' شخصاً';
  }

  function times(n) {
    if (!ar()) return I18N.num(n) + ' times';
    if (n === 2) return 'مرتان';
    if (n <= 10) return I18N.num(n) + ' مرات';
    return I18N.num(n) + ' مرة';
  }

  function personName(row) {
    return ar() ? (row.name_ar || row.name_en || '') : (row.name_en || row.name_ar || '');
  }

  const ROLE_WORD = {
    owner:   ['المالك',   'Owner'],
    manager: ['مدير',     'Manager'],
    agent:   ['مستشار',   'Consultant']
  };
  function roleWord(r) {
    const w = ROLE_WORD[r];
    return w ? t(w[0], w[1]) : (r || '');
  }

  /* ----------------------------------------------------------------------
     IN RIGHT NOW
     ------------------------------------------------------------------- */
  function drawNow() {
    const host = $('#owner-now');
    if (!host) return;
    const rows = cache.now;

    if (rows === null) { host.innerHTML = skeleton(1); return; }
    if (!rows.length) {
      host.innerHTML = '<p class="onnow__none">' + DARAK.esc(
        t('مفيش حد مسجّل دخول دلوقتي.', 'Nobody is signed in right now.')) + '</p>';
      return;
    }

    host.innerHTML = rows.map(function (r) {
      return '<div class="onnow__card">' +
        '<span class="onnow__dot" aria-hidden="true"></span>' +
        '<div class="onnow__who">' +
          '<strong>' + DARAK.esc(personName(r)) + '</strong>' +
          '<span class="u-small u-muted">' + DARAK.esc(roleWord(r.role)) + '</span>' +
        '</div>' +
        '<div class="onnow__since">' +
          '<b>' + DARAK.esc(clock(r.signed_in_at)) + '</b>' +
          '<span class="u-small u-muted">' + DARAK.esc(span(r.minutes)) + '</span>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  /* ----------------------------------------------------------------------
     THE HOURS

     Grouped by day, newest day first, because the question is almost always
     "what happened today" or "what happened on the day that went wrong",
     and a flat list sorted by person makes you hunt for the date.
     ------------------------------------------------------------------- */
  function drawHours() {
    const host = $('#owner-hours');
    if (!host) return;
    const rows = cache.hours;

    if (rows === null) { host.innerHTML = skeleton(3); return; }
    if (!rows.length) {
      host.innerHTML = empty(
        t('مفيش حضور مسجّل في المدة دي.', 'No attendance recorded in this period.'),
        t('السجل بيبدأ من أول مرة حد يسجّل دخول بحسابه. الرمز المشترك مش بيتسجّل — عشان مش بيعرف مين.',
          'The record starts the first time somebody signs in with their own account. The shared code is not recorded, because it cannot say who.'));
      return;
    }

    /* Group by day, keeping the order the database gave (day desc). */
    const byDay = [];
    const seen = {};
    rows.forEach(function (r) {
      if (!seen[r.day]) { seen[r.day] = { day: r.day, people: [] }; byDay.push(seen[r.day]); }
      seen[r.day].people.push(r);
    });

    host.innerHTML = byDay.map(function (d) {
      const total = d.people.reduce(function (s, p) { return s + (Number(p.minutes) || 0); }, 0);
      return '<div class="hday">' +
        '<div class="hday__head">' +
          '<h3>' + DARAK.esc(dayName(d.day)) + '</h3>' +
          '<span class="u-small u-muted">' +
            DARAK.esc(people_(d.people.length) + ' · ' + span(total)) +
          '</span>' +
        '</div>' +
        '<div class="htable" role="table">' +
          '<div class="htable__head" role="row">' +
            '<span role="columnheader">' + DARAK.esc(t('مين', 'Who')) + '</span>' +
            '<span role="columnheader">' + DARAK.esc(t('دخل', 'In')) + '</span>' +
            '<span role="columnheader">' + DARAK.esc(t('خرج', 'Out')) + '</span>' +
            '<span role="columnheader">' + DARAK.esc(t('المدة', 'For')) + '</span>' +
          '</div>' +
          d.people.map(hourRow).join('') +
        '</div>' +
      '</div>';
    }).join('');
  }

  function hourRow(p) {
    /* A shift still open splits into two cases that look the same in the
       data and mean opposite things. If it is today, they are here. If it
       is an older day, nobody pressed sign out and the browser went away —
       so the "out" time is unknown, not late, and saying "still in" about
       last Tuesday would be a lie the owner might act on. */
    const today = new Date().toLocaleDateString('en-CA', { timeZone: TZ });
    const open  = !!p.still_in;
    const here  = open && p.day === today;

    let out;
    if (here)      out = '<em class="hin">' + DARAK.esc(t('لسه موجود', 'still in')) + '</em>';
    else if (open) out = '<em class="hgone" title="' +
                         DARAK.esc(t('مقفلش الجلسة — المتصفح اتقفل',
                                     'never signed out — the browser closed')) + '">' +
                         DARAK.esc(t('مش معروف', 'not known')) + '</em>';
    else           out = DARAK.esc(clock(p.last_out));

    return '<div class="htable__row" role="row">' +
      '<span role="cell"><strong>' + DARAK.esc(personName(p)) + '</strong>' +
        (Number(p.sessions) > 1
          ? '<span class="u-small u-muted"> · ' + DARAK.esc(times(Number(p.sessions))) + '</span>'
          : '') +
      '</span>' +
      '<span role="cell"><b>' + DARAK.esc(clock(p.first_in)) + '</b></span>' +
      '<span role="cell">' + out + '</span>' +
      '<span role="cell">' + DARAK.esc(span(p.minutes)) + '</span>' +
    '</div>';
  }

  /* ----------------------------------------------------------------------
     THE LOG

     Each line says who, what, to which thing, and when — in that order,
     because "Hisham" is what you scan for and "11:42" is what you check
     once you have found the line.
     ------------------------------------------------------------------- */
  const SAYS = {
    'sign-in':        ['سجّل دخول',            'signed in'],
    'sign-out':       ['سجّل خروج',            'signed out'],
    'listing-add':    ['ضاف وحدة',             'added a unit'],
    'listing-edit':   ['عدّل وحدة',            'edited a unit'],
    'request-decide': ['اتخذ قرار في طلب',     'decided on a request'],
    'request-reply':  ['ردّ على مالك',          'replied to an owner'],
    'role-change':    ['غيّر دور',              'changed a role'],
    'enquiry-handle': ['ردّ على استفسار',      'handled an enquiry'],
    'photo-add':      ['رفع صور',              'added photographs']
  };

  function drawLog() {
    const host = $('#owner-log');
    if (!host) return;
    const rows = cache.log;

    if (rows === null) { host.innerHTML = skeleton(4); return; }

    const shown = whoFilter ? rows.filter(r => r.staff_id === whoFilter) : rows;

    if (!shown.length) {
      host.innerHTML = empty(
        t('مفيش حاجة في السجل لسه.', 'Nothing in the log yet.'),
        t('كل تسجيل دخول وخروج، وكل تعديل على وحدة أو طلب، بيتكتب هنا باسم صاحبه.',
          'Every sign-in and sign-out, and every edit to a unit or a request, is written here under the name of whoever did it.'));
      return;
    }

    host.innerHTML = '<ol class="olog">' + shown.map(function (r) {
      const said = SAYS[r.action];
      const what = said ? t(said[0], said[1]) : DARAK.esc(r.action);
      const on   = r.target_ref
        ? ' <a class="olog__t" href="property.html?code=' + encodeURIComponent(r.target_ref) + '">#' +
          DARAK.esc(r.target_ref) + '</a>'
        : '';
      const quiet = r.action === 'sign-in' || r.action === 'sign-out';
      return '<li class="olog__row' + (quiet ? ' olog__row--quiet' : '') + '">' +
        '<span class="olog__when">' + DARAK.esc(clock(r.at)) + '</span>' +
        '<span class="olog__what">' +
          '<strong>' + DARAK.esc(personName(r)) + '</strong> ' + what + on +
        '</span>' +
        '<span class="olog__day u-small u-muted">' + DARAK.esc(shortDay(r.at)) + '</span>' +
      '</li>';
    }).join('') + '</ol>';
  }

  function shortDay(iso) {
    try {
      return new Date(iso).toLocaleDateString(loc(),
        { timeZone: TZ, day: 'numeric', month: 'short' });
    } catch (e) { return ''; }
  }

  /** The "whose" row above the log: everybody, then one chip per person who
      actually appears in it. Built from the log rather than from the team
      list so that it never offers a filter that would come back empty. */
  function drawWho() {
    const host = $('#owner-who');
    if (!host || cache.log === null) return;

    const seen = {};
    const people = [];
    cache.log.forEach(function (r) {
      if (!r.staff_id || seen[r.staff_id]) return;
      seen[r.staff_id] = true;
      people.push({ id: r.staff_id, name: personName(r) });
    });

    host.innerHTML =
      '<button class="chip" type="button" data-who=""' +
        (whoFilter ? '' : ' aria-pressed="true"') + '>' +
        DARAK.esc(t('الكل', 'Everybody')) + '</button>' +
      people.map(function (p) {
        return '<button class="chip" type="button" data-who="' + DARAK.esc(p.id) + '"' +
          (whoFilter === p.id ? ' aria-pressed="true"' : '') + '>' +
          DARAK.esc(p.name) + '</button>';
      }).join('');
  }

  /* ----------------------------------------------------------------------
     THE TEAM

     The only writable thing on this page. Changing somebody's role is one
     select and takes effect on their next page load; there is no save
     button, because a save button on a single field is a step that exists
     only to be forgotten.
     ------------------------------------------------------------------- */
  function drawPeople() {
    const host = $('#owner-people');
    if (!host) return;
    const rows = cache.people;

    if (rows === null) { host.innerHTML = skeleton(3); return; }
    if (!rows.length) {
      host.innerHTML = empty(
        t('مفيش حسابات لسه.', 'No accounts yet.'),
        t('كل واحد في الفريق محتاج حساب باسمه — الرمز المشترك مش بيعرف يقول مين عمل إيه.',
          'Everybody on the team needs their own account — the shared code cannot say who did what.'));
      return;
    }

    host.innerHTML = '<div class="ppl">' + rows.map(function (p) {
      const self = mine && p.id === mine.id;
      return '<div class="ppl__row' + (p.active ? '' : ' ppl__row--off') + '">' +
        '<div class="ppl__who">' +
          '<strong>' + DARAK.esc(personName(p)) + '</strong>' +
          '<span class="u-small u-muted" dir="ltr">' + DARAK.esc(p.email) + '</span>' +
        '</div>' +
        '<div class="ppl__agent u-small u-muted">' +
          (p.agent_name
            ? DARAK.esc(p.agent_name)
            : '<em>' + DARAK.esc(t('مش مربوط بإعلانات', 'not linked to any listings')) + '</em>') +
        '</div>' +
        '<div class="ppl__role">' +
          '<select class="input input--sm" data-role-for="' + DARAK.esc(p.id) + '"' +
            (self ? ' disabled title="' +
              DARAK.esc(t('مش هتقدر تغيّر دورك إنت', 'you cannot change your own role')) + '"' : '') + '>' +
            ['owner', 'manager', 'agent'].map(function (r) {
              return '<option value="' + r + '"' + (p.role === r ? ' selected' : '') + '>' +
                DARAK.esc(roleWord(r)) + '</option>';
            }).join('') +
          '</select>' +
        '</div>' +
      '</div>';
    }).join('') + '</div>';
  }

  /* ----------------------------------------------------------------------
     SMALL SHARED PIECES
     ------------------------------------------------------------------- */
  function skeleton(n) {
    let out = '';
    for (let i = 0; i < n; i++) out += '<div class="oskel"></div>';
    return out;
  }

  function empty(head, body) {
    return '<div class="note note--plain"><strong>' + DARAK.esc(head) + '</strong>' +
           '<p>' + DARAK.esc(body) + '</p></div>';
  }

  function fail(host, e) {
    if (!host) return;
    host.innerHTML = '<div class="note note--bad"><strong>' +
      DARAK.esc(t('مش قادر أجيب الداتا', 'Could not read this')) + '</strong><p>' +
      DARAK.esc(String((e && e.message) || e || '')) + '</p></div>';
  }

  /* ----------------------------------------------------------------------
     LOADING
     ------------------------------------------------------------------- */
  function loadNow() {
    C.whoIsIn().then(function (rows) { cache.now = rows || []; drawNow(); })
               .catch(function () { cache.now = []; drawNow(); });
  }

  function loadHours() {
    cache.hours = null; drawHours();
    C.attendance(days).then(function (rows) { cache.hours = rows || []; drawHours(); })
                      .catch(function (e) { fail($('#owner-hours'), e); });
  }

  function loadLog() {
    cache.log = null; drawLog();
    C.activityFeed(200).then(function (rows) {
      cache.log = rows || []; drawLog(); drawWho();
    }).catch(function (e) { fail($('#owner-log'), e); });
  }

  function loadPeople() {
    cache.people = null; drawPeople();
    C.people().then(function (rows) { cache.people = rows || []; drawPeople(); })
              .catch(function (e) { fail($('#owner-people'), e); });
  }

  /* ----------------------------------------------------------------------
     TABS
     ------------------------------------------------------------------- */
  function showTab(name) {
    $$('.otab').forEach(function (b) {
      b.setAttribute('aria-selected', String(b.dataset.otab === name));
    });
    $$('.opanel').forEach(function (p) {
      p.hidden = p.dataset.opanel !== name;
    });
    if (name === 'hours'  && cache.hours  === null) loadHours();
    if (name === 'log'    && cache.log    === null) loadLog();
    if (name === 'people' && cache.people === null) loadPeople();
    DARAK.hydrateIcons();
  }

  /* ----------------------------------------------------------------------
     WHICH OF THE THREE PAGES THIS IS
     ------------------------------------------------------------------- */
  function paint() {
    const out  = $('#owner-out');
    const code = $('#owner-code');
    const no   = $('#owner-no');
    const page = $('#owner-page');

    const show = function (which) {
      [out, code, no, page].forEach(function (el) { if (el) el.hidden = el !== which; });
      DARAK.hydrateIcons();
    };

    const signedIn = !!(C && C.on && C.on() && C.signedIn());

    if (!signedIn) {
      /* Three different people see this branch and only one of them is
         logged out. Somebody who got in with the shared code is signed in
         as far as they are concerned, and telling them to sign in is how
         you make a person think the site is broken. */
      const onCode = !!(A && A.role && A.STAFF && A.role() === A.STAFF);
      show(onCode ? code : out);
      return;
    }
    if (!mine || mine.role !== 'owner') {
      show(no);
      return;
    }

    show(page);
    const nameEl = $('#owner-name');
    if (nameEl) nameEl.textContent = personName(mine);
    drawNow(); drawHours(); drawLog(); drawWho(); drawPeople();
    DARAK.hydrateIcons();
  }

  /* ----------------------------------------------------------------------
     START
     ------------------------------------------------------------------- */
  DARAK.boot(function () {
    if (!C || !C.on || !C.on()) { paint(); return; }

    /* Who am I? Everything else waits on this, because the whole page is
       either shown or not shown on the strength of one field. */
    (C.signedIn() ? C.me() : Promise.resolve(null))
      .then(function (row) { mine = row; })
      .catch(function () { mine = null; })
      .then(function () {
        paint();
        if (mine && mine.role === 'owner') {
          loadNow(); loadHours();
          /* Who is in changes while you watch it; the hours and the log do
             not. One minute is often enough to see somebody arrive. */
          setInterval(loadNow, 60000);
        }
      });

    $('#owner-signout').addEventListener('click', function () {
      A.signOut();
      mine = null;
      paint();
    });

    /* Delegated, because every one of these is redrawn from scratch. */
    document.addEventListener('click', function (ev) {
      const tab = ev.target.closest && ev.target.closest('[data-otab]');
      if (tab) { showTab(tab.dataset.otab); return; }

      const d = ev.target.closest && ev.target.closest('[data-days]');
      if (d) {
        days = Number(d.dataset.days) || 30;
        $$('[data-days]').forEach(function (b) {
          if (Number(b.dataset.days) === days) b.setAttribute('aria-pressed', 'true');
          else b.removeAttribute('aria-pressed');
        });
        loadHours();
        return;
      }

      const w = ev.target.closest && ev.target.closest('[data-who]');
      if (w) {
        whoFilter = w.dataset.who || null;
        drawWho(); drawLog();
        return;
      }
    });

    document.addEventListener('change', function (ev) {
      const sel = ev.target.closest && ev.target.closest('[data-role-for]');
      if (!sel) return;
      const id = sel.dataset.roleFor;
      const to = sel.value;
      sel.disabled = true;
      C.setRole(id, to).then(function () {
        C.logAction('role-change', 'staff', id, { to: to });
        cache.people = null;
        loadPeople();
      }).catch(function (e) {
        sel.disabled = false;
        fail($('#owner-people'), e);
      });
    });

    document.addEventListener('darak:lang', paint);
  });
})();
