/* =============================================================================
   Runs the click check in a browser of its own, with nobody watching.

     node tests/run-clicks.js links|press|both  visitor|agent|owner|all  [phone] [page …]

   It starts its own made-up database (tests/standin/server.js) and the Edge that is already on this computer, with an empty profile
   that is thrown away afterwards, so nobody's own browser, sign-in or saved
   units are touched. BASE=http://127.0.0.1:8091 points it at another copy.
   ========================================================================== */
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const [what = 'both', who = 'all', ...rest] = process.argv.slice(2), phone = rest.includes('phone'), only = rest.filter(x => x !== 'phone');
const PORT = 8200 + Math.floor(Math.random() * 700), BASE = process.env.BASE || 'http://127.0.0.1:' + PORT, EN = process.env.LANG_EN === '1';
const EDGE = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/chromium'].find(p => fs.existsSync(p));
const PUB = ['index.html', 'properties.html', 'property.html?code=131612737', 'add-property.html', 'prices.html', 'owners.html', 'saved.html', 'my.html', 'contact.html', 'about.html', '404.html', 'join.html', 'visit.html', 'call.html', 'staff.html'];
const TEAM = ['today', 'plan', 'jobs', 'clients', 'lead=2', 'calendar', 'deals', 'requests', 'units', 'team', 'notices', 'tools', 'me'].map(s => 'staff.html#' + s).concat(['inventory.html', 'inventory.html#unit=131621700', 'inventory.html#new', 'call.html']);
const BOSS = TEAM.concat(['staff.html#numbers', 'owner.html']);
const PAGES = { visitor: PUB, agent: TEAM, owner: BOSS };

(async () => {
  const db = process.env.BASE ? null : spawn(process.execPath, [path.join(__dirname, 'standin/server.js'), path.join(__dirname, '..'), 'empty', 'jobs'], { env: Object.assign({}, process.env, { PORT: String(PORT), CACHE: '1' }), stdio: ['ignore', 'pipe', 'pipe'] });
  const unknown = new Set(); if (db) { await new Promise(r => db.stdout.on('data', d => { d = String(d); if (/stand-in on/.test(d)) r(); d.split('\n').filter(l => /^(UNKNOWN|ERROR)/.test(l)).forEach(l => unknown.add(l.slice(0, 160))); })); }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'darak-clicks-'));
  const b = spawn(EDGE, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + dir, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync', '--mute-audio', '--window-size=1400,1000', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  // Edge hands itself to a second process as it starts: killing ours leaves it running, so it is asked to close.
  let ws; const end = c => { try { if (ws && ws.readyState === 1) ws.send('{"id":999999,"method":"Browser.close"}'); } catch (e) { } setTimeout(() => { try { b.kill(); if (db) db.kill(); } catch (e) { } setTimeout(() => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { } process.exit(c); }, 800); }, 400); };
  const url = await new Promise((r, j) => { let s = ''; b.stderr.on('data', d => { s += d; const m = /ws:\/\/\S+/.exec(s); if (m) r(m[0]); }); setTimeout(() => j(new Error('the browser did not start: ' + s.slice(0, 300))), 20000); });
  ws = new WebSocket(url); await new Promise(r => { ws.onopen = r; });
  let n = 0; const wait = new Map(); let loaded = () => { };
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && wait.has(m.id)) { const w = wait.get(m.id); wait.delete(m.id); m.error ? w.j(new Error(m.error.message)) : w.r(m.result); } else if (m.method === 'Page.loadEventFired') loaded(); };
  let sid; const send = (method, params) => new Promise((r, j) => { const id = ++n; wait.set(id, { r, j }); ws.send(JSON.stringify({ id, method, params: params || {}, sessionId: sid })); });
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  sid = (await send('Target.attachToTarget', { targetId, flatten: true })).sessionId;
  await send('Page.enable'); await send('Runtime.enable');
  const go = async u => { const p = new Promise(r => { loaded = r; }); await send('Page.navigate', { url: u }); await p; };
  const run = async code => { const r = await send('Runtime.evaluate', { expression: '(async()=>{' + code + '})()', awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text); return r.result.value; };
  const lib = "await new Promise((r,j)=>{const s=document.createElement('script');s.src='/__scan.js';s.onload=r;s.onerror=j;document.head.appendChild(s)});";

  let wrong = 0, pressed = 0, followed = 0;
  try {
    await go(BASE + '/index.html');
    console.log('made-up data:', await run(lib + 'return SEED()'));
    for (const w of who === 'all' ? ['visitor', 'agent', 'owner'] : [who]) {
      const list = only.length ? only : PAGES[w];
      await go(BASE + '/tests/click-check.html');
      await run(lib + 'const K = JSON.parse(localStorage.K); OUT(); localStorage.setItem("darak_lang","' + (EN ? 'en' : 'ar') + '");' + (w === 'visitor' ? '' : 'AS(K.' + (w === 'owner' ? 'ammar' : 'hisham') + ');'));
      if (what !== 'press') {
        const r = await run('return DARAK_CLICK.links(' + JSON.stringify(list) + ',{team:' + (w !== 'visitor') + ',w:' + (phone ? 390 : 1280) + '})');
        followed += r.links; wrong += r.bad.length;
        console.log('\n' + w + ': ' + r.links + ' links; ' + r.units + ' unit pages, ' + r.opened + ' opened; ' + r.stock + ' inventory units, ' + r.stockOpened + ' opened; wrong: ' + r.bad.length);
        r.bad.slice(0, 40).forEach(x => console.log('   ' + x));
      }
      if (what !== 'links') for (const p of list) {
        const r = await run('return DARAK_CLICK.press(' + JSON.stringify(p) + ',{w:' + (phone ? 390 : 1280) + ',shard:' + JSON.stringify(process.env.SHARD || '1/1') + ',seconds:' + (Number(process.env.SECONDS) || 600) + ',yes:' + (process.env.YES === '1') + '})');
        if (r.refused) throw new Error(r.refused);
        pressed += r.pressed; wrong += r.bad.length;
        console.log((r.bad.length ? '✗ ' : '✓ ') + w + ' ' + p + ': ' + r.pressed + ' pressed (' + r.buttons + ' there' + (r.lost ? ', ' + r.lost + ' not found again' : '') + (r.left ? ', ' + r.left + ' NOT REACHED in time' : '') + ')');
        r.bad.forEach(x => console.log('     ' + x.replace(p + ' → ', '')));
      }
    }
    unknown.forEach(l => console.log('   the made-up database: ' + l));
    console.log('\nTOTAL  ' + followed + ' links, ' + pressed + ' buttons, ' + wrong + ' to look at');
  } catch (e) { console.log('STOPPED', e.message); wrong = 1; }
  end(wrong ? 1 : 0);
})();
