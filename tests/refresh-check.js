/* =============================================================================
   A new reading of our own adverts against what the office wrote.
                                                    node tests/refresh-check.js

   The adverts are read again now and then (tools/refresh-harvest.py). Two things
   must hold afterwards, and both would fail silently:
     - a unit somebody in the office edited keeps the office's word, on the
       customers' pages and in the inventory;
     - a unit nobody touched shows the new price and photos in the inventory too.
   ========================================================================== */
const { walks } = require('./hands.js'); const need = (ok, what) => { if (!ok) throw new Error(what); };
walks([{ name: 'a new reading', who: 'ammar', walk: async h => {
  await h.go('inventory.html'); await h.sleep(1200);
  const r = await h.js(`const D=window.DARAK_DATA,C=window.DARAK_CLOUD,f=window.fetch,at=D.live_since,U=D.properties;
    const p=U.find(x=>x.price&&!x.check),q=U.find(x=>x.nimg>6); let mode={},asked=[];
    window.fetch=function(u,o){const n=String(u).split('/').pop(); if(n==='public_units_changed')asked.push(JSON.parse(o.body).p_since);
      const row=(x,d)=>Object.assign({ok:true,code:x.code,status:'live',agent:'somebody',source:'pf-import',updated_at:at,updated_by:null,n:3},mode,d);
      if(n==='desk_units')return Promise.resolve(new Response(JSON.stringify({ok:true,rows:[row(p,{d:Object.assign({},p,{price:1})})]}),{headers:{'content-type':'application/json'}}));
      if(n==='desk_unit')return Promise.resolve(new Response(JSON.stringify(row(q,{data:Object.assign({},q,{nimg:2,imgs:['old1','old2']})})),{headers:{'content-type':'application/json'}}));
      return f.apply(this,arguments)};
    const price=async m=>{mode=m;return (await C.deskUnits()).rows[0].d.price}, shots=async m=>{mode=m;return (await C.deskUnit(q.code)).data.imgs.length};
    const later=new Date(Date.parse(at)+864e5).toISOString();
    const out={new:p.price,plain:await price({}),byhand:await price({updated_by:'rana',updated_at:later}),later:await price({updated_at:later}),own:await price({source:'office'}),nimg:q.nimg,shots:await shots({}),handshots:await shots({updated_by:'rana',updated_at:later}),agent:(mode={},(await C.deskUnits()).rows[0].agent),at};
    sessionStorage.removeItem('darak.units.live'); window.fetch=f; return out`);
  need(r.at, 'data.js does not say since when the inventory is asked'); need(r.at.slice(0, 10) <= '2026-12-23', 'live_since moved: every edit the team made before ' + r.at + ' would be hidden, unless the units table was filled again on that day (then change this line)');
  need(r.plain === r.new, 'an untouched unit keeps an old price in the inventory: ' + r.plain); need(r.byhand === 1 && r.later === 1 && r.own === 1, 'the office\'s own price was replaced by the advert: ' + JSON.stringify(r));
  need(r.shots === r.nimg, 'an untouched unit shows ' + r.shots + ' of ' + r.nimg + ' photos'); need(r.handshots === 2, 'photos the office chose were replaced'); need(r.agent === 'somebody', 'the consultant the office chose was replaced');
  await h.go('index.html'); const since = await h.js(`const f=window.fetch;let s='';window.fetch=function(u,o){if(/public_units_changed/.test(u))s=JSON.parse(o.body).p_since;return f.apply(this,arguments)};await DARAK_CLOUD.unitsChanged(DARAK_DATA.live_since);return s`); need(since === r.at, 'asked since ' + since);
} }], 1).then(n => process.exit(n ? 1 : 0));
