import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  // Served from /admin on the merged site, so assets must not point at the storefront's root
  base: '/admin/',
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 3000,
    host: true,
    hmr: {
      port: 3000,
      host: 'localhost',
      protocol: 'ws',
      clientPort: 3000
    }
  }
})
