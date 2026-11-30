'use strict';
/* Notizie dal sito ufficiale (RSS): bandi, ristampe, formati, uscite. Scrive data/news.json. Se non riesce, lascia il file com'e'. */
const fs = require('fs');
const FEEDS = ['https://magic.wizards.com/en/rss/rss.xml', 'https://magic.wizards.com/en/news/rss.xml', 'https://magic.wizards.com/rss.xml'];
const KEY = /banned|restricted|reprint|pioneer|regional championship|rcq|rotation|secret lair|commander|release|set review/i;
const dec = s => s.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&amp;/g, '&').replace(/&#8217;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/<[^>]+>/g, '').trim();
(async () => {
  let xml = '', used = '';
  for (const u of FEEDS) { try { const r = await fetch(u, { headers: { 'User-Agent': 'myMTG-news/1.0 (https://github.com/Mirkoori/Mtg)', Accept: 'application/rss+xml, application/xml, text/xml' } }); if (r.ok) { const t = await r.text(); if (/<item>/.test(t)) { xml = t; used = u; break; } } console.log(u + ' -> ' + r.status); } catch (e) { console.log(u + ' -> ' + e.message); } }
  if (!xml) { console.log('Nessun feed raggiungibile: lascio le notizie come sono.'); return; }
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m => { const b = m[1], g = t => { const x = new RegExp('<' + t + '[^>]*>([\\s\\S]*?)</' + t + '>').exec(b); return x ? dec(x[1]) : ''; }; return { t: g('title'), u: g('link'), d: g('pubDate') }; })
    .filter(i => i.t && i.u && KEY.test(i.t)).slice(0, 12).map(i => ({ t: i.t, u: i.u, d: i.d ? new Date(i.d).toISOString().slice(0, 10) : '' }));
  fs.mkdirSync('data', { recursive: true });
  fs.writeFileSync('data/news.json', JSON.stringify({ updated: new Date().toISOString(), source: used, items }));
  console.log('Notizie salvate: ' + items.length + ' da ' + used);
})().catch(e => { console.error(e.message); });
