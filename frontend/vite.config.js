import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // Lets the mock API read ../data/customer_feedback.csv (outside the frontend folder).
    fs: { allow: ['..'] },
    // When the FastAPI backend is ready, /api calls go to it (set VITE_USE_MOCK=false).
    proxy: { '/api': 'http://localhost:8000' },
  },
})
