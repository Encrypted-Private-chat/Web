import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App.jsx'
import { AppProvider } from './context/AppContext.jsx'
import './index.css'

// HashRouter is used so deep links (the #/join?... invite links) resolve
// correctly on static hosting like GitHub Pages without 404s.
// StrictMode is intentionally omitted: its double-mounting in dev would
// spin up the PeerJS connection twice and confuse the 1:1 session.
ReactDOM.createRoot(document.getElementById('root')).render(
  <AppProvider>
    <HashRouter>
      <App />
    </HashRouter>
  </AppProvider>,
)
