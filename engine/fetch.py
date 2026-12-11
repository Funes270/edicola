#!/usr/bin/env python3
"""Edicola - motore di raccolta.

Scarica i feed RSS/Atom elencati in feeds.json, normalizza gli articoli,
li classifica per categoria e regione, raggruppa le stesse notizie riprese
da testate diverse, calcola i temi del momento e scrive:

  <out>/news.json    articoli delle ultime ore (letto dall'app)
  <out>/status.json  stato di ogni feed (per la pagina "Stato del servizio")

Uso:  python engine/fetch.py --out site/data [--prev URL_O_FILE]
"""
from __future__ import annotations

import argparse
import calendar
import hashlib
import html
import json
import os
import re
import sys
import threading
import time
import unicodedata
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

import feedparser
import requests

HERE = os.path.dirname(os.path.abspath(__file__))
WINDOW_HOURS = 72          # quanto a lungo restano le notizie
MAX_ITEMS = 8000           # tetto di sicurezza sul numero di articoli (circa 3 giorni)
SUMMARY_CHARS = 260
REGIONAL_AGG_MAX = 40     # articoli massimi per ricerca regionale di Google News
TIMEOUT = 20
READER_UA = "Mozilla/5.0 (compatible; EdicolaRSS/1.0; +https://github.com/Funes270/edicola)"

CATEGORIES = ["cronaca", "politica", "economia", "mondo", "tecnologia", "scienza",
              "salute", "ambiente", "sport", "cultura", "spettacoli", "motori"]
FALLBACK_CAT = "attualita"

# ---------------------------------------------------------------- testo

def strip_accents(s: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn")


def norm(s: str) -> str:
    s = strip_accents(s.lower())
    s = re.sub(r"[’'`´]", " ", s)
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


TAG_RE = re.compile(r"<[^>]+>")
WS_RE = re.compile(r"\s+")
JUNK_RE = re.compile(
    r"(L'articolo .{0,200}? proviene da .{0,120}?\.?$|The post .{0,200}? appeared first on .{0,120}?$|"
    r"Continua a leggere.*$|Leggi (tutto|anche).*$|\[…\]|\[\.\.\.\]|\(continua\)\s*$)",
    re.I | re.S)


def clean_text(raw: str) -> str:
    if not raw:
        return ""
    s = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", raw, flags=re.S | re.I)
    s = TAG_RE.sub(" ", s)
    s = html.unescape(html.unescape(s))
    s = s.replace("\xa0", " ")
    s = WS_RE.sub(" ", s).strip()
    s = JUNK_RE.sub("", s).strip()
    return s


def truncate(s: str, n: int) -> str:
    if len(s) <= n:
        return s
    cut = s[:n].rsplit(" ", 1)[0].rstrip(",;:.-–— ")
    return cut + "…"


# ---------------------------------------------------------------- URL

TRACKING = re.compile(r"^(utm_|fbclid|gclid|ref|refresh_ce|xtor|ns_|cmp|wt_)", re.I)


def canon_url(u: str) -> str:
    try:
        p = urlsplit(u.strip())
    except ValueError:
        return u.strip()
    q = [(k, v) for k, v in parse_qsl(p.query, keep_blank_values=True) if not TRACKING.match(k)]
    scheme = "https" if p.scheme in ("http", "https") else p.scheme
    return urlunsplit((scheme, p.netloc.lower(), p.path, urlencode(q), ""))


def https_img(u: str | None) -> str:
    if not u:
        return ""
    u = html.unescape(u.strip())
    if u.startswith("//"):
        u = "https:" + u
    if u.startswith("http://"):
        u = "https://" + u[7:]
    if not u.startswith("https://"):
        return ""
    low = u.lower()
    if any(x in low for x in ("1x1", "pixel", "spacer", "feedburner", "/logo", "gravatar", "emoji")):
        return ""
    return u


IMG_SRC_RE = re.compile(r"<img[^>]+?src=[\"']([^\"']+)[\"']", re.I)


def find_image(e) -> str:
    for key in ("media_content", "media_thumbnail"):
        for m in e.get(key) or []:
            url = m.get("url")
            typ = (m.get("type") or "").lower()
            medium = (m.get("medium") or "").lower()
            if url and (not typ or typ.startswith("image") or medium == "image"):
                u = https_img(url)
                if u:
                    return u
    for enc in e.get("enclosures") or []:
        typ = (enc.get("type") or "").lower()
        href = enc.get("href") or enc.get("url")
        if href and (typ.startswith("image") or re.search(r"\.(jpe?g|png|webp)(\?|$)", href, re.I)):
            u = https_img(href)
            if u:
                return u
    for blob in [e.get("summary", "")] + [c.get("value", "") for c in e.get("content") or []]:
        m = IMG_SRC_RE.search(blob or "")
        if m:
            u = https_img(m.group(1))
            if u:
                return u
    return ""


# ---------------------------------------------------------------- classificazione

PATH_CATS = {
    "cronaca": "cronaca", "cronache": "cronaca", "cronaca-nera": "cronaca", "giudiziaria": "cronaca",
    "politica": "politica", "palazzo": "politica", "politica-palazzo": "politica",
    "economia": "economia", "finanza": "economia", "mercati": "economia", "lavoro": "economia",
    "soldi": "economia", "risparmio": "economia", "economia-lobby": "economia", "money": "economia",
    "esteri": "mondo", "mondo": "mondo", "estero": "mondo", "world": "mondo", "europa": "mondo",
    "tecnologia": "tecnologia", "tech": "tecnologia", "tecno": "tecnologia", "hi-tech": "tecnologia",
    "innovazione": "tecnologia", "digitale": "tecnologia", "internet": "tecnologia",
    "scienza": "scienza", "scienze": "scienza", "spazio": "scienza",
    "salute": "salute", "benessere": "salute", "medicina": "salute", "sanita": "salute",
    "ambiente": "ambiente", "green": "ambiente", "clima": "ambiente", "sostenibilita": "ambiente",
    "sport": "sport", "calcio": "sport", "tennis": "sport", "formula-1": "sport", "f1": "sport",
    "motogp": "sport", "basket": "sport", "ciclismo": "sport", "volley": "sport", "sportmediaset": "sport",
    "cultura": "cultura", "libri": "cultura", "arte": "cultura", "teatro": "cultura",
    "spettacolo": "spettacoli", "spettacoli": "spettacoli", "cinema": "spettacoli", "musica": "spettacoli",
    "televisione": "spettacoli", "tv": "spettacoli", "people": "spettacoli", "gossip": "spettacoli",
    "motori": "motori", "auto": "motori", "moto": "motori",
}

# parole chiave (senza accenti, minuscole). Il punteggio nel titolo vale doppio.
KEYWORDS = {
    "politica": "governo meloni schlein salvini tajani parlamento senato deputati senatori ministro ministra "
                "premier elezioni referendum partito partiti pd fdi lega m5s opposizione maggioranza decreto "
                "manovra quirinale mattarella palazzo chigi consiglio dei ministri sondaggio sondaggi renzi "
                "calenda conte forza italia legge di bilancio regionali europarlamento centrodestra centrosinistra "
                "premierato autonomia differenziata riforma governatore",
    "economia": "borsa piazza affari spread pil inflazione bce tassi mutui mutuo azioni mercati aziende imprese "
                "fatturato utili ricavi occupazione disoccupazione sindacati sciopero pensioni pensione tasse fisco "
                "irpef iva bonus stipendi salari istat prezzi bollette benzina carburanti banca banche investimenti "
                "export dazi industria startup ftse wall street nasdaq bitcoin criptovalute consob debito pubblico "
                "lavoratori contratto busta paga isee assegno unico 730 inps agenzia delle entrate",
    "mondo": "usa stati uniti trump casa bianca russia putin ucraina zelensky kiev mosca cina pechino israele "
             "gaza hamas netanyahu iran teheran onu nato francia macron germania berlino merz regno unito londra "
             "starmer spagna madrid medio oriente siria libano hezbollah india giappone africa brasile argentina "
             "venezuela messico corea taiwan cremlino washington bruxelles von der leyen commissione europea "
             "cisgiordania yemen turchia erdogan polonia",
    "cronaca": "omicidio ucciso uccisa uccisi morto morta morti incidente incidenti arrestato arrestata arresti "
               "arresto polizia carabinieri indagini indagato indagata procura inchiesta processo condanna "
               "condannato sentenza femminicidio rapina furto incendio alluvione terremoto maltempo allerta frana "
               "scomparsa scomparso violenza accoltellato sparatoria droga mafia camorra ndrangheta tribunale "
               "vigili del fuoco soccorso feriti ferito vittima vittime aggressione schianto travolto annegato "
               "cassazione pm gip omicida delitto truffa",
    "tecnologia": "intelligenza artificiale chatgpt openai anthropic gemini google apple iphone android samsung "
                  "microsoft smartphone app software internet social tiktok instagram whatsapp telegram "
                  "cybersecurity hacker hacker cloud chip semiconduttori nvidia robot robotica digitale 5g "
                  "computer pc videogiochi videogioco console playstation nintendo xbox streaming starlink "
                  "spid pagopa algoritmo dati personali privacy tablet smartwatch",
    "scienza": "scienziati ricerca ricercatori scoperta spazio nasa esa astronauti astronomi pianeta marte "
               "luna satellite fisica chimica biologia dna genetica fossili fossile dinosauri evoluzione cern "
               "telescopio asteroide cometa galassia buco nero universo specie archeologi archeologia "
               "neuroscienze cervello esperimento",
    "salute": "salute medici medico ospedale ospedali pazienti malattia malattie tumore tumori cancro cure "
              "vaccino vaccini virus influenza covid farmaco farmaci sanita ssn pronto soccorso alzheimer "
              "diabete cuore infarto ictus dieta alimentazione obesita oncologia terapia trapianto infermieri "
              "liste d attesa epidemia batteri",
    "ambiente": "clima climatico climatici cambiamento climatico ambiente ambientale inquinamento emissioni co2 "
                "rinnovabili fotovoltaico eolico siccita ghiacciai biodiversita plastica riciclo sostenibilita "
                "riscaldamento globale cop animali specie protette deforestazione smog transizione ecologica "
                "rifiuti oceani",
    "sport": "calcio serie a champions league europa league juventus juve inter milan atalanta "
             "allenatore gol partita campionato scudetto sinner tennis atp wta formula 1 f1 gran premio motogp "
             "bagnaia olimpiadi ciclismo giro d italia tour de france basket nba volley pallavolo sci nuoto rugby "
             "mondiali europei coppa italia calciomercato spalletti ancelotti nazionale azzurri pilota "
             "maratona atletica medaglia",
    "cultura": "libro libri romanzo scrittore scrittrice mostra museo musei arte artista teatro opera lirica "
               "premio strega poesia poeta letteratura filosofia unesco biennale editoria fumetto fumetti "
               "storico pittore scultura patrimonio",
    "spettacoli": "film cinema attore attrice regista serie tv netflix sanremo cantante canzone album concerto "
                  "tour musica televisione rai1 x factor grande fratello vip oscar festival di venezia "
                  "box office trailer reality conduttore conduttrice disney prime video rapper",
    "motori": "auto automobile automobili suv auto elettrica auto elettriche moto motori ibrida concessionari "
              "immatricolazioni stellantis fiat alfa romeo lancia maserati volkswagen bmw mercedes toyota tesla "
              "byd hyundai renault ducati salone dell auto crash test patente",
}


def stem(w: str) -> str:
    # stemming leggerissimo per l'italiano: governo/governi/governa -> govern
    if len(w) > 4 and w[-1] in "aeio":
        return w[:-1]
    return w


def build_kw():
    single, multi = defaultdict(list), defaultdict(list)
    # le frasi di piu parole vanno prima, cosi "serie tv" non diventa "serie" + "tv"
    for cat, blob in KEYWORDS.items():
        words = blob.split()
        phrases = [
            "intelligenza artificiale", "stati uniti", "casa bianca", "medio oriente", "regno unito",
            "piazza affari", "wall street", "debito pubblico", "busta paga", "assegno unico",
            "agenzia delle entrate", "palazzo chigi", "consiglio dei ministri", "forza italia",
            "legge di bilancio", "autonomia differenziata", "von der leyen", "commissione europea",
            "vigili del fuoco", "pronto soccorso", "liste d attesa", "cambiamento climatico",
            "riscaldamento globale", "specie protette", "transizione ecologica", "champions league",
            "europa league", "serie a", "formula 1", "gran premio", "giro d italia", "tour de france",
            "coppa italia", "premio strega", "serie tv", "x factor", "grande fratello",
            "festival di venezia", "box office", "prime video", "auto elettrica", "auto elettriche",
            "alfa romeo", "salone dell auto", "crash test", "buco nero", "dati personali",
        ]
        text = " ".join(words)
        for ph in phrases:
            if f" {ph} " in f" {text} ":
                multi[cat].append(ph)
                text = f" {text} ".replace(f" {ph} ", " ").strip()
        for w in text.split():
            single[cat].append(w)
    return single, multi


KW_SINGLE, KW_MULTI = build_kw()
WORD2CATS = defaultdict(set)
for _c, _ws in KW_SINGLE.items():
    for _w in _ws:
        WORD2CATS[_w].add(_c)


def classify_text(title: str, summary: str) -> str | None:
    score = Counter()
    for text, weight in ((norm(title), 2), (norm(summary), 1)):
        padded = f" {text} "
        for cat, phrases in KW_MULTI.items():
            for ph in phrases:
                if f" {ph} " in padded:
                    score[cat] += 2 * weight
        for w in text.split():
            for cat in WORD2CATS.get(w, ()):
                score[cat] += weight
    if not score:
        return None
    (best, pts), = score.most_common(1)
    return best if pts >= 2 else None


def classify_url(url: str) -> str | None:
    try:
        parts = [p for p in urlsplit(url).path.lower().split("/") if p]
    except ValueError:
        return None
    for seg in parts[:3]:
        seg = strip_accents(seg)
        if seg in PATH_CATS:
            return PATH_CATS[seg]
    return None


# ---------------------------------------------------------------- raggruppamento

STOP = set(norm("""
il lo la i gli le un uno una di a da in con su per tra fra e ed o ma se che chi cui non piu meno
del dello della dei degli delle al allo alla ai agli alle dal dallo dalla dai dagli dalle nel nello
nella nei negli nelle sul sullo sulla sui sugli sulle col coi come dove quando perche anche ancora
gia poi dopo prima oggi ieri domani sono e stato stata essere ha hanno ho avere fa fare dice detto
suo sua suoi sue loro questo questa questi queste quello quella ecco cosa cos chi nuovo nuova nuovi
video foto live diretta ultime ultima notizie news anni anno ore giorni mesi tutti tutto molto ecc
via sempre mai qui li la le lui lei noi voi ci vi si ne c l d s all dell nell sull un po
gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre
lunedi martedi mercoledi giovedi venerdi sabato domenica meteo previsioni previsione settimana weekend
oggi stasera stanotte domani ultim ora aggiornamento aggiornamenti
""").split())


def title_tokens(title: str) -> frozenset:
    toks = []
    for w in norm(title).split():
        if len(w) < 3 or w in STOP or w.isdigit():
            continue
        toks.append(stem(w))
    return frozenset(toks)


class DSU:
    MAX_GROUP = 25  # evita catene che fondono notizie diverse

    def __init__(self, n):
        self.p = list(range(n))
        self.size = [1] * n

    def find(self, x):
        while self.p[x] != x:
            self.p[x] = self.p[self.p[x]]
            x = self.p[x]
        return x

    def union(self, a, b):
        ra, rb = self.find(a), self.find(b)
        if ra == rb or self.size[ra] + self.size[rb] > self.MAX_GROUP:
            return
        lo, hi = min(ra, rb), max(ra, rb)
        self.p[hi] = lo
        self.size[lo] += self.size[hi]


def cluster(items: list[dict]) -> None:
    """Assegna item['k'] = id del gruppo (stessa notizia su testate diverse)."""
    toks = [title_tokens(it["t"]) for it in items]
    df = Counter(t for ts in toks for t in ts)
    limit = max(30, len(items) // 25)
    index = defaultdict(list)
    for i, ts in enumerate(toks):
        for t in ts:
            if df[t] <= limit:
                index[t].append(i)
    dsu = DSU(len(items))
    for i, ts in enumerate(toks):
        if len(ts) < 3:
            continue
        cand = Counter()
        for t in ts:
            for j in index.get(t, ()):
                if j > i:
                    cand[j] += 1
        for j, shared in cand.items():
            if shared < 3:
                continue
            if abs(items[i]["d"] - items[j]["d"]) > 36 * 3600:
                continue
            union = len(ts | toks[j])
            if union and shared / union >= 0.38:
                dsu.union(i, j)
    for i, it in enumerate(items):
        it["k"] = items[dsu.find(i)]["id"]


def drop_aggregator_duplicates(items: list[dict]) -> list[dict]:
    """Se una testata compare nello stesso gruppo sia col link diretto sia via Google News,
    tiene solo il link diretto."""
    direct = {(it["k"], it["src"]) for it in items if "news.google.com" not in it["u"]}
    return [it for it in items
            if "news.google.com" not in it["u"] or (it["k"], it["src"]) not in direct]


# ---------------------------------------------------------------- temi del momento

CAP_STOP = set("""
Il Lo La I Gli Le Un Uno Una E Ed O Ma Se Che Chi Non Per Con Da Di In Su Tra Fra Al Alla Allo Ai Agli Alle
Del Della Dello Dei Degli Delle Nel Nella Nei Sul Sulla Come Dove Quando Perché Perche Ecco Oggi Ieri Domani
Ora Anche Dopo Prima Cosa Così Cosi Tutto Tutti Questo Questa Video Foto Live Diretta Ultime Ultima Notizie
News Lunedì Martedì Mercoledì Giovedì Venerdì Sabato Domenica Gennaio Febbraio Marzo Aprile Maggio Giugno
Luglio Agosto Settembre Ottobre Novembre Dicembre Ansa ANSA VIDEO FOTO LIVE Italia Italiani Italiano Italiana
Mr Ok Sì No Ecco Bene Lui Lei Noi Voi Loro Mio Mia Suo Sua Nostro Nuovo Nuova Primo Prima Secondo Terzo
Dal Dalla Dai Ad Fino Senza Contro Verso Sono Stato Stata Era Ha Hanno Può Puo Va Vuole Dice Parla Spiega
Breaking Top Esclusivo Intervista Editoriale Commento Analisi Opinione Podcast Speciale Guida Oroscopo Meteo
""".split())
CAP_RE = re.compile(r"[A-ZÀ-Ý][\wÀ-ÿ'’\-]*")


def _cap_terms(title: str) -> tuple[set, set]:
    """Sequenze di parole con l'iniziale maiuscola (nomi propri, sigle).
    Restituisce (termini a meta titolo, termini a inizio titolo)."""
    words = re.findall(r"[\w\-]+", title)
    mid, start = set(), set()
    seq: list[str] = []
    seq_start = False

    def flush():
        nonlocal seq_start
        if seq:
            target = start if seq_start else mid
            target.add(" ".join(seq))
            if len(seq) > 1:
                target.add(seq[-1])
            seq.clear()
        seq_start = False

    for pos, w in enumerate(words):
        w = w.strip("-")
        is_cap = bool(CAP_RE.fullmatch(w)) and w not in CAP_STOP and len(w) > 2 and not w.isupper()
        is_acr = w.isupper() and 2 <= len(w) <= 5 and w not in CAP_STOP and not w.isdigit()
        if is_cap or is_acr:
            if not seq:
                seq_start = pos == 0
            seq.append(w)
        else:
            flush()
    flush()
    return mid, start


def trending(items: list[dict], now: int) -> list[dict]:
    recent = [it for it in items if now - it["d"] <= 12 * 3600 and not it.get("lo")]
    per_item = [(it, *_cap_terms(it["t"])) for it in recent]
    known = set().union(*(m for _, m, _ in per_item)) if per_item else set()
    srcs_by_term: dict[str, set] = defaultdict(set)
    for it, mid, start in per_item:
        for t in mid | (start & known):
            if 3 <= len(t) <= 40:
                srcs_by_term[t].add(it["src"])
    scored = [(t, len(s)) for t, s in srcs_by_term.items() if len(s) >= 3]
    scored.sort(key=lambda x: (-x[1], -len(x[0]), x[0]))
    out: list[dict] = []
    for t, n in scored:
        words = set(t.lower().split())
        if any(words & set(o["t"].lower().split()) for o in out):
            continue
        out.append({"t": t, "n": n})
        if len(out) >= 16:
            break
    return out


# ---------------------------------------------------------------- download

ACCEPT_FEED = "application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.8, */*;q=0.5"
# cortesia verso i siti: poche richieste insieme per sito, Google News una alla volta e distanziate
HOST_LIMIT = {"news.google.com": 1}
HOST_GAP = {"news.google.com": 2.5}
_host_sem: dict[str, threading.Semaphore] = {}
_host_last: dict[str, float] = {}
_host_lock = threading.Lock()


def prepare_hosts(tasks: list[dict]) -> None:
    for t in tasks:
        h = urlsplit(t["url"]).netloc
        _host_sem.setdefault(h, threading.Semaphore(HOST_LIMIT.get(h, 3)))
        _host_last.setdefault(h, 0.0)


def fetch_feed(task: dict) -> tuple[dict, bytes | None, dict]:
    """Scarica un feed presentandosi come lettore RSS. Se il sito rifiuta (401/403/429)
    il feed viene segnato come non raggiungibile: nessun tentativo di aggirare il blocco."""
    url = task["url"]
    host = urlsplit(url).netloc
    status = {"src": task["src"], "url": url, "ok": False, "n": 0, "ms": 0, "err": ""}
    body = None
    headers = {"User-Agent": READER_UA, "Accept": ACCEPT_FEED, "Accept-Language": "it-IT,it;q=0.9"}
    sem = _host_sem.get(host) or threading.Semaphore(3)
    with sem:
        gap = HOST_GAP.get(host, 0)
        if gap:
            with _host_lock:
                wait = _host_last.get(host, 0) + gap - time.time()
            if wait > 0:
                time.sleep(wait)
        t0 = time.time()
        for attempt in range(3):
            try:
                r = requests.get(url, headers=headers, timeout=TIMEOUT)
            except requests.RequestException as ex:
                status["err"] = type(ex).__name__
                time.sleep(1.5)
                continue
            if r.status_code == 406 and headers["Accept"] != "*/*":
                headers = dict(headers, Accept="*/*")  # negoziazione del formato, non un travestimento
                continue
            if r.status_code >= 500 and attempt < 2:
                status["err"] = f"HTTP {r.status_code}"
                time.sleep(1.5)
                continue
            if r.status_code >= 400:
                status["err"] = f"HTTP {r.status_code}"
                break
            body, status["err"] = r.content, ""
            break
        status["ms"] = int((time.time() - t0) * 1000)
        if gap:
            with _host_lock:
                _host_last[host] = time.time()
    return task, body, status


OUTLETS: dict[str, tuple[str, str]] = {}  # chiave nome testata -> (id fonte, nome)
OUTLET_ALIASES = {
    "agi agenzia italia": "agi", "rai news": "rainews", "rainews24": "rainews", "tgcom24 mediaset": "tgcom24",
    "fanpage it": "fanpage", "today it": "today", "libero quotidiano": "libero", "euronews italiano": "euronews",
    "hdblog it": "hdblog", "il sole 24 ore": "sole24ore", "repubblica": "repubblica", "corriere": "corriere",
    "gazzetta": "gazzetta", "il giornale": "ilgiornale", "open online": "open", "editoriale domani": "domani",
    "wired": "wired", "money it": "moneyit", "tom s hardware italia": "tomshw", "motor1 com": "motor1",
}


def outlet_key(name: str) -> str:
    k = norm(name)
    for suffix in (" it", " com", " online"):
        if k.endswith(suffix) and k[: -len(suffix)] in OUTLETS_RAW:
            return k[: -len(suffix)]
    return k


OUTLETS_RAW: set[str] = set()


def register_outlets(sources: list[dict]) -> None:
    for s in sources:
        if s.get("aggregator"):
            continue
        OUTLETS_RAW.add(norm(s["name"]))
        OUTLETS[norm(s["name"])] = (s["id"], s["name"])
    by_id = {s["id"]: s for s in sources}
    for alias, sid in OUTLET_ALIASES.items():
        if sid in by_id:
            OUTLETS[alias] = (sid, by_id[sid]["name"])


def parse_entries(task: dict, body: bytes, src_meta: dict, now: int, status: dict) -> list[dict]:
    fp = feedparser.parse(body)
    out = []
    for e in fp.entries:
        link = e.get("link") or ""
        if not link and e.get("links"):
            link = e["links"][0].get("href", "")
        title = clean_text(e.get("title", ""))
        if not link.startswith("http") or len(title) < 8:
            continue
        src_id, src_name = task["src"], src_meta["name"]
        if src_meta.get("aggregator"):
            # Google News: "Titolo - Testata"
            outlet = (e.get("source") or {}).get("title") or ""
            if not outlet and " - " in title:
                outlet = title.rsplit(" - ", 1)[1]
            if outlet and title.endswith(" - " + outlet):
                title = title[: -len(" - " + outlet)].strip()
            outlet = clean_text(outlet) or "Google News"
            known = OUTLETS.get(outlet_key(outlet))
            if known:
                src_id, src_name = known
            else:
                src_id = "gn-" + (norm(outlet).replace(" ", "-")[:40] or "varie")
                src_name = outlet
        summary = ""
        for cand in [e.get("summary", "")] + [c.get("value", "") for c in e.get("content") or []]:
            txt = clean_text(cand)
            if len(txt) > len(summary):
                summary = txt
            if len(summary) > SUMMARY_CHARS:
                break
        if src_meta.get("aggregator"):
            summary = ""
        elif norm(summary).startswith(norm(title)[:60]) and len(summary) < len(title) + 40:
            summary = ""
        summary = truncate(summary, SUMMARY_CHARS)
        ts = None
        for key in ("published_parsed", "updated_parsed", "created_parsed"):
            if e.get(key):
                try:
                    ts = calendar.timegm(e[key])
                    break
                except (TypeError, ValueError, OverflowError):
                    pass
        if ts is None or ts > now + 600:
            ts = now if ts is None else min(ts, now)
        cu = canon_url(link)
        item = {
            "id": hashlib.sha1(cu.encode()).hexdigest()[:12],
            "t": title,
            "s": summary,
            "u": cu,
            "src": src_id,
            "d": int(ts),
            "img": find_image(e),
        }
        cat = task.get("cat")
        item["_explicit"] = bool(cat)
        if not cat:
            cat = classify_url(cu) or classify_text(title, summary)
        item["c"] = cat or FALLBACK_CAT
        if task.get("region"):
            item["r"] = task["region"]
            item["lo"] = 1  # notizia locale: resta nella sezione della regione
        if task.get("topic"):
            item["lo"] = 1  # dalla ricerca di un argomento: compare nell'argomento e nella ricerca, non nelle sezioni generali
        item["_agg_region"] = bool(src_meta.get("aggregator") and (task.get("region") or task.get("topic")))
        item["_srcname"] = src_name
        out.append(item)
    if out and out[0]["_agg_region"]:
        out = sorted(out, key=lambda x: -x["d"])[:REGIONAL_AGG_MAX]
    for it in out:
        it.pop("_agg_region", None)
    status["n"] = len(out)
    status["ok"] = len(out) > 0 or bool(fp.entries)
    if not out and not status["err"]:
        status["err"] = "feed vuoto o non valido" if not fp.entries else "nessun articolo utilizzabile"
    return out


def load_prev(prev: str | None) -> dict:
    if not prev:
        return {}
    try:
        if prev.startswith("http"):
            r = requests.get(prev, timeout=TIMEOUT, headers={"User-Agent": READER_UA, "Cache-Control": "no-cache"})
            if r.status_code != 200:
                print(f"[prev] HTTP {r.status_code}: parto da zero", file=sys.stderr)
                return {}
            return r.json()
        with open(prev, encoding="utf-8") as f:
            return json.load(f)
    except Exception as ex:  # noqa: BLE001 - qualunque problema: si riparte puliti
        print(f"[prev] non leggibile ({ex}): parto da zero", file=sys.stderr)
        return {}


def merge(items_new: list[dict], prev: dict, now: int) -> tuple[list[dict], dict]:
    sources = dict(prev.get("sources") or {})
    by_id: dict[str, dict] = {}
    legacy = (prev.get("v") or 1) < 2  # i dati della versione 1 non distinguevano le notizie locali
    # 1) articoli precedenti ancora nella finestra
    for it in prev.get("items") or []:
        if now - it.get("d", 0) <= WINDOW_HOURS * 3600:
            if legacy and it.get("r"):
                it["lo"] = 1
            by_id[it["id"]] = it
    # 2) articoli nuovi: aggiornano titolo/sommario/immagine, conservano la data piu vecchia
    for it in items_new:
        old = by_id.get(it["id"])
        name = it.pop("_srcname")
        explicit = it.pop("_explicit")
        sources.setdefault(it["src"], {"n": name})
        sources[it["src"]]["n"] = name
        if old is None:
            it["_ex"] = explicit
            by_id[it["id"]] = it
            continue
        if explicit and not old.get("_ex"):
            old["c"] = it["c"]
            old["_ex"] = True
        for k in ("t", "u"):
            old[k] = it[k] or old.get(k, "")
        if len(it.get("s", "")) > len(old.get("s", "")):
            old["s"] = it["s"]
        if it.get("img") and not old.get("img"):
            old["img"] = it["img"]
        if it.get("r") and not old.get("r"):
            old["r"] = it["r"]
        if not it.get("lo"):
            old.pop("lo", None)  # compare anche in un feed nazionale
        old["d"] = min(old["d"], it["d"]) if old.get("d") else it["d"]
    items = sorted(by_id.values(), key=lambda x: -x["d"])[:MAX_ITEMS]
    for it in items:
        it.pop("_ex", None)
        if not it.get("img"):
            it.pop("img", None)
        if not it.get("s"):
            it.pop("s", None)
    used = {it["src"] for it in items}
    sources = {k: v for k, v in sources.items() if k in used}
    return items, sources


def topic_tasks(path: str) -> list[dict]:
    """Ricerche di Google News per gli argomenti di engine/argomenti.json: portano notizie
    anche su temi di nicchia che i feed generali non coprono."""
    try:
        with open(path, encoding="utf-8") as f:
            cfg = json.load(f)
    except (OSError, ValueError):
        return []
    out = []
    for a in cfg.get("argomenti", []):
        q = (a.get("q") or "").strip()
        if not q:
            continue
        url = ("https://news.google.com/rss/search?q=" + requests.utils.quote(q + " when:3d")
               + "&hl=it&gl=IT&ceid=IT:it")
        t = {"url": url, "src": "gnews", "topic": True}
        if a.get("cat"):
            t["cat"] = a["cat"]
        out.append(t)
    return out


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=os.path.join(HERE, "..", "site", "data"))
    ap.add_argument("--prev", default=os.environ.get("PREV_URL"))
    ap.add_argument("--feeds", default=os.path.join(HERE, "feeds.json"))
    ap.add_argument("--workers", type=int, default=20)
    args = ap.parse_args()

    with open(args.feeds, encoding="utf-8") as f:
        cfg = json.load(f)
    src_meta = {s["id"]: s for s in cfg["sources"]}
    register_outlets(cfg["sources"])
    tasks = [dict(fd, src=s["id"]) for s in cfg["sources"] for fd in s["feeds"]]
    tasks += topic_tasks(os.path.join(HERE, "argomenti.json"))
    prepare_hosts(tasks)
    # i feed di Google News per ultimi, cosi la loro coda lenta non trattiene gli altri
    tasks.sort(key=lambda t: "news.google.com" in t["url"])
    now = int(time.time())
    t0 = time.time()

    new_items: list[dict] = []
    statuses: list[dict] = []
    with ThreadPoolExecutor(max_workers=args.workers) as pool:
        for task, body, st in pool.map(fetch_feed, tasks):
            if body:
                try:
                    new_items.extend(parse_entries(task, body, src_meta[task["src"]], now, st))
                except Exception as ex:  # noqa: BLE001
                    st["ok"], st["err"] = False, f"parse: {type(ex).__name__}"
            statuses.append(st)

    prev = load_prev(args.prev)
    items, sources = merge(new_items, prev, now)
    # nome e sito delle fonti dirette dal file di configurazione
    for sid, meta in src_meta.items():
        if sid in sources:
            sources[sid] = {"n": meta["name"], "w": meta["site"]}
    cluster(items)
    items = drop_aggregator_duplicates(items)
    used = {it["src"] for it in items}
    sources = {k: v for k, v in sources.items() if k in used}
    trend = trending(items, now)

    os.makedirs(args.out, exist_ok=True)
    data = {
        "v": 2,
        "updated": now,
        "window": WINDOW_HOURS,
        "categories": CATEGORIES + [FALLBACK_CAT],
        "sources": sources,
        "trending": trend,
        "items": items,
    }
    with open(os.path.join(args.out, "news.json"), "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    ok = sum(1 for s in statuses if s["ok"])
    status = {
        "updated": now,
        "seconds": round(time.time() - t0, 1),
        "feeds_ok": ok,
        "feeds_total": len(statuses),
        "items": len(items),
        "new_items": len(new_items),
        "feeds": sorted(statuses, key=lambda s: (s["ok"], s["src"])),
    }
    with open(os.path.join(args.out, "status.json"), "w", encoding="utf-8") as f:
        json.dump(status, f, ensure_ascii=False, indent=1)

    print(f"Feed ok: {ok}/{len(statuses)} - articoli letti: {len(new_items)} - in archivio: {len(items)} "
          f"- gruppi: {len({i['k'] for i in items})} - {status['seconds']}s")
    for s in statuses:
        if not s["ok"]:
            print(f"  ✗ {s['src']:<18} {s['err']:<28} {s['url']}")
    size_kb = os.path.getsize(os.path.join(args.out, "news.json")) // 1024
    with_img = sum(1 for i in items if i.get("img"))
    with_sum = sum(1 for i in items if i.get("s"))
    print(f"news.json: {size_kb} KB - con immagine {with_img} - con sommario {with_sum} - fonti {len(sources)}")
    groups = Counter(i["k"] for i in items)
    print("Gruppi piu grandi:")
    for k, n in groups.most_common(4):
        members = [i for i in items if i["k"] == k]
        print(f"  [{n}] " + " | ".join(f"{m['src']}: {m['t'][:70]}" for m in members[:4]))
    print("Esempi:")
    for it in items[:3]:
        print("  " + json.dumps(it, ensure_ascii=False)[:400])
    by_cat = Counter(i["c"] for i in items)
    print("Categorie:", ", ".join(f"{k} {v}" for k, v in by_cat.most_common()))
    print("Temi:", ", ".join(f"{t['t']} ({t['n']})" for t in trend))
    if ok == 0:
        print("Nessun feed raggiungibile: non pubblico dati vuoti.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
