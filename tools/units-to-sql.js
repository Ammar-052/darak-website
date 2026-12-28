/* Turn the catalogue the site ships today (assets/js/data.js plus the full
   photo list in assets/data/desc/<code>.json) into INSERTs for the units
   table in supabase/0012-the-inventory.sql.

     node tools/units-to-sql.js <out-dir> [units-per-file]

   Writes <out-dir>/units-1.sql, units-2.sql, ... small enough to paste into
   the Supabase SQL editor one at a time. Safe to run twice, and after every
   fresh reading of the portal: a unit nobody in the office has touched is
   brought up to date, and a unit somebody has edited (updated_by is set) is
   left exactly as they left it.

   updated_at is set to `live_since` in data.js, not to now. The public
   pages ask the database for "anything touched since live_since";
   stamped with now(), every imported unit would count as changed and
   every page would download the whole catalogue twice.

   The long descriptions are NOT copied. They stay in assets/data/desc/
   until somebody edits a unit, and the inventory page reads them from
   there when the database has none. */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const out = process.argv[2];
const per = Number(process.argv[3] || 450);
if (!out) { console.error('usage: node tools/units-to-sql.js <out-dir> [per-file]'); process.exit(1); }

global.window = global;
require(path.join(ROOT, 'assets/js/data.js'));
const D = global.DARAK_DATA;
const BUILT = D.live_since || D.built_at || '2026-12-15T00:00:00Z';

function quote(s) {
  // dollar quoting with a tag that cannot occur in the text
  let tag = 'u';
  while (s.indexOf('$' + tag + '$') >= 0) tag += 'x';
  return '$' + tag + '$' + s + '$' + tag + '$';
}

const rows = D.properties.map(p => {
  const d = Object.assign({}, p);
  const file = path.join(ROOT, 'assets/data/desc', String(p.code) + '.json');
  if (fs.existsSync(file)) {
    const x = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (x.imgs && x.imgs.length > (d.imgs || []).length && x.pref === d.pref) d.imgs = x.imgs;
  }
  d.nimg = (d.imgs || []).length;
  const status = d.status || 'live';
  const agent = d.agent || null;
  delete d.code; delete d.status;
  const added = /^\d{4}-\d{2}-\d{2}/.test(p.added || '') ? p.added.slice(0, 10) : BUILT.slice(0, 10);
  return '(' + p.code + ", '" + status + "', " + quote(JSON.stringify(d)) + '::jsonb, ' +
    (agent ? quote(agent) : 'null') + ", 'pf-import', '" + added + "'::timestamptz, '" + BUILT + "'::timestamptz)";
});

fs.mkdirSync(out, { recursive: true });
let n = 0;
for (let i = 0; i < rows.length; i += per) {
  n++;
  const sql =
    '-- units ' + (i + 1) + '-' + Math.min(i + per, rows.length) + ' of ' + rows.length + '\n' +
    'insert into public.units (code, status, data, agent, source, created_at, updated_at) values\n' +
    rows.slice(i, i + per).join(',\n') + '\n' +
    'on conflict (code) do update\n' +
    '   set data = excluded.data, agent = excluded.agent, updated_at = excluded.updated_at\n' +
    ' where units.updated_by is null;\n' +
    "select count(*) as units, count(*) filter (where data ? 'check') as to_confirm, count(*) filter (where updated_by is not null) as edited_by_team, max(updated_at) as stamp from public.units;\n";
  fs.writeFileSync(path.join(out, 'units-' + n + '.sql'), sql);
  console.log('units-' + n + '.sql', Buffer.byteLength(sql), 'bytes');
}
console.log(rows.length, 'units in', n, 'files');
