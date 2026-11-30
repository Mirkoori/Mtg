'use strict';
/* Notizie dal sito ufficiale (RSS): bandi, ristampe, formati, uscite. Scrive data/news.json. Se non riesce, lascia il file com'e'. */
const fs = require('fs');
const FEEDS = ['https://magic.wizards.com/en/rss/rss.xml', 'https://magic.wizards.com/en/news/rss.xml', 'https://magic.wizards.com/rss.xml'];
const KEY = /banned|restricted|reprint|pioneer|regional championship|rcq|rotation|secret lair|commander|release|set review/i;
const dec = s => s.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&amp;/g, '&').replace(/&#8217;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/<[^>]+>/g, '').trim();
(async () => {
  let xml = '', used = '';
  for (const u of FEEDS) { try { const r = await fetch(u, { headers: { 'User-Agent': 'myMTG-news/1.0 (https://github.com/Mirkoori/Mtg)', Accept: 'application/rss+xml, application/xml, text/xml' } }); if (r.ok) { const t = await r.text(); if (/<item>/.test(t)) { xml = t; used = u; break; } } console.log(u + ' -> ' + r.status); } catch (e) { console.log(u + ' -> ' + e.message); } }
  if (!xml) {
    // nessun feed RSS: leggo i link alla pagina delle notizie
    try {
      const r = await fetch('https://magic.wizards.com/en/news', { headers: { 'User-Agent': 'myMTG-news/1.0 (https://github.com/Mirkoori/Mtg)', Accept: 'text/html' } });
      const h = await r.text(); console.log('Pagina notizie: ' + r.status + ', ' + h.length + ' caratteri');
      const seen = new Set(), items = [];
      for (const m of h.matchAll(/<a[^>]+href="((?:https:\/\/magic\.wizards\.com)?\/en\/news\/[^"#?]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
        const u = m[1].startsWith('http') ? m[1] : 'https://magic.wizards.com' + m[1], t = dec(m[2]).replace(/\s+/g, ' ');
        if (t.length > 12 && t.length < 160 && !seen.has(u) && KEY.test(t)) { seen.add(u); items.push({ t, u, d: '' }); }
      }
      console.log('Titoli trovati nella pagina: ' + items.length);
      if (items.length) { fs.mkdirSync('data', { recursive: true }); fs.writeFileSync('data/news.json', JSON.stringify({ updated: new Date().toISOString(), source: 'pagina notizie', items: items.slice(0, 12) })); }
      else console.log(h.slice(0, 400).replace(/\s+/g, ' '));
    } catch (e) { console.log('Pagina notizie non raggiungibile: ' + e.message); }
    return;
  }
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m => { const b = m[1], g = t => { const x = new RegExp('<' + t + '[^>]*>([\\s\\S]*?)</' + t + '>').exec(b); return x ? dec(x[1]) : ''; }; return { t: g('title'), u: g('link'), d: g('pubDate') }; })
    .filter(i => i.t && i.u && KEY.test(i.t)).slice(0, 12).map(i => ({ t: i.t, u: i.u, d: i.d ? new Date(i.d).toISOString().slice(0, 10) : '' }));
  fs.mkdirSync('data', { recursive: true });
  fs.writeFileSync('data/news.json', JSON.stringify({ updated: new Date().toISOString(), source: used, items }));
  console.log('Notizie salvate: ' + items.length + ' da ' + used);
})().catch(e => { console.error(e.message); });
