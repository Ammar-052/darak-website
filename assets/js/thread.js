/* =============================================================================
   DARAK — THE CONVERSATION ABOUT ONE REQUEST
   دارك — المحادثة حول طلب واحد
   =============================================================================

   An owner offers a flat. Somebody at Darak needs to ask whether the 140 m²
   is the built area or the net, whether the developer has really been paid
   to date, and whether the photographs are of this flat or the neighbour's.
   Until now there was nowhere to ask: the request arrived as a WhatsApp
   message and the answer went back as another one, and three days later
   nobody could say what had been agreed about which flat.

   This is that conversation, kept against the request it is about.

   WHY ONE FILE AND NOT TWO
   Both ends of it -- owners.html and staff.html -- show the same thread and
   want the same things: bubbles in order, whose is whose, a box to write in,
   and an honest face when the network is down. The only difference is who
   you are and which two functions to call. So this takes those as arguments
   and everything else is shared, because a chat rendered twice is a chat
   that disagrees with itself by the end of the month.

   WHO YOU ARE IS NOT DECIDED HERE
   `me` only decides which side of the card a bubble sits on. The `sender`
   stored against a message is written by Postgres -- see post_owner_message
   in supabase/schema.sql -- precisely so that a browser cannot post as the
   other party. Nothing in this file is a security boundary and nothing in
   this file pretends to be.
   ========================================================================== */

window.DARAK_THREAD = (function () {
  'use strict';

  function ar() { return !!(window.I18N && I18N.lang === 'ar'); }

  const T = {
    empty_staff: { ar: 'لا رسائل بعد. اسأل المالك عمّا تحتاج التأكد منه.',
                   en: 'No messages yet. Ask the owner whatever you need to check.' },
    empty_owner: { ar: 'لا رسائل بعد. اكتب لنا إن كان لديك ما تضيفه عن الوحدة.',
                   en: 'No messages yet. Write to us if there is anything to add about the unit.' },
    placeholder_staff: { ar: 'اسأل المالك… مثلاً: هل الـ140 م² مساحة البناء أم الصافي؟',
                         en: 'Ask the owner… e.g. is the 140 m² the built area or the net?' },
    placeholder_owner: { ar: 'اكتب ردّك لدارك…', en: 'Write your reply to Darak…' },
    send:    { ar: 'أرسل', en: 'Send' },
    sending: { ar: 'جارٍ الإرسال…', en: 'Sending…' },
    loading: { ar: 'جارٍ التحميل…', en: 'Loading…' },
    them_staff: { ar: 'المالك', en: 'The owner' },
    them_owner: { ar: 'دارك', en: 'Darak' },
    me:      { ar: 'أنت', en: 'You' },
    write_first: { ar: 'اكتب الرسالة أولاً.', en: 'Write the message first.' },
    offline: { ar: 'تعذّر تحميل الرسائل. تحقّق من الاتصال وحاول مرة أخرى.',
               en: 'The messages could not be loaded. Check the connection and try again.' },
    nosend:  { ar: 'لم تُرسَل الرسالة. حاول مرة أخرى.',
               en: 'That message did not send. Try again.' },
    retry:   { ar: 'أعد المحاولة', en: 'Try again' },
    gone:    { ar: 'هذا الطلب لم يُعد موجوداً على الخادم.',
               en: 'This request is no longer on the server.' }
  };

  function t(key) {
    const o = T[key];
    if (!o) return '';
    return ar() ? o.ar : o.en;
  }

  function esc(s) {
    return (window.DARAK && DARAK.esc) ? DARAK.esc(s) : String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* A time an owner can read. Today's messages get a clock, older ones get
     a date: "14:20" on its own is a lie by Thursday. */
  function stamp(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return '';
    const sameDay = d.toDateString() === new Date().toDateString();
    const time = d.toLocaleTimeString(ar() ? 'ar-EG' : 'en-GB',
      { hour: '2-digit', minute: '2-digit' });
    if (sameDay) return time;
    const day = (window.I18N && I18N.date) ? I18N.date(iso) : d.toLocaleDateString();
    return day + ' · ' + time;
  }

  function bubble(m, me) {
    const mine = m.sender === me;
    const who = mine ? t('me')
      : (me === 'staff' ? t('them_staff') : t('them_owner'));
    /* The staff author's email, when there is one and it is not you. An
       owner asking "who told me that?" three weeks later deserves a name,
       and "Darak" is not a name. */
    const name = (!mine && m.sender === 'staff' && m.author) ? m.author : who;
    return '' +
      '<li class="thread__msg thread__msg--' + (mine ? 'mine' : 'theirs') + '">' +
        '<div class="thread__who">' + esc(name) +
          '<time class="thread__at">' + esc(stamp(m.created_at)) + '</time>' +
        '</div>' +
        '<div class="thread__body">' + esc(m.body) + '</div>' +
      '</li>';
  }

  /**
   * Put a working thread inside `host`.
   *
   * opts.load  () => Promise<array>   the messages, oldest first
   * opts.post  (text) => Promise<any> send one; falsy result means refused
   * opts.me    'owner' | 'staff'      which side of the card is yours
   * opts.onPost optional callback after a successful send
   */
  function mount(host, opts) {
    if (!host || !opts || typeof opts.load !== 'function') return null;
    const me = opts.me === 'staff' ? 'staff' : 'owner';

    host.classList.add('thread');
    host.innerHTML =
      '<ul class="thread__list" data-thread-list>' +
        '<li class="thread__note">' + esc(t('loading')) + '</li>' +
      '</ul>' +
      '<form class="thread__form" data-thread-form>' +
        '<textarea class="input thread__input" rows="2" data-thread-text ' +
          'placeholder="' + esc(t(me === 'staff' ? 'placeholder_staff' : 'placeholder_owner')) +
          '" maxlength="2000"></textarea>' +
        '<button class="btn btn--sm" type="submit" data-thread-send>' +
          esc(t('send')) + '</button>' +
        '<p class="thread__err" data-thread-err hidden></p>' +
      '</form>';

    const list = host.querySelector('[data-thread-list]');
    const form = host.querySelector('[data-thread-form]');
    const text = host.querySelector('[data-thread-text]');
    const send = host.querySelector('[data-thread-send]');
    const errb = host.querySelector('[data-thread-err]');

    function problem(msg) {
      if (!errb) return;
      errb.textContent = msg || '';
      errb.hidden = !msg;
    }

    function note(msg, retry) {
      list.innerHTML = '<li class="thread__note">' + esc(msg) +
        (retry ? ' <button class="btn btn--xs btn--ghost" type="button" ' +
                 'data-thread-retry>' + esc(t('retry')) + '</button>' : '') +
        '</li>';
      const again = list.querySelector('[data-thread-retry]');
      if (again) again.addEventListener('click', refresh);
    }

    async function refresh() {
      let rows;
      try {
        rows = await opts.load();
      } catch (e) {
        note(t('offline'), true);
        return;
      }
      if (!rows) { note(t('gone'), false); return; }
      if (!rows.length) {
        note(t(me === 'staff' ? 'empty_staff' : 'empty_owner'), false);
        return;
      }
      list.innerHTML = rows.map(function (m) { return bubble(m, me); }).join('');
      /* Newest last, so the newest is what you see. */
      list.scrollTop = list.scrollHeight;
    }

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      const body = (text.value || '').trim();
      problem('');
      if (!body) { problem(t('write_first')); text.focus(); return; }

      send.disabled = true;
      const label = send.textContent;
      send.textContent = t('sending');
      let ok = false;
      try {
        ok = await opts.post(body);
        /* PostgREST answers an insert with nothing at all when asked for
           nothing back, so "no error thrown" is the success here. An RPC
           returning false is a real refusal and is not success. */
        if (ok === undefined || ok === null) ok = true;
      } catch (ex) {
        ok = false;
      }
      send.disabled = false;
      send.textContent = label;

      if (!ok) { problem(t('nosend')); return; }
      text.value = '';
      await refresh();
      if (typeof opts.onPost === 'function') opts.onPost();
    });

    /* Ctrl/Cmd+Enter sends, because a textarea that swallows Enter is
       maddening for anybody typing two paragraphs about their flat. */
    text.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        form.dispatchEvent(new Event('submit', { cancelable: true }));
      }
    });

    refresh();
    document.addEventListener('darak:lang', function () {
      const ph = t(me === 'staff' ? 'placeholder_staff' : 'placeholder_owner');
      text.setAttribute('placeholder', ph);
      send.textContent = t('send');
      refresh();
    });

    return { refresh: refresh };
  }

  return { mount: mount };
})();
