/* =============================================================================
   A pair of hands: a browser of its own, a real mouse and a real keyboard.

   run-clicks.js presses everything and looks for what is broken. This is for
   walking through a piece of work the way a person does it, and for looking at
   the picture afterwards.

     const { open } = require('./hands');
     const h = await open({ who: 'ammar' });       // or 'hisham', or nobody
     await h.go('staff.html#units');
     await h.click('افتحه وصلّحه');                // by what it says, or a selector
     await h.type('[name=title]', 'اختبار');
     await h.see('اتحفظ');                          // fails if it is not on screen
     await h.shot('after');                         // a picture, in SHOTS
     await h.close();

   Made-up database only: it refuses any address that is not this computer.
   ========================================================================== */
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const EDGE = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => fs.existsSync(p));
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function open(o) {
  o = o || {};
  const PORT = 9100 + Math.floor(Math.random() * 800), BASE = o.base || 'http://127.0.0.1:' + PORT, W = o.phone ? 390 : (o.w || 1280), H = o.phone ? 844 : (o.h || 860);
  if (!/^http:\/\/127\.0\.0\.1:/.test(BASE)) throw new Error('only the made-up database on this computer');
  const SHOTS = o.shots || process.env.SHOTS || os.tmpdir(), said = [], asked = [], unknown = [];
  const db = o.base ? null : spawn(process.execPath, [path.join(__dirname, 'standin/server.js'), path.join(__dirname, '..'), 'empty', 'jobs'].concat(o.db || []), { env: Object.assign({}, process.env, { PORT: String(PORT), CACHE: '1' }), stdio: ['ignore', 'pipe', 'ignore'] });
  if (db) await new Promise(r => db.stdout.on('data', d => { d = String(d); if (/stand-in on/.test(d)) r(); d.split('\n').filter(l => /^(UNKNOWN|ERROR)/.test(l)).forEach(l => unknown.push(l.slice(0, 200))); }));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'darak-hands-'));
  const b = spawn(EDGE, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + dir, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync', '--mute-audio', '--window-size=' + W + ',' + H, '--disable-background-timer-throttling', 'about:blank'].concat(process.env.CI ? ['--no-sandbox'] : []), { stdio: ['ignore', 'ignore', 'pipe'] });
  const url = await new Promise((r, j) => { let s = ''; b.stderr.on('data', d => { s += d; const m = /ws:\/\/\S+/.exec(s); if (m) r(m[0]); }); setTimeout(() => j(new Error('the browser did not start')), 20000); });
  const ws = new WebSocket(url); await new Promise(r => { ws.onopen = r; });
  let n = 0, sid, pending = 0, loaded = () => { }, tabs = []; const wait = new Map();
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && wait.has(m.id)) { const w = wait.get(m.id); wait.delete(m.id); return m.error ? w.j(new Error(m.error.message)) : w.r(m.result); }
    const p = m.params || {};
    if (m.method === 'Page.loadEventFired') loaded();
    else if (m.method === 'Network.requestWillBeSent') pending++;
    else if (m.method === 'Network.loadingFinished' || m.method === 'Network.loadingFailed') pending = Math.max(0, pending - 1);
    else if (m.method === 'Runtime.exceptionThrown') said.push('CRASH ' + String((p.exceptionDetails.exception || {}).description || p.exceptionDetails.text).split('\n').slice(0, 2).join(' '));
    else if (m.method === 'Runtime.consoleAPICalled' && p.type === 'error') said.push('ERROR ' + p.args.map(a => a.value || a.description || '').join(' ').slice(0, 200));
    else if (m.method === 'Target.targetCreated' && p.targetInfo.type === 'page') tabs.push(p.targetInfo);
    else if (m.method === 'Page.javascriptDialogOpening') { asked.push(p.message); send('Page.handleJavaScriptDialog', { accept: true }); }
  };
  const send = (method, params, s) => new Promise((r, j) => { const id = ++n; wait.set(id, { r, j }); ws.send(JSON.stringify({ id, method, params: params || {}, sessionId: s === null ? undefined : sid })); });
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' }, null);
  sid = (await send('Target.attachToTarget', { targetId, flatten: true }, null)).sessionId;
  await send('Target.setDiscoverTargets', { discover: true }, null); tabs = [];
  for (const d of ['Page', 'Runtime', 'Network']) await send(d + '.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: !!o.phone });
  if (o.phone) await send('Emulation.setTouchEmulationEnabled', { enabled: true });

  const js = async x => { const r = await send('Runtime.evaluate', { expression: '(async()=>{' + (/\breturn\b/.test(x) ? x : 'return (' + x + ')') + '})()', awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(String((r.exceptionDetails.exception || {}).description || r.exceptionDetails.text).slice(0, 300)); return r.result.value; };
  const calm = async (ms) => { let quiet = 0; for (let i = 0; i < 80 && quiet < 4; i++) { await sleep(60); quiet = pending ? 0 : quiet + 1; if (i > 60) pending = 0; } if (ms) await sleep(ms); };
  // the smallest thing on screen that says this, or the selector, and is really on top
  const FIND = `const seen=e=>{const r=e.getBoundingClientRect();return r.width>1&&r.height>1&&(!e.checkVisibility||e.checkVisibility({visibilityProperty:true}))};
    const norm=s=>String(s||'').replace(/\\s+/g,' ').trim();let l=[];
    if(/^[.#\\[]|^[a-z]+[\\[.#: ]/.test(Q)){try{l=[...document.querySelectorAll(Q)].filter(seen)}catch(e){}}
    if(!l.length){const c=[...document.querySelectorAll('button,a,label,summary,[role=button],[data-go],select,input,textarea,h1,h2,h3,p,span,li,td,b,div')].filter(seen);
      const own=e=>norm(e.innerText||e.getAttribute('aria-label')||e.placeholder);
      l=c.filter(e=>own(e)===Q); if(!l.length) l=c.filter(e=>norm(e.getAttribute('aria-label'))===Q); if(!l.length) l=c.filter(e=>own(e).includes(Q)).sort((a,b)=>own(a).length-own(b).length);
      const act=l.filter(e=>e.matches('button,a,label,summary,select,input,textarea,[role=button]')); if(act.length) l=act; }
    const e=l[N];`;
  const spot = async (q, i) => {
    for (let k = 0; k < 40; k++) {
      const r = await js(`const Q=${JSON.stringify(q)},N=${i || 0};${FIND} if(!e) return null; const s0=e.getBoundingClientRect(); if(s0.top<70||s0.bottom>innerHeight-80) e.scrollIntoView({block:'center',behavior:'instant'}); await new Promise(r=>setTimeout(r,60));
        const s=e.getBoundingClientRect(),x=Math.min(innerWidth-2,Math.max(2,s.left+s.width/2)),y=Math.min(innerHeight-2,Math.max(2,s.top+s.height/2)),t=document.elementFromPoint(x,y);
        return {x,y,on:!!t&&(e.contains(t)||t.contains(e)||!!(t.closest('label')&&t.closest('label').contains(e))),over:t?t.tagName+'.'+String(t.className.baseVal||t.className).slice(0,50):''};`);
      if (r && (r.on || k > 12)) { if (!r.on) throw new Error('"' + q + '" is covered by ' + r.over); return r; }
      await sleep(100);
    }
    throw new Error('"' + q + '" is not on the page');
  };
  const h = {
    said, asked, unknown, js, calm, sleep, BASE,
    async go(p) { const same = await js('location.href.split("#")[0]').catch(() => ''), to = BASE + '/' + p; if (same === to.split('#')[0]) await send('Page.navigate', { url: 'about:blank' }).then(() => sleep(80)); const w = new Promise(r => { loaded = r; }); pending = 0; await send('Page.navigate', { url: to }); await Promise.race([w, sleep(15000)]); await calm(150); },
    // the mouse going somewhere without pressing, a little at a time as a hand does
    async move(from, to, steps) { const n = steps || 14; for (let k = 0; k <= n; k++) { await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: from.x + (to.x - from.x) * k / n, y: from.y + (to.y - from.y) * k / n }); await sleep(25); } },
    async press(p) { for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', clickCount: 1 }); await calm(60); },
    // press, carry, let go; and the wheel under the middle finger
    async drag(from, to, steps) { const n = steps || 16; await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: from.x, y: from.y }); await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: from.x, y: from.y, button: 'left', buttons: 1, clickCount: 1 }); for (let k = 1; k <= n; k++) { await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: from.x + (to.x - from.x) * k / n, y: from.y + (to.y - from.y) * k / n, button: 'left', buttons: 1 }); await sleep(18); } await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: to.x, y: to.y, button: 'left', clickCount: 1 }); await sleep(150); await calm(80); },
    // the same with a finger: the phone may keep the pull for itself (a scroll), and then the page never hears the end of it
    async swipe(from, to) { const pt = p => [{ x: p.x, y: p.y, id: 1 }]; await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(from) }); for (let k = 1; k <= 12; k++) { await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt({ x: from.x + (to.x - from.x) * k / 12, y: from.y + (to.y - from.y) * k / 12 }) }); await sleep(16); } await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(300); await calm(80); },
    async wheel(p, dy) { await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: p.x, y: p.y, deltaX: 0, deltaY: dy }); await sleep(260); },
    async click(q, i) { const p = await spot(q, i); await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y }); await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: p.x, y: p.y, button: 'left', clickCount: 1 }); await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p.x, y: p.y, button: 'left', clickCount: 1 }); await sleep(120); await calm(80); },
    async type(q, text, i) { await h.click(q, i); await js('const a=document.activeElement; if(a&&a.select) a.select(); return 1'); if (String(text) === '') { for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: 'Delete', code: 'Delete', windowsVirtualKeyCode: 46 }); } else await send('Input.insertText', { text: String(text) }); await sleep(40); },
    async arrow(k) { const c = { ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 }[k]; for (const type of ['rawKeyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: k, code: k, windowsVirtualKeyCode: c, nativeVirtualKeyCode: c }); await sleep(60); },
    async insert(t) { await send('Input.insertText', { text: String(t) }); await sleep(30); },
    // a list drawn by Windows itself cannot be photographed or clicked from here
    async pick(q, value, i) { await spot(q, i); const r = await js(`const Q=${JSON.stringify(q)},N=${i || 0},V=${JSON.stringify(String(value))};${FIND} const o=[...e.options].find(x=>x.value===V)||[...e.options].find(x=>x.text.trim()===V)||[...e.options].find(x=>x.text.includes(V)); if(!o) return 0; e.value=o.value; e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true})); return 1`); if (!r) throw new Error('no "' + value + '" in ' + q); await calm(60); },
    async day(q, value, i) { await spot(q, i); await js(`const Q=${JSON.stringify(q)},N=${i || 0};${FIND} e.value=${JSON.stringify(value)}; e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true})); return 1`); await calm(40); },
    async key(k) { for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: k, code: k, windowsVirtualKeyCode: { Enter: 13, Escape: 27, Tab: 9 }[k] || 0 }); await calm(60); },
    async text() { return js('document.body.innerText'); },
    async has(t) { return js(`document.body.innerText.replace(/\\s+/g,' ').includes(${JSON.stringify(t)})`); },
    async see(t) { for (let i = 0; i < 30; i++) { if (await h.has(t)) return true; await sleep(100); } throw new Error('expected to see "' + t + '"'); },
    async gone(t) { for (let i = 0; i < 20; i++) { if (!(await h.has(t))) return true; await sleep(100); } throw new Error('"' + t + '" should not be here'); },
    async shot(name, full) { const m = full ? (await send('Page.getLayoutMetrics')).cssContentSize : null; const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 80, captureBeyondViewport: !!full, clip: full ? { x: 0, y: 0, width: m.width, height: Math.min(m.height, 6000), scale: 1 } : undefined }); const f = path.join(SHOTS, name + '.jpg'); fs.writeFileSync(f, Buffer.from(r.data, 'base64')); return f; },
    async where() { return js('location.pathname.slice(1)+location.search+location.hash'); },
    async opened() { const t = tabs.slice(); tabs = []; for (const x of t) await send('Target.closeTarget', { targetId: x.targetId }, null).catch(() => { }); return t.map(x => x.url); },
    async as(who) { await h.go('index.html'); await js("await new Promise((r,j)=>{const s=document.createElement('script');s.src='/__scan.js';s.onload=r;s.onerror=j;document.head.appendChild(s)}); if(!localStorage.K) await SEED(); const K=JSON.parse(localStorage.K); OUT(); localStorage.setItem('darak_lang'," + JSON.stringify(o.lang || 'ar') + "); " + (who ? "if(!K[" + JSON.stringify(who) + "]) throw new Error('nobody called " + who + "'); AS(K[" + JSON.stringify(who) + "]);" : '') + ' return 1'); },
    async close() { await require('./shut.js')(ws, b, db, dir); }
  };
  await h.as(o.who);
  return h;
}

/* Several walks at once, each with a browser of its own. A walk that breaks
   leaves a picture of where it broke, and is walked once more by itself: a fault
   breaks twice, a browser that stumbled does not. On GitHub both are written
   where they can be read without signing in. */
const tell = (kind, t) => { if (process.env.CI) console.log('::' + kind + '::' + String(t).replace(/\n/g, ' ').slice(0, 900)); };
async function walks(list, max) {
  let bad = 0; const left = list.slice();
  const one = async () => {
    const w = left.shift(); if (!w) return; const t = Date.now(); let h;
    try { h = await open(w); await w.walk(h); if (h.said.length || h.unknown.length) throw new Error('the page complained: ' + h.said.concat(h.unknown).slice(0, 4).join(' | ')); console.log('✓ ' + w.name + ' (' + Math.round((Date.now() - t) / 1000) + 's)'); }
    catch (e) { const again = !w.again; if (again) { w.again = 1; left.push(w); } else bad++; tell(again ? 'warning' : 'error', w.name + ': ' + e.message); let f = ''; try { f = await h.shot('BROKE-' + w.name.replace(/[^\w؀-ۿ]+/g, '-')); } catch (x) { } console.log((again ? '↻ once more: ' : '✗ ') + w.name + ': ' + e.message + (h && h.said.length && !/^the page complained/.test(e.message) ? ' | ' + h.said.slice(0, 3).join(' | ') : '') + (f ? '  [' + f + ']' : '')); }
    if (h) await h.close(); return one();
  };
  await Promise.all(Array.from({ length: Math.min(max || 4, list.length) }, one));
  console.log(bad ? bad + ' of ' + list.length + ' broke' : 'all ' + list.length + ' walks went through');
  return bad;
}
module.exports = { open, walks, tell };
