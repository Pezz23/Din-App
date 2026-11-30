# DIN — Drive Instructor Network

PWA mobile-first per istruttori di guida in Italia: gestione allievi, guide (lezioni) ed esami, profilo professionale con codice DIN e certificazioni di carriera. **L'app è in produzione con utenti reali: nessuna modifica deve bloccarla.**

- Produzione: https://app.dinitalia.it (Vercel, regione fra1)
- Repo: `Pezz23/Din-App` — unico sviluppatore: Mattia (Pezz23)
- Stato, to-do e lotti di lavoro: [stato.md](stato.md) — **leggerlo a inizio sessione e aggiornarlo a fine lavoro**

## Stack

- React 18 + Vite 5, JavaScript (niente TypeScript, niente test automatici, niente linter)
- Supabase: Auth + PostgreSQL con RLS (`@supabase/supabase-js`)
- `xlsx` (SheetJS) solo per export Excel (sola scrittura)
- `@vercel/analytics`
- Font Google (Barlow, Barlow Condensed, DM Sans) importati nel CSS inline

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
5. **Git**: Claude fa solo commit, il push lo fa Mattia (GitHub Desktop). Ogni push su `main` va in produzione su Vercel: prima di ogni commit servono il test in `npm run dev` da parte di Mattia e una `npm run build` senza errori.
6. Lingua: UI, codice di dominio e comunicazione in **italiano**.
7. Mai chiedere API key o segreti in chat.

## Note legali / prodotto

- Titolare del trattamento nell'informativa privacy: Davide Figini (CF ancora da aggiungere). Da aggiornare quando nasce la società.
- La parte autoscuola (inviti, `connection_requests`) è stata sviluppata da un ex collaboratore che non lavora più sul progetto. Il lato autoscuola che crea gli inviti non è in questo repo.
