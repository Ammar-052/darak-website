/* =============================================================================
   DARAK — THE SHARED DATABASE
   دارك — القاعدة المشتركة
   =============================================================================

   Everything on this site until now lived in one browser. An owner's request
   was in the owner's phone, an approval was in whoever approved it, and the
   two never met. The team page said so honestly and that did not make it
   less useless: a queue only one person can see is a notebook.

   This file is the join. It talks to Supabase over plain fetch -- no SDK,
   because a zero-dependency site stays a zero-dependency site -- and every
   other module asks it whether there is a database and gets on with its life
   if there is not. Nothing here is required for the public site to work.

   -----------------------------------------------------------------------
   WHY THIS IS THE FIRST REAL AUTHENTICATION IN THE PROJECT
   -----------------------------------------------------------------------

   The passcode on staff.html is checked in the visitor's own browser, so it
   is not security and the header of account.js says so at length. This is
   different in kind: Supabase checks an email and password on its servers
   and hands back a signed token, and Postgres decides what that token may
   read. A browser cannot argue with either.

   So when a database is connected, the staff door uses it. The passcode
   stays as the fallback for an unconnected site, and as the thing that
   stops a passer-by opening a confusing form -- which is all it ever was.

   -----------------------------------------------------------------------
   THE KEY IN config.js IS PUBLIC AND THAT IS FINE
   -----------------------------------------------------------------------

   Every visitor downloads it. It is allowed to do exactly one thing:
   INSERT a request or an enquiry. It cannot read one row back. Reading is
   for a signed-in member of staff, or for an owner holding the token their
   own browser was given. supabase/schema.sql is where that is enforced, and
   it is enforced in Postgres, not here.

   NEVER put the service_role key in this file or any other file the browser
   sees. It ignores every policy in that schema.
   ========================================================================== */

window.DARAK_CLOUD = (function () {
  'use strict';

  const KEY_SESSION = 'darak.cloud.session';
  const KEY_DESK = 'darak.desk.token';

  function cfg() {
    const c = window.DARAK_CONFIG || {};
    return c.cloud || {};
  }

  /** Is there a database to talk to at all? Everything else checks this. */
  function on() {
    const c = cfg();
    return !!(c.url && c.anon_key);
  }

  function base() {
    return String(cfg().url || '').replace(/\/+$/, '');
  }

  /* ----------------------------------------------------------------------
     THE SESSION

     Supabase hands back an access token that expires in an hour and a
     refresh token that does not. Both live in localStorage, which is the
     same place the SDK would put them: a static site has nowhere better,
     and an httpOnly cookie needs a server to set it.
     ------------------------------------------------------------------- */
  function session() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY_SESSION) || 'null');
      return s && s.access_token ? s : null;
    } catch (e) { return null; }
  }

  function keepSession(s) {
    try {
      if (s && s.access_token) {
        s.expires_at = Date.now() + ((Number(s.expires_in) || 3600) * 1000);
        localStorage.setItem(KEY_SESSION, JSON.stringify(s));
      } else {
        localStorage.removeItem(KEY_SESSION);
      }
    } catch (e) { /* private mode: the session lasts the page, which is fine */ }
  }

  function signedIn() {
    return !!session();
  }

  function whoAmI() {
    const s = session();
    return (s && s.user && s.user.email) || '';
  }

  /** Swap the refresh token for a fresh access token, if the old one is
      near its end. Called before anything that needs to be signed in. */
  async function fresh() {
    const s = session();
    if (!s) return null;
    if (s.expires_at && Date.now() < s.expires_at - 60000) return s;
    if (!s.refresh_token) { keepSession(null); return null; }
    try {
      const r = await fetch(base() + '/auth/v1/token?grant_type=refresh_token', {
        method: 'POST',
        headers: { apikey: cfg().anon_key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: s.refresh_token })
      });
      if (!r.ok) { keepSession(null); return null; }
      const next = await r.json();
      keepSession(next);
      return next;
    } catch (e) {
      /* Offline. Keep what we have: it may still be inside its hour, and
         throwing the session away would sign somebody out of a tool because
         their train went into a tunnel. */
      return s;
    }
  }

  async function signIn(email, password) {
    if (!on()) return { ok: false, why: 'nocloud' };
    let r;
    try {
      r = await fetch(base() + '/auth/v1/token?grant_type=password', {
        method: 'POST',
        headers: { apikey: cfg().anon_key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: String(email || '').trim(), password: password })
      });
    } catch (e) {
      return { ok: false, why: 'offline' };
    }
    if (!r.ok) {
      /* 400 is "wrong email or password" and is the only one worth
         distinguishing: everything else is the project being unreachable or
         misconfigured, and telling somebody their password is wrong when it
         is not sends them hunting for an hour. */
      return { ok: false, why: r.status === 400 ? 'wrong' : 'badsetup' };
    }
    const s = await r.json();
    keepSession(s);
    /* Open the attendance session. Deliberately awaited, not fired and
       forgotten: the arrival time is the record, and a sign-in that did not
       get written is a person who, as far as the owner's page is concerned,
       never came in. If it fails the sign-in still stands -- being unable to
       clock somebody in is not a reason to keep them out. */
    try { await rpc('session_start', { p_agent: null }); } catch (e) { }
    return { ok: true, email: whoAmI() };
  }

  async function signOut() {
    const s = session();
    /* Before the token is thrown away, not after: session_end() needs it to
       know whose shift to close. Only when there IS one to close, though.
       Called with nothing but the publishable key it is a guaranteed 401 --
       which is what anybody signing out of the desk door saw in the
       console, and a red 401 on sign-out reads as "sign-out is broken"
       long before anyone checks which call it was. */
    if (s) { try { await rpc('session_end', {}); } catch (e) { } }
    keepSession(null);
    if (!s || !on()) return;
    try {
      await fetch(base() + '/auth/v1/logout', {
        method: 'POST',
        headers: {
          apikey: cfg().anon_key,
          Authorization: 'Bearer ' + s.access_token
        }
      });
    } catch (e) { /* the local session is already gone, which is what counts */ }
  }

  /* ----------------------------------------------------------------------
     TALKING TO POSTGREST
     ------------------------------------------------------------------- */
  async function headers(authed, extra) {
    const h = Object.assign({
      apikey: cfg().anon_key,
      'Content-Type': 'application/json'
    }, extra || {});
    if (authed) {
      const s = await fresh();
      if (!s) return null;                       // not signed in: do not try
      h.Authorization = 'Bearer ' + s.access_token;
    } else {
      h.Authorization = 'Bearer ' + cfg().anon_key;
    }
    return h;
  }

  async function rest(path, options, authed) {
    if (!on()) throw new Error('no cloud configured');
    const h = await headers(authed, (options || {}).headers);
    if (!h) throw new Error('not signed in');
    const r = await fetch(base() + '/rest/v1/' + path,
      Object.assign({}, options, { headers: h }));
    if (!r.ok) {
      const body = await r.text();
      if (window.DARAK_GUARD) DARAK_GUARD.db(path, r.status);
      throw new Error('supabase ' + r.status + ': ' + body.slice(0, 300));
    }
    if (r.status === 204) return null;
    const text = await r.text();
    return text ? JSON.parse(text) : null;
  }

  /** Call one of the three token functions in schema.sql. */
  function rpc(name, args) {
    return rest('rpc/' + name, {
      method: 'POST',
      body: JSON.stringify(args || {})
    }, false);
  }

  /* ----------------------------------------------------------------------
     WHAT THE PUBLIC KEY MAY DO: hand something in
     ------------------------------------------------------------------- */

  /** Columns the requests table actually has. Anything else the form grows
      later would make Postgres reject the whole insert, so it is dropped
      here rather than losing the request over a spelling. */
  const REQUEST_COLUMNS = [
    'name', 'phone', 'email', 'purpose', 'type', 'city', 'phase',
    'model', 'area', 'beds', 'baths', 'floor', 'finishing', 'budget',
    'view', 'aspect', 'furnished',
    'paid_to_developer', 'monthly_instalment', 'years_left', 'delivery_date',
    'photos', 'message', 'summary', 'lang'
  ];

  const ENQUIRY_COLUMNS = [
    'form', 'name', 'phone', 'email', 'property_code', 'message', 'purpose',
    'city', 'type', 'budget', 'beds', 'lang', 'page', 'visit_date', 'visit_time', 'track'
  ];

  /** Keep the named columns, drop empty strings, and turn the numeric ones
      into numbers. An empty string in a numeric column is an error from
      Postgres, and the form sends empty strings for everything untouched. */
  const NUMERIC = {
    area: 1, beds: 1, baths: 1, budget: 1, paid_to_developer: 1,
    monthly_instalment: 1, years_left: 1, photos: 1
  };

  function shape(src, columns) {
    const out = {};
    columns.forEach(function (k) {
      let v = src[k];
      if (v === undefined || v === null || v === '') return;
      if (NUMERIC[k]) {
        v = Number(v);
        if (!isFinite(v)) return;
      }
      out[k] = v;
    });
    return out;
  }

  /**
   * Send an owner's request. Returns { ref, token } -- the token is the
   * owner's only way back to it, so whoever calls this must keep it.
   */
  async function sendRequest(fields) {
    /* Through create_request(), not a plain insert on the table. The
       database issues the reference, hands back the token, and decides for
       itself which of these columns an owner is allowed to fill -- none of
       which a POST straight at `requests` could do. See supabase/schema.sql. */
    const rows = await rpc('create_request', { p: shape(fields, REQUEST_COLUMNS) });
    return (rows && rows[0]) || null;
  }

  async function sendEnquiry(fields) {
    await rest('enquiries', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify(shape(fields, ENQUIRY_COLUMNS))
    }, false);
    return true;
  }

  /* ----------------------------------------------------------------------
     WHAT AN OWNER MAY DO: see their own, and answer
     ------------------------------------------------------------------- */
  async function myRequest(token) {
    const rows = await rpc('request_by_token', { p_token: token });
    return (rows && rows[0]) || null;
  }

  function myMessages(token) {
    return rpc('messages_by_token', { p_token: token });
  }

  function reply(token, body) {
    return rpc('post_owner_message', { p_token: token, p_body: body });
  }

  /* ----------------------------------------------------------------------
     WHAT DARAK MAY DO: everything, once signed in
     ------------------------------------------------------------------- */
  function requests(limit) {
    return rest('requests?select=*&order=created_at.desc&limit=' +
      (Number(limit) || 200), {}, true);
  }

  function enquiries(limit) {
    return rest('enquiries?select=*&order=created_at.desc&limit=' +
      (Number(limit) || 200), {}, true);
  }

  function messagesFor(requestId) {
    return rest('messages?select=*&request_id=eq.' + Number(requestId) +
      '&order=created_at.asc', {}, true);
  }

  /** Move a request to a new stage, with the reason that goes to the owner. */
  function decide(id, stage, note) {
    return rest('requests?id=eq.' + Number(id), {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({
        stage: stage,
        note: note || '',
        decided_at: new Date().toISOString(),
        decided_by: whoAmI()
      })
    }, true).then(function (r) {
      /* After the write, never before: a log line about a decision that
         did not happen is worse than no line. The log is also the only
         place the decision is attributed to a PERSON -- decided_by holds
         an email, which is whoever's laptop it was. */
      logAction('request-decide', 'request', id, { stage: stage });
      return r;
    });
  }

  /** Darak's side of the conversation. `sender` is fixed here, and the
      policy in schema.sql is what makes it mean anything. */
  function say(requestId, body) {
    return rest('messages', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({
        request_id: Number(requestId),
        sender: 'staff',
        author: whoAmI(),
        body: String(body || '').trim()
      })
    }, true).then(function (r) {
      /* The message itself is in the thread; what the log adds is that it
         happened at this minute, by this person, in a list the owner can
         read without opening every request one by one. The text is not
         copied here -- one copy of a thing somebody wrote is enough. */
      logAction('request-reply', 'request', requestId);
      return r;
    });
  }

  /** Where a buyer's enquiry has got to, and the viewing it asked for. */
  function updateEnquiry(id, fields) {
    return rest('enquiries?id=eq.' + Number(id), {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify(Object.assign({
        handled_at: new Date().toISOString()
      }, fields))
    }, true).then(function (r) {
      /* Which fields moved, not their values: "changed the status" is what
         the owner is scanning for, and copying a buyer's phone number into
         a second table to say it was looked at would be a privacy cost
         with no reader. */
      logAction('enquiry-handle', 'enquiry', id,
                { fields: Object.keys(fields || {}) });
      return r;
    });
  }

  /** A one-line answer for the setup page: can we reach it, and is the key
      the right one? Asks for nothing and reads nothing. */
  async function ping() {
    if (!on()) return { ok: false, why: 'nocloud' };
    try {
      const r = await fetch(base() + '/rest/v1/', {
        headers: { apikey: cfg().anon_key }
      });
      if (r.status === 401 || r.status === 403) return { ok: false, why: 'badkey' };
      if (!r.ok) return { ok: false, why: 'badsetup' };
      return { ok: true };
    } catch (e) {
      return { ok: false, why: 'offline' };
    }
  }

  /* ----------------------------------------------------------------------
     COUNTING WHO LOOKED AT A LISTING

     Both go through named functions rather than exporting rpc(), so every
     call this site can make to Supabase is listed in one place and can be
     read off in a minute. An exported rpc() would make that list open-
     ended, and the whole safety argument for the publishable key rests on
     the list being closed.

     See supabase/0003-views.sql for what the two functions may do.
     ------------------------------------------------------------------- */

  /** Count one open of one listing. Deliberately fire-and-forget: a
      counter is never a reason to slow a page down or to show an error to
      somebody who only wanted to look at a flat. */
  function logView(code) {
    if (!on() || !code) return Promise.resolve(false);
    return rpc('log_view', { p_code: String(code) })
      .then(function () { return true; })
      .catch(function () { return false; });
  }

  /** Totals per listing: { code, total, last7, first_seen }. Rejects if
      the migration has not been run, which the desk page reports as
      "not set up yet" rather than as zero views. */
  function viewStats() {
    return rpc('view_stats', {});
  }

  /* ----------------------------------------------------------------------
     THE PEOPLE, THEIR HOURS, AND WHAT THEY DID

     Every one of these needs a real account; the public key gets 401 from
     all of them, which is checked in the migration and not merely hoped
     for. The owner's page is the only caller of the last three, and the
     database -- not the page -- decides whether the asker is allowed them.
     See supabase/0004-people-and-the-log.sql.
     ------------------------------------------------------------------- */

  /** The signed-in person's own row: name, role, and the agent name their
      listings carry. Null when they have an account but no staff row, which
      is the state a new user is in until the owner gives them a role. */
  async function me() {
    const rows = await rpc('me', {});
    return (rows && rows[0]) || null;
  }

  /** Write a line in the log. Fire-and-forget on purpose: a record of an
      edit must never be the reason the edit appears to fail. */
  function logAction(action, kind, ref, detail) {
    if (!on() || !action) return Promise.resolve(false);
    /* Whichever door this person came through, the action gets written
       down. Everything that records something calls logAction, so this
       is the one place that has to know there are two logs -- rather
       than thirty call sites each remembering to write to both.

       Not awaited and never allowed to reject: this is the note about
       the work, and a note that fails must not look like work that
       failed. */
    if (!session()) return Promise.resolve(false);
    return rpc('log_action', {
      p_action: String(action),
      p_kind: kind || null,
      p_ref: ref == null ? null : String(ref),
      p_detail: detail || null
    }).then(function () { return true; }).catch(function () { return false; });
  }

  function whoIsIn()               { return rpc('who_is_in', {}); }
  function attendance(days)        { return rpc('attendance', { p_days: Number(days) || 30 }); }
  function activityFeed(n, staff)  {
    return rpc('activity_feed', { p_limit: Number(n) || 100, p_staff: staff || null });
  }

  /** The team list. Readable by anybody signed in -- names and roles are not
      secrets, and the desk needs them to say who a request belongs to. */
  function people() {
    return rest('staff?select=*&order=name_en&limit=200', {}, true);
  }

  /** Change somebody's role. The page offers this only to an owner, but
      that is manners: the policy on public.staff is what actually refuses
      everybody else, and it refuses them whatever page they ask from. */
  function setRole(id, role) {
    return rest('staff?id=eq.' + encodeURIComponent(id), {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ role: role })
    }, true);
  }


  /* ----------------------------------------------------------------------
     THE DESK DOOR

     supabase/0007-a-name-on-every-line.sql. A person picks their name and
     types the one site password; Postgres checks it and hands back a
     token. Everything after that carries the token, never the password.

     This exists because the other door -- a Supabase account each --
     cannot be opened from here: signups are disabled on the project and
     email confirmation is on, so the site cannot create the fourteen
     accounts it would need, and until they exist nothing at all gets
     recorded. This door records.

     The token is a uuid in localStorage. Losing it signs you out; stealing
     it gets you whatever that person may do until they sign out. That is
     the same exposure as the access token three functions above, and the
     same answer: a static site has nowhere better to keep it.
     ------------------------------------------------------------------- */
  function deskToken() {
    try { return localStorage.getItem(KEY_DESK) || ''; } catch (e) { return ''; }
  }
  function keepDesk(t) {
    try {
      if (t) localStorage.setItem(KEY_DESK, t);
      else localStorage.removeItem(KEY_DESK);
    } catch (e) { /* private mode: the token lasts the page */ }
  }
  function atDesk() { return !!deskToken(); }

  /** p_owner is the supervisor's second secret, and is only ever asked for
      -- or sent -- for somebody whose rights go past their own work. */
  async function deskIn(person, password, ownerSecret) {
    if (!on()) return { ok: false, why: 'nocloud' };
    let r;
    try {
      r = await rpc('desk_in', {
        p_person: person, p_password: password, p_owner: ownerSecret || null
      });
    } catch (e) {
      return { ok: false, why: 'offline' };
    }
    if (r && r.ok && r.token) keepDesk(r.token);
    return r || { ok: false, why: 'badsetup' };
  }

  async function deskOut() {
    const t = deskToken();
    keepDesk(null);
    if (!t || !on()) return;
    /* The token is dropped locally BEFORE the call, not after. If the
       network is down the shift stays open in the database and the next
       sign-in closes it as 'gone' -- but this browser must not keep
       holding a credential just because a request failed. */
    try { await rpc('desk_out', { p_token: t }); } catch (e) { }
  }

  /** The page may report only what happens in the page itself (a file
      saved from the inventory). Work is logged by the database function
      that did it, never by a browser saying so (supabase/0015). */
  function deskNote(what, subject, ref, meta) {
    const t = deskToken();
    if (!t || !on()) return Promise.resolve(null);
    return rpc('desk_told', {
      p_token: t, p_what: what, p_ref: ref ? String(ref) : null, p_meta: meta || null
    }).catch(function () { return null; });
  }

  function deskAsk(fn, extra) {
    const t = deskToken();
    if (!t || !on()) return Promise.resolve({ ok: false, why: 'out' });
    const body = { p_token: t };
    for (const k in (extra || {})) body[k] = extra[k];
    return rpc(fn, body).then(function (out) {
      /* 'gone' means the database does not know this token: the session was
         signed out, or wiped. Keeping it in the browser leaves the page
         convinced it has a session, so it shows "sign in again" next to a
         sign-in form it refuses to draw. Drop it and let the page fall
         back to the signed-out state it should have been in. */
      if (out && out.ok === false && out.why === 'gone') {
        try { localStorage.removeItem('darak.desk.token'); } catch (e) { }
      }
      return out;
    }).catch(function (e) {
      /* 404: the page is newer than the database. Say that, not "offline". */
      return { ok: false, why: /supabase 404/.test(String(e && e.message)) ? 'notready' : 'offline' };
    });
  }

  function deskLive()         { return deskAsk('desk_live'); }
  function deskHours(days)    { return deskAsk('desk_hours', { p_days: days || 30 }); }
  function deskLog(days, who) { return deskAsk('desk_log', { p_days: days || 30, p_person: who || null }); }
  function deskDays(days)     { return deskAsk('desk_days', { p_days: days || 30 }); }
  function deskRoster()       { return deskAsk('desk_roster'); }
  function deskSetRole(person, role) {
    return deskAsk('desk_set_role', { p_person: person, p_role: role });
  }
  function deskSetRight(person, right, on_) {
    return deskAsk('desk_set_right', { p_person: person, p_right: right, p_on: !!on_ });
  }

  /* --------------------------------------------------------------------
     THE DESK DOES THE WORK

     Until 0008 the desk token could see the clock and nothing else, so
     the team page had nothing to show but attendance and totals. These
     are the calls that make it a page somebody works in: the day's list,
     the leads, and the six things you actually do to a lead.
     -------------------------------------------------------------------- */
  function deskToday()  { return deskAsk('desk_today'); }

  function deskLeads(which, limit) {
    return deskAsk('desk_leads', { p_which: which || 'open', p_limit: limit || 100 });
  }

  /** Somebody rang. Name or phone is enough -- a half-written lead beats
      a lead that only exists in one person's memory. */
  function deskLeadAdd(f) {
    f = f || {};
    return deskAsk('desk_lead_add', {
      p_name: f.name || null,
      p_phone: f.phone || null,
      p_message: f.message || null,
      p_property_code: f.code || null,
      p_purpose: f.purpose || null,
      p_type: f.type || null,
      p_budget: (f.budget === '' || f.budget == null) ? null : Number(f.budget),
      p_beds: (f.beds === '' || f.beds == null) ? null : Number(f.beds)
    });
  }

  function deskLeadTake(id)        { return deskAsk('desk_lead_take', { p_id: Number(id) }); }
  function deskLeadMove(id, st)    { return deskAsk('desk_lead_move', { p_id: Number(id), p_status: st }); }

  function deskLeadVisit(id, v) {
    v = v || {};
    return deskAsk('desk_lead_visit', {
      p_id: Number(id),
      p_date: v.date || null,
      p_time: v.time || null,
      p_state: v.state || null,
      p_note: v.note || null
    });
  }

  function deskMessages(id) { return deskAsk('desk_messages', { p_id: Number(id) }); }
  function deskSay(id, body) {
    return deskAsk('desk_say', { p_id: Number(id), p_body: String(body || '').trim() });
  }

  /* --------------------------------------------------------------------
     EVERY CLIENT HAS A NEXT STEP (supabase/0011)

     The team page's working calls. Each one is refused by the database,
     not by the page, when it breaks the rule it exists for: a contact on
     an open client with no next step is 'nonext', a lost client with no
     reason is 'noreason'.
     -------------------------------------------------------------------- */
  function deskMe() { return deskAsk('desk_me'); }

  function iso(v) {
    if (!v) return null;
    const d = v instanceof Date ? v : new Date(v);
    return isNaN(d) ? null : d.toISOString();
  }
  function n_(v) {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    return isFinite(n) ? n : null;
  }

  function deskLeadNew(f) {
    f = f || {};
    return deskAsk('desk_lead_new', {
      p_name: f.name || null, p_phone: f.phone || null,
      p_message: f.message || null, p_code: f.code || null,
      p_purpose: f.purpose || null, p_type: f.type || null,
      p_budget: n_(f.budget), p_beds: n_(f.beds),
      p_temp: f.temp || null, p_next_at: iso(f.next_at),
      p_next_step: f.next_step || null, p_force: !!f.force
    });
  }

  function deskLeadLog(id, f) {
    f = f || {};
    return deskAsk('desk_lead_log', {
      p_id: Number(id), p_how: f.how, p_note: f.note || null,
      p_status: f.status || null, p_next_at: iso(f.next_at),
      p_next_step: f.next_step || null, p_temp: f.temp || null,
      p_lost_reason: f.reason || null
    });
  }

  function deskLeadNext(id, when, step) {
    return deskAsk('desk_lead_next', {
      p_id: Number(id), p_next_at: iso(when), p_next_step: step || null
    });
  }

  function deskLeadAssign(id, person) {
    return deskAsk('desk_lead_assign', { p_id: Number(id), p_person: person });
  }

  function deskLeadStory(id) { return deskAsk('desk_lead_story', { p_id: Number(id) }); }

  function deskOverview(days) { return deskAsk('desk_overview', { p_days: days || 30 }); }

  function deskRequests(which, limit) {
    return deskAsk('desk_requests', { p_which: which || 'open', p_limit: limit || 100 });
  }

  function deskRequestDecide(id, stage, note, code) {
    return deskAsk('desk_request_decide', {
      p_id: Number(id), p_stage: stage,
      p_note: note || null, p_listing_code: code || null
    });
  }

  /* --------------------------------------------------------------------
     THE INVENTORY (supabase/0012)

     The units themselves, for the team: every unit, the owner's details
     where this person may see them, and the four things a unit can have
     done to it -- saved, moved along, sent elsewhere, deleted. Each one is
     refused by the database, not the page, when the person may not.
     -------------------------------------------------------------------- */
  /* An advert nobody in the office has touched follows the last reading of
     our own adverts (data.js), as the customers' pages do. Without this the
     team saw 75 million on a villa whose advert already said 70. The first
     person who edits a unit owns it: from then on only the office's word counts. */
  function read(row) {
    const D = window.DARAK_DATA;
    if (!row || !D || !D.live_since || row.updated_by || row.source !== 'pf-import' || new Date(row.updated_at) > new Date(D.live_since)) return null;
    const p = D.properties.find(function (x) { return String(x.code) === String(row.code); });
    if (!p) return null;
    const d = Object.assign({}, p); delete d.code; delete d.status;
    return d;
  }
  function deskUnits() {
    return deskAsk('desk_units').then(function (out) {
      ((out && out.rows) || []).forEach(function (r) { const d = read(r); if (d) { d.agent = r.agent || d.agent; r.d = d; r.n = d.nimg || r.n; } });
      return out;
    });
  }
  function deskUnit(code) {
    return deskAsk('desk_unit', { p_code: Number(code) }).then(function (u) {
      const d = u && u.data && read(u); if (!d) return u;
      const had = u.data.imgs || [], same = had.length === d.nimg && had[0] === (d.imgs || [])[0];
      d.agent = u.agent || d.agent; u.data = d;
      if (same) { d.imgs = had; return u; }
      return fetch('assets/data/desc/' + Number(code) + '.json').then(function (r) { return r.json(); })
        .then(function (x) { if (x.imgs && x.imgs.length) { d.imgs = x.imgs; d.pref = x.pref || d.pref; } return u; }, function () { d.imgs = had; return u; });
    });
  }
  function deskUnitSave(code, data, descAr, descEn, priv, agent) {
    return deskAsk('desk_unit_save', {
      p_code: code ? Number(code) : null, p_data: data || {},
      p_desc_ar: descAr || null, p_desc_en: descEn || null,
      p_priv: priv || null, p_agent: agent || null
    });
  }
  function deskUnitStatus(code, status) {
    return deskAsk('desk_unit_status', { p_code: Number(code), p_status: status });
  }
  function deskUnitChannels(code, channels) {
    return deskAsk('desk_unit_channels', { p_code: Number(code), p_channels: channels || {} });
  }
  function deskUnitDelete(code) { return deskAsk('desk_unit_delete', { p_code: Number(code) }); }

  /* Jobs (supabase/0013): one job, one person, and whose anything is. */
  function deskJobs()       { return deskAsk('desk_jobs'); }
  function deskJobTake(id)  { return deskAsk('desk_job_take', { p_id: Number(id) }); }
  function deskJobStory(id) { return deskAsk('desk_job_story', { p_id: Number(id) }); }
  function deskJobDo(id, what, note, person) {
    return deskAsk('desk_job_do', { p_id: Number(id), p_what: what, p_note: note || null, p_person: person || null });
  }
  function deskJobAdd(j) {
    return deskAsk('desk_job_add', {
      p_title: j.title, p_detail: j.detail || null, p_about_kind: j.about_kind || null, p_about_ref: j.about_ref || null,
      p_priority: j.priority || 2, p_due: j.due || null, p_person: j.person || null, p_check: !!j.check, p_kind: j.kind || null
    });
  }
  /* 0014: my main job, and work on an advertisement nobody else has. */
  function deskMyJobSet(main, also, note, person) {
    return deskAsk('desk_my_job_set', { p_main: main, p_also: also || [], p_note: note || null, p_person: person || null });
  }
  function deskJobClaim(kind, code, title) { return deskAsk('desk_job_claim', { p_kind: kind, p_code: Number(code), p_title: title }); }
  function deskJobAnswer(id, yes, note) { return deskAsk('desk_job_answer', { p_id: Number(id), p_yes: !!yes, p_note: note || null }); }
  function deskRuleSet(on, hours) { return deskAsk('desk_rule_set', { p_on: !!on, p_hours: hours }); }
  /* The day (0015): what is done, what is open, and the office notices. */
  function deskDay()                 { return deskAsk('desk_day_get'); }
  function deskDayCode()             { return deskAsk('desk_day_code'); }
  function deskDayIn(code, note)     { return deskAsk('desk_day_in', { p_code: code || null, p_note: note || null }); }
  function deskDayOut(reason)        { return deskAsk('desk_day_out', { p_reason: reason || null }); }
  function deskDayExplain(day, why)  { return deskAsk('desk_day_explain', { p_day: day, p_reason: why }); }
  function deskDayBoard(days)        { return deskAsk('desk_day_board', { p_days: days || 30 }); }
  function deskDayLine(who, day)     { return deskAsk('desk_day_line', { p_person: who || null, p_day: day }); }
  function deskDayVerdict(who, day, verdict, note) {
    return deskAsk('desk_day_verdict', { p_person: who, p_day: day, p_verdict: verdict, p_note: note || null });
  }
  function deskDayRules(r) {
    return deskAsk('desk_day_rules', { p_start: r.start, p_grace: Number(r.grace), p_target: Number(r.target), p_on: !!r.on });
  }
  function deskNotices()             { return deskAsk('desk_notice_list'); }
  function deskNoticeDo(what, f) {
    f = f || {};
    return deskAsk('desk_notice_do', { p_what: what, p_id: f.id || null, p_title: f.title || null, p_body: f.body || null, p_pinned: !!f.pinned });
  }

  /* The customer's own keys to the things they sent (0016). */
  function myRequests(tracks) {
    if (!on() || !tracks || !tracks.length) return Promise.resolve([]);
    return rpc('my_requests', { p_tracks: tracks.slice(0, 40) });
  }
  function myRequestSay(track, what, note) {
    if (!on()) return Promise.resolve({ ok: false, why: 'offline' });
    return rpc('my_request_say', { p_track: track, p_what: what, p_note: note || null })
      .catch(function () { return { ok: false, why: 'offline' }; });
  }

  /* 0017: the people, the appointments, the calls. */
  function deskNames()               { return on() ? rpc('desk_names', {}).catch(function () { return null; }) : Promise.resolve(null); }
  function deskTeam()                { return deskAsk('desk_team'); }
  function deskPersonSave(who, p)    { return deskAsk('desk_person_save', { p_person: who || null, p: p }); }
  function deskPersonRemove(who, to) { return deskAsk('desk_person_remove', { p_person: who, p_to: to || null }); }
  function deskPersonBack(who)       { return deskAsk('desk_person_back', { p_person: who }); }
  function deskEvents(from, to)      { return deskAsk('desk_events', { p_from: from, p_to: to }); }
  function deskEventSave(id, p)      { return deskAsk('desk_event_save', { p_id: id || null, p: p }); }
  function deskEventDo(id, what, note) { return deskAsk('desk_event_do', { p_id: id || null, p_what: what, p_note: note || null }); }
  function deskPulse()               { return deskAsk('desk_pulse'); }
  function deskCallOpen(guest, title, event) { return deskAsk('desk_call_open', { p_guest: !!guest, p_title: title || null, p_event: event || null }); }
  function deskCallHere(id, inside)  { return deskAsk('desk_call_here', { p_call: id, p_in: inside !== false }); }
  /* The client's side: a private link, nothing else. */
  function callGuest(id)             { return on() ? rpc('call_guest', { p_call: id }).catch(function () { return { ok: false, why: 'offline' }; }) : Promise.resolve({ ok: false, why: 'offline' }); }
  function eventOpen(key)            { return on() ? rpc('event_open', { p_key: key }).catch(function () { return { ok: false, why: 'offline' }; }) : Promise.resolve({ ok: false, why: 'offline' }); }
  function eventAnswer(key, what, note) { return rpc('event_answer', { p_key: key, p_what: what, p_note: note || null }).catch(function () { return { ok: false, why: 'offline' }; }); }

  /* 0018: deals and commission, a client's details, a unit's key and owner */
  function deskDeals(month)          { return deskAsk('desk_deals', { p_month: month || null }); }
  function deskDealHint(unit, client) { return deskAsk('desk_deal_hint', { p_unit: unit || null, p_client: client || null }); }
  function deskDealSave(id, p)       { return deskAsk('desk_deal_save', { p_id: id || null, p: p }); }
  function deskDealSay(id, yes, note) { return deskAsk('desk_deal_say', { p_id: id, p_yes: !!yes, p_note: note || null }); }
  function deskDealClaim(unit, part, note) { return deskAsk('desk_deal_claim', { p_unit: unit || null, p_part: part || null, p_note: note || null }); }
  function deskDealDecide(id, what, p) { return deskAsk('desk_deal_decide', { p_id: id, p_what: what, p: p || {} }); }
  function deskDealCash(id, p)       { return deskAsk('desk_deal_cash', { p_id: id, p: p }); }
  function deskDealPaper(id, key, on_) { return deskAsk('desk_deal_paper', { p_id: id, p_key: key, p_on: !!on_ }); }
  function deskMoneySet(what, p)     { return deskAsk('desk_money_set', { p_what: what, p: p || {} }); }
  function deskLeadEdit(id, p)       { return deskAsk('desk_lead_edit', { p_id: id, p: p }); }
  function deskUnitMore(code, days)  { return deskAsk('desk_unit_more', { p_code: Number(code), p_days: days || 30 }); }
  function deskUnitKey(code, what, note) { return deskAsk('desk_unit_key', { p_code: Number(code), p_what: what, p_note: note || null }); }
  function deskUnitAgree(code, until, only) { return deskAsk('desk_unit_agree', { p_code: Number(code), p_until: until || null, p_only: !!only }); }
  function deskUnitWatch()           { return deskAsk('desk_unit_watch'); }

  /* 0019: the month's plan */
  function deskPlan(month)           { return deskAsk('desk_plan_get', { p_month: month || null }); }
  function deskPlanSave(month, p)    { return deskAsk('desk_plan_save', { p_month: month, p: p || {} }); }
  function deskPlanItem(plan, what, id, p) { return deskAsk('desk_plan_item', { p_plan: plan, p_what: what, p_id: id || null, p: p || {} }); }
  function deskPlanCopy(from, to)    { return deskAsk('desk_plan_copy', { p_from: from, p_to: to }); }
  function deskPlanWriter(person, on_) { return deskAsk('desk_plan_writer', { p_person: person, p_on: !!on_ }); }
  function deskStepDo(id, what, note) { return deskAsk('desk_step_do', { p_id: id, p_what: what, p_note: note || null }); }
  function deskDutyDo(id, n, note, day) { return deskAsk('desk_duty_do', { p_id: id, p_n: n, p_note: note || null, p_day: day || null }); }
  function deskGoalSay(id, n)        { return deskAsk('desk_goal_say', { p_id: id, p_n: n }); }
  function deskSpread(code)          { return deskAsk('desk_spread', { p_code: code == null ? null : Number(code) }); }
  function deskSpreadSet(codes, to, go) { return deskAsk('desk_spread_set', { p_codes: codes, p_to: to, p_go: go !== false }); }
  function deskSpreadMark(code, ch, what, url) { return deskAsk('desk_spread_mark', { p_code: Number(code), p_channel: ch, p_what: what, p_url: url || null }); }
  function deskSiteSave(ch, p)       { return deskAsk('desk_site_save', { p_channel: ch || null, p: p }); }
  function deskSiteTry(ch, look)     { return deskAsk('desk_site_try', { p_channel: ch, p_ask: !!look }); }
  function deskFaults()              { return deskAsk('desk_faults'); }
  function deskFaultDo(id, what, build) { return deskAsk('desk_fault_do', { p_id: Number(id), p_what: what, p_build: build || null }); }
  function deskAdCheck(p)            { return deskAsk('desk_ad_check', { p: p }); }

  function deskWhoseJob(kind, ref) { return deskAsk('desk_whose_job', { p_kind: kind, p_ref: String(ref) }); }

  /* The public side: what changed since data.js was built, and the long
     text of one unit. Both anonymous, both only ever about public units. */
  function unitsChanged(since) {
    if (!on()) return Promise.resolve(null);
    return rpc('public_units_changed', { p_since: since });
  }
  function publicUnit(code) {
    if (!on()) return Promise.resolve(null);
    return rpc('public_unit', { p_code: Number(code) }).catch(function () { return null; });
  }

  return {
    on: on, ping: ping,
    logView: logView, viewStats: viewStats,
    me: me, logAction: logAction, whoIsIn: whoIsIn,
    attendance: attendance, activityFeed: activityFeed, people: people,
    setRole: setRole,
    signIn: signIn, signOut: signOut, signedIn: signedIn, whoAmI: whoAmI,
    sendRequest: sendRequest, sendEnquiry: sendEnquiry,
    myRequest: myRequest, myMessages: myMessages, reply: reply,
    requests: requests, enquiries: enquiries, messagesFor: messagesFor,
    decide: decide, say: say, updateEnquiry: updateEnquiry,
    deskIn: deskIn, deskOut: deskOut, deskNote: deskNote, atDesk: atDesk,
    deskLive: deskLive, deskHours: deskHours, deskLog: deskLog, deskDays: deskDays,
    deskRoster: deskRoster, deskSetRole: deskSetRole, deskSetRight: deskSetRight,
    deskToday: deskToday, deskLeads: deskLeads, deskLeadAdd: deskLeadAdd,
    deskLeadTake: deskLeadTake, deskLeadMove: deskLeadMove,
    deskLeadVisit: deskLeadVisit,
    deskMessages: deskMessages,
    deskSay: deskSay,
    deskRequests: deskRequests, deskRequestDecide: deskRequestDecide,
    deskMe: deskMe, deskLeadNew: deskLeadNew, deskLeadLog: deskLeadLog,
    deskLeadNext: deskLeadNext, deskLeadAssign: deskLeadAssign,
    deskLeadStory: deskLeadStory, deskOverview: deskOverview,
    deskUnits: deskUnits, deskUnit: deskUnit, deskUnitSave: deskUnitSave,
    deskUnitStatus: deskUnitStatus, deskUnitChannels: deskUnitChannels,
    deskUnitDelete: deskUnitDelete,
    deskJobs: deskJobs, deskJobTake: deskJobTake, deskJobStory: deskJobStory, deskJobDo: deskJobDo,
    deskJobAdd: deskJobAdd, deskMyJobSet: deskMyJobSet, deskJobClaim: deskJobClaim, deskJobAnswer: deskJobAnswer, deskRuleSet: deskRuleSet, deskWhoseJob: deskWhoseJob,
    deskDay: deskDay, deskDayCode: deskDayCode, deskDayIn: deskDayIn, deskDayOut: deskDayOut, deskDayExplain: deskDayExplain,
    deskDayBoard: deskDayBoard, deskDayLine: deskDayLine, deskDayVerdict: deskDayVerdict, deskDayRules: deskDayRules,
    deskNotices: deskNotices, deskNoticeDo: deskNoticeDo, myRequests: myRequests, myRequestSay: myRequestSay,
    deskNames: deskNames, deskTeam: deskTeam, deskPersonSave: deskPersonSave, deskPersonRemove: deskPersonRemove, deskPersonBack: deskPersonBack,
    deskEvents: deskEvents, deskEventSave: deskEventSave, deskEventDo: deskEventDo, deskPulse: deskPulse,
    deskCallOpen: deskCallOpen, deskCallHere: deskCallHere, callGuest: callGuest, eventOpen: eventOpen, eventAnswer: eventAnswer,
    deskDeals: deskDeals, deskDealHint: deskDealHint, deskDealSave: deskDealSave, deskDealSay: deskDealSay, deskDealClaim: deskDealClaim, deskDealDecide: deskDealDecide, deskDealCash: deskDealCash, deskDealPaper: deskDealPaper,
    deskMoneySet: deskMoneySet, deskLeadEdit: deskLeadEdit, deskUnitMore: deskUnitMore, deskUnitKey: deskUnitKey, deskUnitAgree: deskUnitAgree, deskUnitWatch: deskUnitWatch,
    deskPlan: deskPlan, deskPlanSave: deskPlanSave, deskPlanItem: deskPlanItem, deskPlanCopy: deskPlanCopy, deskPlanWriter: deskPlanWriter,
    deskStepDo: deskStepDo, deskDutyDo: deskDutyDo, deskGoalSay: deskGoalSay, deskAdCheck: deskAdCheck,
    deskSpread: deskSpread, deskSpreadSet: deskSpreadSet, deskSpreadMark: deskSpreadMark, deskSiteSave: deskSiteSave, deskSiteTry: deskSiteTry,
    deskFaults: deskFaults, deskFaultDo: deskFaultDo,
    unitsChanged: unitsChanged, publicUnit: publicUnit
  };
})();
