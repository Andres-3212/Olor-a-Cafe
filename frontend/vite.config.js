import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// El navegador llama a /api en el mismo origen y Vite lo reenvía al backend.
const proxy = { '/api': process.env.BACKEND_URL ?? 'http://127.0.0.1:8000' };

export default defineConfig({
  plugins: [react()],
  server: { proxy },
  preview: { proxy },
});
