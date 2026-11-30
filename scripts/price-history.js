'use strict';
/* Salva ogni giorno i prezzi (Cardmarket, euro) delle carte recenti: data/prezzi.json = { updated, cards: { nome: [[giorno, prezzo], ...] } } */
const fs = require('fs');
const FILE = 'data/prezzi.json';
const H = { Accept: 'application/json', 'User-Agent': 'myMTG-price-history/1.0 (https://github.com/Mirkoori/Mtg)' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const day = d => Math.floor(d / 86400000); // giorni dal 1970
async function get(url) { for (let i = 0; i < 4; i++) { const r = await fetch(url, { headers: H }); if (r.ok) return r.json(); if (r.status === 404) return { data: [] }; await sleep(1500 * (i + 1)); } throw new Error('Scryfall non risponde: ' + url); }
(async () => {
  let db = { updated: '', cards: {} };
  try { db = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) {}
  const from = new Date(Date.now() - 36 * 30.44 * 86400000).toISOString().slice(0, 10);
  const q = 'game:paper -is:digital not:reprint -t:basic date>=' + from + ' eur>=1';
  let url = 'https://api.scryfall.com/cards/search?unique=cards&order=edhrec&q=' + encodeURIComponent(q), n = 0, pages = 0;
  const today = day(Date.now());
  while (url && pages++ < 40) {
    const r = await get(url); await sleep(120);
    (r.data || []).forEach(c => {
      const p = parseFloat(c.prices && c.prices.eur); if (!p) return;
      const a = db.cards[c.name] = db.cards[c.name] || [], last = a[a.length - 1];
      if (!last || (last[1] !== p && last[0] !== today) || today - last[0] >= 7) { a.push([today, p]); n++; if (a.length > 400) a.shift(); }
    });
    url = r.has_more ? r.next_page : null;
  }
  db.updated = new Date().toISOString();
  fs.mkdirSync('data', { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(db));
  console.log('Carte seguite: ' + Object.keys(db.cards).length + ', nuovi punti: ' + n + ', pagine: ' + pages);
})().catch(e => { console.error(e.message); process.exit(1); });
