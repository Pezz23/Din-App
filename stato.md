# DIN — Stato del progetto

> Aggiornato al: 2026-12-04 · Versione app istruttori: **1.02.71** (in produzione su `app.dinitalia.it`, Vercel)
> Regole di lavoro e architettura: [CLAUDE.md](CLAUDE.md)

---

## ▶ Ripresa sessione — DA QUI

**Giro 1.03 con il reparto App di AroS (dal 17/12/2026):** si lavora sulla copia `~/Desktop/CW/App/din-app/`, ramo `pezz/giro-1.03`; SPEC, piano e registro in `.pezz/` di quella copia (fuori da git); stato del giro in `AroS/esperimenti/din/app.md`. Rilascio 1.03.01 (esami e stati dell'allievo: REV-001, 003, 004 e lotti 3.1-3.3) pronto, in attesa del sì di Mattia.

Ultima sessione: 2026-12-04. Avviso aggiornamenti online su entrambe le app (Lotto A ✅).

**Prossimo passo — in attesa di Mattia:**
1. **Query Supabase (punto 0.5)**: Mattia le esegue nel SQL Editor e incolla il risultato. Decidono l'urgenza del Lotto 1 e il contenuto del Lotto 4.

**Prossimo passo — Claude, appena Mattia dà il via (nessun impatto sugli utenti):**
2. **Lotto 0, pulizia repo**: prima 0.1b su DIN-Autoscuole (dipendenza Supabase), poi 0.1–0.3. Verificare `npm run build` prima di ogni push.

**Poi:** Lotto 1 (1000 righe, v1.02.72) → Lotto 2 (ErrorBoundary) → Lotto 3 (errori nei salvataggi) → Lotto 4 (RLS/connessioni, test su entrambe le app) → Lotti 5–6.

**Decisioni prese da non rimettere in discussione:**
- Accessi di Daniele a GitHub/Vercel/landing: **restano per ora** (scelta di Mattia). Rimosso solo da Supabase.
- Chiave `service_role`: Daniele al 99% non l'ha mai avuta → nessuna rotazione delle chiavi per ora.
- Avviso: testo nel codice (costante `AVVISO`), non tabella Supabase.

---

## Ecosistema

| Progetto | Repo | Dominio | Hosting |
|---|---|---|---|
| Landing | condiviso con Daniele (progetto Vercel di Mattia) | www.dinitalia.it | Vercel |
| App istruttori | `Pezz23/Din-App` (questo) | app.dinitalia.it | Vercel (rollback istantaneo) |
| App autoscuole | `Pezz23/DIN-Autoscuole` (`~/Desktop/CW/Github/DIN-Autoscuole`) | autoscuola.dinitalia.it | GitHub Pages (rollback = revert + redeploy) |

Le due app condividono **lo stesso progetto Supabase**: ogni modifica a DB/RLS va testata su entrambe.

## Situazione generale (analisi 2026-11-30)

- App online e funzionante; build locale OK; il locale è allineato a `origin/main` (pull del commit `9a3ad98`).
- Daniele Benzi **non lavora più sul progetto**: Mattia è l'unico sviluppatore (ma Daniele conserva per ora gli accessi GitHub/Vercel/landing).
- Utenti reali: ~10–15 istruttori (dicembre 2026), adozione inattesa → **nessun disservizio ammesso**.
- Utenti in crescita → priorità a stabilità, integrità dei dati e privacy prima di nuove feature.

---

## Lotti di produzione

Ogni lotto è un rilascio separato: modifica → test di Mattia in `npm run dev` → `npm run build` → commit → push.
Dentro un lotto si procede **un fix alla volta**. Testare solo con un **account istruttore di prova** (`npm run dev` usa il DB di produzione).

### Lotto A — Avviso aggiornamenti in entrambe le app · din-app v1.02.71
- [x] A.1 din-app: `AvvisoBanner` sotto l'header (costante `AVVISO` in App.jsx) — X = chiude fino alla prossima apertura, "Non mostrare più" = permanente (localStorage)
- [x] A.2 DIN-Autoscuole: `src/components/AvvisoBanner.jsx` in cima a `<main>`
- [x] A.3 Testato da Mattia, online il 2026-12-04 (din-app `f752304`, autoscuole `ce772b5`)
- Per togliere/cambiare l'avviso: modificare `AVVISO` (cambiare `id` per un nuovo messaggio) in entrambe le app + deploy

### Lotto 0 — Messa in sicurezza repo e accessi (nessun impatto sull'app)
- [ ] 0.1 Togliere `din-app/node_modules` dal tracking git (`git rm -r --cached`), i file restano sul disco
- [ ] 0.1b **DIN-Autoscuole, PRIMA di qualsiasi pulizia lì**: `@supabase/supabase-js` è dichiarata solo nel `package.json` di root e la build funziona grazie a `node_modules` di root committata → aggiungerla a `din-autoscuole/package.json`, poi togliere `node_modules` di root dal tracking
- [ ] 0.2 Togliere `din-app/.env` dal tracking e aggiungere `.env` a `.gitignore`
- [ ] 0.3 Rimuovere il workflow GitHub Pages inutilizzato (`.github/workflows/deploy.yml`) e `din-app/public/CNAME`: il dominio punta a Vercel
- [~] 0.4 Accessi di Daniele: ✅ rimosso da Supabase · ⏸ GitHub/Vercel/landing **rimandati per scelta di Mattia (2026-12-04)** — non riproporre finché Mattia non lo chiede
- [ ] 0.5 **(Mattia, manuale)** Eseguire nel SQL Editor di Supabase e mandare il risultato a Claude:
  ```sql
  select tablename, rowsecurity from pg_tables where schemaname='public';
  select tablename, policyname, cmd, qual, with_check from pg_policies where schemaname='public';
  select instructor_id, count(*) from guides   group by 1 order by 2 desc limit 5;
  select instructor_id, count(*) from students group by 1 order by 2 desc limit 5;
  select instructor_id, count(*) from exams    group by 1 order by 2 desc limit 5;
  ```
- [ ] 0.6 **(Mattia, manuale)** Verificare il piano Supabase e i backup (giornalieri / ripristino a un momento preciso)

### Lotto 1 — Limite 1000 righe · v1.02.72 · 🔴 urgente
Problema: `loadData()` e i refetch `fresh` in `handleSaveExam`, `handleSaveStudent`, `handleUpdateStudent` e nel salvataggio delle guide leggono senza paginazione. Oltre le 1000 righe PostgREST tronca, e le guide **più recenti** spariscono senza avviso (sono ordinate dalla più vecchia).
- [ ] 1.1 Helper `fetchAll(query)` che legge a blocchi di 1000 con `.range()`
- [ ] 1.2 Usarlo in `loadData()` e in tutti i refetch `fresh`
- Test: login con l'account di prova → dashboard, liste e conteggi identici a prima; creare/modificare guida, esame e allievo

### Lotto 2 — Schermo bianco in caso di errore · v1.02.73
- [ ] 2.1 Componente `ErrorBoundary` attorno ad `<App/>`: messaggio in italiano + pulsante "Ricarica"
- Test: forzare temporaneamente un errore in dev → appare il messaggio, non lo schermo bianco

### Lotto 3 — Scritture senza controllo errori · v1.02.74+ (un fix per versione)
Stesso schema del bug storico `handleUpdate*`: la UI si aggiorna anche se Supabase rifiuta la scrittura.
- [x] 3.1 (1.03.01) `handleSetStato`: controllare `error` prima di `setStudents`
- [x] 3.2 (1.03.01) `handleSaveExam`: update `stato:"Prenotato"` dell'allievo senza controllo
- [x] 3.3 (1.03.01) Registrazione esito: update `stato:"Promosso"` dell'allievo senza controllo
- [ ] 3.4 `ConnectionRequests.respond`: controllare entrambe le scritture e mostrare un errore; non collegare la scuola se l'aggiornamento della richiesta fallisce
- [ ] 3.5 `linkPendingInvites`: gestire gli errori (ora fallisce in silenzio)
- [ ] 3.6 Audit finale di tutti gli handler `handle*` rimasti

### Lotto 4 — Sicurezza connessioni autoscuola · dipende dall'esito di 0.5
- [ ] 4.1 L'istruttore scrive da solo `instructors.school_id`: se la RLS lo permette liberamente, potrebbe collegarsi a qualsiasi autoscuola. Soluzione possibile: funzione SQL / trigger che accetta `school_id` solo se esiste una `connection_requests` approvata
- [ ] 4.2 `linkPendingInvites` usa `ilike` sull'email: i caratteri `_` e `%` fanno da jolly → usare un confronto esatto su email normalizzata (minuscolo)
- [ ] 4.3 Verificare che le policy di `instructor_invites` mostrino all'istruttore solo gli inviti con la sua email

### Lotto 5 — Performance · v1.02.7x
- [ ] 5.1 Caricare `xlsx` solo al momento dell'export (`import()` dinamico): il JS iniziale passa da circa 800 kB a meno
- [ ] 5.2 Aggiornamento minore di `@supabase/supabase-js` (2.110 → 2.120), dopo i lotti 1–3
- Nota: la vulnerabilità di `xlsx` segnalata da `npm audit` riguarda la lettura di file; l'app li scrive soltanto, quindi non è sfruttabile

### Lotto 6 — Processo (dopo i lotti 1–3)
- [ ] 6.1 Lavorare su branch → anteprima Vercel → merge su `main` solo dopo il test
- [ ] 6.2 Valutare un progetto Supabase di staging, per non testare sul DB di produzione

---

## In standby (non riprendere senza richiesta esplicita)

### Card "Attività Economica" (Dashboard)
- Causa standby: async in IIFE inline bloccava lo state React
- Infrastruttura pronta: `tariffa_oraria`, `obiettivo_annuale`, `last_reset` su `instructors`
- Sezione nascosta in `Profile` con `{false && (...)}`
- Domande aperte: 1) donut chart per l'obiettivo annuale o versione semplificata? 2) tasto "Reset" nella card o nel Profilo?

### Vademecum istruttore nella guida
- Riquadro collassabile in `NewGuide` con linee guida per l'istruttore; contenuto da definire

### Anonimizzazione dati allievi (GDPR)
- Dopo X mesi da Promosso/Interrotto, sostituire i dati personali con "Allievo X"
- Domande aperte: trigger (manuale/automatico?), periodo, stati, campi da anonimizzare

### LegalProtection
- Pagina WIP per la tutela legale degli istruttori (non privacy); scope da definire

---

## To-do prodotto (dopo i lotti)

- [ ] **UI connessioni autoscuola↔istruttore**: `ConnectionRequests` (approva/rifiuta in Dashboard) esiste già. Manca una vista delle connessioni attive / scollegamento. Il lato autoscuola che crea gli inviti non è in questo repo: chiarire dove vive ora che Daniele è uscito
- [ ] **Feedback utenti**: form nell'app → tabella `feedback` Supabase → esportabile
- [ ] **Informativa privacy**: aggiungere il CF di Davide Figini quando disponibile
- [ ] **`bell` in `Ico`**: tenere per notifiche future (es. scadenza foglio rosa)

---

## Fatto (storico recente)

- [x] Flusso invito autoscuola: `?invite_email` / `invite_nome` / `invite_cognome` pre-compilano la registrazione; `linkPendingInvites` crea `connection_requests` al login; refresh automatico delle richieste (commit Daniele 23/07 e 27/07)
- [x] StudentsList: ordine alfabetico per cognome; display "Cognome Nome" ovunque (v1.02.70)
- [x] ExamsList: esami futuri "In programma" tappabili → EditExam per eliminazione (v1.02.70)
- [x] Export: "Intervallo personalizzato" e toggle "Escludi In programma" (v1.02.68-69)
- [x] Warning esame duplicato in `NewExam` (v1.02.67)
- [x] Doppio salvataggio: guard `saving.current` + `isSaving` locale (v1.02.66)
- [x] AuthScreen: città obbligatoria, informativa privacy con checkbox
- [x] Vercel Web Analytics; `user-select: none`; impostazioni economiche nascoste nel Profile
- [x] Dashboard "Esami Prog." + modifica guida inline; status futuro "in_programma"; motivo bocciatura obbligatorio; filtri avanzati ExamsList

---

## Note operative

- Vercel Analytics: attivare il toggle su Vercel Dashboard → progetto → Analytics (se non già fatto)
- Quando nasce la società, aggiornare il titolare nell'informativa privacy
