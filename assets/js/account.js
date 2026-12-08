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
    return (r === OWNER || r === STAFF) ? r : VISITOR;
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
      stage: entry.sent ? 'sent' : 'draft'
    };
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

  async function signInStaff(passcode) {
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
    set(KEY_ROLE, STAFF);
    set(KEY_WHO, JSON.stringify({ display: 'Darak', since: new Date().toISOString() }));
    announce();
    return { ok: true };
  }

  function signOut() {
    drop(KEY_ROLE);
    drop(KEY_WHO);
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

  return {
    VISITOR: VISITOR, OWNER: OWNER, STAFF: STAFF,
    role: role, who: who, available: available,
    signInOwner: signInOwner, signInStaff: signInStaff, signOut: signOut,
    rememberUnit: rememberUnit, unitsFor: unitsFor, allUnits: allUnits,
    stageOf: stageOf, setStage: setStage,
    STAGES: STAGES, STAFF_STAGES: STAFF_STAGES,
    forgetUnits: forgetUnits, makeRef: makeRef,
    phoneKey: phoneKey, digits: digits, validPhone: validPhone,
    require: require, sha256: sha256
  };
})();
