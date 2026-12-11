/* Edicola — app di lettura. Nessuna dipendenza: legge data/news.json prodotto dal motore. */
'use strict';
{
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[’'`´]/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const icon = id => `<svg class="i"><use href="#i-${id}"/></svg>`;
const now = () => Date.now() / 1000;
const safeUrl = u => /^https?:\/\//i.test(u || '') ? u : '#';

/* ------------------------------------------------------------------ dati fissi */
const CATS = {
  cronaca: { n: 'Cronaca', c: '#c62828' }, politica: { n: 'Politica', c: '#2563eb' },
  economia: { n: 'Economia', c: '#059669' }, mondo: { n: 'Mondo', c: '#7c3aed' },
  tecnologia: { n: 'Tecnologia', c: '#0891b2' }, scienza: { n: 'Scienza', c: '#4f46e5' },
  salute: { n: 'Salute', c: '#db2777' }, ambiente: { n: 'Ambiente', c: '#65a30d' },
  sport: { n: 'Sport', c: '#ea580c' }, cultura: { n: 'Cultura', c: '#a16207' },
  spettacoli: { n: 'Spettacoli', c: '#c026d3' }, motori: { n: 'Motori', c: '#64748b' },
  attualita: { n: 'Altre notizie', c: '#8a8a8a' },
};
const CAT_ORDER = ['cronaca', 'politica', 'economia', 'mondo', 'tecnologia', 'scienza', 'salute', 'ambiente', 'sport', 'cultura', 'spettacoli', 'motori', 'attualita'];

const REGIONS = {
  'abruzzo': ['Abruzzo', ["Abruzzo", "L'Aquila", 'Pescara', 'Chieti', 'Teramo']],
  'basilicata': ['Basilicata', ['Basilicata', 'Potenza', 'Matera']],
  'calabria': ['Calabria', ['Calabria', 'Reggio Calabria', 'Catanzaro', 'Cosenza', 'Crotone', 'Vibo Valentia']],
  'campania': ['Campania', ['Campania', 'Napoli', 'Salerno', 'Caserta', 'Avellino', 'Benevento', 'Pompei', 'Ischia', 'Capri']],
  'emilia-romagna': ['Emilia-Romagna', ['Emilia-Romagna', 'Emilia', 'Romagna', 'Bologna', 'Modena', 'Parma', 'Reggio Emilia', 'Ferrara', 'Ravenna', 'Forlì', 'Cesena', 'Rimini', 'Piacenza']],
  'friuli-venezia-giulia': ['Friuli-Venezia Giulia', ['Friuli', 'Trieste', 'Udine', 'Pordenone', 'Gorizia']],
  'lazio': ['Lazio', ['Lazio', 'Roma', 'Frosinone', 'Viterbo', 'Rieti', 'Fiumicino', 'Ostia']],
  'liguria': ['Liguria', ['Liguria', 'Genova', 'Savona', 'La Spezia', 'Imperia']],
  'lombardia': ['Lombardia', ['Lombardia', 'Milano', 'Bergamo', 'Brescia', 'Pavia', 'Cremona', 'Mantova', 'Lodi', 'Varese', 'Como', 'Lecco', 'Sondrio', 'Monza']],
  'marche': ['Marche', ['Marche', 'Ancona', 'Pesaro', 'Urbino', 'Macerata', 'Ascoli Piceno']],
  'molise': ['Molise', ['Molise', 'Campobasso', 'Isernia']],
  'piemonte': ['Piemonte', ['Piemonte', 'Torino', 'Novara', 'Alessandria', 'Asti', 'Cuneo', 'Biella', 'Vercelli', 'Verbania']],
  'puglia': ['Puglia', ['Puglia', 'Bari', 'Lecce', 'Taranto', 'Foggia', 'Brindisi', 'Barletta', 'Andria']],
  'sardegna': ['Sardegna', ['Sardegna', 'Cagliari', 'Sassari', 'Nuoro', 'Oristano', 'Olbia']],
  'sicilia': ['Sicilia', ['Sicilia', 'Palermo', 'Catania', 'Messina', 'Siracusa', 'Trapani', 'Agrigento', 'Ragusa', 'Caltanissetta', 'Enna', 'Lampedusa']],
  'toscana': ['Toscana', ['Toscana', 'Firenze', 'Pisa', 'Livorno', 'Siena', 'Arezzo', 'Lucca', 'Pistoia', 'Grosseto', 'Carrara']],
  'trentino-alto-adige': ['Trentino-Alto Adige', ['Trentino', 'Alto Adige', 'Südtirol', 'Trento', 'Bolzano']],
  'umbria': ['Umbria', ['Umbria', 'Perugia', 'Terni', 'Assisi', 'Spoleto']],
  'valle-d-aosta': ["Valle d'Aosta", ["Valle d'Aosta", 'Aosta']],
  'veneto': ['Veneto', ['Veneto', 'Venezia', 'Verona', 'Padova', 'Vicenza', 'Treviso', 'Rovigo', 'Belluno', 'Mestre']],
};

const PRESETS = [
  { name: 'Intelligenza artificiale', terms: 'intelligenza artificiale, chatgpt, openai, anthropic, gemini, IA generativa, deepfake' },
  { name: 'Serie A', terms: 'serie a, scudetto, juventus, inter, milan, napoli, roma, lazio, atalanta, fiorentina, bologna, torino', cat: 'sport' },
  { name: 'Juventus', terms: 'juventus, juve, bianconeri', cat: 'sport' },
  { name: 'Inter', terms: 'inter, nerazzurri', cat: 'sport' },
  { name: 'Milan', terms: 'milan, rossoneri', cat: 'sport' },
  { name: 'Napoli calcio', terms: 'napoli, partenopei', cat: 'sport' },
  { name: 'Roma calcio', terms: 'roma, giallorossi', cat: 'sport' },
  { name: 'Sinner e il tennis', terms: 'sinner, tennis, atp, musetti, paolini, berrettini' },
  { name: 'Formula 1', terms: 'formula 1, f1, gran premio, leclerc, hamilton, verstappen, ferrari', cat: 'sport' },
  { name: 'MotoGP', terms: 'motogp, bagnaia, marquez, bezzecchi, ducati', cat: 'sport' },
  { name: 'Borsa e mercati', terms: 'borsa, piazza affari, ftse mib, spread, btp, wall street, bce' },
  { name: 'Lavoro e pensioni', terms: 'pensioni, pensione, inps, stipendi, salari, sciopero, lavoratori, contratto nazionale' },
  { name: 'Tasse e bonus', terms: 'tasse, fisco, irpef, bonus, agenzia delle entrate, isee, 730, cartelle' },
  { name: 'Casa e mutui', terms: 'mutui, mutuo, affitti, affitto, immobiliare, bonus casa, condominio' },
  { name: 'Ucraina e Russia', terms: 'ucraina, kiev, zelensky, russia, putin, cremlino, donbass' },
  { name: 'Medio Oriente', terms: 'israele, gaza, hamas, cisgiordania, libano, iran, netanyahu, hezbollah' },
  { name: 'Stati Uniti', terms: 'stati uniti, usa, trump, casa bianca, washington, congresso americano' },
  { name: 'Unione europea', terms: 'ue, unione europea, bruxelles, commissione europea, parlamento europeo, von der leyen' },
  { name: 'Clima', terms: 'clima, cambiamento climatico, riscaldamento globale, emissioni, siccita, ghiacciai, cop' },
  { name: 'Meteo e maltempo', terms: 'meteo, maltempo, allerta, neve, pioggia, temporali, ondata di calore, previsioni' },
  { name: 'Spazio', terms: 'spazio, nasa, esa, astronauti, marte, luna, razzo, spacex, satellite, telescopio' },
  { name: 'Smartphone e app', terms: 'smartphone, iphone, android, samsung, xiaomi, whatsapp, app' },
  { name: 'Videogiochi', terms: 'videogiochi, videogioco, playstation, xbox, nintendo, steam, gaming' },
  { name: 'Cinema e serie TV', terms: 'film, cinema, serie tv, netflix, prime video, disney, box office' },
  { name: 'Musica', terms: 'musica, concerto, album, sanremo, cantante, rapper, tour' },
  { name: 'Libri', terms: 'libro, libri, romanzo, scrittore, scrittrice, premio strega, salone del libro' },
  { name: 'Salute e medicina', terms: 'tumore, tumori, cancro, vaccino, vaccini, farmaco, alzheimer, diabete, ospedale' },
  { name: 'Scuola e università', terms: 'scuola, scuole, studenti, insegnanti, docenti, maturita, universita, valditara' },
  { name: 'Trasporti', terms: 'treni, trenitalia, italo, voli, aerei, autostrade, sciopero dei trasporti, ponte sullo stretto' },
  { name: 'Mafie', terms: 'mafia, camorra, ndrangheta, clan, boss, antimafia' },
  { name: 'Papa e Vaticano', terms: 'papa, vaticano, pontefice, santa sede, leone xiv' },
  { name: 'Auto elettriche', terms: 'auto elettrica, auto elettriche, colonnine, ricarica, tesla, byd' },
];

/* ------------------------------------------------------------------ memoria locale */
const store = {
  get(k, d) { try { const v = localStorage.getItem('edicola:' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('edicola:' + k, JSON.stringify(v)); } catch (e) { /* spazio pieno o vietato */ } },
};
const DEFAULTS = {
  follow: ['cronaca', 'politica', 'economia', 'mondo'], topics: [], region: '', regionInFeed: true, muted: [],
  theme: 'auto', size: 'm', images: true, hideRead: false, win: 24, sort: 'recent', group: true,
  openDirect: false, auto: true, onboarded: false, order: [], perBlock: 5,
};
let S = Object.assign({}, DEFAULTS, store.get('settings', {}));
let saved = store.get('saved', {});
let read = store.get('read', {});
let seen = store.get('seen', {});
let recent = store.get('recent', []);
const saveS = () => store.set('settings', S);
let readTimer = 0;
const saveRead = () => { clearTimeout(readTimer); readTimer = setTimeout(() => store.set('read', read), 400); };

/* ------------------------------------------------------------------ stato */
let D = null;
let byId = new Map(), clusters = new Map(), muted = new Set(S.muted);
let pending = null, offline = false, loading = false, lastLoad = 0;
let rendered = '', listState = null, observer = null, kIndex = -1;
let readerReturn = null, searchReturn = null, routedOnce = false;
let installEvt = null, topicCache = new Map();

/* ------------------------------------------------------------------ tempo */
const fTime = new Intl.DateTimeFormat('it-IT', { hour: '2-digit', minute: '2-digit' });
const fDay = new Intl.DateTimeFormat('it-IT', { weekday: 'short', day: 'numeric', month: 'short' });
const fFull = new Intl.DateTimeFormat('it-IT', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const fToday = new Intl.DateTimeFormat('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
const fTodayShort = new Intl.DateTimeFormat('it-IT', { weekday: 'short', day: 'numeric', month: 'long' });
const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
function rel(ts) {
  const s = now() - ts;
  if (s < 60) return 'adesso';
  if (s < 3600) return Math.floor(s / 60) + ' min fa';
  const d = new Date(ts * 1000), t = new Date();
  if (s < 6 * 3600 || sameDay(d, t)) return Math.floor(s / 3600) + ' h fa';
  const y = new Date(t); y.setDate(t.getDate() - 1);
  if (sameDay(d, y)) return 'ieri, ' + fTime.format(d);
  return fDay.format(d) + ', ' + fTime.format(d);
}
const ago = ts => { const r = rel(ts); return r === 'adesso' ? 'adesso' : r; };

/* ------------------------------------------------------------------ filtri */
const srcName = id => (D && D.sources[id] && D.sources[id].n) || (id || '').replace(/^gn-/, '');
const nameOf = it => (D && D.sources[it.src] && D.sources[it.src].n) || it.sn || String(it.src || '').replace(/^gn-/, '');
/* Parole di un argomento, separate da virgole.
   - "frase tra virgolette": frase esatta
   - piu parole senza virgolette (calcio catania): tutte presenti, in qualsiasi ordine
   - parole lunghe trovano anche le varianti (mistero -> misteri, misterioso)
   - parola* : tutte le parole che iniziano cosi */
function parseTerms(str) {
  return String(str || '').split(',').map(x => x.trim()).filter(Boolean).map(x => {
    const quoted = /^".*"$/.test(x);
    const pre = x.endsWith('*');
    const n = norm(x.replace(/\*+$/, ''));
    if (!n) return null;
    const words = n.split(' ');
    if (quoted || (words.length > 1 && words.some(w => w.length < 3 || /^\d+$/.test(w)))) return { phrase: n, pre };
    return { words: words.map((w, i) => ({ w, pre: pre && i === words.length - 1 })) };
  }).filter(Boolean);
}
const wordHit = (txt, w, pre) => {
  if (pre) return txt.includes(' ' + w);
  if (w.length >= 6 && /[aeiou]$/.test(w)) return txt.includes(' ' + w.slice(0, -1));
  return txt.includes(' ' + w + ' ');
};
const hit = (txt, t) => t.phrase ? (t.pre ? txt.includes(' ' + t.phrase) : txt.includes(' ' + t.phrase + ' '))
  : t.words.every(x => wordHit(txt, x.w, x.pre));
function topicFn(tp) {
  const key = tp.id + '|' + tp.terms + '|' + tp.exclude + '|' + tp.cat;
  if (topicCache.has(key)) return topicCache.get(key);
  const inc = parseTerms(tp.terms), exc = parseTerms(tp.exclude);
  const fn = it => (!tp.cat || it.c === tp.cat || it.c === 'attualita') && inc.some(t => hit(it._n, t)) && !exc.some(t => hit(it._n, t));
  topicCache.set(key, fn);
  return fn;
}
function regionFn(code) {
  const R = REGIONS[code];
  if (!R) return () => false;
  const re = new RegExp('(^|[^\\p{L}])(' + R[1].map(reEsc).join('|') + ')(?![\\p{L}])', 'u');
  return it => it.r === code || (it.c !== 'sport' && re.test(it.t + ' ' + (it.s || '')));
}
// le notizie solo locali (dalle redazioni regionali) stanno nella sezione della regione, non in quelle nazionali
const national = it => !it.lo || it.r === S.region;
function perTeFn() {
  const f = new Set(S.follow);
  const tops = S.topics.filter(t => t.inFeed !== false).map(topicFn);
  const reg = S.region && S.regionInFeed ? regionFn(S.region) : null;
  return it => (f.has(it.c) && national(it)) || tops.some(fn => fn(it)) || (reg ? reg(it) : false);
}
/* l'ordine delle sezioni scelto da chi legge: regione ('r'), argomenti ('t-id'), categorie seguite ('c-cat') */
function orderKeys() {
  const valid = [];
  if (S.region && REGIONS[S.region]) valid.push('r');
  for (const t of S.topics) valid.push('t-' + t.id);
  for (const c of CAT_ORDER) if (S.follow.includes(c)) valid.push('c-' + c);
  const ok = new Set(valid);
  const out = (Array.isArray(S.order) ? S.order : []).filter((k, i, a) => ok.has(k) && a.indexOf(k) === i);
  for (const k of valid) if (!out.includes(k)) out.push(k);
  return out;
}
function prefInfo(k) {
  if (k === 'r') return { k, view: 'regione', n: REGIONS[S.region][0], i: 'pin', fn: regionFn(S.region) };
  if (k.startsWith('t-')) {
    const tp = S.topics.find(t => 't-' + t.id === k);
    return { k, view: k, n: tp.name, i: 'hash', fn: topicFn(tp), tp };
  }
  const c = k.slice(2);
  return { k, view: k, n: CATS[c].n, dot: CATS[c].c, fn: it => it.c === c && national(it) };
}
const prefMark = p => p.dot ? `<span class="dot" style="--c:${p.dot}"></span>` : icon(p.i);
function moveKey(k, delta) {
  const o = orderKeys(), i = o.indexOf(k), j = i + delta;
  if (i < 0 || j < 0 || j >= o.length) return false;
  [o[i], o[j]] = [o[j], o[i]];
  S.order = o; saveS();
  return true;
}
function matchedTopic(it) {
  for (const tp of S.topics) if (topicFn(tp)(it)) return tp.name;
  return '';
}
function clusterItems(k) {
  const bySrc = new Map();
  for (const it of clusters.get(k) || []) {
    if (muted.has(it.src)) continue;
    const cur = bySrc.get(it.src);
    if (!cur || (cur.u.includes('news.google.com') && !it.u.includes('news.google.com'))) bySrc.set(it.src, it);
  }
  return [...bySrc.values()].sort((a, b) => a.d - b.d);
}
function entries(filter, o = {}) {
  const win = o.win ?? S.win, hideRead = o.hideRead ?? S.hideRead, group = o.group ?? S.group;
  const min = now() - win * 3600, out = [], ks = new Set();
  for (const it of D.items) {
    if (it.d < min) break;
    if (muted.has(it.src) || !filter(it) || (hideRead && read[it.id])) continue;
    if (group) { if (ks.has(it.k)) continue; ks.add(it.k); }
    out.push({ it, n: group ? clusterItems(it.k).length : 1 });
  }
  if ((o.sort ?? S.sort) === 'most') out.sort((a, b) => (b.n - a.n) || (b.it.d - a.it.d));
  return out;
}
function frontGroups(limit = 40) {
  const t = now(), min = t - 18 * 3600, G = new Map();
  for (const it of D.items) {
    if (it.d < min) break;
    if (muted.has(it.src) || it.lo) continue;
    let g = G.get(it.k);
    if (!g) G.set(it.k, g = { k: it.k, items: [], srcs: new Set(), last: 0 });
    g.items.push(it); g.srcs.add(it.src); g.last = Math.max(g.last, it.d);
  }
  const arr = [...G.values()];
  for (const g of arr) {
    g.n = g.srcs.size;
    g.score = Math.pow(g.n, 1.25) * Math.exp(-((t - g.last) / 3600) / 10);
    g.it = g.items.reduce((best, it) => (repScore(it) > repScore(best) ? it : best), g.items[0]);
  }
  arr.sort((a, b) => b.score - a.score);
  return arr.slice(0, limit);
}
const repScore = it => (it.img ? 3 : 0) + (it.s ? 2 : 0) + (it.u.includes('news.google.com') ? 0 : 1);

/* ------------------------------------------------------------------ evidenziazione ricerca */
function hlRe(terms) {
  if (!terms || !terms.length) return null;
  const cls = { a: '[aàáâä]', e: '[eèéêë]', i: '[iìíîï]', o: '[oòóôö]', u: '[uùúûü]', c: '[cç]', n: '[nñ]' };
  const parts = terms.map(t => t.split('').map(ch => ch === ' ' ? "[\\s'’\\-]+" : (cls[ch] || reEsc(ch))).join(''));
  return new RegExp('(' + parts.join('|') + ')', 'gi');
}
function hl(text, re) {
  if (!re) return esc(text);
  let out = '', last = 0;
  String(text).replace(re, (m, _g, idx) => { out += esc(text.slice(last, idx)) + '<mark>' + esc(m) + '</mark>'; last = idx + m.length; return m; });
  return out + esc(text.slice(last));
}

/* ------------------------------------------------------------------ schede */
function cardHTML(e, o = {}) {
  const it = e.it, cat = CATS[it.c] || CATS.attualita, others = (e.n || 1) - 1;
  const img = S.images && it.img ? `<img class="thumb" src="${esc(it.img)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : '';
  const tag = o.tags ? matchedTopic(it) : '';
  const link = S.openDirect
    ? `<a class="direct" href="${esc(safeUrl(it.u))}" target="_blank" rel="noopener noreferrer" data-id="${esc(it.id)}">`
    : `<a href="#leggi-${esc(it.id)}">`;
  return `<article class="card${read[it.id] ? ' read' : ''}" data-id="${esc(it.id)}">
<div class="c-body"><div class="meta"><span class="dot" style="--c:${cat.c}"></span><span class="src">${esc(nameOf(it))}</span><span aria-hidden="true">·</span><time datetime="${new Date(it.d * 1000).toISOString()}">${rel(it.d)}</time>${tag ? `<span class="tagc">${esc(tag)}</span>` : ''}</div>
<h3 class="ttl">${link}${hl(it.t, o.re)}</a></h3>${it.s ? `<p class="sum">${hl(it.s, o.re)}</p>` : ''}</div>${img}
<div class="foot">${others > 0 ? `<button class="more" data-act="open" data-id="${esc(it.id)}">+${others} ${others === 1 ? 'fonte' : 'fonti'}</button>` : ''}<span>${cat.n}</span><span class="sp"></span>${saveBtn(it.id, 'act')}<button class="act" data-act="share" data-id="${esc(it.id)}" aria-label="Condividi">${icon('share')}</button></div>
</article>`;
}
const saveBtn = (id, cls) => `<button class="${cls}${saved[id] ? ' on' : ''}" data-act="save" data-id="${esc(id)}" aria-pressed="${saved[id] ? 'true' : 'false'}" aria-label="${saved[id] ? 'Rimuovi dai salvati' : 'Salva per dopo'}">${icon('bookmark')}</button>`;
function leadHTML(g) {
  const it = g.it, cat = CATS[it.c] || CATS.attualita;
  const others = clusterItems(g.k).filter(x => x.src !== it.src).map(x => srcName(x.src));
  const link = S.openDirect ? `<a class="direct" href="${esc(safeUrl(it.u))}" target="_blank" rel="noopener noreferrer" data-id="${esc(it.id)}">` : `<a href="#leggi-${esc(it.id)}">`;
  return `<article class="lead${read[it.id] ? ' read' : ''}" data-id="${esc(it.id)}">
${S.images && it.img ? `<img class="hero" src="${esc(it.img)}" alt="" decoding="async" referrerpolicy="no-referrer">` : ''}
<div class="meta"><span class="dot" style="--c:${cat.c}"></span><span class="src">${esc(nameOf(it))}</span><span aria-hidden="true">·</span><span>${cat.n}</span><span aria-hidden="true">·</span><time>${rel(it.d)}</time></div>
<h2 class="ttl">${link}${esc(it.t)}</a></h2>${it.s ? `<p class="sum">${esc(it.s)}</p>` : ''}
${others.length ? `<p class="also">Ne parlano anche <b>${others.slice(0, 4).map(esc).join(', ')}</b>${others.length > 4 ? ` e altre ${others.length - 4}` : ''}</p>` : ''}
<div class="foot">${others.length ? `<button class="more" data-act="open" data-id="${esc(it.id)}">Confronta ${others.length + 1} fonti</button>` : ''}<span class="sp"></span>${saveBtn(it.id, 'act')}<button class="act" data-act="share" data-id="${esc(it.id)}" aria-label="Condividi">${icon('share')}</button></div></article>`;
}

/* ------------------------------------------------------------------ navigazione */
const view = $('#view'), tabsEl = $('#tabs'), toolbar = $('#toolbar');
function tabsList() {
  const t = [{ k: 'per-te', n: 'Per te', i: 'star', fixed: 1 }, { k: 'mia', n: 'La mia edicola', i: 'grid', fixed: 1 },
    { k: 'prima', n: 'Prima pagina', i: 'front', fixed: 1 }, { k: 'ultime', n: 'Ultime', i: 'clock', fixed: 1 }];
  for (const k of orderKeys()) {
    const p = prefInfo(k);
    t.push({ k: p.view, n: p.n, i: p.i, dot: p.dot, mine: 1, badge: p.tp ? unseen(p.view, p.tp) : 0 });
  }
  for (const c of CAT_ORDER) if (!S.follow.includes(c)) t.push({ k: 'c-' + c, n: CATS[c].n, dot: CATS[c].c });
  return t;
}
function unseen(k, tp) {
  if (!D) return 0;
  if (!seen[k]) { seen[k] = D.updated; store.set('seen', seen); return 0; }
  const fn = topicFn(tp); let n = 0;
  for (const it of D.items) { if (it.d <= seen[k]) break; if (!muted.has(it.src) && fn(it)) n++; }
  return n;
}
function renderNav(key) {
  const list = tabsList();
  const badge = n => n ? `<span class="badge">${n > 99 ? '99+' : n}</span>` : '';
  tabsEl.innerHTML = list.map(t => `<a class="tab" href="#${esc(t.k)}"${t.k === key ? ' aria-current="page"' : ''}>${t.dot ? `<span class="dot" style="--c:${t.dot}"></span>` : ''}${esc(t.n)}${badge(t.badge)}</a>`).join('');
  const cur = tabsEl.querySelector('[aria-current]');
  if (cur) tabsEl.scrollTo({ left: cur.offsetLeft - tabsEl.clientWidth / 2 + cur.clientWidth / 2, behavior: 'smooth' });
  const page = ['argomenti', 'impostazioni', 'salvati'].includes(key) ? key : 'news';
  tabsEl.hidden = page !== 'news';
  $$('#bottom a').forEach(a => { if (a.dataset.nav === page) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  const link = (k, n, ic, b) => `<a href="#${esc(k)}"${k === key ? ' aria-current="page"' : ''}>${ic}${esc(n)}${badge(b)}</a>`;
  const mark = t => t.dot ? `<span class="dot" style="--c:${t.dot};margin:0 7px"></span>` : icon(t.i);
  let h = list.filter(t => t.fixed).map(t => link(t.k, t.n, icon(t.i))).join('');
  const mine = list.filter(t => t.mine), rest = list.filter(t => !t.fixed && !t.mine);
  if (mine.length) h += '<h4>Le tue sezioni</h4>' + mine.map(t => link(t.k, t.n, mark(t), t.badge)).join('');
  if (rest.length) h += `<h4>${mine.length ? 'Altre categorie' : 'Categorie'}</h4>` + rest.map(t => link(t.k, t.n, mark(t))).join('');
  h += '<h4>La tua edicola</h4>' + link('salvati', 'Salvati', icon('bookmark')) + link('argomenti', 'Argomenti e fonti', icon('tag')) + link('impostazioni', 'Impostazioni', icon('gear'));
  $('#snav').innerHTML = h;
}
function currentKey() {
  let h = decodeURIComponent(location.hash.slice(1));
  if (!h || h.startsWith('leggi-') || h === 'cerca') h = '';
  return h || 'per-te';
}

function route() {
  const h = decodeURIComponent(location.hash.slice(1));
  if (h.startsWith('leggi-')) {
    if ($('#reader').hidden) readerReturn = routedOnce ? 'back' : null;
    if (rendered === '' && !routedOnce) renderView(currentKeyFromStack());
    openReader(h.slice(6));
    routedOnce = true;
    return;
  }
  closeReader();
  if (h === 'cerca') {
    if ($('#search').hidden) searchReturn = routedOnce ? 'back' : null;
    if (!rendered) renderView('per-te');
    openSearch();
    routedOnce = true;
    return;
  }
  closeSearch();
  routedOnce = true;
  const key = currentKey();
  if (key !== rendered) { renderView(key); window.scrollTo(0, 0); }
}
let lastViewKey = 'per-te';
const currentKeyFromStack = () => lastViewKey;

/* ------------------------------------------------------------------ viste */
const gnUrl = tp => 'https://news.google.com/search?hl=it&gl=IT&ceid=IT:it&q=' + encodeURIComponent(parseTerms(tp.terms).map(t => t.phrase ? '"' + t.phrase + '"' : t.words.map(x => x.w).join(' ')).join(' OR '));
function viewInfo(key) {
  if (key === 'per-te') return { title: 'Per te', filter: perTeFn(), list: true, tags: true };
  if (key === 'prima') return { title: 'Prima pagina', front: true };
  if (key === 'mia') return { title: 'La mia edicola', mine: true };
  if (key === 'ultime') return { title: 'Ultime notizie', filter: national, list: true };
  if (key === 'regione') return { title: S.region ? REGIONS[S.region][0] : 'La tua regione', filter: regionFn(S.region), list: !!S.region, region: true };
  if (key.startsWith('c-') && CATS[key.slice(2)]) { const c = key.slice(2); return { title: CATS[c].n, filter: it => it.c === c && national(it), list: true }; }
  if (key.startsWith('t-')) {
    const tp = S.topics.find(t => 't-' + t.id === key);
    if (tp) return { title: tp.name, filter: topicFn(tp), list: true, topic: tp };
  }
  if (key === 'salvati') return { title: 'Salvati', page: pageSaved };
  if (key === 'argomenti') return { title: 'Argomenti e fonti', page: pageTopics };
  if (key === 'impostazioni') return { title: 'Impostazioni', page: pageSettings };
  return { title: 'Per te', filter: perTeFn(), list: true, tags: true, fallback: true };
}

function renderView(key) {
  if (key.startsWith('t-') && D) { seen[key] = now(); store.set('seen', seen); }
  lastViewKey = key;
  rendered = key;
  kIndex = -1;
  renderNav(key);
  const V = viewInfo(key);
  document.title = V.title + ' · Edicola';
  if (observer) { observer.disconnect(); observer = null; }
  if (V.page) { toolbar.hidden = true; V.page(); return; }
  if (!D) { toolbar.hidden = true; if (!view.querySelector('.sk')) view.innerHTML = skeleton(); return; }
  if (V.front) { toolbar.hidden = true; renderFront(); return; }
  if (V.mine) { renderMine(); return; }
  if (V.region && !S.region) { toolbar.hidden = true; view.innerHTML = regionPicker(); return; }
  renderToolbar(key);
  const list = entries(V.filter);
  toolbar.querySelector('.count').textContent = list.length === 1 ? '1 notizia' : list.length + ' notizie';
  let head = '';
  if (key === 'ultime') head = trendInline();
  if (V.topic) head = `<div class="banner">${icon('hash')}<span>Parole: ${esc(V.topic.terms)}${V.topic.exclude ? ` — esclude: ${esc(V.topic.exclude)}` : ''}${V.topic.cat ? ` — solo ${esc(CATS[V.topic.cat].n)}` : ''}</span><span class="sp" style="flex:1"></span><a class="btn sm ghost" href="${gnUrl(V.topic)}" target="_blank" rel="noopener noreferrer">Google News</a><button class="btn sm ghost" data-act="edit-topic" data-tid="${esc(V.topic.id)}">Modifica</button></div>`;
  if (!list.length) { view.innerHTML = head + emptyFor(key, V); return; }
  view.innerHTML = head + '<div class="list" id="list"></div><div class="sentinel" id="sent"></div>';
  listState = { list, shown: 0, tags: V.tags };
  more();
}
function more() {
  const L = $('#list');
  if (!L || !listState) return;
  const chunk = listState.list.slice(listState.shown, listState.shown + 30);
  L.insertAdjacentHTML('beforeend', chunk.map(e => cardHTML(e, { tags: listState.tags })).join(''));
  listState.shown += chunk.length;
  const sent = $('#sent');
  if (listState.shown >= listState.list.length) { if (observer) observer.disconnect(); if (sent) sent.remove(); return; }
  if (!observer && 'IntersectionObserver' in window) {
    observer = new IntersectionObserver(es => { if (es.some(x => x.isIntersecting)) more(); }, { rootMargin: '1200px 0px' });
    observer.observe(sent);
  } else if (!('IntersectionObserver' in window) && !$('.loadmore')) {
    sent.insertAdjacentHTML('afterend', '<button class="loadmore" data-act="more">Mostra altre notizie</button>');
  }
}
function renderToolbar(key) {
  toolbar.hidden = false;
  const w = S.win <= 6 ? 6 : S.win <= 24 ? 24 : 72;
  toolbar.innerHTML = `<div class="seg" role="group" aria-label="Periodo">${[[6, '6 ore'], [24, '24 ore'], [72, '3 giorni']].map(([v, n]) => `<button data-act="win" data-v="${v}" aria-pressed="${w === v}">${n}</button>`).join('')}</div>
<div class="seg" role="group" aria-label="Ordine">${[['recent', 'Più recenti'], ['most', 'Più riprese']].map(([v, n]) => `<button data-act="sort" data-v="${v}" aria-pressed="${S.sort === v}">${n}</button>`).join('')}</div>
<label class="toggle"><input type="checkbox" data-set="hideRead"${S.hideRead ? ' checked' : ''}>Nascondi già letti</label><span class="sp"></span><span class="count"></span>`;
}
function emptyFor(key, V) {
  if (key === 'per-te' && !S.follow.length && !S.topics.length && !S.region)
    return `<div class="empty"><h2>Scegli cosa leggere</h2><p>«Per te» mette insieme le categorie e gli argomenti che segui.</p><a class="btn primary" href="#argomenti">Scegli gli argomenti</a></div>`;
  const wider = S.win < 72 ? `<button class="btn primary" data-act="win" data-v="72">Mostra gli ultimi 3 giorni</button>` : '';
  const unread = S.hideRead ? `<button class="btn" data-act="show-read">Mostra anche i già letti</button>` : '';
  const what = V.topic ? `su «${esc(V.topic.name)}»` : 'qui';
  return `<div class="empty"><h2>Nessuna notizia ${what}</h2><p>${S.win < 72 ? `Nelle ultime ${S.win} ore non c'è niente di nuovo.` : 'Negli ultimi 3 giorni non è uscito niente.'}${V.topic ? ' Prova ad aggiungere altre parole all\'argomento.' : ''}</p><div class="btns" style="justify-content:center">${wider}${unread}${V.topic ? `<button class="btn" data-act="edit-topic" data-tid="${esc(V.topic.id)}">Modifica argomento</button><a class="btn" href="${gnUrl(V.topic)}" target="_blank" rel="noopener noreferrer">Cerca su Google News</a>` : ''}</div></div>`;
}
const skeleton = () => '<div class="sk"><i></i><i></i><i></i></div>'.repeat(4);
function regionPicker() {
  return `<div class="empty"><h2>Qual è la tua regione?</h2><p>Mostriamo le notizie locali dalle redazioni regionali e gli articoli che parlano delle sue città.</p>
<label class="field" style="text-align:left"><span>Regione</span><select data-set="region">${regionOptions()}</select></label></div>`;
}
const regionOptions = () => '<option value="">Nessuna</option>' + Object.entries(REGIONS).map(([k, [n]]) => `<option value="${k}"${S.region === k ? ' selected' : ''}>${esc(n)}</option>`).join('');

function trendInline() {
  if (!D || !D.trending || !D.trending.length) return '';
  return `<div class="trend-inline"><h3>Di cosa si parla</h3><div class="chips">${D.trending.slice(0, 12).map(t => `<button class="chip" data-act="trend" data-q="${esc(t.t)}">${esc(t.t)} <small>${t.n}</small></button>`).join('')}</div></div>`;
}
function renderFront() {
  const groups = frontGroups(42);
  if (!groups.length) { view.innerHTML = `<div class="empty"><h2>Ancora nessuna notizia</h2><p>Il primo aggiornamento arriva tra pochi minuti.</p></div>`; return; }
  let li = groups.slice(0, 3).findIndex(g => g.it.img);
  if (li > 0) groups.unshift(groups.splice(li, 1)[0]);
  const lead = groups[0], second = groups.slice(1, 5), rest = groups.slice(5);
  view.innerHTML = `${trendInline()}${leadHTML(lead)}
<div class="second">${second.map(g => cardHTML({ it: g.it, n: g.n })).join('')}</div>
<h2 class="section-h">Altre notizie del giorno</h2><div class="list">${rest.map(g => cardHTML({ it: g.it, n: g.n })).join('')}</div>
<p class="small" style="margin:18px 0">La prima pagina mette in alto le notizie riprese da più testate nelle ultime ore.</p>`;
}

/* ------------------------------------------------------------------ la mia edicola: notizie raggruppate per preferenza */
function renderMine() {
  const keys = orderKeys();
  if (!keys.length) {
    toolbar.hidden = true;
    view.innerHTML = `<div class="empty"><h2>La tua edicola è vuota</h2><p>Qui trovi le notizie divise per gli argomenti, le categorie e la regione che segui, nell'ordine che preferisci.</p><a class="btn primary" href="#argomenti">Scegli gli argomenti</a></div>`;
    return;
  }
  toolbar.hidden = false;
  const w = S.win <= 6 ? 6 : S.win <= 24 ? 24 : 72;
  toolbar.innerHTML = `<div class="seg" role="group" aria-label="Periodo">${[[6, '6 ore'], [24, '24 ore'], [72, '3 giorni']].map(([v, n]) => `<button data-act="win" data-v="${v}" aria-pressed="${w === v}">${n}</button>`).join('')}</div>
<div class="seg" role="group" aria-label="Notizie per sezione"><span class="seg-l">Per sezione</span>${[3, 5, 8].map(v => `<button data-act="per-block" data-v="${v}" aria-pressed="${(S.perBlock || 5) === v}">${v}</button>`).join('')}</div>
<label class="toggle"><input type="checkbox" data-set="hideRead"${S.hideRead ? ' checked' : ''}>Nascondi già letti</label>`;
  const per = S.perBlock || 5;
  const used = new Set();
  const blocks = keys.map(k => {
    const p = prefInfo(k);
    const all = entries(p.fn, { sort: 'recent' });
    const shown = [];
    for (const e of all) { if (shown.length >= per) break; if (!used.has(e.it.k)) { shown.push(e); used.add(e.it.k); } }
    return { p, total: all.length, shown };
  });
  const id = k => 'blk-' + k.replace(/[^a-z0-9-]/gi, '');
  view.innerHTML = `<div class="jump" role="navigation" aria-label="Vai alla sezione">${blocks.map(b => `<button class="chip" data-act="jump" data-target="${id(b.p.k)}">${prefMark(b.p)}${esc(b.p.n)} <small>${b.total}</small></button>`).join('')}<a class="chip" href="#argomenti">${icon('gear')}Ordina</a></div>
${blocks.map(b => `<section class="blk" id="${id(b.p.k)}">
<header class="blk-h"><a class="blk-n" href="#${esc(b.p.view)}">${prefMark(b.p)}${esc(b.p.n)}</a><span class="blk-c">${b.total === 1 ? '1 notizia' : b.total + ' notizie'}</span><span class="sp"></span>
<button class="act" data-act="mv-block" data-k="${esc(b.p.k)}" data-d="-1" aria-label="Sposta ${esc(b.p.n)} più su"${keys[0] === b.p.k ? ' disabled' : ''}>${icon('up')}</button><button class="act" data-act="mv-block" data-k="${esc(b.p.k)}" data-d="1" aria-label="Sposta ${esc(b.p.n)} più giù"${keys[keys.length - 1] === b.p.k ? ' disabled' : ''}>${icon('down')}</button></header>
${b.shown.length ? `<div class="list">${b.shown.map(e => cardHTML(e)).join('')}</div>` : `<p class="small blk-empty">${b.total ? 'Le notizie di questa sezione sono già nelle sezioni più in alto.' : `Niente di nuovo ${S.win < 72 ? `nelle ultime ${S.win} ore` : 'negli ultimi 3 giorni'}.`}</p>`}
${b.total > b.shown.length ? `<a class="blk-all" href="#${esc(b.p.view)}">Tutte le notizie di ${esc(b.p.n)} ›</a>` : ''}
</section>`).join('')}
<p class="small" style="margin:22px 0">Ogni notizia compare una volta sola, nella prima sezione in cui rientra. Cambia l'ordine con le frecce o da «Argomenti».</p>`;
}

/* ------------------------------------------------------------------ colonna destra */
function renderRail() {
  const rail = $('#rail');
  if (!D) { rail.innerHTML = ''; return; }
  const top = frontGroups(7);
  const nSrc = Object.keys(D.sources).length;
  rail.innerHTML = `${D.trending && D.trending.length ? `<div class="box"><h3>Di cosa si parla</h3><div class="chips">${D.trending.slice(0, 14).map(t => `<button class="chip" data-act="trend" data-q="${esc(t.t)}">${esc(t.t)} <small>${t.n}</small></button>`).join('')}</div></div>` : ''}
<div class="box"><h3>Le più riprese</h3><ol class="top5">${top.map(g => `<li><a href="#leggi-${esc(g.it.id)}">${esc(g.it.t)}<span>${g.n} ${g.n === 1 ? 'fonte' : 'fonti'} · ${rel(g.last)}</span></a></li>`).join('')}</ol></div>
<p class="small">${D.items.length.toLocaleString('it-IT')} articoli da ${nSrc} testate negli ultimi 3 giorni.</p>`;
}

/* ------------------------------------------------------------------ lettore */
const reader = $('#reader');
function findItem(id) { return byId.get(id) || (saved[id] && saved[id].item) || null; }
function openReader(id) {
  const it = findItem(id);
  if (!it) {
    if (!D) { reader.hidden = false; reader.innerHTML = `<div class="pane"><div class="sbar"><button class="ib" data-act="close" aria-label="Chiudi">${icon('back')}</button></div><div class="reader">${skeleton()}</div></div>`; return; }
    toast('Questo articolo non è più in archivio');
    location.replace('#' + lastViewKey);
    return;
  }
  markRead(id);
  const cat = CATS[it.c] || CATS.attualita;
  const others = D ? clusterItems(it.k).filter(x => x.id !== it.id && x.src !== it.src) : [];
  const more = D ? D.items.filter(x => x.c === it.c && x.k !== it.k && !muted.has(x.src) && national(x)).slice(0, 6) : [];
  const relList = arr => `<ul class="rel">${arr.map(o => `<li><a href="#leggi-${esc(o.id)}" data-replace><b>${esc(o.t)}</b><span>${esc(srcName(o.src))} · ${rel(o.d)}</span></a></li>`).join('')}</ul>`;
  const name = nameOf(it);
  reader.innerHTML = `<div class="pane">
<div class="sbar"><button class="ib" data-act="close" aria-label="Chiudi">${icon('back')}</button><span class="sp"></span>${saveBtn(it.id, 'ib')}<button class="ib" data-act="share" data-id="${esc(it.id)}" aria-label="Condividi">${icon('share')}</button><button class="ib" data-act="copy" data-id="${esc(it.id)}" aria-label="Copia il link">${icon('copy')}</button></div>
<article class="reader">
<div class="meta"><span class="dot" style="--c:${cat.c}"></span><span class="src">${esc(name)}</span><span aria-hidden="true">·</span><span>${cat.n}</span><span aria-hidden="true">·</span><time>${fFull.format(new Date(it.d * 1000))}</time></div>
<h1>${esc(it.t)}</h1>
${S.images && it.img ? `<img class="hero" src="${esc(it.img)}" alt="" referrerpolicy="no-referrer">` : ''}
${it.s ? `<p class="lede">${esc(it.s)}</p>` : `<p class="nolede">La testata non pubblica un sommario per questo articolo.</p>`}
<div class="cta"><a class="btn primary" href="${esc(safeUrl(it.u))}" target="_blank" rel="noopener noreferrer">Leggi l'articolo su ${esc(name)} ${icon('ext')}</a></div>
<p class="note">Qui trovi titolo e sommario pubblicati dalla testata nel suo feed; l'articolo completo è sul suo sito.</p>
${others.length ? `<h2>La stessa notizia su ${others.length === 1 ? 'un\'altra testata' : `altre ${others.length} testate`}</h2>${relList(others)}` : ''}
${more.length ? `<h2>Altro in ${cat.n}</h2>${relList(more)}` : ''}
</article></div>`;
  reader.hidden = false;
  reader.scrollTop = 0;
  document.documentElement.style.overflow = 'hidden';
  const b = reader.querySelector('[data-act=close]');
  if (b) b.focus({ preventScroll: true });
}
function closeReader() {
  if (reader.hidden) return;
  reader.hidden = true;
  reader.innerHTML = '';
  if ($('#search').hidden) document.documentElement.style.overflow = '';
}
function leaveReader() {
  if (readerReturn === 'back') history.back();
  else location.replace('#' + lastViewKey);
}

/* ------------------------------------------------------------------ ricerca */
const search = $('#search');
let qTimer = 0;
function openSearch(q) {
  if (search.hidden) {
    search.hidden = false;
    document.documentElement.style.overflow = 'hidden';
    search.innerHTML = `<form class="sform" role="search"><button type="button" class="ib" data-act="close-search" aria-label="Chiudi la ricerca">${icon('back')}</button><input type="search" id="q" placeholder="Cerca tra le notizie" enterkeyhint="search" autocomplete="off" aria-label="Cerca"><button type="button" class="ib" data-act="clear-q" aria-label="Cancella">${icon('close')}</button></form><div class="sbody" id="sres"></div>`;
    const input = $('#q');
    input.addEventListener('input', () => { clearTimeout(qTimer); qTimer = setTimeout(() => runSearch(input.value), 140); });
    search.querySelector('form').addEventListener('submit', ev => { ev.preventDefault(); remember(input.value); input.blur(); });
    input.value = q ?? sessionStorage.getItem('edicola:q') ?? '';
    setTimeout(() => input.focus(), 30);
  } else if (q != null) $('#q').value = q;
  runSearch($('#q').value);
}
function closeSearch() {
  if (search.hidden) return;
  search.hidden = true;
  search.innerHTML = '';
  if (reader.hidden) document.documentElement.style.overflow = '';
}
function leaveSearch() { if (searchReturn === 'back') history.back(); else location.replace('#' + lastViewKey); }
function remember(q) {
  q = q.trim();
  if (!q) return;
  recent = [q, ...recent.filter(x => x.toLowerCase() !== q.toLowerCase())].slice(0, 8);
  store.set('recent', recent);
}
function parseQuery(q) {
  const inc = [], exc = [];
  for (const m of q.matchAll(/(-?)"([^"]+)"|(-?)(\S+)/g)) {
    const neg = m[1] || m[3], raw = m[2] || m[4], n = norm(raw);
    if (!n) continue;
    (neg ? exc : inc).push(n);
  }
  return { inc, exc };
}
function runSearch(q) {
  try { sessionStorage.setItem('edicola:q', q); } catch (e) { /* niente */ }
  const box = $('#sres');
  if (!box) return;
  const { inc, exc } = parseQuery(q);
  if (!inc.length) {
    box.innerHTML = `<p class="hint">Cerca per parola, nome o testata. Usa le virgolette per una frase esatta ("legge di bilancio") e il segno meno per escludere (-calcio).</p>
${recent.length ? `<h2 class="section-h">Ricerche recenti</h2><div class="chips">${recent.map(r => `<button class="chip" data-act="trend" data-q="${esc(r)}">${esc(r)}</button>`).join('')}<button class="chip" data-act="clear-recent">Cancella</button></div>` : ''}
${D && D.trending.length ? `<h2 class="section-h">Di cosa si parla</h2><div class="chips">${D.trending.map(t => `<button class="chip" data-act="trend" data-q="${esc(t.t)}">${esc(t.t)} <small>${t.n}</small></button>`).join('')}</div>` : ''}`;
    return;
  }
  if (!D) { box.innerHTML = skeleton(); return; }
  const has = (txt, t) => txt.includes(' ' + t);
  const res = [];
  for (const it of D.items) {
    if (muted.has(it.src)) continue;
    const txt = it._n + norm(srcName(it.src)) + ' ';
    if (inc.every(t => has(txt, t)) && !exc.some(t => has(txt, t))) res.push({ it, n: 1 });
    if (res.length >= 400) break;
  }
  const re = hlRe(inc);
  box.innerHTML = `<div class="toolbar"><span class="count">${res.length >= 400 ? 'Più di 400' : res.length} ${res.length === 1 ? 'risultato' : 'risultati'} negli ultimi 3 giorni</span><span class="sp"></span><button class="btn sm" data-act="topic-from-q">${icon('plus')}Segui come argomento</button></div>
${res.length ? `<div class="list">${res.slice(0, 120).map(e => cardHTML(e, { re })).join('')}</div>` : `<div class="empty"><h2>Nessun risultato</h2><p>Prova con meno parole o con un sinonimo.</p></div>`}`;
}

/* ------------------------------------------------------------------ pagine */
function pageSaved() {
  const list = Object.entries(saved).sort((a, b) => b[1].at - a[1].at);
  if (!list.length) { view.innerHTML = `<div class="page"><h1>Salvati</h1><div class="empty"><h2>Niente da leggere dopo</h2><p>Tocca ${icon('bookmark')} su una notizia per ritrovarla qui, anche quando esce dall'archivio dei 3 giorni.</p></div></div>`; return; }
  view.innerHTML = `<div class="page"><h1>Salvati</h1><p class="intro">${list.length} ${list.length === 1 ? 'articolo salvato' : 'articoli salvati'} su questo dispositivo.</p>
<div class="list">${list.map(([, v]) => cardHTML({ it: v.item, n: 1 })).join('')}</div>
<div class="btns"><button class="btn ghost danger" data-act="clear-saved">${icon('trash')}Svuota i salvati</button></div></div>`;
}

function pageTopics() {
  const counts = {};
  if (D) { const min = now() - 24 * 3600; for (const it of D.items) { if (it.d < min) break; if (national(it) && !muted.has(it.src)) counts[it.c] = (counts[it.c] || 0) + 1; } }
  const tcount = tp => D ? entries(topicFn(tp), { win: 24, hideRead: false }).length : 0;
  const have = new Set(S.topics.map(t => t.name.toLowerCase()));
  const srcRows = sourcesRows();
  view.innerHTML = `<div class="page">
<h1>Argomenti e fonti</h1><p class="intro">Decidi cosa finisce in «Per te» e in «La mia edicola»: categorie, argomenti con parole tue, la tua regione e le testate da leggere.</p>
<h2>Ordine delle tue sezioni</h2>
<p class="small">Trascina ${icon('grip')} oppure usa le frecce. Quest'ordine vale per le schede in alto, per il menu e per «La mia edicola».</p>
<ol class="olist" id="olist">${orderRows()}</ol>
<h2>Categorie che segui</h2>
<div class="chips">${CAT_ORDER.map(c => `<button class="chip" data-act="follow" data-cat="${c}" aria-pressed="${S.follow.includes(c)}"><span class="dot" style="--c:${CATS[c].c}"></span>${CATS[c].n}${D ? ` <small>${counts[c] || 0}</small>` : ''}</button>`).join('')}</div>
<p class="small">Il numero indica le notizie delle ultime 24 ore.</p>
<h2>I tuoi argomenti</h2>
${S.topics.length ? S.topics.map(tp => `<div class="topic"><div class="lab"><b>${esc(tp.name)}</b><span>${esc(tp.terms)}${tp.exclude ? ` · esclude: ${esc(tp.exclude)}` : ''}${tp.cat ? ` · solo ${esc(CATS[tp.cat].n)}` : ''}</span><span>${D ? (n => n === 1 ? '1 notizia' : n + ' notizie')(tcount(tp)) + ' nelle ultime 24 ore' : ''}${tp.inFeed === false ? ' · non in «Per te»' : ''}</span></div>
<a class="btn sm ghost" href="#t-${esc(tp.id)}">Apri</a><button class="act" data-act="edit-topic" data-tid="${esc(tp.id)}" aria-label="Modifica ${esc(tp.name)}">${icon('edit')}</button></div>`).join('') : '<p class="small">Un argomento è un gruppo di parole: Edicola raccoglie ogni notizia che le contiene, da tutte le testate.</p>'}
<div class="btns"><button class="btn primary" data-act="new-topic">${icon('plus')}Nuovo argomento</button></div>
<h2>Argomenti pronti</h2>
<div class="chips">${PRESETS.filter(p => !have.has(p.name.toLowerCase())).map(p => `<button class="chip" data-act="add-preset" data-name="${esc(p.name)}">${icon('plus')}${esc(p.name)}</button>`).join('')}</div>
<h2>La tua regione</h2>
<div class="rows"><div class="row"><div class="lab"><b>Regione</b><span>Notizie dalle redazioni locali e articoli sulle sue città</span></div><select data-set="region" aria-label="Regione">${regionOptions()}</select></div>
<div class="row"><div class="lab"><b>Mostra in «Per te»</b><span>Aggiunge le notizie della regione al tuo flusso</span></div><input type="checkbox" class="sw" data-set="regionInFeed"${S.regionInFeed ? ' checked' : ''} aria-label="Mostra la regione in Per te"></div></div>
<h2>Fonti</h2>
<div class="srcs"><input type="search" id="srcq" placeholder="Cerca una testata" aria-label="Cerca una testata"><p class="small">Spegni una testata per non vederla più in nessuna sezione. ${muted.size ? `${muted.size} ${muted.size === 1 ? 'testata nascosta' : 'testate nascoste'}.` : ''}</p>
<div class="rows" id="srclist">${srcRows}</div></div>
</div>`;
  enableDrag();
  $('#srcq').addEventListener('input', ev => {
    const q = norm(ev.target.value);
    $$('#srclist .row').forEach(r => { r.hidden = q && !norm(r.dataset.name).includes(q); });
  });
}
function orderRows() {
  const keys = orderKeys();
  if (!keys.length) return '<li class="small" style="padding:12px 0">Segui una categoria, aggiungi un argomento o scegli la regione: compariranno qui.</li>';
  return keys.map((k, i) => {
    const p = prefInfo(k);
    const kind = k === 'r' ? 'regione' : k.startsWith('t-') ? 'argomento' : 'categoria';
    return `<li class="orow" data-k="${esc(k)}"><span class="handle" title="Trascina per spostare" aria-hidden="true">${icon('grip')}</span>${prefMark(p)}<span class="olab"><b>${esc(p.n)}</b><span>${kind}</span></span>
<button class="act" data-act="mv" data-k="${esc(k)}" data-d="-1" aria-label="Sposta ${esc(p.n)} su"${i === 0 ? ' disabled' : ''}>${icon('up')}</button><button class="act" data-act="mv" data-k="${esc(k)}" data-d="1" aria-label="Sposta ${esc(p.n)} giù"${i === keys.length - 1 ? ' disabled' : ''}>${icon('down')}</button></li>`;
  }).join('');
}
function refreshOrder(focusKey, dir) {
  const ol = $('#olist');
  if (ol) ol.innerHTML = orderRows();
  renderNav(rendered);
  if (focusKey && ol) {
    const b = ol.querySelector(`[data-k="${CSS.escape(focusKey)}"] [data-d="${dir}"]`) || ol.querySelector(`[data-k="${CSS.escape(focusKey)}"] [data-act=mv]:not([disabled])`);
    if (b) b.focus();
  }
}
/* trascinamento con dito o mouse sulla maniglia */
function enableDrag() {
  const ol = $('#olist');
  if (!ol || ol.dataset.drag) return;
  ol.dataset.drag = '1';
  let row = null;
  const move = e => {
    if (!row) return;
    let before = null;
    for (const r of ol.querySelectorAll('.orow')) {
      if (r === row) continue;
      const b = r.getBoundingClientRect();
      if (e.clientY < b.top + b.height / 2) { before = r; break; }
    }
    if (before) { if (row.nextElementSibling !== before) ol.insertBefore(row, before); }
    else if (ol.lastElementChild !== row) ol.appendChild(row);
  };
  const end = () => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', end);
    window.removeEventListener('pointercancel', end);
    if (!row) return;
    row.classList.remove('dragging');
    row = null;
    S.order = [...ol.querySelectorAll('.orow')].map(r => r.dataset.k);
    saveS();
    refreshOrder();
  };
  ol.addEventListener('pointerdown', e => {
    const h = e.target.closest('.handle');
    if (!h || e.button > 0) return;
    e.preventDefault();
    row = h.closest('.orow');
    row.classList.add('dragging');
    // ascolto sulla finestra: il rilascio conta anche fuori dall'elenco
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  });
}
function sourcesRows() {
  if (!D) return '<p class="small">Caricamento delle testate…</p>';
  const cnt = {};
  for (const it of D.items) cnt[it.src] = (cnt[it.src] || 0) + 1;
  for (const m of muted) if (!(m in cnt)) cnt[m] = 0;
  const ids = Object.keys(cnt).sort((a, b) => (cnt[b] - cnt[a]) || srcName(a).localeCompare(srcName(b)));
  return ids.map(id => {
    const s = D.sources[id] || {};
    const site = s.w ? `<a href="${esc(safeUrl(s.w))}" target="_blank" rel="noopener noreferrer">${esc(s.w.replace(/^https?:\/\/(www\.)?/, ''))}</a> · ` : (id.startsWith('gn-') ? 'tramite Google News · ' : '');
    return `<div class="row" data-name="${esc(srcName(id))}"><div class="lab"><b>${esc(srcName(id))}</b><span>${site}${cnt[id]} articoli</span></div><input type="checkbox" class="sw" data-src="${esc(id)}"${muted.has(id) ? '' : ' checked'} aria-label="Mostra ${esc(srcName(id))}"></div>`;
  }).join('');
}

function pageSettings() {
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const sel = (key, opts) => `<select data-set="${key}" aria-label="${key}">${opts.map(([v, n]) => `<option value="${v}"${String(S[key]) === String(v) ? ' selected' : ''}>${n}</option>`).join('')}</select>`;
  const sw = (key, label) => `<input type="checkbox" class="sw" data-set="${key}"${S[key] ? ' checked' : ''} aria-label="${label}">`;
  view.innerHTML = `<div class="page">
<h1>Impostazioni</h1><p class="intro">Tutto resta su questo dispositivo: nessun account, nessun tracciamento.</p>
<h2>Aspetto</h2><div class="rows">
<div class="row"><div class="lab"><b>Tema</b></div>${sel('theme', [['auto', 'Come il sistema'], ['light', 'Chiaro'], ['dark', 'Scuro']])}</div>
<div class="row"><div class="lab"><b>Dimensione del testo</b></div>${sel('size', [['s', 'Piccolo'], ['m', 'Normale'], ['l', 'Grande'], ['xl', 'Molto grande']])}</div>
<div class="row"><div class="lab"><b>Immagini</b><span>Spegnile per risparmiare dati</span></div>${sw('images', 'Immagini')}</div></div>
<h2>Lettura</h2><div class="rows">
<div class="row"><div class="lab"><b>Apri le notizie</b><span>Con il sommario in Edicola o direttamente sul sito della testata</span></div>${sel('openDirect', [['false', 'In Edicola'], ['true', 'Sul sito']])}</div>
<div class="row"><div class="lab"><b>Raggruppa la stessa notizia</b><span>Una scheda sola quando più testate scrivono della stessa cosa</span></div>${sw('group', 'Raggruppa')}</div>
<div class="row"><div class="lab"><b>Nascondi le notizie già lette</b></div>${sw('hideRead', 'Nascondi già lette')}</div>
<div class="row"><div class="lab"><b>Periodo mostrato</b></div>${sel('win', [[6, 'Ultime 6 ore'], [12, 'Ultime 12 ore'], [24, 'Ultime 24 ore'], [48, 'Ultimi 2 giorni'], [72, 'Ultimi 3 giorni']])}</div>
<div class="row"><div class="lab"><b>Aggiornamento automatico</b><span>Controlla nuove notizie ogni 5 minuti mentre l'app è aperta</span></div>${sw('auto', 'Aggiornamento automatico')}</div></div>
<h2>Installa sul telefono</h2>
<div class="rows"><div class="row"><div class="lab"><b>${standalone ? 'Edicola è installata' : 'Edicola come app'}</b><span>${standalone ? 'La stai usando come app a schermo intero.' : ios ? 'Su iPhone e iPad: tocca Condividi in Safari, poi «Aggiungi alla schermata Home».' : 'Aggiungi Edicola alla schermata Home: si apre a schermo intero e funziona anche offline con le ultime notizie scaricate.'}</span></div>${!standalone && installEvt ? `<button class="btn sm primary" data-act="install">Installa</button>` : ''}</div></div>
<h2>Backup</h2>
<p class="small">Esporta argomenti, impostazioni e salvati per spostarli su un altro dispositivo.</p>
<div class="btns"><button class="btn sm" data-act="export-copy">${icon('copy')}Copia il backup</button><button class="btn sm" data-act="export-file">Scarica il file</button><label class="btn sm ghost" style="cursor:pointer">Importa da file<input type="file" accept="application/json,.json" id="impfile" hidden></label></div>
<details><summary>Incolla un backup</summary><textarea id="imptext" placeholder='{"settings": …}'></textarea><div class="btns"><button class="btn sm primary" data-act="import-text">Importa</button></div></details>
<h2>Dati</h2>
<div class="btns"><button class="btn sm" data-act="mark-all-read">Segna tutto come letto</button><button class="btn sm" data-act="clear-read">Azzera le notizie lette</button><button class="btn sm ghost danger" data-act="reset">Ripristina tutto</button></div>
<h2>Stato del servizio</h2><div id="status"><p class="small">Caricamento…</p></div>
<h2>Informazioni</h2>
<p class="small">Edicola legge i feed RSS pubblici delle testate italiane ogni 20 minuti e mostra titolo, sommario e immagine che ciascuna testata pubblica nel proprio feed, sempre con il link all'articolo originale. Le notizie restano dei rispettivi editori. Il codice è su <a href="https://github.com/Funes270/edicola" target="_blank" rel="noopener noreferrer">GitHub</a>.</p>
</div>`;
  $('#impfile').addEventListener('change', async ev => {
    const f = ev.target.files && ev.target.files[0];
    if (f) importData(await f.text());
  });
  loadStatus();
}
async function loadStatus() {
  const box = $('#status');
  try {
    const r = await fetch('data/status.json', { cache: 'no-cache' });
    const st = await r.json();
    if (!$('#status')) return;
    const bad = st.feeds.filter(f => !f.ok);
    box.innerHTML = `<div class="stat"><div><b>${st.feeds_ok}/${st.feeds_total}</b><span>feed raggiunti</span></div><div><b>${Number(st.items).toLocaleString('it-IT')}</b><span>articoli in archivio</span></div><div><b>${rel(st.updated)}</b><span>ultimo giro del motore</span></div></div>
${bad.length ? `<details><summary>${bad.length} feed non raggiungibili in quest'ultimo giro</summary><ul class="flist">${bad.map(f => `<li><b>${esc(srcName(f.src))}</b> — ${esc(f.err || 'errore')}<br>${esc(f.url)}</li>`).join('')}</ul></details>` : '<p class="small">Tutti i feed hanno risposto.</p>'}`;
  } catch (e) {
    box.innerHTML = '<p class="small">Stato non disponibile in questo momento.</p>';
  }
}

/* ------------------------------------------------------------------ argomenti: modulo */
function topicForm(tp, prefill) {
  const isNew = !tp;
  tp = tp || Object.assign({ id: '', name: '', terms: '', exclude: '', cat: '', inFeed: true }, prefill || {});
  modal(`<h2>${isNew ? 'Nuovo argomento' : 'Modifica argomento'}</h2><p>Edicola raccoglie ogni notizia che contiene almeno una delle parole.</p>
<form id="tform">
<label class="field"><span>Nome</span><input type="text" name="name" value="${esc(tp.name)}" required maxlength="40" placeholder="Es. Juventus, Intelligenza artificiale"></label>
<label class="field"><span>Parole da cercare</span><input type="text" name="terms" value="${esc(tp.terms)}" required placeholder="Es. juventus, juve, bianconeri"><small>Separale con una virgola. Più parole insieme («calcio catania») devono comparire tutte; tra virgolette valgono come frase esatta. Le parole lunghe trovano anche le varianti (mistero trova misteri, misterioso). Con l'asterisco trovi le parole che iniziano così: vaccin* trova vaccino, vaccini, vaccinazione.</small></label>
<label class="field"><span>Escludi le notizie con</span><input type="text" name="exclude" value="${esc(tp.exclude)}" placeholder="Facoltativo, es. women, primavera"></label>
<label class="field"><span>Solo nella categoria</span><select name="cat"><option value="">Tutte le categorie</option>${CAT_ORDER.map(c => `<option value="${c}"${tp.cat === c ? ' selected' : ''}>${CATS[c].n}</option>`).join('')}</select></label>
<label class="toggle" style="font-size:15px"><input type="checkbox" name="inFeed"${tp.inFeed !== false ? ' checked' : ''}>Mostra anche in «Per te»</label>
<p class="small" id="tprev" aria-live="polite"></p>
<div class="mfoot">${isNew ? '' : `<button type="button" class="btn ghost danger" data-act="del-topic" data-tid="${esc(tp.id)}">${icon('trash')}Elimina</button><span style="flex:1"></span>`}<button type="button" class="btn" data-act="modal-close">Annulla</button><button class="btn primary" type="submit">${isNew ? 'Aggiungi' : 'Salva'}</button></div>
</form>`);
  const form = $('#tform');
  const preview = () => {
    if (!D) return;
    const t = { id: 'prev', terms: form.terms.value, exclude: form.exclude.value, cat: form.cat.value };
    const fn = topicFn(t);
    const list = entries(fn, { win: 72, hideRead: false });
    $('#tprev').innerHTML = parseTerms(t.terms).length
      ? `<b>${list.length}</b> notizie negli ultimi 3 giorni${list.length ? ': ' + list.slice(0, 3).map(e => '«' + esc(e.it.t) + '»').join(', ') : ''}`
      : '';
  };
  form.addEventListener('input', () => { topicCache.clear(); preview(); });
  preview();
  form.addEventListener('submit', ev => {
    ev.preventDefault();
    const val = { name: form.name.value.trim(), terms: form.terms.value.trim(), exclude: form.exclude.value.trim(), cat: form.cat.value, inFeed: form.inFeed.checked };
    if (!val.name || !parseTerms(val.terms).length) { toast('Scrivi un nome e almeno una parola'); return; }
    if (isNew) {
      val.id = Math.random().toString(36).slice(2, 8);
      S.topics.push(val);
    } else Object.assign(S.topics.find(t => t.id === tp.id), val);
    topicCache.clear();
    saveS();
    closeModal();
    if (isNew) { seen['t-' + val.id] = now(); store.set('seen', seen); location.hash = 't-' + val.id; }
    else refresh();
    toast(isNew ? `Argomento «${val.name}» aggiunto` : 'Argomento aggiornato');
  });
}

/* ------------------------------------------------------------------ benvenuto */
function onboarding() {
  const picks = new Set(S.follow);
  const tp = new Set();
  modal(`<h2>Benvenuto in Edicola</h2><p>Le notizie di ${D ? Object.keys(D.sources).length : 'decine di'} testate italiane, aggiornate ogni 20 minuti e ordinate come vuoi tu.</p>
<div class="step">1 · Le categorie che ti interessano</div>
<div class="chips" id="ob-cats">${CAT_ORDER.map(c => `<button type="button" class="chip" data-c="${c}" aria-pressed="${picks.has(c)}"><span class="dot" style="--c:${CATS[c].c}"></span>${CATS[c].n}</button>`).join('')}</div>
<div class="step">2 · Qualche argomento da seguire (facoltativo)</div>
<div class="chips" id="ob-tops">${PRESETS.slice(0, 16).map((p, i) => `<button type="button" class="chip" data-i="${i}" aria-pressed="false">${esc(p.name)}</button>`).join('')}</div>
<div class="step">3 · La tua regione (facoltativo)</div>
<label class="field"><select id="ob-reg" aria-label="Regione">${regionOptions()}</select></label>
<div class="mfoot"><button class="btn primary" data-act="ob-done" style="width:100%">Inizia a leggere</button></div>
<p class="small" style="text-align:center;margin-top:10px">Potrai cambiare tutto in «Argomenti».</p>`, true);
  $('#ob-cats').addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (!b) return; const c = b.dataset.c; picks.has(c) ? picks.delete(c) : picks.add(c); b.setAttribute('aria-pressed', picks.has(c)); });
  $('#ob-tops').addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (!b) return; const i = +b.dataset.i; tp.has(i) ? tp.delete(i) : tp.add(i); b.setAttribute('aria-pressed', tp.has(i)); });
  onboarding.finish = () => {
    S.follow = CAT_ORDER.filter(c => picks.has(c));
    for (const i of tp) addPreset(PRESETS[i], true);
    S.region = $('#ob-reg').value;
    S.onboarded = true;
    saveS();
    closeModal();
    rendered = '';
    location.hash = 'per-te';
    route();
  };
}
function addPreset(p, quiet) {
  if (S.topics.some(t => t.name.toLowerCase() === p.name.toLowerCase())) return;
  const id = Math.random().toString(36).slice(2, 8);
  S.topics.push({ id, name: p.name, terms: p.terms, exclude: '', cat: p.cat || '', inFeed: true });
  seen['t-' + id] = now();
  store.set('seen', seen);
  saveS();
  if (!quiet) toast(`Argomento «${p.name}» aggiunto`);
}

/* ------------------------------------------------------------------ finestre, avvisi */
function modal(html, sticky) {
  const m = $('#modal');
  m.innerHTML = `<div class="modal" role="dialog" aria-modal="true"><div class="mbox">${html}</div></div>`;
  m.dataset.sticky = sticky ? '1' : '';
  document.documentElement.style.overflow = 'hidden';
  const first = m.querySelector('input,select,button');
  if (first && !sticky) setTimeout(() => first.focus(), 30);
}
function closeModal() {
  const m = $('#modal');
  if (!m.innerHTML) return;
  m.innerHTML = '';
  if (reader.hidden && search.hidden) document.documentElement.style.overflow = '';
}
function confirmBox(title, text, okLabel) {
  return new Promise(res => {
    modal(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="mfoot"><button class="btn" data-act="modal-close">Annulla</button><button class="btn primary" id="cfok">${esc(okLabel)}</button></div>`);
    $('#cfok').addEventListener('click', () => { closeModal(); res(true); });
    confirmBox.cancel = () => res(false);
  });
}
let toastTimer = 0;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
}
async function copyText(text, msg) {
  try { await navigator.clipboard.writeText(text); toast(msg); return; } catch (e) { /* ripiego */ }
  const ta = document.createElement('textarea');
  ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); toast(msg); } catch (e) { toast('Copia non riuscita'); }
  ta.remove();
}
async function share(it) {
  if (navigator.share) {
    try { await navigator.share({ title: it.t, url: it.u }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  copyText(it.u, 'Link copiato');
}

/* ------------------------------------------------------------------ azioni */
function markRead(id) {
  if (read[id]) return;
  read[id] = Math.floor(now());
  const keys = Object.keys(read);
  if (keys.length > 8000) { keys.sort((a, b) => read[a] - read[b]).slice(0, 2000).forEach(k => delete read[k]); }
  saveRead();
  $$(`.card[data-id="${CSS.escape(id)}"], .lead[data-id="${CSS.escape(id)}"]`).forEach(c => c.classList.add('read'));
}
function toggleSave(id) {
  const it = findItem(id);
  if (!it) return;
  if (saved[id]) { delete saved[id]; toast('Tolto dai salvati'); }
  else { const { _n, ...copy } = it; copy.sn = nameOf(it); saved[id] = { at: Date.now(), item: copy }; toast('Salvato per dopo'); }
  store.set('saved', saved);
  $$(`[data-act=save][data-id="${CSS.escape(id)}"]`).forEach(b => {
    b.classList.toggle('on', !!saved[id]);
    b.setAttribute('aria-pressed', saved[id] ? 'true' : 'false');
    b.setAttribute('aria-label', saved[id] ? 'Rimuovi dai salvati' : 'Salva per dopo');
  });
  if (rendered === 'salvati' && !saved[id]) pageSaved();
}
function refresh() { rendered = ''; const y = window.scrollY; route(); window.scrollTo(0, y); renderRail(); }
function applyTheme() {
  const r = document.documentElement;
  if (S.theme === 'auto') delete r.dataset.theme; else r.dataset.theme = S.theme;
  if (S.size === 'm') delete r.dataset.size; else r.dataset.size = S.size;
}
function exportData() { return JSON.stringify({ app: 'edicola', v: 1, at: new Date().toISOString(), settings: S, saved }, null, 1); }
function importData(text) {
  try {
    const o = JSON.parse(text);
    if (!o || !o.settings || typeof o.settings !== 'object') throw new Error('formato');
    const s = Object.assign({}, DEFAULTS, o.settings);
    s.topics = Array.isArray(s.topics) ? s.topics.filter(t => t && t.id && t.name && t.terms).map(t => ({ id: String(t.id), name: String(t.name), terms: String(t.terms), exclude: String(t.exclude || ''), cat: CATS[t.cat] ? t.cat : '', inFeed: t.inFeed !== false })) : [];
    s.follow = Array.isArray(s.follow) ? s.follow.filter(c => CATS[c]) : DEFAULTS.follow;
    s.muted = Array.isArray(s.muted) ? s.muted.map(String) : [];
    if (s.region && !REGIONS[s.region]) s.region = '';
    s.order = Array.isArray(s.order) ? s.order.map(String) : [];
    s.perBlock = [3, 5, 8].includes(+s.perBlock) ? +s.perBlock : 5;
    S = s; muted = new Set(S.muted);
    if (o.saved && typeof o.saved === 'object') saved = Object.assign({}, saved, o.saved);
    saveS(); store.set('saved', saved); topicCache.clear(); applyTheme();
    toast('Backup importato');
    refresh();
  } catch (e) { toast('Questo non sembra un backup di Edicola'); }
}

document.addEventListener('click', async e => {
  const a = e.target.closest('[data-act]');
  if (a) {
    const act = a.dataset.act, id = a.dataset.id;
    switch (act) {
      case 'save': e.preventDefault(); toggleSave(id); return;
      case 'share': e.preventDefault(); { const it = findItem(id); if (it) share(it); } return;
      case 'copy': { const it = findItem(id); if (it) copyText(it.u, 'Link copiato'); } return;
      case 'open': e.preventDefault(); location.hash = 'leggi-' + id; return;
      case 'close': leaveReader(); return;
      case 'close-search': leaveSearch(); return;
      case 'clear-q': { const q = $('#q'); q.value = ''; q.focus(); runSearch(''); } return;
      case 'clear-recent': recent = []; store.set('recent', recent); runSearch(''); return;
      case 'trend': remember(a.dataset.q); if (search.hidden) { sessionStorage.setItem('edicola:q', a.dataset.q); location.hash = 'cerca'; } else openSearch(a.dataset.q); return;
      case 'topic-from-q': { const q = $('#q').value.trim(); const { inc } = parseQuery(q); topicForm(null, { name: q.replace(/"/g, '').slice(0, 40), terms: inc.join(', ') }); } return;
      case 'win': S.win = +a.dataset.v; saveS(); refresh(); return;
      case 'sort': S.sort = a.dataset.v; saveS(); refresh(); return;
      case 'show-read': S.hideRead = false; saveS(); refresh(); return;
      case 'more': more(); a.remove(); return;
      case 'per-block': S.perBlock = +a.dataset.v; saveS(); refresh(); return;
      case 'jump': { const t = document.getElementById(a.dataset.target); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); } return;
      case 'mv': if (moveKey(a.dataset.k, +a.dataset.d)) refreshOrder(a.dataset.k, a.dataset.d); return;
      case 'mv-block': if (moveKey(a.dataset.k, +a.dataset.d)) { const y = scrollY; refresh(); scrollTo(0, y); const t = document.getElementById('blk-' + a.dataset.k.replace(/[^a-z0-9-]/gi, '')); if (t) t.scrollIntoView({ block: 'nearest' }); } return;
      case 'follow': { const c = a.dataset.cat; S.follow = S.follow.includes(c) ? S.follow.filter(x => x !== c) : [...S.follow, c]; saveS(); a.setAttribute('aria-pressed', S.follow.includes(c)); refreshOrder(); } return;
      case 'add-preset': { const p = PRESETS.find(x => x.name === a.dataset.name); if (p) { addPreset(p); const y = scrollY; renderNav(rendered); pageTopics(); scrollTo(0, y); } } return;
      case 'new-topic': topicForm(null); return;
      case 'edit-topic': topicForm(S.topics.find(t => t.id === a.dataset.tid)); return;
      case 'del-topic': {
        const tp = S.topics.find(t => t.id === a.dataset.tid);
        closeModal();
        if (tp && await confirmBox('Eliminare l\'argomento?', `«${tp.name}» sparirà dalle sezioni e da «Per te».`, 'Elimina')) {
          S.topics = S.topics.filter(t => t !== tp); saveS(); topicCache.clear();
          if (rendered === 't-' + tp.id) location.hash = 'argomenti'; else refresh();
          toast('Argomento eliminato');
        }
      } return;
      case 'modal-close': closeModal(); if (confirmBox.cancel) { confirmBox.cancel(); confirmBox.cancel = null; } return;
      case 'ob-done': onboarding.finish(); return;
      case 'refresh': case 'retry': load(true); return;
      case 'apply-pending': applyPending(); return;
      case 'install': if (installEvt) { installEvt.prompt(); installEvt = null; } return;
      case 'export-copy': copyText(exportData(), 'Backup copiato: incollalo sull\'altro dispositivo'); return;
      case 'export-file': {
        const url = URL.createObjectURL(new Blob([exportData()], { type: 'application/json' }));
        const l = document.createElement('a'); l.href = url; l.download = 'edicola-backup.json'; document.body.appendChild(l); l.click(); l.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      } return;
      case 'import-text': importData($('#imptext').value); return;
      case 'mark-all-read': if (D) { D.items.forEach(it => { read[it.id] = read[it.id] || Math.floor(now()); }); store.set('read', read); toast('Tutte le notizie sono segnate come lette'); } return;
      case 'clear-read': read = {}; store.set('read', read); toast('Notizie lette azzerate'); return;
      case 'clear-saved': if (await confirmBox('Svuotare i salvati?', 'Gli articoli salvati su questo dispositivo verranno tolti.', 'Svuota')) { saved = {}; store.set('saved', saved); pageSaved(); } return;
      case 'reset':
        if (await confirmBox('Ripristinare tutto?', 'Argomenti, impostazioni, salvati e letture tornano come al primo avvio.', 'Ripristina')) {
          try { Object.keys(localStorage).filter(k => k.startsWith('edicola:')).forEach(k => localStorage.removeItem(k)); } catch (err) { /* niente */ }
          location.replace(location.pathname);
          location.reload();
        }
        return;
    }
  }
  const link = e.target.closest('a[href^="#leggi-"]');
  if (link) {
    markRead(link.getAttribute('href').slice(7));
    if (link.hasAttribute('data-replace')) { e.preventDefault(); location.replace(link.getAttribute('href')); }
    return;
  }
  const direct = e.target.closest('a.direct');
  if (direct) markRead(direct.dataset.id);
  if (e.target.classList && e.target.classList.contains('modal') && !$('#modal').dataset.sticky) { closeModal(); if (confirmBox.cancel) { confirmBox.cancel(); confirmBox.cancel = null; } }
});

document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.src) {
    const id = el.dataset.src;
    if (el.checked) muted.delete(id); else muted.add(id);
    S.muted = [...muted]; saveS();
    return;
  }
  const key = el.dataset.set;
  if (!key) return;
  let v = el.type === 'checkbox' ? el.checked : el.value;
  if (key === 'win') v = +v;
  if (key === 'openDirect') v = v === 'true';
  S[key] = v;
  saveS();
  if (key === 'theme' || key === 'size') { applyTheme(); return; }
  if (key === 'region') { renderNav(rendered); if (rendered === 'regione' || rendered === 'per-te') refresh(); else if (rendered === 'argomenti') { refreshOrder(); toast(v ? `Regione: ${REGIONS[v][0]}` : 'Nessuna regione'); } return; }
  if (key === 'auto') { scheduleAuto(); return; }
  if (!['argomenti', 'impostazioni'].includes(rendered)) refresh();
});

// immagini che non si caricano: via, senza lasciare buchi
document.addEventListener('error', e => { if (e.target.tagName === 'IMG') e.target.remove(); }, true);

/* tastiera: / cerca, j k per scorrere, o apre, s salva, Esc chiude */
document.addEventListener('keydown', e => {
  const tag = (e.target.tagName || '').toLowerCase();
  if (e.key === 'Escape') {
    if ($('#modal').innerHTML && !$('#modal').dataset.sticky) { closeModal(); return; }
    if (!reader.hidden) { leaveReader(); return; }
    if (!search.hidden) { leaveSearch(); return; }
    return;
  }
  if (['input', 'textarea', 'select'].includes(tag) || e.metaKey || e.ctrlKey || e.altKey) return;
  if (!reader.hidden || $('#modal').innerHTML) return;
  if (e.key === '/') { e.preventDefault(); location.hash = 'cerca'; return; }
  if (!search.hidden) return;
  const cards = $$('.card, .lead', view);
  if (!cards.length) return;
  if (e.key === 'j' || e.key === 'k') {
    cards.forEach(c => c.classList.remove('kf'));
    kIndex = Math.max(0, Math.min(cards.length - 1, kIndex + (e.key === 'j' ? 1 : -1)));
    cards[kIndex].classList.add('kf');
    cards[kIndex].scrollIntoView({ block: 'center', behavior: 'smooth' });
  } else if ((e.key === 'o' || (e.key === 'Enter' && document.activeElement === document.body)) && cards[kIndex]) {
    const a = cards[kIndex].querySelector('.ttl a'); if (a) a.click();
  } else if (e.key === 's' && cards[kIndex]) toggleSave(cards[kIndex].dataset.id);
});

/* ------------------------------------------------------------------ caricamento */
function index(d) {
  d.items.sort((a, b) => b.d - a.d);
  d.trending = d.trending || [];
  byId = new Map(); clusters = new Map();
  for (const it of d.items) {
    it._n = ' ' + norm(it.t + ' ' + (it.s || '')) + ' ';
    byId.set(it.id, it);
    const c = clusters.get(it.k);
    if (c) c.push(it); else clusters.set(it.k, [it]);
  }
  D = d;
}
function setBusy(b) {
  loading = b;
  $('#btn-refresh').classList.toggle('spin', b);
}
async function load(manual) {
  if (loading) return;
  setBusy(true);
  try {
    const r = await fetch('data/news.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const d = await r.json();
    offline = r.headers.get('x-edicola-offline') === '1';
    lastLoad = Date.now();
    ingest(d, manual);
    if (offline && manual) toast('Sei offline: queste sono le ultime notizie scaricate');
  } catch (e) {
    offline = true;
    if (!D && !['argomenti', 'impostazioni', 'salvati'].includes(rendered)) view.innerHTML = `<div class="empty"><h2>Notizie non raggiungibili</h2><p>Controlla la connessione e riprova.</p><button class="btn primary" data-act="retry">Riprova</button></div>`;
    else if (manual) toast('Connessione assente: restano le notizie già scaricate');
  } finally {
    setBusy(false);
    dateline();
  }
}
function ingest(d, manual) {
  const first = !D;
  if (!first && !manual && ['argomenti', 'impostazioni'].includes(rendered)) { index(d); renderRail(); return; }
  if (first || manual || (window.scrollY < 150 && reader.hidden && search.hidden && !$('#modal').innerHTML)) {
    const before = D ? new Set(byId.keys()) : null;
    index(d);
    const fresh = before ? d.items.filter(x => !before.has(x.id)).length : 0;
    $('#newpill').hidden = true; pending = null;
    if (first) { rendered = ''; route(); } else refresh();
    renderRail();
    if (manual && !first) toast(fresh ? `${fresh} ${fresh === 1 ? 'nuova notizia' : 'nuove notizie'}` : 'Nessuna notizia nuova');
    if (first && !S.onboarded) onboarding();
    return;
  }
  const fresh = d.items.filter(x => !byId.has(x.id)).length;
  if (!fresh) return;
  pending = d;
  const p = $('#newpill');
  p.querySelector('span').textContent = `${fresh} ${fresh === 1 ? 'nuova notizia' : 'nuove notizie'}`;
  p.dataset.act = 'apply-pending';
  p.hidden = false;
}
function applyPending() {
  if (!pending) return;
  index(pending); pending = null;
  $('#newpill').hidden = true;
  rendered = ''; route(); renderRail();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
function dateline() {
  $('#today').textContent = (matchMedia('(max-width:480px)').matches ? fTodayShort : fToday).format(new Date());
  const u = $('#updated');
  if (!D) { u.textContent = loading ? 'Caricamento…' : 'Non aggiornato'; return; }
  const old = now() - D.updated > 90 * 60;
  u.innerHTML = `${offline ? 'Offline · ' : ''}<span class="${old ? 'stale' : ''}">Aggiornato ${esc(ago(D.updated))}</span>`;
}
let autoTimer = 0;
function scheduleAuto() {
  clearInterval(autoTimer);
  if (S.auto) autoTimer = setInterval(() => { if (!document.hidden) load(false); }, 5 * 60 * 1000);
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && S.auto && Date.now() - lastLoad > 3 * 60 * 1000) load(false);
});
$('#btn-refresh').addEventListener('click', () => load(true));
$('#btn-search').addEventListener('click', () => { location.hash = 'cerca'; });
$('#newpill').addEventListener('click', applyPending);
window.addEventListener('hashchange', route);
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (rendered === 'impostazioni') pageSettings(); });

/* tira giù per aggiornare (telefono) */
{
  const ptr = $('#ptr');
  let y0 = null, dy = 0;
  window.addEventListener('touchstart', e => {
    y0 = (window.scrollY <= 0 && reader.hidden && search.hidden && !$('#modal').innerHTML) ? e.touches[0].clientY : null; dy = 0;
  }, { passive: true });
  window.addEventListener('touchmove', e => {
    if (y0 == null) return;
    dy = e.touches[0].clientY - y0;
    if (dy <= 0) { ptr.style.height = '0'; return; }
    ptr.classList.add('on');
    const h = Math.min(dy * 0.45, 64);
    ptr.style.height = h + 'px';
    ptr.textContent = h >= 56 ? 'Rilascia per aggiornare' : 'Tira per aggiornare';
  }, { passive: true });
  window.addEventListener('touchend', () => {
    if (y0 == null) return;
    ptr.classList.remove('on');
    const go = parseFloat(ptr.style.height || '0') >= 56;
    ptr.style.height = '0';
    y0 = null;
    if (go) load(true);
  });
}

/* ------------------------------------------------------------------ avvio */
applyTheme();
dateline();
setInterval(dateline, 60 * 1000);
if (!location.hash) history.replaceState(null, '', '#per-te');
renderNav(currentKey());
if (['argomenti', 'impostazioni', 'salvati'].includes(currentKey())) route();
load(false);
scheduleAuto();
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
}
