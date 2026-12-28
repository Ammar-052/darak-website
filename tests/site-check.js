/* =============================================================================
   DARAK — THE WHOLE-SITE CHECK
   =============================================================================
   tests/filter-check.html proves the search returns the right units. This
   proves everything around it: that no page scrolls sideways on a phone, that
   no photograph is broken, that no link points at a file that is not there,
   that nothing shows "undefined" to a visitor, and that the English really is
   English.

   It opens every page in an iframe at two widths, in both languages, and runs
   the checks below inside each one. Open tests/site-check.html and press the
   button; it takes about a minute.

   WHY THIS EXISTS
   Because otherwise the first person to find a broken page is a customer, or
   Ammar. Neither should be the test suite.

   ADDING A CHECK
   Push a function into CHECKS. It gets the iframe's window and returns an
   array of problems, each { what, where }. Keep each one cheap: it runs
   eighteen times.
   ========================================================================== */
(function () {
  'use strict';

  /* Every page a visitor can reach, plus the two behind the gates. Anything
     added to the site goes here, or it is never checked. */
  const PAGES = [
    'index.html',
    'properties.html',
    'property.html?code=131612737',
    'about.html',
    'contact.html',
    'prices.html',
    /* Three of the pages tools/build-pages.js writes: they share one frame. */
    'madinaty-apartments-for-sale.html',
    'madinaty-apartments-for-rent.html',
    'madinaty-b12.html',
    'add-property.html',
    'owners.html',
    /* Empty for a visitor who has saved nothing, which is the state it is
       almost always in -- and the state most likely to render badly. */
    'saved.html',
    'my.html',
    /* Twice: once as a visitor, who should meet the gate, and once signed
       in, which is the only way the desk behind it is ever looked at. The
       empty-desk bug lived in the signed-in half for a day because nothing
       automated had ever been through the door. */
    'staff.html',
    'staff.html#signedin',
    /* The publishing tool. Gated now, so what this checks is usually the
       passcode gate rather than the form -- which is the state almost
       every visitor who reaches it will see, and was the one page nobody
       was checking at all. */
    'admin.html',
    'admin.html#signedin',
    /* The inventory. Signed out it is the gate; signed in the old way it
       must say plainly that it needs a sign-in by name, not draw nothing. */
    'inventory.html',
    'inventory.html#signedin',
    /* The owner's page. A visitor sees the "sign in first" card and nothing
       else, which is exactly the state worth checking: the three panels
       behind it are only ever drawn for one person, so the half everybody
       else can reach is the half that would rot unnoticed. */
    'owner.html',
    /* The video call, from both ends, and the page a client opens from a
       WhatsApp message. Without a link in the address each must say so. */
    'call.html',
    'join.html',
    'visit.html',
    '404.html'
  ];

  const WIDTHS = [
    { w: 375, h: 760, name: 'phone' },
    { w: 1280, h: 900, name: 'desktop' }
  ];

  /* Text that means a value never arrived. If a visitor can read any of
     these, something upstream returned nothing and nobody noticed. */
  const LEAKS = [
    'undefined', 'NaN', '[object Object]', 'null,', 'Infinity',
    '%s', '%n', '{{', 'NaN%'
  ];

  /* ----------------------------------------------------------------------
     THE CHECKS
     ------------------------------------------------------------------- */
  const CHECKS = [];

  CHECKS.push(function sidewaysScroll(win) {
    const de = win.document.documentElement;
    if (de.scrollWidth <= de.clientWidth + 1) return [];
    /* Name the widest thing, otherwise the report says "something" and the
       next person has to find it again. */
    let worst = null, worstRight = de.clientWidth + 1;
    win.document.querySelectorAll('body *').forEach(function (el) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.right > worstRight) { worstRight = r.right; worst = el; }
    });
    return [{
      what: 'the page scrolls sideways (' + de.scrollWidth + 'px of content in ' +
            de.clientWidth + 'px)',
      where: worst ? describe(worst) + ' reaches ' + Math.round(worstRight) + 'px' : 'unknown element'
    }];
  });

  /* Written after the group map shipped 32 pixels wide and nobody noticed
     for a day. Every check that existed at the time passed: the right
     zones were in the DOM with the right labels and the right click
     targets, because that is what I had thought to look at. The stylesheet
     still had the old six-column grid, so the drawing got one column.

     These two look at what the browser actually drew, which is the thing
     a visitor sees and the thing no amount of DOM inspection catches. */
  CHECKS.push(function collapsedDrawings(win) {
    const out = [];
    win.document.querySelectorAll('svg[viewBox]').forEach(function (svg) {
      const r = svg.getBoundingClientRect();
      if (!r.width || !r.height) return;             // hidden: not this check
      const box = (svg.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number);
      if (box.length < 4 || !box[2]) return;
      /* An icon is meant to be small. A drawing with a viewBox hundreds of
         units wide that lands under 60px has almost certainly been squashed
         by its container rather than sized on purpose. */
      if (box[2] < 200) return;
      if (r.width >= 60) return;
      out.push({
        what: 'a drawing rendered at ' + Math.round(r.width) + 'x' +
              Math.round(r.height) + 'px from a ' + box[2] + '-unit viewBox',
        where: describe(svg) + ' inside ' +
               (svg.parentElement ? describe(svg.parentElement) + ' at ' +
                Math.round(svg.parentElement.getBoundingClientRect().width) + 'px' : 'nothing')
      });
    });
    return out;
  });

  CHECKS.push(function unreadableText(win) {
    const out = [];
    /* SVG font-size is in user units, so the readable size depends on how
       far the viewBox is scaled to fit. Work out the real height on screen
       the way the eye gets it. */
    win.document.querySelectorAll('svg[viewBox] text').forEach(function (t) {
      const svg = t.ownerSVGElement;
      if (!svg) return;
      const r = svg.getBoundingClientRect();
      const box = (svg.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number);
      if (!r.width || box.length < 4 || !box[2]) return;
      if (win.getComputedStyle(t).display === 'none') return;
      if (!(t.textContent || '').trim()) return;
      const px = parseFloat(win.getComputedStyle(t).fontSize) * (r.width / box[2]);
      if (px >= 8) return;
      out.push({
        what: 'text drawn at ' + px.toFixed(1) + 'px, too small to read',
        where: describe(t) + ' "' + (t.textContent || '').trim().slice(0, 20) + '"'
      });
    });
    return out;
  });

  /* ----------------------------------------------------------------------
     A HEADING WITH NOTHING UNDER IT

     This exists because of a bug that shipped. Five sections of the staff
     desk rendered as headings with empty space beneath them, on the live
     site, for a day. Every check passed. The unit arithmetic was right,
     every panel drew correctly when called, and 2,889 filter tests were
     green -- because all of them called the functions directly, and the
     page never called them at all. desk-ui.js was loaded AFTER the file
     that used it, so `if (window.DARAK_DESK_UI)` was false at the moment
     it mattered, and a silent guard swallowed it.

     The lesson is not "check the load order". It is that testing a part
     through its own front door proves the part works and proves nothing
     about the page. So this check asks the only question the user asks:
     I can see a heading -- is there anything under it?

     An empty container is not always wrong. A list of today's viewings is
     legitimately empty on a quiet morning. What is never right is empty
     SPACE: if there is nothing to show, the page has to say so. So the
     rule is about the container being empty, not about the count being
     zero, and the fix is always a sentence or a row, never a blank.
     ------------------------------------------------------------------- */
  CHECKS.push(function containerNeverFilled(win) {
    const out = [];
    /* Containers the markup has promised a script will fill, marked
       data-must-fill. An empty one means the script did not run, did not
       finish, or ran before the thing it needed existed.

       This exists because of a bug that shipped. Five sections of the
       staff desk rendered as headings with empty space under them, live,
       for a day. Every check was green: the arithmetic was right, every
       panel drew correctly when called, and 2,889 filter tests passed --
       all of them calling the functions directly, while the page never
       called them at all, because desk-ui.js loaded AFTER the file that
       used it and a silent `if (window.DARAK_DESK_UI)` swallowed it.
       Testing a part through its own front door proves the part works and
       says nothing about the page.

       Two earlier versions of this check were worse. The first asked
       whether a HEADING had anything under it and found nothing, because
       every heading here has an intro paragraph: the prose was present
       and only the table was missing, so the test saw text and passed
       while a reader saw a blank. The second flagged every empty
       container with an id and fired on four innocent ones -- saved.html
       renders "you have not saved anything yet" as a SIBLING of its empty
       list, which is correct and good.

       Hence the mark. No heuristic can tell "nothing to show, and the
       page says so next door" from "something broke", so the page says
       which it is. Adding data-must-fill is a promise that the container
       always has content in it -- a table, a row of zeros, or a sentence
       explaining why there is nothing -- and never blank space. */
    win.document.querySelectorAll('[data-must-fill]').forEach(function (el) {
      if (!el.getClientRects().length) return;              // behind a gate
      if (el.children.length) return;
      if ((el.textContent || '').trim().length) return;
      out.push({
        what: 'promised content and has none — a panel with nothing to ' +
              'report must say so, not leave a blank the reader has to guess at',
        where: describe(el)
      });
    });
    return out;
  });

  CHECKS.push(function hiddenButShowing(win) {
    const out = [];
    /* An element carrying the `hidden` attribute that is nevertheless on
       the screen. The browser's own rule, `[hidden] { display: none }`,
       sits at the lowest specificity there is, so ANY class that sets a
       display beats it without anyone noticing.

       This shipped. The staff sign-in form hides whichever credential it
       is not asking for -- and `.field { display: block }` was enough to
       put the disabled "enter the staff code" box back on screen, eighty
       pixels tall, impossible to type into. Ammar found it: he typed the
       code he had been given into the only box that mentioned a code, and
       nothing happened, with no error, because the box had been retired
       and was still standing there.

       Every `el.hidden = true` in this codebase is a promise to a reader
       that a thing is gone. This checks the promise is kept. */
    win.document.querySelectorAll('[hidden]').forEach(function (el) {
      if (!el.getClientRects().length) return;        // genuinely not drawn
      const label = (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60);
      out.push({
        what: 'marked hidden but still on the screen — a class is beating ' +
              '[hidden], so a reader sees a control that is switched off' +
              (label ? ' (“' + label + '”)' : ''),
        where: describe(el)
      });
    });
    return out;
  });

  CHECKS.push(function brokenPhotos(win) {
    const out = [];
    win.document.querySelectorAll('img').forEach(function (img) {
      if (img.hidden || !img.getAttribute('src')) return;
      if (img.complete && img.naturalWidth === 0) {
        out.push({ what: 'a photograph did not load', where: img.getAttribute('src') });
      }
    });
    return out;
  });

  CHECKS.push(function emptyAlt(win) {
    const out = [];
    win.document.querySelectorAll('img').forEach(function (img) {
      if (img.hidden || !img.getAttribute('src')) return;
      /* alt="" is correct for decoration. A missing alt attribute is not:
         a screen reader then reads the file name aloud. */
      if (img.getAttribute('alt') === null) {
        out.push({ what: 'an image has no alt attribute at all', where: img.getAttribute('src') });
      }
    });
    return out;
  });

  CHECKS.push(function valuesThatNeverArrived(win) {
    const out = [];
    const text = win.document.body.innerText;
    LEAKS.forEach(function (bad) {
      let i = text.indexOf(bad);
      /* "undefined" inside a longer word is somebody's prose, not a bug. */
      while (i >= 0) {
        const before = text[i - 1] || ' ', after = text[i + bad.length] || ' ';
        if (!/[a-zA-Z؀-ۿ]/.test(before) && !/[a-zA-Z؀-ۿ]/.test(after)) {
          out.push({
            what: 'a value never arrived: "' + bad + '" is on the page',
            where: '…' + text.slice(Math.max(0, i - 40), i + bad.length + 25).replace(/\s+/g, ' ') + '…'
          });
          break;
        }
        i = text.indexOf(bad, i + 1);
      }
    });
    return out;
  });

  CHECKS.push(function repeatedIds(win) {
    const seen = {}, out = [];
    win.document.querySelectorAll('[id]').forEach(function (el) {
      const id = el.id;
      if (seen[id]) {
        out.push({ what: 'two elements share the id "' + id + '"', where: describe(el) });
      }
      seen[id] = true;
    });
    return out;
  });

  CHECKS.push(function unnamedControls(win) {
    const out = [];
    win.document.querySelectorAll('a[href], button').forEach(function (el) {
      if (el.offsetParent === null && el.tagName === 'A') return;   // in a closed menu
      /* aria-hidden with tabindex="-1" is a deliberate "this is decoration,
         there is another way to do it" -- the card gallery's arrows, where
         the whole card is already a link. Not having a name is the point. */
      if (el.closest('[aria-hidden="true"]')) return;
      const name = (el.textContent || '').trim() ||
                   el.getAttribute('aria-label') ||
                   el.getAttribute('title') ||
                   (el.querySelector('img') && el.querySelector('img').alt);
      if (!name) {
        out.push({
          what: 'a ' + el.tagName.toLowerCase() + ' has nothing to read out',
          where: describe(el) + (el.getAttribute('href') ? ' → ' + el.getAttribute('href') : '')
        });
      }
    });
    return out;
  });

  CHECKS.push(function unlabelledFields(win) {
    const out = [];
    win.document.querySelectorAll('input, select, textarea').forEach(function (el) {
      if (el.type === 'hidden' || el.offsetParent === null) return;
      const byFor = el.id && win.document.querySelector('label[for="' + CSS.escape(el.id) + '"]');
      const wrapping = el.closest('label');
      if (!byFor && !wrapping && !el.getAttribute('aria-label')) {
        out.push({
          what: 'a form field has no label',
          where: describe(el) + (el.name ? ' name="' + el.name + '"' : '')
        });
      }
    });
    return out;
  });

  /* Only meaningful in English: an element carrying data-en whose text is
     still the Arabic it started as means the switch missed it. */
  CHECKS.push(function stillArabicInEnglish(win) {
    if (win.I18N && win.I18N.lang !== 'en') return [];
    const out = [];
    win.document.querySelectorAll('[data-en]').forEach(function (el) {
      if (el.offsetParent === null) return;
      const shown = (el.textContent || '').trim();
      if (/[؀-ۿ]/.test(shown) && shown !== el.getAttribute('data-en')) {
        out.push({
          what: 'still Arabic with the site in English',
          where: describe(el) + ': "' + shown.slice(0, 50) + '"'
        });
      }
    });
    return out;
  });

  /* The other direction, and the one the office asked for by name: "some people
     don't know English... fully Arabic". Codes, brands on a sign and an address
     are allowed; an English WORD in an Arabic page is not. Adverts are written
     by hand, so a word nobody has met yet may appear: add it to arabic.js. */
  const LATIN_OK = /^(darak|darakmadinaty|openstreetmap|whatsapp|jpg|png|heic|pdf|std|twin|quad|pn|ch|th|vg|mz|hdf|tmg|ii|iii|ctrl|en|com|html|www|https?|extras|js|sql|assets|img|uploads|staff-passcode|local)$/i;
  CHECKS.push(function englishInArabic(win) {
    if (!win.I18N || win.I18N.lang !== 'ar') return [];
    const d = win.document, out = [], seen = {};
    const look = function (s, el, how) {
      const w = (String(s).replace(/https?:\/\/\S+|\S+@\S+/g, '').match(/[A-Za-z][A-Za-z'’\-]*[A-Za-z]/g) || []).filter(function (x) { return !LATIN_OK.test(x) && !/^x+$/i.test(x); });
      if (w.length && !seen[w.join(' ')]) { seen[w.join(' ')] = 1; out.push({ what: 'English in the Arabic site' + how + ': "' + w.slice(0, 5).join(' ') + '"', where: describe(el) }); }
    };
    const tw = d.createTreeWalker(d.body, win.NodeFilter.SHOW_TEXT);
    let n;
    while ((n = tw.nextNode())) {
      const p = n.parentElement;
      if (!p || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|KBD)$/.test(p.tagName) || !p.getClientRects().length) continue;
      look(n.nodeValue, p, '');
    }
    d.querySelectorAll('[aria-label],[placeholder],[title]').forEach(function (el) {
      if (el.getClientRects().length) ['aria-label', 'placeholder', 'title'].forEach(function (a) { if (el.getAttribute(a) && !el.matches('[data-f$="_en"], [name$="_en"]')) look(el.getAttribute(a), el, ' (' + a + ')'); });
    });
    return out.slice(0, 8);
  });

  /* A thumb is about 9 mm across. The target that actually goes wrong is the
     icon-only one -- an arrow or a close button drawn at the size of its
     glyph, with nothing around it to catch a near miss. A text link is a
     different thing: it is as wide as its words, it sits in a line of prose
     the reader is already looking at, and flagging every "Home" in a nav
     buries the one control that really is too small. So: icon-only under
     40×40, or anything under 32 in BOTH directions. */
  CHECKS.push(function tinyTapTargets(win) {
    if (win.innerWidth > 500) return [];      // only a question on a phone
    const out = [], seen = {};
    win.document.querySelectorAll('a[href], button, input[type="submit"]').forEach(function (el) {
      if (el.offsetParent === null) return;
      if (el.closest('[aria-hidden="true"]')) return;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;

      const words = (el.textContent || '').trim();
      const iconOnly = !words;
      const tooSmall = iconOnly
        ? (r.width < 40 || r.height < 40)
        : (r.width < 32 && r.height < 32);
      if (!tooSmall) return;

      const k = describe(el);
      if (seen[k]) return;
      seen[k] = true;
      out.push({
        what: 'too small to tap (' + Math.round(r.width) + '×' + Math.round(r.height) +
              ', want ' + (iconOnly ? '40×40 for an icon' : '32×32') + ')',
        where: k + (words ? ' "' + words.slice(0, 24) + '"' : ' (icon only)')
      });
    });
    return out;
  });

  /* ----------------------------------------------------------------------
     LINKS — checked once, not per page, because the answers are the same.
     ------------------------------------------------------------------- */
  async function checkLinks(base, report) {
    const wanted = {};
    for (const page of PAGES) {
      const html = await fetch(base + page.split('?')[0]).then(r => r.text());
      const doc = new DOMParser().parseFromString(html, 'text/html');
      doc.querySelectorAll('[href], [src]').forEach(function (el) {
        const raw = el.getAttribute('href') || el.getAttribute('src');
        if (!raw) return;
        if (/^(https?:|mailto:|tel:|#|data:|javascript:)/i.test(raw)) return;
        const path = raw.split('#')[0].split('?')[0];
        if (!path) return;
        (wanted[path] = wanted[path] || []).push(page);
      });
    }
    const paths = Object.keys(wanted).sort();
    report.note(paths.length + ' distinct local files are linked to. Checking each…');
    for (const p of paths) {
      let status;
      try {
        status = (await fetch(base + p, { method: 'GET' })).status;
      } catch (e) {
        status = 'unreachable';
      }
      if (status !== 200) {
        report.fail('every link points at a file that exists', {
          what: 'linked file is missing (HTTP ' + status + ')',
          where: p + '  — linked from ' + unique(wanted[p]).join(', ')
        });
      }
    }
    report.pass('every link points at a file that exists', paths.length + ' files');
  }

  /* ----------------------------------------------------------------------
     RUNNING
     ------------------------------------------------------------------- */
  function describe(el) {
    /* An SVG element's className is an SVGAnimatedString, not a string, and
       stringifying it gives "[object SVGAnimatedString]". Its classes live
       on .baseVal. This check reports on SVG text, so it hit that at once. */
    const raw = (el.className && el.className.baseVal !== undefined)
      ? el.className.baseVal : (el.className || '');
    const cls = raw.toString().trim().split(/\s+/)[0];
    return el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (cls ? '.' + cls : '');
  }

  function unique(a) { return a.filter((v, i) => a.indexOf(v) === i); }

  function openPage(url, width, height) {
    return new Promise(function (resolve, reject) {
      const frame = document.createElement('iframe');
      frame.width = width;
      frame.height = height;
      frame.style.cssText = 'position:fixed;left:-99999px;top:0;border:0';
      frame.src = url;
      const giveUp = setTimeout(function () {
        frame.remove();
        reject(new Error('took longer than 20 seconds to load'));
      }, 20000);
      frame.onload = function () {
        clearTimeout(giveUp);
        /* The pages render from script after load: data.js parsing, the
           header, the cards. Half a second is enough on localhost and this
           runs eighteen times, so it is the difference between a minute and
           five. */
        setTimeout(function () { resolve(frame); }, 700);
      };
      document.body.appendChild(frame);
    });
  }

  async function run(base, report) {
    report.start();
    /* This runs in the reader's own browser, so what it borrows it returns:
       it used to leave them signed out and reading English. */
    const KEEP = ['darak.role', 'darak_lang'], was = {};
    KEEP.forEach(k => { try { was[k] = localStorage.getItem(k); } catch (e) { } });
    await checkLinks(base, report);

    for (const size of WIDTHS) {
      for (const lang of ['ar', 'en']) {
        for (const page of PAGES) {
          const label = page + ' · ' + size.name + ' · ' + lang;

          /* The gated pages are checked from both sides. localStorage is
             per-origin, so setting it here is what the page will read --
             the same flag a real sign-in leaves behind, and nothing more:
             this grants no access that a passcode would not. Cleared
             again below so the next page starts as a stranger. */
          const signedIn = page.indexOf('#signedin') >= 0;
          try {
            localStorage.setItem('darak_lang', 'ar');
            if (signedIn) localStorage.setItem('darak.role', 'staff');
            else localStorage.removeItem('darak.role');
          } catch (e) { /* storage off: the page falls back to the gate */ }

          let frame;
          try {
            frame = await openPage(base + page, size.w, size.h);
          } catch (e) {
            report.fail(label, { what: e.message, where: page });
            continue;
          }
          const win = frame.contentWindow;
          try {
            if (lang === 'en' && win.I18N) {
              win.I18N.set('en');
              await new Promise(r => setTimeout(r, 450));
            }
            let found = [];
            for (const check of CHECKS) {
              try {
                found = found.concat(check(win) || []);
              } catch (e) {
                found.push({ what: 'the check "' + check.name + '" threw', where: e.message });
              }
            }
            if (found.length) found.forEach(f => report.fail(label, f));
            else report.pass(label, CHECKS.length + ' checks');
          } finally {
            frame.remove();
          }
        }
      }
    }
    KEEP.forEach(k => { try { if (was[k] === null) localStorage.removeItem(k); else localStorage.setItem(k, was[k]); } catch (e) { } });
    report.done();
  }

  window.DARAK_SITE_CHECK = { run: run, PAGES: PAGES, CHECKS: CHECKS };
})();
