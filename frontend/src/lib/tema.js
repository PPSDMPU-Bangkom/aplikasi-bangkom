// Tema terang/gelap. Pilihan disimpan di perangkat; tanpa pilihan, ikut pengaturan sistem.
// Atribut awal sudah dipasang oleh skrip kecil di index.html supaya layar tidak berkedip.
const KUNCI = 'tema';
const WARNA_BAR = { light: '#f4f5f8', dark: '#0f1013' };

export function temaSekarang() {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

export function pasangTema(tema) {
  const html = document.documentElement;
  // Transisi warna singkat hanya saat ganti tema, supaya terang/gelap tidak menyentak.
  html.classList.add('ganti-tema');
  html.dataset.theme = tema;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', WARNA_BAR[tema]);
  try { localStorage.setItem(KUNCI, tema); } catch { /* mode privat: cukup berlaku sampai tab ditutup */ }
  setTimeout(() => html.classList.remove('ganti-tema'), 320);
}
