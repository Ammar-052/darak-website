/* Closes a test's browser for certain.

   Edge hands itself to a second process as it starts, so killing the one we
   started leaves the real one running. Asking it to close works on a calm
   computer; on 27 December 2026 the computer was busy, the browsers never got
   the message, thirty of them piled up and the memory ran out. So: ask the
   browser for its own process number, ask it to close, wait, then make sure. */
const fs = require('fs'), sleep = ms => new Promise(r => setTimeout(r, ms));
let k = 900000;
function ask(ws, method, ms) {
  return new Promise(r => {
    const id = ++k, t = setTimeout(() => r(null), ms);
    const hear = e => { const m = JSON.parse(e.data); if (m.id === id) { clearTimeout(t); ws.removeEventListener('message', hear); r(m.result || null); } };
    try { ws.addEventListener('message', hear); ws.send(JSON.stringify({ id, method })); } catch (e) { clearTimeout(t); r(null); }
  });
}
const alive = pid => { try { process.kill(pid, 0); return true; } catch (e) { return false; } };
module.exports = async function shut(ws, b, db, dir) {
  let pid = 0;
  if (ws && ws.readyState === 1) {
    const i = await ask(ws, 'SystemInfo.getProcessInfo', 4000); pid = ((i && i.processInfo || []).find(p => p.type === 'browser') || {}).id || 0;
    await ask(ws, 'Browser.close', 1500);
    for (let n = 0; pid && n < 15 && alive(pid); n++) await sleep(200);
  }
  for (const p of [pid, b && b.pid]) if (p && alive(p)) try { process.kill(p); } catch (e) { }
  if (db) try { db.kill(); } catch (e) { }
  for (let n = 0; n < 6; n++) { try { fs.rmSync(dir, { recursive: true, force: true }); return; } catch (e) { await sleep(300); } }
};
