import { useState, useEffect, useRef } from "react";

/* ─── GLOBAL STYLES ─────────────────────────────────────────────────────────── */
const G = `
@import url('https://fonts.googleapis.com/css2?family=Barlow:ital,wght@0,400;0,500;0,600;0,700;0,800;0,900;1,800&family=Barlow+Condensed:wght@600;700;800&family=DM+Sans:wght@400;500;600&display=swap');
*{box-sizing:border-box;margin:0;padding:0;-webkit-tap-highlight-color:transparent}
html,body{background:#0A0E1A;font-family:'DM Sans',sans-serif;color:#F0F4FF;height:100%;overscroll-behavior:none}
#root{height:100%}
::-webkit-scrollbar{width:0}
input,select,textarea,button{font-family:'DM Sans',sans-serif}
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

/* ─── SEED DATA ──────────────────────────────────────────────────────────────── */
const STUDENTS = [
  {id:1,nome:"Giulia",  cognome:"Rossi",   dob:"2002-05-12",tel:"333 1234567",patente:"B (Auto)",stato:"In corso",  note:"Sta migliorando nella gestione delle precedenze."},
  {id:2,nome:"Marco",   cognome:"Bianchi", dob:"2001-08-03",tel:"347 9876543",patente:"B (Auto)",stato:"Promosso",  note:"Ottima padronanza del mezzo."},
  {id:3,nome:"Luca",    cognome:"Verdi",   dob:"2003-11-22",tel:"320 1122334",patente:"B (Auto)",stato:"Bocciato",  note:"Difficoltà nelle rotatorie."},
  {id:4,nome:"Sara",    cognome:"Neri",    dob:"2002-02-15",tel:"335 5544332",patente:"B (Auto)",stato:"In corso",  note:""},
  {id:5,nome:"Alessandro",cognome:"Ferrari",dob:"2000-07-10",tel:"348 7766554",patente:"A (Moto)",stato:"Promosso", note:""},
  {id:6,nome:"Martina", cognome:"Conti",   dob:"2003-09-30",tel:"331 9988776",patente:"B (Auto)",stato:"Prenotato", note:""},
  {id:7,nome:"Simone",  cognome:"Romano",  dob:"2001-12-05",tel:"349 2233445",patente:"B (Auto)",stato:"In corso",  note:""},
];

const EXAMS = [
  {id:1,sid:1,data:"2024-05-20",ora:"09:30",sede:"Milano",esaminatore:"Marco Bianchi",esito:"Promosso",  motivo:"",                       dettaglio:"",note:"Esame impeccabile"},
  {id:2,sid:2,data:"2024-05-20",ora:"10:00",sede:"Milano",esaminatore:"Marco Bianchi",esito:"Bocciato",  motivo:"Precedenza non rispettata",dettaglio:"Non ha dato precedenza all'incrocio con segnale di stop.",note:"Prova nel complesso buona, da lavorare sulla calma."},
  {id:3,sid:5,data:"2024-05-18",ora:"09:00",sede:"Sesto S.G.",esaminatore:"Ing. Carpi",esito:"Promosso",motivo:"",dettaglio:"",note:""},
  {id:4,sid:6,data:"2024-05-18",ora:"11:30",sede:"Monza",esaminatore:"Dr. Lumi",      esito:"Interrotto",motivo:"",dettaglio:"Malore allievo",note:""},
  {id:5,sid:3,data:"2024-04-10",ora:"08:30",sede:"Milano",esaminatore:"Marco Bianchi",esito:"Bocciato",  motivo:"Rotatorie",               dettaglio:"",note:""},
  {id:6,sid:4,data:"2024-03-22",ora:"10:00",sede:"Milano",esaminatore:"Ing. Carpi",   esito:"Promosso",  motivo:"",dettaglio:"",note:""},
  // bulk for realistic stats
  ...[...Array(314)].map((_,i)=>({id:100+i,sid:(i%7)+1,data:`2023-0${(i%9)+1}-${String((i%28)+1).padStart(2,"0")}`,ora:"09:00",sede:i%2===0?"Milano":"Sesto S.G.",esaminatore:"Marco Bianchi",esito:i%5===0?"Bocciato":i%8===0?"Interrotto":"Promosso",motivo:i%5===0?["Precedenza","Rotatorie","Specchi","Parcheggi","Velocità","Altro"][i%6]:"",dettaglio:"",note:""})),
];

const SEDI    = ["Milano","Sesto S.G.","Monza","Lodi","Bergamo","Como"];
const MOTIVI  = ["Precedenza non rispettata","Rotatorie","Specchi non controllati","Parcheggio","Velocità eccessiva","Segnaletica ignorata","Altro"];
const PATENTI = ["B (Auto)","B (Manuale)","A (Moto)","A1","A2","AM","C","D","BE"];
const STATI   = ["In corso","Prenotato","Promosso","Bocciato","Interrotto"];

/* ─── UTILS ──────────────────────────────────────────────────────────────────── */
const fmtDate = d => { if(!d)return"—"; const[y,m,g]=d.split("-"); return`${g}/${m}/${y}`; };
const initials = (n,c) => (n[0]+c[0]).toUpperCase();
const AVATAR_COLORS = ["#1D6EF5","#7C3AED","#DB2777","#059669","#D97706","#0284C7","#9333EA"];
const avatarCol = id => AVATAR_COLORS[id % AVATAR_COLORS.length];

const statoCfg = {
  "Promosso":  {bg:"rgba(16,185,129,.15)",  c:T.green,  dot:"#10B981"},
  "Bocciato":  {bg:"rgba(239,68,68,.15)",   c:T.red,    dot:"#EF4444"},
  "In corso":  {bg:"rgba(29,110,245,.15)",  c:T.blueL,  dot:"#4B8EF8"},
  "Prenotato": {bg:"rgba(245,158,11,.12)",  c:T.orange, dot:"#F59E0B"},
  "Interrotto":{bg:"rgba(245,158,11,.12)",  c:T.orange, dot:"#F59E0B"},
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
  verify:  <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="8" fill="#1D6EF5"/><path d="M4.5 8l2.5 2.5 4-5" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>,
  lock:    <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><rect x="3" y="8" width="10" height="7" rx="1.5"/><path d="M5 8V6a3 3 0 0 1 6 0v2"/></svg>,
  cal:     <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><rect x="2" y="3" width="11" height="11" rx="1.5"/><line x1="2" y1="7" x2="13" y2="7"/><line x1="5" y1="1" x2="5" y2="4"/><line x1="10" y1="1" x2="10" y2="4"/></svg>,
  clock:   <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><circle cx="7.5" cy="7.5" r="5.5"/><polyline points="7.5,4.5 7.5,7.5 9.5,9"/></svg>,
  pin:     <svg width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M6.5 1a4 4 0 0 1 4 4c0 3-4 7-4 7S2.5 8 2.5 5a4 4 0 0 1 4-4z"/><circle cx="6.5" cy="5" r="1.2"/></svg>,
};

/* ─── DIN LOGO ───────────────────────────────────────────────────────────────── */
const DINLogo = ({ size=28 }) => (
  <div style={{display:"flex",alignItems:"center",gap:2}}>
    <svg width={size*2.6} height={size} viewBox="0 0 78 30" fill="none">
      {/* D */}
      <path d="M2 4h8c6 0 10 4 10 11S16 26 10 26H2V4z" stroke="#F0F4FF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
      {/* I with blue slash */}
      <line x1="33" y1="4" x2="33" y2="26" stroke="#F0F4FF" strokeWidth="3" strokeLinecap="round"/>
      <line x1="30" y1="26" x2="36" y2="4" stroke={T.blue} strokeWidth="2.5" strokeLinecap="round"/>
      {/* N */}
      <line x1="42" y1="26" x2="42" y2="4" stroke="#F0F4FF" strokeWidth="3" strokeLinecap="round"/>
      <line x1="42" y1="4" x2="56" y2="26" stroke="#F0F4FF" strokeWidth="3" strokeLinecap="round"/>
      <line x1="56" y1="4" x2="56" y2="26" stroke="#F0F4FF" strokeWidth="3" strokeLinecap="round"/>
    </svg>
  </div>
);

/* ─── HEADER ─────────────────────────────────────────────────────────────────── */
const Header = ({ onMenu, notifCount=3 }) => (
  <div style={{
    position:"sticky",top:0,zIndex:50,
    background:"rgba(10,14,26,0.95)",backdropFilter:"blur(16px)",
    borderBottom:`1px solid ${T.border}`,
    padding:"12px 20px",
    display:"flex",alignItems:"center",justifyContent:"space-between",
  }}>
    <button onClick={onMenu} style={{background:"none",border:"none",color:T.sec,cursor:"pointer",padding:4,display:"flex"}}>
      {Ico.menu}
    </button>
    <DINLogo size={22}/>
    <div style={{display:"flex",alignItems:"center",gap:12}}>
      <div style={{position:"relative",cursor:"pointer"}}>
        <span style={{color:T.sec,display:"flex"}}>{Ico.bell}</span>
        {notifCount>0&&<div style={{
          position:"absolute",top:-4,right:-4,
          background:T.blue,color:"#fff",
          fontSize:9,fontWeight:800,
          width:16,height:16,borderRadius:"50%",
          display:"flex",alignItems:"center",justifyContent:"center",
          border:"2px solid #0A0E1A",
        }}>{notifCount}</div>}
      </div>
      <div style={{
        width:34,height:34,borderRadius:"50%",
        background:`linear-gradient(135deg,${T.blue},#7C3AED)`,
        display:"flex",alignItems:"center",justifyContent:"center",
        fontSize:12,fontWeight:800,color:"#fff",cursor:"pointer",
      }}>DF</div>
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
    display:"flex",padding:"10px 0 20px",zIndex:100,
  }}>
    {NAV_ITEMS.map(n=>(
      <button key={n.id} onClick={()=>onNav(n.id)} style={{
        flex:1,background:"none",border:"none",cursor:"pointer",
        display:"flex",flexDirection:"column",alignItems:"center",gap:4,padding:"2px 0",
      }}>
        <span style={{
          color:active===n.id?T.blue:T.sec,
          display:"flex",transition:"color .2s",
        }}>{n.icon}</span>
        <span style={{
          fontSize:10,fontWeight:active===n.id?700:400,
          color:active===n.id?T.blue:T.sec,
          letterSpacing:"0.02em",transition:"color .2s",
        }}>{n.label}</span>
        {active===n.id&&<div style={{
          position:"absolute",bottom:14,
          width:4,height:4,borderRadius:"50%",background:T.blue,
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
    fontSize:15,fontWeight:800,color:T.mid,
    letterSpacing:"0.12em",textTransform:"uppercase",
    textAlign:"center",padding:"14px 0 10px",
  }}>{children}</div>
);

const SectionCard = ({icon,title,children}) => (
  <div style={{
    background:T.card,borderRadius:16,
    border:`1px solid ${T.border}`,
    marginBottom:16,
    position:"relative",
  }}>
    <div style={{
      background:`linear-gradient(90deg,rgba(29,110,245,.2),rgba(29,110,245,.05))`,
      borderBottom:`1px solid ${T.border}`,
      padding:"12px 16px",
      display:"flex",alignItems:"center",gap:10,
      borderRadius:"16px 16px 0 0",
    }}>
      <span style={{color:T.blue,display:"flex"}}>{icon}</span>
      <span style={{fontSize:13,fontWeight:800,color:T.blue,letterSpacing:"0.08em",textTransform:"uppercase"}}>{title}</span>
    </div>
    <div style={{padding:"16px 16px 4px"}}>{children}</div>
  </div>
);

const Field = ({label,children}) => (
  <div style={{marginBottom:16}}>
    <div style={{fontSize:10,color:T.sec,fontWeight:700,letterSpacing:"0.08em",textTransform:"uppercase",marginBottom:7}}>{label}</div>
    {children}
  </div>
);

const TInput = ({value,onChange,type="text",placeholder="",icon}) => (
  <div style={{position:"relative"}}>
    {icon&&<span style={{position:"absolute",left:12,top:"50%",transform:"translateY(-50%)",color:T.sec,display:"flex"}}>{icon}</span>}
    <input type={type} value={value} onChange={onChange} placeholder={placeholder}
      style={{
        width:"100%",background:T.card2,border:`1px solid ${T.border}`,
        borderRadius:10,padding:`11px ${icon?"38px":"14px"} 11px 14px`,
        color:T.pri,fontSize:14,outline:"none",
      }}
      onFocus={e=>{e.target.style.borderColor=T.blue}}
      onBlur={e=>{e.target.style.borderColor=T.border}}
    />
  </div>
);

const TSelect = ({value,onChange,options,placeholder=""}) => (
  <div style={{position:"relative"}}>
    <select value={value} onChange={onChange} style={{
      width:"100%",background:T.card2,border:`1px solid ${T.border}`,
      borderRadius:10,padding:"11px 36px 11px 14px",
      color:value?""+T.pri:T.sec,fontSize:14,outline:"none",appearance:"none",cursor:"pointer",
    }}>
      {placeholder&&<option value="">{placeholder}</option>}
      {options.map(o=><option key={o} value={o}>{o}</option>)}
    </select>
    <span style={{position:"absolute",right:12,top:"50%",transform:"translateY(-50%)",color:T.sec,display:"flex",pointerEvents:"none"}}>{Ico.chevD}</span>
  </div>
);

const TTextarea = ({value,onChange,rows=3,placeholder=""}) => (
  <textarea rows={rows} value={value} onChange={onChange} placeholder={placeholder}
    style={{
      width:"100%",background:T.card2,border:`1px solid ${T.border}`,
      borderRadius:10,padding:"11px 14px",color:T.pri,fontSize:14,outline:"none",resize:"vertical",
    }}
    onFocus={e=>{e.target.style.borderColor=T.blue}}
    onBlur={e=>{e.target.style.borderColor=T.border}}
  />
);

const Divider = () => <div style={{height:1,background:T.border}}/>;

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
            <span style={{fontSize:12,color:T.sec,fontFamily:"'DM Mono',monospace"}}>{d.count} ({d.pct}%)</span>
          </div>
        ))}
      </div>
    </div>
  );
};

/* ═══════════════════════════════════════════════════════════════════════════════
   SCREENS
═══════════════════════════════════════════════════════════════════════════════ */

/* ─── DASHBOARD ──────────────────────────────────────────────────────────────── */
const Dashboard = ({students,exams,onNewExam}) => {
  const total  = 1240;
  const prom   = 1016;
  const bocc   = 224;
  const inCorso = 128;
  const pct    = 82;
  const examTot = 1240;

  const lastExams = [...exams].sort((a,b)=>b.id-a.id).slice(0,4);

  const BigStat = ({label,value,color,sub}) => (
    <div style={{
      flex:1,background:T.card,borderRadius:14,
      border:`1px solid ${T.border}`,
      borderLeft:`3px solid ${color||T.border}`,
      padding:"12px 14px",minWidth:0,
    }}>
      <div style={{fontSize:10,color:T.sec,fontWeight:700,letterSpacing:"0.08em",textTransform:"uppercase",marginBottom:6}}>{label}</div>
      <div style={{fontSize:26,fontWeight:900,color:color||T.pri,fontFamily:"'Barlow Condensed',sans-serif",letterSpacing:"-0.01em"}}>{value}</div>
      {sub&&<div style={{fontSize:10,color:T.sec,marginTop:2}}>{sub}</div>}
    </div>
  );

  return (
    <div style={{padding:"0 0 100px",animation:"fadeUp .35s ease"}}>
      <ScreenTitle>Dashboard</ScreenTitle>

      {/* Greeting */}
      <div style={{margin:"0 16px 16px",background:T.card,borderRadius:14,border:`1px solid ${T.border}`,padding:"14px 16px"}}>
        <div style={{fontSize:17,fontWeight:800,color:T.pri}}>Ciao Davide!</div>
        <div style={{fontSize:12,color:T.sec,marginTop:2}}>Ecco il riepilogo della tua attività.</div>
      </div>

      {/* Stats row 1 */}
      <div style={{display:"flex",gap:10,margin:"0 16px 10px"}}>
        <BigStat label="Allievi Totali" value={total.toLocaleString("it")}/>
        <BigStat label="Promossi" value={prom.toLocaleString("it")} color={T.green}/>
        <BigStat label="Bocciati" value={bocc} color={T.red}/>
      </div>

      {/* Stats row 2 */}
      <div style={{display:"flex",gap:10,margin:"0 16px 20px"}}>
        <BigStat label="% Successo" value={`${pct}%`} color={T.blue}/>
        <BigStat label="Esami Totali" value={examTot.toLocaleString("it")}/>
        <BigStat label="In Corso" value={inCorso} color={T.orange}/>
      </div>

      {/* Last exams */}
      <div style={{margin:"0 16px"}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
          <span style={{fontSize:12,fontWeight:700,color:T.sec,letterSpacing:"0.06em",textTransform:"uppercase"}}>Ultimi Esami</span>
          <span style={{fontSize:12,color:T.blue,fontWeight:600,cursor:"pointer"}}>Vedi tutti</span>
        </div>
        <div style={{background:T.card,borderRadius:14,border:`1px solid ${T.border}`,overflow:"hidden"}}>
          {lastExams.map((ex,i)=>{
            const st = students.find(s=>s.id===ex.sid)||{nome:"—",cognome:"",id:0};
            const cfg = statoCfg[ex.esito]||statoCfg["In corso"];
            return (
              <div key={ex.id}>
                <div style={{padding:"12px 16px",display:"flex",alignItems:"center",gap:12,cursor:"pointer"}}
                  onMouseEnter={e=>e.currentTarget.style.background=T.card2}
                  onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
                  <span style={{fontSize:11,color:T.sec,fontFamily:"'DM Mono'",width:52,flexShrink:0}}>{fmtDate(ex.data)}</span>
                  <span style={{fontSize:13,fontWeight:600,flex:1,color:T.pri}}>{st.nome} {st.cognome}</span>
                  <span style={{fontSize:12,fontWeight:700,color:cfg.c,marginRight:8}}>{ex.esito}</span>
                  <span style={{color:T.sec,display:"flex"}}>{Ico.chevR}</span>
                </div>
                {i<lastExams.length-1&&<Divider/>}
              </div>
            );
          })}
        </div>
      </div>

      {/* CTA */}
      <div style={{margin:"16px 16px 0"}}>
        <button onClick={onNewExam} style={{
          width:"100%",padding:15,borderRadius:14,
          background:T.blue,border:"none",
          color:"#fff",fontSize:15,fontWeight:800,cursor:"pointer",
          display:"flex",alignItems:"center",justifyContent:"center",gap:10,
          boxShadow:`0 8px 28px rgba(29,110,245,.4)`,letterSpacing:"0.04em",
        }}>
          <span style={{display:"flex"}}>{Ico.plus}</span> NUOVO ESAME
        </button>
      </div>
    </div>
  );
};

/* ─── STUDENTS LIST ──────────────────────────────────────────────────────────── */
const StudentsList = ({students,setStudents}) => {
  const [q, setQ]       = useState("");
  const [filter, setF]  = useState("TUTTI");
  const [modal, setM]   = useState(false);
  const [form, setForm] = useState({nome:"",cognome:"",dob:"",tel:"",patente:"B (Auto)",stato:"In corso",note:""});

  const FILTERS = ["TUTTI","IN CORSO","ESAME","PROMOSSI","BOCCIATI"];

  const filtered = students.filter(s=>{
    const name = (s.nome+" "+s.cognome).toLowerCase();
    const matchQ = name.includes(q.toLowerCase());
    const matchF =
      filter==="TUTTI" ? true :
      filter==="IN CORSO" ? s.stato==="In corso" :
      filter==="ESAME" ? s.stato==="Prenotato" :
      filter==="PROMOSSI" ? s.stato==="Promosso" :
      filter==="BOCCIATI" ? s.stato==="Bocciato" : true;
    return matchQ && matchF;
  });

  const save = () => {
    if(!form.nome||!form.cognome) return;
    setStudents(p=>[...p,{...form,id:Date.now()}]);
    setForm({nome:"",cognome:"",dob:"",tel:"",patente:"B (Auto)",stato:"In corso",note:""});
    setM(false);
  };

  return (
    <div style={{padding:"0 0 100px",animation:"fadeUp .35s ease"}}>
      <ScreenTitle>Allievi</ScreenTitle>

      {/* Search */}
      <div style={{margin:"0 16px 12px",display:"flex",gap:10}}>
        <div style={{flex:1,position:"relative"}}>
          <span style={{position:"absolute",left:12,top:"50%",transform:"translateY(-50%)",color:T.sec,display:"flex"}}>{Ico.search}</span>
          <input value={q} onChange={e=>setQ(e.target.value)} placeholder="Cerca allievo..."
            style={{
              width:"100%",background:T.card,border:`1px solid ${T.border}`,
              borderRadius:12,padding:"11px 14px 11px 36px",color:T.pri,fontSize:14,outline:"none",
            }}
          />
        </div>
        <button style={{
          background:T.card,border:`1px solid ${T.border}`,borderRadius:12,
          padding:"0 14px",color:T.sec,display:"flex",alignItems:"center",cursor:"pointer",
        }}>{Ico.filter}</button>
      </div>

      {/* Filters */}
      <div style={{display:"flex",gap:8,margin:"0 16px 14px",overflowX:"auto",paddingBottom:2}}>
        {FILTERS.map(f=>(
          <button key={f} onClick={()=>setF(f)} style={{
            background:filter===f?T.blue:T.card,
            border:`1px solid ${filter===f?T.blue:T.border}`,
            color:filter===f?"#fff":T.sec,
            borderRadius:20,padding:"6px 14px",fontSize:11,fontWeight:700,
            cursor:"pointer",whiteSpace:"nowrap",letterSpacing:"0.04em",transition:"all .2s",
          }}>{f}</button>
        ))}
      </div>

      {/* List */}
      <div style={{margin:"0 16px",background:T.card,borderRadius:14,border:`1px solid ${T.border}`,overflow:"hidden"}}>
        {filtered.length===0&&(
          <div style={{padding:32,textAlign:"center",color:T.sec,fontSize:13}}>Nessun allievo trovato</div>
        )}
        {filtered.map((s,i)=>(
          <div key={s.id}>
            <div style={{padding:"13px 16px",display:"flex",alignItems:"center",gap:12,cursor:"pointer"}}
              onMouseEnter={e=>e.currentTarget.style.background=T.card2}
              onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
              <Avatar nome={s.nome} cognome={s.cognome} id={s.id} size={42}/>
              <div style={{flex:1,minWidth:0}}>
                <div style={{fontSize:14,fontWeight:700,color:T.pri}}>{s.nome} {s.cognome}</div>
                <div style={{fontSize:11,color:T.sec,marginTop:2}}>{fmtDate(s.dob)} · {s.patente}</div>
              </div>
              <StatoBadge stato={s.stato}/>
              <span style={{color:T.border,display:"flex",marginLeft:4}}>{Ico.chevR}</span>
            </div>
            {i<filtered.length-1&&<Divider/>}
          </div>
        ))}
      </div>

      {/* Add button */}
      <div style={{margin:"14px 16px 0"}}>
        <button onClick={()=>setM(true)} style={{
          width:"100%",padding:15,borderRadius:14,background:T.blue,
          border:"none",color:"#fff",fontSize:14,fontWeight:800,cursor:"pointer",
          display:"flex",alignItems:"center",justifyContent:"center",gap:10,
          boxShadow:`0 6px 20px rgba(29,110,245,.35)`,letterSpacing:"0.04em",
        }}>
          <span style={{display:"flex"}}>{Ico.plus}</span> NUOVO ALLIEVO
        </button>
      </div>

      {/* Modal */}
      {modal&&(
        <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,.75)",zIndex:200,display:"flex",alignItems:"flex-end",justifyContent:"center"}}
          onClick={e=>e.target===e.currentTarget&&setM(false)}>
          <div style={{
            width:"100%",maxWidth:430,background:T.surface,
            borderRadius:"20px 20px 0 0",padding:"20px 20px 40px",
            border:`1px solid ${T.border}`,animation:"slideUp .25s ease",
          }}>
            <div style={{fontSize:16,fontWeight:800,marginBottom:18}}>Nuovo Allievo</div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0 12px"}}>
              <Field label="Nome"><TInput value={form.nome} onChange={e=>setForm({...form,nome:e.target.value})}/></Field>
              <Field label="Cognome"><TInput value={form.cognome} onChange={e=>setForm({...form,cognome:e.target.value})}/></Field>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0 12px"}}>
              <Field label="Data nascita"><TInput type="date" value={form.dob} onChange={e=>setForm({...form,dob:e.target.value})}/></Field>
              <Field label="Telefono"><TInput value={form.tel} onChange={e=>setForm({...form,tel:e.target.value})}/></Field>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0 12px"}}>
              <Field label="Patente"><TSelect value={form.patente} onChange={e=>setForm({...form,patente:e.target.value})} options={PATENTI}/></Field>
              <Field label="Stato"><TSelect value={form.stato} onChange={e=>setForm({...form,stato:e.target.value})} options={STATI}/></Field>
            </div>
            <div style={{display:"flex",gap:10,marginTop:8}}>
              <button onClick={()=>setM(false)} style={{flex:1,padding:13,borderRadius:12,background:"transparent",border:`1px solid ${T.border}`,color:T.sec,fontSize:14,fontWeight:700,cursor:"pointer"}}>Annulla</button>
              <button onClick={save} style={{flex:2,padding:13,borderRadius:12,background:T.blue,border:"none",color:"#fff",fontSize:14,fontWeight:800,cursor:"pointer"}}>Salva Allievo</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* ─── NEW EXAM ───────────────────────────────────────────────────────────────── */
const NewExam = ({students,onSave,onBack}) => {
  const [sSearch, setSS] = useState("");
  const [selId,   setSel] = useState(null);
  const [sData, setSD] = useState({nome:"",cognome:"",dob:"",tel:"",patente:"B (Auto)",stato:"In corso",note:""});
  const [eData, setED] = useState({data:"",ora:"",sede:SEDI[0],esaminatore:"",esito:"",motivo:"",dettaglio:"",note:""});
  const [dropOpen,setDrop] = useState(false);

  const found = sSearch ? students.filter(s=>(s.nome+" "+s.cognome).toLowerCase().includes(sSearch.toLowerCase())).slice(0,4) : [];

  const pickStudent = s => {
    setSel(s.id);
    setSS(s.nome+" "+s.cognome);
    setSD({nome:s.nome,cognome:s.cognome,dob:s.dob,tel:s.tel,patente:s.patente,stato:s.stato,note:s.note||""});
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

  const handleSave = () => {
    const exam = {id:Date.now(),sid:selId||Date.now()+1,...eData};
    onSave(exam, selId?null:{...sData,id:exam.sid});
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
          <Field label="Allievo">
            <div style={{position:"relative"}}>
              <div style={{display:"flex",gap:8}}>
                <div style={{flex:1,position:"relative"}}>
                  <input value={sSearch} onChange={e=>{setSS(e.target.value);setSel(null);setDrop(true)}}
                    placeholder="Cerca o inserisci nome..."
                    style={{width:"100%",background:T.card2,border:`1px solid ${T.border}`,borderRadius:10,padding:"11px 14px",color:T.pri,fontSize:14,outline:"none"}}
                    onFocus={e=>{e.target.style.borderColor=T.blue}}
                    onBlur={e=>{e.target.style.borderColor=T.border;setTimeout(()=>setDrop(false),200)}}
                  />
                </div>
                <div style={{width:120}}>
                  <TSelect value={sData.patente} onChange={e=>setSD({...sData,patente:e.target.value})} options={PATENTI}/>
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
                      <div><div style={{fontSize:13,fontWeight:600}}>{s.nome} {s.cognome}</div><div style={{fontSize:11,color:T.sec}}>{fmtDate(s.dob)}</div></div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Field>

          <Field label="Stato allievo">
            <TSelect value={sData.stato} onChange={e=>setSD({...sData,stato:e.target.value})} options={STATI}/>
          </Field>

          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0 12px"}}>
            <Field label="Nome"><TInput value={sData.nome} onChange={e=>setSD({...sData,nome:e.target.value})}/></Field>
            <Field label="Cognome"><TInput value={sData.cognome} onChange={e=>setSD({...sData,cognome:e.target.value})}/></Field>
          </div>

          <Field label="Telefono"><TInput value={sData.tel} onChange={e=>setSD({...sData,tel:e.target.value})}/></Field>

          <Field label="Data di nascita">
            <input type="date" value={sData.dob} onChange={e=>setSD({...sData,dob:e.target.value})}
              style={{width:"100%",background:T.card2,border:`1px solid ${T.border}`,borderRadius:10,padding:"11px 14px",color:T.pri,fontSize:14,outline:"none",appearance:"none",WebkitAppearance:"none"}}
              onFocus={e=>e.target.style.borderColor=T.blue}
              onBlur={e=>e.target.style.borderColor=T.border}
            />
          </Field>

          <Field label="Note allievo (facoltative)">
            <TTextarea value={sData.note} onChange={e=>setSD({...sData,note:e.target.value})} rows={2} placeholder="Note sull'allievo..."/>
          </Field>
        </SectionCard>

        {/* DATI ESAME */}
        <SectionCard icon={Ico.clip} title="Dati Esame">
          <div style={{display:"flex",gap:10,marginBottom:16}}>
            <div style={{flex:"0 0 58%"}}>
              <div style={{fontSize:10,color:T.sec,fontWeight:700,letterSpacing:"0.08em",textTransform:"uppercase",marginBottom:7}}>Data esame</div>
              <div style={{position:"relative"}}>
                <input type="date" value={eData.data} onChange={e=>setED({...eData,data:e.target.value})}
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

          <Field label="Sede esame"><TSelect value={eData.sede} onChange={e=>setED({...eData,sede:e.target.value})} options={SEDI}/></Field>

          <Field label="Esaminatore"><TSelect value={eData.esaminatore} onChange={e=>setED({...eData,esaminatore:e.target.value})} options={["","Marco Bianchi","Ing. Carpi","Dr. Lumi","Dr. Ferri"]} placeholder="Seleziona esaminatore"/></Field>

          <Field label="Esito">
            <div style={{display:"flex",gap:8}}>
              <EsitoBtn val="Promosso"  color={T.green}  icon={Ico.check} label="PROMOSSO"/>
              <EsitoBtn val="Bocciato"  color={T.red}    icon={Ico.xmark} label="BOCCIATO"/>
              <EsitoBtn val="Interrotto" color={T.blue}  icon={Ico.pause} label="INTERROTTO"/>
            </div>
          </Field>

          {eData.esito==="Bocciato"&&(
            <div style={{animation:"fadeUp .2s ease"}}>
              <Field label="Motivo bocciatura">
                <TSelect value={eData.motivo} onChange={e=>setED({...eData,motivo:e.target.value})} options={MOTIVI} placeholder="Seleziona motivo"/>
              </Field>
              <Field label="Dettaglio motivo (facoltativo)">
                <TTextarea value={eData.dettaglio} onChange={e=>setED({...eData,dettaglio:e.target.value})} rows={2} placeholder="Descrivi l'errore specifico..."/>
              </Field>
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
          <button onClick={handleSave} style={{
            flex:2,padding:15,borderRadius:14,cursor:"pointer",
            background:T.blue,border:"none",
            color:"#fff",fontSize:14,fontWeight:800,letterSpacing:"0.04em",
            display:"flex",alignItems:"center",justifyContent:"center",gap:8,
            boxShadow:`0 6px 24px rgba(29,110,245,.4)`,
          }}>
            <span style={{display:"flex"}}>{Ico.save}</span> SALVA ESAME
          </button>
        </div>
      </div>
    </div>
  );
};

/* ─── STATISTICS ─────────────────────────────────────────────────────────────── */
const Statistics = ({students,exams}) => {
  const [year, setYear] = useState("2024");
  const [sede, setSede] = useState("Tutte le sedi");

  const filtered = exams.filter(e=>
    (year==="Tutti"||e.data?.startsWith(year))&&
    (sede==="Tutte le sedi"||e.sede===sede)
  );
  const total  = filtered.length;
  const prom   = filtered.filter(e=>e.esito==="Promosso").length;
  const bocc   = filtered.filter(e=>e.esito==="Bocciato").length;
  const inter  = filtered.filter(e=>e.esito==="Interrotto").length;
  const pctP   = total>0?Math.round(prom/total*100):0;
  const pctB   = total>0?Math.round(bocc/total*100):0;
  const pctI   = total>0?Math.round(inter/total*100):0;

  // Donut data
  const motiCount = {};
  MOTIVI.forEach(m=>motiCount[m]=0);
  filtered.filter(e=>e.esito==="Bocciato"&&e.motivo).forEach(e=>{
    const key = MOTIVI.find(m=>m.toLowerCase().startsWith(e.motivo.toLowerCase()))||"Altro";
    motiCount[key]=(motiCount[key]||0)+1;
  });
  const boccTot = Object.values(motiCount).reduce((a,b)=>a+b,0)||1;
  const CHART_COLORS = ["#EF4444","#F59E0B","#10B981","#3B82F6","#8B5CF6","#EC4899"];
  const donutData = Object.entries(motiCount)
    .filter(([,v])=>v>0)
    .slice(0,6)
    .map(([label,count],i)=>({
      label: label.split(" ")[0],
      count,
      pct:Math.round(count/boccTot*100),
      color:CHART_COLORS[i],
    }));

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
      <div style={{display:"flex",gap:10,margin:"0 16px 16px"}}>
        <select value={year} onChange={e=>setYear(e.target.value)} style={{flex:1,background:T.card,border:`1px solid ${T.border}`,borderRadius:10,padding:"10px 14px",color:T.pri,fontSize:13,outline:"none",appearance:"none",cursor:"pointer"}}>
          {["Tutti","2024","2023","2022","2021"].map(y=><option key={y}>{y}</option>)}
        </select>
        <select value={sede} onChange={e=>setSede(e.target.value)} style={{flex:1,background:T.card,border:`1px solid ${T.border}`,borderRadius:10,padding:"10px 14px",color:T.pri,fontSize:13,outline:"none",appearance:"none",cursor:"pointer"}}>
          {["Tutte le sedi",...SEDI].map(s=><option key={s}>{s}</option>)}
        </select>
      </div>

      {/* Summary label */}
      <div style={{margin:"0 16px 10px",fontSize:11,color:T.sec,fontWeight:700,letterSpacing:"0.08em",textTransform:"uppercase"}}>Riepilogo Generale</div>

      {/* Stats cards */}
      <div style={{display:"flex",gap:10,margin:"0 16px 20px"}}>
        <SCard label="Esami Totali" val={total}/>
        <SCard label="Promossi"     val={prom} sub={`${pctP}%`} accent={T.green}/>
        <SCard label="Bocciati"     val={bocc} sub={`${pctB}%`} accent={T.red}/>
        <SCard label="Interrotti"   val={inter} sub={`${pctI}%`} accent={T.orange}/>
      </div>

      {/* Chart */}
      <div style={{margin:"0 16px",background:T.card,borderRadius:16,border:`1px solid ${T.border}`,padding:"16px"}}>
        <div style={{fontSize:11,color:T.sec,fontWeight:700,letterSpacing:"0.08em",textTransform:"uppercase",marginBottom:16}}>Bocciature per Motivo</div>
        {donutData.length>0
          ? <DonutChart data={donutData}/>
          : <div style={{textAlign:"center",color:T.sec,fontSize:13,padding:"24px 0"}}>Nessuna bocciatura registrata</div>
        }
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
      ].map(item=>(
        <div key={item.target} onClick={()=>setActive(item.target)}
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
  </div>
);

/* ─── CERTIFICATIONS ─────────────────────────────────────────────────────────── */
const Certifications = ({onBack}) => {
  const CertRow = ({label,sub,unlocked,inCorso,progress,progressMax}) => {
    const pct = inCorso&&progress&&progressMax?Math.round(progress/progressMax*100):null;
    return (
      <div style={{
        display:"flex",alignItems:"center",gap:14,padding:"14px 0",
        borderBottom:`1px solid ${T.border}`,opacity:(!unlocked&&!inCorso)?.5:1,
      }}>
        <div style={{
          width:44,height:44,borderRadius:12,flexShrink:0,
          background:unlocked
            ?`linear-gradient(135deg,#F59E0B,#EF4444)`
            :inCorso
            ?`linear-gradient(135deg,${T.blue},#7C3AED)`
            :`${T.card2}`,
          border:`1px solid ${unlocked?"#F59E0B40":inCorso?`${T.blue}40`:T.border}`,
          display:"flex",alignItems:"center",justifyContent:"center",
          fontSize:22,
        }}>
          {unlocked?"🏆":inCorso?"⏳":"🔒"}
        </div>
        <div style={{flex:1,minWidth:0}}>
          <div style={{fontSize:14,fontWeight:700,color:unlocked?T.pri:inCorso?T.pri:T.sec}}>{label}</div>
          {sub&&<div style={{fontSize:11,color:T.sec,marginTop:2}}>{sub}</div>}
          {inCorso&&pct!==null&&(
            <div style={{marginTop:6}}>
              <div style={{display:"flex",justifyContent:"space-between",marginBottom:3}}>
                <span style={{fontSize:10,color:T.sec}}>Progresso</span>
                <span style={{fontSize:10,color:T.blueL,fontFamily:"'DM Mono'"}}>{progress}/{progressMax} anni</span>
              </div>
              <div style={{height:4,borderRadius:2,background:T.border}}>
                <div style={{height:"100%",borderRadius:2,width:`${pct}%`,background:`linear-gradient(90deg,${T.blue},#7C3AED)`}}/>
              </div>
            </div>
          )}
        </div>
        <div style={{fontSize:11,fontWeight:700,color:unlocked?T.green:inCorso?T.orange:T.sec,flexShrink:0}}>
          {unlocked?"✓ Raggiunto":inCorso?"In corso":"Bloccato"}
        </div>
      </div>
    );
  };

  return (
    <div style={{padding:"0 0 100px",animation:"fadeUp .35s ease"}}>
      <div style={{
        display:"flex",alignItems:"center",gap:8,
        padding:"10px 16px 6px",borderBottom:`1px solid ${T.border}`,
      }}>
        <button onClick={onBack} style={{background:"none",border:"none",color:T.blue,cursor:"pointer",display:"flex",alignItems:"center",gap:4,padding:0}}>
          <span style={{display:"flex"}}>{Ico.chevL}</span>
          <span style={{fontSize:13,fontWeight:700,letterSpacing:"0.04em"}}>INDIETRO</span>
        </button>
        <div style={{flex:1,textAlign:"center",fontSize:14,fontWeight:800,letterSpacing:"0.08em"}}>CERTIFICAZIONI DIN</div>
        <div style={{width:70}}/>
      </div>

      <div style={{padding:"14px 16px 0"}}>
        <div style={{fontSize:11,color:T.blue,fontWeight:800,letterSpacing:"0.1em",marginBottom:4}}>CAREER ACHIEVEMENT</div>
        <div style={{background:T.card,borderRadius:14,border:`1px solid ${T.border}`,padding:"0 16px"}}>
          <CertRow label="DIN 100"  sub="Raggiunto il 12/03/2022" unlocked/>
          <CertRow label="DIN 250"  sub="Raggiunto il 05/09/2022" unlocked/>
          <CertRow label="DIN 500"  sub="Raggiunto il 21/04/2023" unlocked/>
          <CertRow label="DIN 1000" sub="Raggiunto il 18/02/2024" unlocked/>
          <CertRow label="DIN 2500" sub="Non ancora raggiunto"/>
          <CertRow label="DIN 5000" sub="Non ancora raggiunto"/>
        </div>

        <div style={{fontSize:11,color:T.blue,fontWeight:800,letterSpacing:"0.1em",margin:"20px 0 4px"}}>ANNI DI CARRIERA</div>
        <div style={{background:T.card,borderRadius:14,border:`1px solid ${T.border}`,padding:"0 16px"}}>
          <CertRow label="DIN 5 Years"  sub="Raggiunto il 10/01/2018" unlocked/>
          <CertRow label="DIN 10 Years" sub="Raggiunto il 10/01/2023" unlocked/>
          <CertRow label="DIN 15 Years" inCorso progress={10} progressMax={15}/>
          <CertRow label="DIN 20 Years" sub="Non ancora raggiunto"/>
        </div>
      </div>
    </div>
  );
};

/* ─── PROFILE ────────────────────────────────────────────────────────────────── */
const Profile = ({students,exams,onBack}) => {
  const prom   = students.filter(s=>s.stato==="Promosso").length+1016;
  const bocc   = students.filter(s=>s.stato==="Bocciato").length+224;
  const total  = students.length+1240;
  const examT  = exams.length;

  const Row = ({label,value,accent}) => (
    <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"9px 0",borderBottom:`1px solid ${T.border}`}}>
      <span style={{fontSize:13,color:T.sec}}>{label}</span>
      <span style={{fontSize:13,fontWeight:700,color:accent||T.pri}}>{value}</span>
    </div>
  );

  return (
    <div style={{padding:"0 0 100px",animation:"fadeUp .35s ease"}}>
      <div style={{
        display:"flex",alignItems:"center",gap:8,
        padding:"10px 16px 6px",borderBottom:`1px solid ${T.border}`,
      }}>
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
        padding:"30px 20px 20px",
        display:"flex",flexDirection:"column",alignItems:"center",gap:10,
        borderBottom:`1px solid ${T.border}`,
      }}>
        <div style={{
          width:90,height:90,borderRadius:"50%",
          background:`linear-gradient(135deg,${T.blue},#7C3AED)`,
          display:"flex",alignItems:"center",justifyContent:"center",
          fontSize:32,fontWeight:900,color:"#fff",
          border:`3px solid ${T.blue}`,
          boxShadow:`0 0 32px rgba(29,110,245,.5)`,
        }}>DF</div>

        <div style={{textAlign:"center"}}>
          <div style={{fontSize:10,color:T.blue,fontWeight:800,letterSpacing:"0.1em",marginBottom:4}}>DIN PROFESSIONAL INSTRUCTOR</div>
          <div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:6}}>
            <span style={{fontSize:22,fontWeight:900,color:T.pri}}>Davide Figini</span>
            <span style={{display:"flex"}}>{Ico.verify}</span>
          </div>
          <div style={{fontSize:12,color:T.sec,marginTop:4}}>ISTRUTTORE DIN DAL 2013</div>
          <div style={{fontSize:12,color:T.sec,marginTop:2,display:"flex",alignItems:"center",justifyContent:"center",gap:4}}>
            <span style={{display:"flex"}}>{Ico.pin}</span> Milano, Italia
          </div>
        </div>
      </div>

      {/* Career */}
      <div style={{padding:"16px"}}>
        <div style={{fontSize:11,color:T.sec,fontWeight:700,letterSpacing:"0.08em",textTransform:"uppercase",marginBottom:10}}>Riepilogo Carriera</div>
        <div style={{background:T.card,borderRadius:14,border:`1px solid ${T.border}`,padding:"0 16px"}}>
          <Row label="Allievi totali"  value={total.toLocaleString("it")}/>
          <Row label="Esami totali"    value={(examT+1240).toLocaleString("it")}/>
          <Row label="Promossi"        value={prom.toLocaleString("it")} accent={T.green}/>
          <Row label="Bocciati"        value={bocc} accent={T.red}/>
          <Row label="Tasso di successo" value="82%" accent={T.blue}/>
          <Row label="Anni di esperienza" value="11"/>
          <Row label="Sedi operative"  value="2"/>
        </div>

        {/* Certs */}
        <div style={{fontSize:11,color:T.sec,fontWeight:700,letterSpacing:"0.08em",textTransform:"uppercase",margin:"16px 0 10px"}}>Le Mie Certificazioni</div>
        <div style={{display:"flex",gap:10,marginBottom:10}}>
          {[{label:"DIN 1000",sub:"Career"},{label:"DIN 15 YEARS",sub:"Anni"}].map(c=>(
            <div key={c.label} style={{
              flex:1,background:`linear-gradient(135deg,rgba(245,158,11,.2),rgba(239,68,68,.15))`,
              border:`1px solid rgba(245,158,11,.4)`,borderRadius:14,padding:"14px",textAlign:"center",
            }}>
              <div style={{fontSize:28}}>🏆</div>
              <div style={{fontSize:12,fontWeight:800,color:T.pri,marginTop:6}}>{c.label}</div>
              <div style={{fontSize:10,color:T.sec,marginTop:2}}>{c.sub}</div>
            </div>
          ))}
        </div>
        <button style={{
          width:"100%",padding:12,borderRadius:12,
          background:"transparent",border:`1px solid ${T.border}`,
          color:T.blue,fontSize:13,fontWeight:700,cursor:"pointer",letterSpacing:"0.04em",
        }}>Visualizza tutte →</button>

        {/* DIN ID */}
        <div style={{
          marginTop:16,background:T.card,borderRadius:14,border:`1px solid ${T.border}`,
          padding:"14px 16px",display:"flex",alignItems:"center",gap:12,
        }}>
          <div style={{
            width:44,height:44,borderRadius:10,
            background:`linear-gradient(135deg,${T.blue}40,rgba(124,58,237,.3))`,
            border:`1px solid ${T.blue}40`,
            display:"flex",alignItems:"center",justifyContent:"center",fontSize:20,
          }}>🔗</div>
          <div style={{flex:1}}>
            <div style={{fontSize:12,fontWeight:700,color:T.mid}}>ID Istruttore DIN</div>
            <div style={{fontSize:14,fontWeight:800,color:T.blue,fontFamily:"'DM Mono'",marginTop:2}}>DIN-2013-0247</div>
          </div>
          <div style={{textAlign:"right"}}>
            <div style={{fontSize:10,color:T.sec}}>QR per</div>
            <div style={{fontSize:10,color:T.sec}}>autoscuola</div>
          </div>
        </div>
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
const DrawerMenu = ({open,onClose,setActive}) => (
  <>
    <div onClick={onClose} style={{
      position:"fixed",inset:0,background:"rgba(0,0,0,.6)",zIndex:150,
      opacity:open?1:0,pointerEvents:open?"all":"none",transition:"opacity .25s",
    }}/>
    <div style={{
      position:"fixed",top:0,left:open?0:-280,bottom:0,width:260,
      background:T.surface,borderRight:`1px solid ${T.border}`,
      zIndex:160,transition:"left .3s cubic-bezier(.4,0,.2,1)",
      padding:"60px 20px 40px",
    }}>
      <div style={{marginBottom:32}}><DINLogo size={24}/></div>
      {[
        {label:"Dashboard",target:"dashboard"},
        {label:"Allievi",target:"students"},
        {label:"Nuovo Esame",target:"newexam"},
        {label:"Statistiche",target:"stats"},
        {label:"Certificazioni",target:"certs"},
        {label:"Il Mio Profilo",target:"profile"},
      ].map(item=>(
        <div key={item.target} onClick={()=>{setActive(item.target);onClose();}}
          style={{padding:"13px 0",borderBottom:`1px solid ${T.border}`,fontSize:14,fontWeight:600,color:T.mid,cursor:"pointer"}}>
          {item.label}
        </div>
      ))}
    </div>
  </>
);

/* ─── ROOT ───────────────────────────────────────────────────────────────────── */
export default function App() {
  const [active,   setActive]  = useState("dashboard");
  const [students, setStudents]= useState(STUDENTS);
  const [exams,    setExams]   = useState(EXAMS);
  const [examOpen, setExamOpen]= useState(false);
  const [toast,    setToast]   = useState(null);
  const [drawer,   setDrawer]  = useState(false);

  const showToast = (msg,color=T.green) => {
    setToast({msg,color});
    setTimeout(()=>setToast(null),2800);
  };

  const handleSaveExam = (exam,newSt) => {
    if(newSt) setStudents(p=>[...p,newSt]);
    setExams(p=>[...p,exam]);
    setExamOpen(false);
    setActive("dashboard");
    showToast("Esame salvato con successo ✓");
  };

  const handleNav = id => {
    if(id==="exams"){ setExamOpen(true); return; }
    setExamOpen(false);
    setActive(id);
  };

  const navActive = examOpen ? "exams" : active;

  const renderScreen = () => {
    if(examOpen) return <NewExam students={students} onSave={handleSaveExam} onBack={()=>setExamOpen(false)}/>;
    switch(active){
      case "dashboard": return <Dashboard students={students} exams={exams} onNewExam={()=>setExamOpen(true)}/>;
      case "students":  return <StudentsList students={students} setStudents={setStudents}/>;
      case "stats":     return <Statistics students={students} exams={exams}/>;
      case "more":      return <More setActive={setActive}/>;
      case "certs":     return <Certifications onBack={()=>setActive("more")}/>;
      case "profile":   return <Profile students={students} exams={exams} onBack={()=>setActive("more")}/>;
      default:          return <Dashboard students={students} exams={exams} onNewExam={()=>setExamOpen(true)}/>;
    }
  };

  return (
    <>
      <style>{G}</style>
      <div style={{maxWidth:430,margin:"0 auto",height:"100vh",background:T.bg,position:"relative",display:"flex",flexDirection:"column"}}>
        <Header onMenu={()=>setDrawer(true)} notifCount={3}/>
        <div style={{flex:1,minHeight:0,overflowY:"auto",overflowX:"hidden",WebkitOverflowScrolling:"touch"}}>
          {renderScreen()}
        </div>
        <BottomNav active={navActive} onNav={handleNav}/>
        {toast&&<Toast msg={toast.msg} color={toast.color}/>}
        <DrawerMenu open={drawer} onClose={()=>setDrawer(false)} setActive={id=>{setActive(id);setExamOpen(false);}}/>
      </div>
    </>
  );
}
