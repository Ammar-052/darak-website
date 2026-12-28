/* =============================================================================
   What a hand does besides pressing.                  node tests/drag-check.js

   Carries the price sliders and the calculator, pulls a photo sideways, turns
   the wheel over a box with a number in it, types numbers nobody rounded, marks
   words in a window and lets go outside it, and carries a client from one column
   to the next. Made-up database only.
   ========================================================================== */
const { walks, tell } = require('./hands.js'); const sleep = ms => new Promise(r => setTimeout(r, ms));
const all = []; const need = (ok, what) => { if (!ok) all.push(what); };
const at = (h, sel, n) => h.js(`const e=[...document.querySelectorAll(${JSON.stringify(sel)})].filter(x=>x.offsetParent!==null)[${n || 0}]; if(!e) return null; e.scrollIntoView({block:'center',behavior:'instant'}); await new Promise(r=>setTimeout(r,250)); const r=e.getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2,l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width}`);
const thumb = (h, sel) => h.js(`const e=document.querySelector(${JSON.stringify(sel)}); e.scrollIntoView({block:'center',behavior:'instant'}); await new Promise(r=>setTimeout(r,250)); const r=e.getBoundingClientRect(),f=(e.value-e.min)/((e.max-e.min)||1),k=getComputedStyle(e).direction==='rtl'?1-f:f; return {x:r.left+10+(r.width-20)*k,y:r.top+r.height/2,v:+e.value,l:r.left,r:r.right,rtl:getComputedStyle(e).direction==='rtl'}`);

const sliders = lang => async h => {
  const p = lang === 'en' ? 'properties.html?lang=en' : 'properties.html'; await h.go(p); await sleep(900);
  const n = () => h.js("return +(document.querySelector('#count')||document.querySelector('.results__count,[data-count]')||document.body).innerText.replace(/[^0-9]/g,'').slice(0,4)");
  for (const which of await h.js("return [...document.querySelectorAll('.range__slider')].filter(x=>x.offsetParent).map((x,i)=>{x.id='rs'+i;return i})")) for (const s of ['min', 'max']) {
    const q = '#rs' + which + ' [data-s=' + s + ']', a = await thumb(h, q), go = (a.rtl ? 1 : -1) * (s === 'min' ? -1 : 1) * 70;
    const before = await h.where(); await h.drag(a, { x: a.x + go, y: a.y }); await sleep(500);
    await h.js("[...document.querySelectorAll('.range__slider')].filter(x=>x.offsetParent).forEach((x,i)=>x.id='rs'+i); return 1");
    const b = await thumb(h, q); need(Math.abs(b.x - a.x) > 50, lang + ': slider ' + which + ' ' + s + ' was let go after ' + Math.round(Math.abs(b.x - a.x)) + ' of 70 pixels'); need((await h.where()) !== before, lang + ': slider ' + which + ' ' + s + ' changed nothing on the page');
  }
  need(await h.js("return [...document.querySelectorAll('.range')].filter(x=>x.offsetParent).every(x=>{const m=s=>{const r=x.querySelector(s).getBoundingClientRect();return r.left+r.width/2};return (getComputedStyle(x.querySelector('[data-s=min]')).direction==='rtl')===(m('[data-r=min]')>m('[data-r=max]'))})"), lang + ': a knob stands over the wrong box');
  /* both knobs on one spot: each must still be reachable */
  const u = await h.js("const b=[...document.querySelectorAll('.range__slider')].find(x=>x.offsetParent),a=document.querySelector('[data-range=price] [data-r=max]'); return {min:+a.min,max:+a.max}");
  await h.go(p + (p.includes('?') ? '&' : '?') + 'price_min=' + u.max + '&price_max=' + u.max); await sleep(700);
  await h.js("[...document.querySelectorAll('.range__slider')].filter(x=>x.offsetParent).forEach((x,i)=>x.id='rs'+i); return 1");
  const t = await thumb(h, '#rs0 [data-s=min]'); await h.drag(t, { x: t.x + (t.rtl ? 90 : -90), y: t.y }); await sleep(400);
  need(await h.js("return +(document.querySelector('[data-range=price] [data-r=min]').value||0)") < u.max, lang + ': with both knobs at the end neither can be pulled back');
};
/* the prices most people ask for must be easy to point at */
const reach = async h => {
  await h.go('properties.html'); await sleep(900); const box = await h.js("const s=document.querySelector('.range__slider'); s.scrollIntoView({block:'center',behavior:'instant'}); await new Promise(r=>setTimeout(r,250)); const r=s.querySelector('[data-s=max]').getBoundingClientRect(); return {l:r.left+9,r:r.right-9,y:r.top+r.height/2,n:+s.querySelector('[data-s=max]').max}");
  const seen = []; for (let f = .95; f > .1; f -= .12) { const a = await thumb(h, '[data-range=price] [data-s=max]'); await h.drag(a, { x: a.rtl ? box.r - (box.r - box.l) * f : box.l + (box.r - box.l) * f, y: a.y }, 8); await sleep(350); seen.push(Math.round(await h.js("return +document.querySelector('[data-range=price] [data-r=max]').value") / 1e5) / 10); }
  console.log('  the price along the line, in millions: ' + seen.join(' · ')); need(seen.filter(x => x >= 3 && x <= 20).length >= 3, 'the usual prices are squeezed into one end of the line'); need(seen.every((x, i) => !i || x < seen[i - 1]), 'the price does not fall as the knob is pulled down');
  const p = await h.js("const e=document.querySelector('[data-range=price] [data-s=max]'); e.focus(); return +document.querySelector('[data-range=price] [data-r=max]').value"); await h.arrow('ArrowUp'); await sleep(500); await h.arrow('ArrowUp'); await sleep(500);
  const q = await h.js("return +document.querySelector('[data-range=price] [data-r=max]').value"); need(q > p, 'the keyboard cannot move the price knob: ' + p + ' to ' + q);
};
/* somebody who writes the price slowly, and somebody who writes 5 for five million */
const slowly = async h => {
  await h.go('properties.html'); await sleep(900); const q = '[data-range=price] [data-r=max]', val = () => h.js(`return document.querySelector('${q}').value`);
  await h.click(q); for (const c of ['7', '0', '000', '00']) { await h.insert(c); await sleep(650); }
  need(await h.js(`return document.activeElement===document.querySelector('${q}')`), 'the price box lets go of the keyboard while somebody is writing'); need(await val() === '7000000', 'the price box changed what was being written: ' + await val());
  await h.js("document.activeElement.blur(); return 1"); await sleep(600); need((await h.where()).includes('price_max=7000000'), 'the written price was not used');
  await h.type(q, '5'); await h.js("document.activeElement.blur(); return 1"); await sleep(600); need(await val() === '5000000', '"5" did not become five million but ' + await val());
  /* straight from the box to a button beside it */
  await h.type('[data-range=price] [data-r=min]', '3000000'); const c = await at(h, '#filter-form .chip[data-field=beds]', 2); await h.press(c); await sleep(700);
  const u = await h.where(); need(u.includes('price_min=3000000') && u.includes('beds='), 'the press after writing a price was lost: ' + u);
};
/* a finger on a phone */
const finger = async h => {
  const pull = async (sel, src, what) => { const a = await at(h, sel), was = await h.js('return document.querySelector(' + JSON.stringify(src) + ').src'); await h.swipe({ x: a.x + 80, y: a.y }, { x: a.x - 80, y: a.y }); await sleep(500); need(was !== await h.js('return document.querySelector(' + JSON.stringify(src) + ').src'), what); };
  await h.go('properties.html'); await sleep(1500); await pull('#results [data-gal]', '#results [data-gal] img', 'a finger cannot turn the photo on a card');
  await h.go('property.html?code=132680788'); await sleep(1500);
  await h.type('[name=name]', 'اختبار'); await pull('.gallery__main', '.gallery__main img', 'a finger cannot turn the big photo');
  await h.press(await at(h, '[data-thumb]', 2)); await sleep(500); need((await h.js("return document.querySelector('.gallery__counter').innerText")).startsWith('3'), 'the small photo does not show the big one');
  need(await h.js("return document.querySelector('[name=name]').value") === 'اختبار', 'choosing a photo wipes the viewing form');
  await h.press(await at(h, '.gallery__main')); await sleep(600); await pull('.lightbox__fig', '.lightbox__fig img', 'a finger cannot turn the photo in the big window'); await h.shot('finger');
};
const calc = async h => {
  await h.go('index.html'); await sleep(900);
  for (const id of ['#c-down', '#c-years', '#c-rise']) {
    const out = () => h.js("const e=document.querySelector('#c-down').closest('section,form,.calc'); return e.innerText"); const a = await thumb(h, id), was = await out();
    await h.drag(a, { x: a.x + (a.x > (a.l + a.r) / 2 ? -80 : 80), y: a.y }); const b = await thumb(h, id); need(b.v !== a.v, 'calculator ' + id + ' did not follow the mouse'); need(was !== await out(), 'calculator ' + id + ' changed no number');
  }
};
const pull = async h => {
  await h.go('properties.html'); await sleep(1500);
  const src = () => h.js("return document.querySelector('#results [data-gal] img').src"), a = await at(h, '#results [data-gal]'), was = await src();
  await h.drag({ x: a.x + 60, y: a.y }, { x: a.x - 90, y: a.y }); await sleep(700);
  need((await h.where()).startsWith('properties.html'), 'pulling a photo opened the unit'); need(was !== await src(), 'pulling a photo with the mouse does not turn it');
  await h.press(await at(h, '#results [data-gal]')); await sleep(900); need((await h.where()).startsWith('property.html'), 'a press on a photo does not open the unit: ' + await h.where());
  /* the big photo of a unit, and the window it opens */
  const big = await at(h, '.gallery__main, [data-lb-open], .gallery img'); if (big) { await h.press(big); await sleep(700); const lb = await h.js("const l=document.querySelector('.lightbox,.lb,[data-lb]'); return l&&l.checkVisibility()?1:0"); need(lb, 'the big photo does not open'); await h.key('Escape'); await sleep(300); }
};
/* the wheel must move the page and never the number; and a price nobody rounded is still a price */
const numbers = (pages) => async h => {
  for (const p of pages) {
    await h.go(p); await sleep(900);
    const L = await h.js("return [...document.querySelectorAll('input[type=number]')].map((e,i)=>{e.dataset.nb=i;return {i,n:e.id||e.name,step:e.step,max:e.max,min:e.min}})");
    for (const x of L) {
      const e = await at(h, '[data-nb="' + x.i + '"]'); if (!e || !(await h.js(`const e=document.querySelector('[data-nb="${x.i}"]'); return e.checkVisibility()&&!e.closest('[hidden]')`))) continue; const big = !x.max || +x.max > 9999, v = big ? '7123457' : String(Math.min(+x.max || 3, Math.max(+x.min || 0, 3)));
      await h.type('[data-nb="' + x.i + '"]', v); const f = await at(h, '[data-nb="' + x.i + '"]');
      const got = () => h.js(`const e=document.querySelector('[data-nb="${x.i}"]'); return e?{v:e.value,bad:!e.validity.valid&&!!e.form&&!e.form.noValidate}:null`), a = await got(); if (!a) continue;
      if (a.bad) need(false, p + ' ' + x.n + ': the browser refuses ' + v + ' and the form will not go');
      await h.move({ x: f.x - 40, y: f.y - 30 }, f, 4); await h.wheel(f, 120); const b = await got(); need(!b || b.v === a.v, p + ' ' + x.n + ': the wheel changed the number from ' + a.v + ' to ' + (b || {}).v);
    }
  }
};
/* a client carried to the next column */
const carry = async h => {
  await h.go('staff.html#clients'); await sleep(1800);
  if (!(await h.js("return !!document.querySelector('.board')"))) { const b = await h.js("const b=[...document.querySelectorAll('button')].find(x=>x.offsetParent&&/لوحة|أعمدة/.test(x.innerText)); if(b) b.click(); return !!b"); await sleep(800); if (!b) return need(false, 'no board of clients'); }
  const c = await h.js("const c=document.querySelector('.board [data-card]'); c.scrollIntoView({block:'center',inline:'center',behavior:'instant'}); await new Promise(r=>setTimeout(r,300)); const a=c.getBoundingClientRect(),cols=[...document.querySelectorAll('.board [data-col]')],me=c.closest('[data-col]'),to=cols[cols.indexOf(me)+1]||cols[cols.indexOf(me)-1],b=to.getBoundingClientRect(); return {id:c.dataset.card,from:me.dataset.col,to:to.dataset.col,a:{x:a.left+a.width/2,y:a.top+20},b:{x:Math.max(20,Math.min(innerWidth-20,b.left+b.width/2)),y:b.top+90}}");
  await h.drag(c.a, c.b, 24); await sleep(900); if (process.env.SHOTS) await h.shot('carry');
  const now = await h.js(`const c=document.querySelector('[data-card="${c.id}"]'); return c?c.closest('[data-col]').dataset.col:'gone'`), asks = await h.js("return !!document.querySelector('[role=dialog]:not([hidden]),dialog[open],.modal,.sheet:not([hidden])')");
  need(now !== c.from || asks, 'carrying a client from "' + c.from + '" to "' + c.to + '" did nothing'); need(!(await h.js("return !!document.querySelector('.card2--ghost')")), 'the carried card stays hanging');
};
/* marking words in a window and letting go outside must not shut it */
const outside = async h => {
  await h.go('inventory.html#unit=131621700'); await sleep(2000);
  const b = await h.js("const i=[...document.querySelectorAll('.drawer2 input,.drawer2 textarea')].find(e=>e.checkVisibility()&&!/checkbox|radio|file/.test(e.type)); if(!i) return null; i.scrollIntoView({block:'center'}); await new Promise(r=>setTimeout(r,200)); const r=i.getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2}");
  if (!b) return; const text = await h.js("return document.body.innerText.length"); await h.drag(b, { x: b.x > 640 ? 30 : 1250, y: 420 }, 20); await sleep(400);
  need(await h.js("return document.querySelector('[data-scrim]').hidden===false"), 'marking words and letting go outside shut the window of the unit');
};
walks([{ name: 'price and area sliders', walk: sliders('ar') }, { name: 'sliders in English', lang: 'en', walk: sliders('en') }, { name: 'the calculator', walk: calc }, { name: 'pulling photos', walk: pull }, { name: 'a price written slowly', walk: slowly }, { name: 'the usual prices on the line', walk: reach }, { name: 'a finger', phone: true, walk: finger },
  { name: 'numbers, customers', walk: numbers(['index.html', 'properties.html', 'add-property.html', 'contact.html', 'prices.html']) }, { name: 'numbers, team', who: 'hisham', walk: numbers(['staff.html#clients', 'staff.html#tools', 'inventory.html#new', 'staff.html#deals']) },
  { name: 'carrying a client', who: 'hisham', walk: carry }, { name: 'letting go outside', who: 'ammar', walk: outside }], 3).then(bad => { console.log(all.length + ' to look at'); all.forEach(x => { console.log('   ' + x); tell('error', x); }); process.exit(bad || all.length ? 1 : 0); });
