/* =============================================================================
   DARAK — LEAD CAPTURE
   =============================================================================
   Every enquiry form on the site goes through this one file, so connecting a
   cloud backend later means changing `leads.mode` in config.js — not touching
   any page.

   WHAT HAPPENS TODAY (mode: 'local')
     1. The form is validated (Egyptian mobile format included).
     2. The lead is saved in this browser under the key "darak_leads", so a
        demo never loses an enquiry.
     3. The visitor is shown a confirmation and offered a WhatsApp hand-off
        with the whole enquiry pre-written.

   To read the saved leads at any time, open the browser console and run:
        DARAK_LEADS.list()          → array of leads
        DARAK_LEADS.exportCsv()     → downloads them as a CSV file
        DARAK_LEADS.clear()         → wipes them

   SWITCHING TO A REAL BACKEND — see README.md § "Connecting the cloud".
   ========================================================================== */

const DARAK_LEADS = (function () {
  const KEY = 'darak_leads';
  const cfg = () => window.DARAK_CONFIG.leads;

  /* ------------------------------ storage ------------------------------- */
  function list() {
    try { return JSON.parse(localStorage.getItem(KEY) || '[]'); }
    catch (e) { return []; }
  }
  function save(lead) {
    try {
      const all = list();
      all.unshift(lead);
      localStorage.setItem(KEY, JSON.stringify(all.slice(0, 500)));
    } catch (e) { /* private mode / storage full — the send still happens */ }
  }
  /** Add fields to a lead already written to storage.

      save() runs before the network send so that nothing is lost when the
      send fails, which means the stored copy is written before the owner's
      reference exists. Rather than delay the save, the stored copy is
      amended afterwards. Matched on received_at, which is this browser's
      own clock at the moment of collection and is unique in practice. */
  function stamp(lead, fields) {
    Object.assign(lead, fields);
    try {
      const all = list();
      for (let i = 0; i < all.length; i++) {
        if (all[i] && all[i].received_at === lead.received_at &&
            all[i].form === lead.form) {
          all[i] = lead;
          localStorage.setItem(KEY, JSON.stringify(all));
          return;
        }
      }
    } catch (e) { /* storage is already best-effort here */ }
  }

  function clear() { try { localStorage.removeItem(KEY); } catch (e) {} return 'cleared'; }

  function exportCsv() {
    const all = list();
    if (!all.length) { alert('No saved leads yet.'); return; }
    const cols = ['received_at', 'form', 'name', 'phone', 'email', 'purpose', 'city', 'type',
      'budget', 'beds', 'property_code', 'message', 'page', 'lang'];
    const cell = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const csv = [cols.join(',')]
      .concat(all.map(l => cols.map(c => cell(l[c])).join(',')))
      .join('\r\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'darak-leads-' + new Date().toISOString().slice(0, 10) + '.csv';
    a.click();
    URL.revokeObjectURL(a.href);
    return all.length + ' leads exported';
  }

  /* ----------------------------- validation ----------------------------- */
  // Accepts 01X XXXX XXXX (Egypt) or an international number with country code.
  function validPhone(v) {
    const d = String(v || '').replace(/[^\d+]/g, '');
    if (/^01[0125]\d{8}$/.test(d)) return true;              // 11-digit local
    if (/^(\+?20)1[0125]\d{8}$/.test(d)) return true;        // +20 form
    if (/^\+?\d{9,15}$/.test(d)) return true;                // other countries
    return false;
  }

  function validate(form) {
    let ok = true;
    form.querySelectorAll('.err').forEach(e => e.remove());
    form.querySelectorAll('.is-bad').forEach(e => e.classList.remove('is-bad'));

    form.querySelectorAll('[required]').forEach(el => {
      if (!String(el.value || '').trim()) { fail(el, I18N.t('required')); ok = false; }
    });
    const phone = form.querySelector('[name="phone"]');
    if (phone && String(phone.value).trim() && !validPhone(phone.value)) {
      fail(phone, I18N.t('bad_phone')); ok = false;
    }
    return ok;
  }

  function fail(el, msg) {
    el.classList.add('is-bad');
    const e = document.createElement('span');
    e.className = 'err';
    e.textContent = msg;
    (el.closest('.field') || el.parentNode).appendChild(e);
    if (!document.querySelector('.is-bad:focus')) el.focus();
  }

  /* ------------------------------ payload ------------------------------- */
  function collect(form, extra) {
    const data = {};
    new FormData(form).forEach((v, k) => { data[k] = typeof v === 'string' ? v.trim() : v; });
    /* "By video call" travels inside the message, so it reaches the client's
       card, the WhatsApp text and the email alike. */
    if (data.visit_how === 'video') data.message = (I18N.lang === 'ar' ? '(يفضّل المعاينة بمكالمة فيديو) ' : '(would like the viewing by video call) ') + (data.message || '');
    delete data.visit_how;
    return Object.assign({
      received_at: new Date().toISOString(),
      form: form.getAttribute('data-lead-form') || 'generic',
      page: location.pathname + location.search,
      lang: I18N.lang,
      referrer: document.referrer || ''
    }, data, extra || {});
  }

  /* --------------------------- WhatsApp text ---------------------------- */
  /* The viewing the buyer asked for, as one readable phrase. Returns ''
     when they did not ask for one, so the row is left out entirely rather
     than printing an empty "Viewing requested:" line. */
  const VISIT_TIMES = {
    any:       { ar: 'أي وقت',      en: 'any time' },
    morning:   { ar: 'صباحاً',      en: 'morning' },
    afternoon: { ar: 'بعد الظهر',   en: 'afternoon' },
    evening:   { ar: 'مساءً',       en: 'evening' }
  };

  function visitWhen(lead) {
    if (!lead || !lead.visit_date) return '';
    let when = lead.visit_date;
    try {
      if (!isNaN(new Date(lead.visit_date))) when = I18N.date(lead.visit_date);
    } catch (e) { /* keep the raw yyyy-mm-dd, which is still readable */ }
    const slot = VISIT_TIMES[lead.visit_time];
    return slot ? (when + ' — ' + I18N.pick(slot)) : when;
  }

  function whatsappText(lead) {
    const L = I18N.lang === 'ar';
    const lines = [L ? 'طلب جديد من موقع دارك' : 'New enquiry from the Darak website', ''];
    const row = (labAr, labEn, val) => { if (val) lines.push((L ? labAr : labEn) + ': ' + val); };
    row('الاسم', 'Name', lead.name);
    row('الموبايل', 'Phone', lead.phone);
    row('البريد', 'Email', lead.email);
    row('كود الوحدة', 'Unit ref', lead.property_code);
    /* A requested viewing, if they asked for one. It goes high in the
       message because it is the only part with a deadline on it. */
    row('موعد مقترح', 'Viewing requested', visitWhen(lead));
    row('الغرض', 'Purpose', lead.purpose && DARAK.label(DARAK.data().purposes, lead.purpose));
    row('المدينة', 'City', lead.city && DARAK.label(DARAK.data().cities, lead.city));
    row('النوع', 'Type', lead.type && DARAK.typeLabel(lead.type));
    row('الميزانية', 'Budget', lead.budget && I18N.money(lead.budget));
    row('غرف', 'Bedrooms', lead.beds);
    row('الصور المرفقة', 'Photos attached', lead.photos);
    if (lead.message) { lines.push(''); lines.push(lead.message); }
    return lines.join('\n');
  }

  /* ------------------------------ senders ------------------------------- */

  /* THE SHARED DATABASE COMES FIRST, AND IS NOT A `mode`.

     The modes below are each one place a copy of a lead can be posted. The
     database is different in kind: it is where the request LIVES, where the
     team queue reads from, and where the owner's thread hangs. So it runs
     for every form whenever it is configured, and the chosen mode still
     runs afterwards -- somebody who wants an email as well as a row should
     get both.

     An owner's request goes to `requests` and comes back with the token
     that is their only way to see it again. Everything else is an enquiry. */
  async function toCloud(form, lead) {
    if (!window.DARAK_CLOUD || !DARAK_CLOUD.on()) return null;
    const isUnit = form.getAttribute('data-lead-form') === 'list-unit';
    if (!isUnit) {
      /* A random id the customer keeps: with it, and only with it, My space
         can ask where this request has got to. */
      const me = window.DARAK_ME;
      if (me) lead.track = me.newTrack();
      await DARAK_CLOUD.sendEnquiry(lead);
      if (me) me.track(lead.track, lead.property_code);
      return { kind: 'enquiry', track: lead.track };
    }
    const row = await DARAK_CLOUD.sendRequest(lead);
    return row ? { kind: 'request', ref: row.ref, token: row.token } : null;
  }

  async function send(lead) {
    const c = cfg();

    if (c.mode === 'formspree' && c.formspree_id) {
      const r = await fetch('https://formspree.io/f/' + c.formspree_id, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(lead)
      });
      if (!r.ok) throw new Error('formspree ' + r.status);
      return 'sent';
    }

    if (c.mode === 'sheets' && c.sheets_url) {
      // Google Apps Script web apps don't send CORS headers, so this is a
      // fire-and-forget post: the row lands in the sheet, the browser can't
      // read the reply. See README for the 12-line script.
      await fetch(c.sheets_url, {
        method: 'POST', mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(lead)
      });
      return 'sent';
    }

    if (c.mode === 'supabase' && c.supabase.url && c.supabase.anon_key) {
      const r = await fetch(c.supabase.url.replace(/\/$/, '') + '/rest/v1/' + c.supabase.table, {
        method: 'POST',
        headers: {
          apikey: c.supabase.anon_key,
          Authorization: 'Bearer ' + c.supabase.anon_key,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal'
        },
        body: JSON.stringify(lead)
      });
      if (!r.ok) throw new Error('supabase ' + r.status);
      return 'sent';
    }

    if (c.mode === 'custom' && c.custom_endpoint) {
      const r = await fetch(c.custom_endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(lead)
      });
      if (!r.ok) throw new Error('endpoint ' + r.status);
      return 'sent';
    }

    return 'local';   // no backend configured yet
  }

  /* -------------------------------- photos ------------------------------ */
  /* A form may carry a photo picker (assets/js/photos.js). The site is
     static, so there is nowhere to upload to -- instead the photos are sent
     the way an Egyptian owner would send them anyway: handed to WhatsApp
     through the phone's own share sheet, with the enquiry text alongside.
     On a desktop, where there is no share sheet, they are saved numbered so
     they can be dragged into the chat. Either way the page says plainly
     which of the two just happened. */
  function pickerOf(form) {
    const el = form.querySelector('[data-photo-picker]');
    return el && el.__darakPicker;
  }

  function photoButtons(form, lead) {
    const pick = pickerOf(form);
    if (!pick || !pick.count()) return '';
    const n = pick.count();
    const able = DARAK_PHOTOS.canShare(pick.asFiles().slice(0, 1));
    return '<div class="sendshots">' +
      '<button type="button" class="btn btn--wa btn--sm" data-send-shots>' +
        DARAK.icon('whatsapp') + I18N.t(able ? 'shots_share' : 'shots_save').replace('%n', n) +
      '</button>' +
      '<p class="sendshots__note">' + I18N.t(able ? 'shots_share_note' : 'shots_save_note') + '</p>' +
    '</div>';
  }

  function wirePhotoButton(box, form, lead) {
    const btn = box.querySelector('[data-send-shots]');
    if (!btn) return;
    const pick = pickerOf(form);
    btn.addEventListener('click', async () => {
      const files = pick.asFiles();
      btn.disabled = true;
      const shared = await DARAK_PHOTOS.share(
        files,
        I18N.lang === 'ar' ? 'صور الوحدة' : 'Unit photos',
        whatsappText(lead));
      btn.disabled = false;
      if (!shared) {
        DARAK_PHOTOS.save(pick.files());
        DARAK.toast(I18N.t('shots_saved'));
      }
    });
  }

  /* ------------------------------ success UI ---------------------------- */
  /* An owner's submission, kept so owners.html can show it back to them.
     This is the ONLY place that writes those records. It is device-local
     and holds nothing that was not typed into this browser; the long note
     at the top of account.js explains why it cannot be otherwise on a
     static site. */
  function rememberForOwner(form, lead, state, cloud) {
    if (!window.DARAK_ACCOUNT) return null;
    /* Only the "list your unit" form. A buyer's enquiry is not a unit and
       has no business in the owner area. */
    if (form.getAttribute('data-lead-form') !== 'list-unit') return null;
    const pick = pickerOf(form);
    const D = DARAK.data();
    /* Labels, not the ids they are stored under. An owner reading their own
       record should see "Apartment \u00b7 Madinaty \u00b7 Group B8", not
       "apartment \u00b7 madinaty \u00b7 B8". */
    const bits = [
      lead.type && DARAK.typeLabel(lead.type),
      lead.area && (I18N.num(lead.area) + ' m\u00b2'),
      lead.city && DARAK.label(D.cities, lead.city),
      lead.phase && DARAK.label(D.phases, lead.phase)
    ].filter(Boolean).join(' \u00b7 ');
    return DARAK_ACCOUNT.rememberUnit({
      phone: lead.phone,
      name: lead.name,
      summary: bits || (lead.message || '').slice(0, 120),
      photos: pick ? pick.count() : 0,
      /* Whether it actually reached us, not whether the form was filled in.
         With no lead endpoint configured every submission is 'local', and
         telling an owner it was "sent" would be the one lie this whole
         area is built to avoid. A row in the shared database is the
         strongest possible version of "it reached us". */
      sent: state === 'sent' || !!(cloud && cloud.kind === 'request'),
      /* The reference the database gave it, and the token that is this
         owner's only way back to their own thread. Both are kept on this
         device and nowhere else; losing them means losing the way back,
         which is why the reference is also shown to them to write down. */
      ref: cloud && cloud.ref,
      token: cloud && cloud.token
    });
  }

  /* The owner has just described their own flat and pressed a button. The
     danger in this exact moment is that they walk away believing it is now
     on the site -- and tell a buyer so. It is not: it is a request, and a
     consultant has to check the unit before anything is published. Say it
     here, in the panel they are already reading, not only on a page they
     may never open. owners.html and staff.html use the same wording. */
  function notAListing() {
    return '<p class="form-ok__stage">' + (I18N.lang === 'ar'
      ? '<b>هذا طلب إدراج، وليس إعلاناً بعد.</b> سيتصل بك مستشار ليؤكّد الوحدة '
        + 'والسعر والأوراق، ولا تظهر على الموقع قبل ذلك.'
      : '<b>This is a request to list, not a listing yet.</b> A consultant will '
        + 'call to confirm the unit, the price and the papers. Nothing appears '
        + 'on the site before that.') + '</p>';
  }

  function showSuccess(form, lead, state, mine, cloud) {
    const box = form.parentNode.querySelector('.form-ok') ||
                document.querySelector('[data-lead-ok]');
    const waHref = DARAK.waLink(whatsappText(lead));
    const isUnit = form.getAttribute('data-lead-form') === 'list-unit';

    if (box) {
      box.innerHTML =
        '<b>' + I18N.t(state === 'local' && !cloud ? 'lead_wait_title' : 'lead_ok_title') + '</b>' +
        '<p>' + I18N.t(state === 'local' && !cloud ? 'lead_wait_body' : 'lead_ok_body') + '</p>' +
        (isUnit ? notAListing() : '') +
        /* The reference is what lets an owner ask about this unit later
           without describing it all over again. */
        (mine ? '<p class="form-ok__ref">' + (I18N.lang === 'ar'
            ? ('كود وحدتك: <b>' + DARAK.esc(mine.ref) + '</b> — اذكره عند التواصل، أو تابعها في ')
            : ('Your reference: <b>' + DARAK.esc(mine.ref) + '</b> — quote it when you contact us, or follow it in ')) +
          '<a href="owners.html">' + (I18N.lang === 'ar' ? 'منطقة المُلّاك' : 'the owner area') + '</a>.</p>' : '') +
        '<div class="form-ok__go">' + (cloud && cloud.track ? '<a class="btn btn--sm" href="my.html">' + DARAK.icon('user') +
          (I18N.lang === 'ar' ? 'تابع طلبك في مساحتي' : 'Follow it in My space') + '</a> ' : '') +
        (window.DARAK_CONFIG.leads.also_whatsapp
          ? '<a class="btn btn--wa btn--sm" href="' + waHref + '" target="_blank" rel="noopener">' +
            DARAK.icon('whatsapp') + I18N.t('lead_wa') + '</a>'
          : '') + '</div>' +
        photoButtons(form, lead);
      box.setAttribute('data-show', 'true');
      wirePhotoButton(box, form, lead);
      DARAK.hydrateIcons(box);
      form.hidden = true;
      box.scrollIntoView({ block: 'center', behavior: 'smooth' });
    } else {
      DARAK.toast(I18N.t('lead_ok_title'));
      form.reset();
    }
  }

  /* -------------------------------- submit ------------------------------ */
  async function submit(form, extra) {
    if (!validate(form)) return false;

    const btn = form.querySelector('[type="submit"]');
    const original = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.textContent = I18N.t('sending'); }

    const pick = pickerOf(form);
    if (pick) extra = Object.assign({}, extra, { photos: pick.count() });

    const lead = collect(form, extra);
    save(lead);                      // always keep a local copy first

    /* The shared database first, because its answer carries the reference
       and the token everything afterwards is built on. It is attempted
       before the chosen mode so that a broken Formspree ID cannot stop a
       request reaching the queue. */
    let cloud = null;
    try {
      cloud = await toCloud(form, lead);
    } catch (err) {
      /* The local copy is already saved and the WhatsApp hand-off still
         works, so this is a degraded send rather than a lost one. Say so
         once, in the console, where the person who can fix it will look. */
      console.warn('[Darak] the shared database refused this one:', err);
    }

    let state = cloud ? 'sent' : 'local';
    try {
      const mode = await send(lead);
      if (mode === 'sent') state = 'sent';
    } catch (err) {
      console.warn('[Darak] lead send failed, kept locally:', err);
      if (!cloud) DARAK.toast(I18N.t('lead_err'));
    }

    if (btn) { btn.disabled = false; btn.innerHTML = original; }

    /* Record an owner's unit before the success panel is drawn, so the
       reference the panel shows is the one owners.html will show too. */
    const mine = rememberForOwner(form, lead, state, cloud);

    /* Tie the two records together. The owner's unit record carries only a
       reference and a one-line summary; everything they actually typed --
       area, floor, what the developer has been paid -- is in the lead. The
       team page needs both to turn an approved request into a listing, and
       a shared reference is the whole of what makes that possible. */
    if (mine) stamp(lead, { unit_ref: mine.ref });

    showSuccess(form, lead, state, mine, cloud);
    return true;
  }

  /* A warning goes the moment its box is put right, not at the next press:
     a corrected number with "enter a valid number" still under it reads as
     still wrong. */
  function clears(e) {
    const el = e.target;
    if (!el.classList || !el.classList.contains('is-bad') || !el.closest('form[data-lead-form]')) return;
    if (!String(el.value || '').trim() || (el.name === 'phone' && !validPhone(el.value))) return;
    el.classList.remove('is-bad');
    (el.closest('.field') || el.parentNode).querySelectorAll('.err').forEach(x => x.remove());
  }

  /* Wire every <form data-lead-form="..."> on the page automatically. */
  function init() {
    document.addEventListener('input', clears);
    document.addEventListener('change', clears);
    // turn every <div data-photo-picker> on the page into a working picker
    if (window.DARAK_PHOTOS) DARAK_PHOTOS.mountAll(document);

    document.querySelectorAll('form[data-lead-form]').forEach(form => {
      form.setAttribute('novalidate', '');
      form.addEventListener('submit', e => {
        e.preventDefault();
        const extra = {};
        if (form.dataset.propertyCode) extra.property_code = form.dataset.propertyCode;
        submit(form, extra);
      });
    });
  }

  return { init, submit, list, clear, exportCsv, validPhone, whatsappText, visitWhen };
})();

window.DARAK_LEADS = DARAK_LEADS;
