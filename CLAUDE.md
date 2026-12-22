# DIN — Drive Instructor Network

PWA mobile-first per istruttori di guida in Italia: gestione allievi, guide (lezioni) ed esami, profilo professionale con codice DIN e certificazioni di carriera. **L'app è in produzione con utenti reali: nessuna modifica deve bloccarla.**

- Produzione: https://app.dinitalia.it (Vercel, regione fra1)
- Repo: `Pezz23/Din-App` — unico sviluppatore: Mattia (Pezz23)
- Utenti reali: ~10–15 istruttori (dic 2026), in crescita
- Stato, to-do e lotti di lavoro: [stato.md](stato.md) — **a inizio sessione leggere la sezione "▶ Ripresa sessione"; a fine lavoro aggiornarla**

## Ecosistema DIN (3 repo, dominio dinitalia.it)

| Progetto | Percorso locale | Dominio | Hosting |
|---|---|---|---|
| App istruttori (questo) | `~/Desktop/CW/Github/Din-App` | app.dinitalia.it | Vercel — rollback istantaneo da Deployments → "Promote" |
| App autoscuole | `~/Desktop/CW/Github/DIN-Autoscuole` (app in `din-autoscuole/`) | autoscuola.dinitalia.it | GitHub Pages (workflow `deploy.yml`) — rollback = revert + rebuild di 1–2 min |
| Landing | repo condiviso | www.dinitalia.it | Vercel (account di Mattia) |

- Le due app usano **lo stesso progetto Supabase**: ogni modifica a tabelle o RLS va testata su **entrambe**. Al database si possono solo **aggiungere** tabelle/colonne: mai rinominare né eliminare.
- DIN-Autoscuole: React + Vite, multi-file (`src/pages/*`, `src/components/*`, `src/lib/supabase.js`). Il `.env` locale è una copia di quello di din-app. ⚠️ `@supabase/supabase-js` è dichiarata solo nel `package.json` di root, non in `din-autoscuole/package.json`: sistemarla prima di togliere `node_modules` di root dal repo (stato.md, 0.1b).

## Avviso agli utenti

Entrambe le app mostrano un banner (X = chiude fino alla prossima apertura; "Non mostrare più" = permanente, in localStorage):
- din-app: costante `AVVISO` in `App.jsx` (subito prima di `export default function App`)
- DIN-Autoscuole: costante `AVVISO` in `din-autoscuole/src/components/AvvisoBanner.jsx`

Per un nuovo messaggio cambiare `testo` **e** `id`; per toglierlo `AVVISO = null`. Serve un deploy di entrambe le app.

## Stack

- React 18 + Vite 5, JavaScript (niente TypeScript, niente test automatici, niente linter)
- Supabase: Auth + PostgreSQL con RLS (`@supabase/supabase-js`)
- `xlsx` (SheetJS) solo per export Excel (sola scrittura)
- `@vercel/analytics`
- Caratteri serviti dall'app con `@fontsource` (Barlow Condensed 600-800, DM Sans 400-600, solo latino), importati in `src/main.jsx`: niente Google Fonts (dal 22/12/2026, giro 1.03)

## Struttura

```
din-app/
  src/App.jsx      ← TUTTA l'app (~4150 righe): componenti, stili, logica, root component
  src/supabase.js  ← client Supabase (legge VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY)
  src/main.jsx     ← entry React
  public/          ← icone PWA, manifest.json
  vercel.json      ← rewrite SPA verso index.html
  .env             ← variabili Supabase locali (NON committare)
```

`App.jsx` è un file unico per scelta. Non spezzarlo e non fare refactoring ampi senza richiesta esplicita.

Sezioni principali di `App.jsx`: tema `T` e costanti, `APP_VERSION` (circa riga 40), componenti UI condivisi (`Ico`, `ScreenTitle`, …), schermate (`Dashboard`, `StudentsList`, `NewGuide`, `NewExam`, `EditExam`, `ExamsList`, `Profile`, `AuthScreen`, `ResetPassword`, …), poi `export default function App()` con sessione, caricamento dati (`loadInstructor`, `loadData`) e tutti gli handler `handle*`.

## Database (Supabase)

Tabelle usate dal frontend: `instructors`, `students`, `exams`, `guides`, `connection_requests`, `instructor_invites`, `driving_schools` (solo join).

- `loadData()` legge `students`/`exams`/`guides` **senza filtro `instructor_id`**: l'isolamento tra istruttori dipende interamente dalle policy RLS. Non disattivare mai RLS.
- Gli insert impostano sempre `instructor_id`.
- Le query senza paginazione si fermano a **1000 righe** (limite PostgREST): vedi Lotto 1 in stato.md.

## Comandi

```bash
cd din-app
npm run dev      # sviluppo locale → ATTENZIONE: usa il database di PRODUZIONE (.env)
npm run build    # build di controllo
# Nota: `din-app/node_modules` è tracciata in git (storico). Dopo un `npm install` (servono i pacchetti @fontsource)
# git vede tolti i binari Linux di esbuild e rollup: rimettili (da qui, dentro din-app/) con `git checkout HEAD -- node_modules`
# e committa solo package.json e package-lock.json.
```

Il test locale scrive sul DB di produzione: testare **solo con un account istruttore di prova**, mai con account di utenti reali.

## Regole di lavoro

1. **Un fix alla volta**, piccolo e verificabile. Niente refactoring o feature grandi prima di chiudere i fix aperti.
2. **Leggere il sorgente prima di intervenire**: stato.md e la memoria possono essere disallineati dal codice.
3. **Versionamento**: a ogni rilascio aggiornare solo `APP_VERSION` in `App.jsx` (formato `1.02.XX`). Niente file snapshot `App-1.02.XX.jsx`: la storia è in git.
4. **Ogni scrittura su Supabase controlla `error`** prima di aggiornare lo state React. Mai `setState` senza scrittura confermata (bug storico ricorrente). Pattern:
   ```js
   const {data, error} = await supabase.from("tabella").update({...}).eq("id", id).select().single();
   if(error || !data){ showToast("Errore — riprova", T.red); return; }
   setState(p => p.map(x => x.id === data.id ? data : x));
   ```
5. **Flusso di rilascio** (ogni push su `main` va subito in produzione):
   modifica → `npm run build` senza errori → test di Mattia in `npm run dev` (anche `-- --host` per provare da telefono) → commit → push **solo quando Mattia lo chiede esplicitamente** → verifica che la nuova versione sia online (cercare `APP_VERSION` nel bundle live).
   Un lotto per deploy, preferibilmente la sera (gli istruttori usano l'app di giorno). Nei commit non includere `.DS_Store` né file in `node_modules`.
   **Con il reparto App di AroS (dal giro 1.03, Mattia 17/12/2026):** il lavoro si fa sulla copia `~/Desktop/CW/App/din-app/`, ramo `pezz/<tema>`, senza `.env`. Push: **sì, solo così** — merge `--ff-only` del ramo su `main` e push di `main` (= produzione), solo con il sì di Mattia in chat al cancello di consegna di quel rilascio, di sera, un lotto per rilascio (niente anteprima: decisione D4 B del 17/12/2026); poi verifica di `APP_VERSION` nel bundle online e prova di Mattia con un account istruttore di prova; se qualcosa non va, Vercel → Promote della versione prima. Mai `--force`, mai push di altri rami, mai altri repo.
6. Lingua: UI, codice di dominio e comunicazione in **italiano**.
7. Mai chiedere API key o segreti in chat.

## Note legali / prodotto

- Titolare del trattamento nell'informativa privacy: Davide Figini (CF ancora da aggiungere). Da aggiornare quando nasce la società.
- La parte autoscuola (inviti, `connection_requests`, repo DIN-Autoscuole) è stata sviluppata da Daniele Benzi, che non lavora più sul progetto. Per scelta di Mattia conserva per ora gli accessi a GitHub, Vercel e landing (è stato rimosso solo da Supabase): non riproporre la revoca finché Mattia non lo chiede.
