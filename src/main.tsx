import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import './styles/theme.css'
import './styles/layout.css'
import './styles/components.css'
import './styles/timeout.css'
import './styles/tactics.css'
import './styles/teams.css'
import './styles/scout.css'
import './styles/sandbox.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
