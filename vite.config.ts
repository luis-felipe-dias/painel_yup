import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    port: 5173,
    strictPort: false,
    host: true,
    proxy: {
      '/auth': {
        target: process.env.VITE_API_PAINEL_URL || 'http://localhost:3000',
        changeOrigin: true,
      },
      // Proxy só do servidor de desenvolvimento. Lê do .env para não
      // repetir endereço em mais um lugar — era por isso que trocar de
      // domínio exigia caçar string em seis arquivos.
      '/human': {
        target: process.env.VITE_API_WHATSAPP_URL || 'https://peper.grupoyup.com.br',
        changeOrigin: true,
      }
    }
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    minify: false,
    chunkSizeWarningLimit: 1000,
  },
})