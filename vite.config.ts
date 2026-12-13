import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

// https://vite.dev/config/
export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [react(), tailwindcss()],
  build: {
    rolldownOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('firebase')) return 'firebase';
          if (id.includes('motion')) return 'motion';
          if (id.includes('@google/genai')) return 'genai';
          if (id.includes('react-markdown') || id.includes('remark') || id.includes('unified')) {
            return 'markdown';
          }
          return undefined;
        },
      },
    },
  },
});
