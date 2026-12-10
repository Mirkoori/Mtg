'use strict';
/* Cardmarket: l'API non e' disponibile, quindi l'app prepara la lista e i collegamenti.
   - lista in formato "quantita nome" da incollare nell'importazione delle liste desideri di Cardmarket
   - modalita' venditore: un collegamento per ogni carta, gia' limitato alle offerte di quel venditore */
(function () {
  const $ = id => document.getElementById(id);
  const h = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
  const CM = 'https://www.cardmarket.com/it/Magic';
  let ROWS = [], DONE = {};
  try { DONE = JSON.parse(store.get('mtg_cm_done')) || {}; } catch (e) { DONE = {}; }
  const H = { Accept: 'application/json' };
  async function sj(url, body) {
    const r = await fetch(url, body ? { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { headers: H });
    if (r.status === 404) return { data: [] };
    if (!r.ok) throw new Error('Scryfall: errore ' + r.status);
    return r.json();
  }
  async function toEnglish(items) {
    // prima per nome inglese, poi per nome italiano
    const out = {}, rest = [];
    for (let i = 0; i < items.length; i += 75) {
      const ch = items.slice(i, i + 75);
      const r = await sj('https://api.scryfall.com/cards/collection', { identifiers: ch.map(x => ({ name: x.name })) });
      (r.data || []).forEach(c => { out[c.name.toLowerCase()] = c.name; (c.card_faces || []).forEach(f => { if (f.name) out[f.name.toLowerCase()] = c.name; }); });
      await new Promise(res => setTimeout(res, 110));
    }
    items.forEach(x => { if (!out[x.name.toLowerCase()]) rest.push(x.name); });
    for (const n of [...new Set(rest)]) {
      try {
        const r = await sj('https://api.scryfall.com/cards/search?unique=prints&q=' + encodeURIComponent('lang:it !"' + n.replace(/"/g, '') + '"'));
        const c = (r.data || [])[0]; if (c) out[n.toLowerCase()] = c.name;
      } catch (e) {}
      await new Promise(res => setTimeout(res, 110));
    }
    return out;
  }
  const sellerOk = s => /^[A-Za-z0-9_.-]{2,40}$/.test(s);
  function paint() {
    const seller = ($('cmSeller').value || '').trim(), useSeller = seller && sellerOk(seller);
    $('cmRows').innerHTML = ROWS.map((r, i) => {
      const q = encodeURIComponent(r.en || r.name);
      const link = r.en ? (useSeller ? CM + '/Users/' + encodeURIComponent(seller) + '/Offers/Singles?name=' + q : CM + '/Products/Search?searchString=' + q) : '';
      return '<div class="cmrow' + (DONE[r.en || r.name] ? ' done' : '') + '"><label><input type="checkbox" data-d="' + i + '"' + (DONE[r.en || r.name] ? ' checked' : '') + '> ' + r.qty + '× <b>' + h(r.name) + '</b>' + (r.en && r.en !== r.name ? ' <span class="en">' + h(r.en) + '</span>' : '') + '</label>' +
        (link ? ' <a href="' + h(link) + '" target="_blank" rel="noopener">' + (useSeller ? 'Cerca da ' + h(seller) : 'Cerca su Cardmarket') + ' →</a>' : ' <span class="en">nome inglese non trovato</span>') + '</div>';
    }).join('');
    $('cmRows').querySelectorAll('[data-d]').forEach(c => { c.onchange = () => { const r = ROWS[+c.dataset.d], k = r.en || r.name; if (c.checked) DONE[k] = 1; else delete DONE[k]; store.set('mtg_cm_done', JSON.stringify(DONE)); paint(); }; });
    const left = ROWS.filter(r => !DONE[r.en || r.name]).length;
    $('cmStat').textContent = ROWS.length ? ROWS.length + ' carte, ' + left + ' da prendere' + (seller && !useSeller ? ' — nome venditore non valido' : '') : '';
  }
  async function prepare() {
    const items = (typeof Deck !== 'undefined' ? Deck.parseList($('cmText').value) : []).filter(x => x.name);
    if (!items.length) { $('cmStat').textContent = 'Incolla prima una lista (una carta per riga, con la quantità).'; return; }
    $('btnCmGo').disabled = true; $('cmStat').textContent = 'Cerco i nomi inglesi…';
    try {
      const map = await toEnglish(items), m = new Map();
      items.forEach(x => { const k = x.name.toLowerCase(); const e = m.get(k); if (e) e.qty += x.qty; else m.set(k, { name: x.name, qty: x.qty, en: map[k] || null }); });
      ROWS = [...m.values()]; paint();
      $('cmCopyRow').hidden = false;
    } catch (e) { $('cmStat').textContent = e.message; }
    $('btnCmGo').disabled = false;
  }
  $('btnCmGo').onclick = prepare;
  $('cmSeller').oninput = () => { store.set('mtg_cm_seller', $('cmSeller').value); if (ROWS.length) paint(); };
  $('cmSeller').value = store.get('mtg_cm_seller') || '';
  $('btnCmCopy').onclick = async () => {
    const t = ROWS.filter(r => r.en && !DONE[r.en]).map(r => r.qty + ' ' + r.en).join('\n');
    try { await navigator.clipboard.writeText(t); $('cmStat').textContent = 'Lista copiata. Incollala nell’importazione di Cardmarket.'; } catch (e) { $('cmText').value = t; $('cmStat').textContent = 'Copia non riuscita: ho messo la lista nella casella qui sopra.'; }
  };
  $('btnCmFromPlan').onclick = () => {
    const s = window.__cmPlanText && window.__cmPlanText();
    if (!s) { $('cmStat').textContent = 'Calcola prima l’anteprima del carrello.'; return; }
    $('cmText').value = s; prepare();
  };
  $('btnCmReset').onclick = () => { DONE = {}; store.set('mtg_cm_done', '{}'); paint(); };
})();
