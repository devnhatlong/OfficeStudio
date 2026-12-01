import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Đường dẫn tương đối để Electron nạp được dist/index.html qua file://
export default defineConfig({
  base: './',
  plugins: [react()],
  server: { port: 5173, strictPort: true, host: '127.0.0.1' },
  build: { outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 4000 },
});
