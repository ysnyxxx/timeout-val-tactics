import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Pictures stay files, so only the ones on screen are fetched. Inlined, all of them were in the first download.
  build: { assetsInlineLimit: 0 },
})
