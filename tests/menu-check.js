/* =============================================================================
   The menus at the top, used with a real mouse.        node tests/menu-check.js

   Pressing every link never found it: the menu shut itself on the way down to
   them, because the mouse crossed the gap under the button (found by the owner,
   28 December 2026). So here the mouse walks: down to the list, across it,
   slowly over the gap, out to the page and back. Then the keyboard, and then
   every choice is followed: each one must open a page that has units.
   ========================================================================== */
const { walks } = require('./hands.js'); const sleep = ms => new Promise(r => setTimeout(r, ms));
const need = (ok, what) => { if (!ok) throw new Error(what); };
const mid = (h, n, sel) => h.js("const m=document.querySelectorAll('.has-mega')[" + n + "], e=" + (sel ? "[...m.querySelectorAll('" + sel + "')].filter(x=>x.offsetParent)" : '[m.querySelector(".navlink")]') + ";const L=e.map(x=>{const r=x.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,t:x.innerText.trim(),h:x.getAttribute('href')}});return JSON.stringify(L)").then(JSON.parse);
const open = h => h.js("return [...document.querySelectorAll('.has-mega')].map(m=>+(m.dataset.open==='true'&&getComputedStyle(m.querySelector('.mega')).visibility==='visible')).join('')");

const mouse = page => async h => {
  await h.go(page); await sleep(900);
  for (const n of [0, 1]) {
    const [b] = await mid(h, n), only = n ? '01' : '10', out = { x: 640, y: 830 };
    await h.move({ x: b.x, y: 500 }, b); await sleep(400);
    need(await open(h) === '00', 'the menu opened without a press');
    await h.press(b); await sleep(300); need(await open(h) === only, 'a press did not open menu ' + (n + 1));
    const L = await mid(h, n, '.mega a'); need(L.length > 3, 'menu ' + (n + 1) + ' is nearly empty');
    let at = b;
    for (const to of [L[0], L[L.length - 1], L[Math.floor(L.length / 2)]]) { await h.move(at, to, 24); await sleep(250); need(await open(h) === only, 'menu ' + (n + 1) + ' went away on the way to "' + to.t + '"'); at = to; }
    await h.move(at, out, 24); await sleep(900); need(await open(h) === only, 'menu ' + (n + 1) + ' went away when the mouse left it');
    need(await h.js("return [...document.querySelectorAll('.has-mega .mega a')].filter(a=>a.offsetParent&&!a.matches(':hover')&&getComputedStyle(a).backgroundColor!=='rgba(0, 0, 0, 0)').length") === 0, 'choices are painted as if they were chosen');
    if (page === 'properties.html' && !n) await h.shot('menu');
    const [o] = await mid(h, 1 - n); await h.press(o); await sleep(300); need(await open(h) === (n ? '10' : '01'), 'the other menu did not take its place');
    await h.press(o); await sleep(300); need(await open(h) === '00', 'a second press did not shut it');
    await h.press(b); await sleep(250); await h.press(out); await sleep(300); need(await open(h) === '00', 'a press on the page did not shut it');
    if ((await h.where()).split('?')[0] !== page) await h.go(page);
    await h.press(b); await sleep(250); await h.key('Escape'); await sleep(250); need(await open(h) === '00', 'Escape did not shut it');
  }
};
const follow = (lang, phone) => async h => {
  await h.go('index.html'); await sleep(900);
  const box = phone ? '.drawer nav' : '.nav', L = JSON.parse(await h.js("return JSON.stringify([...document.querySelectorAll('" + box + " a[href^=\"properties.html\"]')].filter(a=>!a.hidden).map(a=>[a.textContent.trim(),a.getAttribute('href')]))"));
  need(L.length > 12, 'only ' + L.length + ' choices'); const none = [];
  for (const [t, href] of L) {
    await h.go(href + (lang === 'en' ? (href.includes('?') ? '&' : '?') + 'lang=en' : '')); await sleep(250);
    /* not only that the page opens: that what is on it is what was chosen */
    const said = await h.js(`const q=new URLSearchParams(${JSON.stringify(href.split('?')[1] || '')}),by={};DARAK.data().properties.forEach(p=>by[p.code]=p);
      const cards=[...new Set([...document.querySelectorAll('#results a[href*="code="]')].map(a=>new URL(a.href).searchParams.get('code')))].map(c=>by[c]).filter(Boolean);
      if(!cards.length) return 'no units';
      const wrong=cards.filter(p=>['city','type','phase','purpose'].some(k=>q.get(k)&&q.get(k)!==String(p[k])&&!(k==='type'&&DARAK.isType(q.get(k),p.type))));
      if(wrong.length) return wrong.length+' of '+cards.length+' units are something else';
      const h1=document.querySelector('h1').innerText.trim(); if(/(^| )(في|in)$/.test(h1)) return 'the title has no name: '+h1;
      if([...document.querySelectorAll('.activechip')].some(c=>!c.innerText.replace(/[✕\\s]/g,''))) return 'a chip without a name';
      return ''`);
    if (said) none.push(t + ' (' + href + '): ' + said);
  }
  console.log('  ' + L.length + ' choices followed' + (phone ? ' on a phone' : '')); need(!none.length, none.length + ' wrong: ' + none.join(' · '));
};
walks([{ name: 'mouse on the home page', walk: mouse('index.html') }, { name: 'mouse on the search page', walk: mouse('properties.html') }, { name: 'mouse in English', lang: 'en', walk: mouse('prices.html') },
  { name: 'every choice has units', walk: follow('ar') }, { name: 'every choice on a phone', phone: true, walk: follow('ar', true) }], 3).then(n => process.exit(n ? 1 : 0));
