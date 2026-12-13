'use strict';
/* Eventi ufficiali Wizards (Locator pubblico, lo stesso che usa locator.wizards.com) vicino a Modena.
   Salva data/eventi.json: eventi dei prossimi 120 giorni + elenco dei negozi/organizzatori. Uso personale. */
const fs = require('fs');
const H = { 'User-Agent': 'myMTG-personal/1.0 (uso personale; https://github.com/Mirkoori/Mtg)', 'Accept': 'application/json' };
const API = 'https://api.tabletop.wizards.com/event-reservations-service/';
const CENTRI = [{ nome: 'Modena', lat: 44.6471, lng: 10.9252 }];
const MAXM = 160000, PAGE = 100, GIORNI = 120;
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function get(u) { const r = await fetch(u, { headers: H }); if (!r.ok) throw new Error(r.status + ' ' + u.split('?')[0]); return r.json(); }
(async () => {
  const from = new Date(), to = new Date(Date.now() + GIORNI * 86400000);
  const ev = new Map();
  for (const c of CENTRI) {
    for (let p = 1; p <= 40; p++) {
      const u = API + 'events/search?lat=' + c.lat + '&lng=' + c.lng + '&maxMeters=' + MAXM + '&pageSize=' + PAGE + '&page=' + p + '&startDate=' + encodeURIComponent(from.toISOString()) + '&endDate=' + encodeURIComponent(to.toISOString());
      let d; try { d = await get(u); } catch (e) { console.log(c.nome + ' pagina ' + p + ': ' + e.message); break; }
      const res = Array.isArray(d.results) ? d.results : [];
      if (p === 1) { console.log(c.nome + ': totale ' + d.totalResults + '; campi: ' + Object.keys(res[0] || {}).join(',')); }
      res.forEach(e => { if (e && e.eventId) ev.set(e.eventId, e); });
      if (!res.length || p * PAGE >= (d.totalResults || 0)) break;
      await sleep(400);
    }
  }
  if (!ev.size) { console.log('Nessun evento: non sovrascrivo i dati.'); return; }
  const orgIds = [...new Set([...ev.values()].map(e => e.organizationId).filter(Boolean))], orgs = {};
  for (const id of orgIds) {
    try { const o = await get(API + 'organizations/' + id); orgs[id] = { name: o.name || '', city: o.city || '', state: o.state || '', address: o.address || o.postalAddress || '', web: o.website || o.url || '', lat: o.latitude != null ? o.latitude : (o.lat != null ? o.lat : null), lng: o.longitude != null ? o.longitude : (o.lng != null ? o.lng : null) }; }
    catch (e) { console.log('negozio ' + id + ': ' + e.message); }
    await sleep(250);
  }
  const events = [...ev.values()].filter(e => !e.isOnline).map(e => ({ id: e.eventId, org: e.organizationId || '', name: e.name || '', format: e.format || '', start: e.startDatetime || '', tz: e.timeZone || 'Europe/Rome', cost: e.cost == null ? null : e.cost, addr: e.streetAddress || '', status: e.status || '', desc: String(e.description || '').replace(/\s+/g, ' ').trim().slice(0, 220), cur: e.currency || '', cap: e.capacity || 0, lat: e.latitude != null ? e.latitude : null, lng: e.longitude != null ? e.longitude : null, tags: Array.isArray(e.tags) ? e.tags : [] }))
    .filter(e => e.start && !/cancel/i.test(e.status)).sort((a, b) => a.start.localeCompare(b.start));
  fs.mkdirSync('data', { recursive: true });
  fs.writeFileSync('data/eventi.json', JSON.stringify({ updated: new Date().toISOString(), source: 'Wizards Event Locator', centers: CENTRI, events, orgs }));
  console.log('Salvati ' + events.length + ' eventi, ' + Object.keys(orgs).length + ' negozi.');
})().catch(e => { console.error(e.message); });
