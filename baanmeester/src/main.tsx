import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import { initDb } from './db'
import { IS_DEMO } from './env'
import './index.css'

if (!IS_DEMO) registerSW({ immediate: true })

initDb().then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
