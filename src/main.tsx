import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Self-hosted fonts (no external font requests): Latin subsets only.
import '@fontsource-variable/cormorant-garamond/wght.css'
import '@fontsource-variable/dm-sans/wght.css'
import './styles/index.css'
import App from './App'

performance.mark('app:boot')
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
