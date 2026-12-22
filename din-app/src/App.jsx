import { useState, useEffect, useRef, useId, isValidElement, cloneElement, Children } from "react";
import { supabase } from "./supabase";
import { Analytics } from "@vercel/analytics/react";

/* ─── GLOBAL STYLES ─────────────────────────────────────────────────────────── */
const G = `
*{box-sizing:border-box;margin:0;padding:0;-webkit-tap-highlight-color:transparent}
button,[role=button]{user-select:none;-webkit-user-select:none}
html,body{background:#0A0E1A;font-family:'DM Sans',sans-serif;color:#F0F4FF;height:100%;overscroll-behavior:none;overflow:hidden}
#root{height:100%;overflow:hidden}
.auth-scroll{height:100%;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}
::-webkit-scrollbar{width:0}
input,select,textarea{font-family:'DM Sans',sans-serif;user-select:text;-webkit-user-select:text}
@supports (-webkit-touch-callout:none){input,select,textarea{font-size:16px!important}}
button{font-family:'DM Sans',sans-serif}
@keyframes fadeUp{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:translateY(0)}}
@keyframes fadeIn{from{opacity:0}to{opacity:1}}
@keyframes slideUp{from{transform:translateY(100%)}to{transform:translateY(0)}}
@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
`;

/* ─── TOKENS ─────────────────────────────────────────────────────────────────── */
const T = {
  bg:      "#0A0E1A",
  surface: "#0D1321",
  card:    "#111827",
  card2:   "#141D2E",
  border:  "#1C2A3E",
  blue:    "#1D6EF5",
  blueL:   "#4B8EF8",
  green:   "#10B981",
  red:     "#EF4444",
  orange:  "#F59E0B",
  pri:     "#F0F4FF",
  sec:     "#8896AA",
  mid:     "#B0BCCF",
};

/* ─── VERSIONE ───────────────────────────────────────────────────────────────── */
const APP_VERSION = "1.03.06";
const APP_DOMAIN  = "https://app.dinitalia.it";

/* Soglie certificazioni */
const CAREER_TIERS = [100, 250, 500, 1000, 2500, 5000];
const YEAR_TIERS   = [5, 10, 15, 20];

/* Checklist fissa per ogni guida */
const CHECKLIST = [
  "Partenza in salita",
  "Parcheggio",
  "Rotonde",
  "Autostrada",
  "Inversione",
];

const SEDI    = ["Milano","Sesto S.G.","Monza","Lodi","Bergamo","Como"];
const MOTIVI  = ["Precedenza non rispettata","Rotatorie","Specchi non controllati","Parcheggio","Velocità eccessiva","Segnaletica ignorata","Altro"];
const PATENTI = ["B (Auto)","B (Manuale)","A (Moto)","A1","A2","AM","C","D","BE"];
const STATI   = ["In corso","Prenotato","Promosso","Bocciato","Interrotto"];

/* ─── UTILS ──────────────────────────────────────────────────────────────────── */
const fmtDate = d => { if(!d)return"—"; const[y,m,g]=d.split("-"); return`${g}/${m}/${y}`; };
const yearsSince = iso => {
  if(!iso) return 0;
  const start = new Date(iso), now = new Date();
  let y = now.getFullYear() - start.getFullYear();
  const m = now.getMonth() - start.getMonth();
  if(m < 0 || (m===0 && now.getDate() < start.getDate())) y--;
  return Math.max(0, y);
};
const initials = (n,c) => {
  const a = (n||"").trim()[0] || "";
  const b = (c||"").trim()[0] || "";
  return (a+b).toUpperCase() || "?";
};
const AVATAR_COLORS = ["#1D6EF5","#7C3AED","#DB2777","#059669","#D97706","#0284C7","#9333EA"];
const avatarCol = id => AVATAR_COLORS[id % AVATAR_COLORS.length];

const statoCfg = {
  "Promosso":  {bg:"rgba(16,185,129,.15)",  c:T.green,  dot:"#10B981"},
  "Bocciato":  {bg:"rgba(239,68,68,.15)",   c:T.red,    dot:"#EF4444"},
  "In corso":  {bg:"rgba(29,110,245,.15)",  c:T.blueL,  dot:"#4B8EF8"},
  "Prenotato": {bg:"rgba(245,158,11,.12)",  c:T.orange, dot:"#F59E0B"},
  "Interrotto":{bg:"rgba(245,158,11,.12)",  c:T.orange, dot:"#F59E0B"},
};

/* ─── LOGICA (giro 1.03) ─────────────────────────────────────────────────────── */
/* Solo calcoli: niente React, niente Supabase. Date sempre in ora locale, "AAAA-MM-GG". */
const pad2 = n => String(n).padStart(2,"0");
const isoLocale = d => `${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`;
const oggiLocale = () => isoLocale(new Date());
const aggiungiGiorni = (iso, n) => {
  const [y,m,g] = iso.split("-").map(Number);
  return isoLocale(new Date(y, m-1, g+n));
};
// Giorni da oggiISO a dataISO (negativo = nel passato). null se manca la data.
const giorniA = (dataISO, oggiISO) => {
  if(!dataISO) return null;
  const [y,m,g]    = String(dataISO).slice(0,10).split("-").map(Number);
  const [y2,m2,g2] = oggiISO.split("-").map(Number);
  const n = Math.round((Date.UTC(y,m-1,g) - Date.UTC(y2,m2-1,g2)) / 86400000);
  return Number.isNaN(n) ? null : n;
};
const etichettaScadenza = (dataISO, oggiISO) => {
  const n = giorniA(dataISO, oggiISO);
  if(n===null) return "";
  if(n<0)   return "scaduto";
  if(n===0) return "scade oggi";
  if(n===1) return "scade domani";
  return `scade tra ${n} giorni`;
};
// Stato dell'allievo dopo l'esito di un esame. Bocciato → null: sceglie l'istruttore nella finestra.
// Interrotto → "In corso" (Mattia, 17/12/2026).
const statoDopoEsito = esito => ({"In programma":"Prenotato","Promosso":"Promosso","Interrotto":"In corso"})[esito] ?? null;
// Dopo la cancellazione di un esame: esamiRestanti = esami dell'allievo SENZA quello cancellato.
const statoDopoCancellazione = (esamiRestanti, statoAttuale) =>
  statoAttuale==="Prenotato" && !esamiRestanti.some(e=>e.esito==="In programma") ? "In corso" : statoAttuale;
const prossimoNumeroGuida = guideAllievo => guideAllievo.reduce((m,g)=>Math.max(m, Number(g.num)||0), 0) + 1;
// Percentuali sulla stessa base: gli esami conclusi (Promosso, Bocciato, Interrotto).
const percentualiEsiti = esami => {
  const conclusi = esami.filter(e=>["Promosso","Bocciato","Interrotto"].includes(e.esito));
  const base = conclusi.length;
  const pct = k => base ? Math.round(conclusi.filter(e=>e.esito===k).length*100/base) : 0;
  return {base, promossi:pct("Promosso"), bocciati:pct("Bocciato"), interrotti:pct("Interrotto")};
};
// Righe con data tra oggi-n e oggi compresi: il futuro è escluso.
const filtroUltimiGiorni = (righe, n, oggiISO, campo="data") =>
  righe.filter(r => { const d = giorniA(r[campo], oggiISO); return d!==null && d<=0 && d>=-n; });
// Questionario: stato = {prossimo:"AAAA-MM-GG", rinvii:0..2}. Azioni: "primo", "nonOra", "invia".
const passoQuestionario = (stato, azione, oggiISO, creatoIlISO) => {
  if(azione==="primo"){
    if(stato && stato.prossimo) return stato;
    const d = creatoIlISO ? new Date(creatoIlISO) : null;
    const creato = d && !Number.isNaN(d.getTime()) ? isoLocale(d) : oggiISO;
    const base = creato > oggiISO ? creato : oggiISO;
    return {prossimo: aggiungiGiorni(base, 15), rinvii: 0};
  }
  if(azione==="nonOra"){
    const rinvii = ((stato && stato.rinvii) || 0) + 1;
    return rinvii >= 3 ? {prossimo: aggiungiGiorni(oggiISO, 30), rinvii: 0}
                       : {prossimo: aggiungiGiorni(oggiISO, 7),  rinvii};
  }
  if(azione==="invia") return {prossimo: aggiungiGiorni(oggiISO, 30), rinvii: 0};
  return stato;
};
const mostraQuestionario = (stato, oggiISO) => !!(stato && stato.prossimo && oggiISO >= stato.prossimo);

/* fetchAll (fuori dal blocco LOGICA: usa Supabase, R5). Supabase dà al massimo 1000 righe per richiesta:
   si legge a blocchi fino a un blocco vuoto, con "id" come secondo ordine perché i blocchi non saltino
   né ripetano righe (R2). Un blocco in errore = errore di tutto (nessuna lista parziale). */
const BLOCCO = 1000;
const fetchAll = async (tabella, ordine) => {
  const righe = [];
  // Si avanza di quante righe sono arrivate davvero: se il server ne dà meno di 1000, nessuna riga si salta.
  for(let da = 0; ; ){
    const {data, error} = await supabase.from(tabella).select("*").order(ordine).order("id").range(da, da + BLOCCO - 1);
    if(error) return {data: null, error};
    if(!data || data.length === 0){
      // Un inserimento tra due blocchi sposta le posizioni: una riga può arrivare due volte (revisore 1.03.04, n.10).
      const viste = new Set();
      return {data: righe.filter(r => !viste.has(r.id) && viste.add(r.id)), error: null};
    }
    righe.push(...data);
    da += data.length;
  }
};

/* ─── SVG ICONS ──────────────────────────────────────────────────────────────── */
const Ico = {
  menu:    <svg width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="3" y1="6"  x2="19" y2="6"/><line x1="3" y1="12" x2="19" y2="12"/><line x1="3" y1="18" x2="19" y2="18"/></svg>,
  bell:    <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M10 2a6 6 0 0 1 6 6v3l1.5 2.5H2.5L4 11V8a6 6 0 0 1 6-6z"/><path d="M8 17a2 2 0 0 0 4 0"/></svg>,
  search:  <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="7" cy="7" r="5"/><line x1="11" y1="11" x2="15" y2="15"/></svg>,
  filter:  <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="3" y1="5" x2="13" y2="5"/><line x1="5" y1="9" x2="11" y2="9"/><line x1="7" y1="13" x2="9" y2="13"/></svg>,
  plus:    <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="9" y1="3" x2="9" y2="15"/><line x1="3" y1="9" x2="15" y2="9"/></svg>,
  check:   <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="8" fill="#10B981"/><path d="M4.5 8l2.5 2.5 4-5" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>,
  xmark:   <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="8" fill="#EF4444"/><path d="M5 5l6 6M11 5l-6 6" stroke="#fff" strokeWidth="1.8" strokeLinecap="round"/></svg>,
  pause:   <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="8" fill="#1D6EF5"/><rect x="5" y="4.5" width="2" height="7" rx="1" fill="#fff"/><rect x="9" y="4.5" width="2" height="7" rx="1" fill="#fff"/></svg>,
  chevR:   <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="5,2 10,7 5,12"/></svg>,
  chevL:   <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="9,2 4,7 9,12"/></svg>,
  chevD:   <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="2,5 7,10 12,5"/></svg>,
  trash:   <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><polyline points="3,5 13,5"/><path d="M5 5V3h6v2"/><rect x="4" y="5" width="8" height="9" rx="1"/></svg>,
  save:    <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M13 13H3V3h7l3 3v7z"/><path d="M9 3v4H5V3"/><rect x="5" y="9" width="6" height="4"/></svg>,
  user:    <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="9" cy="6" r="3"/><path d="M3 18c0-4 12-4 12 0"/></svg>,
  clip:    <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><rect x="5" y="3" width="10" height="14" rx="2"/><line x1="8" y1="7" x2="12" y2="7"/><line x1="8" y1="10" x2="12" y2="10"/><line x1="8" y1="13" x2="11" y2="13"/></svg>,
  dash:    <svg width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="12" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="12" width="7" height="7" rx="1.5"/><rect x="12" y="12" width="7" height="7" rx="1.5"/></svg>,
  users:   <svg width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="8" cy="7" r="3"/><path d="M2 20c0-3.5 8-3.5 8 0"/><circle cx="16" cy="7" r="3"/><path d="M12 20c0-3.5 8-3.5 8 0"/></svg>,
  exam:    <svg width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><rect x="4" y="3" width="14" height="18" rx="2"/><line x1="8" y1="8" x2="14" y2="8"/><line x1="8" y1="12" x2="14" y2="12"/><line x1="8" y1="16" x2="11" y2="16"/></svg>,
  chart:   <svg width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 17 L8 11 L12 13 L16 7 L20 9"/><line x1="4" y1="20" x2="20" y2="20"/></svg>,
  dots:    <svg width="22" height="22" fill="currentColor"><circle cx="5" cy="11" r="2"/><circle cx="11" cy="11" r="2"/><circle cx="17" cy="11" r="2"/></svg>,
  medal:   <svg width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="11" cy="9" r="5"/><path d="M7 13.5L5 20l6-2 6 2-2-6.5"/></svg>,
  wheel:   <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="9" cy="9" r="7"/><circle cx="9" cy="9" r="2"/><line x1="9" y1="2" x2="9" y2="7"/><line x1="3.5" y1="13" x2="7.2" y2="10.5"/><line x1="14.5" y1="13" x2="10.8" y2="10.5"/></svg>,
  carCheck:<svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M2 12l1.5-4.5A2 2 0 0 1 5.4 6h7.2a2 2 0 0 1 1.9 1.5L16 12v3H2v-3z"/><circle cx="5" cy="15" r="1.2"/><circle cx="13" cy="15" r="1.2"/></svg>,
  edit:    <svg width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M11 2.5l2.5 2.5L5 13.5 2 14l.5-3z"/><line x1="9.5" y1="4" x2="12" y2="6.5"/></svg>,
  shield:  <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M9 2l6 2.5v4C15 13 12 16 9 17 6 16 3 13 3 8.5v-4z"/><path d="M6.5 9l1.8 1.8 3.2-3.6"/></svg>,
  verify:  <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="8" fill="#1D6EF5"/><path d="M4.5 8l2.5 2.5 4-5" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>,
  lock:    <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><rect x="3" y="8" width="10" height="7" rx="1.5"/><path d="M5 8V6a3 3 0 0 1 6 0v2"/></svg>,
  cal:     <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><rect x="2" y="3" width="11" height="11" rx="1.5"/><line x1="2" y1="7" x2="13" y2="7"/><line x1="5" y1="1" x2="5" y2="4"/><line x1="10" y1="1" x2="10" y2="4"/></svg>,
  clock:   <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><circle cx="7.5" cy="7.5" r="5.5"/><polyline points="7.5,4.5 7.5,7.5 9.5,9"/></svg>,
  pin:     <svg width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M6.5 1a4 4 0 0 1 4 4c0 3-4 7-4 7S2.5 8 2.5 5a4 4 0 0 1 4-4z"/><circle cx="6.5" cy="5" r="1.2"/></svg>,
};

/* ─── DIN LOGO ───────────────────────────────────────────────────────────────── */
const DINLogo = ({ size=28, tagline=false }) => (
  <img
    src="/logo.png"
    alt="DIN – Drive Instructor Network"
    style={{
      height: tagline ? size * 2.2 : "52px",
      width:  tagline ? "auto" : "200px",
      objectFit: "contain",
      display: "block",
    }}
  />
);

/* ─── HEADER ─────────────────────────────────────────────────────────────────── */
const Header = ({ onMenu, initials="?" }) => (
  <div style={{
    position:"sticky",top:0,zIndex:50,
    background:"rgba(10,14,26,0.95)",backdropFilter:"blur(16px)",
    borderBottom:`1px solid ${T.border}`,
    padding:"4px 20px",
    display:"flex",alignItems:"center",justifyContent:"space-between",
  }}>
    <button id="apri-menu" onClick={onMenu} aria-label="Apri il menu" style={{background:"none",border:"none",color:T.sec,cursor:"pointer",padding:4,display:"flex"}}>
      {Ico.menu}
    </button>
    <DINLogo size={46}/>
    <div style={{display:"flex",alignItems:"center",gap:12}}>
      <div style={{
        width:34,height:34,borderRadius:"50%",
        background:`linear-gradient(135deg,${T.blue},#7C3AED)`,
        display:"flex",alignItems:"center",justifyContent:"center",
        fontSize:12,fontWeight:800,color:"#fff",cursor:"pointer",
      }}>{initials}</div>
    </div>
  </div>
);

/* ─── BOTTOM NAV ─────────────────────────────────────────────────────────────── */
const NAV_ITEMS = [
  {id:"dashboard", label:"Dashboard", icon:Ico.dash},
  {id:"students",  label:"Allievi",   icon:Ico.users},
  {id:"exams",     label:"Esami",     icon:Ico.exam},
  {id:"stats",     label:"Statistiche",icon:Ico.chart},
  {id:"more",      label:"Altro",     icon:Ico.dots},
];

const BottomNav = ({ active, onNav }) => (
  <div style={{
    position:"fixed",bottom:0,left:"50%",transform:"translateX(-50%)",
    width:"100%",maxWidth:430,
    background:"rgba(10,14,26,0.97)",backdropFilter:"blur(20px)",
    borderTop:`1px solid ${T.border}`,
    display:"flex",padding:"12px 0 24px",zIndex:100,
  }}>
    {NAV_ITEMS.map(n=>(
      <button key={n.id} onClick={()=>onNav(n.id)} style={{
        flex:1,background:"none",border:"none",cursor:"pointer",
        display:"flex",flexDirection:"column",alignItems:"center",gap:5,padding:"2px 0",
      }}>
        <span style={{
          color:active===n.id?T.blue:T.sec,
          display:"flex",transition:"color .2s",transform:"scale(1.15)",
        }}>{n.icon}</span>
        <span style={{
          fontSize:11,fontWeight:active===n.id?700:500,
          color:active===n.id?T.blue:T.sec,
          letterSpacing:"0.02em",transition:"color .2s",
        }}>{n.label}</span>
        {active===n.id&&<div style={{
          position:"absolute",bottom:16,
          width:5,height:5,borderRadius:"50%",background:T.blue,
        }}/>}
      </button>
    ))}
  </div>
);

/* ─── SHARED UI ──────────────────────────────────────────────────────────────── */
const Avatar = ({nome,cognome,id,size=40}) => (
  <div style={{
    width:size,height:size,borderRadius:"50%",flexShrink:0,
    background:`linear-gradient(135deg,${avatarCol(id)},${avatarCol(id+2)})`,
    display:"flex",alignItems:"center",justifyContent:"center",
    fontSize:size*.34,fontWeight:800,color:"#fff",letterSpacing:"0.02em",
  }}>{initials(nome,cognome)}</div>
);

const StatoBadge = ({stato}) => {
  const cfg = statoCfg[stato]||statoCfg["In corso"];
  return (
    <span style={{
      background:cfg.bg,color:cfg.c,
      fontSize:11,fontWeight:700,padding:"4px 10px",
      borderRadius:20,letterSpacing:"0.03em",whiteSpace:"nowrap",
      border:`1px solid ${cfg.c}30`,
    }}>{stato}</span>
  );
};

const ScreenTitle = ({children}) => (
  <div style={{
    fontSize:17,fontWeight:800,color:T.mid,
    letterSpacing:"0.12em",textTransform:"uppercase",
    textAlign:"center",padding:"18px 0 12px",
  }}>{children}</div>
);

const SectionCard = ({icon,title,children}) => (
  <div style={{
    background:T.card,borderRadius:18,
    border:`1px solid ${T.border}`,
    marginBottom:18,
    position:"relative",
  }}>
    <div style={{
      background:`linear-gradient(90deg,rgba(29,110,245,.2),rgba(29,110,245,.05))`,
      borderBottom:`1px solid ${T.border}`,
      padding:"15px 18px",
      display:"flex",alignItems:"center",gap:11,
      borderRadius:"18px 18px 0 0",
    }}>
      <span style={{color:T.blue,display:"flex"}}>{icon}</span>
      <span style={{fontSize:14,fontWeight:800,color:T.blue,letterSpacing:"0.08em",textTransform:"uppercase"}}>{title}</span>
    </div>
    <div style={{padding:"18px 18px 6px"}}>{children}</div>
  </div>
);

// Field collega l'etichetta al campo (label htmlFor + id): da solo se tra i figli c'è un campo solo;
// con `id` dato quando il campo è dentro un riquadro (lo stesso id va sul campo).
const Field = ({label,children,id:idDato}) => {
  const idNuovo = useId();
  const figli = Children.toArray(children);
  const campi = figli.filter(c=>isValidElement(c) && [TInput,TSelect,TTextarea,"input","select","textarea"].includes(c.type));
  const auto = !idDato && campi.length===1 ? campi[0] : null;
  const id = idDato || (auto ? (auto.props.id || idNuovo) : null);
  const stile = {display:"block",fontSize:11,color:T.sec,fontWeight:700,letterSpacing:"0.08em",textTransform:"uppercase",marginBottom:8};
  return (
    <div style={{marginBottom:18}}>
      {id ? <label htmlFor={id} style={stile}>{label}</label> : <div style={stile}>{label}</div>}
      {auto && !auto.props.id ? figli.map(c=>c===auto ? cloneElement(c,{id}) : c) : children}
    </div>
  );
};

const TInput = ({id,value,onChange,type="text",placeholder="",icon,error,disabled}) => (
  <div style={{position:"relative"}}>
    {icon&&<span style={{position:"absolute",left:14,top:"50%",transform:"translateY(-50%)",color:T.sec,display:"flex"}}>{icon}</span>}
    <input id={id} type={type} value={value} onChange={onChange} placeholder={placeholder} disabled={disabled}
      style={{
        width:"100%",background:disabled?T.card:T.card2,
        border:`1px solid ${error?"rgba(239,68,68,.5)":T.border}`,
        borderRadius:12,padding:`14px ${icon?"42px":"16px"} 14px 16px`,
        color:disabled?T.sec:T.pri,fontSize:16,outline:"none",
        opacity:disabled?0.7:1,
      }}
      onFocus={e=>{e.target.style.borderColor=T.blue}}
      onBlur={e=>{e.target.style.borderColor=error?"rgba(239,68,68,.5)":T.border}}
    />
  </div>
);

const TSelect = ({id,value,onChange,options,placeholder=""}) => (
  <div style={{position:"relative"}}>
    <select id={id} value={value} onChange={onChange} style={{
      width:"100%",background:T.card2,border:`1px solid ${T.border}`,
      borderRadius:12,padding:"14px 40px 14px 16px",
      color:value?""+T.pri:T.sec,fontSize:16,outline:"none",appearance:"none",cursor:"pointer",
    }}>
      {placeholder&&<option value="">{placeholder}</option>}
      {options.map(o=><option key={o} value={o}>{o}</option>)}
    </select>
    <span style={{position:"absolute",right:14,top:"50%",transform:"translateY(-50%)",color:T.sec,display:"flex",pointerEvents:"none"}}>{Ico.chevD}</span>
  </div>
);

const TTextarea = ({id,value,onChange,rows=3,placeholder=""}) => (
  <textarea id={id} rows={rows} value={value} onChange={onChange} placeholder={placeholder}
    style={{
      width:"100%",background:T.card2,border:`1px solid ${T.border}`,
      borderRadius:12,padding:"14px 16px",color:T.pri,fontSize:16,outline:"none",resize:"vertical",
    }}
    onFocus={e=>{e.target.style.borderColor=T.blue}}
    onBlur={e=>{e.target.style.borderColor=T.border}}
  />
);

const Divider = () => <div style={{height:1,background:T.border}}/>;

// Un div cliccabile diventa un pulsante per tastiera e lettore di schermo: Invio e Spazio lo attivano.
const premi = (fn, extra={}) => ({
  role:"button", tabIndex:0, ...extra,
  onKeyDown:e=>{ if(e.target===e.currentTarget && (e.key==="Enter"||e.key===" ")){ e.preventDefault(); fn(e); } },
});

/* ─── DONUT CHART ────────────────────────────────────────────────────────────── */
const DonutChart = ({ data }) => {
  const r = 52, cx = 70, cy = 70, stroke = 18;
  const circ = 2*Math.PI*r;
  let offset = 0;
  const segments = data.map(d=>{
    const dash = (d.pct/100)*circ;
    const el = {dash,gap:circ-dash,offset,color:d.color};
    offset += dash;
    return el;
  });
  return (
    <div style={{display:"flex",alignItems:"center",gap:20}}>
      <svg width={140} height={140} style={{flexShrink:0}}>
        <circle cx={cx} cy={cy} r={r} fill="none" stroke={T.border} strokeWidth={stroke}/>
        {segments.map((s,i)=>(
          <circle key={i} cx={cx} cy={cy} r={r} fill="none"
            stroke={s.color} strokeWidth={stroke}
            strokeDasharray={`${s.dash} ${s.gap}`}
            strokeDashoffset={-s.offset + circ/4}
            strokeLinecap="butt"
            style={{transform:"rotate(-90deg)",transformOrigin:`${cx}px ${cy}px`}}
          />
        ))}
        <text x={cx} y={cy-4} textAnchor="middle" fill={T.pri} fontSize="20" fontWeight="800" fontFamily="'DM Sans'">{data.reduce((a,b)=>a+b.count,0)}</text>
        <text x={cx} y={cy+14} textAnchor="middle" fill={T.sec} fontSize="10" fontFamily="'DM Sans'">bocciature</text>
      </svg>
      <div style={{flex:1}}>
        {data.map(d=>(
          <div key={d.label} style={{display:"flex",alignItems:"center",gap:8,marginBottom:8}}>
            <div style={{width:10,height:10,borderRadius:2,background:d.color,flexShrink:0}}/>
            <span style={{fontSize:12,color:T.mid,flex:1}}>{d.label}</span>
            <span style={{fontSize:12,color:T.sec,fontFamily:"monospace"}}>{d.count} ({d.pct}%)</span>
          </div>
        ))}
      </div>
    </div>
  );
};

/* ═══════════════════════════════════════════════════════════════════════════════
   SCREENS
═══════════════════════════════════════════════════════════════════════════════ */

/* ─── CONNECTION REQUESTS (richieste autoscuole) ────────────────────────────── */
const ConnectionRequests = ({instructorId, onLinked, refreshKey}) => {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading]   = useState(true);
  const [busyId, setBusyId]     = useState(null);
  const [errore, setErrore]     = useState(null);

  const load = async () => {
    const {data} = await supabase
      .from("connection_requests")
      .select("*, driving_schools(nome, citta)")
      .eq("instructor_id", instructorId)
      .eq("status", "pending");
    setRequests(data || []);
    setLoading(false);
  };

  useEffect(()=>{ load(); }, [instructorId, refreshKey]);

  // Due scritture controllate: la scuola si collega solo se la richiesta si è aggiornata (3.4).
  const respond = async (req, accept) => {
    setBusyId(req.id); setErrore(null);
    const {data: agg, error: e1} = await supabase.from("connection_requests")
      .update({status: accept ? "approved" : "rejected", responded_at: new Date().toISOString()})
      .eq("id", req.id).select("id");
    if(e1 || !agg || agg.length !== 1){
      console.error("respond:", e1 || "nessuna riga aggiornata");
      setErrore("Risposta non salvata. Controlla la connessione e riprova.");
      setBusyId(null);
      return;
    }
    if(accept){
      const {data: agg2, error: e2} = await supabase.from("instructors").update({school_id: req.school_id}).eq("id", instructorId).select("id");
      if(e2 || !agg2 || agg2.length !== 1){
        console.error("respond:", e2 || "istruttore non aggiornato");
        setErrore("Richiesta approvata, ma il collegamento all'autoscuola non è riuscito. Scrivi a info@dinitalia.it.");
        setBusyId(null);
        load();
        return;
      }
      onLinked && onLinked(req.school_id);
    }
    setBusyId(null);
    load();
  };

  if(loading || (requests.length===0 && !errore)) return null;

  return (
    <div style={{margin:"0 16px 16px"}}>
      {errore && (
        <div role="alert" style={{marginBottom:10,padding:"12px 14px",borderRadius:12,background:"rgba(239,68,68,.1)",border:"1px solid rgba(239,68,68,.3)",color:T.red,fontSize:13,fontWeight:700}}>{errore}</div>
      )}
      {requests.map(r=>(
        <div key={r.id} style={{
          background:`${T.blue}15`, border:`1px solid ${T.blue}40`,
          borderRadius:16, padding:"16px", marginBottom:10,
        }}>
          <div style={{fontSize:13,fontWeight:700,color:T.pri,marginBottom:4}}>
            Richiesta di collegamento
          </div>
          <div style={{fontSize:13,color:T.mid,marginBottom:14}}>
            <b style={{color:T.blueL}}>{r.driving_schools?.nome}</b>
            {r.driving_schools?.citta ? ` · ${r.driving_schools.citta}` : ""} vuole collegarti come istruttore.
          </div>
          <div style={{display:"flex",gap:10}}>
            <button onClick={()=>respond(r,false)} disabled={busyId===r.id} style={{
              flex:1,padding:12,borderRadius:12,cursor:"pointer",
              background:"rgba(239,68,68,.12)",border:"1px solid rgba(239,68,68,.3)",
              color:T.red,fontSize:13,fontWeight:800,
            }}>Rifiuta</button>
            <button onClick={()=>respond(r,true)} disabled={busyId===r.id} style={{
              flex:1,padding:12,borderRadius:12,cursor:"pointer",
              background:T.blue,border:"none",color:"#fff",fontSize:13,fontWeight:800,
            }}>{busyId===r.id ? "..." : "Approva"}</button>
          </div>
        </div>
      ))}
    </div>
  );
};

/* ─── DASHBOARD ──────────────────────────────────────────────────────────────── */
const Dashboard = ({students,exams,guides,onNewGuide,onNewExam,onNewStudent,instructor,onOpenStudent,onEditGuide,requestsRefreshKey}) => {
  const total    = students.length;
  const conclusi = exams.filter(e=>e.esito==="Promosso"||e.esito==="Bocciato");
  const prom     = exams.filter(e=>e.esito==="Promosso").length;
  const bocc     = exams.filter(e=>e.esito==="Bocciato").length;
  const examiProg = exams.filter(e=>e.esito==="In programma").length;
  const examTot  = exams.filter(e=>e.esito!=="In programma").length;
  const pct      = conclusi.length>0 ? Math.round(prom/conclusi.length*100) : 0;

  // guide e esami di oggi
  const todayISO = oggiLocale();
  const guideOggi = guides
    .filter(g => g.data === todayISO)
    .sort((a,b) => (a.ora||"").localeCompare(b.ora||""));
  const esamiOggi = exams
    .filter(e => e.data === todayISO && e.esito === "In programma")
    .sort((a,b) => (a.ora||"").localeCompare(b.ora||""));

  const BigStat = ({label,value,color}) => (
    <div style={{flex:1,background:T.card,borderRadius:16,border:`1px solid ${T.border}`,borderLeft:`4px solid ${color||T.border}`,padding:"16px",minWidth:0}}>
      <div style={{fontSize:11,color:T.sec,fontWeight:700,letterSpacing:"0.06em",textTransform:"uppercase",marginBottom:8}}>{label}</div>
      <div style={{fontSize:32,fontWeight:900,color:color||T.pri,fontFamily:"'Barlow Condensed',sans-serif",lineHeight:1}}>{value}</div>
    </div>
  );

  return (
    <div style={{padding:"0 0 100px",animation:"fadeUp .35s ease"}}>
      <ScreenTitle>Dashboard</ScreenTitle>
      <ConnectionRequests instructorId={instructor?.id} refreshKey={requestsRefreshKey} />

      {/* Greeting */}
      <div style={{margin:"0 16px 16px",background:T.card,borderRadius:16,border:`1px solid ${T.border}`,padding:"18px"}}>
        <div style={{fontSize:20,fontWeight:800,color:T.pri}}>Ciao {instructor?.nome||""}!</div>
        <div style={{fontSize:13,color:T.sec,marginTop:3}}>Ecco il riepilogo della tua attività.</div>
      </div>

      {/* Primo avvio: nessun allievo (criterio 2, P2-P3) */}
      {total===0 && onNewStudent && (
        <div style={{margin:"0 16px 16px",background:T.card,borderRadius:16,border:`1px solid ${T.blue}60`,padding:"18px"}}>
          <div style={{fontSize:14,color:T.pri,fontWeight:700,lineHeight:1.5,marginBottom:12}}>
            Non hai ancora allievi. Aggiungi il primo: poi potrai registrare le sue guide e i suoi esami.
          </div>
          <button onClick={onNewStudent} style={{width:"100%",padding:15,borderRadius:14,background:T.blue,border:"none",color:"#fff",fontSize:14,fontWeight:800,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",gap:10,letterSpacing:"0.04em"}}>
            <span style={{display:"flex"}}>{Ico.plus}</span> Aggiungi il tuo primo allievo
          </button>
        </div>
      )}

      {/* 6 stats esami */}
      <div style={{display:"flex",gap:10,margin:"0 16px 10px"}}>
        <BigStat label="Allievi Totali" value={total}/>
        <BigStat label="Promossi" value={prom} color={T.green}/>
        <BigStat label="Bocciati" value={bocc} color={T.red}/>
      </div>
      <div style={{display:"flex",gap:10,margin:"0 16px 16px"}}>
        <BigStat label="% Successo" value={`${pct}%`} color={T.blue}/>
        <BigStat label="Esami Totali" value={examTot}/>
        <BigStat label="Esami Prog." value={examiProg} color={T.orange}/>
      </div>

      {/* CTA */}
      <div style={{margin:"0 16px 16px",display:"flex",flexDirection:"column",gap:10}}>
        <button onClick={onNewGuide} style={{width:"100%",padding:17,borderRadius:14,background:T.blue,border:"none",color:"#fff",fontSize:15,fontWeight:800,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",gap:10,boxShadow:`0 8px 28px rgba(29,110,245,.4)`,letterSpacing:"0.04em"}}>
          <span style={{display:"flex"}}>{Ico.wheel}</span> NUOVA GUIDA
        </button>
        <button onClick={onNewExam} style={{width:"100%",padding:15,borderRadius:14,background:"transparent",border:`1px solid ${T.blue}`,color:T.blueL,fontSize:14,fontWeight:800,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",gap:10,letterSpacing:"0.04em"}}>
          <span style={{display:"flex"}}>{Ico.exam}</span> NUOVO ESAME
        </button>
      </div>

      {/* Guide di oggi */}
      <div style={{margin:"0 16px 0"}}>
        <div style={{fontSize:11,color:T.sec,fontWeight:700,letterSpacing:"0.08em",textTransform:"uppercase",marginBottom:10}}>
          Guide di Oggi
        </div>
        <div style={{background:T.card,borderRadius:16,border:`1px solid ${T.border}`,overflow:"hidden"}}>
          {guideOggi.length===0 ? (
            <div style={{padding:24,textAlign:"center",color:T.sec,fontSize:13}}>
              Nessuna guida programmata per oggi
            </div>
          ) : guideOggi.map((g,i)=>{
            const st = students.find(s=>s.id===g.sid)||{nome:"—",cognome:"",id:0};
            const isProg = g.status==="in_programma";
            const oraFmt = (g.ora||"").slice(0,5) || "—";
            const numGuide = guides.filter(x=>x.sid===g.sid).length;
            return (
              <div key={g.id}>
                <div style={{padding:"13px 16px",display:"flex",alignItems:"center",gap:12}}>
                  <div onClick={()=>onOpenStudent&&onOpenStudent(st.id)} style={{cursor:"pointer",flexShrink:0}}>
                    <Avatar nome={st.nome} cognome={st.cognome} id={st.id} size={40}/>
                  </div>
                  <div onClick={()=>onOpenStudent&&onOpenStudent(st.id)} {...premi(()=>onOpenStudent&&onOpenStudent(st.id))} style={{flex:1,minWidth:0,cursor:"pointer"}}>
                    <div style={{display:"flex",alignItems:"baseline",gap:8}}>
                      <div style={{fontSize:14,fontWeight:700,color:T.pri}}>{st.cognome} {st.nome}</div>
                      <div style={{fontSize:11,color:T.blueL,fontWeight:600,whiteSpace:"nowrap"}}>{numGuide} guide</div>
                    </div>
                    <div style={{fontSize:12,color:T.sec,marginTop:3}}>
                      {fmtDate(g.data)} · {oraFmt} · {g.luogo||"—"}
                    </div>
                  </div>
                  <div style={{display:"flex",alignItems:"center",gap:6,flexShrink:0}}>
                    <span style={{
                      fontSize:10,fontWeight:700,padding:"3px 8px",borderRadius:8,
                      background:isProg?`${T.orange}20`:`${T.green}20`,
                      color:isProg?T.orange:T.green,
                      border:`1px solid ${isProg?T.orange+"30":T.green+"30"}`,
                      whiteSpace:"nowrap",
                    }}>{isProg?"📅 Prog.":"✅ Svolta"}</span>
                    {onEditGuide && (
                      <button onClick={()=>onEditGuide(g)} aria-label="Modifica la guida" style={{
                        background:`${T.blue}20`,border:`1px solid ${T.blue}40`,
                        borderRadius:8,padding:"5px 7px",cursor:"pointer",
                        color:T.blueL,display:"flex",alignItems:"center",
                      }}>{Ico.edit}</button>
                    )}
                  </div>
                </div>
                {i<guideOggi.length-1&&<Divider/>}
              </div>
            );
          })}
        </div>
      </div>

      {/* Esami di oggi */}
      <div style={{margin:"16px 16px 0"}}>
        <div style={{fontSize:11,color:T.sec,fontWeight:700,letterSpacing:"0.08em",textTransform:"uppercase",marginBottom:10}}>
          Esami di Oggi
        </div>
        <div style={{background:T.card,borderRadius:16,border:`1px solid ${T.border}`,overflow:"hidden"}}>
          {esamiOggi.length===0 ? (
            <div style={{padding:24,textAlign:"center",color:T.sec,fontSize:13}}>
              Nessun esame programmato per oggi
            </div>
          ) : esamiOggi.map((e,i)=>{
            const st = students.find(s=>s.id===e.sid)||{nome:"—",cognome:"",id:0};
            const oraFmt = (e.ora||"").slice(0,5) || "—";
            return (
              <div key={e.id}>
                <div
                  onClick={()=>onOpenStudent&&onOpenStudent(st.id)}
                  {...premi(()=>onOpenStudent&&onOpenStudent(st.id))}
                  style={{padding:"13px 16px",display:"flex",alignItems:"center",gap:12,cursor:"pointer"}}
                  onMouseEnter={ev=>ev.currentTarget.style.background=T.card2}
                  onMouseLeave={ev=>ev.currentTarget.style.background="transparent"}
                >
                  <Avatar nome={st.nome} cognome={st.cognome} id={st.id} size={40}/>
                  <div style={{flex:1,minWidth:0}}>
                    <div style={{fontSize:14,fontWeight:700,color:T.pri}}>{st.cognome} {st.nome}</div>
                    <div style={{fontSize:12,color:T.sec,marginTop:3}}>
                      {oraFmt} · {e.sede||"—"}
                    </div>
                  </div>
                  <span style={{
                    fontSize:10,fontWeight:700,padding:"3px 8px",borderRadius:8,
                    background:`${T.orange}20`,color:T.orange,
                    border:`1px solid ${T.orange}30`,whiteSpace:"nowrap",
                  }}>📋 Esame</span>
                </div>
                {i<esamiOggi.length-1&&<Divider/>}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/* ─── STUDENTS LIST ──────────────────────────────────────────────────────────── */
const StudentsList = ({students, setStudents, onNewStudent, onOpenStudent}) => {
  const [q, setQ]      = useState("");
  const [filter, setF] = useState("TUTTI");

  const FILTERS = ["TUTTI","IN CORSO","ESAME","PROMOSSI","BOCCIATI"];

  const filtered = students.filter(s=>{
    const name = (s.cognome+" "+s.nome).toLowerCase();
    const matchQ = name.includes(q.toLowerCase());
    const matchF =
      filter==="TUTTI"    ? true :
      filter==="IN CORSO" ? s.stato==="In corso" :
      filter==="ESAME"    ? s.stato==="Prenotato" :
      filter==="PROMOSSI" ? s.stato==="Promosso" :
      filter==="BOCCIATI" ? s.stato==="Bocciato" : true;
    return matchQ && matchF;
  }).sort((a,b)=>(a.cognome||"").localeCompare(b.cognome||"","it")); // cognome vuoto dall'app autoscuole: niente errore

  return (
    <div style={{padding:"0 0 100px",animation:"fadeUp .35s ease"}}>
      <ScreenTitle>Allievi</ScreenTitle>

      {/* Nuovo Allievo in cima */}
      <div style={{margin:"0 16px 14px"}}>
        <button onClick={onNewStudent} style={{
          width:"100%",padding:14,borderRadius:14,background:T.blue,
          border:"none",color:"#fff",fontSize:14,fontWeight:800,cursor:"pointer",
          display:"flex",alignItems:"center",justifyContent:"center",gap:10,
          boxShadow:`0 6px 20px rgba(29,110,245,.35)`,letterSpacing:"0.04em",
        }}>
          <span style={{display:"flex"}}>{Ico.plus}</span> NUOVO ALLIEVO
        </button>
      </div>

      {/* Search */}
      <div style={{margin:"0 16px 12px",display:"flex",gap:10}}>
        <div style={{flex:1,position:"relative"}}>
          <span style={{position:"absolute",left:12,top:"50%",transform:"translateY(-50%)",color:T.sec,display:"flex"}}>{Ico.search}</span>
          <input value={q} onChange={e=>setQ(e.target.value)} placeholder="Cerca allievo..."
            style={{width:"100%",background:T.card,border:`1px solid ${T.border}`,borderRadius:12,padding:"12px 14px 12px 36px",color:T.pri,fontSize:14,outline:"none"}}
          />
        </div>
      </div>

      {/* Filters */}
      <div style={{display:"flex",gap:8,margin:"0 16px 14px",overflowX:"auto",paddingBottom:2}}>
        {FILTERS.map(f=>(
          <button key={f} onClick={()=>setF(f)} style={{
            background:filter===f?T.blue:T.card,
            border:`1px solid ${filter===f?T.blue:T.border}`,
            color:filter===f?"#fff":T.sec,
            borderRadius:20,padding:"7px 15px",fontSize:11,fontWeight:700,
            cursor:"pointer",whiteSpace:"nowrap",letterSpacing:"0.04em",transition:"all .2s",
          }}>{f}</button>
        ))}
      </div>

      {/* List */}
      <div style={{margin:"0 16px",background:T.card,borderRadius:14,border:`1px solid ${T.border}`,overflow:"hidden"}}>
        {filtered.length===0&&(
          <div style={{padding:36,textAlign:"center",color:T.sec,fontSize:13}}>
            {students.length===0 ? "Nessun allievo registrato" : "Nessun allievo trovato"}
          </div>
        )}
        {filtered.map((s,i)=>(
          <div key={s.id}>
            <div onClick={()=>onOpenStudent(s.id)} {...premi(()=>onOpenStudent(s.id))} style={{padding:"14px 16px",display:"flex",alignItems:"center",gap:12,cursor:"pointer"}}
              onMouseEnter={e=>e.currentTarget.style.background=T.card2}
              onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
              <Avatar nome={s.nome} cognome={s.cognome} id={s.id} size={44}/>
              <div style={{flex:1,minWidth:0}}>
                <div style={{fontSize:15,fontWeight:700,color:T.pri}}>{s.cognome} {s.nome}</div>
                <div style={{fontSize:12,color:T.sec,marginTop:2}}>{fmtDate(s.dob)} · {s.patente}</div>
              </div>
              <StatoBadge stato={s.stato}/>
              <span style={{color:T.border,display:"flex",marginLeft:4}}>{Ico.chevR}</span>
            </div>
            {i<filtered.length-1&&<Divider/>}
          </div>
        ))}
      </div>
    </div>
  );
};

/* ─── NEW STUDENT ─────────────────────────────────────────────────────────────── */
const NewStudent = ({onSave, onBack, editStudent, onDelete}) => {
  const isEdit = !!editStudent;
  const [form, setForm] = useState(
    editStudent || {nome:"",cognome:"",dob:"",tel:"",patente:"B (Auto)",stato:"In corso",foglio_rosa_scadenza:"",note:""}
  );

  const save = () => {
    if(!form.nome||!form.cognome||!form.dob) return;
    onSave({...form});
  };

  return (
    <div style={{animation:"fadeUp .35s ease"}}>
      <div style={{display:"flex",alignItems:"center",gap:8,padding:"12px 16px",borderBottom:`1px solid ${T.border}`}}>
        <button onClick={onBack} style={{background:"none",border:"none",color:T.blue,cursor:"pointer",display:"flex",alignItems:"center",gap:4,padding:0}}>
          <span style={{display:"flex"}}>{Ico.chevL}</span>
          <span style={{fontSize:13,fontWeight:700,letterSpacing:"0.04em"}}>INDIETRO</span>
        </button>
        <div style={{flex:1,textAlign:"center",fontSize:14,fontWeight:800,letterSpacing:"0.08em"}}>{isEdit?"MODIFICA ALLIEVO":"NUOVO ALLIEVO"}</div>
        <div style={{width:70}}/>
      </div>

      <div style={{padding:"16px 16px 120px"}}>
        <SectionCard icon={Ico.user} title="Dati Allievo">
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0 12px"}}>
            <Field label="Nome *"><TInput value={form.nome} onChange={e=>setForm({...form,nome:e.target.value})} placeholder="Es. Marco" error={!form.nome}/></Field>
            <Field label="Cognome *"><TInput value={form.cognome} onChange={e=>setForm({...form,cognome:e.target.value})} placeholder="Es. Rossi" error={!form.cognome}/></Field>
          </div>
          <Field label="Telefono"><TInput type="tel" value={form.tel} onChange={e=>setForm({...form,tel:e.target.value})} placeholder="333 1234567"/></Field>
          <Field label="Data di nascita *">
            <input type="date" value={form.dob} onChange={e=>setForm({...form,dob:e.target.value})}
              style={{width:"100%",background:T.card2,border:`1px solid ${!form.dob?"rgba(239,68,68,.5)":T.border}`,borderRadius:12,padding:"14px 16px",color:T.pri,fontSize:16,outline:"none",appearance:"none",WebkitAppearance:"none"}}
              onFocus={e=>e.target.style.borderColor=T.blue}
              onBlur={e=>e.target.style.borderColor=form.dob?T.border:"rgba(239,68,68,.5)"}
            />
          </Field>
          <Field label="Patente"><TSelect value={form.patente} onChange={e=>setForm({...form,patente:e.target.value})} options={PATENTI}/></Field>
          <Field label="Scadenza foglio rosa">
            <input type="date" value={form.foglio_rosa_scadenza||""} onChange={e=>setForm({...form,foglio_rosa_scadenza:e.target.value})}
              style={{width:"100%",background:T.card2,border:`1px solid ${T.border}`,borderRadius:12,padding:"14px 16px",color:T.pri,fontSize:16,outline:"none",appearance:"none",WebkitAppearance:"none"}}
              onFocus={e=>e.target.style.borderColor=T.blue}
              onBlur={e=>e.target.style.borderColor=T.border}
            />
          </Field>
          <Field label="Note (facoltative)">
            <TTextarea value={form.note} onChange={e=>setForm({...form,note:e.target.value})} rows={2} placeholder="Note sull'allievo..."/>
          </Field>
        </SectionCard>

        <div style={{display:"flex",gap:10,marginTop:4}}>
          <button onClick={onBack} style={{flex:1,padding:16,borderRadius:14,cursor:"pointer",background:"rgba(239,68,68,.12)",border:`1px solid rgba(239,68,68,.3)`,color:T.red,fontSize:14,fontWeight:800,letterSpacing:"0.04em"}}>
            Annulla
          </button>
          <button onClick={save} style={{flex:2,padding:16,borderRadius:14,cursor:"pointer",background:T.blue,border:"none",color:"#fff",fontSize:14,fontWeight:800,letterSpacing:"0.04em",boxShadow:`0 6px 24px rgba(29,110,245,.4)`}}>
            {isEdit?"Salva Modifiche":"Salva Allievo"}
          </button>
        </div>
        {isEdit && onDelete && (
          <button onClick={()=>onDelete(form)} style={{width:"100%",marginTop:10,padding:14,borderRadius:14,cursor:"pointer",background:"rgba(239,68,68,.1)",border:"1px solid rgba(239,68,68,.3)",color:T.red,fontSize:14,fontWeight:800,letterSpacing:"0.04em"}}>
            🗑 Elimina allievo
          </button>
        )}
      </div>
    </div>
  );
};

/* ─── STUDENT DETAIL ─────────────────────────────────────────────────────────── */
const StudentDetail = ({student, guides, exams, onBack, onNewGuide, onNewExam, onEdit, onSetInterrotto}) => {
  const myGuides = guides.filter(g=>g.sid===student.id).sort((a,b)=>b.num-a.num);
  const myExams  = exams.filter(e=>e.sid===student.id);

  // Date locali, non UTC: scaduto ieri → "SCADUTO", oggi → "scade oggi" (REV-002).
  const giorniFR = giorniA(student.foglio_rosa_scadenza, oggiLocale());
  const frScaduto    = giorniFR !== null && giorniFR < 0;
  const frInScadenza = giorniFR !== null && giorniFR >= 0 && giorniFR <= 30;
  const statoCfg = {
    "Promosso":  {c:T.green},
    "Bocciato":  {c:T.red},
    "Interrotto":{c:T.blue},
    "In corso":  {c:T.orange},
    "Prenotato": {c:T.orange},
    "In programma":{c:T.orange},
  };

  return (
    <div style={{animation:"fadeUp .35s ease"}}>
      {/* Header */}
      <div style={{display:"flex",alignItems:"center",gap:8,padding:"12px 16px",borderBottom:`1px solid ${T.border}`}}>
        <button onClick={onBack} style={{background:"none",border:"none",color:T.blue,cursor:"pointer",display:"flex",alignItems:"center",gap:4,padding:0}}>
          <span style={{display:"flex"}}>{Ico.chevL}</span>
          <span style={{fontSize:13,fontWeight:700,letterSpacing:"0.04em"}}>INDIETRO</span>
        </button>
        <div style={{flex:1,textAlign:"center",fontSize:14,fontWeight:800,letterSpacing:"0.08em"}}>SCHEDA ALLIEVO</div>
        <button onClick={()=>onEdit(student)} style={{background:"none",border:`1px solid ${T.border}`,borderRadius:8,padding:"6px 10px",cursor:"pointer",color:T.sec,fontSize:12,fontWeight:700}}>
          Modifica
        </button>
      </div>

      <div style={{padding:"0 0 100px"}}>
        {/* Hero */}
        <div style={{background:`linear-gradient(180deg,rgba(29,110,245,.15) 0%,${T.bg} 100%)`,padding:"24px 20px 20px",display:"flex",alignItems:"center",gap:16,borderBottom:`1px solid ${T.border}`}}>
          <Avatar nome={student.nome} cognome={student.cognome} id={student.id} size={64}/>
          <div>
            <div style={{fontSize:20,fontWeight:800,color:T.pri}}>{student.cognome} {student.nome}</div>
            <div style={{fontSize:13,color:T.sec,marginTop:3}}>{fmtDate(student.dob)} · {student.patente}</div>
            {student.tel && <div style={{fontSize:13,color:T.sec,marginTop:2}}>📞 {student.tel}</div>}
            {student.foglio_rosa_scadenza && (
              <div style={{
                fontSize:13,marginTop:2,fontWeight:frScaduto||frInScadenza?700:400,
                color:frScaduto?T.red:frInScadenza?"#F472B6":T.sec,
              }}>
                {frScaduto||frInScadenza ? "⚠️ " : "📄 "}
                Foglio rosa: {fmtDate(student.foglio_rosa_scadenza)}
                {frScaduto && " — SCADUTO"}
                {frInScadenza && ` — ${etichettaScadenza(student.foglio_rosa_scadenza, oggiLocale())}`}
              </div>
            )}
            <div style={{marginTop:8,display:"flex",alignItems:"center",gap:10,flexWrap:"wrap"}}>
              <StatoBadge stato={student.stato}/>
              {(student.stato==="In corso"||student.stato==="Prenotato") && (
                <button onClick={onSetInterrotto} style={{
                  background:"none",border:`1px solid ${T.border}`,
                  borderRadius:8,padding:"4px 10px",cursor:"pointer",
                  color:T.sec,fontSize:11,fontWeight:700,
                }}>Segna come Interrotto</button>
              )}
            </div>
          </div>
        </div>

        {/* Stats */}
        <div style={{display:"flex",gap:0,borderBottom:`1px solid ${T.border}`}}>
          {[
            {label:"Guide",val:myGuides.length,color:T.blue},
            {label:"Esami",val:myExams.length},
            {label:"Promossi",val:myExams.filter(e=>e.esito==="Promosso").length,color:T.green},
          ].map((s,i)=>(
            <div key={i} style={{flex:1,padding:"14px 0",textAlign:"center",borderRight:i<2?`1px solid ${T.border}`:"none"}}>
              <div style={{fontSize:22,fontWeight:900,color:s.color||T.pri}}>{s.val}</div>
              <div style={{fontSize:11,color:T.sec,marginTop:2}}>{s.label}</div>
            </div>
          ))}
        </div>

        {/* Note */}
        {student.note && (
          <div style={{margin:"16px 16px 0",background:T.card,borderRadius:14,border:`1px solid ${T.border}`,padding:"14px 16px"}}>
            <div style={{fontSize:11,color:T.sec,fontWeight:700,letterSpacing:"0.06em",marginBottom:6}}>NOTE</div>
            <div style={{fontSize:14,color:T.mid,lineHeight:1.5}}>{student.note}</div>
          </div>
        )}

        {/* Diario guide */}
        <div style={{margin:"16px 16px 0"}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
            <div style={{fontSize:12,color:T.sec,fontWeight:700,letterSpacing:"0.08em",textTransform:"uppercase"}}>Diario Guide</div>
            <button onClick={()=>onNewGuide(student.id)} style={{background:`${T.blue}20`,border:`1px solid ${T.blue}40`,borderRadius:8,padding:"6px 10px",cursor:"pointer",color:T.blueL,fontSize:11,fontWeight:700}}>
              + Nuova
            </button>
          </div>
          <div style={{background:T.card,borderRadius:14,border:`1px solid ${T.border}`,overflow:"hidden"}}>
            {myGuides.length===0 ? (
              <div style={{padding:24,textAlign:"center",color:T.sec,fontSize:13}}>Nessuna guida registrata</div>
            ) : myGuides.map((g,i)=>{
              const done = CHECKLIST.filter(v=>g.checks&&g.checks[v]);
              const isProg = (g.status||"completata")==="in_programma";
              return (
                <div key={g.id}>
                  <div style={{padding:"14px 16px"}}>
                    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:8}}>
                      <div style={{display:"flex",alignItems:"center",gap:8}}>
                        <div style={{width:30,height:30,borderRadius:8,background:`${T.blue}25`,display:"flex",alignItems:"center",justifyContent:"center",color:T.blueL,fontWeight:800,fontSize:13}}>{g.num}</div>
                        <div>
                          <div style={{fontSize:13,fontWeight:700}}>Guida n° {g.num}</div>
                          <div style={{fontSize:11,color:T.sec}}>{fmtDate(g.data)} · {g.ora} · {g.luogo}</div>
                        </div>
                      </div>
                      <span style={{fontSize:10,fontWeight:700,padding:"3px 8px",borderRadius:8,background:isProg?`${T.orange}20`:`${T.green}20`,color:isProg?T.orange:T.green,border:`1px solid ${isProg?T.orange+"30":T.green+"30"}`}}>
                        {isProg?"📅 Prog.":"✅ Svolta"}
                      </span>
                    </div>
                    {done.length>0 && (
                      <div style={{display:"flex",flexWrap:"wrap",gap:4}}>
                        {done.map(v=>(
                          <span key={v} style={{fontSize:10,background:`${T.blue}15`,color:T.blueL,borderRadius:6,padding:"2px 6px"}}>{v}</span>
                        ))}
                      </div>
                    )}
                    {g.nota && <div style={{fontSize:11,color:T.sec,marginTop:6,fontStyle:"italic"}}>"{g.nota}"</div>}
                  </div>
                  {i<myGuides.length-1&&<Divider/>}
                </div>
              );
            })}
          </div>
        </div>

        {/* Storico esami */}
        <div style={{margin:"16px 16px 0"}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
            <div style={{fontSize:12,color:T.sec,fontWeight:700,letterSpacing:"0.08em",textTransform:"uppercase"}}>Storico Esami</div>
            {onNewExam && (
              <button onClick={()=>onNewExam(student.id)} style={{background:`${T.blue}20`,border:`1px solid ${T.blue}40`,borderRadius:8,padding:"6px 10px",cursor:"pointer",color:T.blueL,fontSize:11,fontWeight:700}}>
                + Nuovo
              </button>
            )}
          </div>
          <div style={{background:T.card,borderRadius:14,border:`1px solid ${T.border}`,overflow:"hidden"}}>
            {myExams.length===0 ? (
              <div style={{padding:24,textAlign:"center",color:T.sec,fontSize:13}}>Nessun esame registrato</div>
            ) : myExams.map((e,i)=>{
              const cfg = statoCfg[e.esito]||{c:T.sec};
              return (
                <div key={e.id}>
                  <div style={{padding:"13px 16px",display:"flex",alignItems:"center",justifyContent:"space-between"}}>
                    <div>
                      <div style={{fontSize:13,fontWeight:700,color:T.pri}}>{fmtDate(e.data)} · {e.ora}</div>
                      <div style={{fontSize:12,color:T.sec,marginTop:2}}>{e.sede}</div>
                    </div>
                    <span style={{fontSize:13,fontWeight:700,color:cfg.c}}>{e.esito}</span>
                  </div>
                  {i<myExams.length-1&&<Divider/>}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ─── GUIDES LIST ────────────────────────────────────────────────────────────── */
const GuidesList = ({students, guides, onNewGuide, onEditGuide}) => {
  const [q, setQ] = useState("");

  const sorted = [...guides].sort((a,b)=>(b.data||"").localeCompare(a.data||""));
  const filtered = sorted.filter(g=>{
    const st = students.find(s=>s.id===g.sid);
    const name = st ? (st.cognome+" "+st.nome).toLowerCase() : "";
    return name.includes(q.toLowerCase()) || (g.luogo||"").toLowerCase().includes(q.toLowerCase());
  });

  return (
    <div style={{padding:"0 0 100px",animation:"fadeUp .35s ease"}}>
      <ScreenTitle>Guide</ScreenTitle>

      {/* Add */}
      <div style={{margin:"0 16px 14px"}}>
        <button onClick={()=>onNewGuide(null)} style={{
          width:"100%",padding:16,borderRadius:14,background:T.blue,
          border:"none",color:"#fff",fontSize:14,fontWeight:800,cursor:"pointer",
          display:"flex",alignItems:"center",justifyContent:"center",gap:10,
          boxShadow:`0 6px 20px rgba(29,110,245,.35)`,letterSpacing:"0.04em",
        }}>
          <span style={{display:"flex"}}>{Ico.wheel}</span> NUOVA GUIDA
        </button>
      </div>

      {/* Search */}
      <div style={{margin:"0 16px 14px",position:"relative"}}>
        <span style={{position:"absolute",left:14,top:"50%",transform:"translateY(-50%)",color:T.sec,display:"flex"}}>{Ico.search}</span>
        <input value={q} onChange={e=>setQ(e.target.value)} placeholder="Cerca per allievo o luogo..."
          style={{width:"100%",background:T.card,border:`1px solid ${T.border}`,borderRadius:12,padding:"12px 14px 12px 40px",color:T.pri,fontSize:14,outline:"none"}}
        />
      </div>

      {/* List */}
      <div style={{margin:"0 16px",background:T.card,borderRadius:16,border:`1px solid ${T.border}`,overflow:"hidden"}}>
        {filtered.length===0 && (
          <div style={{padding:36,textAlign:"center",color:T.sec,fontSize:13}}>
            {guides.length===0 ? "Nessuna guida registrata" : "Nessuna guida trovata"}
          </div>
        )}
        {filtered.map((g,i)=>{
          const st = students.find(s=>s.id===g.sid)||{nome:"—",cognome:"",id:0};
          const done = CHECKLIST.filter(v=>g.checks&&g.checks[v]).length;
          return (
            <div key={g.id}>
              <div style={{padding:"14px 16px",display:"flex",alignItems:"center",gap:12}}>
                <Avatar nome={st.nome} cognome={st.cognome} id={st.id} size={44}/>
                <div style={{flex:1,minWidth:0}}>
                  <div style={{fontSize:15,fontWeight:700,color:T.pri}}>{st.cognome} {st.nome}</div>
                  <div style={{fontSize:12,color:T.sec,marginTop:2}}>
                    {fmtDate(g.data)} · {g.ora} · {g.luogo||"—"}
                  </div>
                  <div style={{display:"flex",alignItems:"center",gap:6,marginTop:4}}>
                    <span style={{fontSize:11,color:T.blueL,fontWeight:600}}>Guida n° {g.num}</span>
                    <span style={{fontSize:11,color:T.sec}}>·</span>
                    <span style={{fontSize:11,color:done===CHECKLIST.length?T.green:T.sec}}>
                      {done}/{CHECKLIST.length} manovre
                    </span>
                    <span style={{fontSize:11,color:T.sec}}>·</span>
                    <span style={{
                      fontSize:10,fontWeight:700,
                      color:(g.status||"completata")==="completata"?T.green:T.orange,
                    }}>
                      {(g.status||"completata")==="completata"?"✓ Completata":"📅 In programma"}
                    </span>
                  </div>
                </div>
                <button onClick={()=>onEditGuide(g)} style={{
                  background:`${T.blue}20`,border:`1px solid ${T.blue}40`,
                  borderRadius:10,padding:"8px 12px",cursor:"pointer",
                  display:"flex",alignItems:"center",gap:6,color:T.blueL,
                }}>
                  <span style={{display:"flex"}}>{Ico.edit}</span>
                  <span style={{fontSize:12,fontWeight:700}}>Modifica</span>
                </button>
              </div>
              {i<filtered.length-1&&<Divider/>}
            </div>
          );
        })}
      </div>

    </div>
  );
};

/* ─── NEW GUIDE (scheda guida rapida) ───────────────────────────────────────── */
const NewGuide = ({students, guides, onSave, onBack, presetStudentId, editGuide, onDelete}) => {
  const isEdit = !!editGuide;
  const now = new Date();
  const todayISO = isoLocale(now);
  const nowTime  = now.toTimeString().slice(0,5);

  const [selId, setSel]   = useState(isEdit ? editGuide.sid : (presetStudentId||null));
  const [sSearch, setSS]  = useState(()=>{
    const sid = isEdit ? editGuide.sid : presetStudentId;
    const s = students.find(x=>x.id===sid);
    return s ? s.cognome+" "+s.nome : "";
  });
  const [dropOpen,setDrop]= useState(false);
  const [allievoErr, setAllievoErr] = useState(false);
  const [data, setData]   = useState(isEdit ? editGuide.data : todayISO);
  const [ora, setOra]     = useState(isEdit ? editGuide.ora : nowTime);
  const [luogo, setLuogo] = useState(isEdit ? editGuide.luogo : "");
  const [gpsState, setGps]= useState(isEdit ? "idle" : "idle");
  const [checks, setChecks] = useState(isEdit ? {...editGuide.checks} : {});
  const [nota,   setNota]   = useState(isEdit ? editGuide.nota : "");
  const [status, setStatus] = useState(isEdit ? (editGuide.status||"completata") : null);
  const [isSaving, setIsSaving] = useState(false);

  // GPS solo se nuova guida e luogo vuoto
  useEffect(()=>{
    if(isEdit || luogo) return;
    if(!("geolocation" in navigator)){ setGps("error"); return; }
    setGps("loading");
    navigator.geolocation.getCurrentPosition(
      async (pos)=>{
        try{
          const {latitude,longitude} = pos.coords;
          const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=12&accept-language=it`);
          const j = await r.json();
          const a = j.address || {};
          const city = a.city || a.town || a.village || a.municipality || a.county || "";
          if(city){ setLuogo(l => l || city); setGps("ok"); }
          else { setGps("error"); }
        }catch{ setGps("error"); }
      },
      ()=>{ setGps("denied"); },
      { timeout: 8000, maximumAge: 60000 }
    );
  }, []);

  const found = sSearch && !selId ? students.filter(s=>(s.cognome+" "+s.nome).toLowerCase().includes(sSearch.toLowerCase())).slice(0,4) : [];
  const guideNum = isEdit ? editGuide.num : (selId ? prossimoNumeroGuida(guides.filter(g=>g.sid===selId)) : 1);
  const toggle = voce => setChecks(c=>({...c,[voce]:!c[voce]}));

  const isGuidaFutura = () => {
    if(!data || !ora) return false;
    const guideDateTime = new Date(`${data}T${ora}`);
    const threshold = new Date(Date.now() + 60 * 60 * 1000);
    return guideDateTime > threshold;
  };

  const futuraBloccata = status === "completata" && isGuidaFutura();

  const save = async () => {
    if(isSaving) return;
    if(!selId) { setAllievoErr(true); return; }
    if(!status || futuraBloccata) return;
    setIsSaving(true);
    try {
      await onSave({
        id: isEdit ? editGuide.id : Date.now(),
        sid: selId,
        num: guideNum,
        data, ora, luogo,
        checks: {...checks},
        nota: nota.slice(0,50),
        status,
      });
    } finally { setIsSaving(false); }
  };

  const selStudent = students.find(s=>s.id===selId);

  return (
    <div style={{animation:"fadeUp .35s ease"}}>
      <div style={{display:"flex",alignItems:"center",gap:8,padding:"12px 16px",borderBottom:`1px solid ${T.border}`}}>
        <button onClick={onBack} style={{background:"none",border:"none",color:T.blue,cursor:"pointer",display:"flex",alignItems:"center",gap:4,padding:0}}>
          <span style={{display:"flex"}}>{Ico.chevL}</span>
          <span style={{fontSize:13,fontWeight:700,letterSpacing:"0.04em"}}>INDIETRO</span>
        </button>
        <div style={{flex:1,textAlign:"center",fontSize:14,fontWeight:800,letterSpacing:"0.08em"}}>{isEdit?"MODIFICA GUIDA":"NUOVA GUIDA"}</div>
        <div style={{width:70}}/>
      </div>

      <div style={{padding:"16px 16px 120px"}}>
        {/* Allievo */}
        <SectionCard icon={Ico.user} title="Allievo">
          {/* In modifica l'allievo non si cambia: il numero della guida è il suo (REV-010). */}
          {!presetStudentId && !isEdit && (
            <Field label="Seleziona allievo *" id="guida-allievo">
              <div style={{position:"relative"}}>
                <input id="guida-allievo" value={sSearch} onChange={e=>{setSS(e.target.value);setSel(null);setDrop(true);setAllievoErr(false)}}
                  placeholder="Cerca allievo..."
                  style={{width:"100%",background:T.card2,border:`1px solid ${allievoErr?T.red:selId?T.blue:T.border}`,borderRadius:10,padding:"12px 14px",color:T.pri,fontSize:14,outline:"none",transition:"border-color .2s"}}
                  onFocus={e=>{e.target.style.borderColor=allievoErr?T.red:T.blue;setDrop(true)}}
                  onBlur={e=>{setTimeout(()=>setDrop(false),200);e.target.style.borderColor=allievoErr?T.red:selId?T.blue:T.border}}
                />
                {dropOpen&&found.length>0&&(
                  <div style={{position:"absolute",top:"100%",left:0,right:0,zIndex:20,background:T.surface,border:`1px solid ${T.border}`,borderRadius:10,marginTop:4,overflow:"hidden"}}>
                    {found.map(s=>(
                      <div key={s.id} onMouseDown={()=>{setSel(s.id);setSS(s.cognome+" "+s.nome);setDrop(false);setAllievoErr(false)}}
                        style={{padding:"11px 14px",cursor:"pointer",display:"flex",alignItems:"center",gap:10,borderBottom:`1px solid ${T.border}`}}
                        onMouseEnter={e=>e.currentTarget.style.background=T.card}
                        onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
                        <Avatar nome={s.nome} cognome={s.cognome} id={s.id} size={32}/>
                        <div><div style={{fontSize:13,fontWeight:600}}>{s.cognome} {s.nome}</div><div style={{fontSize:11,color:T.sec}}>{s.patente}</div></div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              {allievoErr && (
                <div style={{marginTop:6,fontSize:12,color:T.red,fontWeight:600}}>
                  Seleziona un allievo per continuare.
                </div>
              )}
            </Field>
          )}
          {selStudent && (
            <div style={{display:"flex",alignItems:"center",gap:12,padding:"4px 0"}}>
              <Avatar nome={selStudent.nome} cognome={selStudent.cognome} id={selStudent.id} size={44}/>
              <div style={{flex:1}}>
                <div style={{fontSize:15,fontWeight:700}}>{selStudent.cognome} {selStudent.nome}</div>
                <div style={{fontSize:12,color:T.blueL,fontWeight:600,marginTop:2}}>Guida n° {guideNum}</div>
              </div>
            </div>
          )}
        </SectionCard>

        {/* Dettagli automatici */}
        <SectionCard icon={Ico.wheel} title="Dettagli Guida">
          <div style={{display:"flex",gap:10,marginBottom:16}}>
            <div style={{flex:"0 0 58%"}}>
              <div style={{fontSize:10,color:T.sec,fontWeight:700,letterSpacing:"0.08em",textTransform:"uppercase",marginBottom:7}}>Data</div>
              <input type="date" value={data} onChange={e=>setData(e.target.value)}
                style={{width:"100%",background:T.card2,border:`1px solid ${T.border}`,borderRadius:10,padding:"12px 10px",color:T.pri,fontSize:13,outline:"none",appearance:"none",WebkitAppearance:"none"}}/>
            </div>
            <div style={{flex:"0 0 calc(42% - 10px)"}}>
              <div style={{fontSize:10,color:T.sec,fontWeight:700,letterSpacing:"0.08em",textTransform:"uppercase",marginBottom:7}}>Ora</div>
              <input type="time" value={ora} onChange={e=>setOra(e.target.value)}
                style={{width:"100%",background:T.card2,border:`1px solid ${T.border}`,borderRadius:10,padding:"12px 10px",color:T.pri,fontSize:13,outline:"none",appearance:"none",WebkitAppearance:"none"}}/>
            </div>
          </div>
          <div style={{marginBottom:16}}>
            <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:7}}>
              <span style={{fontSize:10,color:T.sec,fontWeight:700,letterSpacing:"0.08em",textTransform:"uppercase"}}>Luogo</span>
              <span style={{fontSize:11,display:"flex",alignItems:"center",gap:4,
                color: gpsState==="ok"?T.green:gpsState==="loading"?T.blueL:T.sec}}>
                <span style={{display:"flex"}}>{Ico.pin}</span>
                {gpsState==="loading" ? "Rilevo posizione..."
                  : gpsState==="ok" ? "Posizione rilevata"
                  : gpsState==="denied" ? "GPS non attivo"
                  : gpsState==="error" ? "GPS non disponibile"
                  : ""}
              </span>
            </div>
            <input value={luogo} onChange={e=>setLuogo(e.target.value)}
              placeholder="Luogo della guida"
              style={{width:"100%",background:T.card2,border:`1px solid ${T.border}`,borderRadius:12,padding:"14px 16px",color:T.pri,fontSize:16,outline:"none"}}
              onFocus={e=>e.target.style.borderColor=T.blue}
              onBlur={e=>e.target.style.borderColor=T.border}
            />
          </div>
        </SectionCard>

        {/* Checklist */}
        <SectionCard icon={Ico.carCheck} title="Manovre Svolte">
          {CHECKLIST.map((voce,i)=>{
            const on = !!checks[voce];
            return (
              <div key={voce} onClick={()=>toggle(voce)} {...premi(()=>toggle(voce),{"aria-pressed":on})}
                style={{
                  display:"flex",alignItems:"center",gap:12,
                  padding:"13px 0",cursor:"pointer",
                  borderBottom:i<CHECKLIST.length-1?`1px solid ${T.border}`:"none",
                }}>
                <div style={{
                  width:24,height:24,borderRadius:7,flexShrink:0,
                  border:`2px solid ${on?T.green:T.border}`,
                  background:on?T.green:"transparent",
                  display:"flex",alignItems:"center",justifyContent:"center",
                  transition:"all .15s",
                }}>
                  {on&&<svg width="13" height="13" viewBox="0 0 13 13" fill="none"><path d="M3 6.5l2.5 2.5 5-6" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>}
                </div>
                <span style={{fontSize:15,fontWeight:600,color:on?T.pri:T.mid}}>{voce}</span>
              </div>
            );
          })}
        </SectionCard>

        {/* Note */}
        <SectionCard icon={Ico.clip} title="Note">
          <div style={{position:"relative"}}>
            <input value={nota} onChange={e=>setNota(e.target.value.slice(0,50))} maxLength={50}
              placeholder="Max 50 caratteri..."
              style={{width:"100%",background:T.card2,border:`1px solid ${T.border}`,borderRadius:10,padding:"12px 56px 12px 14px",color:T.pri,fontSize:14,outline:"none"}}
              onFocus={e=>e.target.style.borderColor=T.blue}
              onBlur={e=>e.target.style.borderColor=T.border}
            />
            <span style={{position:"absolute",right:14,top:"50%",transform:"translateY(-50%)",fontSize:11,color:T.sec,fontFamily:"monospace"}}>{nota.length}/50</span>
          </div>
        </SectionCard>

        {/* Stato guida */}
        <div style={{
          background:T.card,borderRadius:16,border:`1px solid ${T.border}`,
          padding:"16px",marginBottom:14,
        }}>
          <div style={{fontSize:11,color:T.sec,fontWeight:700,letterSpacing:"0.08em",textTransform:"uppercase",marginBottom:12}}>Stato guida</div>
          <div style={{display:"flex",gap:10}}>
            <button onClick={()=>setStatus("in_programma")} style={{
              flex:1,padding:"14px 0",borderRadius:12,cursor:"pointer",
              border:`2px solid ${status==="in_programma"?T.orange:T.border}`,
              background:status==="in_programma"?`${T.orange}20`:"transparent",
              color:status==="in_programma"?T.orange:T.sec,
              fontWeight:800,fontSize:13,letterSpacing:"0.02em",
              display:"flex",flexDirection:"column",alignItems:"center",gap:4,
              transition:"all .2s",
            }}>
              <span style={{fontSize:20}}>📅</span>
              <span>In programma</span>
            </button>
            <button onClick={()=>setStatus("completata")} style={{
              flex:1,padding:"14px 0",borderRadius:12,cursor:"pointer",
              border:`2px solid ${status==="completata"?T.green:T.border}`,
              background:status==="completata"?`${T.green}20`:"transparent",
              color:status==="completata"?T.green:T.sec,
              fontWeight:800,fontSize:13,letterSpacing:"0.02em",
              display:"flex",flexDirection:"column",alignItems:"center",gap:4,
              transition:"all .2s",
            }}>
              <span style={{fontSize:20}}>✅</span>
              <span>Completata</span>
            </button>
          </div>
          {futuraBloccata && (
            <div style={{
              marginTop:12,padding:"10px 14px",borderRadius:10,
              background:`${T.orange}15`,border:`1px solid ${T.orange}40`,
              fontSize:12,color:T.orange,fontWeight:600,lineHeight:1.4,
            }}>
              Non puoi segnare come completata una guida programmata nel futuro. Modifica data/ora oppure seleziona "In programma".
            </div>
          )}
        </div>

        {/* Salva */}
        <div style={{display:"flex",gap:10,marginTop:4}}>
          <button onClick={onBack} style={{flex:1,padding:16,borderRadius:14,cursor:"pointer",background:"rgba(239,68,68,.12)",border:`1px solid rgba(239,68,68,.3)`,color:T.red,fontSize:14,fontWeight:800,letterSpacing:"0.04em"}}>Annulla</button>
          <button onClick={save} disabled={!status||futuraBloccata||isSaving} style={{
            flex:2,padding:16,borderRadius:14,
            cursor:(!status||futuraBloccata||isSaving)?"not-allowed":"pointer",
            background:(!status||futuraBloccata||isSaving)?T.card2:T.blue,border:"none",
            color:(!status||futuraBloccata||isSaving)?T.sec:"#fff",fontSize:14,fontWeight:800,letterSpacing:"0.04em",
            boxShadow:(!status||futuraBloccata||isSaving)?"none":`0 6px 24px rgba(29,110,245,.4)`,
            display:"flex",alignItems:"center",justifyContent:"center",gap:8,
          }}>
            <span style={{display:"flex"}}>{Ico.wheel}</span> {isSaving?"Salvataggio...":(isEdit?"Salva Modifiche":"Salva Guida")}
          </button>
        </div>
        {isEdit && onDelete && (
          <button onClick={()=>onDelete(editGuide)} style={{
            width:"100%",marginTop:10,padding:14,borderRadius:14,cursor:"pointer",
            background:"rgba(239,68,68,.1)",border:"1px solid rgba(239,68,68,.3)",
            color:T.red,fontSize:14,fontWeight:800,letterSpacing:"0.04em",
          }}>🗑 Elimina guida</button>
        )}
      </div>
    </div>
  );
};

/* ─── EXAMS LIST (tab Esami) ─────────────────────────────────────────────────── */
const ExamsList = ({students, exams, onNewExam, onEditExam}) => {
  const [q,        setQ]    = useState("");
  const [filterEs, setFEs]  = useState("TUTTI");
  const [filterAn, setFAn]  = useState("Tutti");
  const [filterSe, setFSe]  = useState("Tutte");

  const todayISO = oggiLocale();
  const ESITO_CHIPS = ["TUTTI","IN PROGRAMMA","PROMOSSO","BOCCIATO","INTERROTTO"];
  const esitoMap = {"IN PROGRAMMA":"In programma","PROMOSSO":"Promosso","BOCCIATO":"Bocciato","INTERROTTO":"Interrotto"};

  // anni presenti negli esami, ordinati decrescenti
  const anni = ["Tutti", ...Array.from(new Set(exams.map(e=>(e.data||"").slice(0,4)).filter(Boolean))).sort((a,b)=>b-a)];
  const sedi = ["Tutte", ...SEDI];

  const sorted = [...exams].sort((a,b)=>(b.data||"").localeCompare(a.data||""));
  const filtered = sorted.filter(ex=>{
    const st = students.find(s=>s.id===ex.sid);
    const name = st ? (st.cognome+" "+st.nome).toLowerCase() : "";
    const matchQ  = name.includes(q.toLowerCase());
    const matchEs = filterEs==="TUTTI" || ex.esito===esitoMap[filterEs];
    const matchAn = filterAn==="Tutti" || (ex.data||"").slice(0,4)===filterAn;
    const matchSe = filterSe==="Tutte" || ex.sede===filterSe;
    return matchQ && matchEs && matchAn && matchSe;
  });

  const selectStyle = {
    background:T.card2, border:`1px solid ${T.border}`, borderRadius:10,
    padding:"9px 12px", color:T.mid, fontSize:13, outline:"none",
    appearance:"none", WebkitAppearance:"none", cursor:"pointer", flex:1,
  };

  return (
    <div style={{padding:"0 0 100px",animation:"fadeUp .35s ease"}}>
      <ScreenTitle>Esami</ScreenTitle>

      {/* Nuovo Esame in cima */}
      <div style={{margin:"0 16px 14px"}}>
        <button onClick={onNewExam} style={{
          width:"100%",padding:14,borderRadius:14,background:T.blue,
          border:"none",color:"#fff",fontSize:14,fontWeight:800,cursor:"pointer",
          display:"flex",alignItems:"center",justifyContent:"center",gap:10,
          boxShadow:`0 6px 20px rgba(29,110,245,.35)`,letterSpacing:"0.04em",
        }}>
          <span style={{display:"flex"}}>{Ico.plus}</span> NUOVO ESAME
        </button>
      </div>

      {/* Search */}
      <div style={{margin:"0 16px 12px",position:"relative"}}>
        <span style={{position:"absolute",left:14,top:"50%",transform:"translateY(-50%)",color:T.sec,display:"flex"}}>{Ico.search}</span>
        <input value={q} onChange={e=>setQ(e.target.value)} placeholder="Cerca per allievo..."
          style={{width:"100%",background:T.card,border:`1px solid ${T.border}`,borderRadius:12,padding:"12px 14px 12px 40px",color:T.pri,fontSize:14,outline:"none"}}
        />
      </div>

      {/* Chip filtro esito */}
      <div style={{display:"flex",gap:8,margin:"0 16px 10px",overflowX:"auto",paddingBottom:2}}>
        {ESITO_CHIPS.map(chip=>{
          const active = filterEs===chip;
          const col = chip==="PROMOSSO"?T.green:chip==="BOCCIATO"?T.red:chip==="IN PROGRAMMA"?T.orange:chip==="INTERROTTO"?T.blueL:T.blue;
          return (
            <button key={chip} onClick={()=>setFEs(chip)} style={{
              background:active?col:T.card,
              border:`1px solid ${active?col:T.border}`,
              color:active?"#fff":T.sec,
              borderRadius:20,padding:"7px 14px",fontSize:11,fontWeight:700,
              cursor:"pointer",whiteSpace:"nowrap",letterSpacing:"0.04em",
              transition:"all .2s",flexShrink:0,
            }}>{chip}</button>
          );
        })}
      </div>

      {/* Select anno + sede */}
      <div style={{display:"flex",gap:8,margin:"0 16px 14px"}}>
        <select value={filterAn} onChange={e=>setFAn(e.target.value)} style={selectStyle}>
          {anni.map(a=><option key={a} value={a}>{a==="Tutti"?"Anno: Tutti":a}</option>)}
        </select>
        <select value={filterSe} onChange={e=>setFSe(e.target.value)} style={selectStyle}>
          {sedi.map(s=><option key={s} value={s}>{s==="Tutte"?"Sede: Tutte":s}</option>)}
        </select>
      </div>

      {/* List */}
      <div style={{margin:"0 16px",background:T.card,borderRadius:16,border:`1px solid ${T.border}`,overflow:"hidden"}}>
        {filtered.length===0 && (
          <div style={{padding:36,textAlign:"center",color:T.sec,fontSize:13}}>
            {exams.length===0 ? "Nessun esame registrato" : "Nessun esame trovato"}
          </div>
        )}
        {filtered.map((ex,i)=>{
          const st = students.find(s=>s.id===ex.sid)||{nome:"—",cognome:"",id:0,patente:""};
          const cfg = statoCfg[ex.esito]||statoCfg["In corso"];
          return (
            <div key={ex.id}>
              <div style={{padding:"15px 16px",display:"flex",alignItems:"center",gap:12,cursor:"pointer"}}
                onClick={ex.esito==="In programma" && ex.data > todayISO && onEditExam ? ()=>onEditExam(ex) : undefined}
                {...(ex.esito==="In programma" && ex.data > todayISO && onEditExam ? premi(()=>onEditExam(ex)) : {})}
                onMouseEnter={e=>e.currentTarget.style.background=T.card2}
                onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
                <Avatar nome={st.nome} cognome={st.cognome} id={st.id} size={44}/>
                <div style={{flex:1,minWidth:0}}>
                  <div style={{fontSize:15,fontWeight:700,color:T.pri}}>{st.cognome} {st.nome}</div>
                  <div style={{fontSize:12,color:T.sec,marginTop:2}}>{fmtDate(ex.data)} · {ex.ora} · {ex.sede}</div>
                </div>
                {ex.esito==="In programma" && onEditExam && ex.data <= todayISO ? (
                  <button onClick={e=>{e.stopPropagation();onEditExam(ex);}} style={{
                    background:`${T.orange}20`,border:`1px solid ${T.orange}40`,
                    borderRadius:10,padding:"7px 12px",cursor:"pointer",
                    color:T.orange,fontSize:12,fontWeight:700,whiteSpace:"nowrap",
                  }}>Inserisci esito</button>
                ) : ex.esito==="In programma" && ex.data > todayISO ? (
                  <span style={{fontSize:12,fontWeight:700,color:T.blue,display:"flex",alignItems:"center",gap:4}}>
                    {ex.esito} {Ico.chevR}
                  </span>
                ) : (
                  <span style={{fontSize:13,fontWeight:700,color:cfg.c}}>{ex.esito||"—"}</span>
                )}
              </div>
              {i<filtered.length-1&&<Divider/>}
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ─── EDIT EXAM (inserisci esito su esame in programma) ─────────────────────── */
const EditExam = ({exam, students, onSave, onBack, onDelete}) => {
  const st = students.find(s=>s.id===exam.sid)||{nome:"",cognome:""};
  const [esito,     setEsito]    = useState("");
  const [motivo,    setMotivo]   = useState(exam.motivo||"");
  const [dettaglio, setDettaglio]= useState(exam.dettaglio||"");
  const [note,      setNote]     = useState(exam.note||"");
  const [confirm,   setConfirm]  = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const todayISO = oggiLocale();
  const isFuture = exam.data > todayISO;

  const EsitoBtn = ({val,color,icon,label}) => (
    <button onClick={()=>setEsito(val)} style={{
      flex:1,padding:"12px 6px",borderRadius:12,cursor:"pointer",
      border:`2px solid ${esito===val?color:T.border}`,
      background:esito===val?`${color}20`:"transparent",
      color:esito===val?color:T.sec,
      fontWeight:800,fontSize:12,letterSpacing:"0.04em",
      display:"flex",flexDirection:"column",alignItems:"center",gap:4,
      transition:"all .2s",
    }}>
      <span style={{fontSize:18,display:"flex"}}>{icon}</span>
      <span>{label}</span>
    </button>
  );

  // «Altro» vuole la descrizione, come nel nuovo esame (REV-013).
  const motivoOk = esito!=="Bocciato" || (!!motivo && (motivo!=="Altro" || !!dettaglio.trim()));
  const puoSalvare = !!esito && motivoOk;

  const doSave = () => {
    onSave({...exam, esito, motivo, dettaglio, note});
  };

  return (
    <div style={{animation:"fadeUp .35s ease"}}>
      <div style={{display:"flex",alignItems:"center",gap:8,padding:"10px 16px",borderBottom:`1px solid ${T.border}`}}>
        <button onClick={onBack} style={{background:"none",border:"none",color:T.blue,cursor:"pointer",display:"flex",alignItems:"center",gap:4,padding:0}}>
          <span style={{display:"flex"}}>{Ico.chevL}</span>
          <span style={{fontSize:13,fontWeight:700,letterSpacing:"0.04em"}}>INDIETRO</span>
        </button>
        <div style={{flex:1,textAlign:"center",fontSize:14,fontWeight:800,letterSpacing:"0.08em"}}>INSERISCI ESITO</div>
        <div style={{width:70}}/>
      </div>

      <div style={{padding:"16px 16px 100px"}}>
        {/* Riepilogo esame */}
        <div style={{background:T.card,borderRadius:16,border:`1px solid ${T.border}`,padding:16,marginBottom:16}}>
          <div style={{fontSize:11,color:T.sec,fontWeight:700,letterSpacing:"0.08em",textTransform:"uppercase",marginBottom:10}}>Esame in programma</div>
          <div style={{fontSize:16,fontWeight:800,color:T.pri}}>{st.cognome} {st.nome}</div>
          <div style={{fontSize:13,color:T.sec,marginTop:4}}>{fmtDate(exam.data)} · {exam.ora} · {exam.sede}</div>
        </div>

        {/* Esito */}
        {isFuture ? (
          <div style={{marginBottom:16,padding:"14px 16px",borderRadius:14,background:`${T.orange}15`,border:`1px solid ${T.orange}40`,fontSize:13,color:T.orange,fontWeight:600,lineHeight:1.6}}>
            Esame programmato per il {fmtDate(exam.data)}.<br/>L'esito si può inserire solo a partire da quel giorno.
          </div>
        ) : (
          <SectionCard icon={Ico.check} title="Esito esame">
            <div style={{display:"flex",gap:8}}>
              <EsitoBtn val="Promosso"   color={T.green}  icon={Ico.check} label="PROMOSSO"/>
              <EsitoBtn val="Bocciato"   color={T.red}    icon={Ico.xmark} label="BOCCIATO"/>
              <EsitoBtn val="Interrotto" color={T.blue}   icon={Ico.pause} label="INTERROTTO"/>
            </div>
          </SectionCard>
        )}

        {!isFuture && esito==="Bocciato" && (
          <SectionCard icon={Ico.clip} title="Motivo bocciatura">
            <TSelect value={motivo} onChange={e=>setMotivo(e.target.value)} options={["",...MOTIVI]}/>
            <div style={{marginTop:10}}>
              <TInput value={dettaglio} onChange={e=>setDettaglio(e.target.value)} placeholder={motivo==="Altro" ? "Descrizione (obbligatoria)" : "Dettaglio (facoltativo)"}/>
            </div>
          </SectionCard>
        )}

        <SectionCard icon={Ico.clip} title="Note (facoltative)">
          <TInput value={note} onChange={e=>setNote(e.target.value)} placeholder="Note aggiuntive..."/>
        </SectionCard>

        {!isFuture && esito==="Bocciato" && !motivo && (
          <div style={{marginBottom:10,padding:"10px 14px",borderRadius:10,background:`${T.red}15`,border:`1px solid ${T.red}40`,fontSize:12,color:T.red,fontWeight:600}}>
            Seleziona il motivo della bocciatura per procedere.
          </div>
        )}
        {!isFuture && esito==="Bocciato" && motivo==="Altro" && !dettaglio.trim() && (
          <div style={{marginBottom:10,padding:"10px 14px",borderRadius:10,background:`${T.red}15`,border:`1px solid ${T.red}40`,fontSize:12,color:T.red,fontWeight:600}}>
            Inserisci una descrizione per il motivo "Altro".
          </div>
        )}
        {!isFuture && (
          <button onClick={()=>{if(puoSalvare)setConfirm(true);}} disabled={!puoSalvare} style={{
            width:"100%",padding:16,borderRadius:14,border:"none",
            background:puoSalvare?T.blue:T.card2,
            color:puoSalvare?"#fff":T.sec,
            fontSize:15,fontWeight:800,cursor:puoSalvare?"pointer":"not-allowed",
            boxShadow:puoSalvare?`0 8px 24px rgba(29,110,245,.35)`:"none",
            letterSpacing:"0.04em",
          }}>SALVA ESITO</button>
        )}

        {onDelete && (
          <button onClick={()=>setConfirmDelete(true)} style={{
            width:"100%",marginTop:10,padding:14,borderRadius:14,cursor:"pointer",
            background:"rgba(239,68,68,.1)",border:"1px solid rgba(239,68,68,.3)",
            color:T.red,fontSize:14,fontWeight:800,letterSpacing:"0.04em",
          }}>🗑 Elimina esame</button>
        )}
      </div>

      {/* Modal conferma eliminazione */}
      {confirmDelete && (
        <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,.78)",zIndex:200,display:"flex",alignItems:"center",justifyContent:"center",padding:24}}>
          <div style={{width:"100%",maxWidth:360,background:T.surface,borderRadius:20,border:`1px solid ${T.border}`,padding:"24px 22px",animation:"fadeUp .2s ease"}}>
            <div style={{fontSize:17,fontWeight:800,textAlign:"center",marginBottom:8}}>Eliminare questo esame?</div>
            <div style={{fontSize:13,color:T.mid,textAlign:"center",lineHeight:1.5,marginBottom:22}}>
              L'esame in programma di <b style={{color:T.pri}}>{st.cognome} {st.nome}</b> del <b style={{color:T.pri}}>{fmtDate(exam.data)}</b> verrà eliminato. L'azione non è reversibile.
            </div>
            <div style={{display:"flex",gap:10}}>
              <button onClick={()=>setConfirmDelete(false)} style={{flex:1,padding:14,borderRadius:12,cursor:"pointer",background:"transparent",border:`1px solid ${T.border}`,color:T.mid,fontSize:14,fontWeight:700}}>Annulla</button>
              <button onClick={()=>{setConfirmDelete(false);onDelete(exam);}} style={{flex:1,padding:14,borderRadius:12,cursor:"pointer",background:T.red,border:"none",color:"#fff",fontSize:14,fontWeight:800}}>Elimina</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal conferma */}
      {confirm && (
        <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,.78)",zIndex:200,display:"flex",alignItems:"center",justifyContent:"center",padding:24}}>
          <div style={{width:"100%",maxWidth:360,background:T.surface,borderRadius:20,border:`1px solid ${T.border}`,padding:"24px 22px",animation:"fadeUp .2s ease"}}>
            <div style={{fontSize:17,fontWeight:800,textAlign:"center",marginBottom:8}}>Confermi l'esito?</div>
            <div style={{fontSize:13,color:T.mid,textAlign:"center",lineHeight:1.5,marginBottom:6}}>
              Stai per registrare l'esame di <b style={{color:T.pri}}>{st.cognome} {st.nome}</b> come <b style={{color:esito==="Promosso"?T.green:esito==="Bocciato"?T.red:T.blueL}}>{esito}</b>.
            </div>
            <div style={{fontSize:12,color:T.orange,textAlign:"center",lineHeight:1.5,marginBottom:22,fontWeight:600}}>
              Una volta salvato, l'esito non sarà più modificabile.
            </div>
            <div style={{display:"flex",gap:10}}>
              <button onClick={()=>setConfirm(false)} style={{flex:1,padding:14,borderRadius:12,cursor:"pointer",background:"transparent",border:`1px solid ${T.border}`,color:T.mid,fontSize:14,fontWeight:700}}>Annulla</button>
              <button onClick={()=>{setConfirm(false);doSave();}} style={{flex:1,padding:14,borderRadius:12,cursor:"pointer",background:T.blue,border:"none",color:"#fff",fontSize:14,fontWeight:800}}>Conferma</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* ─── NEW EXAM ───────────────────────────────────────────────────────────────── */
const NewExam = ({students,guides,exams,onSave,onBack,presetStudentId}) => {
  const now = new Date();
  const todayISO = isoLocale(now);
  const nowTime  = now.toTimeString().slice(0,5);

  // Dalla scheda dell'allievo l'allievo arriva già scelto (QA-006).
  const [sSearch, setSS] = useState(()=>{ const s = students.find(x=>x.id===presetStudentId); return s ? s.cognome+" "+s.nome : ""; });
  const [selId,   setSel] = useState(()=>students.some(x=>x.id===presetStudentId) ? presetStudentId : null);
  const [eData, setED] = useState({data:todayISO,ora:nowTime,sede:"",esito:"",motivo:"",dettaglio:"",note:""});
  const [gpsState, setGps] = useState("idle");
  const [isSaving, setIsSaving] = useState(false);

  // ─── GPS + reverse geocoding per sede esame ───
  useEffect(()=>{
    if(!("geolocation" in navigator)){ setGps("error"); return; }
    setGps("loading");
    navigator.geolocation.getCurrentPosition(
      async (pos)=>{
        try{
          const {latitude,longitude} = pos.coords;
          const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=12&accept-language=it`);
          const j = await r.json();
          const a = j.address || {};
          const city = a.city || a.town || a.village || a.municipality || a.county || "";
          if(city){ setED(d=>({...d,sede:d.sede || city})); setGps("ok"); }
          else { setGps("error"); }
        }catch{ setGps("error"); }
      },
      ()=>{ setGps("denied"); },
      { timeout: 8000, maximumAge: 60000 }
    );
  }, []);
  const [dropOpen,setDrop] = useState(false);
  const [confirm, setConfirm] = useState(false);

  const found = sSearch ? students.filter(s=>(s.cognome+" "+s.nome).toLowerCase().includes(sSearch.toLowerCase())).slice(0,4) : [];

  const selStudent = selId ? students.find(s=>s.id===selId) : null;
  const guideCount = selId ? (guides||[]).filter(g=>g.sid===selId).length : null;
  const foglioScaduto  = selStudent && selStudent.foglio_rosa_scadenza && selStudent.foglio_rosa_scadenza < todayISO;
  const foglioMancante = selStudent && !selStudent.foglio_rosa_scadenza;
  const existingExam   = selId ? (exams||[]).find(e=>e.sid===selId && e.esito==="In programma") : null;

  const pickStudent = s => {
    setSel(s.id);
    setSS(s.cognome+" "+s.nome);
    setDrop(false);
  };

  const EsitoBtn = ({val,color,icon,label}) => (
    <button onClick={()=>setED({...eData,esito:val,motivo:"",dettaglio:""})} style={{
      flex:1,padding:"13px 0",borderRadius:12,cursor:"pointer",
      border:`2px solid ${eData.esito===val?color:T.border}`,
      background:eData.esito===val?`${color}20`:"transparent",
      color:eData.esito===val?color:T.sec,
      fontWeight:800,fontSize:12,letterSpacing:"0.06em",
      display:"flex",alignItems:"center",justifyContent:"center",gap:7,
      transition:"all .2s",
      boxShadow:eData.esito===val?`0 0 18px ${color}30`:"none",
    }}>
      {icon}<span>{label}</span>
    </button>
  );

  const doSave = async () => {
    if(isSaving) return;
    setIsSaving(true);
    try {
      const exam = {id:Date.now(), sid:selId, ...eData};
      await onSave(exam, null);
    } finally { setIsSaving(false); }
  };

  const isExamFuture = eData.data > todayISO;

  // validazione minima prima di chiedere conferma
  const motivoOk = eData.esito !== "Bocciato" || (!!eData.motivo && (eData.motivo !== "Altro" || !!eData.dettaglio.trim())); // .trim() come in EditExam (QA-007)
  const canSave = !!selId && !!eData.esito && !foglioScaduto && !existingExam && motivoOk;
  const isProgramma = eData.esito === "In programma";
  const tryToSave = () => {
    if(!canSave || isSaving) return;
    if(isProgramma) { doSave(); return; } // salva direttamente, nessuna modale
    setConfirm(true);
  };

  return (
    <div style={{animation:"fadeUp .35s ease"}}>
      {/* Back + title */}
      <div style={{
        display:"flex",alignItems:"center",gap:8,
        padding:"10px 16px 10px",
        borderBottom:`1px solid ${T.border}`,
      }}>
        <button onClick={onBack} style={{background:"none",border:"none",color:T.blue,cursor:"pointer",display:"flex",alignItems:"center",gap:4,padding:0}}>
          <span style={{display:"flex"}}>{Ico.chevL}</span>
          <span style={{fontSize:13,fontWeight:700,letterSpacing:"0.04em"}}>INDIETRO</span>
        </button>
        <div style={{flex:1,textAlign:"center",fontSize:14,fontWeight:800,letterSpacing:"0.08em"}}>NUOVO ESAME</div>
        <div style={{width:60}}/>
      </div>

      <div style={{padding:"14px 16px 120px"}}>

        {/* DATI ALLIEVO */}
        <SectionCard icon={Ico.user} title="Dati Allievo">
          {/* Autocomplete */}
          <Field label="Allievo" id="esame-allievo">
            <div style={{position:"relative"}}>
              <div style={{display:"flex",gap:8}}>
                <div style={{flex:1,position:"relative"}}>
                  <input id="esame-allievo" value={sSearch} onChange={e=>{setSS(e.target.value);setSel(null);setDrop(true)}}
                    placeholder="Cerca allievo..."
                    style={{width:"100%",background:T.card2,border:`1px solid ${T.border}`,borderRadius:10,padding:"11px 14px",color:T.pri,fontSize:14,outline:"none"}}
                    onFocus={e=>{e.target.style.borderColor=T.blue}}
                    onBlur={e=>{e.target.style.borderColor=T.border;setTimeout(()=>setDrop(false),200)}}
                  />
                </div>
              </div>
              {dropOpen&&found.length>0&&(
                <div style={{
                  position:"absolute",top:"100%",left:0,right:0,zIndex:20,
                  background:T.surface,border:`1px solid ${T.border}`,borderRadius:10,marginTop:4,overflow:"hidden",
                }}>
                  {found.map(s=>(
                    <div key={s.id} onMouseDown={()=>pickStudent(s)}
                      style={{padding:"10px 14px",cursor:"pointer",display:"flex",alignItems:"center",gap:10,borderBottom:`1px solid ${T.border}`}}
                      onMouseEnter={e=>e.currentTarget.style.background=T.card}
                      onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
                      <Avatar nome={s.nome} cognome={s.cognome} id={s.id} size={30}/>
                      <div><div style={{fontSize:13,fontWeight:600}}>{s.cognome} {s.nome}</div><div style={{fontSize:11,color:T.sec}}>{fmtDate(s.dob)}</div></div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Field>

          {sSearch && !selId && found.length===0 && (
            <div style={{marginTop:8,padding:"10px 14px",borderRadius:10,background:`${T.orange}15`,border:`1px solid ${T.orange}40`,fontSize:12,color:T.orange,fontWeight:600}}>
              Allievo non trovato — aggiungilo prima dalla sezione Allievi.
            </div>
          )}

          {selId && guideCount!==null && (
            <div style={{
              margin:"8px 0 0",padding:"10px 14px",borderRadius:10,
              background:`${T.blue}15`,border:`1px solid ${T.blue}30`,
              display:"flex",alignItems:"center",gap:8,
            }}>
              <span style={{color:T.blueL,display:"flex"}}>{Ico.wheel}</span>
              <span style={{fontSize:13,color:T.mid}}>Guide registrate: <b style={{color:T.blueL,fontWeight:800}}>{guideCount}</b></span>
            </div>
          )}

          {existingExam && (
            <div style={{marginTop:8,padding:"10px 14px",borderRadius:10,background:`${T.red}15`,border:`1px solid ${T.red}40`,fontSize:12,color:T.red,fontWeight:600}}>
              Esame già in programma per il {fmtDate(existingExam.data)}{existingExam.sede ? ` a ${existingExam.sede}` : ""} — inserisci l'esito prima di crearne uno nuovo.
            </div>
          )}
          {!existingExam && foglioScaduto && (
            <div style={{marginTop:8,padding:"10px 14px",borderRadius:10,background:`${T.red}15`,border:`1px solid ${T.red}40`,fontSize:12,color:T.red,fontWeight:600}}>
              Foglio rosa scaduto il {fmtDate(selStudent.foglio_rosa_scadenza)} — prenotazione esame bloccata.
            </div>
          )}
          {!existingExam && foglioMancante && !foglioScaduto && (
            <div style={{marginTop:8,padding:"10px 14px",borderRadius:10,background:`${T.orange}15`,border:`1px solid ${T.orange}40`,fontSize:12,color:T.orange,fontWeight:600}}>
              Foglio rosa non registrato — verifica manualmente.
            </div>
          )}
        </SectionCard>

        {/* DATI ESAME */}
        <SectionCard icon={Ico.clip} title="Dati Esame">
          <div style={{display:"flex",gap:10,marginBottom:16}}>
            <div style={{flex:"0 0 58%"}}>
              <div style={{fontSize:10,color:T.sec,fontWeight:700,letterSpacing:"0.08em",textTransform:"uppercase",marginBottom:7}}>Data esame</div>
              <div style={{position:"relative"}}>
                <input type="date" value={eData.data} onChange={e=>{const d=e.target.value;setED({...eData,data:d,esito:d>todayISO?"In programma":eData.esito});}}
                  style={{width:"100%",background:T.card2,border:`1px solid ${T.border}`,borderRadius:10,padding:"11px 10px",color:T.pri,fontSize:13,outline:"none",appearance:"none",WebkitAppearance:"none"}}
                  onFocus={e=>e.target.style.borderColor=T.blue}
                  onBlur={e=>e.target.style.borderColor=T.border}
                />
              </div>
            </div>
            <div style={{flex:"0 0 calc(42% - 10px)"}}>
              <div style={{fontSize:10,color:T.sec,fontWeight:700,letterSpacing:"0.08em",textTransform:"uppercase",marginBottom:7}}>Ora</div>
              <div style={{position:"relative"}}>
                <input type="time" value={eData.ora} onChange={e=>setED({...eData,ora:e.target.value})}
                  style={{width:"100%",background:T.card2,border:`1px solid ${T.border}`,borderRadius:10,padding:"11px 10px",color:T.pri,fontSize:13,outline:"none",appearance:"none",WebkitAppearance:"none"}}
                  onFocus={e=>e.target.style.borderColor=T.blue}
                  onBlur={e=>e.target.style.borderColor=T.border}
                />
              </div>
            </div>
          </div>

          <div style={{marginBottom:16}}>
            <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:7}}>
              <span style={{fontSize:10,color:T.sec,fontWeight:700,letterSpacing:"0.08em",textTransform:"uppercase"}}>Sede esame</span>
              <span style={{fontSize:11,display:"flex",alignItems:"center",gap:4,
                color: gpsState==="ok"?T.green:gpsState==="loading"?T.blueL:T.sec}}>
                <span style={{display:"flex"}}>{Ico.pin}</span>
                {gpsState==="loading" ? "Rilevo posizione..."
                  : gpsState==="ok" ? "Posizione rilevata"
                  : gpsState==="denied" ? "GPS non attivo"
                  : gpsState==="error" ? "GPS non disponibile"
                  : ""}
              </span>
            </div>
            <input value={eData.sede} onChange={e=>setED({...eData,sede:e.target.value})}
              placeholder="Sede dell'esame"
              style={{width:"100%",background:T.card2,border:`1px solid ${T.border}`,borderRadius:12,padding:"14px 16px",color:T.pri,fontSize:16,outline:"none"}}
              onFocus={e=>e.target.style.borderColor=T.blue}
              onBlur={e=>e.target.style.borderColor=T.border}
            />
          </div>

          <Field label="Esito">
            <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
              <EsitoBtn val="In programma" color={T.orange} icon="📅" label="IN PROGRAMMA"/>
              {!isExamFuture && <>
                <EsitoBtn val="Promosso"   color={T.green}  icon={Ico.check} label="PROMOSSO"/>
                <EsitoBtn val="Bocciato"   color={T.red}    icon={Ico.xmark} label="BOCCIATO"/>
                <EsitoBtn val="Interrotto" color={T.blue}   icon={Ico.pause} label="INTERROTTO"/>
              </>}
            </div>
            {isExamFuture && (
              <div style={{marginTop:8,fontSize:11,color:T.sec}}>Per un esame futuro è disponibile solo "In programma".</div>
            )}
          </Field>

          {eData.esito==="Bocciato"&&(
            <div style={{animation:"fadeUp .2s ease"}}>
              <Field label="Motivo bocciatura *">
                <TSelect value={eData.motivo} onChange={e=>setED({...eData,motivo:e.target.value,dettaglio:""})} options={MOTIVI} placeholder="Seleziona motivo"/>
              </Field>
              {eData.motivo==="Altro" ? (
                <Field label="Descrizione *">
                  <TTextarea value={eData.dettaglio} onChange={e=>setED({...eData,dettaglio:e.target.value})} rows={2} placeholder="Descrivi il motivo..."/>
                </Field>
              ) : (
                <Field label="Dettaglio (facoltativo)">
                  <TTextarea value={eData.dettaglio} onChange={e=>setED({...eData,dettaglio:e.target.value})} rows={2} placeholder="Descrivi l'errore specifico..."/>
                </Field>
              )}
              {!eData.motivo && (
                <div style={{marginTop:4,padding:"8px 12px",borderRadius:10,background:`${T.red}15`,border:`1px solid ${T.red}40`,fontSize:12,color:T.red,fontWeight:600}}>
                  Seleziona il motivo della bocciatura per procedere.
                </div>
              )}
              {eData.motivo==="Altro" && !eData.dettaglio.trim() && (
                <div style={{marginTop:4,padding:"8px 12px",borderRadius:10,background:`${T.red}15`,border:`1px solid ${T.red}40`,fontSize:12,color:T.red,fontWeight:600}}>
                  Inserisci una descrizione per il motivo "Altro".
                </div>
              )}
            </div>
          )}

          <Field label="Note esame (facoltative)">
            <TTextarea value={eData.note} onChange={e=>setED({...eData,note:e.target.value})} rows={2} placeholder="Note aggiuntive sull'esame..."/>
          </Field>
        </SectionCard>

        {/* Action buttons */}
        <div style={{display:"flex",gap:10,marginTop:8,marginBottom:20}}>
          <button onClick={onBack} style={{
            flex:1,padding:15,borderRadius:14,cursor:"pointer",
            background:"rgba(239,68,68,.12)",border:`1px solid rgba(239,68,68,.3)`,
            color:T.red,fontSize:14,fontWeight:800,letterSpacing:"0.04em",
            display:"flex",alignItems:"center",justifyContent:"center",gap:8,
          }}>
            <span style={{display:"flex"}}>{Ico.trash}</span> CANCELLA
          </button>
          <button onClick={tryToSave} disabled={!canSave||isSaving} style={{
            flex:2,padding:15,borderRadius:14,cursor:(canSave&&!isSaving)?"pointer":"not-allowed",
            background:(canSave&&!isSaving)?T.blue:T.card2,border:"none",
            color:(canSave&&!isSaving)?"#fff":T.sec,fontSize:14,fontWeight:800,letterSpacing:"0.04em",
            display:"flex",alignItems:"center",justifyContent:"center",gap:8,
            boxShadow:(canSave&&!isSaving)?`0 6px 24px rgba(29,110,245,.4)`:"none",
          }}>
            <span style={{display:"flex"}}>{Ico.save}</span> {isSaving?"Salvataggio...":"SALVA ESAME"}
          </button>
        </div>
      </div>

      {/* Modal conferma */}
      {confirm && (
        <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,.78)",zIndex:200,display:"flex",alignItems:"center",justifyContent:"center",padding:24}}
          onClick={e=>e.target===e.currentTarget&&setConfirm(false)}>
          <div style={{
            width:"100%",maxWidth:360,background:T.surface,
            borderRadius:20,border:`1px solid ${T.border}`,padding:"24px 22px",
            animation:"fadeUp .2s ease",
          }}>
            <div style={{
              width:52,height:52,borderRadius:14,margin:"0 auto 16px",
              background:`${T.orange}20`,border:`1px solid ${T.orange}40`,
              display:"flex",alignItems:"center",justifyContent:"center",color:T.orange,
            }}>
              <svg width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M13 3L2 22h22z"/><line x1="13" y1="10" x2="13" y2="15"/><circle cx="13" cy="18.5" r="0.6" fill="currentColor"/></svg>
            </div>
            <div style={{fontSize:17,fontWeight:800,textAlign:"center",marginBottom:8}}>Confermi l'esito?</div>
            <div style={{fontSize:13,color:T.mid,textAlign:"center",lineHeight:1.5,marginBottom:6}}>
              Stai per registrare l'esame di <b style={{color:T.pri}}>{selStudent?.cognome} {selStudent?.nome}</b> come <b style={{color: eData.esito==="Promosso"?T.green:eData.esito==="Bocciato"?T.red:T.blueL}}>{eData.esito}</b>.
            </div>
            <div style={{fontSize:12,color:T.orange,textAlign:"center",lineHeight:1.5,marginBottom:22,fontWeight:600}}>
              Una volta salvato, l'esito non sarà più modificabile.
            </div>
            <div style={{display:"flex",gap:10}}>
              <button onClick={()=>setConfirm(false)} style={{
                flex:1,padding:14,borderRadius:12,cursor:"pointer",
                background:"transparent",border:`1px solid ${T.border}`,
                color:T.mid,fontSize:14,fontWeight:700,
              }}>Annulla</button>
              <button onClick={()=>{setConfirm(false);doSave();}} disabled={isSaving} style={{
                flex:1,padding:14,borderRadius:12,cursor:isSaving?"not-allowed":"pointer",
                background:isSaving?T.card2:T.blue,border:"none",color:isSaving?T.sec:"#fff",fontSize:14,fontWeight:800,
              }}>{isSaving?"Salvataggio...":"Conferma"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* ─── STATISTICS ─────────────────────────────────────────────────────────────── */
const Statistics = ({students,exams,guides}) => {
  const currentYear = String(new Date().getFullYear());
  const [year, setYear] = useState("Tutti");

  const matchYear = (e,yr) => yr==="Tutti" || (e.data && String(e.data).slice(0,4)===yr);

  const filtered = exams.filter(e => matchYear(e,year));
  const total  = filtered.filter(e=>e.esito!=="In programma").length;
  const prom   = filtered.filter(e=>e.esito==="Promosso").length;
  const bocc   = filtered.filter(e=>e.esito==="Bocciato").length;
  const inter  = filtered.filter(e=>e.esito==="Interrotto").length;
  // Una base sola per le tre percentuali: gli esami conclusi (REV-012).
  const {base: baseEsiti, promossi: pctP, bocciati: pctB, interrotti: pctI} = percentualiEsiti(filtered);
  const sommaArrotondata = baseEsiti>0 && pctP+pctB+pctI!==100;

  // ─── Confronto anno su anno (% successo = promossi su promossi+bocciati) ───
  const successRate = (yr) => {
    const ex = exams.filter(e=> e.data && String(e.data).slice(0,4)===yr);
    const p = ex.filter(e=>e.esito==="Promosso").length;
    const b = ex.filter(e=>e.esito==="Bocciato").length;
    return { rate: (p+b)>0 ? Math.round(p/(p+b)*100) : null, count: p+b };
  };
  const cmpYear  = year==="Tutti" ? currentYear : year;
  const prevYear = String(Number(cmpYear)-1);
  const cur  = successRate(cmpYear);
  const prev = successRate(prevYear);
  const delta = (cur.rate!==null && prev.rate!==null) ? cur.rate - prev.rate : null;

  // Donut data — match esatto sui motivi standard
  const motiCount = {};
  MOTIVI.forEach(m=>motiCount[m]=0);
  filtered.filter(e=>e.esito==="Bocciato"&&e.motivo).forEach(e=>{
    const key = MOTIVI.includes(e.motivo) ? e.motivo : "Altro";
    motiCount[key]=(motiCount[key]||0)+1;
  });
  const boccTot = Object.values(motiCount).reduce((a,b)=>a+b,0)||1;
  const CHART_COLORS = ["#EF4444","#F59E0B","#10B981","#3B82F6","#8B5CF6","#EC4899","#14B8A6"];
  const donutData = Object.entries(motiCount)
    .filter(([,v])=>v>0)
    .map(([label,count],i)=>({
      label: label.split(" ")[0],
      count,
      pct:Math.round(count/boccTot*100),
      color:CHART_COLORS[i%CHART_COLORS.length],
    }));

  // ─── Statistiche Guide ───
  const allGuides      = guides || [];
  const completed      = allGuides.filter(g=>(g.status||"completata")==="completata");
  const guidesFiltered = completed.filter(g => matchYear(g, year));
  const guidesTotal    = completed.length;
  const guidesPeriod   = guidesFiltered.length;
  const guidesPrevYr   = completed.filter(g=> g.data && String(g.data).slice(0,4)===prevYear).length;
  const guidesCurYr    = completed.filter(g=> g.data && String(g.data).slice(0,4)===cmpYear).length;
  const guidesDelta    = guidesCurYr - guidesPrevYr;
  // media per allievo (sul periodo selezionato)
  const studentsWithGuides = new Set(guidesFiltered.map(g=>g.sid)).size;
  const avgPerStudent = studentsWithGuides>0 ? (guidesPeriod/studentsWithGuides).toFixed(1) : "0";

  const SCard = ({label,val,sub,accent}) => (
    <div style={{
      background:T.card,borderRadius:14,border:`1px solid ${T.border}`,
      borderTop:`3px solid ${accent||T.border}`,
      padding:"14px",textAlign:"center",flex:1,minWidth:0,
    }}>
      <div style={{fontSize:10,color:T.sec,fontWeight:700,letterSpacing:"0.08em",textTransform:"uppercase",marginBottom:6}}>{label}</div>
      <div style={{fontSize:26,fontWeight:900,color:accent||T.pri,fontFamily:"'Barlow Condensed'"}}>{val}</div>
      {sub&&<div style={{fontSize:11,color:accent||T.sec,fontWeight:700,marginTop:2}}>{sub}</div>}
    </div>
  );

  return (
    <div style={{padding:"0 0 100px",animation:"fadeUp .35s ease"}}>
      <ScreenTitle>Statistiche</ScreenTitle>

      {/* Filters */}
      <div style={{margin:"0 16px 16px"}}>
        <select value={year} onChange={e=>setYear(e.target.value)} style={{width:"100%",background:T.card,border:`1px solid ${T.border}`,borderRadius:10,padding:"12px 14px",color:T.pri,fontSize:14,outline:"none",appearance:"none",cursor:"pointer"}}>
          {["Tutti",currentYear,String(Number(currentYear)-1),String(Number(currentYear)-2),String(Number(currentYear)-3)].map(y=><option key={y}>{y}</option>)}
        </select>
      </div>

      {/* Confronto anno su anno */}
      <div style={{margin:"0 16px 20px",background:T.card,borderRadius:16,border:`1px solid ${T.border}`,padding:"16px"}}>
        <div style={{fontSize:11,color:T.sec,fontWeight:700,letterSpacing:"0.08em",textTransform:"uppercase",marginBottom:14}}>Il Tuo Andamento</div>
        <div style={{display:"flex",alignItems:"center",gap:12}}>
          {/* anno precedente */}
          <div style={{flex:1,textAlign:"center"}}>
            <div style={{fontSize:11,color:T.sec,marginBottom:4}}>{prevYear}</div>
            <div style={{fontSize:30,fontWeight:900,color:T.sec,fontFamily:"'Barlow Condensed'",lineHeight:1}}>
              {prev.rate!==null?`${prev.rate}%`:"—"}
            </div>
            <div style={{fontSize:10,color:T.sec,marginTop:3}}>{prev.count} esami</div>
          </div>

          {/* freccia delta */}
          <div style={{flexShrink:0,textAlign:"center",minWidth:60}}>
            {delta!==null ? (
              <>
                <div style={{
                  fontSize:22,fontWeight:900,fontFamily:"'Barlow Condensed'",
                  color: delta>0?T.green:delta<0?T.red:T.sec,
                }}>
                  {delta>0?"▲":delta<0?"▼":"="}
                </div>
                <div style={{
                  fontSize:13,fontWeight:800,
                  color: delta>0?T.green:delta<0?T.red:T.sec,
                }}>
                  {delta>0?"+":""}{delta}%
                </div>
              </>
            ) : (
              <div style={{fontSize:13,color:T.sec}}>—</div>
            )}
          </div>

          {/* anno corrente */}
          <div style={{flex:1,textAlign:"center"}}>
            <div style={{fontSize:11,color:T.blueL,fontWeight:700,marginBottom:4}}>{cmpYear}</div>
            <div style={{fontSize:30,fontWeight:900,color:T.blue,fontFamily:"'Barlow Condensed'",lineHeight:1}}>
              {cur.rate!==null?`${cur.rate}%`:"—"}
            </div>
            <div style={{fontSize:10,color:T.sec,marginTop:3}}>{cur.count} esami</div>
          </div>
        </div>
        {delta!==null && (
          <div style={{
            marginTop:14,padding:"10px 14px",borderRadius:10,
            background: delta>0?"rgba(16,185,129,.1)":delta<0?"rgba(239,68,68,.1)":T.card2,
            fontSize:12,fontWeight:600,textAlign:"center",
            color: delta>0?T.green:delta<0?T.red:T.sec,
          }}>
            {delta>0
              ? `Tasso di successo in crescita rispetto al ${prevYear}`
              : delta<0
              ? `Tasso di successo in calo rispetto al ${prevYear}`
              : `Tasso di successo stabile rispetto al ${prevYear}`}
          </div>
        )}
      </div>

      {/* Summary label */}
      <div style={{margin:"0 16px 10px",fontSize:11,color:T.sec,fontWeight:700,letterSpacing:"0.08em",textTransform:"uppercase"}}>Riepilogo {year==="Tutti"?"Generale":year}</div>

      {/* Stats cards */}
      <div style={{display:"flex",gap:10,margin:"0 16px 20px"}}>
        <SCard label="Esami Totali" val={total}/>
        <SCard label="Promossi"     val={prom} sub={`${pctP}%`} accent={T.green}/>
        <SCard label="Bocciati"     val={bocc} sub={`${pctB}%`} accent={T.red}/>
        <SCard label="Interrotti"   val={inter} sub={`${pctI}%`} accent={T.orange}/>
      </div>
      {baseEsiti>0 && (
        <div style={{margin:"-12px 16px 20px",fontSize:11,color:T.sec}}>
          Percentuali sugli esami conclusi{sommaArrotondata ? " (somma arrotondata)" : ""}.
        </div>
      )}

      {/* Chart */}
      <div style={{margin:"0 16px",background:T.card,borderRadius:16,border:`1px solid ${T.border}`,padding:"16px"}}>
        <div style={{fontSize:11,color:T.sec,fontWeight:700,letterSpacing:"0.08em",textTransform:"uppercase",marginBottom:16}}>Bocciature per Motivo</div>
        {donutData.length>0
          ? <DonutChart data={donutData}/>
          : <div style={{textAlign:"center",color:T.sec,fontSize:13,padding:"24px 0"}}>Nessuna bocciatura registrata</div>
        }
      </div>

      {/* ─── Sezione Guide ─── */}
      <div style={{margin:"24px 16px 10px",fontSize:11,color:T.sec,fontWeight:700,letterSpacing:"0.08em",textTransform:"uppercase"}}>Attività di Formazione</div>

      <div style={{display:"flex",gap:10,margin:"0 16px 16px"}}>
        <SCard label="Guide nel periodo" val={guidesPeriod} accent={T.blue}/>
        <SCard label="Storico totale" val={guidesTotal}/>
        <SCard label="Media per allievo" val={avgPerStudent} accent={T.blueL}/>
      </div>

      {/* Confronto guide anno su anno */}
      <div style={{margin:"0 16px 20px",background:T.card,borderRadius:16,border:`1px solid ${T.border}`,padding:"16px"}}>
        <div style={{fontSize:11,color:T.sec,fontWeight:700,letterSpacing:"0.08em",textTransform:"uppercase",marginBottom:14}}>Guide — Andamento Annuale</div>
        <div style={{display:"flex",alignItems:"center",gap:12}}>
          <div style={{flex:1,textAlign:"center"}}>
            <div style={{fontSize:11,color:T.sec,marginBottom:4}}>{prevYear}</div>
            <div style={{fontSize:30,fontWeight:900,color:T.sec,fontFamily:"'Barlow Condensed'",lineHeight:1}}>{guidesPrevYr}</div>
            <div style={{fontSize:10,color:T.sec,marginTop:3}}>guide</div>
          </div>
          <div style={{flexShrink:0,textAlign:"center",minWidth:60}}>
            {(guidesPrevYr>0 || guidesCurYr>0) ? (
              <>
                <div style={{fontSize:22,fontWeight:900,fontFamily:"'Barlow Condensed'",color:guidesDelta>0?T.green:guidesDelta<0?T.red:T.sec}}>
                  {guidesDelta>0?"▲":guidesDelta<0?"▼":"="}
                </div>
                <div style={{fontSize:13,fontWeight:800,color:guidesDelta>0?T.green:guidesDelta<0?T.red:T.sec}}>
                  {guidesDelta>0?"+":""}{guidesDelta}
                </div>
              </>
            ) : <div style={{fontSize:13,color:T.sec}}>—</div>}
          </div>
          <div style={{flex:1,textAlign:"center"}}>
            <div style={{fontSize:11,color:T.blueL,fontWeight:700,marginBottom:4}}>{cmpYear}</div>
            <div style={{fontSize:30,fontWeight:900,color:T.blue,fontFamily:"'Barlow Condensed'",lineHeight:1}}>{guidesCurYr}</div>
            <div style={{fontSize:10,color:T.sec,marginTop:3}}>guide</div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ─── MORE ───────────────────────────────────────────────────────────────────── */
const More = ({setActive}) => (
  <div style={{padding:"0 0 100px",animation:"fadeUp .35s ease"}}>
    <ScreenTitle>Altro</ScreenTitle>
    <div style={{padding:"0 16px"}}>
      {[
        {label:"Certificazioni DIN",sub:"I tuoi traguardi di carriera",icon:Ico.medal,target:"certs"},
        {label:"Il Mio Profilo",sub:"Gestisci il tuo profilo istruttore",icon:Ico.user,target:"profile"},
        {label:"Esporta Dati",sub:"Resoconto esami in Excel",icon:Ico.save,target:"export"},
        {label:"DIN Legal Protection",sub:"Tutela legale per istruttori",icon:Ico.shield,target:"legal"},
      ].map(item=>(
        <div key={item.target} onClick={()=>setActive(item.target)} {...premi(()=>setActive(item.target))}
          style={{
            background:T.card,borderRadius:14,padding:"16px",marginBottom:10,
            border:`1px solid ${T.border}`,display:"flex",alignItems:"center",gap:14,cursor:"pointer",
            transition:"background .2s",
          }}
          onMouseEnter={e=>e.currentTarget.style.background=T.card2}
          onMouseLeave={e=>e.currentTarget.style.background=T.card}>
          <div style={{
            width:44,height:44,borderRadius:12,
            background:`linear-gradient(135deg,rgba(29,110,245,.3),rgba(124,58,237,.2))`,
            border:`1px solid ${T.blue}40`,
            display:"flex",alignItems:"center",justifyContent:"center",color:T.blue,
          }}>{item.icon}</div>
          <div style={{flex:1}}>
            <div style={{fontSize:15,fontWeight:700,color:T.pri}}>{item.label}</div>
            <div style={{fontSize:12,color:T.sec,marginTop:2}}>{item.sub}</div>
          </div>
          <span style={{color:T.sec,display:"flex"}}>{Ico.chevR}</span>
        </div>
      ))}
    </div>
    {/* Versione */}
    <div style={{textAlign:"center",marginTop:24,fontSize:11,color:T.sec,letterSpacing:"0.04em"}}>
      DIN · versione {APP_VERSION}
    </div>
  </div>
);

/* ─── CERTIFICATIONS ─────────────────────────────────────────────────────────── */
const Certifications = ({guides, instructor, onBack}) => {
  // Solo le guide completate, come nel Profilo (REV-011).
  const totalGuide = guides.filter(g=>(g.status||"completata")==="completata").length;
  const anni = yearsSince(instructor?.dal);

  // determina lo stato di ogni soglia
  const tierStatus = (value, current) => {
    if(current >= value) return "done";
    // prossima soglia da raggiungere = la prima non raggiunta
    return "locked";
  };
  // la soglia "in corso" è la prima non ancora raggiunta
  const nextCareer = CAREER_TIERS.find(t => totalGuide < t);
  const nextYear   = YEAR_TIERS.find(t => anni < t);

  const CertRow = ({label, current, threshold, prevThreshold, unit, isNext}) => {
    const done = current >= threshold;
    const base = prevThreshold || 0;
    const pct  = done ? 100 : Math.round(Math.max(0,(current-base))/(threshold-base)*100);
    const state = done ? "done" : isNext ? "next" : "locked";

    return (
      <div style={{
        display:"flex",alignItems:"center",gap:14,padding:"16px 0",
        borderBottom:`1px solid ${T.border}`,opacity:state==="locked"?.5:1,
      }}>
        <div style={{
          width:48,height:48,borderRadius:13,flexShrink:0,
          background: done
            ? `linear-gradient(135deg,#F59E0B,#EF4444)`
            : state==="next"
            ? `linear-gradient(135deg,${T.blue},#7C3AED)`
            : T.card2,
          border:`1px solid ${done?"#F59E0B40":state==="next"?`${T.blue}40`:T.border}`,
          display:"flex",alignItems:"center",justifyContent:"center",fontSize:24,
        }}>
          {done?"🏆":state==="next"?"⏳":"🔒"}
        </div>
        <div style={{flex:1,minWidth:0}}>
          <div style={{fontSize:15,fontWeight:700,color:done||state==="next"?T.pri:T.sec}}>{label}</div>
          <div style={{fontSize:12,color:T.sec,marginTop:2}}>
            {done ? "Raggiunto" : state==="next" ? "In corso" : `${threshold} ${unit}`}
          </div>
          {state==="next"&&(
            <div style={{marginTop:8}}>
              <div style={{display:"flex",justifyContent:"space-between",marginBottom:4}}>
                <span style={{fontSize:11,color:T.sec}}>Progresso</span>
                <span style={{fontSize:11,color:T.blueL,fontFamily:"monospace"}}>{current}/{threshold} {unit}</span>
              </div>
              <div style={{height:5,borderRadius:3,background:T.border}}>
                <div style={{height:"100%",borderRadius:3,width:`${pct}%`,background:`linear-gradient(90deg,${T.blue},#7C3AED)`}}/>
              </div>
            </div>
          )}
        </div>
        <div style={{fontSize:12,fontWeight:700,color:done?T.green:state==="next"?T.orange:T.sec,flexShrink:0}}>
          {done?"✓":state==="next"?`${pct}%`:""}
        </div>
      </div>
    );
  };

  return (
    <div style={{padding:"0 0 100px",animation:"fadeUp .35s ease"}}>
      <div style={{display:"flex",alignItems:"center",gap:8,padding:"12px 16px",borderBottom:`1px solid ${T.border}`}}>
        <button onClick={onBack} style={{background:"none",border:"none",color:T.blue,cursor:"pointer",display:"flex",alignItems:"center",gap:4,padding:0}}>
          <span style={{display:"flex"}}>{Ico.chevL}</span>
          <span style={{fontSize:13,fontWeight:700,letterSpacing:"0.04em"}}>INDIETRO</span>
        </button>
        <div style={{flex:1,textAlign:"center",fontSize:14,fontWeight:800,letterSpacing:"0.08em"}}>CERTIFICAZIONI DIN</div>
        <div style={{width:70}}/>
      </div>

      <div style={{padding:"16px 16px 0"}}>
        {/* riepilogo in alto */}
        <div style={{display:"flex",gap:10,marginBottom:18}}>
          <div style={{flex:1,background:T.card,borderRadius:14,border:`1px solid ${T.border}`,padding:"16px",textAlign:"center"}}>
            <div style={{fontSize:30,fontWeight:900,color:T.blue,fontFamily:"'Barlow Condensed'",lineHeight:1}}>{totalGuide}</div>
            <div style={{fontSize:11,color:T.sec,marginTop:4}}>Guide registrate</div>
          </div>
          <div style={{flex:1,background:T.card,borderRadius:14,border:`1px solid ${T.border}`,padding:"16px",textAlign:"center"}}>
            <div style={{fontSize:30,fontWeight:900,color:T.orange,fontFamily:"'Barlow Condensed'",lineHeight:1}}>{anni}</div>
            <div style={{fontSize:11,color:T.sec,marginTop:4}}>Anni di carriera</div>
          </div>
        </div>

        <div style={{fontSize:12,color:T.blue,fontWeight:800,letterSpacing:"0.1em",marginBottom:6}}>CAREER ACHIEVEMENT</div>
        <div style={{background:T.card,borderRadius:16,border:`1px solid ${T.border}`,padding:"0 16px"}}>
          {CAREER_TIERS.map((t,i)=>(
            <CertRow key={t} label={`DIN ${t}`} current={totalGuide} threshold={t}
              prevThreshold={CAREER_TIERS[i-1]} unit="guide" isNext={t===nextCareer}/>
          ))}
        </div>

        <div style={{fontSize:12,color:T.blue,fontWeight:800,letterSpacing:"0.1em",margin:"22px 0 6px"}}>ANNI DI CARRIERA</div>
        <div style={{background:T.card,borderRadius:16,border:`1px solid ${T.border}`,padding:"0 16px"}}>
          {YEAR_TIERS.map((t,i)=>(
            <CertRow key={t} label={`DIN ${t} Years`} current={anni} threshold={t}
              prevThreshold={YEAR_TIERS[i-1]} unit="anni" isNext={t===nextYear}/>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ─── PROFILE ────────────────────────────────────────────────────────────────── */
const Profile = ({students,exams,guides,instructor,onBack,onUpdateInstructor}) => {
  const total    = students.length;
  const examT    = exams.filter(e=>e.esito!=="In programma").length;
  const conclusi = exams.filter(e=>e.esito==="Promosso"||e.esito==="Bocciato");
  const prom     = exams.filter(e=>e.esito==="Promosso").length;
  const bocc     = exams.filter(e=>e.esito==="Bocciato").length;
  const guideT   = guides.filter(g=>(g.status||"completata")==="completata").length;
  const pct      = conclusi.length>0 ? Math.round(prom/conclusi.length*100) : 0;
  const anni     = yearsSince(instructor?.dal);
  const sedi     = new Set(exams.map(e=>e.sede).filter(Boolean)).size;
  const ini      = initials(instructor?.nome||"", instructor?.cognome||"");

  // stato locale dati personali
  const [nome,       setNome]      = useState(instructor?.nome||"");
  const [cognome,    setCognome]   = useState(instructor?.cognome||"");
  const [citta,      setCitta]     = useState(instructor?.citta||"");
  const [dal,        setDal]       = useState(instructor?.dal||"");
  const [formazione, setFormazione]= useState(instructor?.ultimo_aggiornamento_formazione||"");
  const [patente,    setPatente]   = useState(instructor?.data_scadenza_patente||"");
  const [editMode,   setEditMode]  = useState(false);
  const [savingAna,  setSavingAna] = useState(false);
  // "" = nessun errore · "campi" = nome o cognome vuoti · "rete" = salvataggio non riuscito (REV-014)
  // "profilo" = profilo non caricato: riprovare non serve (revisore 1.03.05, n.4)
  const [saveAnaErr, setSaveAnaErr]= useState("");

  const saveAnagrafiche = async () => {
    if(!nome||!cognome){ setSaveAnaErr("campi"); return; }
    if(!instructor){ setSaveAnaErr("profilo"); return; }
    setSavingAna(true); setSaveAnaErr("");
    const {data, error} = await supabase.from("instructors")
      .update({
        nome, cognome, citta, dal: dal||null,
        ultimo_aggiornamento_formazione: formazione||null,
        data_scadenza_patente: patente||null,
      })
      .eq("id", instructor.id).select().single();
    setSavingAna(false);
    if(error || !data){ setSaveAnaErr("rete"); return; }
    if(onUpdateInstructor) onUpdateInstructor(data);
    setEditMode(false);
  };

  const dateStyle = {
    width:"100%",boxSizing:"border-box",
    background:T.card2,border:`1px solid ${T.border}`,
    borderRadius:12,padding:"14px 16px",
    color:T.pri,fontSize:16,outline:"none",
    appearance:"none",WebkitAppearance:"none",
  };

  // stato locale per tariffa e obiettivo
  const [tariffa,    setTariffa]   = useState(instructor?.tariffa_oraria||"");
  const [obiettivo,  setObiettivo] = useState(instructor?.obiettivo_annuale||"");
  const [saving,     setSaving]    = useState(false);
  const [saveErr,    setSaveErr]   = useState(false);

  const saveEconomia = async () => {
    if(!instructor){ setSaveErr(true); return; }
    setSaving(true);
    setSaveErr(false);
    const {data, error} = await supabase.from("instructors")
      .update({tariffa_oraria: parseFloat(tariffa)||0, obiettivo_annuale: parseFloat(obiettivo)||0})
      .eq("id", instructor.id).select().single();
    setSaving(false);
    if(error || !data){ setSaveErr(true); return; }
    if(onUpdateInstructor) onUpdateInstructor(data);
  };

  // certificazione più alta raggiunta
  const careerCert = [...CAREER_TIERS].reverse().find(t=>guideT>=t);
  const yearCert   = [...YEAR_TIERS].reverse().find(t=>anni>=t);

  const Row = ({label,value,accent}) => (
    <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"12px 0",borderBottom:`1px solid ${T.border}`}}>
      <span style={{fontSize:14,color:T.sec}}>{label}</span>
      <span style={{fontSize:15,fontWeight:700,color:accent||T.pri}}>{value}</span>
    </div>
  );

  return (
    <div style={{padding:"0 0 100px",animation:"fadeUp .35s ease"}}>
      <div style={{display:"flex",alignItems:"center",gap:8,padding:"12px 16px",borderBottom:`1px solid ${T.border}`}}>
        <button onClick={onBack} style={{background:"none",border:"none",color:T.blue,cursor:"pointer",display:"flex",alignItems:"center",gap:4,padding:0}}>
          <span style={{display:"flex"}}>{Ico.chevL}</span>
          <span style={{fontSize:13,fontWeight:700,letterSpacing:"0.04em"}}>INDIETRO</span>
        </button>
        <div style={{flex:1,textAlign:"center",fontSize:14,fontWeight:800,letterSpacing:"0.08em"}}>IL MIO PROFILO</div>
        <div style={{width:70}}/>
      </div>

      {/* Hero */}
      <div style={{
        background:`linear-gradient(180deg,rgba(29,110,245,.25) 0%,${T.bg} 100%)`,
        padding:"32px 20px 22px",
        display:"flex",flexDirection:"column",alignItems:"center",gap:12,
        borderBottom:`1px solid ${T.border}`,
      }}>
        <div style={{
          width:96,height:96,borderRadius:"50%",
          background:`linear-gradient(135deg,${T.blue},#7C3AED)`,
          display:"flex",alignItems:"center",justifyContent:"center",
          fontSize:34,fontWeight:900,color:"#fff",
          border:`3px solid ${T.blue}`,
          boxShadow:`0 0 32px rgba(29,110,245,.5)`,
        }}>{ini}</div>

        <div style={{textAlign:"center"}}>
          <div style={{fontSize:11,color:T.blue,fontWeight:800,letterSpacing:"0.1em",marginBottom:5}}>DIN PROFESSIONAL INSTRUCTOR</div>
          <div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:7}}>
            <span style={{fontSize:24,fontWeight:900,color:T.pri}}>{instructor?.nome} {instructor?.cognome}</span>
            <span style={{display:"flex"}}>{Ico.verify}</span>
          </div>
          {instructor?.dal && (
            <div style={{fontSize:13,color:T.sec,marginTop:5}}>ISTRUTTORE DIN DAL {instructor.dal.slice(0,4)}</div>
          )}
          {instructor?.citta && (
            <div style={{fontSize:13,color:T.sec,marginTop:3,display:"flex",alignItems:"center",justifyContent:"center",gap:4}}>
              <span style={{display:"flex"}}>{Ico.pin}</span> {instructor.citta}
            </div>
          )}
        </div>
      </div>

      {/* Dati Personali */}
      <div style={{padding:"18px 16px 0"}}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:12}}>
          <div style={{fontSize:12,color:T.sec,fontWeight:700,letterSpacing:"0.08em",textTransform:"uppercase"}}>Dati Personali</div>
          {!editMode && (
            <button onClick={()=>setEditMode(true)} style={{
              background:"none",border:`1px solid ${T.blue}`,color:T.blue,
              borderRadius:8,padding:"4px 14px",fontSize:12,fontWeight:700,cursor:"pointer",
            }}>Modifica</button>
          )}
        </div>

        {!editMode ? (
          <div style={{background:T.card,borderRadius:16,border:`1px solid ${T.border}`,padding:"2px 16px"}}>
            <Row label="Nome"          value={instructor?.nome||"—"}/>
            <Row label="Cognome"       value={instructor?.cognome||"—"}/>
            <Row label="Città"         value={instructor?.citta||"—"}/>
            <Row label="Data rilascio Tesserino" value={instructor?.dal ? fmtDate(instructor.dal) : "—"}/>
            <Row label="Ult. formazione" value={instructor?.ultimo_aggiornamento_formazione ? fmtDate(instructor.ultimo_aggiornamento_formazione) : "—"}/>
            <Row label="Scad. patente" value={instructor?.data_scadenza_patente ? fmtDate(instructor.data_scadenza_patente) : "—"}/>
          </div>
        ) : (
          <div style={{background:T.card,borderRadius:16,border:`1px solid ${T.border}`,padding:"16px"}}>
            <Field label="Nome *">
              <TInput value={nome} onChange={e=>setNome(e.target.value)} placeholder="Es. Mario"/>
            </Field>
            <Field label="Cognome *">
              <TInput value={cognome} onChange={e=>setCognome(e.target.value)} placeholder="Es. Rossi"/>
            </Field>
            <Field label="Città">
              <TInput value={citta} onChange={e=>setCitta(e.target.value)} placeholder="Es. Milano"/>
            </Field>
            <Field label="Data rilascio Tesserino">
              <input type="date" value={dal} onChange={e=>setDal(e.target.value)} style={dateStyle}
                onFocus={e=>e.target.style.borderColor=T.blue} onBlur={e=>e.target.style.borderColor=T.border}/>
            </Field>
            <Field label="Ultimo aggiornamento formazione">
              <input type="date" value={formazione} onChange={e=>setFormazione(e.target.value)} style={dateStyle}
                onFocus={e=>e.target.style.borderColor=T.blue} onBlur={e=>e.target.style.borderColor=T.border}/>
            </Field>
            <Field label="Data scadenza patente">
              <input type="date" value={patente} onChange={e=>setPatente(e.target.value)} style={dateStyle}
                onFocus={e=>e.target.style.borderColor=T.blue} onBlur={e=>e.target.style.borderColor=T.border}/>
            </Field>
            {saveAnaErr&&<div style={{marginBottom:8,fontSize:12,color:T.red,fontWeight:600,textAlign:"center"}}>{saveAnaErr==="campi" ? "Compila nome e cognome" : saveAnaErr==="profilo" ? "Profilo non caricato: chiudi e riapri l'app. Se resta così, scrivi a info@dinitalia.it." : "Salvataggio non riuscito. Controlla la connessione e riprova."}</div>}
            <div style={{display:"flex",gap:8,marginTop:4}}>
              <button onClick={()=>{setEditMode(false);setSaveAnaErr("");}} style={{
                flex:1,padding:14,borderRadius:12,border:`1px solid ${T.border}`,
                background:"none",color:T.sec,fontSize:14,fontWeight:700,cursor:"pointer",
              }}>Annulla</button>
              <button onClick={saveAnagrafiche} disabled={savingAna} style={{
                flex:2,padding:14,borderRadius:12,border:"none",
                background:savingAna?T.card2:T.blue,color:savingAna?T.sec:"#fff",
                fontSize:14,fontWeight:800,cursor:savingAna?"not-allowed":"pointer",
                letterSpacing:"0.04em",
              }}>{savingAna?"Salvataggio...":"SALVA"}</button>
            </div>
          </div>
        )}
      </div>

      {/* Career */}
      <div style={{padding:"18px 16px"}}>
        <div style={{fontSize:12,color:T.sec,fontWeight:700,letterSpacing:"0.08em",textTransform:"uppercase",marginBottom:12}}>Riepilogo Carriera</div>
        <div style={{background:T.card,borderRadius:16,border:`1px solid ${T.border}`,padding:"2px 16px"}}>
          <Row label="Allievi totali"     value={total}/>
          <Row label="Guide completate"   value={guideT} accent={T.blue}/>
          <Row label="Esami totali"       value={examT}/>
          <Row label="Promossi"           value={prom} accent={T.green}/>
          <Row label="Bocciati"           value={bocc} accent={T.red}/>
          <Row label="Tasso di successo"  value={`${pct}%`} accent={T.blue}/>
          <Row label="Anni di esperienza" value={anni}/>
          <Row label="Sedi operative"     value={sedi}/>
        </div>

        {/* Certs */}
        <div style={{fontSize:12,color:T.sec,fontWeight:700,letterSpacing:"0.08em",textTransform:"uppercase",margin:"18px 0 12px"}}>Le Mie Certificazioni</div>
        {(careerCert||yearCert) ? (
          <div style={{display:"flex",gap:10,marginBottom:12}}>
            {careerCert && (
              <div style={{flex:1,background:`linear-gradient(135deg,rgba(245,158,11,.2),rgba(239,68,68,.15))`,border:`1px solid rgba(245,158,11,.4)`,borderRadius:16,padding:"16px",textAlign:"center"}}>
                <div style={{fontSize:30}}>🏆</div>
                <div style={{fontSize:13,fontWeight:800,color:T.pri,marginTop:6}}>DIN {careerCert}</div>
                <div style={{fontSize:11,color:T.sec,marginTop:2}}>Career</div>
              </div>
            )}
            {yearCert && (
              <div style={{flex:1,background:`linear-gradient(135deg,rgba(245,158,11,.2),rgba(239,68,68,.15))`,border:`1px solid rgba(245,158,11,.4)`,borderRadius:16,padding:"16px",textAlign:"center"}}>
                <div style={{fontSize:30}}>🏆</div>
                <div style={{fontSize:13,fontWeight:800,color:T.pri,marginTop:6}}>DIN {yearCert} Years</div>
                <div style={{fontSize:11,color:T.sec,marginTop:2}}>Anni</div>
              </div>
            )}
          </div>
        ) : (
          <div style={{background:T.card,borderRadius:16,border:`1px solid ${T.border}`,padding:20,textAlign:"center",color:T.sec,fontSize:13,marginBottom:12}}>
            Nessuna certificazione raggiunta. Registra guide per sbloccarle.
          </div>
        )}

        {/* DIN ID */}
        <div style={{
          marginTop:6,background:T.card,borderRadius:16,border:`1px solid ${T.border}`,
          padding:"16px",display:"flex",alignItems:"center",gap:12,
        }}>
          <div style={{
            width:48,height:48,borderRadius:12,
            background:`linear-gradient(135deg,${T.blue}40,rgba(124,58,237,.3))`,
            border:`1px solid ${T.blue}40`,
            display:"flex",alignItems:"center",justifyContent:"center",fontSize:22,
          }}>🔗</div>
          <div style={{flex:1}}>
            <div style={{fontSize:13,fontWeight:700,color:T.mid}}>ID Istruttore DIN</div>
            <div style={{fontSize:15,fontWeight:800,color:T.blue,fontFamily:"monospace",marginTop:3}}>{instructor?.din_code}</div>
          </div>
          <div style={{textAlign:"right"}}>
            <div style={{fontSize:11,color:T.sec}}>QR per</div>
            <div style={{fontSize:11,color:T.sec}}>autoscuola</div>
          </div>
        </div>

        {/* Impostazioni Economiche — nascoste, da riprendere in futuro */}
        {false && (
        <div>
        <div style={{fontSize:12,color:T.sec,fontWeight:700,letterSpacing:"0.08em",textTransform:"uppercase",margin:"18px 0 12px"}}>Impostazioni Economiche</div>
        <div style={{background:T.card,borderRadius:16,border:`1px solid ${T.border}`,padding:"16px"}}>
          <Field label="Tariffa oraria (€/h)" id="profilo-tariffa">
            <div style={{position:"relative"}}>
              <span style={{position:"absolute",left:14,top:"50%",transform:"translateY(-50%)",color:T.sec,fontSize:16,fontWeight:700}}>€</span>
              <input id="profilo-tariffa"
                type="number" value={tariffa} onChange={e=>setTariffa(e.target.value)}
                placeholder="Es. 20"
                style={{width:"100%",background:T.card2,border:`1px solid ${T.border}`,borderRadius:12,padding:"14px 16px 14px 36px",color:T.pri,fontSize:16,outline:"none"}}
                onFocus={e=>e.target.style.borderColor=T.blue}
                onBlur={e=>e.target.style.borderColor=T.border}
              />
            </div>
          </Field>
          <Field label="Obiettivo annuale (€)" id="profilo-obiettivo">
            <div style={{position:"relative"}}>
              <span style={{position:"absolute",left:14,top:"50%",transform:"translateY(-50%)",color:T.sec,fontSize:16,fontWeight:700}}>€</span>
              <input id="profilo-obiettivo"
                type="number" value={obiettivo} onChange={e=>setObiettivo(e.target.value)}
                placeholder="Es. 12000"
                style={{width:"100%",background:T.card2,border:`1px solid ${T.border}`,borderRadius:12,padding:"14px 16px 14px 36px",color:T.pri,fontSize:16,outline:"none"}}
                onFocus={e=>e.target.style.borderColor=T.blue}
                onBlur={e=>e.target.style.borderColor=T.border}
              />
            </div>
          </Field>
          <button onClick={saveEconomia} disabled={saving} style={{
            width:"100%",padding:14,borderRadius:12,border:"none",
            background:saving?T.card2:T.blue,color:saving?T.sec:"#fff",
            fontSize:14,fontWeight:800,cursor:saving?"not-allowed":"pointer",
            letterSpacing:"0.04em",marginTop:4,
          }}>{saving?"Salvataggio...":"SALVA IMPOSTAZIONI"}</button>
          {saveErr&&<div style={{marginTop:8,fontSize:12,color:T.red,fontWeight:600,textAlign:"center"}}>Errore nel salvataggio — riprova</div>}
        </div>
        </div>
        )}
      </div>
    </div>
  );
};

/* ─── CALENDARIO ─────────────────────────────────────────────────────────────── */
const MESI  = ["Gennaio","Febbraio","Marzo","Aprile","Maggio","Giugno","Luglio","Agosto","Settembre","Ottobre","Novembre","Dicembre"];
const GIORNI= ["L","M","M","G","V","S","D"];

const Calendar = ({students, guides, exams, onBack, onNewGuide, onNewExam, uid}) => {
  const today = new Date();
  const [viewY, setViewY] = useState(today.getFullYear());
  const [viewM, setViewM] = useState(today.getMonth()); // 0-based
  const [selDay, setSelDay] = useState(today.getDate());
  // Promemoria manuali {id,date,title,type,note}: restano su questo telefono (localStorage per utente, REV-007).
  const keyProm = uid ? `din_promemoria_${uid}` : null;
  const [notes, setNotes]   = useState(()=>{
    if(!keyProm) return [];
    const v = leggiLS(keyProm);
    if(Array.isArray(v)) return v;
    // Copia illeggibile: la si mette da parte prima che la lista vuota la sovrascriva (revisore 1.03.03, n.7).
    try { const raw = localStorage.getItem(keyProm); if(raw) localStorage.setItem(`${keyProm}_illeggibile`, raw); } catch { /* memoria non scrivibile: l'avviso rosso lo dice */ }
    return [];
  });
  const [promNonSalvati, setPromNonSalvati] = useState(false);
  useEffect(()=>{ if(keyProm) setPromNonSalvati(!scriviLS(keyProm, notes)); }, [keyProm, notes]);
  const [showAdd, setShowAdd] = useState(false);
  const [newNote, setNewNote] = useState({title:"",type:"Altro",note:""});

  // ─── costruzione griglia del mese ───
  const firstDay = new Date(viewY, viewM, 1).getDay(); // 0=dom
  const daysInMonth = new Date(viewY, viewM+1, 0).getDate();
  // converti da domenica=0 a lunedì=0
  const startOffset = (firstDay === 0 ? 6 : firstDay - 1);
  const cells = [];
  for(let i=0; i<startOffset; i++) cells.push(null);
  for(let d=1; d<=daysInMonth; d++) cells.push(d);

  // ─── eventi del mese (guide + esami + note) ───
  const isoMonth = `${viewY}-${String(viewM+1).padStart(2,"0")}`;

  const eventsOnDay = (d) => {
    const iso = `${isoMonth}-${String(d).padStart(2,"0")}`;
    const evs = [];
    guides.filter(g=>g.data===iso).forEach(g=>{
      const st = students.find(s=>s.id===g.sid);
      const isProgrammed = (g.status||"completata")==="in_programma";
      evs.push({
        type:"guida",
        color: isProgrammed ? T.orange : T.blueL,
        label:`${isProgrammed?"📅":"✅"} Guida — ${st?st.cognome+" "+st.nome:""}`,
        ora:g.ora, id:g.id,
      });
    });
    exams.filter(e=>e.data===iso).forEach(e=>{
      const st = students.find(s=>s.id===e.sid);
      const col = e.esito==="Promosso"?T.green:e.esito==="Bocciato"?T.red:T.blueL;
      evs.push({type:"esame", color:col, label:`Esame — ${st?st.cognome+" "+st.nome:""}`, ora:e.ora, id:e.id});
    });
    notes.filter(n=>n.date===iso).forEach(n=>{
      evs.push({type:"nota", color:T.orange, label:n.title, ora:"", id:`nota-${n.id}`, notaId:n.id});
    });
    return evs;
  };

  const selIso = `${isoMonth}-${String(selDay).padStart(2,"0")}`;
  const selEvents = eventsOnDay(selDay).sort((a,b)=>(a.ora||"").localeCompare(b.ora||""));

  const prevMonth = () => { if(viewM===0){setViewM(11);setViewY(y=>y-1);}else setViewM(m=>m-1); setSelDay(1); };
  const nextMonth = () => { if(viewM===11){setViewM(0);setViewY(y=>y+1);}else setViewM(m=>m+1); setSelDay(1); };

  const addNote = () => {
    if(!newNote.title) return;
    setNotes(p=>[...p,{id:Date.now(),date:selIso,...newNote}]);
    setNewNote({title:"",type:"Altro",note:""});
    setShowAdd(false);
  };

  const TypeDot = ({type,color}) => (
    <div style={{width:6,height:6,borderRadius:"50%",background:color,flexShrink:0}}/>
  );

  const isToday = (d) => d===today.getDate() && viewM===today.getMonth() && viewY===today.getFullYear();
  const isSel   = (d) => d===selDay;

  return (
    <div style={{animation:"fadeUp .35s ease"}}>
      <div style={{display:"flex",alignItems:"center",gap:8,padding:"12px 16px",borderBottom:`1px solid ${T.border}`}}>
        <button onClick={onBack} style={{background:"none",border:"none",color:T.blue,cursor:"pointer",display:"flex",alignItems:"center",gap:4,padding:0}}>
          <span style={{display:"flex"}}>{Ico.chevL}</span>
          <span style={{fontSize:13,fontWeight:700,letterSpacing:"0.04em"}}>INDIETRO</span>
        </button>
        <div style={{flex:1,textAlign:"center",fontSize:14,fontWeight:800,letterSpacing:"0.08em"}}>CALENDARIO</div>
        <div style={{width:70}}/>
      </div>

      <div style={{padding:"16px 16px 100px"}}>
        {/* Navigazione mese */}
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:16}}>
          <button onClick={prevMonth} aria-label="Mese precedente" style={{background:T.card,border:`1px solid ${T.border}`,borderRadius:10,width:36,height:36,display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",color:T.mid}}>
            {Ico.chevL}
          </button>
          <div style={{fontSize:17,fontWeight:800,color:T.pri}}>{MESI[viewM]} {viewY}</div>
          <button onClick={nextMonth} aria-label="Mese successivo" style={{background:T.card,border:`1px solid ${T.border}`,borderRadius:10,width:36,height:36,display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",color:T.mid}}>
            {Ico.chevR}
          </button>
        </div>

        {/* Griglia */}
        <div style={{background:T.card,borderRadius:16,border:`1px solid ${T.border}`,padding:"12px",marginBottom:16}}>
          {/* Header giorni */}
          <div style={{display:"grid",gridTemplateColumns:"repeat(7,1fr)",marginBottom:8}}>
            {GIORNI.map((g,i)=>(
              <div key={i} style={{textAlign:"center",fontSize:11,fontWeight:700,color:i>=5?T.orange:T.sec,padding:"4px 0"}}>
                {g}
              </div>
            ))}
          </div>
          {/* Celle */}
          <div style={{display:"grid",gridTemplateColumns:"repeat(7,1fr)",gap:2}}>
            {cells.map((d,i)=>{
              if(!d) return <div key={i}/>;
              const evs = eventsOnDay(d);
              const sel = isSel(d);
              const tod = isToday(d);
              const weekend = (i % 7) >= 5;
              return (
                <div key={i} onClick={()=>setSelDay(d)} {...premi(()=>setSelDay(d),{"aria-pressed":sel})}
                  style={{
                    borderRadius:10,padding:"6px 4px",textAlign:"center",cursor:"pointer",
                    background: sel ? T.blue : tod ? `${T.blue}25` : "transparent",
                    border:`1px solid ${sel?T.blue:tod?`${T.blue}50`:"transparent"}`,
                    transition:"all .15s",
                  }}>
                  <div style={{
                    fontSize:13,fontWeight:sel||tod?800:500,
                    color: sel?"#fff":tod?T.blueL:weekend?T.orange:T.pri,
                    marginBottom:3,
                  }}>{d}</div>
                  {/* pallini eventi */}
                  <div style={{display:"flex",justifyContent:"center",gap:2,flexWrap:"wrap"}}>
                    {evs.slice(0,3).map((ev,j)=>(
                      <TypeDot key={j} type={ev.type} color={sel?"rgba(255,255,255,.7)":ev.color}/>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Lista eventi del giorno selezionato */}
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:10}}>
          <div style={{fontSize:13,fontWeight:700,color:T.mid}}>
            {selDay} {MESI[viewM]} {viewY}
          </div>
          <button onClick={()=>setShowAdd(true)} style={{
            background:`${T.blue}20`,border:`1px solid ${T.blue}40`,
            borderRadius:10,padding:"7px 12px",cursor:"pointer",
            display:"flex",alignItems:"center",gap:6,color:T.blueL,fontSize:12,fontWeight:700,
          }}>
            <span style={{display:"flex"}}>{Ico.plus}</span> Promemoria
          </button>
        </div>
        <div style={{fontSize:11.5,color:T.sec,margin:"-4px 0 10px"}}>I promemoria restano salvati solo su questo telefono.</div>
        {promNonSalvati && (
          <div role="alert" style={{margin:"0 0 10px",padding:"10px 12px",borderRadius:12,background:"rgba(239,68,68,.1)",border:"1px solid rgba(239,68,68,.3)",color:T.red,fontSize:12.5,fontWeight:700}}>
            Questo telefono non lascia salvare i promemoria (memoria piena o navigazione privata): quando chiudi l'app, i promemoria nuovi si perdono e quelli cancellati tornano.
          </div>
        )}

        {selEvents.length===0 ? (
          <div style={{background:T.card,borderRadius:14,border:`1px solid ${T.border}`,padding:24,textAlign:"center",color:T.sec,fontSize:13}}>
            Nessun appuntamento
          </div>
        ) : (
          <div style={{display:"flex",flexDirection:"column",gap:8}}>
            {selEvents.map(ev=>(
              <div key={ev.id} style={{
                background:T.card,borderRadius:14,border:`1px solid ${T.border}`,
                padding:"14px 16px",display:"flex",alignItems:"center",gap:12,
              }}>
                <div style={{
                  width:4,alignSelf:"stretch",borderRadius:2,
                  background:ev.color,flexShrink:0,
                }}/>
                <div style={{flex:1}}>
                  <div style={{fontSize:14,fontWeight:700,color:T.pri}}>{ev.label}</div>
                  {ev.ora && <div style={{fontSize:12,color:T.sec,marginTop:2}}>{ev.ora}</div>}
                  <div style={{fontSize:11,color:ev.color,fontWeight:600,marginTop:3,textTransform:"uppercase",letterSpacing:"0.04em"}}>
                    {ev.type==="guida"?"Guida":ev.type==="esame"?"Esame":"Promemoria"}
                  </div>
                </div>
                {ev.type==="nota" && (
                  <button aria-label={`Cancella il promemoria ${ev.label}`}
                    onClick={()=>{ if(window.confirm("Cancellare questo promemoria?")) setNotes(p=>p.filter(n=>n.id!==ev.notaId)); }}
                    style={{background:"none",border:`1px solid ${T.border}`,borderRadius:10,color:T.sec,fontSize:12,fontWeight:700,padding:"8px 10px",cursor:"pointer",minHeight:36}}>
                    Cancella
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Scorciatoie */}
        <div style={{display:"flex",gap:10,marginTop:16}}>
          <button onClick={()=>onNewGuide(null)} style={{
            flex:1,padding:14,borderRadius:12,background:`${T.blue}15`,border:`1px solid ${T.blue}40`,
            color:T.blueL,fontSize:13,fontWeight:800,cursor:"pointer",
            display:"flex",alignItems:"center",justifyContent:"center",gap:8,
          }}>
            <span style={{display:"flex"}}>{Ico.wheel}</span> Guida
          </button>
          <button onClick={()=>onNewExam()} style={{
            flex:1,padding:14,borderRadius:12,background:`${T.green}15`,border:`1px solid ${T.green}40`,
            color:T.green,fontSize:13,fontWeight:800,cursor:"pointer",
            display:"flex",alignItems:"center",justifyContent:"center",gap:8,
          }}>
            <span style={{display:"flex"}}>{Ico.exam}</span> Esame
          </button>
        </div>
      </div>

      {/* Modal promemoria */}
      {showAdd && (
        <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,.78)",zIndex:200,display:"flex",alignItems:"flex-end",justifyContent:"center"}}
          onClick={e=>e.target===e.currentTarget&&setShowAdd(false)}>
          <div style={{
            width:"100%",maxWidth:430,background:T.surface,
            borderRadius:"20px 20px 0 0",padding:"20px 20px 40px",
            border:`1px solid ${T.border}`,animation:"slideUp .25s ease",
          }}>
            <div style={{width:36,height:4,borderRadius:2,background:T.border,margin:"0 auto 18px"}}/>
            <div style={{fontSize:15,fontWeight:800,marginBottom:16}}>Nuovo promemoria — {selDay} {MESI[viewM]}</div>
            <Field label="Titolo">
              <TInput value={newNote.title} onChange={e=>setNewNote({...newNote,title:e.target.value})} placeholder="Es. Appuntamento in ufficio"/>
            </Field>
            <Field label="Tipo">
              <TSelect value={newNote.type} onChange={e=>setNewNote({...newNote,type:e.target.value})} options={["Guida","Esame","Riunione","Scadenza","Altro"]}/>
            </Field>
            <Field label="Note (facoltative)">
              <TInput value={newNote.note} onChange={e=>setNewNote({...newNote,note:e.target.value})} placeholder="Dettagli..."/>
            </Field>
            <div style={{display:"flex",gap:10,marginTop:8}}>
              <button onClick={()=>setShowAdd(false)} style={{flex:1,padding:14,borderRadius:12,background:"transparent",border:`1px solid ${T.border}`,color:T.sec,fontSize:14,fontWeight:700,cursor:"pointer"}}>Annulla</button>
              <button onClick={addNote} style={{flex:2,padding:14,borderRadius:12,background:T.blue,border:"none",color:"#fff",fontSize:14,fontWeight:800,cursor:"pointer"}}>Salva</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* ─── RESET PASSWORD ─────────────────────────────────────────────────────────── */
const ResetPassword = ({onDone, showToast}) => {
  const [password, setPassword] = useState("");
  const [confirm,  setConfirm]  = useState("");
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState(null);

  const handleSave = async () => {
    if(!password || !confirm){ setError("Compila entrambi i campi."); return; }
    if(password.length < 6){ setError("La password deve essere almeno 6 caratteri."); return; }
    if(password !== confirm){ setError("Le due password non coincidono."); return; }
    setLoading(true); setError(null);
    const {error} = await supabase.auth.updateUser({password});
    if(error){ setError(error.message); setLoading(false); return; }
    showToast("Password aggiornata ✓");
    onDone();
  };

  return (
    <div style={{
      minHeight:"100%",background:T.bg,
      padding:"40px 20px 60px",
      display:"flex",flexDirection:"column",alignItems:"center",
    }}>
      <div style={{marginBottom:32,marginTop:16}}>
        <DINLogo size={46} tagline/>
      </div>
      <div style={{
        width:"100%",maxWidth:400,background:T.card,
        borderRadius:20,border:`1px solid ${T.border}`,padding:"28px 24px",
      }}>
        <div style={{fontSize:15,fontWeight:800,color:T.pri,marginBottom:4}}>Nuova password</div>
        <div style={{fontSize:12,color:T.sec,marginBottom:20,lineHeight:1.5}}>
          Scegli una nuova password per il tuo account DIN.
        </div>
        <Field label="Nuova password *">
          <TInput type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Minimo 6 caratteri"/>
        </Field>
        <Field label="Conferma password *">
          <TInput type="password" value={confirm} onChange={e=>setConfirm(e.target.value)} placeholder="Ripeti la password"/>
        </Field>
        {error && (
          <div style={{
            background:"rgba(239,68,68,.12)",border:"1px solid rgba(239,68,68,.3)",
            borderRadius:10,padding:"10px 14px",marginBottom:12,
            fontSize:13,color:T.red,
          }}>{error}</div>
        )}
        <button onClick={handleSave} disabled={loading} style={{
          width:"100%",padding:16,borderRadius:14,border:"none",
          background:loading?T.card2:T.blue,
          color:loading?T.sec:"#fff",
          fontSize:15,fontWeight:800,cursor:loading?"not-allowed":"pointer",
          boxShadow:loading?"none":`0 8px 24px rgba(29,110,245,.35)`,
          letterSpacing:"0.04em",marginTop:4,
        }}>
          {loading ? "Attendere..." : "SALVA NUOVA PASSWORD"}
        </button>
      </div>
      <div style={{marginTop:20,fontSize:11,color:T.sec,textAlign:"center"}}>
        DIN · Drive Instructor Network · v{APP_VERSION}
      </div>
    </div>
  );
};

/* ─── AUTH SCREEN ────────────────────────────────────────────────────────────── */
const AuthScreen = ({onAuth, inviteEmail, inviteNome: prefillNome, inviteCognome: prefillCognome}) => {
  const [mode,     setMode]    = useState(inviteEmail ? "register" : "login"); // login | register | forgot
  const [nome,     setNome]    = useState(prefillNome || "");
  const [cognome,  setCognome] = useState(prefillCognome || "");
  const [citta,    setCitta]   = useState("");
  const [dal,      setDal]     = useState("");
  const [email,    setEmail]   = useState(inviteEmail || "");
  const [password, setPassword]= useState("");
  const [loading,   setLoading]  = useState(false);
  const [error,     setError]    = useState(null);
  const [submitted,       setSubmitted]      = useState(false);
  const [privacyAccepted, setPrivacyAccepted]= useState(false);
  const [showPrivacy,     setShowPrivacy]    = useState(false);

  const handleLogin = async () => {
    if(!email || !password){ setError("Inserisci email e password."); return; }
    setLoading(true); setError(null);
    const {error} = await supabase.auth.signInWithPassword({email, password});
    if(error) setError(error.message === "Invalid login credentials"
      ? "Email o password non corretti."
      : error.message);
    setLoading(false);
  };

  const handleForgot = async () => {
    if(!email){ setError("Inserisci la tua email."); return; }
    setLoading(true); setError(null);
    const {error} = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin,
    });
    if(error) setError(error.message);
    else setError("__reset__");
    setLoading(false);
  };

  const handleRegister = async () => {
    setSubmitted(true);
    if(!nome || !cognome || !citta || !email || !password){ setError("Compila tutti i campi obbligatori."); return; }
    if(!privacyAccepted){ setError("Devi accettare l'informativa privacy per procedere."); return; }
    if(password.length < 6){ setError("La password deve essere almeno 6 caratteri."); return; }
    setLoading(true); setError(null);
    const {error} = await supabase.auth.signUp({
      email, password,
      options: { data: { nome, cognome, citta, dal } }
    });
    if(error){
      if(error.message === "User already registered")
        setError("Esiste già un account con questa email. Usa 'Accedi' o 'Password dimenticata'.");
      else
        setError(error.message);
    } else setError("__verify__"); // email di verifica inviata
    setLoading(false);
  };

  return (
    <div style={{
      minHeight:"100%",background:T.bg,
      padding:"40px 20px 60px",
      display:"flex",flexDirection:"column",alignItems:"center",
    }}>
      {/* Logo */}
      <div style={{marginBottom:32,marginTop:16}}>
        <DINLogo size={46} tagline/>
      </div>

      {/* Card */}
      <div style={{
        width:"100%",maxWidth:400,background:T.card,
        borderRadius:20,border:`1px solid ${T.border}`,padding:"28px 24px",
      }}>
        {/* Tab Login / Registrazione */}
        <div style={{display:"flex",background:T.card2,borderRadius:12,padding:4,marginBottom:24}}>
          {["login","register"].map(m=>(
            <button key={m} onClick={()=>{setMode(m);setError(null);}} style={{
              flex:1,padding:"10px 0",borderRadius:10,border:"none",cursor:"pointer",
              background:mode===m?T.blue:"transparent",
              color:mode===m?"#fff":T.sec,
              fontSize:13,fontWeight:800,letterSpacing:"0.04em",
              transition:"all .2s",
            }}>
              {m==="login"?"Accedi":"Registrati"}
            </button>
          ))}
        </div>

        {error === "__verify__" ? (
          <div style={{textAlign:"center",padding:"16px 0"}}>
            <div style={{fontSize:32,marginBottom:12}}>📧</div>
            <div style={{fontSize:15,fontWeight:700,color:T.pri,marginBottom:8}}>Controlla la tua email</div>
            <div style={{fontSize:13,color:T.sec,lineHeight:1.6}}>
              Ti abbiamo inviato un link di conferma.<br/>
              Clicca il link per attivare il tuo account DIN.
            </div>
            <button onClick={()=>setError(null)} style={{
              marginTop:20,padding:"12px 24px",borderRadius:12,
              background:T.blue,border:"none",color:"#fff",
              fontSize:13,fontWeight:800,cursor:"pointer",
            }}>Torna al login</button>
          </div>
        ) : error === "__reset__" ? (
          <div style={{textAlign:"center",padding:"16px 0"}}>
            <div style={{fontSize:32,marginBottom:12}}>🔑</div>
            <div style={{fontSize:15,fontWeight:700,color:T.pri,marginBottom:8}}>Email inviata</div>
            <div style={{fontSize:13,color:T.sec,lineHeight:1.6}}>
              Controlla la tua casella email.<br/>
              Troverai un link per reimpostare la password.
            </div>
            <button onClick={()=>{setMode("login");setError(null);}} style={{
              marginTop:20,padding:"12px 24px",borderRadius:12,
              background:T.blue,border:"none",color:"#fff",
              fontSize:13,fontWeight:800,cursor:"pointer",
            }}>Torna al login</button>
          </div>
        ) : mode === "forgot" ? (
          <>
            <div style={{fontSize:14,fontWeight:700,color:T.pri,marginBottom:4}}>Reimposta password</div>
            <div style={{fontSize:12,color:T.sec,marginBottom:20,lineHeight:1.5}}>
              Inserisci la tua email. Ti invieremo un link per scegliere una nuova password.
            </div>
            <Field label="Email *">
              <TInput type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="tuaemail@esempio.it"/>
            </Field>
            {error && (
              <div style={{
                background:"rgba(239,68,68,.12)",border:"1px solid rgba(239,68,68,.3)",
                borderRadius:10,padding:"10px 14px",marginBottom:12,
                fontSize:13,color:T.red,
              }}>{error}</div>
            )}
            <button onClick={handleForgot} disabled={loading} style={{
              width:"100%",padding:16,borderRadius:14,border:"none",
              background:loading?T.card2:T.blue,
              color:loading?T.sec:"#fff",
              fontSize:15,fontWeight:800,cursor:loading?"not-allowed":"pointer",
              boxShadow:loading?"none":`0 8px 24px rgba(29,110,245,.35)`,
              letterSpacing:"0.04em",marginTop:4,
            }}>
              {loading ? "Attendere..." : "INVIA LINK"}
            </button>
            <button onClick={()=>{setMode("login");setError(null);}} style={{
              background:"none",border:"none",color:T.blue,
              fontSize:13,fontWeight:700,cursor:"pointer",
              marginTop:16,width:"100%",textAlign:"center",
            }}>← Torna al login</button>
          </>
        ) : (
          <>
            {mode==="register" && (
              <>
                <Field label="Nome *">
                  <TInput value={nome} onChange={e=>setNome(e.target.value)} placeholder="Es. Mario" error={submitted&&!nome}/>
                </Field>
                <Field label="Cognome *">
                  <TInput value={cognome} onChange={e=>setCognome(e.target.value)} placeholder="Es. Rossi" error={submitted&&!cognome}/>
                </Field>
                <Field label="Città *">
                  <TInput value={citta} onChange={e=>setCitta(e.target.value)} placeholder="Es. Milano" error={submitted&&!citta}/>
                </Field>
                <Field label="Istruttore dal">
                  <input type="date" value={dal} onChange={e=>setDal(e.target.value)}
                    style={{
                      width:"100%",background:T.card2,
                      border:`1px solid ${T.border}`,
                      borderRadius:12,padding:"14px 16px",
                      color:T.pri,fontSize:16,outline:"none",
                    }}
                    onFocus={e=>e.target.style.borderColor=T.blue}
                    onBlur={e=>e.target.style.borderColor=T.border}
                  />
                </Field>
              </>
            )}

            <Field label="Email *">
              <TInput type="email" value={email} onChange={e=>!inviteEmail && setEmail(e.target.value)} placeholder="tuaemail@esempio.it" error={mode==="register"&&submitted&&!email} disabled={!!inviteEmail}/>
              {inviteEmail && <div style={{fontSize:11,color:T.sec,marginTop:6}}>Email precompilata dall'invito ricevuto.</div>}
            </Field>
            <Field label="Password *">
              <TInput type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder={mode==="register"?"Minimo 6 caratteri":""} error={mode==="register"&&submitted&&!password}/>
            </Field>

            {mode==="register" && (
              <div style={{display:"flex",alignItems:"flex-start",gap:10,margin:"4px 0 12px"}}>
                <input type="checkbox" id="privacy-check" checked={privacyAccepted}
                  onChange={e=>setPrivacyAccepted(e.target.checked)}
                  style={{marginTop:3,accentColor:T.blue,width:16,height:16,flexShrink:0,cursor:"pointer"}}
                />
                <label htmlFor="privacy-check" style={{fontSize:12,color:T.mid,lineHeight:1.5,cursor:"pointer"}}>
                  Ho letto e accetto l'{" "}
                  <button type="button" onClick={e=>{e.preventDefault();setShowPrivacy(true);}}
                    style={{background:"none",border:"none",padding:0,font:"inherit",color:T.blue,fontWeight:700,textDecoration:"underline",cursor:"pointer"}}>
                    informativa privacy
                  </button>
                </label>
              </div>
            )}

            {error && (
              <div style={{
                background:"rgba(239,68,68,.12)",border:"1px solid rgba(239,68,68,.3)",
                borderRadius:10,padding:"10px 14px",marginBottom:12,
                fontSize:13,color:T.red,
              }}>{error}</div>
            )}

            <button
              onClick={mode==="login"?handleLogin:handleRegister}
              disabled={loading}
              style={{
                width:"100%",padding:16,borderRadius:14,border:"none",
                background:loading?T.card2:T.blue,
                color:loading?T.sec:"#fff",
                fontSize:15,fontWeight:800,cursor:loading?"not-allowed":"pointer",
                boxShadow:loading?"none":`0 8px 24px rgba(29,110,245,.35)`,
                letterSpacing:"0.04em",marginTop:4,
              }}>
              {loading ? "Attendere..." : mode==="login" ? "ACCEDI" : "CREA ACCOUNT"}
            </button>
            {mode==="login" && (
              <button onClick={()=>{setMode("forgot");setError(null);}} style={{
                background:"none",border:"none",color:T.sec,
                fontSize:12,fontWeight:600,cursor:"pointer",
                marginTop:14,width:"100%",textAlign:"center",
              }}>Password dimenticata?</button>
            )}
          </>
        )}
      </div>

      <div style={{marginTop:20,fontSize:11,color:T.sec,textAlign:"center"}}>
        DIN · Drive Instructor Network · v{APP_VERSION}
      </div>

      {/* Modal informativa privacy */}
      {showPrivacy && <InformativaPrivacy onClose={()=>setShowPrivacy(false)} onAccept={()=>{ try { localStorage.setItem(CHIAVE_INFORMATIVA_ACCETTATA,"1"); } catch {} setPrivacyAccepted(true);setShowPrivacy(false);}}/>}
    </div>
  );
};

/* ─── INFORMATIVA PRIVACY ───────────────────────────────────────────────────── */
// Versione del testo: cambiarla quando l'informativa cambia, così l'avviso torna una volta.
const INFORMATIVA_DATA = "2026-12-21";
const CHIAVE_INFORMATIVA_ACCETTATA = `din_informativa_${INFORMATIVA_DATA}_accettata`;
// Usata alla registrazione (con «Ho letto e accetto») e dall'avviso «Informativa aggiornata» (con «Ho letto»).
const InformativaPrivacy = ({onClose, onAccept}) => {
  const chiudiRef = useRef(null);
  useEffect(()=>{
    const prima = document.activeElement;
    chiudiRef.current?.focus();
    const esc = e => { if(e.key==="Escape") onClose(); };
    document.addEventListener("keydown", esc);
    return ()=>{ document.removeEventListener("keydown", esc); prima?.focus?.(); };
  },[]);
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="titolo-informativa" style={{position:"fixed",inset:0,background:"rgba(0,0,0,.82)",zIndex:300,display:"flex",alignItems:"flex-end",justifyContent:"center",padding:"0 0 0 0"}}>
      <div style={{width:"100%",maxWidth:480,background:T.surface,borderRadius:"20px 20px 0 0",border:`1px solid ${T.border}`,maxHeight:"88vh",display:"flex",flexDirection:"column",animation:"fadeUp .25s ease"}}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"16px 20px",borderBottom:`1px solid ${T.border}`,flexShrink:0}}>
          <div id="titolo-informativa" style={{fontSize:14,fontWeight:800,letterSpacing:"0.06em"}}>INFORMATIVA PRIVACY</div>
          <button ref={chiudiRef} onClick={onClose} aria-label="Chiudi l'informativa" style={{background:"none",border:"none",color:T.sec,fontSize:22,cursor:"pointer",lineHeight:1,padding:4}}>✕</button>
        </div>
        <div style={{overflowY:"auto",padding:"20px 20px 32px",fontSize:13,color:T.mid,lineHeight:1.7}}>
          <p style={{fontSize:11,color:T.sec,marginBottom:16}}>ai sensi del Regolamento UE 2016/679 (GDPR)</p>

          {[
            {t:"Titolare del trattamento", c:<>DIN – Drive Instructor Network<br/>Email: <span style={{color:T.blueL}}>info@dinitalia.it</span></>},
            {t:"Dati trattati", c:<>L'applicazione DIN raccoglie e tratta:<ul style={{margin:"8px 0 0 16px",padding:0}}><li><b>Dati dell'istruttore</b>: nome, cognome, città, email, data di inizio attività</li><li><b>Dati degli allievi</b>: inseriti dall'istruttore (nome, cognome, data di nascita, contatto, tipo patente, note)</li><li><b>Dati operativi</b>: guide ed esami registrati nell'esercizio dell'attività professionale</li></ul></>},
            {t:"Finalità del trattamento", c:<>I dati sono trattati esclusivamente per:<ul style={{margin:"8px 0 0 16px",padding:0}}><li>Gestione del profilo professionale dell'istruttore</li><li>Organizzazione dell'attività didattica (allievi, guide, esami)</li><li>Generazione di report ed esportazioni ad uso professionale</li></ul></>},
            {t:"Base giuridica", c:"Il trattamento si fonda sul consenso dell'interessato (art. 6, par. 1, lett. a GDPR) e sull'esecuzione del servizio richiesto (art. 6, par. 1, lett. b GDPR)."},
            {t:"Contattaci e questionario", c:<>Se scrivi con «Contattaci» salviamo l'argomento, il testo, la versione dell'app e l'email del tuo account, per poterti rispondere. Il questionario «Cosa ne pensi?» salva le risposte, la versione dell'app e la data, senza il tuo nome né il tuo account. Messaggi e risposte sono conservati su Supabase e ci arrivano per email a <span style={{color:T.blueL}}>info@dinitalia.it</span> tramite il servizio Web3Forms. I messaggi di «Contattaci» sono conservati per 12 mesi dall'invio, poi vengono cancellati.</>},
            {t:"Conservazione dei dati", c:<>I dati sono conservati su server Supabase per tutta la durata dell'utilizzo del servizio. Puoi richiedere la cancellazione del tuo account scrivendo a <span style={{color:T.blueL}}>info@dinitalia.it</span>.</>},
            {t:"Responsabilità sui dati degli allievi", c:"L'istruttore, inserendo i dati dei propri allievi, assume la responsabilità di aver ottenuto il consenso necessario al loro trattamento ai sensi del GDPR."},
            {t:"Diritti dell'interessato", c:<>Hai il diritto di accedere ai tuoi dati, correggerli, cancellarli o limitarne il trattamento. Contatta: <span style={{color:T.blueL}}>info@dinitalia.it</span>.</>},
          ].map(({t,c})=>(
            <div key={t} style={{marginBottom:16}}>
              <div style={{fontSize:11,fontWeight:800,color:T.pri,textTransform:"uppercase",letterSpacing:"0.06em",marginBottom:4}}>{t}</div>
              <div>{c}</div>
            </div>
          ))}

          <p style={{fontSize:11,color:T.sec,marginTop:8}}>Ultimo aggiornamento: dicembre 2026</p>
        </div>
        <div style={{padding:"12px 20px 24px",flexShrink:0,borderTop:`1px solid ${T.border}`}}>
          <button onClick={onAccept||onClose} style={{
            width:"100%",padding:14,borderRadius:12,border:"none",
            background:T.blue,color:"#fff",fontSize:14,fontWeight:800,
            cursor:"pointer",letterSpacing:"0.04em",
          }}>{onAccept ? "HO LETTO E ACCETTO" : "HO LETTO"}</button>
        </div>
      </div>
    </div>
  );
};

/* ─── DIN LEGAL PROTECTION (WIP) ────────────────────────────────────────────── */
const LegalProtection = ({onBack}) => (
  <div style={{padding:"0 0 100px",animation:"fadeUp .35s ease"}}>
    <div style={{display:"flex",alignItems:"center",gap:8,padding:"12px 16px",borderBottom:`1px solid ${T.border}`}}>
      <button onClick={onBack} style={{background:"none",border:"none",color:T.blue,cursor:"pointer",display:"flex",alignItems:"center",gap:4,padding:0}}>
        <span style={{display:"flex"}}>{Ico.chevL}</span>
        <span style={{fontSize:13,fontWeight:700,letterSpacing:"0.04em"}}>INDIETRO</span>
      </button>
      <div style={{flex:1,textAlign:"center",fontSize:14,fontWeight:800,letterSpacing:"0.06em"}}>DIN LEGAL PROTECTION</div>
      <div style={{width:70}}/>
    </div>

    <div style={{padding:"40px 24px",display:"flex",flexDirection:"column",alignItems:"center",textAlign:"center",gap:20}}>
      <div style={{
        width:88,height:88,borderRadius:24,
        background:`linear-gradient(135deg,${T.blue},#7C3AED)`,
        display:"flex",alignItems:"center",justifyContent:"center",
        boxShadow:`0 0 40px rgba(29,110,245,.4)`,transform:"scale(1.6)",
      }}>
        <span style={{color:"#fff",transform:"scale(2)"}}>{Ico.shield}</span>
      </div>

      <div style={{marginTop:10}}>
        <div style={{fontSize:22,fontWeight:900,color:T.pri}}>DIN Legal Protection</div>
        <div style={{
          display:"inline-block",marginTop:10,padding:"6px 16px",borderRadius:20,
          background:`${T.orange}20`,border:`1px solid ${T.orange}40`,
          fontSize:12,fontWeight:800,color:T.orange,letterSpacing:"0.06em",
        }}>WORK IN PROGRESS</div>
      </div>

      <div style={{fontSize:14,color:T.mid,lineHeight:1.6,maxWidth:320}}>
        Stiamo costruendo una tutela legale dedicata agli istruttori DIN.
        Presto qui troverai protezione professionale, assistenza e copertura
        per la tua attività.
      </div>

      <div style={{
        marginTop:10,padding:"16px",borderRadius:14,
        background:T.card,border:`1px solid ${T.border}`,maxWidth:340,width:"100%",
      }}>
        <div style={{fontSize:12,color:T.sec,fontWeight:700,letterSpacing:"0.06em",textTransform:"uppercase",marginBottom:6}}>In arrivo</div>
        <div style={{fontSize:13,color:T.mid,lineHeight:1.7,textAlign:"left"}}>
          • Assistenza legale dedicata<br/>
          • Tutela in caso di contestazioni<br/>
          • Consulenza normativa<br/>
          • Copertura professionale
        </div>
      </div>
    </div>
  </div>
);

/* ─── EXPORT (resoconto esami CSV) ──────────────────────────────────────────── */
// xlsx pesa molto: si scarica solo quando serve (schermata Esporta Dati), una volta sola.
// Se è già caricato, l'export parte subito dal tocco (su iPhone un download dopo un'attesa può essere bloccato).
let xlsxInCarico = null, xlsxPronto = null;
const caricaXlsx = () => {
  if(!xlsxInCarico) xlsxInCarico = import("xlsx").then(m=>{ xlsxPronto = m; return m; }).catch(e=>{ xlsxInCarico = null; throw e; });
  return xlsxInCarico;
};

const ExportData = ({students, exams, guides, instructor, onBack}) => {
  const [scarico, setScarico] = useState(""); // "" | "carico" | "pronto" | "errore"
  useEffect(()=>{ caricaXlsx().catch(()=>{}); },[]);
  const [period,           setPeriod]           = useState(30);
  const [type,             setType]             = useState("entrambi"); // esami | guide | entrambi
  const [excludeProgramma, setExcludeProgramma] = useState(true);
  const todayISO = oggiLocale();
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo,   setDateTo]   = useState(todayISO);
  const PERIODS = [
    {v:7,   l:"Ultimi 7 giorni"},
    {v:15,  l:"Ultimi 15 giorni"},
    {v:30,  l:"Ultimi 30 giorni"},
    {v:60,  l:"Ultimi 60 giorni"},
    {v:90,  l:"Ultimi 90 giorni"},
    {v:365, l:"Ultimo anno"},
    {v:0,   l:"Tutto lo storico"},
    {v:-1,  l:"Intervallo personalizzato"},
  ];

  const isCustom = period === -1;

  // filtra per periodo. «Ultimi N giorni» = da oggi-N a oggi, il futuro escluso (REV-020).
  const nelPeriodo = righe => {
    if(!isCustom && period>0) return filtroUltimiGiorni(righe, period, todayISO);
    return righe.filter(r => {
      const d = r.data;
      if(!d) return false;
      if(isCustom){
        if(dateFrom && d < dateFrom) return false;
        if(dateTo   && d > dateTo)   return false;
      }
      return true;
    });
  };
  const examsFiltered  = nelPeriodo(exams).filter(e=>!(excludeProgramma && e.esito==="In programma")).sort((a,b)=>(a.data||"").localeCompare(b.data||""));
  const guidesFiltered = nelPeriodo(guides||[]).filter(g=>!(excludeProgramma && g.status==="in_programma")).sort((a,b)=>(a.data||"").localeCompare(b.data||""));

  const prom  = examsFiltered.filter(e=>e.esito==="Promosso").length;
  const bocc  = examsFiltered.filter(e=>e.esito==="Bocciato").length;
  const inter = examsFiltered.filter(e=>e.esito==="Interrotto").length;

  const buildExamRows = () => {
    return examsFiltered.map(e=>{
      const st = students.find(s=>s.id===e.sid) || {nome:"—",cognome:"",patente:""};
      return {
        "Data":      e.data || "",
        "Ora":       e.ora || "",
        "Allievo":   `${st.nome} ${st.cognome}`.trim(),
        "Patente":   st.patente || "",
        "Sede":      e.sede || "",
        "Esito":     e.esito || "",
        "Motivo":    e.motivo || "",
        "Dettaglio": e.dettaglio || "",
        "Note":      e.note || "",
      };
    });
  };

  const buildGuideRows = () => {
    return guidesFiltered.map(g=>{
      const st = students.find(s=>s.id===g.sid) || {nome:"—",cognome:""};
      const done = CHECKLIST.filter(v=>g.checks && g.checks[v]).join(", ");
      return {
        "Data":             g.data || "",
        "Ora":              g.ora || "",
        "Allievo":          `${st.nome} ${st.cognome}`.trim(),
        "N° Guida":         g.num || "",
        "Stato":            (g.status||"completata")==="in_programma" ? "In programma" : "Completata",
        "Luogo":            g.luogo || "",
        "Manovre svolte":   done,
        "Nota":             g.nota || "",
      };
    });
  };

  // larghezze colonne automatiche basate sul contenuto
  const computeColWidths = (rows) => {
    if(!rows.length) return [];
    const keys = Object.keys(rows[0]);
    return keys.map(k => {
      const maxLen = Math.max(
        k.length,
        ...rows.map(r => String(r[k] ?? "").length)
      );
      return { wch: Math.min(Math.max(maxLen + 2, 10), 50) };
    });
  };

  const download = async () => {
    if(scarico==="carico") return;
    const XLSX = xlsxPronto;
    if(!XLSX){
      // Dopo un'attesa il download non viene più dal tocco: su iPhone sarebbe bloccato. Si chiede un secondo tocco.
      setScarico("carico");
      try { await caricaXlsx(); setScarico("pronto"); }
      catch { setScarico("errore"); }
      return;
    }
    setScarico("");
    const wb = XLSX.utils.book_new();
    const periodLabel = isCustom
      ? `Dal ${dateFrom||"—"} al ${dateTo||"—"}`
      : (PERIODS.find(p=>p.v===period)?.l || "");
    const today = new Date().toLocaleString("it-IT");

    // ─── Foglio Esami ───
    if(type==="esami" || type==="entrambi"){
      const rows = buildExamRows();
      const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{
        "Data":"","Ora":"","Allievo":"","Patente":"","Sede":"","Esito":"","Motivo":"","Dettaglio":"","Note":""
      }]);
      ws["!cols"] = computeColWidths(rows.length ? rows : [{
        "Data":"2026-01-01","Ora":"09:00","Allievo":"Nome Cognome","Patente":"B (Auto)","Sede":"Milano","Esito":"Promosso","Motivo":"","Dettaglio":"","Note":""
      }]);
      // freeze prima riga (header)
      ws["!freeze"] = { xSplit:0, ySplit:1 };
      XLSX.utils.book_append_sheet(wb, ws, "Esami");
    }

    // ─── Foglio Guide ───
    if(type==="guide" || type==="entrambi"){
      const rows = buildGuideRows();
      const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{
        "Data":"","Ora":"","Allievo":"","N° Guida":"","Stato":"","Luogo":"","Manovre svolte":"","Nota":""
      }]);
      ws["!cols"] = computeColWidths(rows.length ? rows : [{
        "Data":"2026-01-01","Ora":"09:00","Allievo":"Nome Cognome","N° Guida":1,"Stato":"In programma","Luogo":"Milano","Manovre svolte":"Parcheggio, Rotonde","Nota":""
      }]);
      XLSX.utils.book_append_sheet(wb, ws, "Guide");
    }

    // ─── Foglio Riepilogo ───
    const summary = [
      { Campo: "Istruttore",   Valore: `${instructor?.nome||""} ${instructor?.cognome||""}`.trim() },
      { Campo: "ID DIN",       Valore: instructor?.din_code||"" },
      { Campo: "Periodo",      Valore: periodLabel },
      { Campo: "Tipo export",  Valore: type==="esami"?"Solo esami":type==="guide"?"Solo guide":"Esami + guide" },
      { Campo: "",             Valore: "" },
    ];
    if(type !== "guide"){
      summary.push({ Campo: "Esami totali", Valore: examsFiltered.length });
      summary.push({ Campo: "Promossi",     Valore: prom });
      summary.push({ Campo: "Bocciati",     Valore: bocc });
      summary.push({ Campo: "Interrotti",   Valore: inter });
      summary.push({ Campo: "", Valore: "" });
    }
    if(type !== "esami"){
      summary.push({ Campo: "Guide totali", Valore: guidesFiltered.length });
      summary.push({ Campo: "", Valore: "" });
    }
    summary.push({ Campo: "Generato il", Valore: today });

    const wsSum = XLSX.utils.json_to_sheet(summary);
    wsSum["!cols"] = [{ wch: 22 }, { wch: 36 }];
    XLSX.utils.book_append_sheet(wb, wsSum, "Riepilogo");

    // download
    const dateStr = oggiLocale();
    const suffix  = type==="esami" ? "esami" : type==="guide" ? "guide" : "completo";
    XLSX.writeFile(wb, `DIN_${suffix}_${dateStr}.xlsx`);
  };

  // conta record disponibili in base al tipo selezionato
  const recordCount =
    type==="esami" ? examsFiltered.length :
    type==="guide" ? guidesFiltered.length :
    examsFiltered.length + guidesFiltered.length;
  const customInvalid = isCustom && (!dateFrom || !dateTo);
  const canDownload = recordCount > 0 && !customInvalid;

  return (
    <div style={{padding:"0 0 100px",animation:"fadeUp .35s ease"}}>
      <div style={{display:"flex",alignItems:"center",gap:8,padding:"12px 16px",borderBottom:`1px solid ${T.border}`}}>
        <button onClick={onBack} style={{background:"none",border:"none",color:T.blue,cursor:"pointer",display:"flex",alignItems:"center",gap:4,padding:0}}>
          <span style={{display:"flex"}}>{Ico.chevL}</span>
          <span style={{fontSize:13,fontWeight:700,letterSpacing:"0.04em"}}>INDIETRO</span>
        </button>
        <div style={{flex:1,textAlign:"center",fontSize:14,fontWeight:800,letterSpacing:"0.06em"}}>ESPORTA DATI</div>
        <div style={{width:70}}/>
      </div>

      <div style={{padding:"20px 16px"}}>
        <div style={{fontSize:14,color:T.mid,marginBottom:18,lineHeight:1.6}}>
          Esporta il resoconto in formato Excel compatibile.<br/>
          Utile per consegnare i dati all'autoscuola.
        </div>

        {/* Tipo export */}
        <SectionCard icon={Ico.clip} title="Cosa esportare">
          <div style={{display:"flex",gap:8}}>
            {[
              {v:"esami",   l:"Esami"},
              {v:"guide",   l:"Guide"},
              {v:"entrambi",l:"Entrambi"},
            ].map(o=>(
              <button key={o.v} onClick={()=>setType(o.v)} style={{
                flex:1,padding:"13px 0",borderRadius:12,cursor:"pointer",
                border:`2px solid ${type===o.v?T.blue:T.border}`,
                background:type===o.v?`${T.blue}20`:"transparent",
                color:type===o.v?T.blue:T.sec,
                fontSize:13,fontWeight:800,letterSpacing:"0.04em",
              }}>{o.l}</button>
            ))}
          </div>
        </SectionCard>

        {/* Periodo */}
        <SectionCard icon={Ico.cal} title="Periodo">
          <div style={{display:"flex",flexDirection:"column",gap:8}}>
            {PERIODS.map(p=>(
              <div key={p.v} onClick={()=>setPeriod(p.v)} {...premi(()=>setPeriod(p.v),{"aria-pressed":period===p.v})}
                style={{
                  padding:"13px 16px",borderRadius:12,cursor:"pointer",
                  background: period===p.v ? `${T.blue}20` : T.card2,
                  border: `2px solid ${period===p.v ? T.blue : T.border}`,
                  display:"flex",alignItems:"center",justifyContent:"space-between",
                  transition:"all .15s",
                }}>
                <span style={{fontSize:14,fontWeight:600,color:period===p.v?T.pri:T.mid}}>{p.l}</span>
                {period===p.v && <span style={{color:T.blue,display:"flex"}}>{Ico.check}</span>}
              </div>
            ))}
            {isCustom && (
              <div style={{display:"flex",gap:10,marginTop:4}}>
                <div style={{flex:1}}>
                  <div style={{fontSize:11,color:T.sec,fontWeight:700,letterSpacing:"0.06em",textTransform:"uppercase",marginBottom:6}}>Da</div>
                  <input type="date" value={dateFrom} onChange={e=>setDateFrom(e.target.value)}
                    style={{width:"100%",background:T.card2,border:`1px solid ${T.border}`,borderRadius:10,padding:"11px 12px",color:T.pri,fontSize:14,outline:"none"}}/>
                </div>
                <div style={{flex:1}}>
                  <div style={{fontSize:11,color:T.sec,fontWeight:700,letterSpacing:"0.06em",textTransform:"uppercase",marginBottom:6}}>A</div>
                  <input type="date" value={dateTo} onChange={e=>setDateTo(e.target.value)}
                    style={{width:"100%",background:T.card2,border:`1px solid ${T.border}`,borderRadius:10,padding:"11px 12px",color:T.pri,fontSize:14,outline:"none"}}/>
                </div>
              </div>
            )}
          </div>
        </SectionCard>

        {/* Toggle In programma */}
        <div onClick={()=>setExcludeProgramma(p=>!p)} {...premi(()=>setExcludeProgramma(p=>!p),{"aria-pressed":excludeProgramma})} style={{
          display:"flex",alignItems:"center",justifyContent:"space-between",
          background:T.card,border:`1px solid ${T.border}`,borderRadius:14,
          padding:"14px 16px",marginBottom:12,cursor:"pointer",
        }}>
          <div>
            <div style={{fontSize:14,fontWeight:700,color:T.pri}}>Escludi "In programma"</div>
            <div style={{fontSize:11,color:T.sec,marginTop:2}}>Guide e esami non ancora svolti</div>
          </div>
          <div style={{
            width:44,height:24,borderRadius:12,
            background:excludeProgramma?T.blue:T.card2,
            border:`1px solid ${excludeProgramma?T.blue:T.border}`,
            position:"relative",transition:"background .2s",flexShrink:0,
          }}>
            <div style={{
              position:"absolute",top:3,left:excludeProgramma?22:3,
              width:16,height:16,borderRadius:"50%",background:"#fff",
              transition:"left .2s",boxShadow:"0 1px 4px rgba(0,0,0,.3)",
            }}/>
          </div>
        </div>

        {/* Anteprima dinamica */}
        <SectionCard icon={Ico.chart} title="Anteprima">
          {(type==="esami" || type==="entrambi") && (
            <div style={{marginBottom: type==="entrambi"?14:0}}>
              <div style={{fontSize:11,color:T.sec,fontWeight:700,letterSpacing:"0.06em",textTransform:"uppercase",marginBottom:8}}>Esami</div>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
                <div style={{background:T.card2,borderRadius:10,padding:"12px",textAlign:"center"}}>
                  <div style={{fontSize:22,fontWeight:900,color:T.blue,fontFamily:"'Barlow Condensed'"}}>{examsFiltered.length}</div>
                  <div style={{fontSize:11,color:T.sec,marginTop:2}}>Esami totali</div>
                </div>
                <div style={{background:T.card2,borderRadius:10,padding:"12px",textAlign:"center"}}>
                  <div style={{fontSize:22,fontWeight:900,color:T.green,fontFamily:"'Barlow Condensed'"}}>{prom}</div>
                  <div style={{fontSize:11,color:T.sec,marginTop:2}}>Promossi</div>
                </div>
                <div style={{background:T.card2,borderRadius:10,padding:"12px",textAlign:"center"}}>
                  <div style={{fontSize:22,fontWeight:900,color:T.red,fontFamily:"'Barlow Condensed'"}}>{bocc}</div>
                  <div style={{fontSize:11,color:T.sec,marginTop:2}}>Bocciati</div>
                </div>
                <div style={{background:T.card2,borderRadius:10,padding:"12px",textAlign:"center"}}>
                  <div style={{fontSize:22,fontWeight:900,color:T.orange,fontFamily:"'Barlow Condensed'"}}>{inter}</div>
                  <div style={{fontSize:11,color:T.sec,marginTop:2}}>Interrotti</div>
                </div>
              </div>
            </div>
          )}
          {(type==="guide" || type==="entrambi") && (
            <div>
              <div style={{fontSize:11,color:T.sec,fontWeight:700,letterSpacing:"0.06em",textTransform:"uppercase",marginBottom:8}}>Guide</div>
              <div style={{background:T.card2,borderRadius:10,padding:"14px",textAlign:"center"}}>
                <div style={{fontSize:26,fontWeight:900,color:T.blueL,fontFamily:"'Barlow Condensed'"}}>{guidesFiltered.length}</div>
                <div style={{fontSize:11,color:T.sec,marginTop:2}}>Guide registrate nel periodo</div>
              </div>
            </div>
          )}
        </SectionCard>

        {/* Download */}
        <button onClick={download} disabled={!canDownload||scarico==="carico"} style={{
          width:"100%",padding:17,borderRadius:14,
          background: canDownload ? T.blue : T.card2,
          border:"none",
          color: canDownload ? "#fff" : T.sec,
          fontSize:15,fontWeight:800,cursor: canDownload ? "pointer" : "not-allowed",
          display:"flex",alignItems:"center",justifyContent:"center",gap:10,
          boxShadow: canDownload ? `0 8px 24px rgba(29,110,245,.4)` : "none",
          letterSpacing:"0.04em",
        }}>
          <span style={{display:"flex"}}>{Ico.save}</span> {scarico==="carico" ? "PREPARAZIONE…" : "SCARICA RESOCONTO"}
        </button>
        {scarico==="pronto" && (
          <div role="status" style={{textAlign:"center",fontSize:12,color:T.green,marginTop:10,fontWeight:600}}>
            Pronto: tocca di nuovo SCARICA RESOCONTO
          </div>
        )}
        {scarico==="errore" && (
          <div role="alert" style={{textAlign:"center",fontSize:12,color:T.red,marginTop:10,fontWeight:600}}>
            Export non riuscito: controlla la connessione e riprova. Se l'app era aperta da tanto, chiudila e riaprila.
          </div>
        )}
        {customInvalid && (
          <div style={{textAlign:"center",fontSize:12,color:T.orange,marginTop:10,fontWeight:600}}>
            Seleziona una data di inizio e di fine per procedere
          </div>
        )}
        {!customInvalid && recordCount===0 && (
          <div style={{textAlign:"center",fontSize:12,color:T.sec,marginTop:10}}>
            Nessun dato nel periodo selezionato
          </div>
        )}
      </div>
    </div>
  );
};

/* ─── ONBOARDING INSTALL ─────────────────────────────────────────────────────── */
const OnboardingInstall = ({firstTime, onDone, onBack}) => {
  const [spunta, setSpunta] = useState(!!localStorage.getItem("din_onboarding_done"));

  const toggleSpunta = () => {
    const nuovoValore = !spunta;
    setSpunta(nuovoValore);
    if(nuovoValore) localStorage.setItem("din_onboarding_done","1");
    else localStorage.removeItem("din_onboarding_done");
  };

  const Step = ({n, children}) => (
    <div style={{display:"flex",gap:12,alignItems:"flex-start",marginBottom:14}}>
      <div style={{
        width:28,height:28,borderRadius:"50%",flexShrink:0,
        background:T.blue,display:"flex",alignItems:"center",justifyContent:"center",
        fontSize:13,fontWeight:800,color:"#fff",
      }}>{n}</div>
      <div style={{fontSize:15,color:T.pri,lineHeight:1.5,paddingTop:4}}>{children}</div>
    </div>
  );

  return (
    <div style={{animation:"fadeUp .35s ease"}}>
      {!firstTime && (
        <div style={{display:"flex",alignItems:"center",gap:8,padding:"12px 16px",borderBottom:`1px solid ${T.border}`}}>
          <button onClick={onBack} style={{background:"none",border:"none",color:T.blue,cursor:"pointer",display:"flex",alignItems:"center",gap:4,padding:0}}>
            <span style={{display:"flex"}}>{Ico.chevL}</span>
            <span style={{fontSize:13,fontWeight:700,letterSpacing:"0.04em"}}>INDIETRO</span>
          </button>
          <div style={{flex:1,textAlign:"center",fontSize:14,fontWeight:800,letterSpacing:"0.08em"}}>INSTALLA L'APP</div>
          <div style={{width:70}}/>
        </div>
      )}

      <div style={{padding: firstTime?"32px 20px 120px":"16px 20px 100px"}}>
        {firstTime && (
          <div style={{textAlign:"center",marginBottom:28}}>
            <DINLogo size={46}/>
            <div style={{fontSize:22,fontWeight:900,color:T.pri,marginTop:20,lineHeight:1.3}}>
              Installa DIN<br/>sul tuo telefono
            </div>
            <div style={{fontSize:14,color:T.sec,marginTop:10,lineHeight:1.6}}>
              Segui i passaggi qui sotto per aggiungere l'app alla schermata principale del telefono.
            </div>
          </div>
        )}

        {/* iPhone / iPad */}
        <div style={{background:T.card,borderRadius:16,border:`1px solid ${T.border}`,padding:"18px",marginBottom:14}}>
          <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:16}}>
            <span style={{fontSize:22}}>🍎</span>
            <span style={{fontSize:14,fontWeight:800,color:T.pri}}>iPhone e iPad</span>
          </div>
          <Step n={1}>Apri questa pagina con <b style={{color:T.blueL}}>Safari</b></Step>
          <Step n={2}>Tocca l'icona <b style={{color:T.blueL}}>Condividi</b> (quadratino con freccia ↑) in basso</Step>
          <Step n={3}>Scorri e tocca <b style={{color:T.blueL}}>Visualizza altro</b></Step>
          <Step n={4}>Tocca <b style={{color:T.blueL}}>Aggiungi a schermata Home</b></Step>
          <Step n={5}>Tocca <b style={{color:T.blueL}}>Aggiungi</b> in alto a destra</Step>
        </div>

        {/* Android */}
        <div style={{background:T.card,borderRadius:16,border:`1px solid ${T.border}`,padding:"18px",marginBottom:24}}>
          <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:16}}>
            <span style={{fontSize:22}}>🤖</span>
            <span style={{fontSize:14,fontWeight:800,color:T.pri}}>Android</span>
          </div>
          <Step n={1}>Apri questa pagina con <b style={{color:T.blueL}}>Chrome</b></Step>
          <Step n={2}>Tocca i <b style={{color:T.blueL}}>tre puntini</b> (⋮) in alto a destra</Step>
          <Step n={3}>Tocca <b style={{color:T.blueL}}>Aggiungi a schermata Home</b></Step>
          <Step n={4}>Tocca <b style={{color:T.blueL}}>Aggiungi</b></Step>
        </div>

        {firstTime ? (
          <div>
            {/* Spunta "non mostrare più" */}
            <div onClick={toggleSpunta} {...premi(toggleSpunta,{"aria-pressed":spunta})} style={{
              display:"flex",alignItems:"center",gap:14,
              padding:"16px",borderRadius:14,cursor:"pointer",marginBottom:14,
              background:spunta?`${T.green}15`:`${T.card}`,
              border:`1px solid ${spunta?T.green:T.border}`,
              transition:"all .2s",
            }}>
              <div style={{
                width:26,height:26,borderRadius:8,flexShrink:0,
                border:`2px solid ${spunta?T.green:T.border}`,
                background:spunta?T.green:"transparent",
                display:"flex",alignItems:"center",justifyContent:"center",
                transition:"all .15s",
              }}>
                {spunta&&<svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M2.5 7l3 3 6-7" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>}
              </div>
              <span style={{fontSize:15,fontWeight:600,color:spunta?T.green:T.mid}}>
                Ho installato l'app — non mostrare più
              </span>
            </div>
            <button onClick={onDone} style={{
              width:"100%",padding:18,borderRadius:16,border:"none",
              background:T.blue,color:"#fff",fontSize:16,fontWeight:800,
              cursor:"pointer",letterSpacing:"0.04em",
              boxShadow:`0 8px 28px rgba(29,110,245,.4)`,
            }}>Inizia →</button>
          </div>
        ) : (
          <button onClick={onBack} style={{
            width:"100%",padding:16,borderRadius:14,border:"none",
            background:T.blue,color:"#fff",fontSize:14,fontWeight:800,
            cursor:"pointer",letterSpacing:"0.04em",
          }}>TORNA AL MENU</button>
        )}
      </div>
    </div>
  );
};

/* ─── USER GUIDE ──────────────────────────────────────────────────────────────── */
const UserGuide = ({onBack}) => {
  const Section = ({icon, title, children}) => (
    <div style={{background:T.card,borderRadius:16,border:`1px solid ${T.border}`,padding:"18px",marginBottom:14}}>
      <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:10}}>
        <span style={{fontSize:20}}>{icon}</span>
        <span style={{fontSize:14,fontWeight:800,color:T.pri}}>{title}</span>
      </div>
      <div style={{fontSize:14,color:T.mid,lineHeight:1.7}}>{children}</div>
    </div>
  );

  const steps = [
    "Aggiungi Marco come nuovo allievo",
    "Registra ogni guida man mano che la fai",
    "Quando prenoti l'esame, crealo nell'app",
    "Dopo l'esame, apri la scheda e inserisci l'esito",
    "Lo stato di Marco si aggiorna in automatico",
    "Nelle Statistiche vedi il percorso completo",
  ];

  return (
    <div style={{animation:"fadeUp .35s ease"}}>
      <div style={{display:"flex",alignItems:"center",gap:8,padding:"12px 16px",borderBottom:`1px solid ${T.border}`}}>
        <button onClick={onBack} style={{background:"none",border:"none",color:T.blue,cursor:"pointer",display:"flex",alignItems:"center",gap:4,padding:0}}>
          <span style={{display:"flex"}}>{Ico.chevL}</span>
          <span style={{fontSize:13,fontWeight:700,letterSpacing:"0.04em"}}>INDIETRO</span>
        </button>
        <div style={{flex:1,textAlign:"center",fontSize:14,fontWeight:800,letterSpacing:"0.08em"}}>GUIDA ALL'APP</div>
        <div style={{width:70}}/>
      </div>

      <div style={{padding:"16px 16px 100px"}}>

        {/* Ciclo completo */}
        <div style={{
          background:`linear-gradient(135deg,rgba(29,110,245,.18),rgba(124,58,237,.12))`,
          borderRadius:16,border:`1px solid ${T.blue}40`,padding:"20px",marginBottom:14,
        }}>
          <div style={{fontSize:11,color:T.blueL,fontWeight:800,letterSpacing:"0.1em",marginBottom:10}}>ESEMPIO PRATICO — CICLO COMPLETO</div>
          <div style={{fontSize:14,color:T.pri,marginBottom:12}}>
            Il tuo allievo <b>Marco Rossi</b> inizia il percorso con te:
          </div>
          {steps.map((txt,i)=>(
            <div key={i} style={{display:"flex",gap:10,alignItems:"flex-start",marginBottom:8}}>
              <div style={{
                width:22,height:22,borderRadius:"50%",flexShrink:0,
                background:`rgba(29,110,245,.3)`,border:`1px solid ${T.blue}60`,
                display:"flex",alignItems:"center",justifyContent:"center",
                fontSize:11,fontWeight:800,color:T.blueL,
              }}>{i+1}</div>
              <span style={{fontSize:13,color:T.mid,lineHeight:1.5,paddingTop:3}}>{txt}</span>
            </div>
          ))}
        </div>

        <Section icon="👥" title="Allievi">
          Ogni allievo ha una scheda con i suoi dati, le guide fatte e gli esami sostenuti.<br/>
          Vai in <b style={{color:T.blueL}}>Allievi</b> e tocca <b style={{color:T.blueL}}>+ Nuovo Allievo</b> per aggiungerne uno.
        </Section>

        <Section icon="🚗" title="Guide">
          Registra ogni lezione dopo averla fatta. Puoi spuntare le manovre svolte e aggiungere una nota breve.<br/>
          Se sai già quando farai la guida, salvala come <b style={{color:T.blueL}}>In programma</b>.
        </Section>

        <Section icon="📋" title="Esami">
          Crea un esame quando prenoti la data. Dopo l'esame, apri la scheda dall'elenco Esami e inserisci l'esito.<br/>
          Lo stato dell'allievo si aggiorna in automatico: con «In programma» diventa Prenotato, con «Promosso» diventa Promosso, con «Interrotto» torna In corso. Con «Bocciato» scegli tu: «In corso», «Interrotto» oppure «Decidi dopo».
        </Section>

        <Section icon="📅" title="Calendario">
          Vedi guide ed esami giorno per giorno. Tocca un giorno con il pallino colorato per vedere cosa hai in programma.
        </Section>

        <Section icon="📊" title="Statistiche">
          Tasso di successo, motivi di bocciatura e andamento anno su anno. Usa il filtro in alto per selezionare l'anno.
        </Section>

        <Section icon="🏆" title="Certificazioni">
          Si sbloccano in automatico quando raggiungi certi traguardi: numero di guide completate e anni di carriera DIN.
        </Section>

        <Section icon="👤" title="Profilo">
          Il tuo codice DIN, il riepilogo di carriera e le impostazioni economiche (tariffa oraria e obiettivo annuale).
        </Section>

        <Section icon="📤" title="Esporta Dati">
          Scarica esami e guide in formato Excel, per il periodo che scegli: un foglio per gli esami, uno per le guide e uno di riepilogo.
        </Section>

      </div>
    </div>
  );
};

/* ─── TOAST ──────────────────────────────────────────────────────────────────── */
const Toast = ({msg,color}) => (
  <div style={{
    position:"fixed",top:72,left:"50%",transform:"translateX(-50%)",
    background:color,color:"#fff",padding:"10px 20px",
    borderRadius:12,fontSize:13,fontWeight:700,zIndex:300,
    animation:"fadeUp .25s ease",boxShadow:"0 8px 24px rgba(0,0,0,.5)",
    whiteSpace:"nowrap",pointerEvents:"none",
  }}>{msg}</div>
);

/* ─── DRAWER MENU ─────────────────────────────────────────────────────────────── */
const DrawerMenu = ({open,onClose,setActive,onLogout,onInformativa}) => {
  // Aperto: il focus entra nel pannello ed Esc lo chiude. Chiuso: il focus torna al pulsante del menu.
  const pannello = useRef(null);
  const eraAperto = useRef(false);
  useEffect(()=>{
    if(open){
      eraAperto.current = true;
      pannello.current?.querySelector('[role="button"],button')?.focus();
      const esc = e => { if(e.key==="Escape") onClose(); };
      document.addEventListener("keydown", esc);
      return ()=>document.removeEventListener("keydown", esc);
    }
    if(eraAperto.current){ eraAperto.current = false; document.getElementById("apri-menu")?.focus(); }
  },[open]);
  return (
  <>
    <div onClick={onClose} style={{
      position:"fixed",inset:0,background:"rgba(0,0,0,.6)",zIndex:150,
      opacity:open?1:0,pointerEvents:open?"all":"none",transition:"opacity .25s",
    }}/>
    <div ref={pannello} style={{
      position:"fixed",top:0,left:open?0:-280,bottom:0,width:260,
      background:T.surface,borderRight:`1px solid ${T.border}`,
      // QA-008: chiuso, il pannello esce anche da Tab e dal lettore di schermo (dopo l'animazione).
      visibility:open?"visible":"hidden",
      zIndex:160,transition:open?"left .3s cubic-bezier(.4,0,.2,1)":"left .3s cubic-bezier(.4,0,.2,1), visibility 0s linear .3s",
      padding:"60px 20px 40px",display:"flex",flexDirection:"column",
      // Revisore 22/12: con 13 voci su un telefono basso il pannello scorre, così «ESCI DALL'APP» resta raggiungibile.
      overflowY:"auto",overscrollBehavior:"contain",
    }}>
      <div style={{marginBottom:32,display:"flex",justifyContent:"flex-start"}}><DINLogo size={30} tagline/></div>
      <div style={{flex:1}}>
        {[
          {label:"Dashboard",target:"dashboard"},
          {label:"Calendario",target:"calendar"},
          {label:"Guide",target:"guides"},
          {label:"Esami",target:"exams"},
          {label:"Allievi",target:"students"},
          {label:"Statistiche",target:"stats"},
          {label:"Certificazioni",target:"certs"},
          {label:"Il Mio Profilo",target:"profile"},
          {label:"Esporta Dati",target:"export"},
          {label:"Guida all'app",target:"guide"},
          {label:"Contattaci",target:"contact"},
          {label:"Installa l'app",target:"install"},
        ].map(item=>(
          <div key={item.target} onClick={()=>{setActive(item.target);onClose();}} {...premi(()=>{setActive(item.target);onClose();})}
            style={{padding:"13px 0",borderBottom:`1px solid ${T.border}`,fontSize:14,fontWeight:600,color:T.mid,cursor:"pointer"}}>
            {item.label}
          </div>
        ))}
        {/* Voce fissa dell'informativa (D4 B, 22/12/2026): si apre sopra la schermata, senza cambiarla. */}
        <div onClick={()=>{onClose();onInformativa();}} {...premi(()=>{onClose();onInformativa();})}
          style={{padding:"13px 0",borderBottom:`1px solid ${T.border}`,fontSize:14,fontWeight:600,color:T.mid,cursor:"pointer"}}>
          Informativa privacy
        </div>
      </div>
      {/* Logout */}
      <button onClick={()=>{onClose();onLogout();}} style={{
        width:"100%",padding:"13px 0",borderRadius:12,cursor:"pointer",
        background:"rgba(239,68,68,.1)",border:"1px solid rgba(239,68,68,.25)",
        color:T.red,fontSize:13,fontWeight:800,letterSpacing:"0.04em",
        display:"flex",alignItems:"center",justifyContent:"center",gap:8,
      }}>
        <span>⎋</span> ESCI DALL'APP
      </button>
    </div>
  </>
  );
};

/* ─── CONTATTACI E QUESTIONARIO (giro 1.03) ──────────────────────────────────── */
// localStorage può rifiutare (Safari privato): leggiLS dà null, scriviLS dà false (chi chiama decide se avvisare).
const leggiLS = key => { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : null; } catch { return null; } };
const scriviLS = (key, val) => { try { localStorage.setItem(key, JSON.stringify(val)); return true; } catch { return false; } };
const MAX_TESTO = 2000;
const MSG_INVIO = "Non siamo riusciti a inviare. Il testo è ancora qui: riprova";
// Avviso email a info@dinitalia.it, solo DOPO il salvataggio nella tabella (la tabella è la fonte).
// Senza chiave non si manda niente; se Web3Forms rifiuta, l'errore va solo in console.
const WEB3FORMS_KEY = import.meta.env.VITE_WEB3FORMS_KEY || "";
const avvisaEmail = async (oggetto, campi) => {
  let timer;
  if(!WEB3FORMS_KEY){ console.warn("Web3Forms: VITE_WEB3FORMS_KEY assente, nessuna email (salvato solo nella tabella)"); return; }
  try {
    const ctrl = new AbortController();
    timer = setTimeout(()=>ctrl.abort(), 10000);
    const r = await fetch("https://api.web3forms.com/submit", {
      method:"POST", signal: ctrl.signal,
      headers:{"Content-Type":"application/json", Accept:"application/json"},
      body: JSON.stringify({access_key: WEB3FORMS_KEY, subject: oggetto, from_name: "App DIN", ...campi}),
    });
    if(!r.ok) console.error("Web3Forms: risposta", r.status);
  } catch(e) { console.error("Web3Forms:", e); }
  finally { clearTimeout(timer); }
};

const Scelta = ({attivo, onClick, children, disabled, ariaLabel}) => (
  <button onClick={onClick} disabled={disabled} aria-label={ariaLabel} aria-pressed={!!attivo} style={{
    flex:1,padding:"12px 8px",borderRadius:12,cursor:"pointer",
    background:attivo?`${T.blue}25`:T.card2,
    border:`1px solid ${attivo?T.blue:T.border}`,
    color:attivo?T.blueL:T.mid,fontSize:14,fontWeight:700,
  }}>{children}</button>
);

const ARGOMENTI = [{v:"problema",l:"Problema"},{v:"idea",l:"Idea"},{v:"altro",l:"Altro"}];

const Contattaci = ({email, onBack, showToast}) => {
  const [argomento, setArgomento] = useState("");
  const [testo, setTesto]         = useState("");
  const [invio, setInvio]         = useState(false);
  const [errore, setErrore]       = useState(null);
  const [inviato, setInviato]     = useState(false);
  const inCorso = useRef(false);
  const pronto = argomento && testo.trim().length > 0 && !invio;

  const invia = async () => {
    if(!pronto || inCorso.current) return;
    inCorso.current = true; setInvio(true); setErrore(null);
    const riga = {versione_app: APP_VERSION, argomento, testo: testo.trim()};
    // Niente .select(): la tabella non si legge dall'app (solo insert). L'email la mette il database.
    const {error} = await supabase.from("messaggi_contatto").insert(riga);
    if(error){
      console.error("Contattaci:", error);
      setErrore(MSG_INVIO);
      inCorso.current = false; setInvio(false);
      return;
    }
    // Salvato nella tabella = inviato per l'utente (P4); l'email parte dopo, senza attesa.
    setArgomento(""); setTesto(""); setInviato(true);
    inCorso.current = false; setInvio(false);
    showToast("Messaggio inviato ✓");
    const nomeArg = ARGOMENTI.find(a=>a.v===argomento)?.l || argomento;
    avvisaEmail(`DIN — Contattaci: ${nomeArg}`, {
      argomento: nomeArg, messaggio: riga.testo, versione_app: APP_VERSION,
      ...(email ? {email} : {}),
    });
  };

  return (
    <div style={{animation:"fadeUp .35s ease"}}>
      <div style={{display:"flex",alignItems:"center",gap:8,padding:"12px 16px",borderBottom:`1px solid ${T.border}`}}>
        <button onClick={onBack} style={{background:"none",border:"none",color:T.blue,cursor:"pointer",display:"flex",alignItems:"center",gap:4,padding:0}}>
          <span style={{display:"flex"}}>{Ico.chevL}</span>
          <span style={{fontSize:13,fontWeight:700,letterSpacing:"0.04em"}}>INDIETRO</span>
        </button>
        <div style={{flex:1,textAlign:"center",fontSize:14,fontWeight:800,letterSpacing:"0.08em"}}>CONTATTACI</div>
        <div style={{width:70}}/>
      </div>

      <div style={{padding:"16px 16px 100px"}}>
        {inviato && (
          <div role="status" style={{marginBottom:16,padding:"12px 14px",borderRadius:14,background:`${T.green}15`,border:`1px solid ${T.green}40`,color:T.pri,fontSize:13.5,lineHeight:1.5}}>
            Messaggio inviato. Grazie: ti rispondiamo all'email del tuo account.
          </div>
        )}
        <div style={{fontSize:14,color:T.mid,lineHeight:1.6,marginBottom:18}}>
          Hai trovato un problema o hai un'idea per DIN? Scrivici qui.
        </div>

        <Field label="Argomento">
          <div style={{display:"flex",gap:8}}>
            {ARGOMENTI.map(a=>(
              <Scelta key={a.v} attivo={argomento===a.v} disabled={invio} onClick={()=>{setArgomento(a.v);setInviato(false);}}>{a.l}</Scelta>
            ))}
          </div>
        </Field>

        <Field label="Messaggio">
          <textarea rows={6} value={testo} maxLength={MAX_TESTO} disabled={invio}
            onChange={e=>{setTesto(e.target.value.slice(0,MAX_TESTO));setInviato(false);}}
            placeholder="Scrivi qui il tuo messaggio"
            style={{width:"100%",background:T.card2,border:`1px solid ${T.border}`,borderRadius:12,padding:"14px 16px",color:T.pri,fontSize:16,outline:"none",resize:"vertical"}}
          />
          <div style={{display:"flex",justifyContent:"space-between",gap:10,marginTop:6,fontSize:12,color:T.sec}}>
            <span>⚠️ Non scrivere nomi o dati dei tuoi allievi.</span>
            <span>{testo.length}/{MAX_TESTO}</span>
          </div>
        </Field>

        <div style={{fontSize:12.5,color:T.sec,lineHeight:1.5,marginBottom:16}}>
          Il messaggio arriva a info@dinitalia.it con l'email del tuo account{email ? ` (${email})` : ""}, così possiamo risponderti.
        </div>

        {errore && (
          <div role="alert" style={{marginBottom:12,padding:"12px 14px",borderRadius:12,background:"rgba(239,68,68,.1)",border:"1px solid rgba(239,68,68,.3)",color:T.red,fontSize:13,fontWeight:700}}>
            {errore}
          </div>
        )}

        <button onClick={invia} disabled={!pronto} style={{
          width:"100%",padding:16,borderRadius:14,border:"none",
          background:pronto?T.blue:T.card2,color:pronto?"#fff":T.sec,
          fontSize:15,fontWeight:800,cursor:pronto?"pointer":"default",
        }}>{invio ? "Invio in corso…" : "Invia"}</button>
      </div>
    </div>
  );
};

const FACCINE = [{v:1,l:"😞"},{v:2,l:"🙁"},{v:3,l:"😐"},{v:4,l:"🙂"},{v:5,l:"😄"}];
const DOMANDE_Q = [
  {k:"soddisfazione", t:"Quanto sei soddisfatto di DIN?", opz:FACCINE},
  {k:"facilita",      t:"Usare DIN è…", opz:[{v:"facile",l:"Facile"},{v:"cosi_cosi",l:"Così così"},{v:"difficile",l:"Difficile"}]},
  {k:"consiglieresti",t:"Consiglieresti DIN a un collega?", opz:[{v:"si",l:"Sì"},{v:"forse",l:"Forse"},{v:"no",l:"No"}]},
];

// Scheda «Cosa ne pensi?» nella Dashboard: non blocca, ritmo in localStorage per utente (passoQuestionario).
const SchedaQuestionario = ({uid, creatoIl, showToast}) => {
  const key = uid ? `din_q_${uid}` : null;
  const [stato, setStato] = useState(()=>{
    if(!key) return null;
    const salvato = leggiLS(key);
    if(salvato && salvato.prossimo) return salvato;
    const primo = passoQuestionario(null, "primo", oggiLocale(), creatoIl);
    scriviLS(key, primo);
    return primo;
  });
  const [passo, setPasso]     = useState(0);
  const [risposte, setRisp]   = useState({});
  const [consigli, setConsigli] = useState("");
  const [invio, setInvio]     = useState(false);
  const [errore, setErrore]   = useState(null);
  const inCorso = useRef(false);

  if(!key || !mostraQuestionario(stato, oggiLocale())) return null;

  const salva = nuovo => { scriviLS(key, nuovo); setStato(nuovo); };
  const nonOra = () => { if(!inCorso.current) salva(passoQuestionario(stato, "nonOra", oggiLocale())); };
  const rispondi = (k, v) => { setRisp(r=>({...r,[k]:v})); setPasso(p=>p+1); };

  const invia = async () => {
    if(inCorso.current || (risposte.soddisfazione==null && risposte.facilita==null && risposte.consiglieresti==null && !consigli.trim())) return;
    inCorso.current = true; setInvio(true); setErrore(null);
    const riga = {
      versione_app: APP_VERSION,
      soddisfazione: risposte.soddisfazione ?? null,
      facilita: risposte.facilita ?? null,
      consiglieresti: risposte.consiglieresti ?? null,
      consigli: consigli.trim() || null,
    };
    // Nessun id dell'utente nella riga; niente .select() (la tabella non si legge dall'app).
    const {error} = await supabase.from("feedback_questionario").insert(riga);
    if(error){
      console.error("Questionario:", error);
      setErrore(MSG_INVIO);
      inCorso.current = false; setInvio(false);
      return;
    }
    // Salvato = inviato (P4): il ritmo si aggiorna subito, così la scheda non ricompare e non si reinvia.
    inCorso.current = false; setInvio(false);
    salva(passoQuestionario(stato, "invia", oggiLocale()));
    showToast("Grazie per il tuo parere ✓");
    const etichetta = (d, v) => v==null ? "—" : (d.opz.find(o=>o.v===v)?.l ?? String(v));
    avvisaEmail("DIN — Cosa ne pensi", {
      soddisfazione: riga.soddisfazione==null ? "—" : `${riga.soddisfazione}/5`,
      facilita: etichetta(DOMANDE_Q[1], riga.facilita),
      consiglieresti: etichetta(DOMANDE_Q[2], riga.consiglieresti),
      consigli: riga.consigli || "—",
      versione_app: APP_VERSION,
    });
  };

  const domanda = DOMANDE_Q[passo];
  const vuoto = risposte.soddisfazione==null && risposte.facilita==null && risposte.consiglieresti==null && !consigli.trim();
  const fermo = invio || vuoto;
  return (
    <div style={{margin:"12px 16px 0",padding:"16px",borderRadius:16,background:T.card,border:`1px solid ${T.blue}40`,animation:"fadeUp .35s ease"}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:6}}>
        <div style={{fontSize:14,fontWeight:800,color:T.pri}}>💬 Cosa ne pensi di DIN?</div>
        <div style={{fontSize:12,color:T.sec}}>{Math.min(passo+1,4)}/4</div>
      </div>
      <div style={{fontSize:12,color:T.sec,lineHeight:1.5,marginBottom:12}}>
        Non salviamo il tuo nome né il tuo account con le risposte.
      </div>

      {domanda ? (
        <>
          <div style={{fontSize:14,color:T.mid,fontWeight:700,marginBottom:10}}>{domanda.t}</div>
          <div style={{display:"flex",gap:8}}>
            {domanda.opz.map(o=>(
              <Scelta key={o.v} attivo={risposte[domanda.k]===o.v} onClick={()=>rispondi(domanda.k,o.v)} ariaLabel={domanda.k==="soddisfazione"?`${o.v} su 5`:undefined}>
                <span style={domanda.k==="soddisfazione"?{fontSize:22}:undefined}>{o.l}</span>
              </Scelta>
            ))}
          </div>
          <div style={{display:"flex",justifyContent:"space-between",marginTop:12}}>
            <button onClick={nonOra} style={{background:"none",border:"none",color:T.sec,fontSize:13,fontWeight:700,cursor:"pointer",padding:"6px 0"}}>Non ora</button>
            <button onClick={()=>setPasso(p=>p+1)} style={{background:"none",border:"none",color:T.blueL,fontSize:13,fontWeight:700,cursor:"pointer",padding:"6px 0"}}>Salta</button>
          </div>
        </>
      ) : (
        <>
          <div style={{fontSize:14,color:T.mid,fontWeight:700,marginBottom:8}}>Consigli (facoltativo)</div>
          <textarea rows={3} value={consigli} maxLength={MAX_TESTO} disabled={invio}
            onChange={e=>setConsigli(e.target.value.slice(0,MAX_TESTO))}
            placeholder="Cosa miglioreresti?"
            style={{width:"100%",background:T.card2,border:`1px solid ${T.border}`,borderRadius:12,padding:"12px 14px",color:T.pri,fontSize:16,outline:"none",resize:"vertical"}}
          />
          <div style={{fontSize:11.5,color:T.sec,marginTop:6}}>⚠️ Non scrivere nomi o dati dei tuoi allievi.</div>
          {errore && (
            <div role="alert" style={{marginTop:10,padding:"10px 12px",borderRadius:12,background:"rgba(239,68,68,.1)",border:"1px solid rgba(239,68,68,.3)",color:T.red,fontSize:13,fontWeight:700}}>{errore}</div>
          )}
          {vuoto && <div style={{fontSize:12,color:T.sec,marginTop:8}}>Rispondi ad almeno una domanda o scrivi un consiglio per inviare.</div>}
          <div style={{display:"flex",gap:10,marginTop:12}}>
            <button onClick={nonOra} disabled={invio} style={{flex:1,padding:13,borderRadius:12,background:"transparent",border:`1px solid ${T.border}`,color:T.sec,fontSize:14,fontWeight:700,cursor:"pointer"}}>Non ora</button>
            <button onClick={invia} disabled={fermo} style={{flex:2,padding:13,borderRadius:12,background:T.blue,border:"none",color:"#fff",fontSize:14,fontWeight:800,cursor:fermo?"default":"pointer",opacity:fermo?0.5:1}}>{invio?"Invio in corso…":"Invia"}</button>
          </div>
        </>
      )}
    </div>
  );
};

// Al posto delle liste quando il caricamento fallisce: mai «Nessun allievo registrato» per un errore (REV-005).
const ErroreCaricamento = ({onRiprova}) => (
  <div role="alert" style={{margin:"24px 16px",padding:"24px 20px",borderRadius:16,background:T.card,border:"1px solid rgba(239,68,68,.3)",textAlign:"center"}}>
    <div style={{fontSize:26,marginBottom:10}}>📡</div>
    <div style={{fontSize:14,color:T.pri,fontWeight:700,lineHeight:1.6,marginBottom:16}}>
      Impossibile caricare i dati. Controlla la connessione e tocca Riprova.
    </div>
    <button onClick={onRiprova} style={{padding:"13px 28px",borderRadius:12,background:T.blue,border:"none",color:"#fff",fontSize:14,fontWeight:800,cursor:"pointer"}}>Riprova</button>
  </div>
);
const SCHERMATE_SENZA_DATI = ["more","contact","guide","install","legal"];
// Finché il primo caricamento non è finito, le liste non dicono «Nessun … registrato» (QA-004).
const Caricamento = () => (
  <div role="status" style={{margin:"24px 16px",padding:"24px 20px",textAlign:"center",color:T.sec,fontSize:14,fontWeight:700}}>
    Caricamento…
  </div>
);

/* ─── AVVISO (banner informativo) ────────────────────────────────────────────── */
// Per un nuovo avviso: cambiare `id` (così ricompare anche a chi ha scelto "Non mostrare più").
// Per toglierlo: AVVISO = null.
const AVVISO = {
  id: "aggiornamenti-2026-12",
  testo: "Stiamo migliorando DIN: nei prossimi giorni arriveranno aggiornamenti. L'app resta sempre utilizzabile. Se noti qualcosa di strano, ricarica la pagina o scrivici.",
};

// Avviso una volta sola a chi non ha ancora letto il testo nuovo dell'informativa (D3 A, 21/12/2026).
// Chi si registra con il testo nuovo lo accetta: il telefono lo segna con CHIAVE_INFORMATIVA_ACCETTATA.
const AvvisoInformativa = ({uid}) => {
  const chiave = `din_informativa_${INFORMATIVA_DATA}_${uid}`;
  const [visibile, setVisibile] = useState(()=>{
    if(!uid) return false;
    try { return !localStorage.getItem(chiave) && !localStorage.getItem(CHIAVE_INFORMATIVA_ACCETTATA); } catch { return true; }
  });
  const [aperta, setAperta] = useState(false);
  if(!visibile) return null;
  const chiudi = () => {
    try { localStorage.setItem(chiave,"1"); } catch {}
    setAperta(false); setVisibile(false);
    setTimeout(()=>document.getElementById("contenuto-app")?.focus(), 0);
  };
  return (
    <>
      <div role="status" style={{
        margin:"8px 16px 4px",padding:"12px 14px",borderRadius:14,
        background:`${T.blue}15`,border:`1px solid ${T.blue}40`,
        display:"flex",gap:10,alignItems:"flex-start",flexShrink:0,
      }}>
        <div style={{flex:1,minWidth:0}}>
          <div style={{fontSize:12.5,color:T.mid,lineHeight:1.5}}><b style={{color:T.pri}}>Informativa aggiornata.</b> Ora dice per quanto tempo teniamo i messaggi di «Contattaci»: 12 mesi.</div>
          <button onClick={()=>setAperta(true)} style={{
            marginTop:8,padding:0,background:"none",border:"none",cursor:"pointer",
            color:T.blueL,fontSize:12,fontWeight:700,
          }}>Leggi l'informativa</button>
        </div>
        <button onClick={chiudi} aria-label="Chiudi avviso dell'informativa" style={{
          background:"none",border:"none",color:T.sec,fontSize:18,cursor:"pointer",lineHeight:1,padding:4,
        }}>✕</button>
      </div>
      {aperta && <InformativaPrivacy onClose={chiudi}/>}
    </>
  );
};

const AvvisoBanner = () => {
  const keyMai    = AVVISO ? `din_avviso_mai_${AVVISO.id}` : null;
  const keySess   = AVVISO ? `din_avviso_chiuso_${AVVISO.id}` : null;
  const [visibile, setVisibile] = useState(()=>{
    if(!AVVISO) return false;
    try { return !localStorage.getItem(keyMai) && !sessionStorage.getItem(keySess); }
    catch { return true; }
  });
  if(!visibile) return null;
  const chiudi = () => { try { sessionStorage.setItem(keySess,"1"); } catch {} setVisibile(false); };
  const mai    = () => { try { localStorage.setItem(keyMai,"1"); } catch {} setVisibile(false); };
  return (
    <div style={{
      margin:"8px 16px 4px",padding:"12px 14px",borderRadius:14,
      background:`${T.blue}15`,border:`1px solid ${T.blue}40`,
      display:"flex",gap:10,alignItems:"flex-start",flexShrink:0,
    }}>
      <div style={{fontSize:16,lineHeight:1.3}}>🔧</div>
      <div style={{flex:1,minWidth:0}}>
        <div style={{fontSize:12.5,color:T.mid,lineHeight:1.5}}>{AVVISO.testo}</div>
        <button onClick={mai} style={{
          marginTop:8,padding:0,background:"none",border:"none",cursor:"pointer",
          color:T.blueL,fontSize:12,fontWeight:700,
        }}>Non mostrare più</button>
      </div>
      <button onClick={chiudi} aria-label="Chiudi avviso" style={{
        background:"none",border:"none",cursor:"pointer",color:T.sec,
        fontSize:18,lineHeight:1,padding:"0 2px",
      }}>×</button>
    </div>
  );
};

/* ─── ROOT ───────────────────────────────────────────────────────────────────── */
export default function App() {
  const [session,     setSession]    = useState(undefined); // undefined=loading, null=no auth
  const [instructor,  setInstructor] = useState(null);
  const [active,      setActive]     = useState("dashboard");
  const [students,    setStudents]   = useState([]);
  const [exams,       setExams]      = useState([]);
  const [guides,      setGuides]     = useState([]);
  const [examOpen,    setExamOpen]   = useState(false);
  const [editExam,    setEditExam]   = useState(null);
  const [studentOpen, setStudentOpen]= useState(false);
  const [editStudent, setEditStudent]= useState(null);
  const [guideOpen,   setGuideOpen]  = useState(false);
  const [guidePreset, setGuidePreset]= useState(null);
  const [examPreset,  setExamPreset] = useState(null); // allievo già scelto nel nuovo esame (QA-006)
  const [editGuide,   setEditGuide]  = useState(null);
  const [detailId,    setDetailId]   = useState(null);
  const [erroreCaricamento, setErroreCaricamento] = useState(false); // liste
  const [erroreIstruttore,  setErroreIstruttore]  = useState(false); // profilo dell'istruttore
  const richiestaIstruttore = useRef(0);
  const erroreVisibile = erroreCaricamento || erroreIstruttore;
  const [datiCaricati, setDatiCaricati] = useState(false); // primo loadData riuscito
  const datiCaricatiRef = useRef(false); // lo stesso, letto dentro loadData
  const istruttoreCaricatoRef = useRef(false); // profilo già in memoria: un errore di rete non copre le liste
  const [offline, setOffline] = useState(()=>typeof navigator!=="undefined" && navigator.onLine===false);
  const richiestaDati = useRef(0);
  const [toast,       setToast]      = useState(null);
  const timerToast = useRef(null);
  useEffect(()=>()=>clearTimeout(timerToast.current), []);
  const [drawer,      setDrawer]     = useState(false);
  const [informativaMenu, setInformativaMenu] = useState(false);
  const [showInstall,       setShowInstall]      = useState(()=>!localStorage.getItem("din_onboarding_done"));
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [pendingBocciato,   setPendingBocciato]  = useState(null); // studentId in attesa di scelta stato
  const [requestsRefreshKey, setRequestsRefreshKey] = useState(0);
  // Chiude moduli e schede aperti: al cambio di utente non restano dati dell'utente di prima (revisore 1.03.05-b, n.2).
  const chiudiSchermate = () => {
    setEditStudent(null); setEditExam(null); setEditGuide(null); setGuidePreset(null);
    setStudentOpen(false); setExamOpen(false); setExamPreset(null); setGuideOpen(false);
    setDetailId(null); setPendingBocciato(null);
  };

  const [inviteEmail] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get("invite_email");
    return raw ? decodeURIComponent(raw) : null;
  });
  const [inviteNome] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get("invite_nome") || "";
  });
  const [inviteCognome] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get("invite_cognome") || "";
  });

  // ─── Sessione Supabase ───
  useEffect(()=>{
    supabase.auth.getSession().then(({data:{session}})=>{
      setSession(session ?? null);
    });
    const {data:{subscription}} = supabase.auth.onAuthStateChange((event,session)=>{
      if(event === "PASSWORD_RECOVERY") setShowResetPassword(true);
      setSession(session ?? null);
      if(!session){
        richiestaDati.current++; richiestaIstruttore.current++; rileggere.current = false; // una lettura dell'utente di prima si scarta
        setErroreCaricamento(false); setErroreIstruttore(false);
        setInstructor(null);
        setStudents([]); setExams([]); setGuides([]); setDatiCaricati(false); datiCaricatiRef.current = false; istruttoreCaricatoRef.current = false;
        chiudiSchermate();
      }
    });
    return ()=>subscription.unsubscribe();
  },[]);

  // ─── Logout automatico dopo 2h di inattività ───
  const INACTIVITY_LIMIT = 2 * 60 * 60 * 1000; // 2 ore in ms
  const inactivityTimer = useRef(null);

  const resetInactivityTimer = () => {
    if(inactivityTimer.current) clearTimeout(inactivityTimer.current);
    inactivityTimer.current = setTimeout(async ()=>{
      await supabase.auth.signOut();
    }, INACTIVITY_LIMIT);
  };

  useEffect(()=>{
    if(!session) return;
    const events = ["mousemove","mousedown","keydown","touchstart","scroll","click"];
    events.forEach(e=>window.addEventListener(e, resetInactivityTimer, {passive:true}));
    resetInactivityTimer(); // avvia al login
    return ()=>{
      events.forEach(e=>window.removeEventListener(e, resetInactivityTimer));
      if(inactivityTimer.current) clearTimeout(inactivityTimer.current);
    };
  },[session]);

  // ─── Carica profilo e dati quando session cambia ───
  // Dipende dall'id dell'utente, non dall'oggetto session: il rinnovo del token non ricarica tutto (REV-006).
  const uidSessione = session?.user?.id;
  useEffect(()=>{
    if(!uidSessione) return;
    // Utente nuovo (anche senza SIGNED_OUT, es. un altro tab): niente dati dell'utente di prima (revisore 1.03.05, n.2).
    setInstructor(null); setStudents([]); setExams([]); setGuides([]); chiudiSchermate();
    setDatiCaricati(false); datiCaricatiRef.current = false; istruttoreCaricatoRef.current = false;
    setErroreCaricamento(false); setErroreIstruttore(false);
    loadInstructor();
    loadData();
  },[uidSessione]);

  // Rete: avviso quando manca; al ritorno ricarica i dati (P16-17).
  useEffect(()=>{
    const via   = () => setOffline(true);
    const torna = () => { setOffline(false); if(uidSessione){ loadInstructor(); loadData(); } };
    window.addEventListener("offline", via);
    window.addEventListener("online", torna);
    return ()=>{ window.removeEventListener("offline", via); window.removeEventListener("online", torna); };
  },[uidSessione]);

  // se detailId punta a un allievo eliminato, torna alla lista (solo dopo il caricamento iniziale)
  useEffect(()=>{
    if(detailId && students.length > 0 && !students.find(s=>s.id===detailId)){
      setDetailId(null);
    }
  },[detailId, students]);

  // Errori gestiti senza bloccare il login (3.5): un invito non riuscito resta «pending» e si riprova al prossimo accesso.
  const invitiInCorso = useRef(false);
  const linkPendingInvites = async (instructorId, email) => {
    if(invitiInCorso.current) return; // mai due giri insieme: niente richieste doppie
    invitiInCorso.current = true;
    try {
      const { data: invites, error } = await supabase
        .from("instructor_invites")
        .select("*")
        .eq("status", "pending")
        .ilike("email", email);
      if(error){ console.error("linkPendingInvites:", error); return; }
      if(!invites || invites.length===0) return;
      for(const inv of invites){
        const { data: existing, error: eEs } = await supabase
          .from("connection_requests")
          .select("id")
          .eq("school_id", inv.school_id)
          .eq("instructor_id", instructorId)
          .maybeSingle();
        if(eEs){ console.error("linkPendingInvites:", eEs); continue; }
        if(!existing){
          const { error: eIns } = await supabase.from("connection_requests").insert({
            school_id: inv.school_id,
            instructor_id: instructorId,
            status: "pending",
          });
          if(eIns){ console.error("linkPendingInvites:", eIns); continue; }
        }
        const { error: eUpd } = await supabase.from("instructor_invites")
          .update({status:"accepted"})
          .eq("id", inv.id);
        if(eUpd) console.error("linkPendingInvites:", eUpd);
      }
      setRequestsRefreshKey(k => k + 1);
    } catch(e) { console.error("linkPendingInvites:", e); }
    finally { invitiInCorso.current = false; }
  };

  const loadInstructor = async () => {
    const n = ++richiestaIstruttore.current;
    const {data:{user}, error: errUtente} = await supabase.auth.getUser();
    if(n !== richiestaIstruttore.current) return;
    if(!user){
      // Sessione scaduta: logout pulito. Errore di rete: si resta dentro e si offre «Riprova».
      const scaduta = !errUtente || errUtente.name==="AuthSessionMissingError" || errUtente.status===401 || errUtente.status===403;
      if(scaduta){ showToast("Sessione scaduta: accedi di nuovo", T.red); await supabase.auth.signOut(); return; }
      console.error("loadInstructor:", errUtente);
      if(istruttoreCaricatoRef.current) return; // rete instabile, profilo buono in memoria (revisore 1.03.05, n.1)
      setErroreIstruttore(true);
      return;
    }
    const {data, error} = await supabase.from("instructors").select("*").eq("id", user.id).single();
    if(n !== richiestaIstruttore.current) return;
    if(error && error.code !== "PGRST116"){ console.error("loadInstructor:", error); if(!istruttoreCaricatoRef.current) setErroreIstruttore(true); return; }
    setErroreIstruttore(false);
    if(!data) return;
    const meta = user?.user_metadata || {};
    const updates = {};
    if(!data.citta    && meta.citta)    updates.citta    = meta.citta;
    if(!data.nome     && meta.nome)     updates.nome     = meta.nome;
    if(!data.cognome  && meta.cognome)  updates.cognome  = meta.cognome;
    if(!data.dal      && meta.dal)      updates.dal      = meta.dal;
    let finalInstructor = data;
    if(Object.keys(updates).length > 0){
      const {data: updated} = await supabase.from("instructors").update(updates).eq("id", data.id).select().single();
      if(n !== richiestaIstruttore.current) return;
      finalInstructor = updated || data;
    }
    setInstructor(finalInstructor); istruttoreCaricatoRef.current = true;
    linkPendingInvites(finalInstructor.id, user.email);
  };

  // R6: una lettura che si sovrappone a una scrittura si scarta e si rifà quando le scritture sono finite,
  // così né la scrittura né la lettura si perdono.
  const scrittureInCorso = useRef(0);
  const giroScritture = useRef(0);
  const rileggere = useRef(false);
  const scrittura = fn => async (...arg) => {
    scrittureInCorso.current++; giroScritture.current++;
    try { return await fn(...arg); }
    finally {
      scrittureInCorso.current--; giroScritture.current++;
      if(scrittureInCorso.current===0 && rileggere.current){ rileggere.current = false; loadData({dopoScrittura:true}); }
    }
  };
  // dopoScrittura: rilettura dopo un salvataggio già confermato; se fallisce non si mostra un toast rosso
  // sopra quello verde, che farebbe ripetere il salvataggio (revisore 1.03.05, n.3).
  const loadData = async ({dopoScrittura=false} = {}) => {
    const n = ++richiestaDati.current;
    const giro = giroScritture.current;
    const [s, e, g] = await Promise.all([
      fetchAll("students", "created_at"),
      fetchAll("exams", "data"),
      fetchAll("guides", "data"),
    ]);
    if(n !== richiestaDati.current) return; // c'è una lettura più nuova: vale quella
    if(giro !== giroScritture.current || scrittureInCorso.current > 0){
      // Una scrittura si è sovrapposta (R6): questa lettura si scarta e si rifà a scritture finite.
      if(scrittureInCorso.current > 0) rileggere.current = true;
      else loadData({dopoScrittura});
      return;
    }
    if(s.error || e.error || g.error){
      console.error("loadData:", s.error || e.error || g.error);
      // Dati buoni già in memoria (es. ricarica su «online» con la rete instabile): restano visibili (revisore 1.03.04, n.9).
      if(datiCaricatiRef.current){ if(!dopoScrittura) showToast("Aggiornamento non riuscito: controlla la connessione.", T.red); return; }
      setErroreCaricamento(true);
      return;
    }
    setErroreCaricamento(false);
    setDatiCaricati(true); datiCaricatiRef.current = true;
    if(s.data) setStudents(s.data.map(r=>({...r, id: r.id})));
    if(e.data) setExams(e.data.map(r=>({...r, id: r.id, sid: r.student_id})));
    if(g.data) setGuides(g.data.map(r=>({...r, id: r.id, sid: r.student_id})));
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
  };

  // Un timer solo: un toast nuovo cancella quello del toast prima (REV-015).
  const showToast = (msg,color=T.green) => {
    setToast({msg,color});
    clearTimeout(timerToast.current);
    timerToast.current = setTimeout(()=>setToast(null),2800);
  };

  // Stato dell'allievo: scrittura con lettura di ritorno e un secondo tentativo (giro 1.03).
  const MSG_STATO = "lo stato dell'allievo non è aggiornato. Controlla la rete; se resta sbagliato scrivi a info@dinitalia.it";
  const aggiornaStatoAllievo = async (id, stato) => {
    for(let i=0; i<2; i++){
      const {data, error} = await supabase.from("students").update({stato}).eq("id", id).select().single();
      if(!error && data){ setStudents(p=>p.map(s=>s.id===data.id?{...s,stato:data.stato}:s)); return true; }
    }
    return false;
  };

  const _handleSaveExam = async (exam, newSt) => {
    if(saving.current) return;
    saving.current = true;
    const uid = session.user.id;
    let studentId = exam.sid;
    if(newSt){
      // Ramo non usato oggi: NewExam chiama sempre onSave(exam, null). Solo il controllo di error (giro 1.03).
      const {data: st, error: stErr} = await supabase.from("students")
        .insert({...newSt, instructor_id: uid, stato: "Prenotato"})
        .select().single();
      if(stErr || !st){
        saving.current = false;
        showToast("Errore nel salvataggio — riprova", T.red);
        return;
      }
      setStudents(p=>[...p,{...st,id:st.id}]); studentId = st.id;
    }
    const {data, error} = await supabase.from("exams")
      .insert({
        instructor_id: uid, student_id: studentId,
        data: exam.data, ora: exam.ora, sede: exam.sede,
        esito: exam.esito, motivo: exam.motivo,
        dettaglio: exam.dettaglio, note: exam.note,
      }).select().single();
    if(error || !data){
      const {data: fresh} = await fetchAll("exams", "data");
      if(fresh) setExams(fresh.map(r=>({...r,sid:r.student_id})));
      saving.current = false;
      showToast("Errore nel salvataggio — riprova", T.red);
      return;
    }
    setExams(p=>[...p,{...data, id:data.id, sid:data.student_id}]);
    // Lo stato dell'allievo cambia solo dopo l'esame salvato, e solo secondo l'esito (REV-001).
    let statoOk = true;
    const nuovoStato = statoDopoEsito(exam.esito);
    if(nuovoStato){
      statoOk = await aggiornaStatoAllievo(studentId, nuovoStato);
    } else if(exam.esito==="Bocciato"){
      setPendingBocciato(studentId);
    }
    saving.current = false;
    setExamOpen(false); setExamPreset(null);
    if(!detailId) setActive("exams"); // dalla scheda allievo si torna alla scheda, come per le guide (revisore 1.03.05-c, n.1)
    if(statoOk) showToast("Esame salvato ✓");
    else showToast("Esame salvato, ma "+MSG_STATO, T.red);
  };

  const saving = useRef(false);

  const _handleSaveStudent = async (student) => {
    if(saving.current) return;
    saving.current = true;
    // Niente id dal telefono: lo dà il database (students.id ha nextval, query di Mattia del 18/12/2026; REV-016).
    const {id: _idTelefono, ...campi} = student;
    const {data, error} = await supabase.from("students")
      .insert({...campi, instructor_id: session.user.id, foglio_rosa_scadenza: campi.foglio_rosa_scadenza || null})
      .select().single();
    saving.current = false;
    if(error || !data){
      const {data: fresh} = await fetchAll("students", "created_at");
      if(fresh) setStudents(fresh);
      showToast("Errore nel salvataggio — riprova", T.red);
      return;
    }
    setStudents(p=>[...p, {...data, id:data.id}]);
    setStudentOpen(false);
    setActive("students");
    showToast("Allievo aggiunto ✓");
  };

  const _handleUpdateStudent = async (student) => {
    if(saving.current) return;
    saving.current = true;
    const {data, error} = await supabase.from("students")
      .update({
        nome: student.nome, cognome: student.cognome, dob: student.dob,
        tel: student.tel, patente: student.patente,
        foglio_rosa_scadenza: student.foglio_rosa_scadenza || null,
        note: student.note,
      })
      .eq("id", student.id).select().single();
    saving.current = false;
    if(error || !data){
      const {data: fresh} = await fetchAll("students", "created_at");
      if(fresh) setStudents(fresh);
      showToast("Errore nel salvataggio — riprova", T.red);
      return;
    }
    setStudents(p=>p.map(s=>s.id===data.id?{...data,id:data.id}:s));
    setEditStudent(null);
    showToast("Modifiche salvate ✓");
  };

  const _handleUpdateExam = async (exam) => {
    if(saving.current) return;
    saving.current = true;
    const {data, error} = await supabase.from("exams")
      .update({esito: exam.esito, motivo: exam.motivo, dettaglio: exam.dettaglio, note: exam.note})
      .eq("id", exam.id).select().single();
    if(error || !data){ saving.current = false; showToast("Errore nel salvataggio — riprova", T.red); return; }
    setExams(p=>p.map(e=>e.id===exam.id?{...data,id:data.id,sid:data.student_id}:e));
    // Stessa regola di handleSaveExam; Interrotto → "In corso" (REV-004, lotto 3.3).
    let statoOk = true;
    const nuovoStato = statoDopoEsito(exam.esito);
    if(nuovoStato){
      statoOk = await aggiornaStatoAllievo(exam.sid, nuovoStato);
    } else if(exam.esito==="Bocciato"){
      setPendingBocciato(exam.sid);
    }
    saving.current = false;
    setEditExam(null);
    setActive("exams");
    if(statoOk) showToast("Esito registrato ✓");
    else showToast("Esito registrato, ma "+MSG_STATO, T.red);
  };

  const statoInCorso = useRef(false);
  const _handleSetStato = async (studentId, stato) => {
    if(statoInCorso.current) return; // doppio tocco nella finestra Bocciato
    statoInCorso.current = true;
    const ok = await aggiornaStatoAllievo(studentId, stato);
    statoInCorso.current = false;
    // Se fallisce, la finestra "Bocciato" resta aperta: si riprova o si sceglie "Decidi dopo" (lotto 3.1, R10).
    if(!ok){ showToast("Stato non aggiornato — controlla la rete e riprova", T.red); return; }
    setPendingBocciato(null);
  };

  const _handleDeleteStudent = async (student) => {
    if(!window.confirm(`Eliminare ${student.nome} ${student.cognome}? Tutti i suoi dati verranno cancellati.`)) return;
    const {error} = await supabase.from("students").delete().eq("id", student.id);
    if(error){ showToast("Errore nell'eliminazione — riprova", T.red); return; }
    setStudents(p=>p.filter(s=>s.id!==student.id));
    setGuides(p=>p.filter(g=>g.sid!==student.id));
    setExams(p=>p.filter(e=>e.sid!==student.id));
    setStudentOpen(false);
    setEditStudent(null);
    setActive("students");
    showToast("Allievo eliminato", T.orange);
  };

  const _handleDeleteExam = async (exam) => {
    const {data: tolti, error} = await supabase.from("exams").delete().eq("id", exam.id).select();
    if(error || !tolti || tolti.length!==1){ showToast("Errore nell'eliminazione — riprova", T.red); return; }
    setExams(p=>p.filter(e=>e.id!==exam.id));
    // L'allievo non resta "Prenotato" senza esami in programma (REV-004).
    let statoOk = true;
    const allievo = students.find(s=>s.id===exam.sid);
    if(allievo){
      const restanti = exams.filter(e=>e.id!==exam.id && e.sid===exam.sid);
      const nuovoStato = statoDopoCancellazione(restanti, allievo.stato);
      if(nuovoStato!==allievo.stato){
        statoOk = await aggiornaStatoAllievo(allievo.id, nuovoStato);
      }
    }
    setEditExam(null);
    setActive("exams");
    if(statoOk) showToast("Esame eliminato", T.orange);
    else showToast("Esame eliminato, ma "+MSG_STATO, T.red);
  };

  const _handleDeleteGuide = async (guide) => {
    if(!window.confirm("Eliminare questa guida?")) return;
    const {error} = await supabase.from("guides").delete().eq("id", guide.id);
    if(error){ showToast("Errore nell'eliminazione — riprova", T.red); return; }
    setGuides(p=>p.filter(g=>g.id!==guide.id));
    closeGuide();
    setActive("guides");
    showToast("Guida eliminata", T.orange);
  };

  const _handleSaveGuide = async (guide) => {
    if(saving.current) return;
    saving.current = true;
    const uid = session.user.id;
    const isEdit = !!editGuide;
    const todayISO = oggiLocale();
    const safeStatus = guide.data > todayISO ? "in_programma" : guide.status;
    const payload = {
      instructor_id: uid,
      student_id: guide.sid,
      num: guide.num,
      data: guide.data,
      ora: guide.ora,
      luogo: guide.luogo,
      checks: guide.checks,
      nota: guide.nota,
      status: safeStatus,
    };
    if(isEdit){
      const {data, error} = await supabase.from("guides")
        .update(payload).eq("id", guide.id).select().single();
      if(error || !data){
        showToast("Errore nel salvataggio — riprova", T.red);
        saving.current = false;
        return;
      }
      // ricarica tutte le guide per garantire sincronizzazione status
      const {data: fresh} = await fetchAll("guides", "data");
      if(fresh) setGuides(fresh.map(r=>({...r,id:r.id,sid:r.student_id})));
      else setGuides(p=>p.map(g=>g.id===guide.id?{...data,id:data.id,sid:data.student_id}:g));
      setEditGuide(null);
    } else {
      const {data, error} = await supabase.from("guides")
        .insert(payload).select().single();
      if(error || !data){
        const {data: fresh} = await fetchAll("guides", "data");
        if(fresh) setGuides(fresh.map(r=>({...r,sid:r.student_id})));
        saving.current = false;
        showToast("Errore nel salvataggio — riprova", T.red);
        return;
      }
      setGuides(p=>[...p,{...data,id:data.id,sid:data.student_id}]);
    }
    saving.current = false;
    setGuideOpen(false);
    setGuidePreset(null);
    if(!detailId) setActive("guides");
    showToast(isEdit?"Guida aggiornata ✓":"Guida registrata ✓");
  };

  const openNewExam = (presetId=null) => { setExamPreset(presetId); setExamOpen(true); };
  const openNewGuide = (presetId=null) => {
    setGuidePreset(presetId);
    setEditGuide(null);
    setGuideOpen(true);
    setExamOpen(false);
    setStudentOpen(false);
  };

  const openEditGuide = (guide) => {
    setEditGuide(guide);
    setGuidePreset(null);
    setGuideOpen(true);
  };

  const closeGuide = () => {
    setGuideOpen(false);
    setGuidePreset(null);
    setEditGuide(null);
  };

  const handleSaveExam      = scrittura(_handleSaveExam);
  const handleSaveStudent   = scrittura(_handleSaveStudent);
  const handleUpdateStudent = scrittura(_handleUpdateStudent);
  const handleUpdateExam    = scrittura(_handleUpdateExam);
  const handleSetStato      = scrittura(_handleSetStato);
  const handleDeleteStudent = scrittura(_handleDeleteStudent);
  const handleDeleteExam    = scrittura(_handleDeleteExam);
  const handleDeleteGuide   = scrittura(_handleDeleteGuide);
  const handleSaveGuide     = scrittura(_handleSaveGuide);

  const handleNav = id => {
    closeGuide();
    setDetailId(null);
    setEditStudent(null);
    setEditExam(null); // da "Inserisci esito" la navigazione funziona (REV-003)
    setExamOpen(false);
    setStudentOpen(false);
    setActive(id);
  };

  const navActive = active;

  const renderScreen = () => {
    if(editStudent) return <NewStudent editStudent={editStudent} onSave={handleUpdateStudent} onBack={()=>setEditStudent(null)} onDelete={handleDeleteStudent}/>;
    if(editExam)    return <EditExam exam={editExam} students={students} onSave={handleUpdateExam} onBack={()=>setEditExam(null)} onDelete={handleDeleteExam}/>;
    if(guideOpen)   return <NewGuide students={students} guides={guides} onSave={handleSaveGuide} onBack={closeGuide} presetStudentId={guidePreset} editGuide={editGuide} onDelete={handleDeleteGuide}/>;
    if(examOpen)    return <NewExam students={students} guides={guides} exams={exams} onSave={handleSaveExam} onBack={()=>{ setExamOpen(false); setExamPreset(null); }} presetStudentId={examPreset}/>;
    if(studentOpen) return <NewStudent onSave={handleSaveStudent} onBack={()=>setStudentOpen(false)}/>;
    if(detailId){
      const st = students.find(s=>s.id===detailId);
      if(st) return <StudentDetail student={st} guides={guides} exams={exams} onBack={()=>setDetailId(null)} onNewGuide={openNewGuide} onNewExam={openNewExam} onEdit={setEditStudent} onSetInterrotto={()=>handleSetStato(st.id,"Interrotto")}/>;
    }
    switch(active){
      case "dashboard": return <Dashboard students={students} exams={exams} guides={guides} onNewGuide={()=>openNewGuide(null)} onNewExam={()=>openNewExam(null)} onNewStudent={()=>setStudentOpen(true)} instructor={instructor} onOpenStudent={setDetailId} onEditGuide={openEditGuide} requestsRefreshKey={requestsRefreshKey}/>;
      case "students":  return <StudentsList students={students} setStudents={setStudents} onNewStudent={()=>setStudentOpen(true)} onOpenStudent={setDetailId}/>;
      case "exams":     return <ExamsList students={students} exams={exams} onNewExam={()=>openNewExam(null)} onEditExam={setEditExam}/>;
      case "guides":    return <GuidesList students={students} guides={guides} onNewGuide={openNewGuide} onEditGuide={openEditGuide}/>;
      case "calendar":  return <Calendar students={students} guides={guides} exams={exams} onBack={()=>setActive("dashboard")} onNewGuide={openNewGuide} onNewExam={()=>openNewExam(null)} uid={session?.user?.id}/>;
      case "stats":     return <Statistics students={students} exams={exams} guides={guides}/>;
      case "more":      return <More setActive={setActive}/>;
      case "certs":     return <Certifications guides={guides} instructor={instructor} onBack={()=>setActive("more")}/>;
      case "profile":   return <Profile students={students} exams={exams} guides={guides} instructor={instructor} onBack={()=>setActive("more")} onUpdateInstructor={data=>setInstructor(data)}/>;
      case "legal":     return <LegalProtection onBack={()=>setActive("dashboard")}/>;
      case "export":    return <ExportData students={students} exams={exams} guides={guides} instructor={instructor} onBack={()=>setActive("more")}/>;
      case "install":   return <OnboardingInstall onBack={()=>setActive("more")}/>;
      case "guide":     return <UserGuide onBack={()=>setActive("more")}/>;
      case "contact":   return <Contattaci email={session?.user?.email} onBack={()=>setActive("dashboard")} showToast={showToast}/>;
      default:          return <Dashboard students={students} exams={exams} guides={guides} onNewGuide={()=>openNewGuide(null)} onNewExam={()=>openNewExam(null)} onNewStudent={()=>setStudentOpen(true)} instructor={instructor} onOpenStudent={setDetailId} onEditGuide={openEditGuide} requestsRefreshKey={requestsRefreshKey}/>;
    }
  };

  return (
    <>
      <Analytics />
      <style>{G}</style>
      {/* Loading iniziale */}
      {session === undefined && (
        <div style={{height:"100vh",background:T.bg,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:16}}>
          <DINLogo size={46} tagline/>
          <div style={{fontSize:13,color:T.sec,marginTop:16}}>Caricamento...</div>
        </div>
      )}
      {/* Non autenticato */}
      {session === null && (
        <div className="auth-scroll" style={{background:T.bg}}>
          <AuthScreen inviteEmail={inviteEmail} inviteNome={inviteNome} inviteCognome={inviteCognome}/>
          {toast&&<Toast msg={toast.msg} color={toast.color}/>}
        </div>
      )}
      {/* Reset password da link email */}
      {session && showResetPassword && (
        <div className="auth-scroll" style={{background:T.bg}}>
          <ResetPassword
            onDone={()=>setShowResetPassword(false)}
            showToast={(msg)=>showToast(msg)}
          />
          {toast&&<Toast msg={toast.msg} color={toast.color}/>}
        </div>
      )}
      {/* Autenticato — prima volta: schermata installazione */}
      {session && !showResetPassword && showInstall && (
        <div style={{maxWidth:430,margin:"0 auto",height:"100vh",background:T.bg,display:"flex",flexDirection:"column",overflow:"hidden"}}>
          <div style={{flex:1,overflowY:"auto",WebkitOverflowScrolling:"touch"}}>
            <OnboardingInstall firstTime onDone={()=>{localStorage.setItem("din_onboarding_done","1");setShowInstall(false);}}/>
          </div>
          {toast&&<Toast msg={toast.msg} color={toast.color}/>}
        </div>
      )}
      {/* Autenticato — app normale */}
      {session && !showResetPassword && !showInstall && (
        <div style={{maxWidth:430,margin:"0 auto",height:"100vh",background:T.bg,position:"relative",display:"flex",flexDirection:"column"}}>
          <Header onMenu={()=>setDrawer(true)} initials={initials(instructor?.nome||"", instructor?.cognome||"")}/>
          {offline && (
            <div role="status" style={{margin:"8px 16px 0",padding:"10px 14px",borderRadius:12,background:`${T.orange}18`,border:`1px solid ${T.orange}50`,color:T.pri,fontSize:13,fontWeight:700,flexShrink:0}}>
              Sei offline: i dati potrebbero non essere aggiornati
            </div>
          )}
          <AvvisoInformativa key={session.user.id} uid={session.user.id}/>
          <AvvisoBanner/>
          <div id="contenuto-app" tabIndex={-1} style={{flex:1,minHeight:0,overflowY:"auto",overflowX:"hidden",WebkitOverflowScrolling:"touch",outline:"none"}}>
            {active==="dashboard" && !erroreVisibile && !editStudent && !editExam && !guideOpen && !examOpen && !studentOpen && !detailId && (
              <SchedaQuestionario key={session.user.id} uid={session.user.id} creatoIl={session.user.created_at} showToast={showToast}/>
            )}
            {erroreVisibile && !SCHERMATE_SENZA_DATI.includes(active) && !editStudent && !editExam && !guideOpen && !examOpen && !studentOpen
              ? <ErroreCaricamento onRiprova={()=>{ setErroreCaricamento(false); setErroreIstruttore(false); loadInstructor(); loadData(); }}/>
              : !datiCaricati && !SCHERMATE_SENZA_DATI.includes(active) && !editStudent && !editExam && !guideOpen && !examOpen && !studentOpen
                ? <Caricamento/>
                : renderScreen()}
          </div>
          <BottomNav active={navActive} onNav={handleNav}/>
          {toast&&<Toast msg={toast.msg} color={toast.color}/>}
          <DrawerMenu open={drawer} onClose={()=>setDrawer(false)} setActive={id=>{handleNav(id);}} onLogout={handleLogout} onInformativa={()=>setInformativaMenu(true)}/>
          {/* Dopo DrawerMenu: il menu rimette il focus sul suo pulsante, poi l'informativa lo prende e alla chiusura lo restituisce lì. */}
          {informativaMenu && <InformativaPrivacy onClose={()=>setInformativaMenu(false)}/>}
          {/* Modal bocciato — scelta stato allievo */}
          {pendingBocciato && (
            <div style={{
              position:"absolute",inset:0,background:"rgba(0,0,0,.7)",
              display:"flex",alignItems:"center",justifyContent:"center",
              zIndex:999,padding:"0 24px",
            }}>
              <div style={{background:T.card,borderRadius:20,border:`1px solid ${T.border}`,padding:"28px 24px",width:"100%",maxWidth:380}}>
                <div style={{fontSize:28,textAlign:"center",marginBottom:12}}>📋</div>
                <div style={{fontSize:16,fontWeight:800,color:T.pri,textAlign:"center",marginBottom:8}}>Esame non superato</div>
                <div style={{fontSize:13,color:T.sec,textAlign:"center",lineHeight:1.6,marginBottom:24}}>
                  L'allievo ha sostenuto l'esame con esito negativo.<br/>Come vuoi aggiornare il suo stato?
                </div>
                <div style={{display:"flex",flexDirection:"column",gap:10}}>
                  <button onClick={()=>handleSetStato(pendingBocciato,"In corso")} style={{
                    padding:16,borderRadius:14,border:`1px solid ${T.blue}`,
                    background:`${T.blue}20`,color:T.blueL,
                    fontSize:14,fontWeight:800,cursor:"pointer",
                  }}>Rimetti In corso — continua a studiare</button>
                  <button onClick={()=>handleSetStato(pendingBocciato,"Interrotto")} style={{
                    padding:16,borderRadius:14,border:`1px solid ${T.border}`,
                    background:"none",color:T.sec,
                    fontSize:14,fontWeight:700,cursor:"pointer",
                  }}>Segna come Interrotto — ha abbandonato</button>
                  <button onClick={()=>{ setPendingBocciato(null); showToast("Stato dell'allievo non cambiato", T.orange); }} style={{
                    padding:12,borderRadius:14,border:"none",
                    background:"none",color:T.sec,
                    fontSize:13,fontWeight:600,cursor:"pointer",
                  }}>Decidi dopo — lascia lo stato com'è</button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}
