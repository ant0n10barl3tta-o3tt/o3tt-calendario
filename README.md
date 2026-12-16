# O3TT Gare — prototipo PWA

## Anteprima PC
Dalla cartella del progetto: `python -m http.server 8000 --directory public`, poi aprire http://localhost:8000. Nessuna gara fittizia inclusa.

## Pubblicazione su iPhone
1. Creare un repository GitHub pubblico, ramo main, caricare tutto il contenuto dello ZIP (inclusa .github).
2. In Settings > Pages, scegliere GitHub Actions come Source.
3. In Actions > Calendario FITri > Run workflow, avviare il workflow. Aprire l'indirizzo Pages pubblicato, da Safari su iPhone, Condividi > Aggiungi alla schermata Home.
4. Verificare che il log della sincronizzazione sia riuscito e che il calendario sia corretto confrontandolo con myFITri. GitHub Actions può eseguire i job in ritardo; nessuna garanzia di orario. La configurazione tenta le 00:05 e 12:00 italiane. Non sono implementati retry a 30 minuti né push.

## Stato connettore
Il portale ufficiale rende dinamicamente i dati. Il parser Playwright è sperimentale, NON verificato sul portale live; tenta la lettura delle righe di una tabella pubblica. Filtri di stagione, paginazione, dettagli evento, macroarea, categorie, identificativi stabili e annullamenti non sono ancora validati. La sincronizzazione può fallire o essere incompleta. Non aggira autenticazione o restrizioni; verificare condizioni d'uso prima dell'automazione. Conserva i dati precedenti in caso di errore e non elimina gare scomparse. Le variazioni non generano notifiche. Non è stato pubblicato alcun servizio cloud.

## Formato importazione manuale
JSON con `updatedAt` ISO (data dell'acquisizione effettiva), `partial` booleano, `events` array. Ogni evento: `id` stringa stabile, `title`, `date` YYYY-MM-DD, `endDate` opzionale, `place`, `region`, `discipline` array, `types` array, `categories` array (MC CU ES RA YA YB JU U23), `deadline` YYYY-MM-DD, `registrationOpen` booleano se noto, `formula` array, `status`, `url`. Omettere campi non noti. Importare esclusivamente dati verificati su FITri. L'importazione resta sul dispositivo; una successiva sincronizzazione valida la sostituisce.

I promemoria ICS sono esportabili per singola gara e richiedono importazione nel calendario del dispositivo, che potrebbe non rispettare tutti gli avvisi. Sono giornalieri e non tengono conto dell'orario esatto. Non si aggiornano dopo l'importazione. Filtri e preferiti sono locali, non sincronizzati fra dispositivi.
