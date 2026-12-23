/* =============================================================================
   DARAK — THE THREE DOORS
   دارك — الأبواب الثلاثة
   =============================================================================

   The site serves three different people and they want opposite things:

     1. SOMEONE LOOKING TO BUY OR RENT.  The whole public site. No sign-in,
        no friction, nothing in the way. This is the default and always will
        be: every other door is reached deliberately.

     2. AN OWNER WITH A UNIT TO LIST.  owners.html. They send a unit in, and
        afterwards they want to see what they sent, add another, send more
        photographs, and reach the consultant handling it.

     3. WHOEVER PUBLISHES THE LISTINGS.  staff.html, which is the door to
        admin.html. Darak's own people.

   -----------------------------------------------------------------------
   WHAT THIS FILE IS NOT
   -----------------------------------------------------------------------

   It is not authentication, and nothing here pretends otherwise.

   This site is a set of static files on GitHub Pages. There is no server,
   no session, no database — so there is nothing that can check a password
   in a place a visitor cannot reach. Every line of this file is downloaded
   by every browser that opens the site. Anyone who opens the developer
   console can set the same flags this file sets.

   That is survivable because of what sits behind each door:

     * The OWNER door holds what that browser itself submitted, kept in its
       own localStorage. There is no account and no server copy. Signing in
       with a phone number filters the records this device already has; it
       reveals nothing that was not typed into this browser in the first
       place. An owner on a different phone starts empty — which is the
       honest consequence, and the page says so.

     * The STAFF door opens admin.html, and admin.html cannot publish. It
       is a form that produces the text of assets/js/extras.js for a human
       to commit and push. Someone who walks past the passcode gets a form
       that writes a file to their own downloads folder. The gate keeps the
       curious out of a tool that would only confuse them; the actual
       protection is that publishing requires push access to the repository,
       which is a real credential held by GitHub.

   Nothing private is stored anywhere in here. Do not put anything private
   here later — client lists, prices not yet public, contracts — without
   moving the site onto a real backend first. Section 5C of README.md has
   the note on Supabase, which is where that begins.

   -----------------------------------------------------------------------
   WHEN THERE IS A REAL BACKEND
   -----------------------------------------------------------------------

   Replace exactly three functions: signInOwner, signInStaff, signOut. Every
   other part of the site asks this module who is here and gets an answer;
   none of them cares how the answer was reached.
   ========================================================================== */

window.DARAK_ACCOUNT = (function () {
  'use strict';

  const KEY_ROLE = 'darak.role';
  const KEY_WHO = 'darak.who';
  const KEY_UNITS = 'darak.myunits';

  const VISITOR = 'visitor';
  const OWNER = 'owner';
  const STAFF = 'staff';

  /* ----------------------------------------------------------------------
     localStorage can throw: Safari in private mode, a browser with storage
     switched off, an iframe with third-party storage blocked. None of those
     should take the page down, so every access goes through these.
     ------------------------------------------------------------------- */
  function get(key) {
    try { return window.localStorage.getItem(key); } catch (e) { return null; }
  }
  function set(key, value) {
    try { window.localStorage.setItem(key, value); return true; } catch (e) { return false; }
  }
  function drop(key) {
    try { window.localStorage.removeItem(key); } catch (e) { /* nothing to do */ }
  }
  function available() {
    try {
      window.localStorage.setItem('darak.probe', '1');
      window.localStorage.removeItem('darak.probe');
      return true;
    } catch (e) { return false; }
  }

  function role() {
    const r = get(KEY_ROLE);
    if (r !== OWNER && r !== STAFF) return VISITOR;
    /* A staff session that came from the shared database is only as good as
       that database still says it is. If the Supabase session has gone --
       expired, signed out in another tab, the account removed -- then this
       browser is not staff any more, whatever this one key says. Without
       this, a flag in localStorage would outlive the credential it stands
       for, which is the whole failure mode real authentication exists to
       avoid. */
    if (r === STAFF) {
      const w = who();
      if (w && w.cloud && !(window.DARAK_CLOUD && DARAK_CLOUD.signedIn())) {
        return VISITOR;
      }
    }
    return r;
  }

  function who() {
    try { return JSON.parse(get(KEY_WHO) || 'null'); } catch (e) { return null; }
  }

  /* ----------------------------------------------------------------------
     PHONE NUMBERS

     Egyptian mobiles are written half a dozen ways — 01140009810,
     +201140009810, 0114 000 9810, ٠١١٤... in Arabic-Indic digits. An owner
     who lists a unit typing one form and comes back typing another must
     still find their own record, so every number is reduced to the same
     shape before it is stored or compared.
     ------------------------------------------------------------------- */
  const ARABIC_DIGITS = /[٠-٩۰-۹]/g;

  function digits(s) {
    return String(s == null ? '' : s)
      .replace(ARABIC_DIGITS, d => String(d.charCodeAt(0) & 0x0f))
      .replace(/[^\d]/g, '');
  }

  /** The last nine digits, which is the part that identifies an Egyptian
      mobile whatever the prefix in front of it. */
  function phoneKey(s) {
    const d = digits(s);
    return d.length >= 9 ? d.slice(-9) : d;
  }

  function validPhone(s) {
    const d = digits(s);
    // 01X XXXX XXXX locally, or the same with 20 / 0020 in front, or a
    // foreign number — owners abroad are a real part of this market.
    return d.length >= 9 && d.length <= 15;
  }

  /* ----------------------------------------------------------------------
     THE OWNER'S OWN RECORDS

     Written by leads.js when an owner submits a unit, read back by
     owners.html. Device-local, by design and by necessity.
     ------------------------------------------------------------------- */
  function allUnits() {
    try {
      const v = JSON.parse(get(KEY_UNITS) || '[]');
      return Array.isArray(v) ? v : [];
    } catch (e) { return []; }
  }

  /** Record a submission. Called from leads.js; safe to call twice. */
  /* ===================== A REQUEST IS NOT A LISTING ====================

     Filling in the form is an APPLICATION. It is the owner's account of
     their own unit and nobody at Darak has seen it yet. It becomes a
     LISTING only after one of Darak's consultants has checked the unit,
     confirmed the price and the papers with the owner, and published it.

     Those are two different things and the site must never blur them. An
     owner who reads "your units listed with us" over something nobody has
     looked at will believe their flat is on the site when it is not, and
     will say so to a buyer. That is Darak's name on a claim Darak never
     made.

     So every record carries a stage, and only two of them can be reached
     without Darak:

       draft     the form was filled in but nothing left this device
       sent      the request reached Darak
       ----------------------------------------------------------------
       checking  a consultant is verifying the unit          (staff only)
       listed    checked, confirmed, and published           (staff only)
       declined  not accepted, with the reason               (staff only)

     setStage() refuses anything below the line unless role() is 'staff'.
     That is not security -- nothing in a static site can be -- but it does
     mean no code path reachable by an owner can mark their own unit
     verified, which is the distinction that actually matters here. The
     real approval is still a person at Darak publishing the listing, and
     publishing needs push access to the repository.
     ================================================================== */
  const STAGES = ['draft', 'sent', 'checking', 'listed', 'declined'];
  const STAFF_STAGES = ['checking', 'listed', 'declined'];

  /** The stage of a record, migrating anything stored before stages existed. */
  function stageOf(u) {
    if (!u) return 'draft';
    if (u.stage && STAGES.indexOf(u.stage) >= 0) return u.stage;
    return u.sent ? 'sent' : 'draft';     // records written by older versions
  }

  /**
   * Move a request to a new stage. Returns the updated record, or null if
   * the ref is unknown or the stage is one only Darak may set.
   *
   * @param {string} ref    the D-XXXXXX reference
   * @param {string} stage  one of STAGES
   * @param {string} [note] why -- required in spirit for 'declined'
   */
  function setStage(ref, stage, note) {
    if (STAGES.indexOf(stage) < 0) return null;
    if (STAFF_STAGES.indexOf(stage) >= 0 && role() !== 'staff') return null;
    const list = allUnits();
    const rec = list.filter(u => u.ref === ref)[0];
    if (!rec) return null;
    rec.stage = stage;
    rec.note = note || '';
    rec.decided_at = new Date().toISOString();
    rec.decided_by = (who() && who().name) || 'Darak';
    if (stage === 'sent' || stage === 'listed') rec.sent = true;
    set(KEY_UNITS, JSON.stringify(list));
    announce();
    return rec;
  }

  function rememberUnit(entry) {
    if (!entry || !entry.phone) return null;
    const list = allUnits();
    const rec = {
      ref: entry.ref || makeRef(),
      phone: phoneKey(entry.phone),
      name: entry.name || '',
      at: new Date().toISOString(),
      summary: entry.summary || '',
      photos: Number(entry.photos) || 0,
      sent: !!entry.sent,
      /* Never higher than 'sent'. Only Darak moves it past that. */
      stage: entry.sent ? 'sent' : 'draft',
      /* The token the shared database issued, when there is one. It is the
         owner's only way back to their own request and their thread with
         Darak, it is kept on this device and nowhere else, and it is never
         shown on screen: a reference is for quoting down a phone, a token
         is not. Absent when no database is connected, and then everything
         below falls back to what this browser remembers. */
      token: entry.token || ''
    };
    /* One record per reference. The reference used to be made here and was
       new every time, so a collision was impossible; now it can come from
       the database, and a resubmitted form would otherwise leave an owner
       looking at the same flat twice with two different stages on it. */
    const seen = list.findIndex(function (u) { return u && u.ref === rec.ref; });
    if (seen >= 0) list.splice(seen, 1);
    list.unshift(rec);
    // A browser is not a filing cabinet. Fifty is far more than any owner
    // will ever have and keeps the entry well clear of the storage quota.
    set(KEY_UNITS, JSON.stringify(list.slice(0, 50)));
    return rec;
  }

  /** The records belonging to one phone number. */
  function unitsFor(phone) {
    const k = phoneKey(phone);
    return allUnits().filter(u => u.phone === k);
  }

  /* A short reference an owner can quote back over WhatsApp. Six characters
     from a 32-letter alphabet with the ambiguous ones removed, so it can be
     read down a phone line without "was that a B or a D". */
  const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  function makeRef() {
    let out = 'D-';
    const buf = new Uint8Array(6);
    (window.crypto || window.msCrypto).getRandomValues(buf);
    for (let i = 0; i < 6; i++) out += ALPHABET[buf[i] % ALPHABET.length];
    return out;
  }

  /* ----------------------------------------------------------------------
     SIGNING IN
     ------------------------------------------------------------------- */

  /** An owner identifies themselves. There is no secret because there is
      nothing here that a secret would protect — see the header. */
  function signInOwner(phone, name) {
    if (!validPhone(phone)) return { ok: false, why: 'phone' };
    set(KEY_ROLE, OWNER);
    set(KEY_WHO, JSON.stringify({
      phone: phoneKey(phone),
      display: String(phone).trim(),
      name: (name || '').trim(),
      since: new Date().toISOString()
    }));
    announce();
    return { ok: true, units: unitsFor(phone) };
  }

  /* SHA-256, so the passcode is not sitting in the repository in plain
     sight. This is obfuscation and not security: a six-character code is
     brute-forced from the hash in seconds by anyone who wants to. It is
     here so that a passer-by who views source does not simply read it.
     What actually stops an outsider publishing a listing is push access to
     the repository. */
  async function sha256(text) {
    const bytes = new TextEncoder().encode(text);
    const hash = await window.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(hash))
      .map(b => b.toString(16).padStart(2, '0')).join('');
  }

  /* Bytes out of a hex string, for the salt. */
  function unhex(hex) {
    const out = new Uint8Array(String(hex || '').length / 2);
    for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
    return out;
  }

  /**
   * PBKDF2-HMAC-SHA256, the same derivation tools/set-passcode.py does.
   *
   * Why not the plain sha256() above: config.js is downloaded by every
   * visitor, so whatever this compares against is public. A graphics card
   * tries billions of SHA-256 guesses a second, and a passcode built out of
   * the company name falls in under a second. The salt kills rainbow
   * tables and the iterations make each guess cost about a millisecond, so
   * the same attack takes weeks instead. That is the whole improvement --
   * it does not make this authentication, and nothing here pretends it is.
   */
  async function pbkdf2(passcode, saltHex, iterations) {
    const key = await window.crypto.subtle.importKey(
      'raw', new TextEncoder().encode(passcode), 'PBKDF2', false, ['deriveBits']);
    const bits = await window.crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: unhex(saltHex), iterations: iterations, hash: 'SHA-256' },
      key, 256);
    return Array.from(new Uint8Array(bits))
      .map(b => b.toString(16).padStart(2, '0')).join('');
  }

  /* Compare without leaking how much of the value matched through timing.
     Not that it matters when both strings are already public -- but a
     comparison people may copy into somewhere it does matter should be the
     right one. */
  function sameSecret(a, b) {
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
  }

  /* The second argument is new, and it is the whole point of the change.
     The password says you are allowed in. The person says who came in.
     Before this the site knew only the first half, so every line of the
     log read "somebody" and the attendance sheet could not be written at
     all -- which is why both were empty. */
  /* The database first, this browser second.
     ------------------------------------------------------------------
     desk_in checks the password in Postgres and writes the arrival down.
     It is the one that means something, so it is the one that is asked.

     'notset' means nobody has run the two set_site_secret lines at the
     bottom of 0007 yet. That is not a reason to refuse somebody who typed
     the right passcode: fall through to the old check, open the tools,
     record nothing -- which is exactly how the site behaved yesterday.
     The day those lines are run the fallback stops being reached and the
     log starts filling, with no change here. */
  async function signInStaffDesk(passcode, personId, ownerSecret) {
    const C = window.DARAK_CLOUD;
    if (!C || !C.on() || !C.deskIn) return { ok: false, why: 'nocloud' };
    let r;
    try { r = await C.deskIn(personId, String(passcode || '').trim(), ownerSecret); }
    catch (e) { return { ok: false, why: 'offline' }; }
    if (!r || !r.ok) return r || { ok: false, why: 'badsetup' };

    const ar = !!(window.I18N && I18N.lang === 'ar');
    set(KEY_ROLE, STAFF);
    set(KEY_WHO, JSON.stringify({
      display: (ar ? r.name_ar : r.name_en) || r.person,
      person: r.person,
      name_ar: r.name_ar,
      name_en: r.name_en,
      agent: r.agent || null,
      role: r.role || 'agent',
      may: r.may || {},
      desk: true,
      since: new Date().toISOString()
    }));
    announce();
    return { ok: true, person: r };
  }

  async function signInStaff(passcode, personId) {
    const o = (window.DARAK_CONFIG && window.DARAK_CONFIG.options) || {};
    const pc = o.staff_passcode;
    /* staff_passcode_sha256 is what this used before tools/set-passcode.py
       existed. Still accepted so an older config keeps working, but
       set-passcode.py replaces it the first time it is run. */
    const legacy = o.staff_passcode_sha256 || '';
    const want = (pc && pc.hash) || legacy;
    if (!want) return { ok: false, why: 'unset' };
    if (!window.crypto || !window.crypto.subtle) return { ok: false, why: 'nocrypto' };

    const typed = String(passcode || '').trim();
    let got;
    try {
      got = (pc && pc.hash)
        ? await pbkdf2(typed, pc.salt, Number(pc.iterations) || 250000)
        : await sha256(typed);
    } catch (e) {
      return { ok: false, why: 'nocrypto' };
    }
    if (!sameSecret(got, want)) return { ok: false, why: 'wrong' };

    /* Refused rather than defaulted. "Darak" as a fallback name is how the
       log filled up with nothing last time: a value that is always there
       and never true. If the roster did not load, say so. */
    const P = window.DARAK_PEOPLE;
    const person = P && P.byId(personId);
    if (!person) return { ok: false, why: 'whoareyou' };

    set(KEY_ROLE, STAFF);
    set(KEY_WHO, JSON.stringify({
      display: P.name(person),
      person: person.id,
      name_ar: person.ar,
      name_en: person.en,
      agent: person.agent || null,
      role: person.role || 'agent',
      since: new Date().toISOString()
    }));
    announce();
    return { ok: true, person: person };
  }

  /* ----------------------------------------------------------------------
     THE STAFF DOOR, WHEN THERE IS A DATABASE BEHIND IT

     This is the real one. Supabase checks the email and password on its own
     servers and hands back a signed token; Postgres decides what that token
     may read. Nothing about it happens in the visitor's browser, which is
     the one thing the passcode above could never manage.

     The passcode does not go away: it is what an unconnected site uses, and
     it still keeps a passer-by out of admin.html. But where both exist, this
     is the door, and it is the one that means something.

     One account per person -- Authentication -> Users in Supabase. A shared
     login makes "decided_by" a lie, and the reason an owner was declined is
     worth being able to attribute to somebody.
     ------------------------------------------------------------------- */
  async function signInStaffCloud(email, password) {
    if (!window.DARAK_CLOUD || !DARAK_CLOUD.on()) return { ok: false, why: 'nocloud' };
    const res = await DARAK_CLOUD.signIn(email, password);
    if (!res.ok) return res;
    set(KEY_ROLE, STAFF);
    set(KEY_WHO, JSON.stringify({
      display: res.email,
      name: res.email,
      email: res.email,
      cloud: true,
      since: new Date().toISOString()
    }));
    announce();
    return { ok: true };
  }

  function signOut() {
    drop(KEY_ROLE);
    drop(KEY_WHO);
    /* Close the shift before the token goes, or the attendance sheet
       records an arrival with no departure and the next sign-in has to
       guess. deskOut drops the token itself. */
    if (window.DARAK_CLOUD && DARAK_CLOUD.deskOut) {
      try { DARAK_CLOUD.deskOut(); } catch (e) { /* already closed */ }
    }
    /* Let go of the database session too, or signing out of the page would
       leave a live credential sitting in the same browser. */
    if (window.DARAK_CLOUD && DARAK_CLOUD.on()) {
      try { DARAK_CLOUD.signOut(); } catch (e) { /* already gone */ }
    }
    announce();
  }

  /** Forget the submissions too. Offered separately because signing out of
      a shared phone and erasing your own records are different intentions. */
  function forgetUnits() {
    drop(KEY_UNITS);
    announce();
  }

  function announce() {
    document.dispatchEvent(new CustomEvent('darak:account', {
      detail: { role: role(), who: who() }
    }));
  }

  /* ----------------------------------------------------------------------
     THE GUARD ON A PAGE

     A page behind a door calls require(). It returns true when the page may
     draw itself and false when the gate is showing instead. Nothing here is
     a redirect: a redirect would make the back button useless and would
     imply a security property this does not have.
     ------------------------------------------------------------------- */
  function require(want, gateEl, pageEl) {
    const ok = role() === want;
    if (gateEl) gateEl.hidden = ok;
    if (pageEl) pageEl.hidden = !ok;
    return ok;
  }


  /* ----------------------------------------------------------------------
     ONE GATE, TWO KINDS OF CREDENTIAL

     staff.html and admin.html ask the same question. They used to ask it
     in two files with two copies of the same error messages, and adding
     the database sign-in would have made that three. So the decision --
     which fields to show, which door to knock on, what to say when it
     does not open -- lives here, once.

     With a database configured the gate asks for an email and a password
     and Supabase checks them on its servers. Without one it asks for the
     passcode and this browser checks it, which is weaker and the comment
     at the top of this file says how much weaker.
     ------------------------------------------------------------------- */
  function wireStaffGate(form, onSignedIn) {
    if (!form) return;

    const ar = function () { return !!(window.I18N && I18N.lang === 'ar'); };
    const cloudOn = function () {
      return !!(window.DARAK_CLOUD && DARAK_CLOUD.on());
    };

    const cloudFields = form.querySelector('[data-cloud-fields]');
    const passField = form.querySelector('[data-passcode-field]');
    const whoField = form.querySelector('[data-who-field]');
    const peopleSel = form.querySelector('[data-people-select]');
    const bossField = form.querySelector('[data-boss-field]');
    const err = form.querySelector('[data-err]');
    const head = form.querySelector('h2');
    const where = form.querySelector('.gate__where');
    const button = form.querySelector('[type="submit"]');

    function say(msg) {
      if (!err) return;
      err.textContent = msg;
      err.hidden = !msg;
    }

    /* BOTH doors, when there is a database; the passcode alone when there
       is not.

       This used to show one or the other, and that locked everybody out.
       The moment a Supabase url and key went into config.js the form
       started asking for an email and a password -- before a single user
       account existed in Supabase to answer with. The passcode, which was
       the only credential anybody actually had, was switched off the same
       instant. A door that opens for nobody.

       So the personal account is the way in, and the team passcode stays
       underneath it as the other way in. That is also where this is
       heading on purpose: one account per person is what makes "who
       changed this" a real answer, and the shared code becomes the
       supervisor's key rather than everybody's.

       Disabled as well as hidden, when hidden: a hidden input that still
       submits is how a form ends up refusing itself over a field nobody
       can see. */
    /* The supervisor's second secret, shown only to the names that need
       it. A consultant who is offered a box they have no password for
       concludes they are not allowed in -- so the box is not there. The
       database decides the same thing again regardless of what this
       does, which is the point: this is a courtesy, not a check. */
    function showBossBox() {
      if (!bossField) return;
      const P = window.DARAK_PEOPLE;
      const chosen = P && peopleSel && P.byId(peopleSel.value);
      const boss = !!(chosen && (chosen.boss || (chosen.role && chosen.role !== 'agent')));
      bossField.hidden = !boss;
      Array.prototype.forEach.call(bossField.querySelectorAll('input'),
        function (i) { i.disabled = !boss; if (!boss) i.value = ''; });
    }
    if (peopleSel) peopleSel.addEventListener('change', showBossBox);

    function paint() {
      /* The team's own pages ask one question: your name and the site
         password. The email-and-password door (Supabase accounts nobody
         has) only exists on a page that still carries its fields. */
      const cloud = cloudOn() && !!cloudFields;
      if (cloudFields) {
        cloudFields.hidden = !cloud;
        Array.prototype.forEach.call(cloudFields.querySelectorAll('input'),
          function (i) { i.disabled = !cloud; });
      }
      if (passField) {
        passField.hidden = false;
        Array.prototype.forEach.call(passField.querySelectorAll('input'),
          function (i) { i.disabled = false; });
      }
      /* Rebuilt on every paint, because paint() runs again when the page
         changes language and the names have to change with it. fillSelect
         keeps the chosen person across the rebuild. */
      if (peopleSel && window.DARAK_PEOPLE) {
        DARAK_PEOPLE.fillSelect(peopleSel, peopleSel.value);
      }
      if (whoField) whoField.hidden = false;
      showBossBox();
      const or = form.querySelector('[data-gate-or]');
      if (or) or.hidden = !cloud;
      if (head) {
        head.textContent = ar() ? 'دخول الفريق' : 'Team sign-in';
      }
      if (button) {
        button.textContent = ar() ? 'افتح نسخة الفريق' : 'Open the team version';
      }
      /* The note about where the passcode lives is about the passcode.
         With a database it is answering a question nobody asked. */
      if (where) {
        if (cloud) {
          where.hidden = false;
          where.textContent = ar()
            ? 'بحسابك في دارك — نفس البريد وكلمة المرور على كل جهاز. لا يوجد حساب؟ اطلب من المسؤول إضافتك.'
            : 'Your own Darak account — the same email and password on every device. No account yet? Ask whoever set this up to add you.';
        }
      }
    }

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      say('');
      if (button) button.disabled = true;

      const email  = (form.email && !form.email.disabled && form.email.value || '').trim();
      const pw     = (form.password && !form.password.disabled && form.password.value) || '';
      const code   = (form.pass && !form.pass.disabled && form.pass.value) || '';
      const person = (peopleSel && peopleSel.value) || '';
      const boss   = (form.boss && !form.boss.disabled && form.boss.value) || '';

      let res;
      try {
        /* Whichever one they filled in. The personal account first, so
           that when somebody has both they get the sign-in that carries
           their name -- the passcode cannot tell one person from
           another, and a log that cannot name anybody is decoration. */
        if (email && pw) {
          res = await signInStaffCloud(email, pw);
          /* Wrong email and password is wrong, even with a code typed
             below: silently falling back would let a mistyped account
             look like a working one. */
        } else if (code) {
          /* Ask Postgres. Only if it says no secret has been set yet does
             this browser fall back to checking the passcode itself. */
          res = await signInStaffDesk(code, person, boss);
          if (res && !res.ok &&
              (res.why === 'notset' || res.why === 'nocloud' || res.why === 'offline')) {
            const offline = res.why === 'offline';
            res = await signInStaff(code, person);
            /* Offline and falling back is worth knowing about: the person
               is in, but this shift will not be in the log. */
            if (res && res.ok && offline) res.unrecorded = true;
          }
        } else {
          say(cloudOn() && cloudFields
            ? (ar() ? 'اختر اسمك واكتب باسورد الموقع، أو ادخل ببريدك وكلمة مرورك.'
                    : 'Choose your name and type the site password, or sign in with your own email.')
            : (ar() ? 'اختر اسمك واكتب باسورد الموقع.'
                    : 'Choose your name and type the site password.'));
          if (button) button.disabled = false;
          return;
        }
      } catch (ex) {
        res = { ok: false, why: 'offline' };
      }

      if (button) button.disabled = false;

      if (res && res.ok) {
        form.reset();
        say('');
        if (typeof onSignedIn === 'function') onSignedIn();
        return;
      }

      const why = (res && res.why) || 'wrong';
      if (why === 'needowner') {
        say(ar() ? 'الاسم ده من الإدارة — محتاج كمان الباسورد السري بتاع المشرف.'
                 : 'That name is a supervisor — it needs the second, private password too.');
        /* The browser decides whether to show this box from `role`, which
           is all the local list carries. The database decides from
           may_see_all or may_manage_people. Grant a consultant see_all
           and the two disagree: the database demands a password for a box
           that is hidden and disabled, and the person is locked out of a
           field they cannot see. The database has just told us it wants
           it, so open it, whatever the local list thinks. */
        const bf = form.querySelector('[data-boss-field]');
        if (bf) {
          bf.hidden = false;
          Array.prototype.forEach.call(bf.querySelectorAll('input'),
            function (i) { i.disabled = false; });
        }
        if (form.boss) try { form.boss.focus(); } catch (e) { }
      } else if (why === 'ownernotset') {
        /* Was "see the last two lines of supabase/0007", which sends the
           one person who can fix it to go and read a migration file.
           The box on the owner's page does the same job in two fields. */
        say(ar() ? 'لسه مفيش باسورد مشرف متحدّد — اظبطه من الصندوق اللي فوق في صفحة المالك.'
                 : 'No supervisor password has been set yet \u2014 set it in the box at the top of the owner page.');
      } else if (why === 'whoareyou') {
        /* The password was right. Saying "wrong password" here would send
           somebody to hunt for a password that is not the problem. */
        say(ar() ? 'الباسورد صح — بس اختار اسمك من القايمة الأول.'
                 : 'The password is right — now choose your name from the list.');
        if (peopleSel) try { peopleSel.focus(); } catch (e) { }
      } else if (why === 'wrong') {
        /* Name the credential they actually used. "That email and
           password do not match" to somebody who typed a passcode sends
           them to check an email they never entered. */
        if (code && !(email && pw)) {
          say(ar() ? 'باسورد الموقع غير صحيح.' : 'That site password is not right.');
        } else {
          say(ar() ? 'البريد أو كلمة المرور غير صحيحة.'
                   : 'That email and password do not match.');
        }
      } else if (why === 'offline') {
        say(ar() ? 'لا يوجد اتصال بالإنترنت الآن. حاول مرة أخرى.'
                 : 'No connection right now. Try again in a moment.');
      } else if (why === 'badsetup') {
        /* Reaching Supabase and being turned away by it are different
           problems with different owners, and telling somebody their
           password is wrong when the project URL is wrong sends them
           looking in the only place the answer is not. */
        say(ar() ? 'تعذّر الوصول إلى قاعدة البيانات. راجع cloud.url و cloud.anon_key في config.js.'
                 : 'The database could not be reached. Check cloud.url and cloud.anon_key in config.js.');
      } else if (why === 'unset') {
        say(ar() ? 'لسه مفيش باسورد للموقع — اظبطه من الصندوق اللي فوق في صفحة المالك.'
                 : 'No site password has been set yet \u2014 set it in the box at the top of the owner page.');
      } else if (why === 'nocrypto') {
        /* crypto.subtle exists only over https and on localhost. Opening
           the file with file:// gives none at all, and "wrong passcode"
           would be a misleading thing to say about a check that never ran. */
        say(ar() ? 'المتصفّح لا يتيح التحقق هنا. افتح الصفحة عبر https أو من خادم محلي، لا بفتح الملف مباشرة.'
                 : 'The browser will not run the check here. Open the page over https or from a local server, not by opening the file directly.');
      } else {
        say(ar() ? 'رمز غير صحيح. الرمز هو السطر المُزاح داخل ملف STAFF-PASSCODE.local، وليس اسم الملف نفسه.'
                 : 'That passcode is not right. It is the indented line INSIDE STAFF-PASSCODE.local, not the name of the file.');
      }
    });

    paint();
    /* The names the database has now: somebody added this morning is here,
       somebody who left is not. */
    if (window.DARAK_PEOPLE && DARAK_PEOPLE.refresh) DARAK_PEOPLE.refresh().then(function (ok) { if (ok) paint(); });
    document.addEventListener('darak:lang', paint);
  }

  return {
    VISITOR: VISITOR, OWNER: OWNER, STAFF: STAFF,
    role: role, who: who, available: available,
    signInStaffDesk: signInStaffDesk,
    signInOwner: signInOwner, signInStaff: signInStaff,
    signInStaffCloud: signInStaffCloud, signOut: signOut,
    wireStaffGate: wireStaffGate,
    rememberUnit: rememberUnit, unitsFor: unitsFor, allUnits: allUnits,
    stageOf: stageOf, setStage: setStage,
    STAGES: STAGES, STAFF_STAGES: STAFF_STAGES,
    forgetUnits: forgetUnits, makeRef: makeRef,
    phoneKey: phoneKey, digits: digits, validPhone: validPhone,
    require: require, sha256: sha256
  };
})();
