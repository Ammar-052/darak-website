/* =============================================================================
   How well does advert.js read an owner's message?      node tests/advert-check.js

   Every advert of the company was written by a person and typed into the boxes by
   a person. So: give the reader the text alone, and compare what it fills with
   what the team recorded. For each box: how often it said something, and how
   often that agrees with the record. A box it leaves empty costs one tap; a box
   it fills wrongly can be published, so the second number is the one that counts.
   "Wrong" includes adverts whose own text and record disagree, which is most of
   what is left: a nanny's room counted in the record and not in the text, a unit
   on an old plan recorded at the cash it is offered for.
   ========================================================================== */
const fs = require('fs'), vm = require('vm'), path = require('path'), R = path.join(__dirname, '..');
const w = {}; w.window = w; vm.createContext(w); ['data', 'advert'].forEach(f => vm.runInContext(fs.readFileSync(path.join(R, 'assets/js', f + '.js'), 'utf8'), w, { filename: f }));
const show = process.argv[2], S = {}, LEAST = { type: 93, city: 97, phase: 92, area: 93, price: 97, rent: 95, aspect: 95, purpose: 80, beds: 80, baths: 80 }; let n = 0;
for (const p of w.DARAK_DATA.properties) {
  let d; try { d = JSON.parse(fs.readFileSync(path.join(R, 'assets/data/desc', p.code + '.json'), 'utf8')); } catch (e) { continue; } if (!d.ar || d.ar.length < 60) continue; n++;
  const x = w.DARAK_ADVERT.read((p.title_ar || '') + '\n' + d.ar).data, I = p.installment || {}, J = x.installment || {};
  const facts = { type: [p.type, x.type], city: [p.city, x.city], phase: [p.phase, x.phase], area: [p.area, x.area], beds: [p.beds, x.beds], baths: [p.baths, x.baths], purpose: [p.purpose, x.purpose], floor: [p.floor, x.floor], view: [p.view, x.view], aspect: [p.aspect, x.aspect], finishing: [p.finishing, x.finishing], price: [p.price, x.price], rent: [(p.rent || {}).monthly, (x.rent || {}).monthly], total: [I.total, J.total], down: [I.down, J.down] };
  for (const k in facts) { const [a, b] = facts[k]; if (a == null || a === '' || (k === 'area' && p.type !== 'apartment' && x.land_area)) continue; const s = S[k] = S[k] || { all: 0, said: 0, right: 0 }; s.all++; if (b == null) continue; s.said++; const same = typeof a === 'number' && a > 20 ? Math.abs(a - b) <= a * .02 + 1 : String(a) === String(b); if (same) s.right++; else if (show === k && s.said - s.right <= 14) console.log(p.code, a, '<>', b, '|', ((p.title_ar || '') + ' / ' + d.ar).replace(/\s+/g, ' ').slice(0, 330)); }
}
let low = 0; console.log(n + ' adverts\n' + Object.keys(S).map(k => { const s = S[k], r = Math.round(100 * s.right / s.said); if (LEAST[k] && r < LEAST[k]) low++; return k.padEnd(10) + ' filled ' + String(Math.round(100 * s.said / s.all)).padStart(3) + '%   right ' + String(r).padStart(3) + '%  of ' + s.said + (LEAST[k] && r < LEAST[k] ? '   <- below ' + LEAST[k] : ''); }).join('\n'));
process.exit(low ? 1 : 0);
