import { StrictMode, Component } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
// Caratteri serviti dall'app, non da Google (D4 B, 22/12/2026): stessi pesi di prima, solo l'alfabeto latino.
import '@fontsource/barlow-condensed/latin-600.css'
import '@fontsource/barlow-condensed/latin-700.css'
import '@fontsource/barlow-condensed/latin-800.css'
import '@fontsource/dm-sans/latin-400.css'
import '@fontsource/dm-sans/latin-500.css'
import '@fontsource/dm-sans/latin-600.css'

// Se una schermata va in errore, al posto della pagina bianca un messaggio e «Ricarica» (lotto 2).
class ErrorBoundary extends Component {
  constructor(props) { super(props); this.state = { errore: false } }
  static getDerivedStateFromError() { return { errore: true } }
  componentDidCatch(error, info) { console.error('Errore nella schermata:', error, info) }
  render() {
    if (!this.state.errore) return this.props.children
    return (
      <div role="alert" style={{minHeight:'100vh',background:'#0B1220',color:'#E8EEF7',display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',padding:'24px',textAlign:'center',fontFamily:'system-ui, sans-serif'}}>
        <div style={{fontSize:32,marginBottom:12}}>⚠️</div>
        <div style={{fontSize:17,fontWeight:800,marginBottom:8}}>Qualcosa non ha funzionato</div>
        <div style={{fontSize:14,lineHeight:1.6,maxWidth:320,marginBottom:20,color:'#B0BCCF'}}>I dati già salvati non si perdono. Ricarica la pagina; se il problema resta, scrivi a info@dinitalia.it.</div>
        <button onClick={() => window.location.reload()} style={{padding:'14px 32px',borderRadius:12,border:'none',background:'#2563EB',color:'#fff',fontSize:15,fontWeight:800,cursor:'pointer'}}>Ricarica</button>
      </div>
    )
  }
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
)
