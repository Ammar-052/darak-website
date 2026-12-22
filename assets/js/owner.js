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

  let mayManage = true;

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

  /* Four, in the order Ammar named them: "المالك ده اعلى حاجة، وبعدين
     المدير، وبعدين قائد الفريق مثلا، وبعد كده الناس الطبيعيين". The order
     of the keys is the ladder, and the dropdown is built from it. */
  const ROLE_WORD = {
    owner:   ['المالك',     'Owner'],
    manager: ['مدير',       'Manager'],
    lead:    ['قائد فريق',  'Team leader'],
    agent:   ['مستشار',     'Consultant']
  };
  const LADDER = ['owner', 'manager', 'lead', 'agent'];

  /* The five powers, in the order he listed them, and a sixth that came
     with the inventory (supabase/0012): who may put a unit on the site and
     decide where else it goes. The label is what the owner reads; the key
     is what the database column is called. */
  const RIGHTS = [
    ['see_all',       'يشوف شغل الكل',      "See everybody's work"],
    ['edit_others',   'يعدّل على شغل غيره',  "Edit somebody else's"],
    ['delete',        'يمسح',                'Delete'],
    ['export',        'يصدّر الداتا',        'Export the data'],
    ['manage_people', 'يضيف ناس ويغيّر أدوار', 'Add people, change roles'],
    ['publish',       'ينشر الوحدات',        'Publish units']
  ];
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
    'photo-add':      ['رفع صور',              'added photographs'],
    /* Added with supabase/0008. Without these the log printed the raw
       key -- "lead-move" -- at a person who never chose that word. */
    'lead-add':       ['سجّل عميل جديد',        'wrote down a new client'],
    'lead-take':      ['خد عميل',               'took a client'],
    'lead-move':      ['حرّك عميل',             'moved a client'],
    'lead-visit':     ['ظبط معاينة',            'set a viewing'],
    'right-change':   ['غيّر صلاحية',           'changed a permission'],
    'view':           ['فتح صفحة',              'opened a page'],
    'search':         ['دوّر',                  'searched']
  };

  /* THE DETAIL
     Every write stores a little jsonb saying what actually changed. "moved
     a client" is half an answer; "moved a client from working to won" is
     the answer. He asked to see every small detail, and the small detail
     was already in the database, unread. */
  const WORD = {
    'new':['جديد','new'], 'working':['شغالين عليه','working'],
    'viewing':['معاينة','viewing'], 'offer':['فيه عرض','offer'],
    'won':['اتباعت','won'], 'lost':['ضاعت','lost'],
    'asked':['طلب معاينة','asked'], 'confirmed':['متأكد','confirmed'],
    'moved':['اتأجلت','moved'], 'done':['تمت','done'],
    'no_show':['مجاش','no show'], 'none':['\u2014','\u2014'],
    'sent':['اتبعت','sent'], 'checking':['بنراجعها','being checked'],
    'listed':['اتنشرت','listed'], 'declined':['اترفضت','declined'],
    'owner':['المالك','owner'], 'manager':['مدير','manager'],
    'lead':['قائد فريق','team leader'], 'agent':['مستشار','consultant'],
    'see_all':['يشوف شغل الكل',"sees everybody's work"],
    'edit_others':['يعدّل شغل غيره',"edits others' work"],
    'may_delete':['يمسح','deletes'], 'may_export':['يعمل إكسبورت','exports'],
    'may_manage_people':['يدير الناس','manages people'],
    'may_publish':['ينشر الوحدات','publishes units']
  };

  function word(v) {
    const w = WORD[String(v)];
    return w ? t(w[0], w[1]) : String(v);
  }

  function detail(r) {
    const m = r.meta;
    if (!m || typeof m !== 'object') return '';
    const bits = [];
    if (m.from != null && m.to != null) {
      bits.push(t('من ', 'from ') + word(m.from) + t(' لـ ', ' to ') + word(m.to));
    } else if (m.to != null) {
      bits.push(t('لـ ', 'to ') + word(m.to));
    }
    if (m.state) bits.push(word(m.state));
    if (m.date)  bits.push(String(m.date));
    if (m.right) bits.push(word(m.right) + (m.on === false ? t(' — اتشال', ' \u2014 off')
                                                           : t(' — اتحط', ' \u2014 on')));
    if (!bits.length) return '';
    return ' <span class="olog__d u-small u-muted">' +
           DARAK.esc(bits.join(' · ')) + '</span>';
  }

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
      /* Only a unit code is a link. An enquiry id is not a property code,
         and sending somebody to property.html?code=4 is a 404 dressed up
         as a reference. */
      const unit = r.subject === 'listing' || r.subject === 'unit' || !r.subject;
      const on   = !r.target_ref ? ''
        : unit
          ? ' <a class="olog__t" href="property.html?code=' +
            encodeURIComponent(r.target_ref) + '">#' + DARAK.esc(r.target_ref) + '</a>'
          : ' <span class="olog__t">#' + DARAK.esc(r.target_ref) + '</span>';
      const quiet = r.action === 'sign-in' || r.action === 'sign-out';
      return '<li class="olog__row' + (quiet ? ' olog__row--quiet' : '') + '">' +
        '<span class="olog__when">' + DARAK.esc(clock(r.at)) + '</span>' +
        '<span class="olog__what">' +
          '<strong>' + DARAK.esc(personName(r)) + '</strong> ' + what + on + detail(r) +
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
  /* ----------------------------------------------------------------------
     THE PERMISSIONS SCREEN

     Ammar: "فكره الصلاحيات دي بتبقى في شاشه لوحدها، وانت بتكريت اليوزرات
             بيبقى فيهم صلاحيات ... بيقدر يعدل او يقدر يمسح او يقدر يضيف
             او يقدر يعمل اكسبورت للداتا"

     One card per person: the level, and the five powers as switches.

     The level is a shorthand -- picking one ticks the boxes that level
     usually implies. The boxes are the truth, and either can be changed
     without the other. That distinction is the whole reason both are on
     screen: a company has levels, but the first exception to a level
     arrives within the week, and a model that cannot hold the exception
     gets worked around rather than used.

     Every switch writes immediately. No save button, because a save
     button on a page like this is a page that silently does nothing when
     somebody closes the tab -- and the thing they thought they changed is
     a permission.
     ------------------------------------------------------------------- */
  function drawPeople() {
    const host = $('#owner-people');
    if (!host) return;
    const rows = cache.people;

    if (rows === null) { host.innerHTML = skeleton(3); return; }
    if (!rows.length) {
      host.innerHTML = empty(
        t('مفيش حد في الكشف.', 'Nobody on the roster.'),
        t('شغّل supabase/0007 الأول — هو اللي بيكتب الأربعتاشر اسم.',
          'Run supabase/0007 first — it writes the fourteen names.'));
      return;
    }

    host.innerHTML = '<div class="ppl">' + rows.map(function (p) {
      const self = !!(mine && (p.id === mine.id || p.id === mine.person));
      const may = p.may || null;
      const lock = !mayManage;

      const level =
        '<label class="ppl__lvl">' +
          '<span class="u-small u-muted" data-en="Level">المستوى</span>' +
          '<select class="input input--sm" data-role-for="' + DARAK.esc(p.id) + '"' +
            (lock ? ' disabled' : self ? ' disabled title="' +
              DARAK.esc(t('مش هتقدر تنزّل نفسك', 'you cannot demote yourself')) + '"' : '') + '>' +
            LADDER.map(function (r) {
              return '<option value="' + r + '"' + (p.role === r ? ' selected' : '') + '>' +
                DARAK.esc(roleWord(r)) + '</option>';
            }).join('') +
          '</select>' +
        '</label>';

      /* Only the desk door knows the five flags. Through a Supabase
         account the page still shows the level, and says plainly that
         the switches are not available rather than drawing five
         switches that do nothing. */
      const switches = may
        ? '<div class="ppl__rights">' + RIGHTS.map(function (r) {
            const key = r[0];
            const on = !!may[key];
            const frozen = lock || (self && key === 'manage_people');
            return '<label class="ppl__right' + (on ? ' is-on' : '') + '">' +
              '<input type="checkbox" data-right-for="' + DARAK.esc(p.id) + '"' +
                ' data-right="' + DARAK.esc(key) + '"' + (on ? ' checked' : '') +
                (frozen ? ' disabled' : '') + '>' +
              '<span>' + DARAK.esc(t(r[1], r[2])) + '</span>' +
            '</label>';
          }).join('') + '</div>'
        : '<p class="u-small u-muted">' + DARAK.esc(
            t('الصلاحيات التفصيلية بتظهر لما تدخل بباسورد الموقع.',
              'The individual permissions appear when you sign in with the site password.')) +
          '</p>';

      return '<div class="ppl__row' + (p.active ? '' : ' ppl__row--off') + '">' +
        '<div class="ppl__who">' +
          '<strong>' + DARAK.esc(personName(p)) + '</strong>' +
          (p.email
            ? '<span class="u-small u-muted" dir="ltr">' + DARAK.esc(p.email) + '</span>'
            : '<span class="u-small u-muted">' +
                (p.agent_name
                  ? DARAK.esc(p.agent_name)
                  : '<em>' + DARAK.esc(t('مش مربوط بإعلانات', 'no listings linked')) + '</em>') +
              '</span>') +
        '</div>' +
        level +
        switches +
      '</div>';
    }).join('') + '</div>' +
    (mayManage ? '' : '<p class="u-small u-muted u-mt1">' + DARAK.esc(
      t('إنت بتشوف بس — تغيير الأدوار للمالك.',
        'You are reading only — changing roles is the owner\'s.')) + '</p>');
  }

  /* One listener on the panel rather than one per control: the panel is
     redrawn after every change, and listeners attached to the old rows
     would be attached to elements that no longer exist. */
  function wirePeople() {
    const host = $('#owner-people');
    if (!host || host.dataset.wired) return;
    host.dataset.wired = '1';

    host.addEventListener('change', function (e) {
      const sel = e.target.closest('[data-role-for]');
      const box = e.target.closest('[data-right-for]');
      if (!sel && !box) return;
      if (!viaDesk()) return;

      const go = sel
        ? C.deskSetRole(sel.dataset.roleFor, sel.value)
        : C.deskSetRight(box.dataset.rightFor, box.dataset.right, box.checked);

      e.target.disabled = true;
      go.then(function (r) {
        if (!r || !r.ok) {
          /* Put the control back where it was. A switch that stayed
             flipped after the database refused it is the worst possible
             outcome here: the owner believes a permission was granted. */
          window.alert(t('ما اتغيرش: ', 'Not changed: ') +
            (r && r.why === 'notyourself'
              ? t('مش هتقدر تشيل صلاحيتك إنت.', 'you cannot remove your own.')
              : r && r.why === 'no'
                ? t('مش من صلاحياتك.', 'not yours to change.')
                : (r && r.why) || t('مش معروف', 'unknown')));
        }
        loadPeople();
      });
    });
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

  /* "supabase 401: {"code":"42501",...}" is not a sentence anybody should
     be shown, least of all the owner of the business standing in front of
     his own page. Say what it means and what to do; keep the raw text in
     the console for me. */
  function fail(host, e) {
    if (!host) return;
    const raw = String((e && e.message) || e || '');
    if (raw) try { console.warn('[owner]', raw); } catch (_) { }
    host.innerHTML = '<div class="note note--bad"><strong>' +
      DARAK.esc(t('مش قادر أجيب الداتا', 'Could not read this')) + '</strong><p>' +
      DARAK.esc(t('حاول تاني بعد شوية. لو فضلت كده، سجّل خروج ودخول تاني.',
                  'Try again shortly. If it keeps happening, sign out and back in.')) +
      '</p></div>';
  }

  /* THE ONE REASON EVERY PANEL ON THIS PAGE WAS EMPTY
     ------------------------------------------------
     Each loader used to end with a call to the old table-backed function
     -- attendance(), activity_feed(), who_is_in(), people(). Every one of
     those is granted to `authenticated`, which means a Supabase account.
     Signups are disabled on this project and nobody has one, so those
     calls could not succeed; they could only ever return
     42501 permission denied. Three of them did, on his screen, all at
     once, under the heading "Owner".

     They are gone. There is one way into this data and it is the desk
     token. When there is no token, say so plainly instead of asking the
     database a question it is not allowed to answer. */
  /* He scrolled past the setup box at the top of the page, reached the
     tabs, and read "not connected" for the fifth time in three days. The
     note was describing a problem while the thing that solves it sat
     off-screen above him. A panel that states a problem and does not
     hand you the fix is a panel that wastes your scroll. Every one of
     them now carries the button, and the button fills the box in. */
  function needDesk(host) {
    if (!host) return;
    host.innerHTML = '<div class="note note--plain nd">' +
      '<strong>' + DARAK.esc(t('باسوردين وتبقى شغالة',
                               'Two passwords and this fills in')) + '</strong>' +
      '<p>' + DARAK.esc(t('الحضور والسجل والصلاحيات كلهم بيتقروا من قاعدة البيانات، ' +
                  'وهي مش بتدي حاجة من غير جلسة هي اللي طالعاها. الجلسة دي ' +
                  'محتاجة الباسوردين يتحددوا مرة واحدة بس.',
                  'Attendance, the log and the permissions are all read from the ' +
                  'database, and it gives nothing to a browser without a session ' +
                  'it issued itself. That needs the two passwords set, once.')) + '</p>' +
      '<button class="btn btn--sm btn--primary" type="button" data-gosetup>' +
      DARAK.esc(t('اظبطهم دلوقتي', 'Set them now')) + '</button></div>';
  }

  /* One delegated listener, because these notes are redrawn constantly. */
  document.addEventListener('click', function (e) {
    const b = e.target.closest && e.target.closest('[data-gosetup]');
    if (!b) return;
    const box = $('#owner-setup');
    if (!box) return;
    box.hidden = false;
    box.scrollIntoView({ behavior: 'smooth', block: 'center' });
    box.classList.add('setup--look');
    setTimeout(function () { box.classList.remove('setup--look'); }, 1600);
    const f = $('#setup-site');
    if (f) setTimeout(function () { f.focus(); }, 450);
  });

  /* ----------------------------------------------------------------------
     LOADING
     ------------------------------------------------------------------- */
  /* One door, now. Every panel reads through the desk_* functions, which
     check a token. The second door -- a Supabase account reading the
     tables behind RLS -- was never opened and cannot be: signups are
     disabled on the project. Leaving the code for it in place did not
     make it a fallback, it made it a guaranteed 401 with a heading over
     it. */
  function viaDesk() { return !!(C && C.atDesk && C.atDesk()); }

  /* Connected means a session the DATABASE knows about -- a Supabase
     account or a desk token. Being signed in does not imply it: the site
     password on its own is checked here in the browser, so this page can
     know your name perfectly well and still have nothing it is allowed
     to read. Those are two different questions and the page used to ask
     only the first one. */
  function connected() {
    return !!(C && C.on && C.on() && (C.signedIn() || viaDesk()));
  }

  function mins(since) {
    return Math.max(0, Math.round((Date.now() - new Date(since).getTime()) / 60000));
  }

  function loadNow() {
    if (viaDesk()) {
      C.deskLive().then(function (r) {
        cache.now = (r && r.ok ? r.rows : []).map(function (x) {
          return { name_ar: x.name_ar, name_en: x.name_en, role: x.role,
                   signed_in_at: x.since, minutes: mins(x.since) };
        });
        drawNow();
      }).catch(function () { cache.now = []; drawNow(); });
      return;
    }
    cache.now = [];
    needDesk($('#owner-now'));
  }

  function loadHours() {
    cache.hours = null; drawHours();
    if (viaDesk()) {
      C.deskDays(days).then(function (r) {
        cache.hours = (r && r.ok) ? r.rows : [];
        drawHours();
      }).catch(function (e) { fail($('#owner-hours'), e); });
      return;
    }
    needDesk($('#owner-hours'));
  }

  function loadLog() {
    cache.log = null; drawLog();
    if (viaDesk()) {
      C.deskLog(days).then(function (r) {
        /* desk_log calls them what/ref; the table behind RLS calls them
           action/target_ref. Renamed here, once, rather than teaching
           the drawing code about two vocabularies. */
        /* staff_id, subject and meta used to be dropped here. staff_id is
           what the person filter is built from, so the filter offered
           "Everybody" and nobody else -- there was no one to pick. meta is
           the detail: which status it moved from, to what, on what day.
           The database had all of it and this line threw it away. */
        cache.log = ((r && r.ok) ? r.rows : []).map(function (x) {
          return { at: x.at, action: x.what, target_ref: x.ref,
                   staff_id: x.person, subject: x.subject, meta: x.meta,
                   name_ar: x.name_ar, name_en: x.name_en };
        });
        drawLog(); drawWho();
      }).catch(function (e) { fail($('#owner-log'), e); });
      return;
    }
    needDesk($('#owner-log'));
    needDesk($('#owner-who'));
  }

  function loadPeople() {
    cache.people = null; drawPeople();
    if (viaDesk()) {
      C.deskRoster().then(function (r) {
        mayManage = !!(r && r.may_manage);
        cache.people = ((r && r.ok) ? r.rows : []).map(function (x) {
          return { id: x.person, name_ar: x.name_ar, name_en: x.name_en,
                   agent_name: x.agent, role: x.role, active: x.active,
                   may: x.may || {} };
        });
        drawPeople();
      }).catch(function (e) { fail($('#owner-people'), e); });
      return;
    }
    mayManage = false;
    needDesk($('#owner-people'));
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
    if (name === 'people') { wirePeople(); if (cache.people === null) loadPeople(); }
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
      document.body.classList.toggle('ws', which === page);
      DARAK.hydrateIcons();
    };

    /* Two ways to be in. A Supabase account, or the site password plus
       the supervisor's second secret. The second one is the one that
       exists today, and the page used to look straight past it -- which
       is why Ammar signed in, reached this page, and was told to sign
       in. */
    /* Three ways to be in, not two. A Supabase account, the desk door,
       or -- when the desk has not been set up yet, or the cloud is
       unreachable -- the site password alone, which still knows which
       name was picked from the list. The third was missing, so an owner
       who had signed in, correctly, was told to sign in. */
    const signedIn = connected() ||
      !!(A && A.role && A.STAFF && A.role() === A.STAFF && A.who());

    if (!signedIn) {
      /* Three different people see this branch and only one of them is
         logged out. Somebody who got in with the shared code is signed in
         as far as they are concerned, and telling them to sign in is how
         you make a person think the site is broken. */
      const onCode = !!(A && A.role && A.STAFF && A.role() === A.STAFF);
      show(onCode ? code : out);
      return;
    }
    /* Not "is your role the word owner" any more -- "may you see
       everybody's work". An owner who gives a manager may_see_all means
       that manager to be able to open this page, and a check against the
       word would quietly refuse them. */
    const allowed = !!(mine && (mine.role === 'owner' ||
                                (mine.may && mine.may.see_all)));
    if (!allowed) {
      /* A session made before the sign-in asked for a name has no person
         in it at all -- it is the browser Ammar was still carrying from
         last week, signed in as the word "Darak". Telling him he is not
         allowed is both false and useless; what he needs is the panel
         that says sign out and come back as yourself. Refuse a real
         person by name, refuse a nameless session by explaining. */
      show(mine && mine.person ? no : code);
      return;
    }

    show(page);
    /* Signed in and allowed: a workspace, dark, like the team page. */
    document.body.classList.add('ws');
    const OV = window.DARAK_OVERVIEW;
    if (OV) { OV.head(mine); OV.draw(); }
    /* Say so, rather than showing four empty panels and letting him
       wonder which part is broken. */
    const off = $('#owner-offline');
    if (off) off.hidden = connected();
    const nameEl = $('#owner-name');
    if (nameEl) nameEl.textContent = personName(mine);

    const setup = $('#owner-setup');
    if (setup) setup.hidden = connected();

    if (!connected()) {
      /* Every panel, not four of five. "Who is in now" was the one that
         drew itself empty instead of saying anything, which reads as a
         panel that is broken rather than one that is waiting. */
      ['#owner-overview', '#owner-now', '#owner-hours', '#owner-log', '#owner-who', '#owner-people']
        .forEach(function (sel) { needDesk($(sel)); });
      DARAK.hydrateIcons();
      return;
    }

    drawNow(); drawHours(); drawLog(); drawWho(); drawPeople();
    DARAK.hydrateIcons();
  }

  /* ----------------------------------------------------------------------
     START
     ------------------------------------------------------------------- */
  /* THE LAST STEP
     Two fields and a clipboard, instead of a paragraph in a text file he
     has to open in an editor. The passwords never leave this page: they
     go on the clipboard, which is how they were reaching the SQL editor
     anyway, and nothing here stores or sends them. */
  function wireSetup() {
    const btn = $('#setup-copy');
    if (!btn || btn.__wired) return;
    btn.__wired = true;
    btn.addEventListener('click', function () {
      const said = $('#setup-said');
      const a = (($('#setup-site')  || {}).value || '').trim();
      const b = (($('#setup-owner') || {}).value || '').trim();
      function tell(msg, good) {
        if (!said) return;
        said.hidden = false;
        said.textContent = msg;
        said.style.color = good ? '' : 'var(--bad, #b3261e)';
      }
      if (a.length < 8 || b.length < 8) {
        tell(t('الاتنين لازم يكونوا ٨ حروف على الأقل.',
               'Both need to be at least 8 characters.'), false);
        return;
      }
      if (a === b) {
        tell(t('لازم يكونوا مختلفين — دي كل الفكرة.',
               'They have to be different \u2014 that is the whole point.'), false);
        return;
      }
      /* A single quote inside a password would close the SQL string early.
         Doubling it is how Postgres escapes one. */
      function q(v) { return "'" + v.replace(/'/g, "''") + "'"; }
      const line =
        "select public.set_site_secret('site',  " + q(a) + ');\n' +
        "select public.set_site_secret('owner', " + q(b) + ');';

      (navigator.clipboard && navigator.clipboard.writeText
        ? navigator.clipboard.writeText(line)
        : Promise.reject(new Error('no clipboard'))
      ).then(function () {
        tell(t('اتنسخ. افتح المحرّر، Ctrl+V، Ctrl+Enter.',
               'Copied. Open the editor, Ctrl+V, Ctrl+Enter.'), true);
      }).catch(function () {
        /* The clipboard refused. Show the line rather than leave him with
           a button that did nothing. */
        let pre = $('#setup-fallback');
        if (!pre) {
          pre = document.createElement('textarea');
          pre.id = 'setup-fallback';
          pre.readOnly = true; pre.rows = 2;
          pre.style.width = '100%'; pre.style.marginBlockStart = '.6rem';
          btn.parentNode.insertAdjacentElement('afterend', pre);
        }
        pre.value = line;
        pre.select();
        tell(t('المتصفح رفض النسخ — السطر تحت، اختاره وانسخه.',
               'The browser refused to copy \u2014 the line is below, select it.'), false);
      });
    });
  }

  DARAK.boot(function () {
    /* This used to return early when the cloud was off, which skipped
       every listener below it -- Sign out included. So the one button
       that could free a browser stuck on a stale session was dead
       exactly when it was needed. Nothing returns early here now. */

    /* Who am I? Everything else waits on this, because the whole page is
       either shown or not shown on the strength of one field. */
    /* Through the desk door, and on the site password alone, the answer
       is already in localStorage. No round trip, and nothing to go wrong
       between arriving and knowing who you are. */
    const whoAmI = (connected() && !viaDesk())
      ? C.me()
      : Promise.resolve((A && A.who && A.who()) || null);

    whoAmI
      .then(function (row) { mine = row; })
      .catch(function () { mine = null; })
      .then(function () {
        paint();
        /* Only ask the database for things if the database knows us.
           Without this the loaders fire on a browser holding nothing but
           the site password, and all four panels fill with an error. */
        if (connected() &&
            mine && (mine.role === 'owner' || (mine.may && mine.may.see_all))) {
          loadNow(); loadHours();
          if (window.DARAK_OVERVIEW) DARAK_OVERVIEW.load(days);
          /* Who is in changes while you watch it; the hours and the log do
             not. One minute is often enough to see somebody arrive. */
          setInterval(loadNow, 60000);
        }
      });

    const bye = function () { A.signOut(); mine = null; paint(); };
    wireSetup();

    const so  = $('#owner-signout');
    const so2 = $('#owner-code-out');
    if (so)  so.addEventListener('click', bye);
    if (so2) so2.addEventListener('click', bye);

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
        if (window.DARAK_OVERVIEW) DARAK_OVERVIEW.load(days);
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
