/* =============================================================================
   Every page with a mouse that moves.      node tests/mouse-check.js [visitor|phone|agent|owner] [page …]

   run-clicks.js presses every button from inside the page, so it cannot see what
   a hand sees: the thing that runs away when the mouse comes near, the list that
   shuts on the way down to it, the button under another one. Here the mouse goes
   to one of each kind of thing that can be pressed:

     - it must stay where it is when the mouse arrives, and lie on top;
     - a mouse must be able to tell it can be pressed (the pointing hand);
     - what a press opens must stay open while the mouse walks into it, across it
       and away from it, and must be possible to shut again.

   A kind that was tried on one page is not tried again on the next one.
   Made-up database only (tests/hands.js refuses anything else).
   ========================================================================== */
const { walks, tell } = require('./hands.js'), fs = require('fs'), path = require('path');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const [who = 'visitor', ...only] = process.argv.slice(2), phone = who === 'phone', team = who === 'agent' || who === 'owner';
const PUB = ['index.html', 'properties.html', 'property.html?code=131612737', 'prices.html', 'add-property.html', 'owners.html', 'saved.html', 'my.html', 'contact.html', 'about.html', 'join.html', 'visit.html', 'staff.html', '404.html', 'property.html?code=132680788', 'properties.html?group=rent', 'call.html'].concat(fs.readdirSync(path.join(__dirname, '..')).filter(f => /^(madinaty-.*|noor-city)\.html$/.test(f)));
const TEAM = ['today', 'plan', 'jobs', 'clients', 'lead=2', 'calendar', 'deals', 'requests', 'units', 'team', 'notices', 'tools', 'me'].map(s => 'staff.html#' + s).concat(['inventory.html', 'inventory.html#unit=131621700', 'inventory.html#new', 'call.html'], who === 'owner' ? ['staff.html#numbers', 'owner.html'] : []);
const pages = only.length ? only : team ? TEAM : PUB, tried = new Set(), wrong = []; let moved = 0, opened = 0;

const LIB = `window.M=window.M||(()=>{
  const seen=e=>{if(e.checkVisibility&&!e.checkVisibility({visibilityProperty:true,opacityProperty:true}))return false;const r=e.getBoundingClientRect();return r.width>1&&r.height>1};
  const name=e=>(e.getAttribute('aria-label')||e.innerText||e.placeholder||e.name||e.id||'').trim().replace(/\\s+/g,' ').slice(0,40);
  const kind=e=>e.tagName+'.'+[...e.classList].filter(c=>!/^(is-|on$|active)/.test(c)).sort().join('.')+[...e.attributes].map(a=>a.name).filter(n=>n.startsWith('data-')&&n!=='data-hand').sort().join(',')+(e.type||'')+'<'+String((e.parentElement||{}).className||'').split(' ')[0]+(e.closest('header,footer,.drawer,.fab')?'#frame':'');
  const list=()=>[...document.querySelectorAll('a[href],button,summary,[role=button],[role=tab],select,input:not([type=hidden]),textarea,[aria-expanded]')].filter(e=>seen(e)&&!e.disabled);
  const box=e=>{const r=e.getBoundingClientRect(),q=[...e.getClientRects()][0]||r;return {x:q.left+q.width/2,y:q.top+q.height/2,l:r.left,t:r.top,w:r.width,h:r.height}};
  return {seen,name,kind,list,box,
    all:()=>list().map((e,i)=>{e.dataset.hand=i;return {i,k:kind(e),n:name(e)}}),
    el:i=>document.querySelector('[data-hand="'+i+'"]'),
    snap(){this.was=new Set([...document.querySelectorAll('body *')].filter(seen));this.at=scrollY},
    fresh(){const n=[...document.querySelectorAll('body *')].filter(e=>!this.was.has(e)&&seen(e)&&!e.closest('.toast,[role=status],[aria-live]')),s=new Set(n);return n.filter(e=>!s.has(e.parentElement)).map(e=>({e,r:e.getBoundingClientRect()})).filter(o=>o.r.width*o.r.height>1500).sort((a,b)=>b.r.width*b.r.height-a.r.width*a.r.height)[0]}
  }})();`;

const walk = own => async h => {
  for (; ;) {
    const page = pages.shift(); if (!page) return;
    try { await one(h, page); } catch (e) { if (!again[page]) { again[page] = 1; pages.push(page); } throw new Error(page + ': ' + e.message); }
  }
};
const again = {}, one = async (h, page) => {
  {
    const say = (n, why) => { wrong.push(page + '  "' + n + '"  ' + why); };
    const load = async () => { await h.go(page); await sleep(team ? 900 : 500); };
    await load();
    let list = JSON.parse(await h.js(LIB + 'return JSON.stringify(M.all())')).filter(x => !tried.has(x.k) && tried.add(x.k)), at = { x: 640, y: 400 };
    for (const it of list) {
      try {
        const b = await h.js(LIB + `const e=M.el(${it.i}); if(!e||!M.seen(e)) return null; const r=e.getBoundingClientRect(); if(r.top<140||r.bottom>innerHeight-110) e.scrollIntoView({block:'center',behavior:'instant'}); await new Promise(r=>setTimeout(r,90)); return M.box(e)`);
        if (!b || b.x < 0 || b.y < 0) continue;
        const from = { x: Math.max(3, Math.min((phone ? 380 : 1270), b.x + 90)), y: Math.max(3, b.y - 70) };
        if (!phone) { await h.move(from, b, 6); await sleep(230); } moved++;
        const r = await h.js(LIB + `const e=M.el(${it.i}); if(!e||!M.seen(e)) return {gone:1}; const b=M.box(e),t=document.elementFromPoint(${b.x},${b.y}); return {b,on:!!t&&(e.contains(t)||t.contains(e)||!!(t.closest('label')&&(t.closest('label').contains(e)||t.closest('label').htmlFor===e.id))),over:t?t.tagName+'.'+String(t.className.baseVal||t.className).slice(0,50):'nothing',cur:getComputedStyle(e).cursor,tag:e.tagName,type:e.type||'',small:b.w<20||b.h<18,exp:e.tagName==='SUMMARY'||e.hasAttribute('aria-expanded')||e.hasAttribute('aria-haspopup')}`);
        if (r.gone) { say(it.n, 'disappears when the mouse comes to it'); continue; }
        if (Math.abs(r.b.l - b.l) > 6 || Math.abs(r.b.t - b.t) > 6) say(it.n, 'moves ' + Math.round(r.b.l - b.l) + ',' + Math.round(r.b.t - b.t) + ' when the mouse comes to it');
        if (!r.on) { say(it.n, 'is under ' + r.over); continue; }
        if (!phone && /^(A|BUTTON|SUMMARY)$/.test(r.tag) && r.cur !== 'pointer') say(it.n, 'the mouse does not show that it can be pressed (' + r.cur + ')');
        if (r.small && /^(A|BUTTON|SUMMARY)$/.test(r.tag) && phone) say(it.n, 'is too small for a finger: ' + Math.round(b.w) + '×' + Math.round(b.h));
        if (!r.exp) continue;
        /* it opens something: press, walk in, walk across, walk away */
        await h.js(LIB + 'M.snap(); return 1'); await h.press(b); await sleep(420);
        const o = await h.js(LIB + `const f=M.fresh(); if(!f) return null; M.o=f.e; const r=f.r; return {l:Math.max(4,r.left),t:Math.max(4,r.top),r:Math.min(innerWidth-4,r.right),b:Math.min(innerHeight-4,r.bottom),w:f.e.tagName+'.'+String(f.e.className).slice(0,40)}`);
        if (!o) { const shut = await h.js(LIB + `const e=M.el(${it.i}); return !!e&&(e.getAttribute('aria-expanded')==='false'||(e.tagName==='SUMMARY'&&!e.parentElement.open))`); if (!shut) say(it.n, 'was pressed and nothing opened'); await h.press(b); await sleep(200); continue; }
        opened++; const mid = { x: (o.l + o.r) / 2, y: (o.t + o.b) / 2 }, far = { x: o.l + 12, y: o.b - 8 }, still = () => h.js(LIB + 'return !!M.o&&M.o.isConnected&&M.seen(M.o)');
        if (o.b > o.t && !phone) for (const [to, w] of [[mid, 'on the way into it'], [far, 'while the mouse is on it'], [{ x: 640, y: 6 }, 'when the mouse leaves it']]) { await h.move(at = (w.startsWith('on') ? b : at), to, 9); at = to; await sleep(330); if (!(await still())) { say(it.n, 'what it opened (' + o.w + ') went away ' + w); break; } }
        if (await still()) { await h.key('Escape'); await sleep(260); if (await still()) { const c = await h.js(LIB + `const e=M.el(${it.i})||M.list().find(x=>M.kind(x)===${JSON.stringify(it.k)}&&M.name(x)===${JSON.stringify(it.n)}); if(!e||!M.seen(e)) return null; const b=M.box(e),t=document.elementFromPoint(b.x,b.y); return t&&e.contains(t)?b:null`); if (c) { await h.press(c); await sleep(300); } /* a page that draws the whole list again is judged by what its button says */
          if (await still() && await h.js(LIB + `const e=M.list().find(x=>M.kind(x)===${JSON.stringify(it.k)}&&M.name(x)===${JSON.stringify(it.n)}); return !e||e.getAttribute('aria-expanded')!=='false'`)) say(it.n, 'what it opened (' + o.w + ') cannot be shut with Escape or a second press'); } }
        if ((await h.where()).split('#')[0].split('?')[0] !== page.split('#')[0].split('?')[0] || await h.js('return !window.M||!M.el(' + it.i + ')')) { await load(); await h.js(LIB + 'M.all(); return 1'); }
      } catch (e) { say(it.n, 'stopped the hand: ' + e.message.slice(0, 160)); await load(); await h.js(LIB + 'M.all(); return 1'); }
    }
    if (process.env.SHOTS) await h.shot('m-' + who + '-' + page.replace(/\W+/g, '_'), true);
  }
};
const n = Math.min(3, pages.length);
walks(Array.from({ length: n }, (_, i) => ({ name: who + ' hand ' + (i + 1), who: who === 'agent' ? 'hisham' : who === 'owner' ? 'ammar' : undefined, phone, walk: walk(i) })), 3).then(bad => {
  console.log(moved + ' kinds of thing reached with the ' + (phone ? 'finger' : 'mouse') + ', ' + opened + ' of them open something; ' + wrong.length + ' to look at'); wrong.forEach(x => { console.log('   ' + x); tell('error', x); });
  process.exit(bad || wrong.length ? 1 : 0);
});
