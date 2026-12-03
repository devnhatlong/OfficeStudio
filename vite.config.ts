import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import pkg from './package.json';

// Đường dẫn tương đối để Electron nạp được dist/index.html qua file://
export default defineConfig({
  base: './',
  plugins: [react()],
  // Số phiên bản và tác giả lấy từ package.json (một nguồn duy nhất) — dùng ở Tệp ▸ Giới thiệu.
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __APP_AUTHOR__: JSON.stringify(pkg.author),
  },
  server: { port: 5173, strictPort: true, host: '127.0.0.1' },
  build: { outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 4000 },
});
