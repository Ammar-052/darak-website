/* =============================================================================
   read-facts.js -- WHAT THE ADVERT SAYS AND THE RECORD DOES NOT

     node tools/read-facts.js            writes assets/js/facts.js
     node tools/read-facts.js show 40    prints 40 units to check by eye
     node tools/read-facts.js pay        prints every unit with instalments left

   The portal's form has no box for the floor, the finishing, the model, the
   private garden or the instalments still owed, so 925 records say nothing
   about them while the advert's own words do. Buyers in Madinaty ask for
   exactly these (RESEARCH.md, the fourth study).

   The rule is the same as advert.js: an empty box is seen, a wrong number is
   published. Two different answers in one advert means no answer. Whatever is
   read here is laid UNDER the record (ui.js, withFacts): the moment somebody in
   the team fills the box, their word wins and this one is not used.

   The one that matters most is `pay`. 130-odd adverts were recorded as "cash"
   with a price that is only what is needed today, while the text says there are
   instalments until 2034. Shown as a cash price they are false bargains, and
   they drag the average price of a metre down.
   ========================================================================== */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
global.window = global;
require(path.join(ROOT, 'assets/js/data.js'));
const UNITS = global.DARAK_DATA.properties;
const L = '\\u0621-\\u064aa-z0-9';

function norm(s) {
  return String(s || '')
    .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
    .replace(/[\u0640\u064B-\u0652\u200e\u200f\u200b\ufe0f*#_`]/g, '').replace(/[إأآ]/g, 'ا').replace(/ى(?![\u0621-\u064a])/g, 'ي').replace(/ة/g, 'ه')
    .replace(/٫/g, '.').replace(/[٬،](?=\d{3})/g, ',').replace(/\u00a0/g, ' ').toLowerCase().replace(/[ \t]+/g, ' ');
}
const HOUSE = /^(villa|twinhouse|townhouse|ivilla|duplex|penthouse|land|chalet)$/;
const one = set => (set.size === 1 ? [...set][0] : undefined);
const all = (re, t) => { const s = new Set(); let m; re.lastIndex = 0; while ((m = re.exec(t))) { if (m[1] !== undefined) s.add(m[1]); if (m.index === re.lastIndex) re.lastIndex++; } return s; };

/* ---------------------------------------------------------------- the floor */
const ORD = [['0', 'ارضي'], ['1', 'اول|اولي'], ['2', 'تاني|ثاني|ثان'], ['3', 'تالت|ثالث|ثالت'], ['4', 'رابع'], ['5', 'خامس'], ['6', 'سادس'], ['7', 'سابع']];
const ordOf = w => { for (const o of ORD) if (new RegExp('^(?:' + o[1] + ')$').test(w)) return o[0]; return /^[0-7]$/.test(w) ? w : undefined; };
function floorOf(t) {
  const s = new Set(); let m;
  const re = new RegExp('(?:^|[^' + L + '])(?:و|ب|ف|في )?(?:ال|بال)?(?:دور|طابق)\\s*[:：|\\-–]*\\s*(?:ال)?([\\u0621-\\u064a]+|\\d)(?![' + L + '])', 'g');
  while ((m = re.exec(t))) { const f = ordOf(m[1]); if (f !== undefined) s.add(f); }
  if (new RegExp('(?:شقه|وحده|استوديو|ستوديو|محل|مكتب|عياده)\\s+(?:ال)?ارضي(?![' + L + '])|ارضي\\s*(?:ب|\\+|و|مع )\\s*(?:ال)?(?:حديقه|جاردن|جنينه)').test(t)) s.add('0');
  m = /(ground|first|second|third|fourth|fifth|1st|2nd|3rd|4th|5th)\s*floor/.exec(t);
  if (m) s.add({ ground: '0', first: '1', '1st': '1', second: '2', '2nd': '2', third: '3', '3rd': '3', fourth: '4', '4th': '4', fifth: '5', '5th': '5' }[m[1]]);
  return s;
}

/* ------------------------------------------------------------ the finishing */
const FIN = [
  ['red_brick', /طوب احمر|بدون تشطيب|من غير تشطيب|غير متشطب|علي الطوب|core and shell/],
  ['semi', /نصف[ -]?تشطيب|نص[ -]?تشطيب|semi[ -]?finished/],
  ['company', /تشطيبا?ت? (?:ال)?شركه|تشطيبا?ت? طلعت|تشطيبا?ت? المطور|developer finish/],
  ['special', /تشطيبا?ت?\s*(?:ال)?(?:خاصه|خاص|شخصيه|شخصي)(?![\u0621-\u064a])|special finish/],
  ['ultra', /(?:الترا|اولترا|هاي)\s*(?:سوبر\s*)?(?:لوكس|مودرن)|ultra\s*(?:super\s*)?lux|high ?lux/],
  ['super_lux', /سوبر\s*لوكس|super\s*lux/]
];
function finishOf(t) {
  const got = FIN.filter(f => f[1].test(t)).map(f => f[0]);
  const drop = k => { if (got.indexOf(k) > -1) got.splice(got.indexOf(k), 1); };
  if (got.indexOf('ultra') > -1) drop('super_lux');
  if (got.indexOf('ultra') > -1 || got.indexOf('super_lux') > -1) drop('special');       // the grade says more than "special"
  return got.length === 1 ? got[0] : undefined;
}

/* ------------------------------------------------------------------- money */
/* "3.800,000", "5100,000", "1.6 مليون", "800 الف": the ways it is typed */
const NUM = '(\\d[\\d.,]*\\d|\\d)\\s*(مليون|ملايين|الف|million|m(?![a-z0-9²])|k(?![a-z]))?';
function money(a, unit) {
  let n;
  if (/^\d{1,4}(?:[.,]\d{3})+$/.test(a)) n = Number(a.replace(/[.,]/g, ''));
  else if (/^\d+$/.test(a)) n = Number(a);
  else if (/^\d+[.,]\d{1,3}$/.test(a)) n = Number(a.replace(',', '.'));
  else return undefined;
  if (unit && n < 1000) n *= /الف|k/.test(unit) ? 1e3 : 1e6;
  else if (unit && /الف/.test(unit) && n < 10000) n *= 1e3;
  return Math.round(n);
}
/** the amounts written after a label on the same line, or on the next one */
function sums(lines, label, min, max, not) {
  const out = [];
  lines.forEach((l, i) => {
    const m = label.exec(l); if (!m) return;
    if (not && not.test(l)) return;
    let rest = l.slice(m.index + m[0].length), x = new RegExp('^[^\\d%]{0,60}?' + NUM).exec(rest);
    if (!x && !/\d/.test(rest) && lines[i + 1]) x = new RegExp('^[^\\d%]{0,12}?' + NUM).exec(lines[i + 1]);
    if (!x) return;
    const after = (x.input.slice(x.index + x[0].length) || '').trim();
    if (/^%/.test(after)) { const y = new RegExp('[:：=]\\s*' + NUM).exec(after); if (!y) return; x = y; }
    const v = money(x[1], x[2]);
    if (v >= min && v <= max) out.push(v);
  });
  return out;
}
const near = (a, b, r) => a > 0 && b > 0 && Math.abs(a / b - 1) <= (r || 0.035);

/** what a metre usually asks for this type in this city, among adverts that never mention instalments */
const USUAL = {};
function usual(p) {
  const k = p.type + '|' + p.city;
  if (!(k in USUAL)) {
    const mid = a => { a.sort((x, y) => x - y); return a.length >= 6 ? a[Math.floor(a.length / 2)] : 0; };
    const same = UNITS.filter(u => u.type === p.type && u.city === p.city && u.area);
    USUAL[k] = Math.max(mid(same.filter(u => u.purpose === 'sale_cash' && u.price && !/قسط|اقساط|أقساط|متبقي|مقدم/.test(textOf(u))).map(u => u.price / u.area)),
      mid(same.filter(u => u.purpose === 'sale_installment' && u.installment && u.installment.total).map(u => u.installment.total / u.area)));
  }
  return USUAL[k];
}
const TEXT = {};
function textOf(p) { if (!(p.code in TEXT)) { let d = {}; try { d = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/desc', p.code + '.json'), 'utf8')); } catch (e) { /* none */ } TEXT[p.code] = d.ar || ''; } return TEXT[p.code]; }

function payOf(p, t) {
  if (!/^sale_/.test(p.purpose)) return undefined;
  const rec = p.purpose === 'sale_cash' ? p.price : p.installment && p.installment.total;
  if (!(rec > 0)) return undefined;
  const lines = t.split(/\n|¦|•/).map(s => s.trim()).filter(Boolean);
  const said = lines.filter(l => !/عقد (?:ال)?ايجار|المستاجر|توفر|توفير|سعر الشركه الحالي/.test(l));
  /* "المتبقي حتى 2034: 2,760,000": the year is not the money */
  const talk = said.map(l => l.replace(/(?:حتي|لحد|لغايه|عام|سنه|(?<![\u0621-\u064a])ل)\s*(?:عام |سنه |نهايه )?20[2-4]\d(?!\d)/g, ' ').replace(/(^|\D)20[2-4]\d(?![\d.,])/g, '$1 '));
  const mixed = /شامل|بالاوفر|بال اوفر|^\W*(?:ال)?مطلوب|\+|مقدم/;
  const RX = {
    now: /(?:المقدم المطلوب|مطلوب مقدم|المطلوب مقدم|مقدم مطلوب|اجمالي المطلوب|المطلوب (?:لل|ل|عند ال)تنازل|المطلوب (?:ب|شامل |مع )?(?:ال)?اوفر|المطلوب \(|(?:^|[^\u0621-\u064a])(?:ال|ب|بال)?مقدم(?! تعاقد \d)|down ?payment)/,
    want: /(?:^|[^\u0621-\u064a])(?:السعر )?المطلوب(?! )|^مطلوب/,
    left: /(?:^|[^\u0621-\u064a])و?(?:ال)?(?:متبقي|باقي)/,
    mo: /(?:قسط|القسط|دفعه|الدفعه|اقساط)\s*(?:ال)?شهري/,
    yr: /(?:قسط|القسط|دفعه|الدفعه|اقساط)\s*(?:ال)?سنوي/,
    over: /(?:ال)?اوفر(?: ?برايس| ?price)?/,
    paid: /(?:ال)?مدفوع(?!ا)/,
    full: /اجمالي (?:ال)?(?:عقد|تعاقد|سعر|ثمن|قيمه|تعاقد)|(?:ال)?سعر (?:ال)?اجمالي|(?:ال)?اجمالي السعر|سعر العقد|قيمه العقد|total price/
  };
  /* a price that is written as "3,250,000 جنيه مقدم" */
  const pre = []; talk.forEach(l => { const m = new RegExp(NUM + '\\s*(?:جنيها?|جم|ج\\.?م|ج)?\\s*(?:مصري)?\\s*(?:ك)?مقدم').exec(l); if (m) { const v = money(m[1], m[2]); if (v >= 1e5) pre.push(v); } });
  const now = sums(talk, RX.now, 1e5, 9e7, /مقدم تعاقد من|اقل مقدم(?!.*\d{6})/).concat(pre), want = sums(talk, RX.want, 1e5, 2e8, /اوفر|مدفوع/);
  const left = sums(talk, RX.left, 5e4, 9e7, /(?:المتبقي|متبقي|باقي)[^\d]{0,16}\d{1,2}\s*(?:سنه|سنوات|سنين|قسط|اقساط|شهر)/);
  const mo = sums(talk, RX.mo, 1000, 9e5), yr = sums(talk, RX.yr, 5000, 9e6);
  const over = sums(talk, RX.over, 5e4, 5e7, mixed), paid = sums(talk, RX.paid, 5e4, 9e7, mixed), full = sums(talk, RX.full, 3e5, 5e8);
  let until, years;
  said.forEach(l => {
    if (!/قسط|اقساط|تقسيط|متبقي|باقي|سداد|ممتد|instal/.test(l)) return;
    let m = /(?:حتي|لحد|لغايه|الي|ل|until|to)\s*(?:عام|سنه|نهايه|شهر|يونيو|يناير|ديسمبر)?\s*(?:عام )?(20[23]\d)/.exec(l); if (m && +m[1] >= 2027 && +m[1] <= 2042) until = Math.max(until || 0, +m[1]);
    m = /(?:^|\D)(\d{1,2})\s*(?:سنه|سنوات|سنين|years)/.exec(l); if (m && +m[1] >= 1 && +m[1] <= 14 && /متبقي|باقي|قسط|اقساط|تقسيط/.test(l)) years = Math.max(years || 0, +m[1]);
  });
  const clear = /(?:بدون|من غير|بلا)\s*(?:اي\s*)?(?:اقساط|التزامات|قسط)|(?:لا توجد|لا يوجد|مفيش|مافيش|ليس عليها|دون)\s*(?:عليها\s*)?(?:اي\s*)?(?:انتظار او\s*)?(?:اقساط|التزامات)|خالص(?:ه|ين)?\s*(?:كاش|الثمن|الاقساط|بالكامل|من الاقساط)|مسدد(?:ه)?\s*بالكامل|كاش بالكامل|مدفوع(?:ه)?\s*بالكامل/.test(t);
  const says = /(?:متبقي|باقي|والباقي|المتبقي)[^\n]{0,30}(?:اقساط|قسط|الشركه|شركه طلعت)|اقساط (?:ممتده|مستمره|مريحه|شهريه|حتي|ل ?20)|(?:تكمل|استكمال|وكمل)[^\n]{0,24}(?:اقساط|قسط|تقسيط)/.test(talk.join('\n'));
  const part = /مقدم/.test(talk.join(' ')) && now.some(v => v > rec * .1 && v < rec * .97) || /مقدم/.test(talk.join(' ')) && now.some(v => near(v, rec));
  const hard = left.length || mo.length || yr.length || until || part;
  if (p.purpose === 'sale_cash' && !hard && !says) return undefined;
  if (p.purpose === 'sale_cash' && clear && !(left.length || (until && says))) return undefined;

  const o = {}, max = a => (a.length ? Math.max(...a) : undefined), first = a => (a.length ? a[0] : undefined);
  const nw = now.filter(v => v !== rec), exact = now.some(v => near(v, rec)), total = full.filter(v => near(v, rec));
  if (first(mo)) o.monthly = first(mo); if (first(yr) && first(yr) !== o.monthly) o.yearly = first(yr);
  if (until) o.until = until; else if (years) o.years = years;
  const ov = first(over); if (ov && ov < rec) o.over = ov;
  const pd = first(paid); if (pd && pd < rec * 1.2) o.paid = pd;
  let lf = max(left.filter(v => !near(v, rec, .001)));
  if (!lf && full.length && pd && full[0] > pd) lf = full[0] - pd;
  if (lf) o.left = lf;

  const contract = first(full.filter(v => !near(v, rec)));
  if (total.length) { o.is = 'total'; const n = max(nw.filter(v => v < rec * .97)); if (n) o.now = n; else if (pd && ov && pd + ov < rec) o.now = pd + ov; }
  else if (exact || (pd && ov && near(pd + ov, rec, .06))) o.is = 'now';
  else if (!nw.length && want.length && Math.max(...want) < rec * .97 && Math.max(...want) > rec * .1 && (lf || until || years || mo.length || yr.length || says)) { o.is = 'total'; o.now = Math.max(...want); }
  else if (nw.length && max(nw) < rec * .97) { o.is = 'total'; o.now = max(nw.filter(v => v < rec * .97)); }
  else if (want.some(v => near(v, rec)) && (lf || until || yr.length || mo.length) && (contract > rec || /متبقي|باقي/.test(t))) o.is = 'now';
  else o.is = 'ask';
  /* Half the going rate for a metre, and years of instalments to come: the
     number cannot be the whole price. */
  if (o.is === 'ask' && (lf || until || years || yr.length || mo.length) && p.area && !/^(shop|office|clinic|cafe|restaurant)$/.test(p.type)) { const m = usual(p); if (m && (p.purpose === 'sale_cash' ? rec / p.area < m * .7 : p.city !== 'southmed' && rec / p.area < m * .65 && want.some(v => near(v, rec)))) o.is = 'now'; }
  if (o.is === 'now' && lf) o.total = rec + lf;
  if (o.is === 'total' && o.now && lf && !near(o.now + lf, rec, .12)) delete o.left;
  if (o.is === 'total' && lf >= rec) delete o.left;
  Object.keys(o).forEach(k => { if (o[k] === undefined) delete o[k]; });
  /* A plan the record already calls a plan, with nothing new to say about it */
  if (p.purpose === 'sale_installment' && o.is === 'ask') { delete o.is; if (o.left >= rec) delete o.left; }
  if (!Object.keys(o).length) return undefined;
  o.at = rec;                         // the price it was read against: if that changes, forget all this
  return o;
}

/* ------------------------------------------------------------------ the lot */
const HAND = fs.existsSync(path.join(__dirname, 'facts-by-hand.json')) ? JSON.parse(fs.readFileSync(path.join(__dirname, 'facts-by-hand.json'), 'utf8')) : {};
/* The title names what it is and where, and the portal's box says another thing:
   B14 filed under B12, a shop in Craft Zone filed under Privado, a detached villa
   filed as a flat. Whoever filters by the box never meets it. Only the title
   counts (the body names the neighbours), only one name in it, and for a group
   nothing in the body may disagree. */
const PLACE = [['CRAFT', /كرافت|craft ?zone/], ['EASTHUB', /ايست ?هاب|east ?hub/], ['OPENAIR', /اوبن ?[اي]ير|open ?air/]];
const GROUP = /(?:^|[^a-z0-9])b ?-?(1[0-5]|[1-9])(?!\d)/g;
function placeOf(p, title, t) {
  if (p.city !== 'madinaty' || HOUSE.test(p.type)) return undefined;
  if (/^(shop|office|clinic|restaurant|cafe)$/.test(p.type)) { const s = PLACE.filter(x => x[1].test(title)); return s.length === 1 ? s[0][0] : undefined; }
  const b = one(all(GROUP, title)), every = all(GROUP, t);
  return p.phase && b && every.size === 1 ? 'B' + b : undefined;
}
function kindOf(p, title) {
  if (!/^(apartment|villa)$/.test(p.type)) return undefined;
  const t = title.replace(/(?:فيو|علي|حياه|امام|view)\s*(?:ال)?(?:فيلات|فيلا|villas?)|فيلات|فيلا مصغره/g, ' ');
  const twin = /توين|twin ?house/.test(t), town = /تاون|town ?house/.test(t), villa = /فيلا|فيللا|(?<![a-z])villa/.test(t);
  if (twin && town) return undefined;
  if (p.area >= 150 && (twin || town)) return twin ? 'twinhouse' : 'townhouse';
  if (p.type === 'apartment' && villa && p.area >= 150 && !/شقه|شقت/.test(t)) return 'villa';      // "a flat finished like a villa" is a flat
  if (p.type === 'apartment' && /شاليه|chalet/.test(t)) return 'chalet';
  return undefined;
}
function read(p) {
  let d = {}; try { d = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/desc', p.code + '.json'), 'utf8')); } catch (e) { /* title only */ }
  const arabic = s => (String(s || '').match(/[\u0621-\u064a]/g) || []).length;
  const body = arabic(d.ar) > 60 ? d.ar : (d.ar || '') + '\n' + (d.en || '');
  const title = norm(p.title_ar), t = title + '\n' + norm(body), f = {}, kind = kindOf(p, title);
  if (kind) { f.kind = { at: p.type, is: kind }; p = Object.assign({}, p, { type: kind }); }
  const spot = placeOf(p, title, t);
  if (spot && !p.phase) f.phase = spot;
  else if (spot && spot !== p.phase) f.place = { at: p.phase, is: spot };
  if (spot) p = Object.assign({}, p, { phase: spot });
  /* A studio is a flat with one bedroom; ten were filed with no number at all,
     and a search for one bedroom passed them by. */
  if (p.type === 'apartment' && !p.beds && !/\d\s*غرف|غرفت|غرف نوم/.test(t.replace(/(?:^|\D)1\s*غرف/g, ' ')) && /[اأ]?ستد*يو|ستوديو|studio|غرفه نوم/.test(t)) f.beds = 1;
  const house = HOUSE.test(p.type);

  if (!house) {
    /* Many adverts sign off with our own address: "second floor, over the bank" */
    const tf = t.split('\n').filter(l => !/البنك الاهلي|ايست ?ه[اب]|east ?h[ua]|مبني 16|s ?11(?!\d)|مقر|زورونا|عنوان(?:نا| الشركه| المكتب)/.test(l)).join('\n');
    const s = floorOf(tf), ts = floorOf(title), fl = one(ts) || one(s);
    if (fl !== undefined) f.floor = fl;
    if (/اخر دور|(?:ال)?دور (?:ال)?اخير|last floor/.test(t) && fl !== '0') f.last = 1;
    if (fl === undefined && !s.size && /(?:دور|طابق) (?:ال)?متكرر|typical floor/.test(tf)) f.floor = 'typ';
  }
  if (!house && /^sale|^rent/.test(p.purpose)) {
    const g = new Set(); let m;
    const a = /(?:حديقه|جاردن|جنينه)(?:\s*(?:خاصه|خاص|ملحقه|كبيره))*\s*(?:بمساحه|مساحتها|مساحه|حوالي)?\s*[:\-–+]*\s*(\d{2,3})\s*(?:م(?![\u0621-\u064a])|متر|m)/g, b = /(\d{2,3})\s*(?:م|متر|م2|م²|m²|m2|m)?\s*(?:ك)?(?:حديقه|جاردن خاص|جنينه)/g;
    while ((m = a.exec(t))) if (+m[1] >= 12 && +m[1] !== p.area) g.add(+m[1]);
    while ((m = b.exec(t))) if (+m[1] >= 12 && +m[1] !== p.area) g.add(+m[1]);
    m = /(?:حديقه|جاردن)\s*[+:]?\s*(\d{2,3})(?!\d)/.exec(title) || /\+\s*(\d{2,3})\s*(?:م|متر|م2|م²)?\s*(?:ك)?(?:حديقه|جاردن)/.exec(title); if (m && +m[1] >= 12 && +m[1] !== p.area) g.add(+m[1]);
    const n = one(g);
    if (n && (!p.area || n < p.area * 3)) f.garden = n;
    else if (/(?:حديقه|جاردن|جنينه)\s*(?:خاصه|خاص|ملحقه)|ارضي\s*(?:ب|\+|و)\s*(?:ال)?(?:حديقه|جاردن)|private garden/.test(t)) f.garden = 1;
    if (f.garden && f.floor && f.floor !== '0') delete f.garden;         // a third floor has a view of a garden, not a garden
    if (f.garden && !f.floor && f.garden > 1) f.floor = '0';
  }
  const fin = finishOf(t); if (fin) f.finishing = fin;

  const md = all(/(?:نموذج|موديل|model)\s*(?:رقم)?\s*[:：\-–]?\s*\(?\s*([a-z]\d?|\d{3})(?![\da-z])(?!\s*(?:م|متر|m))/g, t), model = one(md);
  if (model && !(/^\d/.test(model) && (+model === p.area || +model < 100 || +model > 900 || +model % 50)) && !(!house && /^[a-z]/.test(model))) f.model = model.toUpperCase();

  if (p.city === 'madinaty') {
    const c = one(all(/(?:^|[^\u0621-\u064a])(?:ال|ب|بال)?(?:مجموعه|مج)\s*(?:رقم)?\s*[:：\-–(]*\s*(\d{1,3})(?!\d)(?!\s*(?:م|متر|شق|وحد|فيل))/g, t));
    /* The number carries the B in front of it: 87 is in B8, 114 in B11, 141 in B14. */
    const from = c && !house && +c >= 11 && +c <= 159 ? 'B' + Math.floor(+c / 10) : '';
    if (c && from && p.phase === from) f.cluster = +c;
    else if (c && house && +c >= 10 && +c <= 40) f.cluster = +c;
    if (!p.phase) {
      const b = one(all(/(?:^|[^a-z0-9])b ?-?(1[0-5]|[1-9])(?!\d)/g, title)) || one(all(/(?:^|[^a-z0-9])b ?-?(1[0-5]|[1-9])(?!\d)/g, t));
      if (!house && b && (!from || from === 'B' + b)) { f.phase = 'B' + b; if (from) f.cluster = +c; }
      else if (!house && !b && from) { f.phase = from; f.cluster = +c; }
      else if (/بريفادو|privado/.test(title)) f.phase = 'PRIVADO';
    }
  }
  const bk = /(?:حجز|عقد|تعاقد|حجزها)[^\n\d]{0,16}(?:\d{1,2}\s*[\/\-]\s*)?(20(?:0[6-9]|1\d|2[0-5]))(?!\d)/.exec(t);
  if (bk) f.booked = +bk[1]; else if (/حجز قديم|عقد قديم|حجوزات قديمه|حجز اول يوم/.test(t)) f.booked = 1;
  if (/تخصيص/.test(t) && !/(?:مش|ليست?|وليست?|غير)\s*(?:ال)?تخصيص/.test(t) && /تخصيص\s*(?:شرطه|قوات|هيئه|مجتمعات|قديم|جيش|وزاره|القوات|الشرطه|مع|باقل)|(?:الشقه|الوحده|نوع التخصيص|التخصيص)\s*[:：]?\s*(?:تخصيص|شرطه|قديم|قوات)|- تخصيص/.test(t)) f.alloc = 1;
  const pay = payOf(p, t); if (pay) f.pay = pay;

  const h = HAND[p.code]; if (h && h.pay && f.pay) h.pay = Object.assign({}, f.pay, h.pay); if (h) Object.keys(h).forEach(k => { if (h[k] === null) delete f[k]; else f[k] = h[k]; });
  return Object.keys(f).length ? f : undefined;
}

const facts = {}; UNITS.forEach(p => { const f = read(p); if (f) facts[p.code] = f; });
module.exports = { read, facts, norm };
if (require.main !== module) return;

const mode = process.argv[2], count = k => Object.values(facts).filter(f => f[k] !== undefined).length;
if (mode === 'pay') {
  UNITS.forEach(p => { const f = facts[p.code]; if (!f || !f.pay) return; const y = Object.assign({}, f.pay); delete y.at; console.log(p.code, p.purpose === 'sale_cash' ? 'CASH' : 'plan', p.type, p.area, f.pay.at, JSON.stringify(y).replace(/"/g, '')); });
} else if (mode === 'show') {
  const n = Number(process.argv[3]) || 40, off = Number(process.argv[4]) || 0, list = UNITS.filter(p => facts[p.code]);
  for (let i = 0; i < n; i++) { const p = list[(off + Math.floor(i * list.length / n)) % list.length], f = Object.assign({}, facts[p.code]); delete f.pay; console.log(p.code, p.type, p.area, p.phase || '', JSON.stringify(f).replace(/"/g, '')); }
} else {
  const body = Object.keys(facts).map(c => '  ' + c + ': ' + JSON.stringify(facts[c]).replace(/"(\w+)":/g, '$1:')).join(',\n');
  fs.writeFileSync(path.join(ROOT, 'assets/js/facts.js'),
    '/* Generated by tools/read-facts.js: what each advert says in its own words and\n   the record has no box for. Laid under the record by ui.js; the team\'s own\n   boxes always win. Do not edit: fix the unit in the inventory instead. */\n' +
    'window.DARAK_FACTS = {\n' + body + '\n};\n');
  console.log('assets/js/facts.js', Object.keys(facts).length, 'units');
}
console.log(['kind', 'place', 'beds', 'floor', 'last', 'garden', 'finishing', 'model', 'cluster', 'phase', 'booked', 'alloc', 'pay'].map(k => k + ' ' + count(k)).join(' · '));
