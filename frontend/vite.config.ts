import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

// Configuração do Vite (dev server e build)
export default defineConfig({
  // Suporte a React (JSX e recarga rápida)
  plugins: [react()],
  resolve: {
    alias: {
      // Aponta o pacote de tipos direto para o código-fonte
      '@nextask/types': path.resolve(__dirname, '../packages/types/src'),
    },
  },
})
