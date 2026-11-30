'use strict';
/* Uso nei tornei: per ogni formato conta in quanti dei mazzi migliori degli ultimi eventi (MTGTop8) compare ogni carta.
   Rispetta robots.txt e il Crawl-delay del sito (5 s). Salva solo conteggi (data/tornei.json), non le liste. */
const fs = require('fs');
const H = { 'User-Agent': 'myMTG-personal/1.0 (uso personale; https://github.com/Mirkoori/Mtg)' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const FORMATS = { pioneer: 'PI', modern: 'MO', standard: 'ST' };
const EVENTS = 5, DECKS = 8, DELAY = 5200;
async function get(u) { await sleep(DELAY); const r = await fetch(u, { headers: H }); if (!r.ok) throw new Error(r.status + ' ' + u); return r.text(); }
(async () => {
  const rb = await (await fetch('https://www.mtgtop8.com/robots.txt', { headers: H })).text();
  if (/Disallow:\s*\/\s*$/m.test(rb.split('User-agent: Googlebot')[0])) { console.log('robots.txt vieta tutto: mi fermo.'); return; }
  const out = { updated: new Date().toISOString(), source: 'mtgtop8.com', formats: {} };
  for (const [name, code] of Object.entries(FORMATS)) {
    try {
      const page = await get('https://www.mtgtop8.com/format?f=' + code);
      const evs = [...new Set([...page.matchAll(/event\?e=(\d+)&(?:amp;)?f=/g)].map(m => m[1]))].slice(0, EVENTS);
      const cards = {}; let decks = 0;
      for (const e of evs) {
        let ep; try { ep = await get('https://www.mtgtop8.com/event?e=' + e + '&f=' + code); } catch (x) { console.log(x.message); continue; }
        const ds = [...new Set([...ep.matchAll(/[?&](?:amp;)?d=(\d+)/g)].map(m => m[1]))].slice(0, DECKS);
        for (const d of ds) {
          let t; try { t = await get('https://www.mtgtop8.com/mtgo?d=' + d); } catch (x) { console.log(x.message); continue; }
          const main = t.split(/\r?\n\s*\r?\n|SB:|Sideboard/i)[0], seen = new Set();
          for (const l of main.split(/\r?\n/)) { const m = /^\s*(\d+)\s+(.+?)\s*$/.exec(l); if (m && !/^\d+$/.test(m[2])) seen.add(m[2].replace(/\s*\/\/?\s*/g, ' // ').replace(/ \/ /g, ' // ')); }
          if (seen.size > 15) { decks++; seen.forEach(n => { cards[n] = (cards[n] || 0) + 1; }); }
        }
      }
      Object.keys(cards).forEach(n => { if (cards[n] < 2) delete cards[n]; });
      out.formats[name] = { decks, cards }; console.log(name + ': eventi ' + evs.length + ', mazzi ' + decks + ', carte ' + Object.keys(cards).length);
    } catch (e) { console.log(name + ': ' + e.message); }
  }
  if (Object.values(out.formats).some(f => f.decks)) { fs.mkdirSync('data', { recursive: true }); fs.writeFileSync('data/tornei.json', JSON.stringify(out)); } else console.log('Nessun dato raccolto: lascio il file com\'e\'.');
})().catch(e => { console.error(e.message); });
