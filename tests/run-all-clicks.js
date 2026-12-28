/* Every page, as every kind of person, ten browsers at a time. About ten
   minutes. Results in one list at the end.      node tests/run-all-clicks.js */
const { spawn } = require('child_process'), path = require('path');
const T = ['today*4', 'plan*4', 'jobs*3', 'clients*2', 'lead=2*4', 'calendar*4', 'deals*4', 'requests*3', 'units*2', 'team*4', 'notices*2', 'tools*2', 'spread*3', 'me'].map(s => 'staff.html#' + s).concat(['inventory.html*4', 'inventory.html#unit=131621700*4', 'inventory.html#new*3', 'call.html*2']);
const V = ['index.html*2', 'properties.html*3', 'property.html?code=131612737*2', 'add-property.html', 'prices.html', 'owners.html', 'saved.html', 'my.html', 'contact.html', 'about.html', '404.html', 'join.html', 'visit.html', 'call.html', 'staff.html', 'madinaty-apartments-for-sale.html*2', 'madinaty-apartments-for-rent.html', 'madinaty-villas-for-sale.html', 'madinaty-apartments-instalments.html', 'madinaty-b12.html', 'noor-city.html'];
const extra = process.argv.slice(2), jobs = [];
const put = (who, list) => list.filter(x => wants(x)).forEach(x => { const [p, n] = x.split('*'); for (let k = 1; k <= (n || 1); k++) jobs.push([who, p, k + '/' + (n || 1)]); });
/* ONLY=inventory,units keeps the pages whose address holds one of these words */
const only = (process.env.ONLY || '').split(',').filter(Boolean), wants = x => !only.length || only.some(o => x.includes(o));
if (!extra.length || extra.includes('visitor')) put('visitor', V);
if (!extra.length || extra.includes('owner')) put('owner', T.concat(['staff.html#numbers', 'owner.html*4']));
if (!extra.length || extra.includes('agent')) put('agent', T);
/* Listed for a person to read, but not a reason to send anybody an email: a button that
   was used up the first time round, a tick measured while the page was still gliding, and
   sharing the screen, which a browser without a screen cannot do. */
const real = l => !/MISSED |COVERED "on" INPUT|call\.html: DEAD .*data-cl\]/.test(l);
const total = jobs.length, sum = {}, bad = []; let done = 0, pressed = 0, told = 0;
const next = () => { const j = jobs.shift(); if (!j) return Promise.resolve(); return new Promise(r => { const c = spawn(process.execPath, [path.join(__dirname, 'run-clicks.js'), 'press', j[0], j[1]].concat(extra.includes('phone') ? ['phone'] : []), { env: Object.assign({ SECONDS: '240' }, process.env, { SHARD: j[2] }) }); let s = ''; c.stdout.on('data', d => { s += d; }); c.on('close', () => {
  const m = /: (\d+) pressed \((\d+) there(.*)\)/.exec(s), k = j[0] + ' ' + j[1]; done++;
  if (!m && !j[3]) { done--; j[3] = 1; jobs.push(j); console.log('once more: ' + k + ' ' + j[2] + ' ' + s.slice(-200)); return r(); }      // the browser stumbled; a real fault stumbles twice
  if (!m) bad.push(k + ' ' + j[2] + ': did not finish. ' + s.slice(-300)); else { pressed += +m[1]; (sum[k] = sum[k] || [0, '']); sum[k][0] += +m[1]; sum[k][1] += m[3]; }
  s.split('\n').filter(l => /^ {5}\S|made-up database/.test(l)).forEach(l => bad.push(k + ': ' + l.trim()));
  console.log(done + '/' + total + ' ' + k + ' ' + j[2] + (m ? ' ' + m[1] + m[3] : ' FAILED'));
  /* said at once too, so a run that is stopped half way has not lost them */
  bad.slice(told).forEach(b => console.log('     ! ' + b)); told = bad.length; r(); }); }).then(next); };
Promise.all(Array.from({ length: +process.env.AT_ONCE || 9 }, next)).then(() => { console.log('\nPRESSED ' + pressed); Object.keys(sum).forEach(k => console.log('  ' + k + ': ' + sum[k][0] + sum[k][1])); console.log('\nTO LOOK AT ' + new Set(bad).size); [...new Set(bad)].forEach(b => console.log('  ' + b)); if (process.env.CI) [...new Set(bad)].filter(real).slice(0, 9).forEach(b => console.log('::error::' + b.replace(/\n/g, ' ').slice(0, 900))); process.exitCode = [...new Set(bad)].some(real) ? 1 : 0; });
