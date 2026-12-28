/* =============================================================================
   Does the search box understand people?            node tests/ask-check.js [all]

   The sentences are the kind people write when they look for a home in Madinaty,
   put together from how "wanted" posts are worded (December 2026); nobody's post
   is copied. For each: what the box must have understood, and that the results
   page has something to show for it. "all" prints every sentence and its answer.
   ========================================================================== */
const w = require('./engine')(['ask', 'watch']);

const CASES = [
  ['مطلوب شقة 116 متر دور متكرر كاش من المالك', { type: ['apartment'], area_min: '114', area_max: '118', floor: 'typ', purpose: 'sale_cash' }],
  ['مطلوب للشراء شقة 140 متر في B12 دور متكرر', { group: v => v !== 'rent', area_min: '138', zones: ['B12'], floor: 'typ' }],
  ['عايز شقة 107 متر تشطيب شركة', { area_min: '105', finishing: 'company', words: undefined }],
  ['شقة 165 متر فيو وايد جاردن', { area_min: v => +v >= 148, view: v => v && v.length > 0 }],
  ['مطلوب شقة حجز قديم طلعت مصطفى مش تخصيص', { booked: '1' }],
  ['شقة أرضي بجاردن في مدينتي', { garden: '1', city: 'madinaty', floor: undefined }],
  ['شقة بحديقة خاصة للبيع', { garden: '1', group: v => v !== 'rent' }],
  ['مطلوب شقة إيجار بادجيت 25 الف', { group: 'rent', price_max: '25000' }],
  ['محتاج شقة للايجار بادجيت 30', { group: 'rent', price_max: '30000' }],
  ['مطلوب ايجار شقة مفروشة غرفتين اليوم لحد 35 الف', { group: 'rent', beds: '2', price_max: '35000' }],
  ['شقة للايجار مدة سنة ميزانية 20000', { group: 'rent', price_max: '20000' }],
  ['استديو مفروش للايجار', { group: 'rent', type: ['apartment'], beds: '1' }],
  ['شقة فاضية ايجار بالمطبخ والتكييفات', { group: 'rent', amenities: ['kitchen', 'ac'] }],
  ['شقه في مجموعة 122', { cluster: '122' }],
  ['شقة مجموعة 87 مدينتي', { city: 'madinaty' }],
  ['شقة استلام فوري', { ready: '1' }],
  ['شقة الدور التالت 3 غرف', { floor: '3', beds: '3' }],
  ['شقة بمقدم 2 مليون', { max_down: '2000000', purpose: 'sale_installment' }],
  ['شقة تقسيط مقدم في حدود 3 مليون في نور', { max_down: '3000000', city: 'noor' }],
  ['فيلا في مدينتي', { type: v => v.includes('villa'), city: 'madinaty' }],
  ['شقة تحت 6 مليون', { price_max: '6000000' }],
  ['شقة الترا سوبر لوكس', { finishing: 'ultra' }],
  ['شقة نص تشطيب', { finishing: 'semi', words: undefined }],
  ['شقة حوالي 100 متر', { area_min: '90', area_max: '110' }],
  ['apartment 116 m typical floor cash', { area_min: '114', floor: 'typ', purpose: 'sale_cash' }],
  ['flat for rent up to 30k furnished', { group: 'rent', price_max: '30000' }],
  ['ground floor with private garden madinaty', { garden: '1', city: 'madinaty' }]
];
let bad = 0; const same = (a, b) => (typeof b === 'function' ? !!b(a) : JSON.stringify(a) === JSON.stringify(b));
for (const [text, want] of CASES) {
  const r = w.DARAK_ASK.parse(text), f = r.f || {}, wrong = Object.keys(want).filter(k => !same(f[k], want[k]));
  const n = w.DARAK.search(Object.assign({ group: 'sale' }, f, { words: f.words })).length;
  /* and it says so in words: no inside code ("typ", "1") may reach a reader */
  (r.recorded || []).forEach(x => { const said = w.DARAK_ASK.named(x); if (!said || said === String(x.value) || !/[\u0600-\u06FF]/.test(said) || /[a-z]{2,}/i.test(said)) wrong.push('says "' + said + '" for ' + x.field); });
  if (wrong.length) bad++;
  if (wrong.length || process.argv[2] === 'all') console.log((wrong.length ? 'WRONG ' : 'ok    ') + text + '\n        ' + JSON.stringify(f) + '  -> ' + n + ' units' + (wrong.length ? '\n        wanted ' + wrong.map(k => k + '=' + (typeof want[k] === 'function' ? '(rule)' : JSON.stringify(want[k]))).join(' ') : '') + ((r.notes || []).length ? '\n        ' + r.notes.join(' | ') : ''));
}
console.log((CASES.length - bad) + '/' + CASES.length + ' sentences understood');

/* A saved search is called by everything that was chosen. Each filter has to
   change the name, and in Arabic no inside code may show. */
const FILTERS = { purpose: 'rent_furnished', group: 'rent', city: 'noor', zones: ['B12'], beds: '3', baths: '2', price_min: '1000000', price_max: '6000000', area_min: '114', area_max: '118', floor: 'typ', finishing: 'super_lux', garden: '1', cluster: '122', model: '100', booked: '1', ready: '1', max_down: '2000000', min_years: '5', view: ['garden'], aspect: ['north'], furnished: ['full'], amenities: ['kitchen'], deal: '1', sure: '1', fresh: '1', featured: '1', code: '131612737' };
const plain = w.DARAK_WATCH.describe({ type: ['apartment'] }), mute = Object.keys(FILTERS).filter(k => {
  const s = w.DARAK_WATCH.describe({ type: ['apartment'], [k]: FILTERS[k] });
  if (process.argv[2] === 'all') console.log('  ' + k + ': ' + s);
  return s === plain || /[a-z_]{3,}/.test(s);
});
if (mute.length) { bad++; console.log('A saved search does not say: ' + mute.join(', ')); } else console.log(Object.keys(FILTERS).length + ' filters named in a saved search');
process.exit(bad ? 1 : 0);
