/* =============================================================================
   call.js -- A VIDEO CALL INSIDE THE SITE (supabase/0017)

   Ammar: "نفتح فيديو كول على نسخة الفريق بدل زووم."

     call.html          the team, signed in: an office meeting, or a call with
                        a client that makes a link to send
     join.html#<id>     the client: a name and one button, no account, no app

   Picture and sound go straight from one browser to the other (WebRTC). The
   database only says who may come in and who is inside; Supabase's own
   message channel carries the introduction. Nothing is recorded unless
   somebody on the team presses Record and everybody in the call agrees
   (call-rec.js), and then only on that person's own device.

   What it cannot do: some mobile networks and company firewalls refuse a
   direct connection, and getting around that needs a paid relay server. When
   it happens the page says so in words and offers WhatsApp instead.
   ========================================================================== */
(function () {
  'use strict';
  const C = window.DARAK_CLOUD;
  const host = document.getElementById('call');
  if (!host) return;
  const GUEST = document.body.hasAttribute('data-callguest');
  const MAX = 6;
  const $ = function (s, r) { return (r || document).querySelector(s); };
  function ar() { return I18N.lang === 'ar'; }
  function T(a, e) { return ar() ? a : e; }
  /* The team reads everyday Arabic; a client reads the customer site's. */
  function G(team, client) { return GUEST ? client : team; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function nm(p) { return p ? T(p.ar || p.en, p.en || p.ar) || '' : ''; }
  const P = {
    mic: '<rect x="9" y="2" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v4"/>',
    micoff: '<path d="M9 9v2a3 3 0 0 0 5 2.2M15 10V5a3 3 0 0 0-5.8-1"/><path d="M5 11a7 7 0 0 0 11 5.7M19 11a7 7 0 0 1-.6 2.8"/><path d="M12 18v4"/><path d="m2 2 20 20"/>',
    video: '<rect x="2" y="6" width="13" height="12" rx="2"/><path d="m15 11 7-4v10l-7-4Z"/>',
    videooff: '<path d="M15 13v3a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2"/><path d="M9.5 6H13a2 2 0 0 1 2 2v3l7-4v10"/><path d="m2 2 20 20"/>',
    screen: '<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/><path d="m9 11 3-3 3 3M12 8v6"/>',
    share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
    users: '<path d="M17 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9.5" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.8M16 3.2a4 4 0 0 1 0 7.6"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"/>',
    flip: '<path d="M4 8h3l1.5-2.5h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z"/><path d="M8.6 12.2a3.6 3.6 0 0 1 6.4-.6M15.4 14.3a3.6 3.6 0 0 1-6.4.6"/><path d="M15.2 9.6v2.2H13M8.8 16.9v-2.2H11"/>',
    building: '<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M9 7.5h1.5M13.5 7.5H15M9 11.5h1.5M13.5 11.5H15M10 21v-4.5h4V21"/>',
    end: '<path d="M3 15.5c5-5 13-5 18 0l-2.4 2.6-3.6-1.6v-2.6a10 10 0 0 0-6 0v2.6l-3.6 1.6Z"/>'
  };
  function icon(n) { return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + (P[n] || '') + '</svg>'; }
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  function room() { const m = /^#(?:c=)?([0-9a-f-]{36})$/.exec(location.hash); return m && UUID.test(m[1]) ? m[1] : null; }

  const S = { view: '', room: null, guest: false, title: '', name: '', me: Math.random().toString(36).slice(2, 10) + Date.now().toString(36),
              cam: null, mic: true, camOn: true, screen: null, peers: {}, on: false, err: '', by: '', wait: 0,
              solo: false, back: false, cams: 0, unit: null, unitBy: '' };
  const REC = window.DARAK_REC;

  /* ----------------------------------------------------------- the channel

     Supabase Realtime, by hand: a websocket that repeats to everybody in the
     room whatever one of them sends. Only introductions travel here.       */
  const wire = { ws: null, ref: 0, beat: 0, joined: false, tries: 0, queue: [] };
  function cfg() { return ((window.DARAK_CONFIG || {}).cloud) || {}; }
  function open() {
    const url = String(cfg().url).replace(/^http/, 'ws').replace(/\/+$/, '') + '/realtime/v1/websocket?apikey=' + encodeURIComponent(cfg().anon_key) + '&vsn=1.0.0';
    const ws = wire.ws = new WebSocket(url), topic = 'realtime:call-' + S.room;
    ws.onopen = function () {
      raw(topic, 'phx_join', { config: { broadcast: { self: false, ack: false }, presence: { key: '' }, postgres_changes: [], private: false } });
      clearInterval(wire.beat);
      wire.beat = setInterval(function () { raw('phoenix', 'heartbeat', {}); }, 25000);
    };
    ws.onmessage = function (m) {
      let d; try { d = JSON.parse(m.data); } catch (e) { return; }
      if (d.topic !== topic) return;
      if (d.event === 'phx_reply' && !wire.joined) {
        if (d.payload && d.payload.status === 'ok') { wire.joined = true; wire.tries = 0; wire.queue.splice(0).forEach(function (x) { say(x); }); say(Object.assign({ k: 'hello' }, card())); }
        else { S.err = T('مش قادر أفتح الغرفة. حدّث الصفحة وجرّب تاني.', 'The room did not open. Refresh the page and try again.'); draw(); }
        return;
      }
      if (d.event === 'broadcast' && d.payload && d.payload.event === 'x') hear(d.payload.payload);
    };
    ws.onclose = function () {
      wire.joined = false; clearInterval(wire.beat);
      /* The people already connected keep talking; this only lets new ones in. */
      if (S.on && wire.ws === ws && wire.tries < 20) setTimeout(function () { if (S.on && wire.ws === ws) { wire.tries++; open(); } }, Math.min(1000 * Math.pow(1.6, wire.tries), 15000));
    };
  }
  function raw(topic, event, payload) { if (wire.ws && wire.ws.readyState === 1) wire.ws.send(JSON.stringify({ topic: topic, event: event, payload: payload, ref: String(++wire.ref), join_ref: '1' })); }
  function say(x) {
    if (!wire.joined) { if (wire.queue.length < 60) wire.queue.push(x); return; }
    x.from = S.me;
    raw('realtime:call-' + S.room, 'broadcast', { type: 'broadcast', event: 'x', payload: x });
  }
  function card() { return { name: S.name, guest: GUEST, mic: S.mic && !!(S.cam && S.cam.getAudioTracks().length), cam: S.camOn && !!(S.cam && S.cam.getVideoTracks().length), scr: !!S.screen }; }

  function hear(x) {
    if (!x || !x.from || x.from === S.me || (x.to && x.to !== S.me)) return;
    let p = S.peers[x.from];
    if (x.k === 'bye') { drop(x.from); return; }
    if (x.k === 'hello' || x.k === 'hi') {
      if (!p) {
        if (Object.keys(S.peers).length >= MAX - 1) { if (x.k === 'hello') say({ k: 'full', to: x.from }); return; }
        p = peer(x.from);
        if (S.sharing) { S.sharing = false; shareBox(); }      // somebody came in: the link has done its job
      }
      /* the greeting goes first: anything else sent to a newcomer before it
         (a question about recording) would come from somebody unknown */
      if (x.k === 'hello') { say(Object.assign({ k: 'hi', to: x.from }, card())); if (S.unit && S.unitBy === 'me') say({ k: 'unit', to: x.from, u: S.unit }); }
      learn(p, x);
      if (S.me < x.from && !p.offered) offer(p, false);
      return;
    }
    if (x.k === 'full') { S.err = T('المكالمة كاملة (6 أشخاص). استنى حد يخرج.', 'The call is full (6 people). Wait for somebody to leave.'); leave(true); return; }
    if (!p) return;
    if (/^rec-/.test(x.k)) { if (REC) REC.hear(p, x); return; }
    if (x.k === 'unit') { S.unit = okUnit(x.u); S.unitBy = p.id; unitBox(); return; }
    if (x.k === 'state') learn(p, x);
    if (x.k === 'sdp') got(p, x.sdp);
    if (x.k === 'ice') { if (p.ready) p.pc.addIceCandidate(x.c).catch(function () { }); else p.held.push(x.c); }
  }
  function learn(p, x) { p.name = String(x.name || '').slice(0, 60); p.guest = !!x.guest; p.mic = x.mic !== false; p.cam = !!x.cam; p.scr = !!x.scr; tiles(); }

  /* ---------------------------------------------------------- one other person

     Whoever has the smaller id makes the offer, so two people never offer at
     once. Both a sound and a picture line exist from the start, even with no
     camera: turning one on later swaps the track and renegotiates nothing. */
  const ICE = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }, { urls: 'stun:stun.cloudflare.com:3478' }] };
  function peer(id) {
    const pc = new RTCPeerConnection(ICE);
    const p = S.peers[id] = { id: id, pc: pc, stream: new MediaStream(), held: [], ready: false, offered: false, mic: true, cam: false, name: '', state: 'new' };
    pc.onicecandidate = function (e) { if (e.candidate) say({ k: 'ice', to: id, c: e.candidate.toJSON() }); };
    pc.ontrack = function (e) { p.stream.addTrack(e.track); tiles(); };
    pc.onconnectionstatechange = function () {
      p.state = pc.connectionState;
      if (p.state === 'connected') { p.was = true; clearTimeout(p.dead); }
      if (p.state === 'failed' || p.state === 'disconnected') {
        clearTimeout(p.dead);
        /* One more try by another road before giving up. */
        if (p.state === 'failed' && S.me < id && !p.again) { p.again = true; offer(p, true); }
        p.dead = setTimeout(function () { if (S.peers[id] === p && pc.connectionState !== 'connected') { if (p.was) drop(id); else { p.state = 'blocked'; tiles(); } } }, 15000);
      }
      tiles();
    };
    return p;
  }
  function mine(kind) { const s = kind === 'audio' ? S.cam && S.cam.getAudioTracks()[0] : (S.screen && S.screen.getVideoTracks()[0]) || (S.cam && S.cam.getVideoTracks()[0]); return s || null; }
  function offer(p, restart) {
    p.offered = true;
    if (!restart) ['audio', 'video'].forEach(function (k) { const t = p.pc.addTransceiver(k, { direction: 'sendrecv' }); if (mine(k)) t.sender.replaceTrack(mine(k)); });
    p.pc.createOffer({ iceRestart: !!restart }).then(function (o) { return p.pc.setLocalDescription(o); }).then(function () { say({ k: 'sdp', to: p.id, sdp: p.pc.localDescription.toJSON() }); }).catch(function (e) { console.warn('[call]', e.message); });
  }
  function got(p, sdp) {
    p.pc.setRemoteDescription(sdp).then(function () {
      p.ready = true;
      p.held.splice(0).forEach(function (c) { p.pc.addIceCandidate(c).catch(function () { }); });
      if (sdp.type !== 'offer') return;
      p.pc.getTransceivers().forEach(function (t) { t.direction = 'sendrecv'; t.sender.replaceTrack(mine(t.receiver.track.kind)); });
      return p.pc.createAnswer().then(function (a) { return p.pc.setLocalDescription(a); }).then(function () { say({ k: 'sdp', to: p.id, sdp: p.pc.localDescription.toJSON() }); });
    }).catch(function (e) { console.warn('[call]', e.message); });
  }
  function drop(id) { const p = S.peers[id]; if (!p) return; clearTimeout(p.dead); try { p.pc.close(); } catch (e) { } delete S.peers[id]; tiles(); }
  /* The camera, the screen, or nothing: the same line carries whichever. */
  function push() {
    Object.keys(S.peers).forEach(function (id) { S.peers[id].pc.getTransceivers().forEach(function (t) { if (t.sender && t.receiver.track) t.sender.replaceTrack(mine(t.receiver.track.kind)).catch(function () { }); }); });
    say(Object.assign({ k: 'state' }, card())); tiles();
  }

  /* --------------------------------------------------------- camera and mic */
  function camera() {
    if (S.cam) return Promise.resolve();
    const M = navigator.mediaDevices;
    if (!M || !M.getUserMedia) { S.err = T(G('المتصفح ده مش بيدعم الكاميرا. افتح الصفحة من كروم أو سفاري.', 'هذا المتصفح لا يدعم الكاميرا. افتح الصفحة من كروم أو سفاري.'), 'This browser has no camera support. Open the page in Chrome or Safari.'); return Promise.resolve(); }
    const both = { audio: { echoCancellation: true, noiseSuppression: true }, video: look(S.back) };
    return M.getUserMedia(both).catch(function (e) {
      if (e.name === 'NotAllowedError') throw e;
      return M.getUserMedia({ audio: both.audio });          // no camera on this machine
    }).then(function (s) { S.cam = s; S.err = ''; apply(); return count(); }).catch(function (e) {
      S.err = e.name === 'NotAllowedError'
        ? T(G('المتصفح مانع الكاميرا والمايك. دوس على القفل جنب العنوان فوق، واسمح بيهم، وحدّث الصفحة. أو ادخل تسمع وتشوف بس.', 'المتصفح يمنع الكاميرا والميكروفون. اضغط على القفل بجوار العنوان، واسمح بهما، ثم حدّث الصفحة. ويمكن لحضرتك الدخول للمشاهدة والاستماع فقط.'), 'The browser is blocking the camera and microphone. Press the lock beside the address, allow both, and refresh. Or go in to watch and listen only.')
        : T(G('مش لاقي كاميرا ولا مايك على الجهاز ده. تقدر تدخل تسمع وتشوف بس.', 'لا توجد كاميرا أو ميكروفون على هذا الجهاز. يمكن لحضرتك الدخول للمشاهدة والاستماع فقط.'), 'No camera or microphone was found. You can still go in to watch and listen.');
    });
  }
  function look(back) { return { width: { ideal: S.solo ? 1280 : 960 }, height: { ideal: S.solo ? 720 : 540 }, facingMode: back ? { ideal: 'environment' } : 'user' }; }
  function count() { return navigator.mediaDevices.enumerateDevices().then(function (L) { S.cams = L.filter(function (d) { return d.kind === 'videoinput'; }).length; }).catch(function () { }); }
  /* Front camera or back. Most phones open one at a time, so the old one is
     let go first; if the new one refuses, the old one comes back. */
  function flip() {
    const old = S.cam && S.cam.getVideoTracks()[0]; if (!old) return Promise.resolve();
    const swap = function (back) { return navigator.mediaDevices.getUserMedia({ video: look(back) }).then(function (s) { const t = s.getVideoTracks()[0]; S.cam.getVideoTracks().forEach(function (x) { S.cam.removeTrack(x); }); S.cam.addTrack(t); S.back = back; }); };
    old.stop();
    return swap(!S.back).catch(function () { return swap(S.back); }).catch(function () { S.cam.removeTrack(old); }).then(function () { apply(); const v = $('[data-v="me"] video', host); if (v) { v.srcObject = null; } rebar(); push(); });
  }
  function apply() {
    if (!S.cam) return;
    S.cam.getAudioTracks().forEach(function (t) { t.enabled = S.mic; });
    S.cam.getVideoTracks().forEach(function (t) { t.enabled = S.camOn; });
  }
  function stopAll() { [S.cam, S.screen].forEach(function (s) { if (s) s.getTracks().forEach(function (t) { t.stop(); }); }); S.cam = S.screen = null; }

  /* ----------------------------------------------------------- in and out */
  let hereT = 0;
  function here() { if (!GUEST && S.room) C.deskCallHere(S.room, true); }
  function enter() {
    const n = $('[name=who]', host);
    if (n) { S.name = n.value.trim(); if (S.name.length < 2) { S.err = T('من فضلك اكتب اسمك الأول.', 'Please write your name first.'); draw(); $('[name=who]', host).focus(); return; } try { localStorage.setItem('darak.call.name', S.name); } catch (e) { } }
    S.on = true; S.view = 'in'; S.err = S.cam ? '' : S.err;
    if (!S.solo) { open(); here(); clearInterval(hereT); hereT = setInterval(here, 30000); }
    draw();
  }
  function leave(quiet) {
    if (REC) REC.left();
    if (!S.solo) say({ k: 'bye' });
    S.unit = null;
    S.on = false; clearInterval(hereT);
    if (!GUEST && S.room) C.deskCallHere(S.room, false);
    Object.keys(S.peers).forEach(drop);
    const ws = wire.ws; wire.ws = null; wire.joined = false; clearInterval(wire.beat);
    if (ws) setTimeout(function () { ws.close(); }, 200);
    stopAll();
    S.view = 'out'; draw(quiet);
  }
  /* ------------------------------------------------ a unit, shown to everybody

     The team types a code; the photo, the price and the button appear for all.
     What arrives from another browser is treated as text, never as a page. */
  function okUnit(u) {
    if (!u || !/^\d{3,12}$/.test(String(u.code))) return null;
    const s = function (v) { return String(v == null ? '' : v).slice(0, 160); };
    return { code: String(u.code), ar: s(u.ar), en: s(u.en), pa: s(u.pa), pe: s(u.pe), la: s(u.la), le: s(u.le), img: /^(https:\/\/|assets\/)[^"'<>\s]+$/.test(String(u.img || '')) ? String(u.img).slice(0, 400) : '' };
  }
  function unitOf(code) {
    const p = (window.DARAK_DATA ? DARAK_DATA.properties : []).filter(function (x) { return String(x.code) === String(code); })[0];
    if (!p) return null;
    const price = p.rent && p.rent.monthly ? [Number(p.rent.monthly).toLocaleString('en-US') + ' ج في الشهر', 'EGP ' + Number(p.rent.monthly).toLocaleString('en-US') + ' a month'] : p.price ? [Number(p.price).toLocaleString('en-US') + ' ج', 'EGP ' + Number(p.price).toLocaleString('en-US')] : ['السعر عند الطلب', 'Price on request'];
    const t = DARAK.unitTitle(p);
    return okUnit({ code: p.code, ar: window.DARAK_ARABIC ? DARAK_ARABIC.say(p.title_ar || t) : p.title_ar || t, en: p.title_en || t, pa: price[0], pe: price[1], la: [p.area ? p.area + ' م²' : '', p.beds ? p.beds + ' غرف' : ''].filter(Boolean).join(' · '), le: [p.area ? p.area + ' m²' : '', p.beds ? p.beds + ' bedrooms' : ''].filter(Boolean).join(' · '), img: DARAK.photoUrl(p, 0, 'card') });
  }
  function unitBox() {
    const b = $('[data-unitbox]', host); if (!b) return;
    const u = S.unit;
    b.innerHTML = (S.picking ? '<form class="cl__pick" data-pick novalidate><input class="input" name="code" inputmode="numeric" dir="ltr" autocomplete="off" placeholder="' + esc(T('كود الوحدة', 'Unit code')) + '" aria-label="' + esc(T('كود الوحدة', 'Unit code')) + '"><button class="btn btn--sm btn--gold" type="submit">' + esc(T('اعرضها للكل', 'Show it to everybody')) + '</button><p class="err" data-perr hidden role="alert"></p></form>' : '') +
      (u ? '<div class="cl__unit">' + (u.img ? '<img src="' + esc(u.img) + '" alt="" referrerpolicy="no-referrer">' : '') + '<div><b>' + esc(T(u.ar, u.en)) + '</b><span>' + esc([T(u.pa, u.pe), T(u.la, u.le)].filter(Boolean).join(' · ')) + '</span><a class="linkish" target="_blank" rel="noopener" href="property.html?code=' + esc(u.code) + '">' + esc(T(G('افتح كل الصور والتفاصيل', 'عرض كل الصور والتفاصيل'), 'All photos and details')) + '</a></div>' + (S.unitBy === 'me' ? '<button type="button" class="cl__x" data-cl="nounit" aria-label="' + esc(T('شيلها', 'Remove it')) + '">×</button>' : '') + '</div>' : '');
    if (S.picking) $('[data-pick] input', b).focus();
  }
  function link() { return new URL(S.guest ? 'join.html#' + S.room : 'call.html#c=' + S.room, location.href).href; }
  function invite() { return S.guest ? T('أهلاً بحضرتك، ده لينك مكالمة الفيديو مع دارك. بيفتح من الموبايل على طول من غير تطبيق: ', 'Hello, this is the link to our video call with Darak. It opens on your phone with no app: ') + link() : T('مكالمة فيديو للفريق، ادخل من هنا: ', 'Team video call, join here: ') + link(); }

  /* -------------------------------------------------------------- drawing */
  function errBox() { return S.err ? '<p class="note note--bad" role="alert">' + esc(S.err) + '</p>' : ''; }
  function tile(id, name, cls, tag, mic, extra) {
    return '<div class="cl__v ' + cls + '" data-v="' + esc(id) + '"><video autoplay playsinline' + (id === 'me' ? ' muted' : '') + '></video><span class="face">' + esc((name || '؟').trim().charAt(0)) + '</span><footer><span data-vn>' + esc(name) + (tag ? ' · ' + esc(tag) : '') + '</span><span class="is-mute" data-vm' + (mic ? ' hidden' : '') + '>' + icon('micoff') + '</span><span data-vx' + (extra ? '' : ' hidden') + '>' + esc(extra || '') + '</span></footer></div>';
  }
  function bar(inCall) {
    const b = function (k, ic, a, e, on, cls) { return '<button type="button" class="cl__b ' + (cls || '') + '" data-cl="' + k + '"' + (on === undefined ? '' : ' aria-pressed="' + on + '"') + '>' + icon(ic) + '<span>' + esc(T(a, e)) + '</span></button>'; };
    const hasV = !!(S.cam && S.cam.getVideoTracks().length);
    /* No microphone, no microphone button: it said "on" with nothing behind it. */
    const hasA = !!(S.cam && S.cam.getAudioTracks().length);
    if (!inCall && !hasA && !hasV) return '';
    return '<div class="cl__bar">' + (hasA ? b('mic', S.mic ? 'mic' : 'micoff', S.mic ? G('المايك شغال', 'الميكروفون يعمل') : G('المايك مقفول', 'الميكروفون مغلق'), S.mic ? 'Mic on' : 'Mic off', S.mic) : '') + (hasV ? b('cam', S.camOn ? 'video' : 'videooff', S.camOn ? G('الكاميرا شغالة', 'الكاميرا تعمل') : G('الكاميرا مقفولة', 'الكاميرا مغلقة'), S.camOn ? 'Camera on' : 'Camera off', S.camOn) : '') +
      (hasV && S.cams > 1 && !S.screen ? b('flip', 'flip', G('اقلبها', 'تبديل'), 'Flip') : '') +
      (inCall && REC && !GUEST ? REC.bar() : '') +
      (inCall && !GUEST && !S.solo ? b('unit', 'building', 'وحدة', 'Unit', !!S.picking, 'cl__b--on') : '') +
      (inCall && !S.solo && navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia ? b('screen', 'screen', S.screen ? G('وقّف العرض', 'إيقاف العرض') : G('شاشتك', 'عرض الشاشة'), S.screen ? 'Stop sharing' : 'Screen', !!S.screen, 'cl__b--on') : '') +
      (inCall && !GUEST && !S.solo ? b('share', 'share', 'اللينك', 'Link') : '') + (inCall ? b('end', 'end', S.solo ? 'خلصت' : G('اخرج', 'خروج'), S.solo ? 'Finished' : 'Leave', undefined, 'cl__b--end') : '') + '</div>';
  }
  function draw() {
    document.body.classList.toggle('in-call', S.view === 'in');
    if (S.view === 'start') { start(); return; }
    if (S.view === 'gone') {
      host.innerHTML = '<div class="cl"><section class="panel"><h2>' + esc(T(G('المكالمة دي مش موجودة أو خلصت', 'هذه المكالمة غير متاحة'), 'This call does not exist, or it is over')) + '</h2><p>' + esc(GUEST ? T('ربما انتهت. اطلب رابطاً جديداً من مستشارك في دارك.', 'Ask your Darak consultant for a new link.') : T('ابدأ واحدة جديدة.', 'Start a new one.')) + '</p>' + (GUEST ? '' : '<button type="button" class="btn btn--gold" data-cl="home">' + esc(T('مكالمة جديدة', 'New call')) + '</button>') + '</section></div>';
      return;
    }
    if (S.view === 'out') {
      host.innerHTML = '<div class="cl">' + errBox() + '<section class="panel"><h2>' + esc(S.solo ? T('خلصت التصوير', 'Filming finished') : T(G('خرجت من المكالمة', 'انتهت المكالمة'), 'You left the call')) + '</h2><p>' + esc(GUEST ? T('شكراً لوقت حضرتك.', 'Thank you for your time.') : S.solo ? T('الفيديو تحت: شوفه، وابعته للعميل على واتساب.', 'The video is below: watch it, then send it to the client on WhatsApp.') : T('لو كانت مع عميل، سجّل اللي اتفقتوا عليه في كارت العميل.', 'If it was with a client, write what you agreed on their card.')) + '</p><div class="cl__share"><button type="button" class="btn btn--gold" data-cl="again">' + esc(S.solo ? T('صوّر تاني', 'Film another') : T(G('ارجع للمكالمة', 'العودة إلى المكالمة'), 'Go back in')) + '</button>' + (GUEST ? '' : '<a class="btn btn--ghost" href="staff.html#clients">' + esc(T('افتح العملاء', 'Open clients')) + '</a>') + '</div></section><div data-shelf></div></div>';
      if (REC) REC.shelf();
      return;
    }
    if (S.view === 'ready') {
      host.innerHTML = '<div class="cl"><h2 class="u-m0">' + esc(S.title || (GUEST ? T('مكالمة فيديو مع ', 'Video call with ') + (S.by || T('دارك', 'Darak')) : S.guest ? T('مكالمة مع عميل', 'Call with a client') : T('اجتماع الفريق', 'Team meeting'))) + '</h2>' + errBox() +
        (GUEST ? '<label class="field"><span>' + esc(T('اسم حضرتك', 'Your name')) + '</span><input class="input" name="who" maxlength="60" autocomplete="name" value="' + esc(S.name) + '"></label>' : '') +
        '<div class="cl__grid cl__grid--one" data-tiles></div>' + (S.err ? '' : '<p class="cl__say">' + esc(S.cam ? T(G('شكلك هيبقى كده. جاهز؟', 'هكذا تظهر في المكالمة.'), 'This is how you look. Ready?') : T(G('هيطلب منك إذن الكاميرا والمايك. دوس «اسمح».', 'سيطلب المتصفح إذن الكاميرا والميكروفون. اضغط «سماح».'), 'It will ask to use the camera and microphone. Press Allow.')) + '</p>') + (S.cam ? bar(false) : '') +
        '<button type="button" class="btn btn--lg btn--gold" style="justify-self:center" data-cl="enter">' + esc(T(G('ادخل المكالمة', 'الدخول إلى المكالمة'), 'Join the call')) + '</button></div>';
      tiles(); return;
    }
    host.innerHTML = '<div class="cl">' + errBox() + '<div data-recbox></div><div data-sharebox></div><div data-unitbox></div><div class="cl__grid' + (S.solo ? ' cl__grid--one' : '') + '" data-tiles></div><p class="cl__say" data-say role="status"></p>' + bar(true) + '<div data-shelf></div></div>';
    if (S.sharing) shareBox();
    unitBox(); tiles();
    if (REC) REC.ui();
  }
  /* Tiles are kept, not redrawn: replacing a video element makes it blink. */
  function tiles() {
    const g = $('[data-tiles]', host);
    if (!g) return;
    const put = function (id, name, tag, stream, camOn, mic, scr, extra) {
      let v = $('[data-v="' + id + '"]', g);
      if (!v) { g.insertAdjacentHTML('beforeend', tile(id, name, '', tag, mic, extra)); v = $('[data-v="' + id + '"]', g); }
      v.className = 'cl__v' + (id === 'me' ? ' is-me' + (S.back ? ' is-back' : '') + (S.solo ? ' is-solo' : '') : '') + (camOn || scr ? '' : ' is-off') + (scr ? ' is-screen' : '');
      $('[data-vn]', v).textContent = name + (tag ? ' · ' + tag : '');
      $('.face', v).textContent = (name || '؟').trim().charAt(0);
      $('[data-vm]', v).hidden = mic; const x = $('[data-vx]', v); x.hidden = !extra; x.textContent = extra || '';
      const el = $('video', v);
      if (el.srcObject !== stream) { el.srcObject = stream; const pl = stream && el.play(); if (pl && pl.catch) pl.catch(function () { }); }
    };
    const m = card();
    put('me', S.name || T(G('إنت', 'حضرتك'), 'You'), S.view === 'in' && S.name ? T(G('إنت', 'حضرتك'), 'you') : '', S.screen || S.cam, m.cam, S.mic && !!S.cam, m.scr, '');
    const ids = Object.keys(S.peers);
    ids.forEach(function (id) {
      const p = S.peers[id], w = p.state === 'connected' ? '' : p.state === 'blocked' || p.state === 'failed' ? T(G('مش قادر يوصل', 'تعذّر الاتصال'), 'Cannot connect') : p.was ? T(G('بيرجع…', 'يعاود الاتصال…'), 'Reconnecting…') : T(G('بيتوصل…', 'جاري الاتصال…'), 'Connecting…');
      put(id, p.name || T('ضيف', 'Guest'), p.guest ? T('عميل', 'client') : '', p.stream, p.cam, p.mic, p.scr, w);
    });
    Array.prototype.slice.call(g.children).forEach(function (v) { if (v.dataset.v !== 'me' && !S.peers[v.dataset.v]) v.remove(); });
    const s = $('[data-say]', host);
    if (REC && S.view === 'in') REC.tick();
    if (s) s.textContent = S.solo ? T('دوس «سجّل» وامشي في الوحدة. لما تخلص دوس «وقّف التسجيل»، والفيديو هيبقى تحت جاهز يتبعت.', 'Press "Record" and walk through the unit. When you finish press "Stop recording", and the video is below, ready to send.') : !ids.length ? (GUEST ? T('حضرتك في المكالمة الآن. سيظهر مستشار دارك فور دخوله.', 'You are in. Your Darak consultant appears as soon as they join.') : T('إنت لوحدك في المكالمة. ابعت اللينك للي عايزه يدخل.', 'You are alone here. Send the link to whoever should join.'))
      : ids.some(function (id) { return /blocked|failed/.test(S.peers[id].state); }) ? T(G('النت عند واحد فيكم بيمنع المكالمة المباشرة. جرّبوا واي فاي بدل الداتا، أو كمّلوا مكالمة على واتساب.', 'إحدى الشبكتين تمنع الاتصال المباشر. جرّب الواي فاي بدلاً من بيانات الموبايل، أو نكمل على واتساب.'), 'One of your networks blocks a direct call. Try Wi-Fi instead of mobile data, or continue on WhatsApp.') : '';
  }
  function shareBox() {
    const b = $('[data-sharebox]', host); if (!b) return;
    b.innerHTML = !S.sharing ? '' : '<section class="panel"><h2>' + esc(S.guest ? T('ابعت اللينك ده للعميل', 'Send this link to the client') : T('ابعت اللينك ده لزمايلك', 'Send this link to colleagues')) + '</h2><p>' + esc(S.guest ? T('بيفتح من الموبايل على طول، من غير تطبيق ولا حساب.', 'It opens on their phone with no app and no account.') : T('اللينك ده للفريق بس. زمايلك كمان هيظهر لهم «فيه مكالمة شغالة» فوق في أي صفحة خلال دقيقة.', 'For the team only. Colleagues also see "a video call is on" at the top of any page within a minute.')) + '</p>' +
      '<div class="cl__share"><input class="input" readonly dir="ltr" style="flex:1 1 16rem" value="' + esc(link()) + '" aria-label="' + esc(T('اللينك', 'Link')) + '"><button type="button" class="btn btn--sm btn--gold" data-cl="copy">' + esc(T('انسخ', 'Copy')) + '</button><a class="btn btn--sm btn--wa" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(invite()) + '">' + esc(T('واتساب', 'WhatsApp')) + '</a><button type="button" class="btn btn--sm btn--ghost" data-cl="share">' + esc(T('تمام', 'Done')) + '</button></div></section>';
  }

  /* ------------------------------------------------- the team's first page */
  function start() {
    host.innerHTML = '<div class="cl">' + errBox() +
      '<div class="cl__start"><section class="panel"><header class="panel__h"><h2>' + esc(T('مع الفريق', 'With the team')) + '</h2></header><p data-now>' + esc(T('غرفة واحدة للمكتب. اللي يدخل الأول بيفتحها، والباقي بيظهر لهم «فيه مكالمة شغالة» فوق في أي صفحة.', 'One room for the office. The first person opens it; everybody else sees "a video call is on" at the top of any page.')) + '</p><button type="button" class="btn btn--gold" data-cl="team">' + icon('users') + '<span>' + esc(T('ادخل غرفة الفريق', 'Go to the team room')) + '</span></button></section>' +
      '<section class="panel"><header class="panel__h"><h2>' + esc(T('مع عميل', 'With a client')) + '</h2></header><p>' + esc(T('مناسبة لعميل بره مصر أو مش فاضي ييجي: وريه الوحدة من كاميرا موبايلك. هيطلع لينك تبعتهوله على واتساب.', 'For a client abroad, or too busy to come: show them the unit from your phone camera. You get a link to send on WhatsApp.')) + '</p><button type="button" class="btn btn--ghost" data-cl="client">' + icon('video') + '<span>' + esc(T('اعمل مكالمة ولينك', 'Make a call and a link')) + '</span></button><small class="u-muted">' + esc(T('عايز تحدد لها معاد؟ من «المواعيد» اختار «مكالمة فيديو».', 'Want to set a time? In Appointments choose "Video call".')) + '</small></section>' +
      (REC && REC.can() ? '<section class="panel"><header class="panel__h"><h2>' + esc(T('صوّر وحدة لوحدك', 'Film a unit on your own')) + '</h2></header><p>' + esc(T('إنت في الشقة والعميل مش فاضي؟ صوّر جولة بصوتك من موبايلك وابعتهاله.', 'In the flat and the client is busy? Film a tour with your voice from your phone and send it to them.')) + '</p><button type="button" class="btn btn--ghost" data-cl="solo">' + icon('video') + '<span>' + esc(T('افتح الكاميرا', 'Open the camera')) + '</span></button></section>' : '') + '</div><div data-shelf></div></div>';
    if (REC) REC.shelf();
  }
  function make(guest) {
    C.deskCallOpen(guest).then(function (r) {
      if (!r || !r.ok) { S.err = r && r.why === 'gone' ? T('الجلسة قفلت. سجّل دخول تاني.', 'Your session closed. Sign in again.') : T('محصلش. جرّب تاني.', 'That did not work. Try again.'); draw(); return; }
      S.sharing = !!guest;
      history.pushState(null, '', '#c=' + r.id); route();
    });
  }
  function route() {
    if (S.on) return;
    S.room = room(); S.err = ''; S.solo = false;
    if (!S.room) { S.view = GUEST ? 'gone' : 'start'; draw(); return; }
    const ok = GUEST ? C.callGuest(S.room) : C.deskCallHere(S.room, false);
    ok.then(function (r) {
      if (!r || !r.ok) { if (r && r.why === 'offline') { S.err = T('مفيش نت. حدّث الصفحة.', 'No connection. Refresh the page.'); S.view = 'ready'; } else S.view = 'gone'; draw(); return; }
      if (GUEST) { S.guest = true; S.by = nm(r.by); try { S.name = localStorage.getItem('darak.call.name') || ''; } catch (e) { } } else { S.guest = r.guest; S.title = r.title || ''; S.name = nm(r.me); }
      S.view = 'ready'; draw();
      camera().then(function () { if (S.view === 'ready') { const n = $('[name=who]', host); if (n) S.name = n.value; draw(); } else if (S.on) { push(); draw(); } });
    });
  }

  host.addEventListener('click', function (e) {
    const b = e.target.closest('[data-cl]'); if (!b) return;
    const k = b.dataset.cl;
    if (k === 'team' || k === 'client') { b.disabled = true; make(k === 'client'); }
    else if (k === 'enter') enter();
    else if (k === 'end') leave();
    else if (k === 'solo') { b.disabled = true; S.solo = true; S.back = true; S.guest = false; S.room = null; S.title = T('فيديو لوحدة', 'Video of a unit'); camera().then(function () { if (!S.cam || !S.cam.getVideoTracks().length) { S.solo = false; S.err = S.err || T('مش لاقي كاميرا على الجهاز ده.', 'No camera was found on this device.'); draw(); return; } enter(); }); }
    else if (k === 'flip') { b.disabled = true; flip(); }
    else if (k === 'unit') { S.picking = !S.picking; rebar(); unitBox(); }
    else if (k === 'nounit') { S.unit = null; say({ k: 'unit', u: null }); unitBox(); }
    else if (k === 'home') { location.hash = ''; route(); }
    else if (k === 'again') { if (S.solo) { S.solo = false; S.view = 'start'; draw(); } else route(); }
    else if (k === 'mic') { S.mic = !S.mic; apply(); rebar(); push(); }
    else if (k === 'cam') { S.camOn = !S.camOn; apply(); rebar(); push(); }
    else if (k === 'share') { S.sharing = !S.sharing; shareBox(); }
    else if (k === 'copy') { const i = $('[data-sharebox] input', host); i.select(); const ok = function () { b.textContent = T('اتنسخ', 'Copied'); }; if (navigator.clipboard) navigator.clipboard.writeText(link()).then(ok, function () { document.execCommand('copy'); ok(); }); else { document.execCommand('copy'); ok(); } }
    else if (k === 'screen') {
      if (S.screen) { S.screen.getTracks().forEach(function (t) { t.stop(); }); S.screen = null; rebar(); push(); return; }
      navigator.mediaDevices.getDisplayMedia({ video: true }).then(function (s) { S.screen = s; s.getVideoTracks()[0].onended = function () { S.screen = null; rebar(); push(); }; rebar(); push(); }).catch(function () {
        const m = T(G('الشاشة ما اتعرضتش. دوس تاني واختار الشاشة، ولو المتصفح طلب إذن وافق عليه.', 'لم يبدأ عرض الشاشة. اضغط مرة أخرى واختر الشاشة، ووافق إن طلب المتصفح إذنًا.'), 'Your screen was not shown. Press again, choose the screen, and allow it if the browser asks.');
        if (window.DARAK && DARAK.toast) DARAK.toast(m); else { S.err = m; draw(); }
      });
    }
  });
  host.addEventListener('submit', function (e) {
    const f = e.target.closest('[data-pick]'); if (!f) return;
    e.preventDefault();
    const code = f.elements.code.value.replace(/[٠-٩]/g, function (c) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(c); }).replace(/\D/g, ''), u = unitOf(code), er = $('[data-perr]', f);
    if (!u) { er.textContent = T('مفيش وحدة منشورة بالكود ده.', 'No published unit has that code.'); er.hidden = false; return; }
    S.unit = u; S.unitBy = 'me'; S.picking = false; say({ k: 'unit', u: u }); rebar(); unitBox();
  });
  function rebar() { const b = $('.cl__bar', host); if (b) b.outerHTML = bar(S.on); }
  window.addEventListener('hashchange', route);
  window.addEventListener('pagehide', function () { if (S.on) { say({ k: 'bye' }); if (!GUEST) C.deskCallHere(S.room, false); } });
  document.addEventListener('darak:lang', function () { if (S.view) draw(); });

  if (REC) REC.start({ S: S, host: host, T: T, ar: ar, esc: esc, rebar: rebar, send: function (x) { if (!S.solo) say(x); },
    say: function (m) { if (window.DARAK && DARAK.toast) DARAK.toast(m); else window.alert(m); },
    person: function () { return (window.DARAK_TEAM && DARAK_TEAM.me() && DARAK_TEAM.me().person) || localStorage.getItem('darak.rec.me') || ''; },
    title: function () { return S.title || (S.guest ? T('مكالمة مع عميل', 'Call with a client') : T('اجتماع الفريق', 'Team meeting')); },
    log: function (secs) { if (C.deskNote) C.deskNote('call-rec', 'call', S.room || 'solo', { secs: Math.round(secs) }); } });
  if (GUEST) { I18N.init(); route(); }
  else {
    const go = function () { if (S.on) return; if (C.atDesk && C.atDesk()) route(); };
    document.addEventListener('DOMContentLoaded', go);
    document.addEventListener('darak:account', go);
  }
  window.DARAK_CALL = { _s: S };
})();
