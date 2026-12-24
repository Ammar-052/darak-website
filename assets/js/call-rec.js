/* =============================================================================
   call-rec.js -- RECORDING PART OF A VIDEO CALL

   Ammar: "I want a part or a button that starts a recording, so that part of
   the video is recorded."

   Three rules, in this order:
     1. NOBODY IS RECORDED WITHOUT SAYING YES. Everybody in the call is asked by
        name and it starts only when all of them agree. Somebody new comes in:
        it pauses until they agree. Anybody can stop it at any moment, and a red
        sign shows to everybody the whole time. (Egypt, Penal Code 309 bis:
        recording a private conversation without consent is a crime.)
     2. IT STAYS ON THE DEVICE THAT RECORDED IT. Nothing is uploaded. It can be
        played, saved, shared or deleted from the list on the call page.
     3. IT IS WRITTEN DOWN EVERY FOUR SECONDS, so a closed tab or a flat battery
        loses the last few seconds, not the meeting.

   Only the team has the button. A client sees the question, the red sign, and
   the way to stop it. call.js calls hear(), tick(), left() and bar().
   ========================================================================== */
window.DARAK_REC = (function () {
  'use strict';
  const GUEST = document.body.hasAttribute('data-callguest');
  let K = null;                                    // what call.js hands over
  const $ = function (s, r) { return (r || document).querySelector(s); };
  function T(a, e) { return K.T(a, e); }
  function G(t, c) { return GUEST ? c : t; }
  function esc(s) { return K.esc(s); }

  /* on: '' | 'ask' | 'on' | 'wait' (paused until a newcomer agrees)          */
  const R = { on: '', said: {}, asked: {}, no: '', saved: null };
  const BY = { id: null, name: '', on: false, asking: false, mine: null };   // somebody else is recording me

  function can() { return !GUEST && !!(window.MediaRecorder && HTMLCanvasElement.prototype.captureStream && window.indexedDB); }
  function kind() {
    const L = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
    for (let i = 0; i < L.length; i++) if (MediaRecorder.isTypeSupported(L[i])) return L[i];
    return '';
  }
  function clock(s) { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); }

  /* ------------------------------------------------------- on this device */
  let dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise(function (ok, bad) {
      const r = indexedDB.open('darak-rec', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('parts', { keyPath: 'id' }); r.result.createObjectStore('chunks', { keyPath: ['id', 'n'] }); };
      r.onsuccess = function () { ok(r.result); }; r.onerror = function () { dbp = null; bad(r.error); };
    });
    return dbp;
  }
  function tx(store, mode, fn) { return db().then(function (d) { return new Promise(function (ok, bad) { const t = d.transaction(store, mode), q = fn(t.objectStore(store)); t.oncomplete = function () { ok(q && q.result); }; t.onerror = t.onabort = function () { bad(t.error); }; }); }); }
  function range(id) { return IDBKeyRange.bound([id, 0], [id, 1e9]); }
  /* A shared office computer: each person sees the ones they recorded. */
  function list() { return tx('parts', 'readonly', function (s) { return s.getAll(); }).then(function (L) { return L.filter(function (p) { return p.person === K.person(); }).sort(function (a, b) { return b.id - a.id; }); }); }
  function file(p) { return tx('chunks', 'readonly', function (s) { return s.getAll(range(p.id)); }).then(function (C) { return new File(C.map(function (c) { return c.blob; }), name(p), { type: p.type.split(';')[0] }); }); }
  function name(p) { const d = new Date(p.id), z = function (n) { return String(n).padStart(2, '0'); }; return 'darak-' + d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()) + '-' + z(d.getHours()) + z(d.getMinutes()) + (/mp4/.test(p.type) ? '.mp4' : '.webm'); }
  function drop(id) { return tx('chunks', 'readwrite', function (s) { return s.delete(range(id)); }).then(function () { return tx('parts', 'readwrite', function (s) { return s.delete(id); }); }); }

  /* ------------------------------------------------------------ the picture

     One picture of everybody, drawn from the tiles already on the page. The
     clock that drives it is a worker, because a page in the background (which
     is where it is while you share your screen) is slowed to one tick a second. */
  let cv = null, cx = null, ac = null, mix = null, src = {}, rec = null, part = null, ticker = null, tUi = 0, ran = 0, since = 0, n = 0, writes = Promise.resolve();
  function secs() { return (ran + (since ? Date.now() - since : 0)) / 1000; }
  function size() {
    /* Alone (filming a flat): the shape of the camera, upright on a phone. */
    const t = K.S.solo && K.S.cam && K.S.cam.getVideoTracks()[0], v = $('[data-v="me"] video', K.host);
    if (t && v && v.videoWidth) { const k = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight)); return [Math.round(v.videoWidth * k / 2) * 2, Math.round(v.videoHeight * k / 2) * 2]; }
    return [1280, 720];
  }
  function paint() {
    const W = cv.width, H = cv.height;
    cx.fillStyle = '#0B0B0D'; cx.fillRect(0, 0, W, H);
    const L = Array.prototype.slice.call(K.host.querySelectorAll('[data-v]')).filter(function (v) { return v.dataset.v === 'me' || R.said[v.dataset.v]; });
    const big = L.filter(function (v) { return v.classList.contains('is-screen'); })[0], gap = K.S.solo ? 0 : 10;
    if (big && L.length > 1) {
      const w = Math.round(W * .8);
      cell(big, gap, gap, w - gap * 2, H - gap * 2);
      const o = L.filter(function (v) { return v !== big; }), h = Math.min((H - gap) / o.length - gap, (W - w) * .75);
      o.forEach(function (v, i) { cell(v, w, gap + i * (h + gap), W - w - gap, h); });
    } else {
      const c = Math.ceil(Math.sqrt(L.length)), r = Math.ceil(L.length / c), w = (W - gap * (c + 1)) / c, h = (H - gap * (r + 1)) / r;
      L.forEach(function (v, i) { const row = Math.floor(i / c), inRow = Math.min(c, L.length - row * c), off = (W - inRow * (w + gap) - gap) / 2; cell(v, off + gap + (i % c) * (w + gap), gap + row * (h + gap), w, h); });
    }
  }
  function cell(v, x, y, w, h) {
    const el = v.querySelector('video'), off = v.classList.contains('is-off');
    cx.save(); cx.beginPath(); cx.rect(x, y, w, h); cx.clip(); cx.fillStyle = '#1A1A1F'; cx.fillRect(x, y, w, h);
    if (el && el.videoWidth && !off) {
      const a = el.videoWidth / el.videoHeight, q = w / h / a, whole = K.S.solo || q < .75 || q > 1.35 || v.classList.contains('is-screen'), k = whole ? Math.min(w / el.videoWidth, h / el.videoHeight) : Math.max(w / el.videoWidth, h / el.videoHeight), dw = el.videoWidth * k, dh = el.videoHeight * k;
      cx.drawImage(el, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    }
    if (!K.S.solo) {
      const nm = v.dataset.v === 'me' ? K.S.name : (K.S.peers[v.dataset.v] || {}).name || '';
      cx.font = '600 20px "Readex Pro", Tahoma, sans-serif'; cx.direction = K.ar() ? 'rtl' : 'ltr'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
      const tw = Math.min(cx.measureText(nm).width + 28, w - 12);
      cx.fillStyle = 'rgba(0,0,0,.6)'; cx.fillRect(x + 8, y + h - 42, tw, 34); cx.fillStyle = '#fff'; cx.fillText(nm, x + 8 + tw / 2, y + h - 25, tw - 16);
    }
    cx.restore();
  }
  function hearAll() {
    if (!ac) return;
    const want = { me: K.S.cam };
    Object.keys(K.S.peers).forEach(function (id) { if (R.said[id]) want[id] = K.S.peers[id].stream; });
    Object.keys(src).forEach(function (id) { const t = want[id] && want[id].getAudioTracks()[0]; if (!t || src[id].t !== t) { src[id].n.disconnect(); delete src[id]; } });
    Object.keys(want).forEach(function (id) { const t = want[id] && want[id].getAudioTracks()[0]; if (t && !src[id]) { const s = ac.createMediaStreamSource(new MediaStream([t])); s.connect(mix); src[id] = { t: t, n: s }; } });
  }

  function begin() {
    const type = kind(), wh = size();
    cv = document.createElement('canvas'); cv.width = wh[0]; cv.height = wh[1]; cx = cv.getContext('2d', { alpha: false });
    ac = new (window.AudioContext || window.webkitAudioContext)(); mix = ac.createMediaStreamDestination(); ac.resume().catch(function () { });   // stopped before the sound had started
    paint(); hearAll();
    const st = cv.captureStream(24); mix.stream.getAudioTracks().forEach(function (t) { st.addTrack(t); });
    try { rec = new MediaRecorder(st, { mimeType: type || undefined, videoBitsPerSecond: 2200000, audioBitsPerSecond: 96000 }); }
    catch (e) { quit(); R.on = ''; K.say(T('المتصفح ده مش بيعرف يسجّل. جرّب من كروم أو إيدج.', 'This browser cannot record. Try Chrome or Edge.')); ui(); return; }
    n = 0; ran = 0; since = Date.now(); R.on = 'on'; R.saved = null;
    part = { id: Date.now(), secs: 0, size: 0, type: rec.mimeType || type, title: K.title(), who: [], person: K.person(), done: false };
    who();
    const p = part;
    writes = tx('parts', 'readwrite', function (s) { return s.put(p); }).catch(full);
    rec.ondataavailable = function (e) {
      if (!e.data || !e.data.size) return;
      const c = { id: p.id, n: n++, blob: e.data }; p.size += e.data.size; p.secs = secs();
      writes = writes.then(function () { return tx('chunks', 'readwrite', function (s) { return s.put(c); }); }).then(function () { return tx('parts', 'readwrite', function (s) { return s.put(p); }); }).catch(full);
    };
    rec.onstop = function () {
      p.done = true;
      writes = writes.then(function () { return tx('parts', 'readwrite', function (s) { return s.put(p); }); }).catch(function () { }).then(function () { R.saved = p; note(p); ui(); shelf(); });
    };
    rec.start(4000);
    ticker = worker(1000 / 24, paint);
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () { });
    tellOn();
  }
  function full() { if (!part || R.on === '') return; K.say(T('مساحة الجهاز خلصت، فالتسجيل وقف. اللي اتسجّل قبل كده محفوظ.', 'This device is out of space, so recording stopped. What was recorded before is kept.')); stop(); }
  function worker(ms, fn) {
    try {
      const u = URL.createObjectURL(new Blob(['setInterval(function(){postMessage(0)},' + ms + ')'], { type: 'text/javascript' })), w = new Worker(u);
      w.onmessage = fn; return { stop: function () { w.terminate(); URL.revokeObjectURL(u); } };
    } catch (e) { const i = setInterval(fn, ms); return { stop: function () { clearInterval(i); } }; }
  }
  function quit() { if (ticker) ticker.stop(); ticker = null; Object.keys(src).forEach(function (k) { src[k].n.disconnect(); }); src = {}; if (ac) ac.close().catch(function () { }); ac = mix = null; }
  function stop() {
    if (!R.on) return;
    const was = R.on; R.on = '';
    if (rec && rec.state !== 'inactive') { if (since) { ran += Date.now() - since; since = 0; } part.secs = secs(); rec.stop(); }
    rec = null; quit(); R.said = {}; R.asked = {};
    K.send({ k: 'rec-off' });
    if (was === 'ask') R.saved = null;
    ui();
  }
  function note(p) { if (K.log) K.log(p.secs); }
  function who() { if (!part) return; Object.keys(K.S.peers).forEach(function (id) { const x = K.S.peers[id].name; if (x && R.said[id] && part.who.indexOf(x) < 0) part.who.push(x); }); }
  function tellOn() { K.send({ k: 'rec-on', name: K.S.name, live: R.on === 'on' }); }

  /* --------------------------------------------------- everybody says yes */
  function inside() { return Object.keys(K.S.peers).filter(function (id) { const p = K.S.peers[id]; return p.state !== 'blocked' && p.state !== 'failed'; }); }
  function press() {
    if (R.on) { stop(); return; }
    if (BY.on || BY.asking) return;
    R.no = ''; R.saved = null; R.said = {}; R.asked = {}; R.on = 'ask';
    tick(); ui();
  }
  /** Called on every change in the room: ask whoever has not been asked, start,
      pause or carry on. The only place that decides whether it may run. */
  function tick() {
    if (!K) return;
    if (BY.id && !K.S.peers[BY.id]) { BY.id = null; BY.on = BY.asking = false; ui(); }
    if (!R.on) return;
    const L = inside();
    L.forEach(function (id) { if (!R.said[id] && (!R.asked[id] || Date.now() - R.asked[id] > 5000)) { R.asked[id] = Date.now(); K.send({ k: 'rec-ask', to: id, name: K.S.name }); } });
    Object.keys(R.said).forEach(function (id) { if (!K.S.peers[id]) { delete R.said[id]; delete R.asked[id]; } });
    const all = L.every(function (id) { return R.said[id]; });
    if (all && R.on === 'ask') { begin(); ui(); return; }
    if (R.on === 'on' && !all) { if (rec.state === 'recording') rec.pause(); ran += Date.now() - since; since = 0; R.on = 'wait'; tellOn(); ui(); }
    else if (R.on === 'wait' && all) { if (rec.state === 'paused') rec.resume(); since = Date.now(); R.on = 'on'; tellOn(); ui(); }
    who(); hearAll();
  }
  function answer(yes) {
    const id = BY.id; BY.asking = false; BY.mine = yes;
    if (!yes) BY.on = false;
    K.send({ k: 'rec-say', to: id, yes: yes });
    ui();
  }
  function hear(p, x) {
    if (x.k === 'rec-ask') { if ((GUEST && p.guest) || (BY.asking && BY.id === p.id)) return; if (R.on) stop(); BY.id = p.id; BY.name = p.name; BY.asking = true; ui(); return; }
    if (x.k === 'rec-on') { if (p.id === BY.id && BY.mine) { BY.on = true; BY.live = !!x.live; ui(); } return; }
    if (x.k === 'rec-off') { if (p.id === BY.id) { BY.on = BY.asking = false; BY.id = null; BY.mine = null; ui(); } return; }
    if (x.k === 'rec-say' && R.on && R.asked[p.id]) {
      if (x.yes) { R.said[p.id] = 1; tick(); ui(); }
      else { R.no = p.name || T('حد', 'Somebody'); stop(); }
    }
  }
  function left() { if (R.on) stop(); BY.id = null; BY.on = BY.asking = false; }

  /* -------------------------------------------------------------- drawing */
  const DOT = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="4.6" fill="#FF5A4F"/></svg>', SQ = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><rect x="8.5" y="8.5" width="7" height="7" rx="1.2" fill="currentColor"/></svg>';
  function bar() {
    if (!can() || BY.on) return '';
    const t = R.on === 'ask' ? T('الغي الطلب', 'Cancel') : R.on ? T('وقّف التسجيل', 'Stop recording') : T('سجّل', 'Record');
    return '<button type="button" class="cl__b' + (R.on ? ' cl__b--rec' : '') + '" data-rec="press" aria-pressed="' + !!R.on + '">' + (R.on ? SQ : DOT) + '<span>' + esc(t) + '</span></button>';
  }
  function ui() {
    const box = $('[data-recbox]', K.host);
    K.rebar();
    if (!box) return;
    clearInterval(tUi);
    let h = '';
    if (BY.asking) h = '<div class="cl__ask" role="alertdialog" aria-live="assertive"><p><b>' + esc(T(G(BY.name + ' عايز يسجّل الجزء ده من المكالمة.', 'يرغب ' + BY.name + ' من دارك في تسجيل هذا الجزء من المكالمة.'), BY.name + ' would like to record this part of the call.')) + '</b> ' + esc(T(G('التسجيل بيتحفظ على جهازه بس. المكالمة هتكمل في الحالتين.', 'يُحفظ التسجيل على جهازه فقط، ويمكن لحضرتك إيقافه في أي وقت. وتستمر المكالمة في الحالتين.'), 'It is kept on their device only, and you can stop it at any time. The call carries on either way.')) + '</p><div><button type="button" class="btn btn--sm btn--gold" data-rec="yes">' + esc(T(G('موافق', 'أوافق'), 'I agree')) + '</button><button type="button" class="btn btn--sm btn--ghost" data-rec="no">' + esc(T(G('لأ', 'لا أوافق'), 'No')) + '</button></div></div>';
    else if (BY.on) h = '<p class="cl__rec"><i></i><b>' + esc(BY.live ? T(G('المكالمة بتتسجل', 'يجري تسجيل المكالمة'), 'This call is being recorded') : T(G('التسجيل واقف شوية', 'التسجيل متوقف مؤقتاً'), 'Recording is paused')) + '</b><span>' + esc(BY.name) + '</span><button type="button" class="linkish" data-rec="no">' + esc(T(G('وقّفه', 'إيقاف التسجيل'), 'Stop it')) + '</button></p>';
    else if (R.on === 'ask' || R.on === 'wait') h = '<p class="cl__rec is-wait"><i></i><b>' + esc(R.on === 'wait' ? T('التسجيل واقف: ', 'Paused: ') : '') + esc(T('مستني موافقة ', 'waiting for ') + inside().filter(function (id) { return !R.said[id]; }).map(function (id) { return K.S.peers[id].name || T('ضيف', 'a guest'); }).join(T('، ', ', '))) + '</b></p>';
    else if (R.on === 'on') h = '<p class="cl__rec"><i></i><b>' + esc(T('بتتسجل', 'Recording')) + '</b><span data-rect>' + clock(secs()) + '</span><small>' + esc(T('على جهازك إنت بس', 'on your device only')) + '</small></p>';
    else if (R.no) h = '<p class="cl__rec is-wait"><b>' + esc(R.saved ? T('التسجيل وقف: ', 'Recording stopped: ') + R.no + T(' مش عايز يكمّل التسجيل.', ' does not want it to go on.') : T('مفيش تسجيل: ', 'No recording: ') + R.no + T(' ما وافقش.', ' did not agree.')) + '</b></p>';
    if (!R.on && R.saved) h += '<p class="cl__rec is-ok"><b>' + esc(T('اتحفظ على جهازك: ', 'Saved on your device: ') + clock(R.saved.secs)) + '</b><button type="button" class="linkish" data-rec="show">' + esc(T('شوفه', 'Watch it')) + '</button></p>';
    box.innerHTML = h;
    /* a lost message must not leave everybody waiting: ask again */
    if (R.on === 'ask' || R.on === 'wait') tUi = setInterval(tick, 5500);
    if (R.on === 'on') tUi = setInterval(function () { const t = $('[data-rect]', K.host); if (t) t.textContent = clock(secs()); }, 500);
  }

  /** The list, wherever the page has a place for it. */
  function shelf() {
    const b = $('[data-shelf]', K.host);
    if (!b || GUEST || !window.indexedDB) return Promise.resolve();
    return list().then(function (L) {
      if (!b.isConnected) return;
      b.innerHTML = '<section class="panel cl__shelf"><header class="panel__h"><h2>' + esc(T('تسجيلاتي على الجهاز ده', 'My recordings on this device')) + '</h2></header><p class="panel__note">' + esc(T('محفوظة هنا بس، ومش بتترفع على أي حتة. لو مسحت بيانات المتصفح هتتمسح، فاحفظ المهم في ملف.', 'Kept only here, not uploaded anywhere. Clearing the browser\u2019s data deletes them, so save the important ones as files.')) + '</p>' +
        (L.length ? '<ul>' + L.map(function (p) {
          return '<li data-part="' + p.id + '"><div><b>' + esc(p.title) + '</b><small>' + esc(new Date(p.id).toLocaleString(K.ar() ? 'ar-EG-u-nu-latn' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' }) + ' · ' + clock(p.secs) + ' · ' + Math.max(1, Math.round(p.size / 1048576)) + T(' ميجا', ' MB') + (p.who.length ? ' · ' + p.who.join(T('، ', ', ')) : '')) + '</small></div><div class="acts">' +
            '<button type="button" class="ibtn ibtn--go" data-rec="play">' + esc(T('شوفه', 'Watch')) + '</button><button type="button" class="ibtn" data-rec="save">' + esc(T('احفظه كملف', 'Save as a file')) + '</button>' + (navigator.canShare ? '<button type="button" class="ibtn" data-rec="send">' + esc(T('ابعته', 'Send it')) + '</button>' : '') + '<button type="button" class="ibtn" data-rec="del">' + esc(T('امسحه', 'Delete')) + '</button></div><div data-player></div></li>';
        }).join('') + '</ul>' : '<p class="wsempty">' + esc(T('مفيش تسجيلات لسه. جوه أي مكالمة دوس «سجّل».', 'No recordings yet. Inside any call press "Record".')) + '</p>') + '</section>';
    }).catch(function () { b.innerHTML = ''; });
  }

  function click(e) {
    const b = e.target.closest('[data-rec]'); if (!b) return;
    const k = b.dataset.rec, li = b.closest('[data-part]');
    if (k === 'press') { press(); return; }
    if (k === 'yes' || k === 'no') { answer(k === 'yes'); return; }
    if (k === 'show') { const s = $('[data-shelf]', K.host); if (s) shelf().then(function () { s.scrollIntoView({ behavior: 'smooth', block: 'center' }); const p = $('[data-rec="play"]', s); if (p) p.click(); }); return; }
    if (!li) return;
    const id = Number(li.dataset.part);
    if (k === 'del') { if (window.confirm(T('تمسح التسجيل ده؟ مش هينفع يرجع.', 'Delete this recording? It cannot be brought back.'))) drop(id).then(shelf); return; }
    list().then(function (L) {
      const p = L.filter(function (x) { return x.id === id; })[0]; if (!p) return;
      return file(p).then(function (f) {
        if (k === 'play') {
          const h = $('[data-player]', li); if (h.firstChild) { URL.revokeObjectURL(h.firstChild.src); h.innerHTML = ''; return; }
          const v = document.createElement('video'); v.controls = true; v.playsInline = true; v.src = URL.createObjectURL(f); h.appendChild(v); v.play().catch(function () { });
        } else if (k === 'send' && navigator.canShare({ files: [f] })) navigator.share({ files: [f] }).catch(function () { });
        else { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000); if (k === 'send') K.say(T('الجهاز ده مش بيبعت الملف على طول. اتحفظ عندك، ابعته من واتساب.', 'This device cannot send the file directly. It is saved; send it from WhatsApp.')); }
      });
    });
  }
  function start(k) { K = k; K.host.addEventListener('click', click); window.addEventListener('beforeunload', function (e) { if (R.on === 'on' || R.on === 'wait') { e.preventDefault(); e.returnValue = ''; } }); window.addEventListener('pagehide', function () { if (rec && rec.state !== 'inactive') rec.requestData(); }); }

  return { start: start, hear: hear, tick: tick, left: left, bar: bar, ui: ui, shelf: shelf, can: can, busy: function () { return !!R.on; }, _r: R, _list: list, _file: file };
})();
