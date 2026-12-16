import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // three.js is most of the bundle (about 220 kB gzipped in all); one chunk is fine for a single-page app
  build: { chunkSizeWarningLimit: 1000 },
})
