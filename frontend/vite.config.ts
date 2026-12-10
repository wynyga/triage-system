import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The repository keeps one `.env` at its root (shared with docker-compose),
  // so read VITE_* variables from there instead of from `frontend/`.
  envDir: '..',
  server: {
    port: 5173,
    strictPort: true,
  },
  preview: {
    port: 4173,
  },
});
