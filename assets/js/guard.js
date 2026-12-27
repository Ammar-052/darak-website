/* =============================================================================
   guard.js -- THE SITE NOTICES ITS OWN MISTAKES

   Ammar: "create the system to just make sure that it works properly" and
   "least amount possible, I imagine zero, of errors."

   A page that breaks usually breaks in somebody else's hand, and nobody rings
   to say so. This listens on every page for the things that mean it broke:

     script   a piece of the page stopped with an error
     file     one of our own files did not load
     photo    several photos of one page did not load
     missing  a link led to a unit that does not exist, and which page had it
     db       the database refused, or did not know what was asked

   and tells the owner's page ("Site health"), once for each fault, with a count.

   WHAT IT NEVER SENDS: names, phone numbers, what somebody typed, the part of
   an address after "?", or anything that says who the visitor is. The database
   wipes numbers and emails a second time. Nothing is sent while nothing is
   wrong. Without supabase/0020 it finds nobody listening and stays quiet.
   ========================================================================== */
window.DARAK_GUARD = (function () {
  'use strict';
  const c = (window.DARAK_CONFIG || {}).cloud || {}, seen = {}, KEY = 'darak.guard.off';
  let left = 6, photos = 0, photoAt = '';
  const here = (location.pathname.split('/').pop() || 'index.html').replace(/[^\w.-]/g, '') || 'index.html';
  const tag = document.currentScript, build = ((tag && tag.src || '').split('v=')[1] || '').split('&')[0];
  /* Nobody listening (the database is older): do not ask again today. */
  function off() { try { return Number(localStorage.getItem(KEY)) > Date.now(); } catch (e) { return false; } }

  function clean(s) {
    return String(s == null ? '' : s).replace(/[^\s@]+@[^\s@]+/g, '(mail)').replace(/[0-9a-f]{8}-[0-9a-f-]{20,}/gi, '(key)').replace(/(\+?2?01[0-9٠-٩]{9}|\+\d{9,})/g, '(phone)').replace(/\?[^\s:)]*/g, '').replace(/\s+/g, ' ').trim().slice(0, 280);
  }
  function mine(u) { try { return new URL(u, location.href).origin === location.origin; } catch (e) { return false; } }
  function base(u) { try { return new URL(u, location.href).pathname.split('/').pop(); } catch (e) { return ''; } }

  /** kind, what (in a few words), via: where the visitor came from on our site */
  function tell(kind, what, via) {
    what = clean(what); const k = kind + '|' + what;
    if (!what || seen[k] || left < 1 || !c.url || !c.anon_key || off() || navigator.onLine === false) return;
    seen[k] = 1; left--;
    let team = false; try { team = !!localStorage.getItem('darak.desk.token'); } catch (e) { }
    const body = JSON.stringify({ p: { kind: kind, page: here, what: what, via: via ? clean(via) : undefined, who: team ? 'team' : 'customer', device: (matchMedia('(pointer: coarse)').matches ? 'phone ' : 'computer ') + innerWidth, build: build } });
    try {
      fetch(String(c.url).replace(/\/+$/, '') + '/rest/v1/rpc/site_fault', { method: 'POST', keepalive: true, headers: { apikey: c.anon_key, 'Content-Type': 'application/json' }, body: body })
        .then(function (r) { if (r.status === 404) try { localStorage.setItem(KEY, String(Date.now() + 864e5)); } catch (e) { } }, function () { });
    } catch (e) { /* the messenger must never be the thing that breaks */ }
  }

  window.addEventListener('error', function (e) {
    const t = e.target;
    if (t && t !== window && t.tagName) {
      const u = t.src || t.href || '';
      if (/^(SCRIPT|LINK)$/.test(t.tagName) && mine(u)) setTimeout(function () { tell('file', base(u)); }, 1500);      // not while the page is being left
      else if (t.tagName === 'IMG' && u && !/no-photo/.test(u)) { photos++; photoAt = photoAt || (/\bcode=(\d+)/.exec(location.search) || [])[1] || ''; if (photos === 3) setTimeout(function () { tell('photo', 'photos did not load' + (photoAt ? ' unit ' + photoAt : '')); }, 1500); }
      return;
    }
    const f = String(e.filename || '');
    if (!e.message || /^Script error/.test(e.message) || /ResizeObserver/.test(e.message) || (f && !mine(f))) return;     // somebody's browser add-on, not us
    tell('script', e.message + (f ? ' (' + base(f) + ':' + e.lineno + ')' : ''));
  }, true);
  window.addEventListener('unhandledrejection', function (e) {
    const r = e.reason || {}, m = String(r.message || r), s = String(r.stack || '');
    if (/AbortError|NotAllowedError|NotFoundError|NetworkError|Failed to fetch|Load failed|fetch/i.test((r.name || '') + ' ' + m) || /extension:\/\//.test(s)) return;     // no signal, or the person said no
    const at = /([\w.-]+\.js)[^:\s]*:(\d+)/.exec(s);
    tell('script', m + (at ? ' (' + at[1] + ':' + at[2] + ')' : ''));
  });

  return {
    tell: tell,
    /** A unit nobody can find: say which of our own pages led there. */
    unit: function (code) {
      let via = 'outside'; try { const r = document.referrer && new URL(document.referrer); if (r && r.origin === location.origin) via = r.pathname.split('/').pop() || 'index.html'; } catch (e) { }
      tell('missing', 'unit ' + String(code).replace(/\D/g, '').slice(0, 12), via);
    },
    /** From cloud.js: only what is our fault, never a lost signal. */
    db: function (path, status) { if (status >= 500 || status === 404 || status === 400) { const f = String(path).split('?')[0]; if (!/site_fault/.test(f)) tell('db', f + ' ' + status); } }
  };
})();
