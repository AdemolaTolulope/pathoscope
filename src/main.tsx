import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { AppProvider } from './context/AppContext'
import { InvestigationProvider } from './context/InvestigationContext'
import App from './App'
import './index.css'
import './styles/workbenches.css'
import '@fontsource-variable/space-grotesk'
import './components/interaction/interaction.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <AppProvider>
        <InvestigationProvider><App /></InvestigationProvider>
      </AppProvider>
    </BrowserRouter>
  </React.StrictMode>,
)
