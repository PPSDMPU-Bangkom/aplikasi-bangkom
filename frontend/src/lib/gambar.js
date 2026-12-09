// Foto absensi diperkecil di browser sebelum diunggah, supaya PDF laporan tetap ringan.

export const SISI_MAKS_FOTO = 1280;

// Mengecilkan dengan perbandingan tetap; foto yang sudah kecil tidak diperbesar.
export function ukuranBaru(lebar, tinggi, maks = SISI_MAKS_FOTO) {
  const skala = Math.min(1, maks / Math.max(lebar, tinggi));
  return [Math.max(1, Math.round(lebar * skala)), Math.max(1, Math.round(tinggi * skala))];
}

// Hasilnya selalu JPEG; PNG transparan dialasi putih.
export async function kecilkanFoto(file, namaBaru) {
  const gambar = await createImageBitmap(file);
  const [lebar, tinggi] = ukuranBaru(gambar.width, gambar.height);
  const kanvas = document.createElement('canvas');
  kanvas.width = lebar;
  kanvas.height = tinggi;
  const gambarKanvas = kanvas.getContext('2d');
  gambarKanvas.fillStyle = '#fff';
  gambarKanvas.fillRect(0, 0, lebar, tinggi);
  gambarKanvas.drawImage(gambar, 0, 0, lebar, tinggi);
  const blob = await new Promise((selesai) => kanvas.toBlob(selesai, 'image/jpeg', 0.8));
  if (!blob) throw new Error(`Foto "${file.name}" tidak bisa diproses. Coba foto lain.`);
  return new File([blob], namaBaru, { type: 'image/jpeg' });
}
