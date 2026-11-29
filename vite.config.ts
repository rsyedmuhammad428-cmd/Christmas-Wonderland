import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    target: 'es2022',
    // three + R3F are reached only through the dynamic import in App.tsx, so they land in a
    // lazy chunk on their own (budget §8: ≤300 KB gzip initial JS excluding three/R3F).
    // Manual chunk rules were tried and removed: they pulled React into the 3D chunk.
    chunkSizeWarningLimit: 1000,
  },
})
