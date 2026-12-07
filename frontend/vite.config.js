import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Base relatif ('./') bersama HashRouter membuat build berjalan lancar
// di GitHub Pages untuk nama repo apa pun tanpa perlu mengubah konfigurasi.
export default defineConfig({
  base: './',
  plugins: [react()],
  // Pustaka Supabase dipisah: berkasnya jarang berubah, jadi tersimpan di cache browser.
  build: { rollupOptions: { output: { manualChunks: { supabase: ['@supabase/supabase-js'] } } } }
});
