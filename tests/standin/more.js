/* The rest of the made-up database: an owner's request, a customer's own page,
   and one unit that was taken off the site (with a client who asked about it),
   because "the unit is not there" is exactly what the click check looks for. */
const OFF = PR.filter(p => p.purpose !== 'rent').slice(-1)[0];
USTAT[Number(OFF.code)] = { status: 'withdrawn' };
const QT = 'local-owner-token';
reqs.push({ id: 501, ref: 'MZ-TEST1', token: QT, created_at: new Date(Date.now() - 3 * 36e5).toISOString(), name: 'مالك تجربة', phone: '01000000003', purpose: 'sale', type: 'apartment', city: 'madinaty', phase: 'B8', model: null, area: 120, beds: 3, baths: 2, finishing: 'super', budget: 6500000, photos: 4, summary: 'شقة 120 م للبيع في B8', message: 'الدور التاني، فيو جاردن', stage: 'sent', note: null, assigned_to: null, listing_code: null, may_edit: true });
const said = [];
Object.assign(D, {
  desk_requests: (me, a) => ok({ rows: reqs.filter(q => a.p_which === 'all' || (a.p_which === 'listed' || a.p_which === 'declined' ? q.stage === a.p_which : /^(sent|checking)$/.test(q.stage))).map(q => { const o = Object.assign({}, q); delete o.token; return o; }) }),
  desk_request_decide: (me, a) => { const q = reqs.find(x => x.id === a.p_id); if (!q) return no('nosuch'); if (a.p_stage === 'declined' && !a.p_note) return no('noreason'); Object.assign(q, { stage: a.p_stage, note: a.p_note || q.note, listing_code: a.p_listing_code || q.listing_code, decided_at: now(), decided_by: me.ar, assigned_to: q.assigned_to || label(me) }); note(me, 'request-decide', 'request', q.id, { to: a.p_stage }); return ok({ stage: q.stage }); },
  desk_messages: (me, a) => ok({ rows: said.filter(m => !a.p_id || m.request_id === a.p_id) }),
  desk_say: (me, a) => { said.push({ id: id(), request_id: a.p_id, from_owner: false, body: a.p_body, created_at: now(), author: me.ar }); note(me, 'request-reply', 'request', a.p_id); return ok(); },
  desk_lead_add: (me, a) => D.desk_lead_new ? D.desk_lead_new(me, a) : ok(),
  desk_unit_channels: (me, a) => { note(me, 'unit-channels', 'unit', a.p_code); return ok(); },
  desk_unit_delete: (me, a) => (may(me).delete ? ok() : no('norules')),
  desk_whose_job: () => ok({ job: null }),
  desk_day_code: me => (may(me).see_all ? ok({ code: '4821', left: 40 }) : no('norules')),
  desk_day_in: me => { me.came = me.came || now(); return ok(); }, desk_day_out: me => ok(), desk_day_explain: me => ok(),
  desk_day_rules: own(() => ok()), desk_day_verdict: own(() => ok())
});
Object.assign(O, {
  public_units_changed: () => ({ now: now(), rows: [{ code: Number(OFF.code), _gone: true }], gone: [] }),
  create_request: a => { const q = Object.assign({ id: id(), ref: 'MZ-T' + seq, token: uid(), created_at: now(), stage: 'sent', assigned_to: null, note: null, listing_code: null, may_edit: true }, a.p); reqs.push(q); return [{ ref: q.ref, token: q.token }]; },
  request_by_token: a => reqs.filter(q => q.token === a.p_token),
  messages_by_token: a => { const q = reqs.find(x => x.token === a.p_token); return q ? said.filter(m => m.request_id === q.id) : []; },
  post_owner_message: a => { const q = reqs.find(x => x.token === a.p_token); if (q) said.push({ id: id(), request_id: q.id, from_owner: true, body: a.p_body, created_at: now() }); return !!q; },
  enquiries: () => { return []; },
  my_requests: () => [], my_request_say: () => ({ ok: true })
});
