import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  server: {
    port: 5173,
    proxy: {
      '/v2': {
        target: 'http://localhost:7350',
        changeOrigin: true,
      }
    }
  },
  define: {
    'process.env': {}
  }
})
