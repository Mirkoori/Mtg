'use strict';
/* Eventi (inseriti a mano) e negozi vicini (OpenStreetMap). */
const $ = id => document.getElementById(id);
const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
const jget = (k, d) => { try { const v = JSON.parse(store.get(k)); return v == null ? d : v; } catch (e) { return d; } };
let toastT = null;
function toast(t) { const el = $('toast'); el.textContent = t; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, 2400); }
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const dayDiff = iso => Math.round((new Date(iso + 'T12:00:00') - new Date(today() + 'T12:00:00')) / 86400000);
const safeUrl = u => { u = String(u || '').trim(); if (!u) return ''; if (!/^https?:\/\//i.test(u)) u = 'https://' + u; try { return new URL(u).href; } catch (e) { return ''; } };

const RECS = [
  { title: 'Modena Nerd', place: 'ModenaFiere, Modena', type: 'Fiera', note: 'Di solito a settembre. Da verificare.', link: 'https://www.google.com/search?q=Modena+Nerd' },
];

// ---------- eventi
let EV = jget('mtg_events', []);
const saveEv = () => store.set('mtg_events', JSON.stringify(EV));
// ---------- condivisione
async function doShare(text, title) {
  const Cap = window.Capacitor;
  try {
    if (Cap && Cap.isNativePlatform && Cap.isNativePlatform() && Cap.Plugins && Cap.Plugins.Share) { await Cap.Plugins.Share.share({ title: title || 'Evento Magic', text: text, dialogTitle: 'Condividi' }); return; }
    if (navigator.share) { await navigator.share({ title: title || 'Evento Magic', text: text }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text); toast('Testo copiato: incollalo dove vuoi'); } catch (e) { prompt('Copia il testo:', text); }
}
const dayLong = (d, tz) => d.toLocaleDateString('it-IT', { timeZone: tz, weekday: 'long', day: 'numeric', month: 'long' });
function offText(e) {
  const o = offOrg(e), dt = new Date(e.start), hh = dt.toLocaleTimeString('it-IT', { timeZone: e.tz, hour: '2-digit', minute: '2-digit' }), addr = e.addr || o.address || '';
  return '\uD83C\uDCCF ' + e.name + ' (' + fmtName(e.format) + ')\n\uD83D\uDCC5 ' + dayLong(dt, e.tz) + ', ore ' + hh + '\n\uD83D\uDCCD ' + [o.name, o.city].filter(Boolean).join(', ') + (addr ? ' \u2014 ' + addr : '') +
    (e.cost ? '\n\uD83D\uDCB6 ' + (e.cost / 100).toFixed(2).replace('.', ',') + ' \u20ac' : '') + '\n\uD83D\uDD17 https://locator.wizards.com/search?searchType=magic-events&query=&distance=10&eventId=' + e.id + '&page=1';
}
function myText(e) {
  const d = new Date(e.date + 'T12:00:00'), link = safeUrl(e.link);
  return '\uD83C\uDCCF ' + e.title + (e.type ? ' (' + e.type + ')' : '') + '\n\uD83D\uDCC5 ' + d.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' }) + (e.time ? ', ore ' + e.time : '') + (e.place ? '\n\uD83D\uDCCD ' + e.place : '') + (link ? '\n\uD83D\uDD17 ' + link : '');
}
function evHtml(e) {
  const d = new Date(e.date + 'T12:00:00'), diff = dayDiff(e.date);
  const cd = diff === 0 ? 'oggi' : diff === 1 ? 'domani' : diff > 1 ? 'tra ' + diff + ' giorni' : '';
  const link = safeUrl(e.link);
  return '<div class="ev"><div class="dt"><b>' + d.getDate() + '</b><span>' + d.toLocaleDateString('it-IT', { month: 'short' }) + '</span></div><div><div class="t">' + esc(e.title) + (cd ? '<span class="cd">' + cd + '</span>' : '') + '</div>' +
    '<div class="s"><span class="tag">' + esc(e.type || 'Altro') + '</span>' + (e.time ? esc(e.time) + ' · ' : '') + esc(e.place || '') + (link ? ' · <a href="' + esc(link) + '" target="_blank" rel="noopener" style="color:#e6bd6a">link</a>' : '') + '</div></div>' +
    '<div style="display:flex;gap:4px"><button class="secondary" data-myshare="' + esc(e.id) + '" style="background:transparent;color:#e6bd6a;padding:4px 10px" aria-label="Condividi">Condividi</button><button class="secondary" data-del="' + esc(e.id) + '" style="background:transparent;color:#e6bd6a;padding:4px 10px" aria-label="Elimina">&times;</button></div></div>';
}
function renderEv() {
  const up = EV.filter(e => dayDiff(e.date) >= 0).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
  const past = EV.filter(e => dayDiff(e.date) < 0).sort((a, b) => b.date.localeCompare(a.date));
  $('evList').innerHTML = up.map(evHtml).join('') || '<div class="msg">Nessun evento in programma. Aggiungine uno qui sotto.</div>';
  $('pastBox').hidden = !past.length; $('pastSum').textContent = 'Eventi passati (' + past.length + ')'; $('pastList').innerHTML = past.map(evHtml).join('');
}
$('eSave').onclick = () => {
  const title = $('eTitle').value.trim(), date = $('eDate').value;
  if (!title || !date) { $('eMsg').className = 'msg err'; $('eMsg').textContent = 'Servono almeno nome e data.'; return; }
  EV.push({ id: 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), title: title, date: date, time: $('eTime').value, type: $('eType').value, place: $('ePlace').value.trim(), link: safeUrl($('eLink').value) });
  saveEv(); ['eTitle', 'eDate', 'eTime', 'ePlace', 'eLink'].forEach(i => { $(i).value = ''; }); $('eMsg').className = 'msg'; $('eMsg').textContent = ''; $('addBox').open = false; renderEv(); toast('Evento salvato');
};
document.addEventListener('click', e => {
  const del = e.target.closest('[data-del]'); if (del) { if (!confirm('Eliminare questo evento?')) return; EV = EV.filter(x => x.id !== del.dataset.del); saveEv(); renderEv(); return; }
  const rec = e.target.closest('[data-rec]'); if (rec) {
    const r = RECS[+rec.dataset.rec]; $('addBox').open = true; $('eTitle').value = r.title; $('ePlace').value = r.place; $('eType').value = r.type; $('eLink').value = r.link; $('eDate').focus(); $('addBox').scrollIntoView({ behavior: 'smooth', block: 'center' }); toast('Scegli la data e salva');
  }
});
$('recs').innerHTML = RECS.map((r, i) => '<div class="rec"><div><b>' + esc(r.title) + '</b><div class="msg">' + esc(r.place) + ' · ' + esc(r.note) + ' <a href="' + esc(r.link) + '" target="_blank" rel="noopener" style="color:#e6bd6a">cerca</a></div></div><button data-rec="' + i + '">Aggiungi</button></div>').join('');

// ---------- negozi vicini
const km = (a, b) => { const R = 6371, rad = x => x * Math.PI / 180, dLa = rad(b.lat - a.lat), dLo = rad(b.lon - a.lon); const h = Math.sin(dLa / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
async function getJson(url, opts) { const r = await fetch(url, opts); if (!r.ok) throw new Error('errore ' + r.status); return r.json(); }
async function geocode(q) {
  const d = await getJson('https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=it&q=' + encodeURIComponent(q));
  if (!d.length) return null; return { lat: +d[0].lat, lon: +d[0].lon, name: String(d[0].display_name || q).split(',').slice(0, 2).join(',') };
}
async function findShops(place, radiusKm) {
  const key = 'mtg_shops_' + place.lat.toFixed(2) + '_' + place.lon.toFixed(2) + '_' + radiusKm, c = jget(key, null);
  if (c && Date.now() - c.t < 24 * 3600 * 1000) return c.v;
  const r = radiusKm * 1000, a = '(around:' + r + ',' + place.lat + ',' + place.lon + ')';
  const q = '[out:json][timeout:25];(nwr["shop"~"^(games|collector|trade|hobby)$"]' + a + ';nwr["shop"~"^(books|toys|video_games)$"]["name"~"magic|fumett|comic|nerd|game|gioc|card|carte|hobby|tcg",i]' + a + ';);out center 120;';
  const d = await getJson('https://overpass-api.de/api/interpreter', { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
  const seen = new Set(), list = [];
  (d.elements || []).forEach(e => {
    const t = e.tags || {}, lat = e.lat || (e.center && e.center.lat), lon = e.lon || (e.center && e.center.lon); if (!t.name || lat == null) return;
    const k = t.name.toLowerCase() + '|' + lat.toFixed(3); if (seen.has(k)) return; seen.add(k);
    const addr = [[t['addr:street'], t['addr:housenumber']].filter(Boolean).join(' '), t['addr:city']].filter(Boolean).join(', ');
    list.push({ n: t.name, lat: lat, lon: lon, addr: addr, web: t.website || t['contact:website'] || '', oh: t.opening_hours || '', km: km(place, { lat: lat, lon: lon }) });
  });
  list.sort((x, y) => x.km - y.km);
  store.set(key, JSON.stringify({ t: Date.now(), v: list })); return list;
}
function renderShops(list, place) {
  $('pMsg').className = 'msg'; $('pMsg').textContent = list.length ? list.length + ' negozi trovati vicino a ' + place.name + '.' : 'Nessun negozio trovato in questo raggio: prova ad allargarlo.';
  $('shops').innerHTML = list.slice(0, 30).map(s => { const w = safeUrl(s.web);
    return '<div class="shop"><div class="km">' + (s.km < 10 ? s.km.toFixed(1) : Math.round(s.km)) + '<small>km</small></div><div><b>' + esc(s.n) + '</b><div class="msg">' + esc(s.addr || '') + '</div>' + (s.oh ? '<div class="msg">Orari: ' + esc(s.oh) + '</div>' : '') +
      '<div class="msg"><a href="https://www.google.com/maps/dir/?api=1&destination=' + s.lat + ',' + s.lon + '" target="_blank" rel="noopener">Indicazioni</a>' + (w ? ' · <a href="' + esc(w) + '" target="_blank" rel="noopener">Sito</a>' : '') + '</div></div></div>'; }).join('');
}
async function search(place) {
  store.set('mtg_place', JSON.stringify(place)); if (typeof renderOff === 'function') renderOff(); $('pCity').value = place.name.split(',')[0];
  $('pMsg').className = 'msg'; $('pMsg').textContent = 'Cerco i negozi…'; $('shops').innerHTML = ''; $('pFind').disabled = true; $('pGeo').disabled = true;
  try { renderShops(await findShops(place, +$('pKm').value), place); }
  catch (e) { $('pMsg').className = 'msg err'; $('pMsg').textContent = 'Non riesco a cercare ora (' + (e.message || e) + '). Riprova tra poco.'; }
  finally { $('pFind').disabled = false; $('pGeo').disabled = false; }
}
$('pFind').onclick = async () => {
  const q = $('pCity').value.trim(); if (!q) { $('pMsg').className = 'msg err'; $('pMsg').textContent = 'Scrivi una città.'; return; }
  $('pMsg').className = 'msg'; $('pMsg').textContent = 'Cerco il luogo…';
  try { const p = await geocode(q); if (!p) { $('pMsg').className = 'msg err'; $('pMsg').textContent = 'Luogo non trovato.'; return; } await search(p); }
  catch (e) { $('pMsg').className = 'msg err'; $('pMsg').textContent = 'Non riesco a cercare il luogo ora. Riprova tra poco.'; }
};
$('pGeo').onclick = () => {
  if (!navigator.geolocation) { $('pMsg').className = 'msg err'; $('pMsg').textContent = 'Il tuo browser non dà la posizione: scrivi la città.'; return; }
  $('pMsg').className = 'msg'; $('pMsg').textContent = 'Chiedo la posizione…';
  navigator.geolocation.getCurrentPosition(p => search({ lat: p.coords.latitude, lon: p.coords.longitude, name: 'la tua posizione' }), () => { $('pMsg').className = 'msg err'; $('pMsg').textContent = 'Posizione non disponibile: scrivi la città.'; }, { timeout: 10000 });
};
$('pKm').onchange = () => { const p = jget('mtg_place', null); if (p) search(p); };

// ---------- eventi ufficiali Wizards (data/eventi.json, aggiornato ogni giorno da GitHub Actions)
const CAP = window.Capacitor, BASE = CAP && CAP.isNativePlatform && CAP.isNativePlatform() ? 'https://mirkoori.github.io/Mtg/' : '';
let OFF = null, offShown = 30;
const FMT_IT = { PAUPER: 'Pauper', COMMANDER2: 'Commander', COMMANDER: 'Commander', STANDARD: 'Standard', MODERN: 'Modern', LEGACY: 'Legacy', PIONEER: 'Pioneer', VINTAGE: 'Vintage', SEALED_DECK: 'Sealed', BOOSTER_DRAFT: 'Draft', OTHER: 'Altro' };
const fmtName = f => FMT_IT[f] || String(f || '').toLowerCase().replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());
const MODENA = { lat: 44.6471, lon: 10.9252, name: 'Modena' };
const offCenter = () => jget('mtg_place', null) || MODENA;
function offKm(e) { const o = offOrg(e), la = o.lat != null ? o.lat : e.lat, lo = o.lng != null ? o.lng : e.lng; return la == null || lo == null ? null : km(offCenter(), { lat: la, lon: lo }); }
const nrm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
function offOrg(e) { return (OFF.orgs && OFF.orgs[e.org]) || {}; }
function offFiltered() {
  const fmt = $('offFmt').value, org = nrm($('offOrg').value), q = $('offQ').value.trim().toLowerCase(), days = +$('offWhen').value, maxKm = +$('offKm').value;
  return OFF.events.filter(e => {
    const k = offKm(e); if (!org && k != null && k > maxKm) return false;
    const d = dayDiff(e.start.slice(0, 10)); if (d < 0 || d > days) return false;
    const o = offOrg(e);
    if (fmt && e.format !== fmt) return false;
    if (org && nrm((o.name || '') + ' ' + (o.city || '') + ' ' + (o.address || '') + ' ' + (e.addr || '')).indexOf(org) < 0) return false;
    if (q && (e.name + ' ' + (o.name || '') + ' ' + (o.city || '')).toLowerCase().indexOf(q) < 0) return false;
    return true;
  }).sort((a, b) => a.start.localeCompare(b.start) || (offKm(a) || 0) - (offKm(b) || 0));
}
function offHtml(e, i) {
  const o = offOrg(e), dt = new Date(e.start);
  const day = dt.toLocaleDateString('it-IT', { timeZone: e.tz, day: 'numeric' }), mon = dt.toLocaleDateString('it-IT', { timeZone: e.tz, month: 'short' }), wd = dt.toLocaleDateString('it-IT', { timeZone: e.tz, weekday: 'short' });
  const hh = dt.toLocaleTimeString('it-IT', { timeZone: e.tz, hour: '2-digit', minute: '2-digit' });
  const where = [o.name, o.city].filter(Boolean).join(', '), addr = e.addr || o.address || '';
  const cost = e.cost ? ' &middot; ' + (e.cost / 100).toFixed(2).replace('.', ',') + ' €' : '', kmv = offKm(e), kmt = kmv == null ? '' : ' &middot; ' + (kmv < 10 ? kmv.toFixed(1) : Math.round(kmv)) + ' km';
  const map = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent((addr || where || '') + (o.lat != null ? '' : ''));
  const loc = 'https://locator.wizards.com/search?searchType=magic-events&query=&distance=10&eventId=' + encodeURIComponent(e.id) + '&page=1';
  const web = safeUrl(o.web), more = 'https://www.google.com/search?q=' + encodeURIComponent((o.name || '') + ' ' + (o.city || '') + ' eventi magic');
  return '<div class="ev"><div class="dt"><b>' + esc(day) + '</b><span>' + esc(mon) + '</span></div><div><div class="t">' + esc(e.name) + '</div>' +
    '<div class="s"><span class="tag">' + esc(fmtName(e.format) || 'Evento') + '</span>' + esc(wd) + ' ' + esc(hh) + cost + kmt + '</div>' +
    '<div class="s">' + esc(where) + (addr ? ' &middot; ' + esc(addr) : '') + '</div>' + (e.desc ? '<details><summary>Dettagli</summary><div class="s">' + esc(e.desc) + '</div></details>' : '') +
    '<div class="s"><a href="' + esc(loc) + '" target="_blank" rel="noopener">Scheda Wizards</a> &middot; <a href="' + esc(map) + '" target="_blank" rel="noopener">Mappa</a>' + (web ? ' &middot; <a href="' + esc(web) + '" target="_blank" rel="noopener">Sito del negozio</a>' : '') + ' &middot; <a href="' + esc(more) + '" target="_blank" rel="noopener">Altre info</a></div></div>' +
    '<div style="display:flex;flex-direction:column;gap:4px"><button class="secondary" data-offshare="' + i + '" style="background:transparent;color:#e6bd6a;padding:4px 10px" aria-label="Condividi">Condividi</button><button class="secondary" data-offadd="' + i + '" style="background:transparent;color:#e6bd6a;padding:4px 10px" aria-label="Salva nei miei eventi">+ Salva</button></div></div>';
}
function renderStores() {
  const qs = nrm($('offOrg').value), maxKm = +$('offKm').value, now = Date.now(), cnt = {};
  (OFF.events || []).forEach(e => { if (new Date(e.start).getTime() >= now - 3 * 3600000) cnt[e.org] = (cnt[e.org] || 0) + 1; });
  let l = Object.keys(OFF.orgs || {}).map(id => { const o = OFF.orgs[id]; return { id: id, o: o, n: cnt[id] || 0, km: o.lat != null ? km(offCenter(), { lat: o.lat, lon: o.lng }) : null }; });
  l = qs ? l.filter(x => nrm(x.o.name + ' ' + x.o.city + ' ' + x.o.address).indexOf(qs) >= 0) : l.filter(x => x.km != null && x.km <= Math.min(maxKm, 25));
  l.sort((a, b) => (a.km == null) - (b.km == null) || a.km - b.km); const tot = l.length; l = l.slice(0, qs ? 40 : 6);
  $('offStores').innerHTML = !l.length ? (qs ? '<div class="msg">Nessun negozio con eventi Wizards trovato per \u00ab' + esc($('offOrg').value) + '\u00bb.</div>' : '') :
    '<div class="msg"><b>' + (qs ? tot + ' negozi trovati' : 'Negozi pi\u00f9 vicini') + '</b> (organizzatori di eventi ufficiali)</div>' +(qs ? '<div class="msg"><a href="#" data-offosm="1">Cerca anche gli altri negozi di \u00ab' + esc($('offOrg').value) + '\u00bb (anche senza eventi Wizards)</a></div>' : '') + l.map(x => { const o = x.o, w = safeUrl(o.web), mp = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent((o.name || '') + ' ' + (o.address || '') + ' ' + (o.city || ''));
      return '<div class="shop"><div class="km">' + (x.km == null ? '-' : x.km < 10 ? x.km.toFixed(1) : Math.round(x.km)) + '<small>km</small></div><div><b>' + esc(o.name) + '</b><div class="msg">' + esc([o.address, o.city].filter(Boolean).join(', ')) + ' \u00b7 ' + x.n + (x.n === 1 ? ' evento in programma' : ' eventi in programma') + '</div>' +
        '<div class="msg"><a href="#" data-offstore="' + esc(o.name) + '">Vedi eventi</a> \u00b7 <a href="' + esc(mp) + '" target="_blank" rel="noopener">Mappa</a>' + (w ? ' \u00b7 <a href="' + esc(w) + '" target="_blank" rel="noopener">Sito</a>' : '') + '</div></div></div>'; }).join('');
}
function renderOff() {
  if (!OFF) return;
  const l = offFiltered(); window.__off = l;
  renderStores();
  $('offList').innerHTML = l.slice(0, offShown).map(offHtml).join('') || '<div class="msg">Nessun evento con questi filtri.</div>';
  $('offMore').hidden = l.length <= offShown; $('offMore').textContent = 'Mostra altri (' + (l.length - offShown) + ')';
}
async function loadOff() {
  try {
    const r = await fetch(BASE + 'data/eventi.json?t=' + Math.floor(Date.now() / 3600000)); if (!r.ok) throw new Error(r.status);
    OFF = await r.json();
  } catch (e) { $('offInfo').textContent = 'Gli eventi ufficiali non sono ancora disponibili: si aggiornano ogni notte e il primo caricamento arriva a breve.'; return; }
  const evs = OFF.events || []; OFF.events = evs;
  const fm = [...new Set(evs.map(e => e.format).filter(Boolean))].sort(), og = new Map();
  evs.forEach(e => { const o = offOrg(e); if (o.name) og.set(o.name + '|' + (o.city || ''), o.name + (o.city ? ' (' + o.city + ')' : '')); });
  $('offFmt').innerHTML = '<option value="">Tutti</option>' + fm.map(f => '<option value="' + esc(f) + '">' + esc(fmtName(f)) + '</option>').join('');
  const cities = new Set(); Object.values(OFF.orgs || {}).forEach(o => { if (o.city) cities.add(o.city.replace(/\b\w/g, c => c.toUpperCase())); });
  $('offOrgList').innerHTML = [...cities].sort().map(c => '<option value="' + esc(c) + '">').join('') + [...og.values()].map(n => '<option value="' + esc(n.replace(/ \(.*\)$/, '')) + '">').join('');
  $('offInfo').textContent = evs.length + ' eventi nei prossimi 120 giorni, nella zona (fino a 160 km da Modena), distanze da ' + offCenter().name.split(',')[0] + '. Dati del Locator di Wizards, aggiornati il ' + new Date(OFF.updated).toLocaleDateString('it-IT') + '.';
  renderOff();
}
['offFmt', 'offWhen', 'offKm'].forEach(i => { $(i).onchange = () => { offShown = 30; renderOff(); }; });
$('offOrg').oninput = () => { offShown = 30; renderOff(); };
$('offQ').oninput = () => { offShown = 30; renderOff(); };
$('offMore').onclick = () => { offShown += 30; renderOff(); };
document.addEventListener('click', ev => {
  const os = ev.target.closest('[data-offosm]'); if (os) { ev.preventDefault(); $('pCity').value = $('offOrg').value; $('pFind').click(); $('shops').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  const st = ev.target.closest('[data-offstore]'); if (st) { ev.preventDefault(); $('offOrg').value = st.dataset.offstore; offShown = 30; renderOff(); $('offList').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  const sh = ev.target.closest('[data-offshare]'); if (sh) { const e = (window.__off || [])[+sh.dataset.offshare]; if (e) doShare(offText(e), e.name); return; }
  const ms = ev.target.closest('[data-myshare]'); if (ms) { const e = EV.find(x => x.id === ms.dataset.myshare); if (e) doShare(myText(e), e.title); return; }
  const b = ev.target.closest('[data-offadd]'); if (!b) return;
  const e = (window.__off || [])[+b.dataset.offadd]; if (!e) return; const o = offOrg(e);
  const hh = new Date(e.start).toLocaleTimeString('it-IT', { timeZone: e.tz, hour: '2-digit', minute: '2-digit' });
  const date = new Date(e.start).toLocaleDateString('sv-SE', { timeZone: e.tz });
  if (EV.some(x => x.title === e.name && x.date === date)) { toast('Già nei tuoi eventi'); return; }
  EV.push({ id: 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), title: e.name, date: date, time: hh, type: 'Torneo', place: [o.name, o.city].filter(Boolean).join(', '), link: 'https://locator.wizards.com/search?searchType=magic-events&query=&distance=10&eventId=' + e.id + '&page=1' });
  saveEv(); renderEv(); toast('Salvato nei tuoi eventi');
});
$('offAlert').value = jget('mtg_evfmt', 'PAUPER') == null ? '' : jget('mtg_evfmt', 'PAUPER'); $('offAlert').onchange = () => { store.set('mtg_evfmt', JSON.stringify($('offAlert').value)); toast('Avviso salvato'); };
loadOff();
renderEv();
const saved = jget('mtg_place', null); if (saved) { $('pCity').value = saved.name.split(',')[0]; search(saved); }

$('offShareAll').onclick = () => { const l = (window.__off || []).slice(0, 10); if (!l.length) return toast('Nessun evento da condividere'); doShare('Eventi Magic (' + l.length + ')\n\n' + l.map(offText).join('\n\n'), 'Eventi Magic'); };
$('myShareAll').onclick = () => { const up = EV.filter(e => dayDiff(e.date) >= 0).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || ''))); if (!up.length) return toast('Nessun evento da condividere'); doShare('I miei eventi Magic\n\n' + up.map(myText).join('\n\n'), 'I miei eventi'); };
