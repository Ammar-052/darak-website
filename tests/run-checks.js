/* Runs the two older checks in a browser of its own and prints what they found.
     node tests/run-checks.js site | filter          BASE=... for another copy */
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const which = process.argv[2] || 'site', PORT = 8900 + Math.floor(Math.random() * 90), BASE = process.env.BASE || 'http://127.0.0.1:' + PORT;
const EDGE = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => fs.existsSync(p));
(async () => {
  const db = process.env.BASE ? null : spawn(process.execPath, [path.join(__dirname, 'standin/server.js'), path.join(__dirname, '..'), 'empty', 'jobs'], { env: Object.assign({}, process.env, { PORT: String(PORT), CACHE: '1' }), stdio: ['ignore', 'pipe', 'ignore'] });
  if (db) await new Promise(r => db.stdout.on('data', d => /stand-in on/.test(String(d)) && r()));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'darak-checks-'));
  const b = spawn(EDGE, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + dir, '--no-first-run', '--disable-extensions', '--disable-sync', '--mute-audio', '--window-size=1400,1000', '--disable-background-timer-throttling', 'about:blank'].concat(process.env.CI ? ['--no-sandbox'] : []), { stdio: ['ignore', 'ignore', 'pipe'] });
  const url = await new Promise(r => { let s = ''; b.stderr.on('data', d => { s += d; const m = /ws:\/\/\S+/.exec(s); if (m) r(m[0]); }); });
  const ws = new WebSocket(url); await new Promise(r => { ws.onopen = r; });
  let n = 0, sid; const wait = new Map(); ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && wait.has(m.id)) { wait.get(m.id)(m.result || {}); wait.delete(m.id); } };
  const send = (method, params) => new Promise(r => { const id = ++n; wait.set(id, r); ws.send(JSON.stringify({ id, method, params: params || {}, sessionId: sid })); });
  const { targetId } = await send('Target.createTarget', { url: BASE + '/tests/' + which + '-check.html' }); sid = (await send('Target.attachToTarget', { targetId, flatten: true })).sessionId;
  const js = async x => { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }); return r.result && r.result.value; };
  await new Promise(r => setTimeout(r, 2500));
  let out = '';
  if (which === 'site') { await js("document.getElementById('go').click()"); for (let i = 0; i < 220 && !(await js('!!window.__CHECK__')); i++) await new Promise(r => setTimeout(r, 500)); out = await js("JSON.stringify(window.__CHECK__)+'\\n'+[...document.querySelectorAll('.chk--bad')].map(e=>e.innerText.replace(/\\s+/g,' ')).join('\\n')"); }
  else for (let i = 0; i < 300; i++) { await new Promise(r => setTimeout(r, 500)); out = await js("(document.getElementById('verdict-text')||{}).textContent") || ''; if (out && !/Running/.test(out)) { out += '\n' + (await js("[...document.querySelectorAll('.chk--bad')].slice(0,40).map(e=>e.innerText.replace(/\\s+/g,' ')).join('\\n')") || ''); break; } }
  /* Something to say after the first line, or a verdict that is not a pass: that is a failure, and whoever runs this must hear it. */
  const wrong = !out || (which === 'site' ? out.trim().split('\n').length > 1 || !/^\{/.test(out) : /fail|wrong|broke|mismatch|✗/i.test(out.replace(/\b0 (fail\w*|wrong|broken|mismatch\w*)/gi, '')));
  console.log(out || 'no answer in time'); await require('./shut.js')(ws, b, db, dir); process.exit(wrong ? 1 : 0);
})();
