/* =============================================================================
   Watches the live site. Only reads.          node tests/watch.js [address]

   Opens every page, every file and link inside them, checks every unit's facts,
   opens photos of units chosen at random, and asks the database the questions a
   customer's browser asks. Prints what is wrong and ends with an error if
   anything is, which is what makes GitHub send the email. Then it leaves one
   line for the owner's page: when it last looked, and whether all was well.

   Runs every morning by itself: .github/workflows/watch.yml
   ========================================================================== */
const vm = require('vm');
const SITE = (process.argv[2] || 'https://darakmadinaty.com').replace(/\/+$/, '') + '/', SAY = !process.argv.includes('quiet');
const PAGES = ['index.html', 'properties.html', 'property.html', 'prices.html', 'owners.html', 'add-property.html', 'saved.html', 'my.html', 'contact.html', 'about.html', 'visit.html', 'join.html', 'call.html', 'staff.html', 'inventory.html', 'owner.html'].concat(require('fs').readdirSync(require('path').join(__dirname, '..')).filter(f => /^(madinaty-.*|noor-city)\.html$/.test(f)));
const bad = [], n = {}, sleep = ms => new Promise(r => setTimeout(r, ms)), count = (k, by) => { n[k] = (n[k] || 0) + (by === undefined ? 1 : by); };
/* One slow answer is not a fault: ask three times before saying so. */
async function get(u, o) {
  let last; for (let i = 0; i < 3; i++) { try { const r = await fetch(u, Object.assign({ signal: AbortSignal.timeout(20000), headers: { 'User-Agent': 'site-watch' } }, o || {})); if (r.ok || (r.status < 500 && r.status !== 429)) return r; last = r; } catch (e) { last = { ok: false, status: e.name || 'no answer' }; } await sleep(1500 * (i + 1)); } return last;
}
async function pool(list, k, job) { let i = 0; const go = async () => { while (i < list.length) { const x = list[i++]; try { await job(x); } catch (e) { bad.push(String(x).slice(0, 80) + ': ' + e.message); } } }; await Promise.all(Array.from({ length: k }, go)); }
const load = async names => { const w = { document: { documentElement: { lang: 'ar' }, addEventListener() { } } }; w.window = w; vm.createContext(w); for (const f of names) { const r = await get(SITE + 'assets/js/' + f + '?t=' + Date.now()); if (!r.ok) { bad.push(f + ' did not open (' + r.status + ')'); continue; } vm.runInContext(await r.text(), w, { filename: f }); } return w; };

(async () => {
  const t0 = Date.now(), files = new Map(), stamps = new Set();
  /* ---- pages, and everything they point to on our own site */
  await pool(PAGES, 6, async p => {
    const r = await get(SITE + p); count('pages'); if (!r.ok) { bad.push('page ' + p + ' did not open (' + r.status + ')'); return; }
    const h = await r.text(); if (!/<\/html>/i.test(h)) bad.push('page ' + p + ' came incomplete');
    for (const m of h.matchAll(/(?:src|href)="([^"]+)"/g)) { const u = m[1]; if (/^(https?:|\/\/|data:|#|mailto:|tel:|javascript:)/.test(u) || /[+'{$<]/.test(u)) continue; const f = u.split('#')[0]; if (!f) continue; const k = f.split('?')[0]; if (!files.has(k)) files.set(k, [f, p]); const v = /\.(?:js|css)\?v=(.+)$/.exec(f); if (v) stamps.add(v[1]); }
  });
  if (stamps.size > 1) bad.push('pages ask for different versions of the files: ' + [...stamps].join(', '));
  await pool([...files.keys()].filter(f => !PAGES.includes(f)), 10, async f => { count('files'); const r = await get(new URL(files.get(f)[0], SITE), { method: 'HEAD' }); if (!r.ok) bad.push('file ' + f + ' did not open (' + r.status + '), asked for by ' + files.get(f)[1]); });
  const ghost = await get(SITE + 'a-page-that-is-not-there.html'); if (ghost.status !== 404) bad.push('a page that does not exist answered ' + ghost.status + ' instead of 404');

  /* ---- units */
  const w = await load(['config.js', 'data.js']), D = w.DARAK_DATA || {}, P = D.properties || [], seen = new Set();
  count('units', P.length); if (P.length < 100) bad.push('only ' + P.length + ' units on the site');
  P.forEach(p => { const m = []; if (seen.has(p.code)) m.push('twice'); seen.add(p.code); if (!(p.title_ar || p.title_en)) m.push('no title'); if (!(p.price || p.rent || p.installment || p.ask)) m.push('no price'); if (!p.city) m.push('no city'); if (!(p.area > 0)) m.push('no area'); if (m.length) bad.push('unit ' + p.code + ': ' + m.join(', ')); });
  /* A photo now and then belongs to the photo host, not to us: a fault only when many fail. */
  const some = P.filter(p => p.pref && (p.imgs || []).length).sort(() => Math.random() - .5).slice(0, 60); let dark = [];
  await pool(some, 8, async p => { count('photos'); const r = await get(D.photo_base + p.pref + '/' + p.imgs[0] + '/668x452.webp', { method: 'HEAD' }); if (!r.ok) dark.push(p.code); });
  if (dark.length > 3) bad.push(dark.length + ' of ' + some.length + ' units have a first photo that does not open: ' + dark.slice(0, 10).join(', '));

  /* ---- the database, with the key every visitor's browser has */
  const c = (w.DARAK_CONFIG || {}).cloud || {}, ask = (fn, body) => get(String(c.url).replace(/\/+$/, '') + '/rest/v1/rpc/' + fn, { method: 'POST', headers: { apikey: c.anon_key, 'Content-Type': 'application/json', 'User-Agent': 'site-watch' }, body: JSON.stringify(body) });
  const q = async (name, fn, body, good) => { count('questions'); const r = await ask(fn, body); let j = null; try { j = await r.json(); } catch (e) { } if (!r.ok || (good && !good(j))) bad.push('database: ' + name + ' failed (' + r.status + ')'); return j; };
  await q('changed units', 'public_units_changed', { p_since: new Date(Date.now() - 864e5).toISOString() }, j => j && typeof j === 'object');
  await q('names to sign in', 'desk_names', {}, j => Array.isArray(j) ? j.length > 0 : !!j);
  await q('a stranger is refused', 'desk_units', { p_token: '00000000-0000-4000-8000-000000000000' }, j => j && j.ok === false);
  for (const t of ['desk_people', 'unit_private', 'leads', 'desk_deals']) { count('questions'); const r = await get(String(c.url).replace(/\/+$/, '') + '/rest/v1/' + t + '?select=*&limit=1', { headers: { apikey: c.anon_key, 'User-Agent': 'site-watch' } }); let j = null; try { j = await r.json(); } catch (e) { } if (r.ok && Array.isArray(j) && j.length) bad.push('PRIVATE: table ' + t + ' can be read by anybody'); }

  const said = n.pages + ' pages, ' + n.files + ' files, ' + n.units + ' units, ' + n.photos + ' photos, ' + n.questions + ' questions to the database, ' + Math.round((Date.now() - t0) / 1000) + 's';
  console.log(bad.length ? 'WRONG (' + bad.length + ')\n  ' + bad.slice(0, 60).join('\n  ') : 'ALL FINE'); console.log(said);
  if (SAY && c.url) { for (const b of bad.slice(0, 5)) await ask('site_fault', { p: { kind: 'watch', page: 'index.html', what: b, who: 'team', device: 'daily check' } }).catch(() => { }); await ask('site_fault', { p: { kind: 'beat', ok: !bad.length, what: said } }).catch(() => { }); }
  process.exit(bad.length ? 1 : 0);
})();
