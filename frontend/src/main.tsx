import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'

// Pega o elemento onde o React será montado
const root = document.getElementById('root')
if (!root) throw new Error('Elemento #root não encontrado no DOM')

// Monta o app (StrictMode ajuda a achar problemas em dev)
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>
)
