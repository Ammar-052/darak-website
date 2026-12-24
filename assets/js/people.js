/* =============================================================================
   DARAK — WHO MAY OPEN THE TOOLS
   دارك — مين بيقدر يفتح الأدوات
   =============================================================================

   Ammar, in the voice note:

     "فين بقى اليوزر؟ ... احنا محتاجين الميل والباسورد ... كل ميل بيخش
      هيبقى فيه اللوج بتاعه، ودخل عمل ايه، دخل امتى وخرج امتى ... مش
      محتاجين رمز الفريق"

   and, on the password:

     "هو مش هيدخل يكتب لي الايميل الشخصي بتاعه والباسورد الشخصي بتاعه،
      لا هو لازم يكون الباسورد موحد، او على الاقل الباسورد يكون معروف
      ان ده مش باسورد الايميل، ده باسورد الموقع."

   So: one password for the site, shared and known to the team — and a
   NAME in front of it, so the thing that gets written down is a person
   and not the word "somebody".

   -----------------------------------------------------------------------
   WHY NAMES AND NOT EMAIL ADDRESSES
   -----------------------------------------------------------------------

   The obvious version of this file is a list of fourteen work email
   addresses. It would also be a list of fourteen work email addresses
   published on a public website, downloaded by every visitor and every
   crawler, for no gain: the password is the same whichever one you pick,
   so the address is doing nothing but identifying the person — and a
   name does that, in the language the log is read in.

   The addresses still exist, in supabase/0005-invites.sql, and they are
   what a real per-person account will be built on the day those accounts
   exist. This file is the other half of the same list, kept in step with
   it by hand. If a person is added there, add them here.

   -----------------------------------------------------------------------
   WHAT THIS IS NOT
   -----------------------------------------------------------------------

   Picking a name is not proving you are that person. Anybody who knows
   the site password can pick any name in this list, and nothing in a
   static site can stop them. That is a real weakness and it is written
   here rather than hidden: it is the difference between a log that can be
   wrong and a log that is empty, and today the log is empty.

   The day each person has their own account, `agent` below stops being a
   choice in a dropdown and starts being a fact in a signed token.
   ========================================================================== */

window.DARAK_PEOPLE = (function () {
  'use strict';

  /* `agent` is the exact string the importer wrote into each listing's
     agent field — spacing and capitalisation included. It is the join
     between a person and their adverts. Spelled differently here, their
     numbers on the team tab silently read as zero, which looks like a
     person who sold nothing rather than a typo. Copied from
     supabase/0005-invites.sql; change both or neither. */
  let LIST = [
    { id: 'ammar',   ar: 'عمار وليد يونس',  en: 'Ammar Walid Younis', agent: null,                 role: 'owner'   },
    { id: 'hisham',  ar: 'هشام سليم',       en: 'Hisham Salim',       agent: 'Hisham Salim',       role: 'agent'   },
    { id: 'osama',   ar: 'أسامة دارك',      en: 'Osama Darak',        agent: 'Osama Darak',        role: 'agent'   },
    { id: 'mohamed', ar: 'محمد صلاح',       en: 'Mohamed Salah',      agent: 'mohamed salah',      role: 'agent'   },
    { id: 'rana',    ar: 'رنا دارك',        en: 'Rana Darak',         agent: 'Rana Darak',         role: 'agent'   },
    { id: 'mostafa', ar: 'مصطفى عز',        en: 'Mostafaa Eazz',      agent: 'Mostafaa Eazz',      role: 'agent'   },
    { id: 'eltory',  ar: 'محمد الطوري',     en: 'Mohamed El-Tory',    agent: 'محمد   الطوري',      role: 'agent'   },
    { id: 'yasser',  ar: 'ياسر عبد الحميد', en: 'Yasser Abdelhameed', agent: 'Yasser Abdelhameed', role: 'agent'   },
    { id: 'mansour', ar: 'أحمد منصور',      en: 'Ahmed Mansor',       agent: 'Ahmed Mansor',       role: 'agent'   },
    { id: 'eslam',   ar: 'إسلام سلام',      en: 'Eslam Sallam',       agent: 'Eslam Sallam',       role: 'agent'   },
    { id: 'basmala', ar: 'بسملة دارك',      en: 'Basmala Darak',      agent: 'Basmala Darak',      role: 'agent'   },
    { id: 'rima',    ar: 'ريما دارك',       en: 'Rima Darak',         agent: 'Rima Darak',         role: 'agent'   },
    { id: 'nasr',    ar: 'أحمد نصر',        en: 'Ahmed Nasr',         agent: 'Ahmed Nasr',         role: 'agent'   },
    { id: 'dalia',   ar: 'داليا دارك',      en: 'Dalia Darak',        agent: 'Dalia Darak',        role: 'agent'   }
  ];

  /* The owner adds and removes people from the team page (supabase/0017), so
     the list above is only what the page starts with. The real one comes from
     the database, and the last answer is kept so the next visit starts right. */
  const BASE = LIST;            // somebody who left still has adverts
  const KEEP = 'darak.people';
  function use(rows) {
    if (!Array.isArray(rows) || !rows.length) return false;
    LIST = rows.map(function (p) { return { id: p.id, ar: p.ar, en: p.en, agent: p.agent || null, role: p.role || 'agent', boss: !!p.boss }; });
    return true;
  }
  try { use(JSON.parse(localStorage.getItem(KEEP) || 'null')); } catch (e) { }
  function refresh() {
    const C = window.DARAK_CLOUD;
    if (!C || !C.deskNames) return Promise.resolve(false);
    return C.deskNames().then(function (rows) {
      if (!use(rows)) return false;
      try { localStorage.setItem(KEEP, JSON.stringify(rows)); } catch (e) { }
      return true;
    });
  }

  function all() { return LIST.slice(); }

  function byId(id) {
    const want = String(id || '').trim().toLowerCase();
    if (!want) return null;
    for (let i = 0; i < LIST.length; i++) {
      if (LIST[i].id === want) return LIST[i];
    }
    return null;
  }

  /** The name to show, in the language the page is in. */
  function name(person) {
    if (!person) return '';
    const ar = !!(window.I18N && I18N.lang === 'ar');
    return (ar ? person.ar : person.en) || person.en || person.ar || person.id;
  }

  /** The name behind a listing's `agent` field, which the import wrote in
      English letters whatever the language of the page. */
  function agent(label) {
    const key = function (s) { return String(s || '').trim().replace(/\s+/g, ' ').toLowerCase(); }, want = key(label);
    if (!want) return '';
    if (want === 'darak for real estate') return window.I18N && I18N.lang === 'ar' ? 'المكتب' : 'The office';
    const p = LIST.concat(BASE).filter(function (x) { return key(x.agent) === want || key(x.en) === want; })[0];
    return p ? name(p) : String(label);
  }

  /** Sorted for a dropdown: alphabetical in whichever script is showing,
      so the list does not reshuffle meaninglessly between languages but
      is always findable by eye in the one on screen. */
  function sorted() {
    const ar = !!(window.I18N && I18N.lang === 'ar');
    const loc = ar ? 'ar-EG' : 'en-GB';
    return all().sort(function (a, b) {
      return String(ar ? a.ar : a.en).localeCompare(String(ar ? b.ar : b.en), loc);
    });
  }

  /** Fill a <select> with the team. Keeps whatever was already chosen if
      that person is still on the list — relanguaging the page rebuilds
      the options, and losing the choice mid-sign-in is maddening. */
  function fillSelect(sel, chosen) {
    if (!sel) return;
    const keep = chosen || sel.value || '';
    const ar = !!(window.I18N && I18N.lang === 'ar');
    sel.innerHTML = '';
    const first = document.createElement('option');
    first.value = '';
    first.textContent = ar ? 'اختر اسمك' : 'Choose your name';
    sel.appendChild(first);
    sorted().forEach(function (p) {
      const o = document.createElement('option');
      o.value = p.id;
      o.textContent = name(p);
      sel.appendChild(o);
    });
    if (keep && byId(keep)) sel.value = keep;
  }

  return { all: all, refresh: refresh, byId: byId, name: name, agent: agent, sorted: sorted, fillSelect: fillSelect };
})();
