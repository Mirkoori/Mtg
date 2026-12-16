'use strict';
/* Costruttore di mazzi: dati carte da Scryfall, mazzi salvati sul dispositivo (localStorage). */
const $ = id => document.getElementById(id);
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { toast('Memoria piena: non riesco a salvare'); } },
};
const jget = (k, d) => { try { const v = JSON.parse(store.get(k)); return v == null ? d : v; } catch (e) { return d; } };

const S = {
  decks: jget('mtg_decks', []), cards: jget('mtg_cards', {}), cur: store.get('mtg_cur'),
  view: store.get('mtg_view') || 'grid', owned: jget('mtg_owned', {}),
  results: [], searchSeq: 0, shown: 60, target: 'auto', modalId: null,
};

S.strat = { open: store.get('mtg_strat_open') !== '0', deckId: null, colors: new Set(), sel: null, type: '', onlyOwned: false, results: [], shown: 24, msg: '', seq: 0 };
function save() { store.set('mtg_decks', JSON.stringify(S.decks)); store.set('mtg_cards', JSON.stringify(S.cards)); store.set('mtg_cur', S.cur || ''); }
const deck = () => S.decks.find(d => d.id === S.cur) || null;
const fmtOf = d => Deck.FORMATS[d.format] || Deck.FORMATS.pioneer;
const nameOf = c => c.name_it || c.name;

let toastTimer = null;
function toast(t, ms) { const el = $('toast'); el.textContent = t; el.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, ms || 2200); }

async function searchPages(q, maxPages, order, dir) {
  const p = { q, unique: 'cards', order: order || 'name' }; if (dir) p.dir = dir;
  const params = '?' + new URLSearchParams(p).toString();
  let r = await scry('/cards/search' + params);
  const data = (r.data || []).slice(); data.total = r.total_cards || data.length;
  let pages = 1;
  while (r.has_more && r.next_page && pages < maxPages) { r = await scry(r.next_page); data.push(...(r.data || [])); pages++; }
  data.cut = !!(r.has_more && pages >= maxPages);   // ci sono altre pagine che non abbiamo letto
  return data;
}

// ---- parole di regolamento italiane -> inglese (Scryfall cerca il testo delle carte solo in inglese, con o:) ----
// [radice italiana, termine inglese]. La prima radice che combacia vince, quindi le piu' specifiche stanno prima.
const RULES_IT = [
  // quando succede
  ['ogniqual', 'whenever'], ['quando', 'when'], ['ogni', 'each'], ['ciascun', 'each'], ['tutt', 'all'], ['altr', 'other'], ['almeno', 'least'], ['fino', 'until'], ['prossim', 'next'],
  // azioni
  ['sacrific', 'sacrifice'], ['pesc', 'draw'], ['scart', 'discard'], ['distrugg', 'destroy'], ['distrutt', 'destroy'], ['esili', 'exile'], ['neutralizz', 'counter'], ['conta', 'counter'],
  ['rubi', '"gain control"'], ['cerc', 'search'], ['mescol', 'shuffle'], ['rivel', 'reveal'], ['esplor', 'explore'], ['divin', 'scry'], ['macin', 'mill'], ['creare', 'create'], ['creano', 'create'], ['crei', 'create'],
  ['lanc', 'cast'], ['giochi', 'play'], ['gioca', 'play'], ['guadagn', 'gain'], ['perd', 'lose'], ['ottien', 'get'], ['infligg', 'deals'], ['subisc', 'dealt'],
  ['ritorn', 'return'], ['rimett', 'return'], ['metti', 'put'], ['sposta', 'move'], ['scambi', 'exchange'], ['raddopp', 'double'], ['copi', 'copy'], ['rimuov', 'remove'],
  ['tappa', 'tap'], ['stappa', 'untap'], ['gira', 'turn'], ['paga', 'pay'], ['controll', 'control'], ['attacc', 'attack'], ['bloc', 'block'], ['entra', 'enters'], ['muor', 'dies'], ['ricarica', 'untap'],
  // oggetti e zone
  ['permanent', 'permanent'], ['creatur', 'creature'], ['artefatt', 'artifact'], ['incantesim', 'enchantment'], ['magi', 'spell'], ['stregon', 'sorcery'], ['istantane', 'instant'],
  ['planeswalker', 'planeswalker'], ['terra', 'land'], ['terre', 'land'], ['pedin', 'token'], ['segnalin', 'counter'], ['equipagg', 'equipment'], ['aura', 'aura'],
  ['cimiter', 'graveyard'], ['bibliotec', 'library'], ['mano', 'hand'], ['battagli', 'battlefield'], ['campo', 'battlefield'], ['esilio', 'exile'], ['mazzo', 'deck'], ['cart', 'card'], ['mana', 'mana'], ['vita', 'life'],
  ['giocator', 'player'], ['avversar', 'opponent'], ['bersagli', 'target'], ['dann', 'damage'], ['forza', 'power'], ['costituz', 'toughness'], ['punti', 'points'],
  // tempo
  ['turno', 'turn'], ['fase', 'phase'], ['mantenim', 'upkeep'], ['combatt', 'combat'], ['attaccant', 'attacking'], ['bloccant', 'blocking'], ['inizio', 'beginning'], ['fine', 'end'],
  // colori
  ['nero', 'black'], ['neri', 'black'], ['bianc', 'white'], ['blu', 'blue'], ['ross', 'red'], ['verd', 'green'], ['incolor', 'colorless'], ['multicolor', 'multicolored'],
  // abilita' (nomi ufficiali italiani)
  ['volare', 'flying'], ['vola', 'flying'], ['attacco improvviso', 'first strike'], ['doppio attacco', 'double strike'], ['tocco letale', 'deathtouch'], ['legame vitale', 'lifelink'],
  ['travolg', 'trample'], ['cautela', 'vigilance'], ['rapidit', 'haste'], ['raggiung', 'reach'], ['minacc', 'menace'], ['indistruttib', 'indestructible'], ['lampo', 'flash'],
  ['difensore', 'defender'], ['protezion', 'protection'], ['malocchio', 'hexproof'], ['cambiamorfo', 'changeling'], ['rievoc', 'flashback'], ['riciclo', 'cycling'],
];
const RULES_STOP = new Set(['di', 'un', 'una', 'uno', 'il', 'la', 'lo', 'le', 'i', 'gli', 'o', 'e', 'del', 'della', 'dei', 'delle', 'degli', 'dello', 'che', 'in', 'a', 'da', 'per', 'su', 'con', 'tuo', 'tua', 'tuoi', 'tue',
  'dell', 'all', 'nell', 'sull', 'l', 'd', 'al', 'alla', 'ai', 'nel', 'nella', 'nei', 'sul', 'sulla', 'se', 'puo', 'può', 'non', 'ha', 'hanno', 'è', 'e\'', 'sia', 'puoi', 'può', 'tuoi', 'lui', 'questo', 'questa', 'quella', 'quel', 'essa']);
const RULES_EN = new Set(RULES_IT.map(r => r[1]).concat(['whenever', 'when', 'each', 'all', 'enters', 'battlefield', 'dies', 'attacks', 'blocks', 'attack', 'block', 'pay', 'return', 'put', 'you', 'your', 'the', 'target', 'it', 'its', 'that', 'this']));
const norm = t => t.toLowerCase().replace(/ogni\s+volta(\s+che)?/g, 'ogniqualvolta').replace(/attacco\s+improvviso/g, 'attaccoimprovviso').replace(/doppio\s+attacco/g, 'doppioattacco')
  .replace(/tocco\s+letale/g, 'toccoletale').replace(/legame\s+vitale/g, 'legamevitale').replace(/[’'`]/g, ' ').replace(/[.,;:!?()]/g, ' ');
const RULES_EXACT = { crea: 'create', creano: 'create', crei: 'create', creare: 'create', cost: 'cost', costa: 'cost', costano: 'cost', costo: 'cost', meno: 'less' };
const RULES_FIX = { attaccoimprovviso: 'first strike', doppioattacco: 'double strike', toccoletale: 'deathtouch', legamevitale: 'lifelink' };
// Traduce parole di regolamento italiane in termini Scryfall (o:parola).
// lenient=false (barra del nome): se c'e' una parola non riconosciuta torna '' (probabilmente e' un nome).
// lenient=true (campo "testo"): le parole non riconosciute vengono ignorate e segnalate in S.ruleIgnored.
function rulesQueryEn(base, lenient) {
  S.ruleIgnored = [];
  if (!base || /[:=<>"]/.test(base)) return '';
  const words = norm(base).split(/\s+/).filter(Boolean), out = [], ign = []; let it = false;
  for (const w of words) {
    if (RULES_STOP.has(w) || /^\d+$/.test(w) || w === 'x') continue;
    if (/^[+\-]?\d+\/[+\-]?\d+$/.test(w)) { const t = '"' + w + '"'; if (!out.includes(t)) out.push(t); continue; }
    const fix = RULES_FIX[w], ex = RULES_EXACT[w], direct = RULES_EN.has(w);
    const hit = fix ? [0, '"' + fix + '"'] : ex ? [0, ex] : direct ? [w, w] : RULES_IT.find(([st]) => w.startsWith(st));
    if (hit && !direct) it = true;
    if (!hit) { if (!lenient) return ''; ign.push(w); continue; }
    if (!out.includes(hit[1])) out.push(hit[1]);
  }
  if (!out.length || !it) return '';   // testo gia' in inglese (o nessuna parola italiana): si cerca la frase esatta
  if (!lenient && out.length < 2 && !['sacrifice', 'draw', 'discard', 'destroy', 'exile', 'mill', 'scry', 'explore'].includes(out[0])) return '';   // nella barra del nome una sola parola comune (es. creatura) resta una ricerca per nome
  S.ruleIgnored = ign;
  return out.map(t => 'o:' + t).join(' ');
}
async function searchCards(q, onlyLegal, fmtScry, extra, order, dir) {
  const base = q.trim();
  if (!base && !extra) return [];
  const legal = (onlyLegal && fmtScry ? ' f:' + fmtScry : '') + (extra ? ' ' + extra : '');
  const out = [], seen = new Set();
  const add = list => list.forEach(c => { const s = slim(c); if (!seen.has(s.id)) { seen.add(s.id); out.push(s); } });
  const queries = [], dbg = [];
  const typeEn = !base || /[:=<>!"]/.test(base) ? [] : Deck.typeWordsEn(base);
  if (typeEn.length) queries.push(typeEn.map(t => 't:' + t).join(' ') + legal); // per tipo (es. chierico -> t:cleric)
  queries.push((base + legal).trim());                                          // per nome
  for (const qq of queries) {
    const it = await searchPages(qq + ' lang:it', 8, order, dir);  // stampe italiane (nomi e testi in italiano)
    add(it); dbg.push({ q: qq + ' lang:it', total: it.total, cut: it.cut, it: true });
    if (S.textPhrase) continue;                              // frase italiana: servono solo le stampe italiane
    const all = await searchPages(qq, 8, order, dir);        // tutte le altre carte, anche senza stampa italiana
    add(all); dbg.push({ q: qq, total: all.total, cut: all.cut });
  }
  out.dbg = dbg;
  return out;
}

async function enrichItalian(ids) {
  const todo = ids.filter(id => S.cards[id] && !S.cards[id].name_it && !S.cards[id].itTried);
  for (let i = 0; i < todo.length; i++) {
    const c = S.cards[todo[i]]; c.itTried = true;
    $('importMsg').textContent = `Cerco i nomi italiani ${i + 1}/${todo.length}\u2026`;
    try {
      const d = await scry('/cards/search?' + new URLSearchParams({ q: `!"${c.name.split(' // ')[0]}" lang:it`, unique: 'cards' }).toString());
      if (d.data && d.data[0]) {
        const s = slim(d.data[0]);
        if (s.name_it) { Object.assign(c, { name_it: s.name_it, type_it: s.type_it, text_it: s.text_it, img: s.img || c.img, imgBig: s.imgBig || c.imgBig }); }
      }
    } catch (e) { /* si resta con i dati inglesi */ }
    if (i % 5 === 4) { save(); render(); }
  }
  save(); render(); $('importMsg').textContent = S.importDone || '';
}

// ---------- rendering
const SEC_ORDER = ['commander', 'lands', 'creatures', 'ramp', 'draw', 'removal', 'other', 'side'];
function visibleSections(d) {
  const f = fmtOf(d);
  return SEC_ORDER.filter(s => (s !== 'commander' || f.commander) && (s !== 'side' || f.side > 0));
}

// cerca tra TUTTE le carte che possiedi (a gruppi di nomi), con gli stessi filtri; 3 richieste alla volta
async function ownedChunks(q, legalOn, fscry, extra, ord, dir, seq) {
  const names = Object.entries(S.owned).filter(([k, n]) => n >= ownMin() && !/^(snow-covered )?(plains|island|swamp|mountain|forest)$|^wastes$/.test(k)).map(([k]) => k).concat(['plains', 'island', 'swamp', 'mountain', 'forest']);
  if (names.length <= 5) { say('searchMsg', 'Non risultano carte con questa quantit\u00e0 nella tua collezione.'); return null; }
  const chunks = []; for (let i = 0; i < names.length; i += 25) chunks.push('(' + names.slice(i, i + 25).map(n => '!"' + n.replace(/"/g, '') + '"').join(' or ') + ')');
  const out = [], seenIds = new Set(), dbg = []; let done = 0, next = 0;
  const worker = async () => {
    while (next < chunks.length && seq === S.searchSeq) {
      const my = next++;
      const part = await searchCards(q, legalOn, fscry, [extra, chunks[my]].filter(Boolean).join(' '), ord, dir);
      part.forEach(c => { if (!seenIds.has(c.id)) { seenIds.add(c.id); out.push(c); } });
      (part.dbg || []).forEach(x => dbg.push(x)); done++;
      say('searchMsg', 'Cerco tra le tue carte\u2026 ' + Math.min(done * 25, names.length) + ' di ' + names.length + ' nomi');
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  if (seq !== S.searchSeq) return null;
  out.dbg = dbg; return out;
}
const ownMin = () => +($('fOwned') && $('fOwned').value) || 0;
function ownedQty(c) { const n = (c.name || '').toLowerCase(); return S.owned[n] || S.owned[n.split(' // ')[0]] || 0; }

const viewId = () => { const x = /^#d=(.+)$/.exec(location.hash); return x ? decodeURIComponent(x[1]) : ''; };
const artOf = u => u ? String(u).replace(/\/(small|normal|large|png|border_crop)\//, '/art_crop/') : '';
function goDeck(id) { S.cur = id; save(); window.__fromList = true; location.hash = '#d=' + encodeURIComponent(id); }
function renderList() {
  $('deckGrid').innerHTML = S.decks.map(d => {
    const list = d.cards || [], f = fmtOf(d), st = Deck.stats(Object.assign({ cards: [] }, d), S.cards);
    const pick = list.find(e => e.section === 'commander' && S.cards[e.id]) || list.filter(e => S.cards[e.id] && !/Land/.test(S.cards[e.id].type || '')).sort((a, b) => (S.cards[b.id].cmc || 0) - (S.cards[a.id].cmc || 0))[0];
    const c = pick && S.cards[pick.id], full = c && (c.imgBig || c.img || '');
    const ci = new Set(); list.filter(e => e.section !== 'side').forEach(e => { const k = S.cards[e.id]; if (k) (k.ci || []).forEach(x => ci.add(x)); });
    const pips = 'WUBRG'.split('').filter(k => ci.has(k)).map(k => `<span class="pip p${k}">${k}</span>`).join('');
    return `<a class="dk" href="#d=${encodeURIComponent(d.id)}" data-deck="${esc(d.id)}">${full ? `<img loading="lazy" src="${esc(artOf(full))}" data-f="${esc(full)}" onerror="this.onerror=null;this.src=this.dataset.f" alt="">` : ''}<span class="cols">${pips}</span><div class="t"><b>${esc(d.name)}</b><span>${esc(f.name)} \u00b7 ${st.main + (st.commander || 0)}/${f.size + (f.commander ? 1 : 0)} carte</span></div></a>`;
  }).join('');
  $('emptyList').hidden = S.decks.length > 0;
}
// ---------- disponibilita' su MTG Arena (Scryfall: game:arena), con cache nel dispositivo
const ARENA_TTL = 7 * 86400000;
let ARENA = jget('mtg_arena', {}), arenaBusy = false, arenaErr = '';
const arenaKey = c => String((c && c.name) || '').toLowerCase();
const arenaNo = c => !Deck.isBasic(c) && ARENA[arenaKey(c)] && ARENA[arenaKey(c)][0] === 0;
function arenaCards(d) { const seen = new Set(), out = []; d.cards.forEach(e => { const c = S.cards[e.id]; if (!c || Deck.isBasic(c) || seen.has(e.id)) return; seen.add(e.id); out.push(c); }); return out; }
async function arenaRefresh(d, force) {
  if (arenaBusy) return; const now = Date.now();
  const todo = arenaCards(d).filter(c => force || !ARENA[arenaKey(c)] || now - ARENA[arenaKey(c)][1] > ARENA_TTL);
  if (!todo.length) { renderArenaBox(d); return; }
  arenaBusy = true; arenaErr = ''; renderArenaBox(d);
  try {
    for (let i = 0; i < todo.length; i += 20) {
      const part = todo.slice(i, i + 20);
      const q = '(' + part.map(c => '!"' + c.name.replace(/"/g, '') + '"').join(' or ') + ') game:arena';
      const r = await scry('/cards/search?' + new URLSearchParams({ q, unique: 'cards' }).toString());
      const yes = new Set(); (r.data || []).forEach(x => { yes.add(String(x.name).toLowerCase()); yes.add(String(x.name).toLowerCase().split(' // ')[0]); });
      part.forEach(c => { const k = arenaKey(c); ARENA[k] = [yes.has(k) || yes.has(k.split(' // ')[0]) ? 1 : 0, now]; });
      store.set('mtg_arena', JSON.stringify(ARENA));
    }
  } catch (e) { arenaErr = e.message || 'Scryfall non risponde'; }
  arenaBusy = false; if (deck() && deck().id === d.id) { renderArenaBox(d); renderSections(d); }
}
function arenaList(d) { const l = []; d.cards.forEach(e => { const c = S.cards[e.id]; if (c && arenaNo(c)) l.push({ c, e }); }); return l; }
function renderArenaBox(d) {
  const el = $('arenaBox'); if (!el) return;
  const l = arenaList(d), tot = arenaCards(d).length, known = arenaCards(d).filter(c => ARENA[arenaKey(c)]).length;
  const nCopies = l.reduce((a, x) => a + x.e.qty, 0);
  let h = '<details id="arenaDet" ' + (S.arenaOpen ? 'open' : '') + '><summary>MTG Arena <span class="msg">— ' + (arenaBusy ? 'controllo in corso… (' + known + '/' + tot + ')' : known < tot ? 'da controllare' : l.length ? l.length + ' carte non ci sono su Arena' : 'tutte le carte sono su Arena') + '</span></summary>';
  if (arenaErr) h += '<div class="msg">' + esc(arenaErr) + '</div>';
  if (l.length) h += '<div class="msg">Mancano su Arena (' + nCopies + ' copie in totale):</div><ul style="margin:4px 0 8px 18px">' + l.map(x => '<li>' + x.e.qty + ' × ' + esc(nameOf(x.c)) + ' <span class="msg">(' + esc(Deck.SECTIONS[x.e.section] || x.e.section) + ')</span></li>').join('') + '</ul><button class="secondary" id="arenaCopy">Copia la lista</button> ';
  h += '<button class="secondary" id="arenaRe">Ricontrolla</button><div class="msg">Dati di Scryfall (carte con una stampa su Arena). Le carte con versione Alchemy "A-" o stampate solo su carta risultano non disponibili.</div></details>';
  el.innerHTML = h;
  const det = $('arenaDet'); if (det) det.ontoggle = () => { S.arenaOpen = det.open; };
  if ($('arenaRe')) $('arenaRe').onclick = () => { const dd = deck(); if (dd) arenaRefresh(dd, true); };
  if ($('arenaCopy')) $('arenaCopy').onclick = () => copyText(l.map(x => x.e.qty + ' ' + x.c.name).join('\n'), 'Lista copiata');
}
function render() {
  const vid = viewId(), inEdit = !!vid && S.decks.some(x => x.id === vid);
  if (inEdit) S.cur = vid;
  $('listView').hidden = inEdit; $('editor').hidden = !inEdit;
  if (!inEdit) { renderList(); return; }
  renderDeckBar();
  const d = deck();
  $('deckTitle').textContent = d ? d.name : '';
  $('empty').hidden = !!d; $('deckArea').hidden = !d;
  if (!d) return;
  renderSummary(d);
  renderStrategy(d);
  renderSections(d);
  renderTargetSelect(d);
  renderResults();
  renderArenaBox(d); arenaRefresh(d);
}

function renderDeckBar() {
  $('deckSel').innerHTML = S.decks.map(d => `<option value="${esc(d.id)}" ${d.id === S.cur ? 'selected' : ''}>${esc(d.name)}</option>`).join('');
  $('deckSel').hidden = !S.decks.length;
  const d = deck();
  $('fmtSel').innerHTML = Object.entries(Deck.FORMATS).map(([k, f]) => `<option value="${k}" ${d && d.format === k ? 'selected' : ''}>${esc(f.name)}</option>`).join('');
  $('deckTools').hidden = !d;
  document.querySelectorAll('[data-view]').forEach(b => b.classList.toggle('on', b.dataset.view === S.view));
}

function renderSummary(d) {
  const f = fmtOf(d), st = Deck.stats(d, S.cards);
  const cmdr = f.commander ? ` + comandante (${st.commander}/1)` : '';
  let ownedHave = 0, ownedTot = 0, missing = 0;
  d.cards.forEach(e => { const c = S.cards[e.id]; if (!c) return; if (Deck.isBasic(c)) return; ownedTot += e.qty; const h = Math.min(ownedQty(c), e.qty); ownedHave += h; missing += e.qty - h; });
  const hasOwned = Object.keys(S.owned).length > 0;
  let h = `<div class="big"><b>${st.main}</b> / ${st.mainTarget} carte${esc(cmdr)}${f.side ? ` &middot; sideboard ${st.side}/${f.side}` : ''}</div>`;
  h += `<div class="sub2">${esc(f.name)} &middot; costo medio ${st.avgCmc.toFixed(1)}${st.value ? ' &middot; circa ' + st.value.toLocaleString('it-IT', { style: 'currency', currency: 'EUR' }) : ''}</div>`;
  if (hasOwned) h += `<div class="sub2">Hai gi\u00e0 ${ownedHave} carte su ${ownedTot} (escluse le terre base). <button class="link" id="btnMissing">Copia le mancanti</button>${missing > 0 ? ` \u00b7 <button class="link" id="btnBuy">Compra le mancanti (${missing})</button>` : ''}</div>`;
  else h += `<div class="sub2">Carica il tuo file CSV nella pagina Collezione per vedere quali carte hai gi\u00e0.</div>`;
  const cf = Deck.conflicts(S.decks, S.cards, S.owned).filter(o => o.decks.some(x => x.id === d.id));
  if (cf.length) h += `<details class="sub2" style="margin-top:6px"><summary style="cursor:pointer;color:var(--warn)">${cf.length} ${cf.length === 1 ? 'carta serve' : 'carte servono'} anche in altri mazzi ma non ne hai abbastanza</summary>` +
    cf.map(o => `<div class="msg">${esc(o.name)}: ne servono ${o.need} (${o.decks.map(x => esc(x.name) + ' ' + x.qty).join(', ')}), ne hai ${o.have}</div>`).join('') + '</details>';
  h += '<div class="bars">';
  Deck.MAIN.forEach(s => {
    const x = st.sections[s], [mn, id, mx] = x.range;
    const scale = Math.max(mx, x.n, 1);
    h += `<div class="barrow"><span class="bl">${esc(Deck.SECTIONS[s])}</span>
      <span class="bt"><span class="bf ${x.status}" style="width:${Math.min(100, x.n / scale * 100)}%"></span><span class="bi" style="left:${id / scale * 100}%"></span></span>
      <span class="bn ${x.status}">${x.n}</span><span class="br">${mn}-${mx}</span></div>`;
  });
  h += '</div>';
  // curva
  const cmax = Math.max(1, ...st.curve);
  h += '<div class="curve">' + st.curve.map((n, i) => `<div class="cc"><span class="cn">${n || ''}</span><span class="cb" style="height:${n / cmax * 100}%"></span><span class="cl">${i === 7 ? '7+' : i}</span></div>`).join('') + '</div>';
  const pk = Object.entries(st.pips).filter(([, n]) => n > 0);
  if (pk.length) h += '<div class="pipsrow">' + pk.map(([k, n]) => `<span class="pip p${k}">${k}</span>${n}`).join(' ') + '</div>';
  const warns = Deck.check(d, S.cards);
  if (warns.length) h += '<ul class="warns">' + warns.slice(0, 8).map(w => `<li class="${w.lvl}">${esc(w.msg)}</li>`).join('') + (warns.length > 8 ? `<li class="info">e altri ${warns.length - 8} avvisi</li>` : '') + '</ul>';
  else if (st.main === st.mainTarget) h += '<ul class="warns"><li class="ok">Nessun problema trovato.</li></ul>';
  $('summary').innerHTML = h;
  const bm = $('btnMissing'); if (bm) bm.onclick = () => copyText(missingText(d), 'Elenco copiato');
  const bb = $('btnBuy'); if (bb) bb.onclick = () => { store.set('mtg_cart_prefill', missingText(d)); location.href = 'carrello.html'; };
}

function missingText(d) {
  const lines = [];
  d.cards.forEach(e => { const c = S.cards[e.id]; if (!c || Deck.isBasic(c)) return; const n = e.qty - Math.min(ownedQty(c), e.qty); if (n > 0) lines.push(`${n} ${c.name}`); });
  return lines.join('\n');
}

function tileHtml(d, e, c) {
  const own = ownedQty(c), basic = Deck.isBasic(c);
  const badge = Object.keys(S.owned).length && !basic ? `<span class="own ${own >= e.qty ? 'y' : own ? 'p' : 'n'}">${own >= e.qty ? '\u2713' : own ? own + '/' + e.qty : '\u2717'}</span>` : '';
  const ar = arenaNo(c) ? '<span class="noarena" title="Non disponibile su MTG Arena">No Arena</span>' : '';
  const qty = `<span class="qctl"><button data-act="dec" data-id="${esc(e.id)}" data-sec="${e.section}">&minus;</button><b>${e.qty}</b><button data-act="inc" data-id="${esc(e.id)}" data-sec="${e.section}">+</button></span>`;
  if (S.view === 'list') {
    return `<div class="lrow"><span class="lq">${qty}</span><a class="lname" data-act="open" data-id="${esc(e.id)}" data-sec="${e.section}">${esc(nameOf(c))}</a><span class="lmana">${manaHtml(c.mana)}</span>${ar}${badge}</div>`;
  }
  return `<div class="tile"><a data-act="open" data-id="${esc(e.id)}" data-sec="${e.section}">${c.img ? `<img loading="lazy" src="${esc(c.img)}" alt="${esc(nameOf(c))}">` : `<div class="noimg">${esc(nameOf(c))}</div>`}</a>${badge}${ar}${qty}</div>`;
}

function renderSections(d) {
  const f = fmtOf(d), st = Deck.stats(d, S.cards);
  $('sections').innerHTML = visibleSections(d).map(s => {
    const list = Deck.entries(d, s).filter(e => S.cards[e.id]).sort((a, b) => (S.cards[a.id].cmc - S.cards[b.id].cmc) || nameOf(S.cards[a.id]).localeCompare(nameOf(S.cards[b.id]), 'it'));
    const n = Deck.count(d, s);
    let info = '';
    if (s === 'commander') info = `${n}/1`;
    else if (s === 'side') info = `${n}/${f.side}`;
    else { const x = st.sections[s]; info = `<span class="dot ${x.status}"></span>${n} <small>(consigliate ${x.range[0]}-${x.range[2]})</small>`; }
    return `<details class="sec" open data-s="${s}"><summary><span>${esc(Deck.SECTIONS[s])}</span><span class="si">${info}</span><button class="addbtn" data-act="addto" data-sec="${s}">+ Aggiungi</button></summary>
      <div class="${S.view === 'list' ? 'list' : 'grid'}">${list.map(e => tileHtml(d, e, S.cards[e.id])).join('') || '<div class="none">Nessuna carta</div>'}</div></details>`;
  }).join('');
}

function renderTargetSelect(d) {
  const opts = [['auto', 'Automatico (in base alla carta)']].concat(visibleSections(d).map(s => [s, Deck.SECTIONS[s]]));
  if (!opts.some(o => o[0] === S.target)) S.target = 'auto';
  $('target').innerHTML = opts.map(([k, l]) => `<option value="${k}" ${k === S.target ? 'selected' : ''}>${esc(l)}</option>`).join('');
}

// copie disponibili = copie che possiedi meno quelle gia' messe in questo mazzo (le terre base non finiscono mai)
const inDeckQty = (d, c) => d ? d.cards.filter(e => e.id === c.id).reduce((a, e) => a + e.qty, 0) : 0;
function renderResults() {
  const d = deck(); if (!d) return;
  const hasOwn = Object.keys(S.owned).length > 0, hideUsed = ownMin() > 0;
  const vis = [];
  S.results.forEach((c, i) => { const own = ownedQty(c); if (hasOwn && hideUsed && own > 0 && !Deck.isBasic(c) && own - inDeckQty(d, c) <= 0) return; vis.push([c, i]); });
  const part = vis.slice(0, S.shown);
  $('results').innerHTML = part.map(([c, i]) => {
    const own = ownedQty(c), used = inDeckQty(d, c), basic = Deck.isBasic(c);
    const tag = hasOwn && own && !basic ? `<div class="own ${own - used > 0 ? 'y' : 'n'}" style="position:static;display:inline-block;margin-top:2px">${used ? 'Disponibili ' + Math.max(0, own - used) + ' di ' + own : 'Ne hai ' + own}</div>` : '';
    return `<div class="rtile"><a data-act="ropen" data-i="${i}">${c.img ? `<img loading="lazy" src="${esc(c.img)}" alt="${esc(nameOf(c))}">` : `<div class="noimg">${esc(nameOf(c))}</div>`}</a>
    <div class="rn">${esc(nameOf(c))}<div>${manaHtml(c.mana)}</div>${tag}</div><button data-act="radd" data-i="${i}">+ Aggiungi</button></div>`; }).join('');
  $('more').hidden = vis.length <= S.shown;
  $('more').textContent = `Mostra altre (${vis.length - S.shown})`;
}

// ---------- azioni sul mazzo
function addToDeck(c, section) {
  const d = deck(); if (!d) return;
  S.cards[c.id] = Object.assign(S.cards[c.id] || {}, c);
  let sec = section && section !== 'auto' ? section : Deck.classify(c);
  if (sec === 'side' && !fmtOf(d).side) sec = Deck.classify(c);
  if (sec === 'commander' && !fmtOf(d).commander) sec = Deck.classify(c);
  const limit = fmtOf(d).copies;
  if (sec === 'commander') {
    if (Deck.count(d, 'commander') >= 2) return toast('Hai gi\u00e0 il comandante');
    if (d.cards.some(e => e.section === 'commander' && e.id === c.id)) return toast('Gi\u00e0 comandante');
  }
  Deck.addCard(d, c.id, sec, 1);
  const tot = d.cards.filter(e => e.id === c.id && e.section !== 'commander').reduce((a, e) => a + e.qty, 0);
  save(); render();
  toast(`${nameOf(c)} \u2192 ${Deck.SECTIONS[sec]}` + (limit && !Deck.isBasic(c) && tot > limit ? ' (oltre il limite)' : ''));
}

function copyText(t, msg) {
  const done = () => toast(msg || 'Copiato');
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, () => fallbackCopy(t, done));
  else fallbackCopy(t, done);
}
function fallbackCopy(t, done) { const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e) {} ta.remove(); done(); }

// ---------- modale dettagli
function openModal(id, sec) {
  const c = S.cards[id]; if (!c) return;
  const d = deck(), f = fmtOf(d);
  S.modalId = id;
  const l = f.scry && c.legal ? c.legal[f.scry] : null;
  const legalTxt = l ? ({ legal: 'Legale', not_legal: 'Non legale', banned: 'Bandita', restricted: 'Ristretta' }[l] || l) : '';
  const entry = d.cards.filter(e => e.id === id);
  const inDeck = entry.map(e => `${e.qty} in ${Deck.SECTIONS[e.section]}`).join(', ');
  const own = ownedQty(c);
  $('mBody').innerHTML = `
    <div class="mimg">${c.imgBig ? `<img src="${esc(c.imgBig)}" alt="">` : ''}${c.back ? `<img src="${esc(c.back)}" alt="">` : ''}</div>
    <div class="minfo">
      <h3>${esc(nameOf(c))}</h3>
      ${c.name_it ? `<div class="en">${esc(c.name)}</div>` : ''}
      <div class="mm">${manaHtml(c.mana)} <span class="cmc">costo ${c.cmc}</span></div>
      <div>${esc(c.type_it || c.type)}${c.type_it ? `<div class="en">${esc(c.type)}</div>` : ''}</div>
      ${c.pt ? `<div><b>${esc(c.pt)}</b></div>` : ''}
      <p class="otext">${esc(c.text_it || c.text).replace(/\n/g, '<br>')}</p>
      ${c.text_it && c.text ? `<details><summary>Testo inglese</summary><p class="otext">${esc(c.text).replace(/\n/g, '<br>')}</p></details>` : ''}
      <div class="meta">${esc(c.setName)} (${esc(c.set)}) &middot; ${esc(c.rarity)}${c.eur ? ' &middot; ' + c.eur.toFixed(2).replace('.', ',') + ' \u20ac' : ''}</div>
      ${legalTxt ? `<div class="meta">${esc(f.name)}: <b class="${l === 'legal' ? 'okc' : 'badc'}">${legalTxt}</b></div>` : ''}
      ${Object.keys(S.owned).length ? `<div class="meta">${own ? 'Ne hai ' + own : 'Non ce l\'hai'}</div>` : ''}
      ${inDeck ? `<div class="meta">Nel mazzo: ${esc(inDeck)}</div>` : ''}
      <div class="mact">
        <select id="mSec">${visibleSections(d).map(s => `<option value="${s}" ${s === (sec || Deck.classify(c)) ? 'selected' : ''}>${esc(Deck.SECTIONS[s])}</option>`).join('')}</select>
        <button id="mAdd">+ Aggiungi</button>
        ${sec ? '<button id="mMove" class="secondary">Sposta qui</button><button id="mDel" class="secondary">Rimuovi</button>' : ''}
      </div>
      ${synButtons(c)}
    </div>`;
  $('modal').hidden = false; document.body.classList.add('noscroll');
  $('mAdd').onclick = () => { addToDeck(c, $('mSec').value); };
  if (sec) {
    $('mMove').onclick = () => { Deck.moveCard(d, id, sec, $('mSec').value); save(); render(); closeModal(); };
    $('mDel').onclick = () => { Deck.setQty(d, id, sec, 0); save(); render(); closeModal(); };
  }
}
// ---- sinergie: per ogni meccanica della carta, due ricerche nel formato del mazzo:
//  "Chi la premia" (carte con "whenever ...") e "Chi la fa" (carte che producono lo stesso effetto)
const MECH = [
  { n: 'Sacrificio', re: /sacrifice/, pay: '(o:"whenever" or o:"each time") (o:"you sacrifice" or o:"sacrifices a" or o:"is sacrificed" or o:"are sacrificed" or o:"sacrifice a")', mk: 'o:"sacrifice a creature" or o:"sacrifice another creature" or o:"sacrifice an artifact" or o:"sacrifice a permanent" or o:"sacrifices a creature" or o:"sacrifice another"' },
  { n: 'Morte di creature', re: /\bdies\b|destroy target|destroy all|destroy each|deals? (\d+|x) damage to (any|target|each|up to)|gets? -\d+\/-\d+|-x\/-x|sacrifice/, pay: '(o:"whenever" o:"dies" (o:"another" or o:"a creature" or o:"creatures" or o:"you control" or o:"zombie" or o:"power")) or (o:"whenever" o:"put into a graveyard from the battlefield" o:"creature")', mk: 'o:"destroy target creature" or o:"target creature gets -" or o:"sacrifices a creature" or o:"destroy all creatures" or (o:"damage to target creature")' },
  { n: 'Scarto', re: /discard/, pay: '(o:"whenever" or o:"each time" or o:"if an opponent would") o:"discards"', mk: 'o:"target opponent discards" or o:"each opponent discards" or o:"target player discards" or o:"discard a card:"' },
  { n: 'Danni', re: /damage/, pay: '(o:"whenever" or o:"each time") (o:"deals damage" or o:"deals combat damage" or o:"is dealt damage" or o:"are dealt damage" or o:"dealt damage")', mk: 'o:"damage to each opponent" or o:"damage to any target" or o:"damage to each creature"' },
  { n: 'Pescare', re: /\bdraws?\b/, pay: '(o:"whenever" or o:"each time") (o:"draws a card" or o:"draw a card" or o:"draws their second")', mk: 'o:"draw two cards" or o:"draw three cards" or o:"draw a card, then"' },
  { n: 'Guadagno di vita', re: /gain\w* (\d+|x|that much)? ?life|lifelink/, pay: '(o:"whenever" or o:"each time") o:"gain life"', mk: 'o:lifelink or (o:"you gain" o:life)' },
  { n: 'Perdita di vita', re: /loses? (\d+|x) life|pay (\d+|x) life/, pay: '(o:"whenever" or o:"each time") o:"loses life"', mk: 'o:"each opponent loses" or o:"target opponent loses" or o:"target player loses"' },
  { n: 'Pedine', re: /\btokens?\b|create/, pay: '(o:"whenever" or o:"each time") o:"token" (o:"you control" or o:"enters" or o:"create" or o:"dies")', mk: '(o:"create" o:"token")' },
  { n: 'Segnalini', re: /counters?\b/, pay: '(o:"whenever" or o:"each time") o:"counter" (o:"put" or o:"placed" or o:"one or more")', mk: 'o:"+1/+1 counter" or o:proliferate or o:"put a counter"' },
  { n: 'Cimitero', re: /graveyard|\bmill/, pay: '(o:"whenever" or o:"each time") (o:"put into your graveyard" or o:"leave your graveyard" or o:"leaves your graveyard" or o:"cards from your graveyard" or o:"put into a graveyard from anywhere" or o:"mills")', mk: 'o:mill or o:"return target creature card from your graveyard" or o:"from your graveyard to"' },
  { n: 'Entra in campo', re: /enters?\b|put .* onto the battlefield|return .* to the battlefield/, pay: '((o:"whenever" or o:"each time") o:"enters" (o:"another" or o:"a creature" or o:"creature you control" or o:"nontoken" or o:"permanent")) or o:"triggers an additional time"', mk: 'o:"exile target creature you control, then return" or (o:"return" o:"to the battlefield" o:"creature you control") or o:"exile another target creature you control"' },
  { n: 'Attacco', re: /\battacks?\b/, pay: '(o:"whenever" or o:"each time") (o:"creature you control attacks" or o:"you attack" or o:"creatures you control attack" or o:"one or more creatures attack")', mk: 'o:"additional combat phase" or o:"attacks each combat" or o:"creatures you control get +" or o:"can attack as though"' },
  { n: 'Terre', re: /\bland\b|landfall|basic land/, pay: 'o:landfall or ((o:"whenever" or o:"each time") (o:"land enters" or o:"land you control enters"))', mk: 'o:"put a land card" or o:"search your library for a basic land" or o:"search your library for a land" or o:"additional land"' },
  { n: 'Mana / Tesori', re: /add \{|treasure|mana of any/, pay: '(o:"whenever" or o:"each time") (o:"for mana" or o:"treasure" or o:"you tap")', mk: 'o:"treasure" or o:"add one mana"' },
  { n: 'Esilio', re: /\bexile\b/, pay: '(o:"whenever" or o:"each time") (o:"put into exile" or o:"is exiled" or o:"are exiled" or o:"you exile")', mk: 'o:"exile target" or o:"exile the top card"' },
  { n: 'Artefatti', re: /artifact|equip/, pay: '((o:"whenever" or o:"each time") (o:"artifact enters" or o:"artifact you control" or o:"cast an artifact" or o:"artifact spell")) or o:"artifacts you control"', mk: '(o:"create" o:"artifact") or o:"search your library for an artifact"' },
  { n: 'Incantesimi lanciati', re: /\bcast\b|copy target|spell/, pay: '(o:"whenever" or o:"each time") (o:"you cast a spell" or o:"you cast a noncreature" or o:"you cast an instant" or o:"you cast a creature spell" or o:"a player casts" or o:"an opponent casts")', mk: 'o:"copy target instant or sorcery" or o:"copy target spell" or o:"cast spells from your graveyard"' },
];
const KEYWORDS = ['flying', 'deathtouch', 'trample', 'lifelink', 'haste', 'first strike', 'double strike', 'vigilance', 'menace', 'hexproof', 'indestructible', 'flash', 'reach', 'defender', 'flashback', 'kicker', 'cycling', 'prowess', 'undying', 'persist', 'evolve', 'convoke', 'delirium', 'fear', 'intimidate', 'infect', 'scry', 'surveil', 'explore', 'investigate', 'amass', 'proliferate', 'ward', 'madness', 'morph', 'storm', 'affinity', 'delve', 'populate'];
function synList(c) {
  const t = String(c.text || c.text_it || '').toLowerCase(), ty = String(c.type || '').toLowerCase(), out = [];
  const add = (n, pay, mk) => out.push({ n, pay, mk });
  MECH.forEach(m => { if (m.re.test(t)) add(m.n, m.pay, m.mk); });
  if (/instant|sorcery/.test(ty)) add('Istantaneo/Stregoneria', '(o:"whenever" or o:"each time") (o:"you cast an instant" or o:"you cast a sorcery" or o:"you cast a noncreature" or o:"instant or sorcery spell")', 'o:"copy target instant or sorcery" or o:"instant or sorcery card from your graveyard" or o:flashback or o:"cast target instant"');
  KEYWORDS.forEach(k => { if (t.indexOf(k) >= 0) add('Parola chiave: ' + k, 'o:"creatures you control with ' + k + '" or o:"with ' + k + ' you control" or o:"whenever a creature with ' + k + '" or o:"' + k + ' creatures you control" or o:"each creature you control with ' + k + '"', 'o:"gains ' + k + '" or o:"creatures you control have ' + k + '" or o:"gain ' + k + '" or o:"target creature gains ' + k + '"'); });
  const m = (c.type || '').split('—')[1];
  if (m && /creature|tribal|kindred/i.test(ty)) m.trim().split(/\s+/).filter(x => /^[A-Za-z]+$/.test(x)).slice(0, 3).forEach(x => add('Tipo: ' + x, 'o:"other ' + x + '" or o:"another ' + x + '" or o:"' + x + ' you control" or o:"each ' + x + '" or o:"' + x + ' spell" or o:"' + x + ' creatures you control"', 't:' + x.toLowerCase() + ' or t:changeling'));
  return out;
}
let SYNQ = [];
function synButtons(c) {
  const L = synList(c); SYNQ = [];
  const q = (cond) => '(' + cond + ')';
  const rows = L.map(m => { const i = SYNQ.length; SYNQ.push(q(m.pay)); SYNQ.push(q(m.mk));
    return '<div class="row" style="margin-top:4px;gap:6px;align-items:center;flex-wrap:wrap"><span style="min-width:150px">' + esc(m.n) + '</span><button class="secondary" data-syn="' + i + '">Chi la premia</button><button class="secondary" data-syn="' + (i + 1) + '">Chi la fa</button></div>'; }).join('');
  return '<div class="msg" style="margin-top:8px"><b>Sinergie</b> (cerca nel formato del mazzo; "premia" = carte con «whenever…», "la fa" = carte che producono lo stesso effetto)</div>' + (rows || '<div class="msg">Nessuna meccanica riconosciuta: scrivi la frase nel filtro «testo della carta».</div>');
}
document.addEventListener('click', ev => {
  const b = ev.target.closest && ev.target.closest('button[data-syn]'); if (!b) return;
  closeModal(); if ($('searchPanel').hidden) openSearch();
  $('q').value = SYNQ[+b.dataset.syn] || ''; $('onlyLegal').checked = true; doSearch();
  $('searchPanel').scrollIntoView({ block: 'start', behavior: 'smooth' });
});
function closeModal() { $('modal').hidden = true; document.body.classList.remove('noscroll'); }

// ---------- import
async function importList(text, replace) {
  const d = deck(); if (!d) return;
  const items = Deck.parseList(text);
  if (!items.length) return say('importMsg', 'Nessuna carta riconosciuta nel testo.');
  const keyOf = i => i.set && i.num ? i.set + '/' + i.num : '';
  const uniq = new Map(); items.forEach(i => { const k = keyOf(i) || 'n:' + i.name.toLowerCase(); if (!uniq.has(k)) uniq.set(k, i); });
  const ids = [...uniq.values()];
  const found = {}, byNum = {};
  say('importMsg', 'Cerco le carte\u2026');
  try {
    for (let i = 0; i < ids.length; i += 75) {
      const chunk = ids.slice(i, i + 75);
      const r = await scry('/cards/collection', { identifiers: chunk.map(x => keyOf(x) ? { set: x.set, collector_number: x.num } : { name: x.name }) });
      (r.data || []).forEach(c => {
        const s = slim(c);
        byNum[(c.set + '/' + c.collector_number).toLowerCase()] = s;
        found[c.name.toLowerCase()] = s;
        (c.card_faces || []).forEach(fc => { if (fc.name) found[fc.name.toLowerCase()] = found[fc.name.toLowerCase()] || s; });
      });
    }
    const rest = [...new Set(items.filter(i => !(keyOf(i) && byNum[keyOf(i).toLowerCase()]) && !found[i.name.toLowerCase()]).map(i => i.name))];
    for (let i = 0; i < rest.length; i += 75) {
      const r = await scry('/cards/collection', { identifiers: rest.slice(i, i + 75).map(n => ({ name: n })) });
      (r.data || []).forEach(c => { const s = slim(c); found[c.name.toLowerCase()] = s; (c.card_faces || []).forEach(fc => { if (fc.name) found[fc.name.toLowerCase()] = found[fc.name.toLowerCase()] || s; }); });
    }
    const rest2 = rest.filter(n => !found[n.toLowerCase()]);
    for (const n of rest2) {
      for (const q of ['lang:it !"' + n.replace(/"/g, '') + '"', 'lang:it "' + n.replace(/"/g, '') + '"', '"' + n.replace(/"/g, '') + '"']) {
        let r; try { r = await scry('/cards/search?unique=prints&q=' + encodeURIComponent(q)); } catch (e) { r = { data: [] }; }
        const list = r.data || [];
        const c = list.find(x => (x.printed_name || '').toLowerCase() === n.toLowerCase()) || (q.indexOf('lang:it') === 0 ? list[0] : null);
        if (c) { found[n.toLowerCase()] = slim(c); break; }
      }
    }
  } catch (e) { return say('importMsg', e.message); }
  if (replace) d.cards = [];
  const miss = []; const idsAdded = [];
  items.forEach(it => {
    const c = (keyOf(it) && byNum[keyOf(it).toLowerCase()]) || found[it.name.toLowerCase()];
    if (!c) { miss.push(it.name); return; }
    S.cards[c.id] = Object.assign(S.cards[c.id] || {}, c);
    const f = fmtOf(d);
    let sec = it.mode === 'commander' && f.commander ? 'commander' : it.mode === 'side' && f.side ? 'side' : Deck.classify(c);
    Deck.addCard(d, c.id, sec, it.qty); idsAdded.push(c.id);
  });
  save(); render();
  S.importDone = `Importate ${items.length - miss.length} righe.` + (miss.length ? ` Non trovate: ${miss.slice(0, 8).join(', ')}${miss.length > 8 ? '\u2026' : ''}` : '');
  say('importMsg', S.importDone);
  enrichItalian([...new Set(idsAdded)]);
}
function say(id, t) { $(id).textContent = t; }
// controllo della ricerca: quanti risultati dichiara Scryfall e link per aprire la stessa ricerca sul sito
// elenco delle parole che il campo "testo" capisce (sotto il campo, richiudibile)
function addRulesHelp() {
  const f = $('fText'); if (!f || $('rulesHelp')) return;
  const d = document.createElement('div'); d.id = 'rulesHelp'; d.style.cssText = 'flex:1 1 100%;font-size:12px';
  d.innerHTML = '<div class="msg">Cerca la <b>frase intera, come la scrivi</b>, nel testo delle carte. In italiano controllo il testo stampato nelle stampe italiane (es. <i>ogniqualvolta sacrifichi</i>); in inglese cerca la frase nel testo delle carte (es. <i>whenever you sacrifice</i>).</div><label class="chk"><input type="checkbox" id="fTrans"> Basta che ci siano le parole (senza la frase intera)</label>';
  f.parentNode.insertBefore(d, f.nextSibling);
  $('fTrans').onchange = filtersChanged;
}
const normTxt = t => String(t || '').toLowerCase().replace(/[\u2019`]/g, "'").replace(/[.,;:!?()\u00ab\u00bb"]/g, ' ').replace(/\s+/g, ' ').trim();
function showSearchDbg() {
  const el = $('searchMsg'); if (!el || !S.dbg || !S.dbg.length) return;
  const seenQ = new Set(), rows = S.dbg.filter(x => !seenQ.has(x.q) && seenQ.add(x.q));
  const pi = S.phraseInfo ? '<div style="margin-top:4px;font-size:12px;opacity:.85">Controllo della frase sul testo italiano stampato: ' + S.phraseInfo.hit + ' carte su ' + S.phraseInfo.cand + ' candidate con testo italiano.' + (S.phraseInfo.noText ? ' Altre ' + S.phraseInfo.noText + ' non hanno il testo italiano su Scryfall e non si possono controllare.' : '') + (!S.phraseInfo.hit && S.phraseInfo.sugg.length ? '<br>Nessuna con la frase intera. Frasi pi\u00f9 corte che esistono: ' + S.phraseInfo.sugg.map(x => '<a href="#" data-sugg="' + esc(x.ph) + '">\u00ab' + esc(x.ph) + '\u00bb</a> (' + x.n + ')').join(' \u00b7 ') : (!S.phraseInfo.hit && S.phraseInfo.sample ? ' Esempio di testo italiano: \u00ab' + esc(S.phraseInfo.sample) + '\u2026\u00bb.' : '')) + '</div>' : '';
  const nl = S.noLegal ? '<div style="margin-top:4px;font-size:13px"><b>Senza il filtro del formato (' + esc(S.noLegal.fmt) + ') ne trovo ' + S.noLegal.n + '</b>: ' + S.noLegal.names.map(esc).join(', ') + (S.noLegal.n > 6 ? '\u2026' : '') + '. Non sono legali in ' + esc(S.noLegal.fmt) + '. Togli la spunta \u00absolo carte legali nel formato\u00bb per vederle.</div>' : '';
  el.innerHTML = esc(el.textContent) + nl + pi + '<div style="margin-top:4px;font-size:12px;opacity:.85">Scryfall: ' + rows.map(x =>
    (x.it ? 'stampe italiane ' : 'tutte le carte ') + esc(String(x.total)) + ' \u00b7 <a href="https://scryfall.com/search?q=' + encodeURIComponent(x.q) + '" target="_blank" rel="noopener">apri</a>' + (x.cut ? ' (lette solo le prime pagine)' : '')).join(' \u2014 ') + '</div>';
}


// ---------- strategia e consigli
function deckColors(d) {
  const set = new Set();
  const cm = d.cards.filter(e => e.section === 'commander');
  (cm.length ? cm : d.cards.filter(e => e.section !== 'side')).forEach(e => { const c = S.cards[e.id]; if (c) (c.ci || []).forEach(x => set.add(x)); });
  return set;
}
function stratPool(d) {
  const a = Strategy.analyze(d, S.cards);
  const pool = [];
  a.tribes.forEach(t => pool.push(t.theme));
  Strategy.THEMES.forEach(t => pool.push(t));
  return { a, pool };
}
function coachHtml(co) {
  let h = '<div class="coach"><div class="steps">' + co.steps.map((x, i) => `<span class="stp ${x.done ? 'done' : ''} ${x.cur ? 'cur' : ''}">${x.done ? '\u2713' : i + 1} ${esc(x.name)}</span>`).join('') + '</div>';
  h += `<div class="ctitle">Passo ${co.idx + 1} di ${co.steps.length}: ${esc(co.title)}</div>`;
  if (co.id === 'tema' && co.quote) h += `<div class="cquote">${esc(co.quote.length > 260 ? co.quote.slice(0, 260) + '\u2026' : co.quote).replace(/\n/g, '<br>')}</div>`;
  h += `<div class="msg">${esc(co.text)}</div>`;
  if (co.progress) h += `<div class="prog"><span class="bt"><span class="bf ${co.progress.n >= co.progress.of ? 'ok' : 'warn'}" style="width:${Math.min(100, co.progress.n / co.progress.of * 100)}%"></span></span><small>${co.progress.n}/${co.progress.of}</small></div>`;
  if (co.id === 'tema' && co.themes.length > 1) h += '<div class="thm">' + co.themes.map(t => `<span class="chip ${co.chosen && co.chosen.id === t.id ? 'on' : ''}" data-act="stpick" data-t="${esc(t.id)}" title="${esc(t.desc)}">${esc(t.name)}</span>`).join('') + '</div>';
  const acts = [];
  if (co.basics) acts.push('<button data-act="stbasics">Completa con terre base</button>');
  if (co.id === 'fine') acts.push('<a href="prova.html"><button class="secondary" type="button">Prova il mazzo</button></a>');
  if (co.canSkip) acts.push(`<button class="link" data-act="stskip" data-s="${esc(co.id === 'base' ? 'base:' + co.gaps[0].role : co.id)}">Salta questo passo</button>`);
  if (acts.length) h += '<div class="row">' + acts.join('') + '</div>';
  return h + '</div>';
}
async function addBasics() {
  const d = deck(); if (!d) return;
  const { a } = stratPool(d), co = Strategy.coach(d, S.cards, a);
  const need = co.ideal - co.lands; if (need <= 0) return toast('Le terre sono gi\u00e0 sufficienti');
  const st = Deck.stats(d, S.cards), ident = [...deckColors(d)].filter(x => 'WUBRG'.includes(x));
  let cols = ident.length ? ident : Object.keys(st.pips).filter(k => st.pips[k] > 0);
  if (!cols.length) return toast('Servono carte colorate per sapere quali terre base aggiungere');
  const w = cols.map(k => Math.max(1, st.pips[k] || 0)), tot = w.reduce((x, y) => x + y, 0);
  const n = w.map(x => Math.floor(need * x / tot)); let left = need - n.reduce((x, y) => x + y, 0);
  for (let i = 0; left > 0; i = (i + 1) % cols.length, left--) n[i]++;
  const NAME = { W: 'Plains', U: 'Island', B: 'Swamp', R: 'Mountain', G: 'Forest' };
  try {
    const r = await scry('/cards/collection', { identifiers: cols.map(k => ({ name: NAME[k] })) });
    const added = [];
    (r.data || []).forEach(x => {
      const k = cols.find(c => NAME[c] === x.name); const q = n[cols.indexOf(k)]; if (!q) return;
      const s2 = slim(x); S.cards[s2.id] = Object.assign(S.cards[s2.id] || {}, s2); Deck.addCard(d, s2.id, 'lands', q); added.push(s2.id);
    });
    save(); render(); toast('Aggiunte ' + need + ' terre base');
    await stratItalian(added.map(id => S.cards[id])); save(); render();
  } catch (e) { toast(e.message); }
}
function renderStrategy(d) {
  const st = S.strat, el = $('stratBox');
  if (st.deckId !== d.id) { st.deckId = d.id; st.colors = deckColors(d); st.sel = null; st.results = []; st.msg = ''; st.shown = 24; }
  const { a, pool } = stratPool(d);
  const co = Strategy.coach(d, S.cards, a);
  let h = `<details id="stratDet" ${st.open ? 'open' : ''}><summary>Strategia e consigli <span class="msg">\u2014 passo ${co.idx + 1}: ${esc(co.title)}</span></summary>`;
  h += coachHtml(co);
  const akey = d.id + ':' + (co.search ? co.search.id : co.id);
  if (co.search && st.open && st.autoKey !== akey) { st.autoKey = akey; st.sel = co.search; setTimeout(stratSearch, 0); }
  let an = '';
  if (a.nSpell >= 10) {
    an += `<div class="arch">Stile di gioco: <b>${esc(a.archetype.name)}</b> <span class="msg">(costo medio ${a.avg.toFixed(1)})</span><div class="msg">${esc(a.archetype.text)}</div></div>`;
    const top = a.tribes.concat(a.themes.filter(x => x.n >= 3).slice(0, 5));
    if (top.length) {
      an += '<div class="stsub">Meccaniche che gi\u00e0 emergono dal mazzo</div><div class="thm">' +
        top.map(x => `<span class="chip" data-act="sttheme" data-t="${esc(x.theme.id)}" title="${esc(x.theme.desc)}">${esc(x.theme.name)} <small>${x.n}</small></span>`).join('') + '</div>';
      an += '<div class="msg" style="margin-top:4px">Tocca una meccanica per vedere altre carte che la rafforzano. I numeri sono le copie nel mazzo che la usano.</div>';
      const best = a.themes[0];
      if (best && best.n >= 3) an += `<details style="margin-top:6px"><summary>Quali carte fanno \u00ab${esc(best.theme.name)}\u00bb</summary><div class="stcards">${esc([...new Set(best.cards.map(nameOf))].join(', '))}</div></details>`;
    } else {
      an += '<div class="msg" style="margin-top:8px">Per ora le carte non puntano a una meccanica precisa. Sceglierne una (qui sotto) rende il mazzo pi\u00f9 coerente: pi\u00f9 carte che si aiutano tra loro, meno carte "sole".</div>';
    }
    if (a.landAdvice && Math.abs(a.landAdvice.diff) >= 2) {
      const l = a.landAdvice;
      an += `<div class="gap">\u26a0 Terre: ne hai ${l.have}, per questa curva ne servirebbero circa ${l.ideal} (${l.diff > 0 ? 'qualcuna in meno' : 'qualcuna in pi\u00f9'}).</div>`;
    }
    if (a.gaps.length) {
      an += '<div class="stsub">Cosa manca</div>' + a.gaps.map(g => {
        const r = Strategy.ROLES[g.role];
        return `<div class="gap"><span>${esc(r.name)}: ne hai ${g.have}, meglio averne ${g.want}.</span><button data-act="strole" data-r="${g.role}">Suggerisci</button></div>`;
      }).join('');
    }
    if (fmtOf(d).commander === false && !a.gaps.length && a.landAdvice && Math.abs(a.landAdvice.diff) < 2) an += '<div class="gap">\u2713 Le proporzioni tra terre, rampa, pesca e rimozioni sembrano a posto.</div>';
  }
  let pk = '<details id="stPick" ' + (st.pickOpen || !co.search ? 'open' : '') + ' style="margin-top:12px"><summary>Cerca per un\'altra strategia, colori o tipo</summary><div class="thm" style="margin-top:6px">' +
    pool.map(t => `<span class="chip ${st.sel && st.sel.id === t.id ? 'on' : ''}" data-act="sttheme" data-t="${esc(t.id)}" title="${esc(t.desc)}">${esc(t.name)}</span>`).join('') + '</div>';
  pk += '<div class="thm" style="margin-top:8px">' + Object.values(Strategy.ROLES).map(r => `<span class="chip ${st.sel && st.sel.id === r.id ? 'on' : ''}" data-act="strole" data-r="${esc(r.id.split(':')[1])}">${esc(r.name)}</span>`).join('') + '</div>';
  pk += '<div class="row"><span class="msg">Colori:</span><span class="chips">' + ['W', 'U', 'B', 'R', 'G'].map(c => `<span class="chip ${st.colors.has(c) ? 'on' : ''}" data-act="stcol" data-c="${c}"><span class="pip p${c}">${c}</span></span>`).join('') + '</span>' +
    `<select id="stType" aria-label="Tipo"><option value="">Tutti i tipi</option>${[['creature', 'Creature'], ['instant', 'Istantanei'], ['sorcery', 'Stregonerie'], ['artifact', 'Artefatti'], ['enchantment', 'Incantesimi'], ['planeswalker', 'Planeswalker']].map(([v, l]) => `<option value="${v}" ${st.type === v ? 'selected' : ''}>${l}</option>`).join('')}</select>` +
    `<label class="chk"><input type="checkbox" id="stOwned" ${st.onlyOwned ? 'checked' : ''}> Solo carte che ho</label></div>`;
  pk += '</details>';
  let rs = '<div class="msg" style="margin-top:8px">' + esc(st.msg) + '</div>';
  const inDeck = new Set(d.cards.map(e => S.cards[e.id] && S.cards[e.id].name).filter(Boolean));
  const view = st.results.map((c, i) => ({ c, i })).filter(x => !inDeck.has(x.c.name));
  const shown = view.slice(0, st.shown);
  if (shown.length) {
    rs += '<div class="rgrid">' + shown.map(({ c, i }) => {
      const own = ownedQty(c);
      return `<div class="rtile"><a data-act="stopen" data-i="${i}">${c.img ? `<img loading="lazy" src="${esc(c.img)}" alt="${esc(nameOf(c))}">` : `<div class="noimg">${esc(nameOf(c))}</div>`}</a>
        <div class="rn">${esc(nameOf(c))}<div>${manaHtml(c.mana)}</div></div>${Object.keys(S.owned).length ? `<div class="why">${own ? 'Ce l\'hai (' + own + ')' : ''}</div>` : ''}<button data-act="stadd" data-i="${i}">+ Aggiungi</button></div>`;
    }).join('') + '</div>';
    if (view.length > st.shown) rs += `<div class="row"><button class="secondary" data-act="stmore">Mostra altre (${view.length - st.shown})</button></div>`;
  }
  h += rs + an + pk;
  h += '</details>';
  el.innerHTML = h;
}
async function stratItalian(list) {
  const todo = list.filter(c => !c.name_it && !c.itTried);
  for (let i = 0; i < todo.length; i += 15) {
    const chunk = todo.slice(i, i + 15); chunk.forEach(c => { c.itTried = true; });
    try {
      const q = '(' + chunk.map(c => `!"${c.name.split(' // ')[0].replace(/["\\]/g, '')}"`).join(' or ') + ') lang:it';
      const r = await scry('/cards/search?' + new URLSearchParams({ q, unique: 'cards' }).toString());
      (r.data || []).forEach(x => {
        const s = slim(x); const c = chunk.find(k => k.name.split(' // ')[0].toLowerCase() === (x.name || '').split(' // ')[0].toLowerCase());
        if (c && s.name_it) Object.assign(c, { name_it: s.name_it, type_it: s.type_it, text_it: s.text_it, img: s.img || c.img, imgBig: s.imgBig || c.imgBig });
      });
    } catch (e) { /* restano i nomi inglesi */ }
  }
}
async function stratSearch() {
  const st = S.strat, d = deck(); if (!d || !st.sel) return;
  const seq = ++st.seq, f = fmtOf(d);
  st.msg = `Cerco carte per \u00ab${st.sel.name}\u00bb\u2026`; st.results = []; st.shown = 24; renderStrategy(d);
  const cols = [...st.colors].join('').toLowerCase();
  let q = st.sel.q + ' game:paper' + (f.scry ? ' f:' + f.scry : '') + (cols ? ' id<=' + cols : '');
  const ty = st.type || st.sel.type;
  q += ty ? ' t:' + ty : ' -t:land';
  try {
    const data = await searchPages(q, 3, 'edhrec');
    if (seq !== st.seq) return;
    const seen = new Set(); let res = [];
    data.forEach(x => { const s = slim(x); if (!seen.has(s.id)) { seen.add(s.id); res.push(s); } });
    if (st.onlyOwned) res = res.filter(c => ownedQty(c) > 0);
    else if (Object.keys(S.owned).length) res = res.slice(0, 120); // l'ordine per popolarita' resta
    st.results = res;
    st.msg = res.length ? `${res.length} carte trovate, dalle pi\u00f9 usate.${f.scry ? ' Solo legali in ' + f.name + '.' : ''}` : 'Nessuna carta trovata con questi colori e filtri. Prova ad aggiungere un colore o togliere il tipo.';
    renderStrategy(d);
    await stratItalian(res.slice(0, st.shown)); if (seq === st.seq) renderStrategy(d);
  } catch (e) { if (seq === st.seq) { st.msg = e.message; renderStrategy(d); } }
}

// ---------- eventi
document.addEventListener('click', ev => {
  const t = ev.target.closest('[data-act]'); if (!t) return;
  const act = t.dataset.act, d = deck();
  if (act === 'inc' || act === 'dec') {
    ev.preventDefault(); if (!d) return;
    const e = d.cards.find(x => x.id === t.dataset.id && x.section === t.dataset.sec); if (!e) return;
    Deck.setQty(d, e.id, e.section, e.qty + (act === 'inc' ? 1 : -1)); save(); render();
  } else if (act === 'open') { ev.preventDefault(); openModal(t.dataset.id, t.dataset.sec); }
  else if (act === 'addto') {
    ev.preventDefault(); const was = S.target; S.target = t.dataset.sec; renderTargetSelect(d); openSearch();
    if ($('q').value.trim() && (was === 'commander' || S.target === 'commander')) doSearch();
  } else if (act === 'ropen') { const c = S.results[+t.dataset.i]; S.cards[c.id] = Object.assign(S.cards[c.id] || {}, c); openModal(c.id, null); }
  else if (act === 'sttheme' || act === 'strole') {
    const st = S.strat; const pool = stratPool(d).pool;
    st.sel = act === 'strole' ? Strategy.ROLES[t.dataset.r] : pool.find(x => x.id === t.dataset.t);
    const co = Strategy.coach(d, S.cards, Strategy.analyze(d, S.cards));
    if (st.sel && co.id === 'cmd' && co.search) st.sel = { id: st.sel.id, name: 'Comandanti: ' + st.sel.name, q: co.search.q + ' ' + st.sel.q, section: 'commander' };
    if (st.sel) stratSearch();
  } else if (act === 'stcol') {
    const st = S.strat, c = t.dataset.c; st.colors.has(c) ? st.colors.delete(c) : st.colors.add(c);
    if (st.sel) stratSearch(); else renderStrategy(d);
  } else if (act === 'stopen') { const c = S.strat.results[+t.dataset.i]; if (c) { S.cards[c.id] = Object.assign(S.cards[c.id] || {}, c); openModal(c.id, null); } }
  else if (act === 'stadd') { const c = S.strat.results[+t.dataset.i]; if (c) addToDeck(c, (S.strat.sel && S.strat.sel.section) || 'auto'); }
  else if (act === 'stpick') { d.strat = d.strat || {}; d.strat.theme = t.dataset.t; save(); render(); }
  else if (act === 'stskip') { d.strat = d.strat || {}; d.strat.skip = d.strat.skip || {}; d.strat.skip[t.dataset.s] = true; save(); render(); }
  else if (act === 'stbasics') addBasics();
  else if (act === 'stmore') { const st = S.strat; st.shown += 24; renderStrategy(d); stratItalian(st.results.slice(0, st.shown)).then(() => renderStrategy(d)); }
  else if (act === 'radd') { addToDeck(S.results[+t.dataset.i], $('target').value); }
});
$('modal').addEventListener('click', ev => { if (ev.target === $('modal') || ev.target.id === 'mClose') closeModal(); });
document.addEventListener('keydown', ev => { if (ev.key === 'Escape') closeModal(); });

function openSearch() { $('searchPanel').hidden = false; $('q').focus(); $('searchPanel').scrollIntoView({ behavior: 'smooth', block: 'start' }); }
$('btnSearch').onclick = () => { $('searchPanel').hidden ? openSearch() : ($('searchPanel').hidden = true); };
$('closeSearch').onclick = () => { $('searchPanel').hidden = true; };
$('target').onchange = () => {
  const was = S.target; S.target = $('target').value;
  if (($('q').value.trim()) && (was === 'commander' || S.target === 'commander')) doSearch(); // il comandante ha una ricerca a parte
};


// ---------- filtri della ricerca
const ADV = { colors: new Set(), rars: new Set() };
const ORDERS = { name: ['name', 'asc'], cmc: ['cmc', 'asc'], rarity: ['rarity', 'desc'], price: ['eur', 'desc'], released: ['released', 'desc'] };
function filterQuery() {
  const parts = [];
  const cols = [...ADV.colors], mode = $('fColMode').value;
  if (cols.length) {
    const real = cols.filter(c => c !== 'C').join('').toLowerCase();
    if (mode === 'any') parts.push('(' + cols.map(c => 'c:' + c.toLowerCase()).join(' or ') + ')');
    else if (mode === 'all') parts.push(real ? 'c:' + real : 'c:c');
    else if (mode === 'exact') parts.push(real ? 'c=' + real : 'c=c');
    else parts.push(real ? 'c<=' + real : 'c=c');
  }
  const mn = $('fMvMin').value.trim(), mx = $('fMvMax').value.trim();
  if (mn !== '' && mx !== '' && mn === mx) parts.push('mv=' + mn);
  else { if (mn !== '') parts.push('mv>=' + mn); if (mx !== '') parts.push('mv<=' + mx); }
  const t = $('fType').value; if (t) parts.push('t:' + t);
  if (ADV.rars.size) parts.push('(' + [...ADV.rars].map(r => 'r:' + r).join(' or ') + ')');
  const set = $('fSet').value.trim().replace(/[^A-Za-z0-9]/g, ''); if (set) parts.push('e:' + set);
  S.textPhrase = '';
  const tx = $('fText').value.trim().replace(/"/g, '');
  if (tx) {
    const ru = rulesQueryEn(tx, true);
    if (ru) { parts.push('(' + ru + ')'); if (!($('fTrans') && $('fTrans').checked)) S.textPhrase = tx; }   // italiano: Scryfall da' le candidate, la frase esatta la controllo io sul testo stampato
    else parts.push('o:"' + tx + '"');                                                                     // inglese: frase esatta cercata da Scryfall
  }
  return parts.join(' ');
}
function updateFilterBadge() {
  const n = (ADV.colors.size ? 1 : 0) + ($('fMvMin').value !== '' || $('fMvMax').value !== '' ? 1 : 0) + ($('fType').value ? 1 : 0) + (ADV.rars.size ? 1 : 0) + ($('fSet').value.trim() ? 1 : 0) + ($('fText').value.trim() ? 1 : 0) + (ownMin() > 0 ? 1 : 0);
  $('filtBadge').textContent = n ? ` (${n} attivi)` : '';
}
let filtTimer = null;
function filtersChanged() { updateFilterBadge(); clearTimeout(filtTimer); filtTimer = setTimeout(() => { if ($('q').value.trim() || filterQuery() || ownMin() > 0) doSearch(); }, 450); }
$('fColors').addEventListener('click', ev => { const ch = ev.target.closest('.chip'); if (!ch) return; const k = ch.dataset.c; ADV.colors.has(k) ? ADV.colors.delete(k) : ADV.colors.add(k); ch.classList.toggle('on'); filtersChanged(); });
$('fRars').addEventListener('click', ev => { const ch = ev.target.closest('.chip'); if (!ch) return; const k = ch.dataset.r; ADV.rars.has(k) ? ADV.rars.delete(k) : ADV.rars.add(k); ch.classList.toggle('on'); filtersChanged(); });
['fColMode', 'fMvMin', 'fMvMax', 'fType', 'fOrder', 'fOwned'].forEach(id => { $(id).onchange = filtersChanged; });
['fSet', 'fText'].forEach(id => { $(id).oninput = filtersChanged; });
$('fReset').onclick = () => {
  ADV.colors.clear(); ADV.rars.clear(); document.querySelectorAll('#fColors .chip, #fRars .chip').forEach(c => c.classList.remove('on'));
  ['fMvMin', 'fMvMax', 'fSet', 'fText'].forEach(id => { $(id).value = ''; }); $('fType').value = ''; $('fColMode').value = 'any'; $('fOwned').value = '0';
  updateFilterBadge(); if ($('q').value.trim()) doSearch(); else { S.results = []; renderResults(); say('searchMsg', ''); }
};

async function doSearch() {
  const d = deck(); if (!d) return;
  const q = $('q').value.trim(); const fq = filterQuery();
  if (!q && !fq && !ownMin()) return say('searchMsg', 'Scrivi un nome o scegli almeno un filtro.');
  const seq = ++S.searchSeq;
  say('searchMsg', 'Cerco\u2026'); $('results').innerHTML = '';
  try {
    const cmdr = $('target').value === 'commander' ? (fmtOf(d).scry === 'brawl' ? 'is:brawler' : 'is:commander') : '';
    const [ord, dir] = ORDERS[$('fOrder').value] || ORDERS.name;
    let res;
    const legalOn = $('onlyLegal').checked, fscry = fmtOf(d).scry;
    if (ownMin() > 0) {
      if (q || fq) {
        res = await searchCards(q, legalOn, fscry, [cmdr, fq].filter(Boolean).join(' '), ord, dir);
        // se Scryfall ha piu' risultati di quelli letti (8 pagine), le carte che possiedi in fondo alla lista non arriverebbero mai: ripartire dai tuoi nomi
        if (res.dbg && res.dbg.some(x => x.cut)) res = await ownedChunks(q, legalOn, fscry, [cmdr, fq].filter(Boolean).join(' '), ord, dir, seq);
      } else res = await ownedChunks(q, legalOn, fscry, cmdr, ord, dir, seq);
      if (!res) return;
    } else res = await searchCards(q, legalOn, fscry, [cmdr, fq].filter(Boolean).join(' '), ord, dir);
    const dbgRows = res.dbg || []; S.phraseInfo = null;
    if (S.textPhrase) {      // la frase intera, come scritta, deve comparire nel testo italiano stampato
      const nq = normTxt(S.textPhrase), cand = res.filter(c => c.text_it);
      const hit = cand.filter(c => normTxt(c.text_it).includes(nq));
      const sugg = [];
      if (!hit.length && cand.length) {      // nessuna carta con la frase intera: propongo le frasi piu' lunghe (anche piu' corte) che esistono davvero
        const w = nq.split(' ').filter(Boolean), seen = new Set(), texts = cand.map(c => normTxt(c.text_it));
        for (let len = w.length - 1; len >= 1 && sugg.length < 5; len--) for (let a = 0; a + len <= w.length && sugg.length < 5; a++) {
          const ph = w.slice(a, a + len).join(' ');
          if (seen.has(ph) || (len === 1 && (RULES_STOP.has(ph) || ph.length < 5))) continue; seen.add(ph);
          const n = texts.filter(t => t.includes(ph)).length; if (n) sugg.push({ ph, n });
        }
      }
      S.phraseInfo = { cand: cand.length, noText: res.length - cand.length, hit: hit.length, sugg, sample: cand[0] ? String(cand[0].text_it).replace(/\s+/g, ' ').slice(0, 140) : '' };
      res = hit;
    }
    if (ownMin() > 0) res = res.filter(c => ownedQty(c) >= ownMin() || Deck.isBasic(c)); // le terre base sono sempre disponibili
    S.noLegal = null;
    if (!res.length && $('onlyLegal').checked && fmtOf(d).scry && !(!q && !fq && ownMin() > 0)) {   // zero risultati con il filtro di formato: provo senza, per dirti se e' quello a escluderle
      let alt = await searchCards(q, false, fmtOf(d).scry, [cmdr, fq].filter(Boolean).join(' '), ord, dir);
      if (S.textPhrase) alt = alt.filter(c => c.text_it && normTxt(c.text_it).includes(normTxt(S.textPhrase)));
      if (alt.length) S.noLegal = { n: alt.length, fmt: fmtOf(d).name, names: alt.slice(0, 6).map(c => nameOf(c)) };
    }
    if (seq !== S.searchSeq) return;
    S.dbg = dbgRows; S.results = res; S.shown = 60;
    say('searchMsg', res.length ? `${res.length} carte trovate${cmdr ? ' (solo possibili comandanti)' : ''}` : (cmdr ? 'Nessun possibile comandante trovato (solo creature leggendarie e simili).' : 'Nessuna carta trovata. Prova con parole diverse o la sintassi di Scryfall.'));
    renderResults(); showSearchDbg();
  } catch (e) { if (seq === S.searchSeq) say('searchMsg', e.message); }
}
$('searchForm').onsubmit = ev => { ev.preventDefault(); doSearch(); };
$('more').onclick = () => { S.shown += 60; renderResults(); };

$('deckSel').onchange = () => goDeck($('deckSel').value);
$('fmtSel').onchange = () => { const d = deck(); if (!d) return; d.format = $('fmtSel').value; const f = fmtOf(d);
  if (!f.commander) d.cards.forEach(e => { if (e.section === 'commander') e.section = Deck.classify(S.cards[e.id] || {}); });
  if (!f.side) d.cards.forEach(e => { if (e.section === 'side') e.section = Deck.classify(S.cards[e.id] || {}); });
  save(); render(); };
document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => { S.view = b.dataset.view; store.set('mtg_view', S.view); render(); });

function newDeck(name, format) {
  const d = Deck.emptyDeck(name, format); S.decks.push(d); S.cur = d.id; save(); window.__fromList = true; location.hash = '#d=' + encodeURIComponent(d.id); render();
}
$('createForm').onsubmit = ev => { ev.preventDefault(); newDeck($('newName').value.trim() || 'Nuovo mazzo', $('newFmt').value); $('newName').value = ''; $('newBox').open = false; };
$('btnRename').onclick = () => { const d = deck(); if (!d) return; const n = prompt('Nuovo nome del mazzo', d.name); if (n && n.trim()) { d.name = n.trim(); save(); render(); } };
document.addEventListener('click', ev => { if (ev.target.closest && ev.target.closest('.dk')) window.__fromList = true; });
$('btnBack').onclick = () => { if (window.__fromList && history.length > 1) history.back(); else location.hash = ''; };
window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });
$('btnDup').onclick = () => { const d = deck(); if (!d) return; const c = JSON.parse(JSON.stringify(d)); c.id = 'd' + Date.now().toString(36); c.name = d.name + ' (copia)'; S.decks.push(c); S.cur = c.id; save(); location.hash = '#d=' + encodeURIComponent(c.id); render(); };
$('btnDel').onclick = () => { const d = deck(); if (!d) return; if (!confirm(`Eliminare il mazzo "${d.name}"?`)) return; S.decks = S.decks.filter(x => x.id !== d.id); S.cur = S.decks.length ? S.decks[0].id : ''; save(); location.hash = ''; render(); toast('Mazzo eliminato'); };
$('btnExport').onclick = () => {
  const d = deck(); if (!d) return; let txt = Deck.exportText(d, S.cards);
  const canShare = !!navigator.share;
  $('mBody').innerHTML = `<div class="minfo" style="flex:1 1 100%"><h3>Esporta &laquo;${esc(d.name)}&raquo;</h3>
    <div class="msg">Lista con i nomi inglesi, nel formato di Arena, Moxfield, Archidekt e simili.</div>
    <textarea id="exTxt" readonly rows="12" style="width:100%;margin-top:8px;font:13px/1.4 ui-monospace,Menlo,Consolas,monospace;padding:8px;border-radius:8px">${esc(txt)}</textarea>
    <div class="row" style="margin-top:8px"><button id="exCopy">Copia</button><button id="exFile" class="secondary">Scarica .txt</button>${canShare ? '<button id="exShare" class="secondary">Condividi</button>' : ''}</div>
    <details style="margin-top:10px"><summary>Come importarla in Arena</summary><div class="msg" style="margin-top:6px">Copia la lista, poi in Arena apri <b>Mazzi</b> e premi <b>Importa</b> (in basso a sinistra): il mazzo compare come &laquo;Imported Deck&raquo;.<br>Questo passaggio &egrave; descritto per la versione per computer; non ho trovato conferma che ci sia anche da telefono. Se da telefono non vedi il pulsante Importa, usa Arena sul computer.<br>Arena accetta solo carte che esistono su Arena: quelle assenti vengono segnalate o ignorate.</div></details></div>`;
  $('modal').hidden = false; document.body.classList.add('noscroll');
  const ta = $('exTxt'); ta.onfocus = () => ta.select();
  // Arena non accetta carte esistenti solo in cartaceo: le riconosco e le tolgo dalla lista.
  // Finche' il controllo non finisce i pulsanti restano spenti, cosi' non si copia una lista incompleta.
  const auto = new Set(); let manual = [], busy = false; // le carte tolte a mano valgono solo per questa esportazione
  const norm1 = x => String(x || '').trim().toLowerCase();
  const recompute = () => {
    const ex = $('exAuto'), skip = new Set(ex && ex.checked ? auto : []);
    (d.cards || []).forEach(e => { const c = S.cards[e.id]; if (c && (manual.indexOf(norm1(c.name)) >= 0 || manual.indexOf(norm1(c.name_it)) >= 0)) skip.add(e.id); });
    txt = Deck.exportText(d, S.cards, skip); const ta2 = $('exTxt'); if (ta2) ta2.value = txt;
    const nm = ids => [...ids].map(id => S.cards[id].name_it || S.cards[id].name), note = $('exNote'), gone = nm(skip), aut = nm(auto);
    if (note) note.innerHTML = (gone.length ? 'Tolte dalla lista: <b>' + gone.map(esc).join(', ') + '</b>. Il mazzo su Arena avr\u00e0 meno carte.' : '') + (!(ex && ex.checked) && aut.length ? (gone.length ? '<br>' : '') + 'Arena non conosce: <b>' + aut.map(esc).join(', ') + '</b>. Per ora sono nella lista: spunta \u00abTogli le carte che non esistono su Arena\u00bb se vuoi toglierle.' : '');
  };
  const applyBtns = () => { const ex = $('exAuto'); ['exCopy', 'exFile', 'exShare'].forEach(id => { const x = $(id); if (x) x.disabled = busy && !!(ex && ex.checked); }); };
  const setBusy = b => { busy = b; applyBtns(); const st = $('exChk'); if (st) st.textContent = b ? 'Controllo quali carte esistono su Arena\u2026' : ''; };
  $('exTxt').insertAdjacentHTML('beforebegin', '<div class="msg" id="exChk"></div><div class="msg" id="exNote" style="color:var(--warn);margin-top:2px"></div>');
  $('exTxt').insertAdjacentHTML('afterend', '<label class="msg" style="display:block;margin-top:6px"><input type="checkbox" id="exAuto"> Togli le carte che non esistono su Arena</label><div class="row" style="margin-top:6px"><input id="exSkipN" type="text" placeholder="Arena rifiuta una carta? Scrivi il nome qui" style="flex:1 1 220px" autocomplete="off"><button id="exSkipB" class="secondary">Togli dalla lista</button></div>');
  $('exSkipB').onclick = () => {
    const n = norm1($('exSkipN').value); if (!n) return;
    if (!(d.cards || []).some(e => { const c = S.cards[e.id]; return c && (norm1(c.name) === n || norm1(c.name_it) === n); })) return toast('Nel mazzo non c\'\u00e8 una carta con questo nome');
    if (manual.indexOf(n) < 0) manual.push(n); $('exSkipN').value = ''; recompute(); toast('Carta tolta');
  };
  $('exCopy').onclick = () => copyText(txt, 'Lista copiata');
  $('exAuto').onchange = () => { recompute(); applyBtns(); };
  setBusy(true); recompute();
  (async () => {
    try {
      const es = (d.cards || []).filter(e => S.cards[e.id]); const key = e => { const c = S.cards[e.id]; return c.sid || 'n:' + String(c.name).toLowerCase(); }; const games = {};
      const idents = [], seen = new Set(); es.forEach(e => { const k = key(e); if (seen.has(k)) return; seen.add(k); idents.push(S.cards[e.id].sid ? { id: S.cards[e.id].sid } : { name: S.cards[e.id].name }); });
      for (let i = 0; i < idents.length; i += 75) { const r = await scry('/cards/collection', { identifiers: idents.slice(i, i + 75) }); (r.data || []).forEach(c => { games[c.id] = c.games || []; games['n:' + String(c.name).toLowerCase()] = c.games || []; }); }
      const miss = es.filter(e => games[key(e)] && games[key(e)].indexOf('arena') < 0);
      for (const e of miss) { const r = await scry('/cards/search?q=' + encodeURIComponent('!"' + S.cards[e.id].name.replace(/"/g, '') + '" game:arena')); if (!(r.data && r.data.length)) auto.add(e.id); }
      recompute();
    } catch (e) { const c = $('exChk'); if (c) c.textContent = 'Non sono riuscito a controllare le carte su Arena (connessione?). Se Arena ne rifiuta qualcuna, toglila qui sotto.'; }
    if ($('exCopy')) { const c = $('exChk'), m = c && c.textContent.indexOf('Non sono') === 0; busy = false; applyBtns(); if (c && !m) c.textContent = ''; }
  })();
  $('exFile').onclick = () => { const C = window.Capacitor; if (C && C.isNativePlatform && C.isNativePlatform() && C.Plugins && C.Plugins.Share) { C.Plugins.Share.share({ title: d.name || 'Mazzo', text: txt, dialogTitle: 'Condividi mazzo' }).catch(() => {}); return; } const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/plain' })); a.download = (d.name || 'mazzo').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_') + '.txt'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
  if ($('exShare')) $('exShare').onclick = () => { navigator.share({ title: d.name, text: txt }).catch(() => {}); };
};
$('btnImport').onclick = () => { $('importBox').hidden = !$('importBox').hidden; };
$('doImport').onclick = () => importList($('importText').value, $('importReplace').checked);

for (const [k, f] of Object.entries(Deck.FORMATS)) $('newFmt').insertAdjacentHTML('beforeend', `<option value="${k}" ${k === 'pioneer' ? 'selected' : ''}>${esc(f.name)}</option>`);
if (!S.cur || !deck()) S.cur = S.decks.length ? S.decks[0].id : '';
render(); addRulesHelp();

document.addEventListener('toggle', ev => { if (ev.target && ev.target.id === 'stPick') S.strat.pickOpen = ev.target.open; if (ev.target && ev.target.id === 'stratDet') { S.strat.open = ev.target.open; store.set('mtg_strat_open', ev.target.open ? '1' : '0'); } }, true);
document.addEventListener('change', ev => {
  if (ev.target.id === 'stType') { S.strat.type = ev.target.value; if (S.strat.sel) stratSearch(); }
  else if (ev.target.id === 'stOwned') { S.strat.onlyOwned = ev.target.checked; if (S.strat.sel) stratSearch(); }
});

// tocco su una frase suggerita: la mette nel campo del testo e rifa' la ricerca
document.addEventListener('click', ev => {
  const a = ev.target.closest && ev.target.closest('a[data-sugg]'); if (!a) return;
  ev.preventDefault(); $('fText').value = a.dataset.sugg; filtersChanged();
});
// cambiando "solo carte legali nel formato" la ricerca si rifa' da sola
$('onlyLegal').addEventListener('change', () => filtersChanged());
