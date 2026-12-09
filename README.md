# Edicola

Aggregatore di notizie in lingua italiana, per argomento. Si apre dal browser e si installa sulla schermata Home del telefono come un'app.

**App:** https://funes270.github.io/edicola/

## Cosa fa

- Raccoglie ogni 20 minuti i feed RSS di oltre 30 testate italiane (agenzie, quotidiani nazionali, tv, siti tematici), le redazioni regionali ANSA e Google News Italia, che porta con sé decine di altre testate.
- Ordina le notizie in 12 categorie (cronaca, politica, economia, mondo, tecnologia, scienza, salute, ambiente, sport, cultura, spettacoli, motori) e per regione.
- Riconosce la stessa notizia ripresa da più testate e la mostra una volta sola, con il confronto tra le fonti.
- Calcola «di cosa si parla»: i nomi e i temi citati da più testate nelle ultime 12 ore.

Nell'app:

- **Per te**: le categorie che segui, i tuoi argomenti e la tua regione.
- **Prima pagina**: le notizie riprese da più testate nelle ultime ore.
- **Argomenti personali**: un nome e delle parole (`juventus, juve, bianconeri`), con esclusioni, asterisco per le parole che iniziano così (`vaccin*`) e limite a una categoria. Ogni argomento diventa una sezione con il contatore delle notizie nuove.
- **Ricerca** in tutto l'archivio di 3 giorni, con frasi esatte tra virgolette e parole da escludere col meno.
- **Salvati**, notizie già lette, scelta delle testate da nascondere, tema chiaro/scuro, dimensione del testo, immagini spegnibili, backup ed esportazione delle impostazioni.
- Funziona offline con le ultime notizie scaricate; tasti rapidi sul computer (`/` cerca, `j` `k` scorrono, `o` apre, `s` salva).

Le impostazioni restano nel browser di chi usa l'app: niente account, niente tracciamento.

## Come funziona

```
.github/workflows/aggiorna.yml   ogni 20 minuti: scarica i feed e pubblica su GitHub Pages
engine/feeds.json                elenco delle testate e dei feed
engine/fetch.py                  motore: download, pulizia, categorie, raggruppamento, temi
site/                            l'app (HTML, CSS, JavaScript, service worker)
site/data/news.json              prodotto dal motore a ogni giro (non è nel repository)
```

Il motore legge anche il `news.json` già pubblicato, così ogni notizia resta in archivio per 72 ore anche quando esce dal feed della testata. `site/data/status.json` dice quali feed hanno risposto all'ultimo giro; lo stesso stato si vede nell'app, in Impostazioni.

## Modifiche frequenti

- **Aggiungere una testata**: aggiungi una voce in `engine/feeds.json` con `id`, `name`, `site` e uno o più `feeds`. Con `"cat"` forzi la categoria di un feed di sezione, con `"region"` lo assegni a una regione.
- **Cambiare la frequenza**: modifica la riga `cron` in `.github/workflows/aggiorna.yml`.
- **Aggiornare a mano**: scheda *Actions* → *Aggiorna notizie* → *Run workflow*.

GitHub sospende le attività pianificate dei repository senza commit da 60 giorni: il workflow fa da sé un piccolo commit ogni 45 giorni per restare attivo.

## Note sui contenuti

Il motore si presenta come lettore RSS (`EdicolaRSS`), fa poche richieste per sito e distanzia quelle a Google News. Se una testata rifiuta i lettori automatici, il suo feed risulta «non raggiungibile» nello stato del servizio e non viene aggirato: le sue notizie possono comunque arrivare tramite Google News.


Edicola mostra solo titolo, sommario e immagine che ciascuna testata pubblica nel proprio feed RSS, sempre con il link all'articolo originale. I contenuti restano dei rispettivi editori.
