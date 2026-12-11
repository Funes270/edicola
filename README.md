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
- **La mia edicola**: le notizie divise per ciascuna preferenza (argomenti, categorie, regione), una sezione sotto l'altra nell'ordine che scegli.
- **Ordine delle sezioni**: in Argomenti trascini le sezioni o usi le frecce; l'ordine vale per le schede in alto, il menu e «La mia edicola».
- **Prima pagina**: le notizie riprese da più testate nelle ultime ore.
- **Argomenti personali**: un nome e delle parole (`juventus, juve, bianconeri`), con esclusioni, asterisco per le parole che iniziano così (`vaccin*`) e limite a una categoria. Ogni argomento diventa una sezione con il contatore delle notizie nuove.
- **Ricerca** in tutto l'archivio di 3 giorni, con frasi esatte tra virgolette e parole da escludere col meno.
- **Salvati**, notizie già lette, scelta delle testate da nascondere, tema chiaro/scuro, dimensione del testo, immagini spegnibili, backup ed esportazione delle impostazioni.
- Funziona offline con le ultime notizie scaricate; tasti rapidi sul computer (`/` cerca, `j` `k` scorrono, `o` apre, `s` salva).

Le impostazioni restano nel browser di chi usa l'app: niente account, niente tracciamento.

## Come funziona

```
.github/workflows/aggiorna.yml   scarica i feed, pubblica su GitHub Pages e prenota il giro successivo
engine/feeds.json                elenco delle testate e dei feed
engine/fetch.py                  motore: download, pulizia, categorie, raggruppamento, temi
site/                            l'app (HTML, CSS, JavaScript, service worker)
site/data/news.json              prodotto dal motore a ogni giro (non è nel repository)
```

Il motore legge anche il `news.json` già pubblicato, così ogni notizia resta in archivio per 72 ore anche quando esce dal feed della testata. `site/data/status.json` dice quali feed hanno risposto all'ultimo giro; lo stesso stato si vede nell'app, in Impostazioni.

## Modifiche frequenti

- **Argomenti di nicchia**: in `engine/argomenti.json` ogni voce è una ricerca su Google News fatta a ogni giro (fino a 40 notizie degli ultimi 3 giorni). Queste notizie compaiono negli argomenti e nella ricerca, non nelle sezioni generali. Aggiungi qui i temi che i feed generali coprono poco.

- **Aggiungere una testata**: aggiungi una voce in `engine/feeds.json` con `id`, `name`, `site` e uno o più `feeds`. Con `"cat"` forzi la categoria di un feed di sezione, con `"region"` lo assegni a una regione.
- **Ritmo degli aggiornamenti**: ogni giro, finito il lavoro, prenota il successivo, che parte circa 20 minuti dopo. Le esecuzioni pianificate di GitHub non sono puntuali (a volte saltano per ore), quindi la pianificazione oraria serve solo a far ripartire la catena se si interrompe. Per far aspettare il giro prenotato senza tenere occupata una macchina di GitHub: *Settings → Environments → ritmo → Wait timer: 18*. Senza questa regola l'attesa avviene dentro il job, con lo stesso risultato.
- **Cambiare la frequenza**: cambia i 17 minuti del job `attesa` (e il Wait timer dell'ambiente `ritmo`).
- **Aggiornare a mano**: scheda *Actions* → *Aggiorna notizie* → *Run workflow*.

GitHub sospende le attività pianificate dei repository senza commit da 60 giorni: il workflow fa da sé un piccolo commit ogni 45 giorni per restare attivo.

## Note sui contenuti

Il motore si presenta come lettore RSS (`EdicolaRSS`), fa poche richieste per sito e distanzia quelle a Google News. Se una testata rifiuta i lettori automatici, il suo feed risulta «non raggiungibile» nello stato del servizio e non viene aggirato: le sue notizie possono comunque arrivare tramite Google News.


Edicola mostra solo titolo, sommario e immagine che ciascuna testata pubblica nel proprio feed RSS, sempre con il link all'articolo originale. I contenuti restano dei rispettivi editori.
