'use strict';
/* Investi: classifica trasparente di carte recenti che potrebbero tenere o guadagnare valore. Nessuna promessa: solo segnali. */
const $ = id => document.getElementById(id);
const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
const jget = (k, d) => { try { const v = JSON.parse(store.get(k)); return v == null ? d : v; } catch (e) { return d; } };
const eur = v => v == null ? '-' : v.toLocaleString('it-IT', { style: 'currency', currency: 'EUR' });
const toast = t => { const el = $('toast'); el.textContent = t; el.hidden = false; setTimeout(() => { el.hidden = true; }, 2200); };
const imgOf = c => { const f = (c.card_faces || [])[0] || {}; const iu = c.image_uris || f.image_uris || {}; return iu.small || iu.normal || ''; };

// Eventi noti (da ricerche del 30/11/2026). Pioneer: Regional Championship 10/4-23/5/2027, RCQ 3/7-26/9/2027.
const NEWS = [
  { t: 'Pioneer torna competitivo nel 2027 (Regional Championship da aprile, RCQ da luglio). Nel 2022 un annuncio simile fece salire molti prezzi, ma dopo un ban alcune carte sono tornate ai prezzi precedenti.', u: 'https://www.wargamer.com/magic-the-gathering/pioneer-is-it-abandoned', s: 'Wargamer' },
  { t: 'Commander: molti dei comandanti più costruiti vengono dai mazzi precostruiti, quindi la domanda si concentra su poche carte.', u: 'https://edhrec.com/articles/a-statistical-look-at-almost-a-year-in-commander-2025', s: 'EDHREC' },
  { t: 'Quando un\'espansione esce di produzione i prezzi tendono a salire. Le ristampe invece fanno scendere soprattutto le carte da Commander con poca offerta.', u: 'https://articles.starcitygames.com/?p=11205', s: 'StarCityGames' },
  { t: 'Il premio iniziale delle carte nuove con arte speciale tende a calare quando i collezionisti hanno preso la loro copia: meglio non comprare nei primi mesi.', u: 'https://buttondown.com/card-market-pulse/archive/card-market-pulse-daily-intelligence-3-mar-31-2026/', s: 'Card Market Pulse' }
];
$('news').innerHTML = NEWS.map(n => '<li>' + esc(n.t) + ' <a href="' + esc(n.u) + '" target="_blank" rel="noopener">' + esc(n.s) + '</a></li>').join('');

// ---------- dati automatici (aggiornati ogni giorno da GitHub)
const C = window.Capacitor, BASE = C && C.isNativePlatform && C.isNativePlatform() ? 'https://mirkoori.github.io/Mtg/' : '';
let HIST = {}, TOUR = null;
async function loadData() {
  try { const r = await fetch(BASE + 'data/prezzi.json?t=' + Math.floor(Date.now() / 3600000)); if (r.ok) { const j = await r.json(); HIST = j.cards || {}; $('histInfo').textContent = 'Storico prezzi: ' + Object.keys(HIST).length + ' carte, aggiornato il ' + new Date(j.updated).toLocaleDateString('it-IT') + '.'; } } catch (e) {}
  if (!Object.keys(HIST).length) $('histInfo').textContent = 'Storico prezzi non ancora disponibile: parte dalla prima esecuzione automatica.';
  try { const r = await fetch(BASE + 'data/tornei.json?t=' + Math.floor(Date.now() / 3600000)); if (r.ok) { TOUR = await r.json(); const k = Object.keys(TOUR.formats || {}).map(f => f + ' ' + TOUR.formats[f].decks + ' mazzi').join(', '); $('histInfo').textContent += ' Tornei (MTGTop8, ' + new Date(TOUR.updated).toLocaleDateString('it-IT') + '): ' + k + '.'; } } catch (e) {}
  try { const r = await fetch(BASE + 'data/news.json?t=' + Math.floor(Date.now() / 3600000)); if (r.ok) { const j = await r.json(); if (j.items && j.items.length) $('newsAuto').innerHTML = '<b>Dal sito ufficiale</b><ul style="margin:4px 0;padding-left:18px">' + j.items.map(i => '<li>' + esc(i.t) + ' <span class="msg">' + esc(i.d) + '</span> <a href="' + esc(i.u) + '" target="_blank" rel="noopener">Apri</a></li>').join('') + '</ul>'; } } catch (e) {}
}
// ---------- punteggio
const monthsSince = d => (Date.now() - new Date(d).getTime()) / (30.44 * 86400000);
function baseScore(c, snap) {
  const r = []; let s = 0;
  const rank = c.edhrec_rank;
  if (rank) { const p = Math.round(40 * (1 - Math.min(1, Math.log10(rank) / Math.log10(15000)))); s += p; if (p >= 12) r.push(['g', 'Commander: tra le più giocate (#' + rank + ')']); else if (p > 0) r.push(['', 'Commander: #' + rank]); }
  if (TOUR) { let best = null; Object.keys(TOUR.formats).forEach(f => { const F = TOUR.formats[f], n = F.cards[c.name] || F.cards[(c.card_faces || []).map(x => x.name).join(' // ')]; if (n && F.decks) { const sh = n / F.decks; if (!best || sh > best.sh) best = { f, sh, n, d: F.decks }; } }); if (best) { const p = Math.min(24, Math.round(best.sh * 60)); s += p; r.push(['g', 'Nei mazzi migliori di ' + best.f[0].toUpperCase() + best.f.slice(1) + ': ' + best.n + ' su ' + best.d]); } }
  const lg = c.legalities || {};
  if (lg.pioneer === 'legal') { s += 8; r.push(['g', 'Legale in Pioneer (ritorno 2027)']); }
  if (lg.modern === 'legal') { s += 6; r.push(['', 'Legale in Modern']); }
  const eurp = parseFloat(c.prices && c.prices.eur) || 0;
  if (eurp >= 1.5 && eurp <= 15) { s += 12; r.push(['', 'Prezzo ancora basso']); } else if (eurp > 15 && eurp <= 40) s += 6; else if (eurp > 40) r.push(['w', 'Prezzo già alto']);
  const m = monthsSince(c.released_at);
  if (m < 3) { s -= 8; r.push(['w', 'Appena uscita: prezzo gonfiato dall\'hype']); } else if (m <= 30) { s += m >= 6 && m <= 24 ? 10 : 6; r.push(['', 'Uscita ' + Math.round(m) + ' mesi fa']); } else s += 2;
  const tr = trendOf(snap, c.name);
  if (tr != null) { s += Math.max(-10, Math.min(10, Math.round(tr / 2))); r.push([tr >= 0 ? 'g' : 'b', 'Prezzo ' + (tr >= 0 ? '+' : '') + tr.toFixed(0) + '% di recente']); }
  return { s, r };
}
function trendOf(snap, name) {
  const h = HIST[name];
  if (h && h.length >= 2) { const a = h[Math.max(0, h.findIndex(x => x[0] >= h[h.length - 1][0] - 30))], b = h[h.length - 1]; if (b[0] - a[0] >= 6 && a[1]) return (b[1] - a[1]) / a[1] * 100; }
  if (!snap || snap.length < 2) return null;
  const a = snap[0], b = snap[snap.length - 1];
  if (b[0] - a[0] < 6 * 86400000 || !a[1]) return null;
  return (b[1] - a[1]) / a[1] * 100;
}
function riskOf(c, prints) {
  let k = 0; const why = [];
  if ((c.legalities || {}).standard === 'legal') { k += 2; why.push('set ancora in stampa (Standard)'); }
  if (c.set_type === 'commander') { k += 1; why.push('arriva da un mazzo Commander'); }
  if (c.edhrec_rank && c.edhrec_rank < 300) { k += 1; why.push('molto giocata'); }
  if (prints >= 3) { k += 1; why.push('già ristampata'); }
  return { lvl: k >= 3 ? 2 : k === 2 ? 1 : 0, why };
}

// ---------- analisi
let RES = [];
async function analyze() {
  $('btnGo').disabled = true; $('list').innerHTML = ''; $('hint').textContent = '';
  const age = +$('fAge').value, fmt = $('fFmt').value, mn = +$('fMin').value || 1.5, mx = +$('fMax').value || 40;
  const from = new Date(Date.now() - age * 30.44 * 86400000).toISOString().slice(0, 10);
  const f = fmt === 'any' ? '(f:commander or f:pioneer or f:modern)' : 'f:' + fmt;
  const q = 'game:paper -is:digital not:reprint -t:basic date>=' + from + ' eur>=' + mn + ' eur<=' + mx + ' ' + f;
  const snaps = jget('mtg_invest_snap', {});
  try {
    $('stat').textContent = 'Cerco le carte…';
    let r = await scry('/cards/search?unique=cards&order=edhrec&q=' + encodeURIComponent(q)), all = [], n = 0;
    all = all.concat(r.data || []);
    while (r.has_more && r.next_page && n++ < 3) { $('stat').textContent = 'Cerco le carte… ' + all.length; r = await scry(r.next_page); all = all.concat(r.data || []); }
    if (!all.length) { $('stat').textContent = ''; $('hint').textContent = 'Nessuna carta con questi filtri.'; $('btnGo').disabled = false; return; }
    const today = Date.now();
    all.forEach(c => { const k = c.name, a = snaps[k] = snaps[k] || []; const p = parseFloat(c.prices && c.prices.eur) || 0; if (p && (!a.length || today - a[a.length - 1][0] > 20 * 3600000)) a.push([today, p]); if (a.length > 90) a.shift(); });
    try { Object.keys(snaps).slice(0, 5000); store.set('mtg_invest_snap', JSON.stringify(snaps)); } catch (e) {}
    const pre = all.map(c => ({ c, b: baseScore(c, snaps[c.name]) })).sort((a, b) => b.b.s - a.b.s).slice(0, 36);
    // stampe e rischio ristampa solo per i migliori
    for (let i = 0; i < pre.length; i++) {
      $('stat').textContent = 'Controllo le ristampe… ' + (i + 1) + '/' + pre.length;
      let pr = 1; try { const rr = await scry(pre[i].c.prints_search_uri); pr = (rr.data || []).filter(x => !x.digital).length || 1; } catch (e) {}
      const x = pre[i]; x.prints = pr;
      x.sc = pr === 1 ? 18 : pr === 2 ? 10 : pr === 3 ? 4 : -4;
      x.risk = riskOf(x.c, pr);
      x.total = x.b.s + x.sc - (x.risk.lvl === 2 ? 10 : x.risk.lvl === 1 ? 4 : 0);
    }
    RES = pre.sort((a, b) => b.total - a.total).slice(0, 20);
    $('stat').textContent = 'Cerco i nomi italiani…';
    const itc = jget('mtg_invest_it', {});
    for (const x of RES) {
      if (itc[x.c.name] === undefined) { try { const ri = await scry('/cards/' + x.c.set + '/' + x.c.collector_number + '/it'); itc[x.c.name] = ri.printed_name || ri.name_it || null; } catch (e) { itc[x.c.name] = null; } }
      x.it = itc[x.c.name];
    }
    store.set('mtg_invest_it', JSON.stringify(itc));
    $('stat').textContent = 'Fatto: ' + all.length + ' carte analizzate, ecco le 20 migliori.'; paint();
  } catch (e) { $('stat').innerHTML = '<span class="err">' + esc(e.message) + '</span>'; }
  $('btnGo').disabled = false;
}
function paint() {
  const max = Math.max(1, ...RES.map(x => x.total));
  $('list').innerHTML = RES.map((x, i) => {
    const c = x.c, rl = ['basso', 'medio', 'alto'][x.risk.lvl], rc = ['g', 'w', 'b'][x.risk.lvl];
    const tags = x.b.r.concat([[rc, 'Rischio ristampa ' + rl + (x.risk.why.length ? ' (' + x.risk.why.join(', ') + ')' : '')], ['', x.prints === 1 ? 'Una sola stampa' : x.prints + ' stampe']]);
    return '<div class="iv"><img loading="lazy" src="' + esc(imgOf(c)) + '" alt="' + esc(x.it || c.name) + '"><div><div class="nm">' + (i + 1) + '. ' + esc(x.it || c.name) + '</div><div class="sub">' + (x.it && x.it !== c.name ? esc(c.name) + ' · ' : '') + esc(c.set_name) + ' · ' + esc(c.rarity) + ' · ' + eur(parseFloat(c.prices.eur)) + '</div>' +
      '<div class="sc"><span class="bar"><i style="width:' + Math.max(4, Math.round(x.total / max * 100)) + '%"></i></span><b>' + Math.round(x.total) + '</b></div>' +
      '<div class="tags">' + tags.map(t => '<span class="tag ' + t[0] + '">' + esc(t[1]) + '</span>').join('') + '</div>' +
      '<button class="secondary" data-w="' + i + '">Tieni d\'occhio</button> <a class="msg" target="_blank" rel="noopener" href="' + esc(c.scryfall_uri) + '">Scryfall</a> <a class="msg" target="_blank" rel="noopener" href="https://www.cardmarket.com/it/Magic/Products/Search?searchString=' + encodeURIComponent(c.name) + '">Cardmarket</a></div></div>';
  }).join('');
  $('list').querySelectorAll('[data-w]').forEach(b => { b.onclick = () => watch(RES[+b.dataset.w]); });
}

// ---------- osservate
let WATCH = jget('mtg_invest_watch', []);
const saveW = () => store.set('mtg_invest_watch', JSON.stringify(WATCH));
function watch(x) {
  if (WATCH.find(w => w.name === x.c.name)) return toast('Già tra le osservate');
  const p = parseFloat(x.c.prices.eur) || 0;
  WATCH.push({ name: x.c.name, it: x.it || null, img: imgOf(x.c), p0: p, p: p, t0: Date.now() }); saveW(); paintW(); toast('Aggiunta alle osservate');
}
function paintW() {
  $('watchBox').hidden = !WATCH.length;
  $('watch').innerHTML = WATCH.map((w, i) => {
    const d = w.p0 ? (w.p - w.p0) / w.p0 * 100 : 0;
    return '<div class="iv"><img loading="lazy" src="' + esc(w.img) + '" alt="' + esc(w.it || w.name) + '"><div><div class="nm">' + esc(w.it || w.name) + '</div><div class="sub">Seguita dal ' + new Date(w.t0).toLocaleDateString('it-IT') + ' · prezzo allora ' + eur(w.p0) + ' · ora ' + eur(w.p) + '</div><div class="' + (d >= 0 ? 'up' : 'dn') + '">' + (d >= 0 ? '+' : '') + d.toFixed(1) + '%</div><button class="secondary" data-rm="' + i + '">Togli</button></div></div>';
  }).join('');
  $('watch').querySelectorAll('[data-rm]').forEach(b => { b.onclick = () => { WATCH.splice(+b.dataset.rm, 1); saveW(); paintW(); }; });
}
async function refreshW() {
  $('btnWatchRef').disabled = true; $('watchStat').textContent = 'Aggiorno…';
  try {
    for (let i = 0; i < WATCH.length; i += 75) {
      const ch = WATCH.slice(i, i + 75);
      const r = await scry('/cards/collection', { identifiers: ch.map(w => ({ name: w.name })) });
      (r.data || []).forEach(c => { const w = ch.find(x => x.name.toLowerCase() === c.name.toLowerCase()); const p = parseFloat(c.prices && c.prices.eur); if (w && p) w.p = p; });
    }
    saveW(); paintW(); $('watchStat').textContent = 'Aggiornato.';
  } catch (e) { $('watchStat').textContent = e.message; }
  $('btnWatchRef').disabled = false;
}
loadData(); $('btnGo').onclick = analyze; $('btnWatchRef').onclick = refreshW; paintW();
