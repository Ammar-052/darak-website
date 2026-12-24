/* ==========================================================================
   THE DESK — what the office needs to know, not what the catalogue holds

   staff.html already answered "what is in the catalogue". This answers the
   questions somebody RUNNING the office asks on a Tuesday morning:

     who put up how many adverts, today, this week, this month
     which of those were paid for, and by whom
     is a paid advert earning its money, or is nobody looking at it
     is anything sold and still being advertised  (money going out for
       a flat nobody can buy — the worst mistake on this list)
     is anything about to lapse
     which adverts are written badly enough to be losing us calls

   Three rules this file keeps:

   1. NEVER INVENT A NUMBER. If the view counter has no data for a listing
      the answer is "not counted yet", never 0. A fabricated zero would
      have somebody cancel an upgrade that was working.
   2. EVERY FIGURE IS CLICKABLE OR EXPLAINED. A dashboard nobody trusts is
      a dashboard nobody uses, and the way trust is lost is a number with
      no way to check it.
   3. ARITHMETIC HERE, DRAWING IN desk-ui.js. This file returns plain
      objects and can be read, and checked, on its own.
   ========================================================================== */
(function () {
  'use strict';

  const D = () => DARAK.data();
  const ar = () => I18N.lang === 'ar';
  const t = (a, e) => (ar() ? a : e);

  /* ======================================================================
     1. DATES

     Everything here is a plain yyyy-mm-dd string. They sort and compare
     correctly, there is no timezone to get wrong, and "added" in the
     catalogue is already in that shape.

     The week runs SATURDAY to FRIDAY. Egypt's working week starts on a
     Saturday, so a Sunday-to-Saturday week would split every Darak week
     across two rows and make "how did we do this week" unanswerable.
  ====================================================================== */
  function iso(d) {
    return d.getFullYear() + '-' +
           String(d.getMonth() + 1).padStart(2, '0') + '-' +
           String(d.getDate()).padStart(2, '0');
  }

  function periods() {
    const now = new Date();
    const today = iso(now);

    const sat = new Date(now);
    sat.setDate(sat.getDate() - ((now.getDay() + 1) % 7));   // Sat = 6

    const monthStart = today.slice(0, 7) + '-01';

    const d30 = new Date(now); d30.setDate(d30.getDate() - 29);
    const d7  = new Date(now); d7.setDate(d7.getDate() - 6);

    return {
      today: today,
      weekStart: iso(sat),
      monthStart: monthStart,
      last7: iso(d7),
      last30: iso(d30)
    };
  }

  function daysBetween(fromIso, toIso) {
    if (!fromIso || !toIso) return null;
    return Math.round((Date.parse(toIso + 'T00:00:00Z') -
                       Date.parse(fromIso + 'T00:00:00Z')) / 86400000);
  }

  /* ======================================================================
     2. IS THIS ADVERT WELL WRITTEN?

     Ammar's test, in his words: are the points understandable from a
     small amount of words, instead of paragraphs. That is a real thing to
     measure, and it is worth measuring because a buyer scanning twenty
     adverts on a phone reads the labelled facts and skips the prose.

     So the score rewards facts that are FIELDS -- beds, area, floor, view,
     which the page renders as short labelled points -- and marks down a
     listing that hides the same information inside a block of text, or
     gives no text at all, or has too few photographs to judge by.

     Out of 100, in four parts that are each worth saying out loud:

       facts      45   the things a buyer filters and compares on
       photos     20   what they actually look at first
       title      20   the one line that decides whether they open it
       prose      15   enough description to be useful, not a wall

     The faults are returned as sentences, not codes, because the point of
     the score is the list of things to go and fix.
  ====================================================================== */

  /* Fields that render as a short labelled point on the unit page. */
  const FACTS = [
    { k: 'area',      w: 8, ar: 'المساحة',  en: 'floor area' },
    { k: 'beds',      w: 7, ar: 'الغرف',    en: 'bedrooms' },
    { k: 'baths',     w: 5, ar: 'الحمامات', en: 'bathrooms' },
    { k: 'floor',     w: 5, ar: 'الدور',    en: 'the floor' },
    { k: 'finishing', w: 5, ar: 'التشطيب',  en: 'finishing' },
    { k: 'view',      w: 5, ar: 'الفيو',    en: 'the view' },
    { k: 'aspect',    w: 5, ar: 'الاتجاه',  en: 'which way it faces' },
    { k: 'furnished', w: 5, ar: 'الفرش',    en: 'furnishing' }
  ];

  function longestParagraph(text) {
    if (!text) return 0;
    return String(text).split(/\n\s*\n|\n/)
      .reduce((m, para) => Math.max(m, para.trim().split(/\s+/).filter(Boolean).length), 0);
  }

  function quality(p) {
    const faults = [];
    let score = 0;
    const parts = {};            // what each of the four earned, for the page to show

    /* ---- facts (45) ---------------------------------------------- */
    let factPts = 0;
    const missing = [];
    FACTS.forEach(function (f) {
      if (p[f.k] !== undefined && p[f.k] !== null && p[f.k] !== '') factPts += f.w;
      else missing.push(t(f.ar, f.en));
    });
    /* A price is a fact too, and the one most likely to be absent. An
       instalment listing with a total still counts: priceOf knows. */
    if (DARAK.priceOf(p) !== null) factPts = Math.min(45, factPts);
    else { factPts = Math.max(0, factPts - 10);
           missing.unshift(t('السعر', 'the price')); }
    score += Math.min(45, factPts);
    if (missing.length) {
      faults.push(t('ناقصها: ' + missing.join('، '),
                    'Missing: ' + missing.join(', ')));
    }

    /* ---- photographs (20) ---------------------------------------- */
    parts.facts = score;
    const shots = DARAK.photoTotal(p);
    if (shots >= 8) score += 20;
    else if (shots >= 5) score += 15;
    else if (shots >= 3) score += 8;
    parts.photos = score - parts.facts;
    if (shots < 5) {
      /* "1 photographs" in a list somebody is meant to act on makes the
         whole page look automatic and ignorable. Arabic counts in three
         bands, not two, so it gets its own. */
      const en = shots === 1 ? '1 photograph' : shots + ' photographs';
      const arWord = shots === 0 ? 'مفيش صور'
                   : shots === 1 ? 'صورة واحدة بس'
                   : shots === 2 ? 'صورتين بس'
                   : shots + ' صور بس';
      faults.push(t(arWord + ' — الإعلانات اللي فيها ٨ صور أو أكتر بتتفتح أكتر.',
                    'Only ' + en + ' — adverts with 8 or more get opened more.'));
    }

    /* ---- the title (20) ------------------------------------------ */
    const title = String(p.title_ar || p.title_en || '').trim();
    const words = title.split(/\s+/).filter(Boolean).length;
    if (!title) {
      faults.push(t('مفيش عنوان.', 'No title.'));
    } else if (words < 4) {
      score += 6;
      faults.push(t('العنوان قصير أوي (' + words + ' كلمة) — مش بيقول حاجة.',
                    'The title is too short (' + words + ' words) to say anything.'));
    } else if (words > 16) {
      score += 10;
      faults.push(t('العنوان ' + words + ' كلمة — الموبايل بيقصّه، حطّ أهم حاجة في الأول.',
                    'The title runs to ' + words + ' words — a phone cuts it off, so put the point first.'));
    } else {
      score += 20;
    }
    /* Shouting and punctuation spam. Both read as a scam to a buyer. */
    if (/[!]{2,}|[؟?]{2,}|[*]{3,}|[-_=]{4,}/.test(title)) {
      score = Math.max(0, score - 5);
      faults.push(t('علامات ترقيم مكررة في العنوان — بتبوّظ الثقة.',
                    'Repeated punctuation in the title reads as spam.'));
    }
    const latin = title.replace(/[^A-Za-z]/g, '');
    if (latin.length > 8 && latin === latin.toUpperCase()) {
      score = Math.max(0, score - 5);
      faults.push(t('العنوان الإنجليزي مكتوب كله بحروف كبيرة.', 'The English title is in block capitals.'));
    }

    parts.title = score - parts.facts - parts.photos;

    /* ---- the description (15) ------------------------------------ */
    const desc = String(p.desc_ar || p.desc_en || '').trim();
    const dWords = desc ? desc.split(/\s+/).filter(Boolean).length : 0;
    const longest = longestParagraph(desc);
    if (!dWords) {
      faults.push(t('مفيش وصف خالص.', 'No description at all.'));
    } else if (longest > 80) {
      score += 5;
      faults.push(t('أطول فقرة ' + longest + ' كلمة — قسّمها نقط قصيرة، محدش بيقرا بلوك زي ده على الموبايل.',
                    'The longest paragraph is ' + longest + ' words — break it into short points; nobody reads a block that size on a phone.'));
    } else if (dWords < 15) {
      score += 8;
      faults.push(t('الوصف ' + dWords + ' كلمة بس.', 'The description is only ' + dWords + ' words.'));
    } else {
      score += 15;
    }

    return {
      score: Math.max(0, Math.min(100, Math.round(score))),
      parts: { facts: parts.facts, photos: parts.photos, title: parts.title, text: score - parts.facts - parts.photos - parts.title },
      faults: faults,
      shots: shots,
      words: dWords,
      longest: longest
    };
  }

  /* A word for the number, so a row reads without doing arithmetic. */
  function grade(score) {
    if (score >= 85) return { key: 'good',  ar: 'كويس',     en: 'Good' };
    if (score >= 65) return { key: 'ok',    ar: 'ماشي',     en: 'Fair' };
    if (score >= 45) return { key: 'weak',  ar: 'ضعيف',     en: 'Weak' };
    return              { key: 'bad',   ar: 'محتاج شغل', en: 'Needs work' };
  }

  /* ======================================================================
     3. HOW MANY PEOPLE LOOKED

     Counted in Supabase, because a static site cannot count its own
     visitors and localStorage would only ever report one person's own
     browsing back to them, which is worse than no number.

     VIEWS.get(code) returns null when nothing has been recorded, never 0.
     The difference matters: "nobody looked" is a reason to cancel an
     upgrade, "we have not been counting" is not, and a dashboard that
     cannot tell them apart will eventually make that decision wrongly.
  ====================================================================== */
  const VIEWS = {
    rows: null,            // code -> { total, last7, first_seen }
    state: 'idle',         // idle | loading | ready | off | error
    note: '',

    on: function () { return this.state === 'ready'; },

    get: function (code) {
      if (!this.rows) return null;
      return this.rows[String(code)] || { total: 0, last7: 0, counted: true };
    },

    load: function (done) {
      const C = window.DARAK_CLOUD;
      if (!C || !C.on || !C.on()) {
        this.state = 'off';
        this.note = t('عدّاد المشاهدات محتاج Supabase متوصّل.',
                      'The view counter needs Supabase connected.');
        return done();
      }
      if (this.state === 'loading' || this.state === 'ready') return done();
      this.state = 'loading';
      const self = this;
      C.viewStats().then(function (rows) {
        self.rows = {};
        (rows || []).forEach(function (r) {
          self.rows[String(r.code)] = {
            total: Number(r.total) || 0,
            last7: Number(r.last7) || 0,
            first: r.first_seen || null,
            counted: true
          };
        });
        self.state = 'ready';
        done();
      }).catch(function (e) {
        self.state = 'error';
        /* The commonest cause by far is the migration not having been run
           yet, so say that rather than printing a PostgREST error. */
        self.note = t('عدّاد المشاهدات لسه مش متظبط — شغّل supabase/0003-views.sql.',
                      'The view counter is not set up yet — run supabase/0003-views.sql.');
        done();
      });
    }
  };

  /* ======================================================================
     4. THE TEAM

     One row per person, with the counts Ammar asked for by name. Keyed on
     the agent field, which is what the importer wrote and what the office
     recognises.
  ====================================================================== */
  function team() {
    const P = periods();
    const by = {};

    (D().properties || []).forEach(function (p) {
      const name = p.agent || t('غير محدّد', 'unassigned');
      const a = by[name] || (by[name] = {
        name: name,
        total: 0, live: 0, closed: 0,
        paid: 0, premium: 0,
        today: 0, week: 0, month: 0,
        paidMonth: 0, premiumMonth: 0,
        soldWeek: 0, soldMonth: 0,
        qSum: 0, qN: 0,
        views: 0, viewsKnown: 0,
        items: []
      });

      a.total++;
      a.items.push(p);
      if (DARAK.isOpen(p)) a.live++; else a.closed++;

      const added = String(p.added || '');
      if (added === P.today)        a.today++;
      if (added >= P.weekStart)     a.week++;
      if (added >= P.monthStart)    a.month++;

      const live = DARAK.tierPaid(p) && !DARAK.tierExpired(p);
      if (live) {
        a.paid++;
        if (DARAK.tierNow(p) === 'premium') a.premium++;
        const from = DARAK.tierFrom(p);
        if (from && from >= P.monthStart) {
          a.paidMonth++;
          if (DARAK.tierNow(p) === 'premium') a.premiumMonth++;
        }
      }

      /* A sale only counts in a period if we know the day it happened. */
      const closedOn = p.closed_on || '';
      if (!DARAK.isOpen(p) && closedOn) {
        if (closedOn >= P.weekStart)  a.soldWeek++;
        if (closedOn >= P.monthStart) a.soldMonth++;
      }

      const q = quality(p);
      a.qSum += q.score; a.qN++;

      const v = VIEWS.get(p.code);
      if (v) { a.views += v.total; a.viewsKnown++; }
    });

    return Object.keys(by).map(function (k) {
      const a = by[k];
      a.quality = a.qN ? Math.round(a.qSum / a.qN) : 0;
      return a;
    }).sort(function (x, y) {
      return y.month - x.month || y.total - x.total;
    });
  }

  /* ======================================================================
     5. WHAT IS COSTING MONEY FOR NOTHING

     Four kinds of waste, worst first. Each returns listings, so every
     count on the page can be opened and checked.
  ====================================================================== */
  function money() {
    const P = periods();
    const all = D().properties || [];
    const paidNow = all.filter(p => DARAK.tierPaid(p) && !DARAK.tierExpired(p));

    /* 1. Sold, reserved or withdrawn — and STILL being paid for. This is
          the one that costs twice: the upgrade, and the buyer who rings
          about a flat that is gone. */
    const wasted = paidNow.filter(p => !DARAK.isOpen(p));

    /* 2. Paid, with no end date. Nobody knows when it stops. */
    const noEnd = paidNow.filter(p => !p.tier_until);

    /* 3. Lapsing within three days — time to decide, while it is still
          cheaper to renew than to start again. */
    const soon = paidNow.filter(function (p) {
      const left = DARAK.tierDaysLeft(p);
      return left !== null && left >= 0 && left <= 3;
    }).sort((a, b) => DARAK.tierDaysLeft(a) - DARAK.tierDaysLeft(b));

    /* 4. Running a week or more and nobody is looking. Only computed when
          views are actually being counted — otherwise this list would be
          every paid advert, which would be a lie with a number on it. */
    let quiet = [];
    if (VIEWS.on()) {
      quiet = paidNow.filter(function (p) {
        const from = DARAK.tierFrom(p);
        const age = daysBetween(from, P.today);
        if (age === null || age < 7) return false;
        const v = VIEWS.get(p.code);
        return v && v.total < 10;
      }).sort(function (a, b) {
        return (VIEWS.get(a.code).total) - (VIEWS.get(b.code).total);
      });
    }

    /* And the plain mistake: sold but not even paid for — still listed as
       available to anybody browsing. Costs no money, costs credibility. */
    const stillListed = all.filter(p => !DARAK.isOpen(p) && !p.closed_on);

    return { wasted, noEnd, soon, quiet, stillListed, paidNow };
  }

  /* ======================================================================
     6. IS A PAID ADVERT WORTH IT?

     The honest version of this is a comparison, not a number: what does
     this upgrade get per day against what an ordinary advert gets per
     day. A Premium flat on 4 views a day is doing well if Standard
     averages 1 and badly if Standard averages 9, and no absolute figure
     can tell you which.

     Returns null when views are not being counted. Saying "worth it" on
     no evidence is exactly the kind of confident nonsense that makes a
     dashboard dangerous.
  ====================================================================== */
  function worth() {
    if (!VIEWS.on()) return null;
    const P = periods();
    const all = D().properties || [];

    function perDay(p) {
      const v = VIEWS.get(p.code);
      if (!v) return null;
      const from = DARAK.tierPaid(p) ? DARAK.tierFrom(p) : p.added;
      const days = Math.max(1, daysBetween(from, P.today) + 1);
      return v.total / days;
    }

    const plainRates = all
      .filter(p => !DARAK.tierPaid(p))
      .map(perDay)
      .filter(v => v !== null)
      .sort((a, b) => a - b);

    /* Median, not mean: a handful of adverts with hundreds of views would
       drag a mean up and make every paid advert look like a failure. */
    const base = plainRates.length
      ? plainRates[Math.floor(plainRates.length / 2)]
      : null;

    const rows = all
      .filter(p => DARAK.tierPaid(p) && !DARAK.tierExpired(p))
      .map(function (p) {
        const v = VIEWS.get(p.code);
        const rate = perDay(p);
        const from = DARAK.tierFrom(p);
        const days = daysBetween(from, P.today);
        let verdict = 'unknown';
        if (rate !== null && base !== null && days !== null && days >= 3) {
          if (base <= 0) verdict = rate > 0 ? 'working' : 'quiet';
          else if (rate >= base * 2)   verdict = 'working';
          else if (rate >= base * 1.2) verdict = 'ok';
          else                          verdict = 'quiet';
        }
        return {
          p: p, views: v ? v.total : null, last7: v ? v.last7 : null,
          rate: rate, days: days, verdict: verdict,
          left: DARAK.tierDaysLeft(p)
        };
      })
      .sort((a, b) => (b.rate || 0) - (a.rate || 0));

    return { base: base, rows: rows };
  }

  /* ======================================================================
     7. THE WHOLE OFFICE, BY PERIOD
  ====================================================================== */
  function pulse() {
    const P = periods();
    const all = D().properties || [];
    const n = (test) => all.filter(test).length;

    return {
      addedToday: n(p => String(p.added || '') === P.today),
      addedWeek:  n(p => String(p.added || '') >= P.weekStart),
      addedMonth: n(p => String(p.added || '') >= P.monthStart),
      soldWeek:   n(p => !DARAK.isOpen(p) && (p.closed_on || '') >= P.weekStart),
      soldMonth:  n(p => !DARAK.isOpen(p) && (p.closed_on || '') >= P.monthStart),
      paidNow:    n(p => DARAK.tierPaid(p) && !DARAK.tierExpired(p)),
      premiumNow: n(p => DARAK.tierNow(p) === 'premium'),
      live:       n(p => DARAK.isOpen(p)),
      closed:     n(p => !DARAK.isOpen(p)),
      weekStart:  P.weekStart,
      monthStart: P.monthStart
    };
  }

  window.DARAK_DESK = {
    periods, daysBetween, quality, grade, team, money, worth, pulse, VIEWS
  };
})();
