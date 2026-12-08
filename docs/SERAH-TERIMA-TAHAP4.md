# Serah Terima Tahap 4 — Cadangan & Pemindahan Data

## 1. File yang Dibuat / Diperbarui
- `supabase/migrations/0009_cadangan.sql` — Menambahkan fungsi `public.cadangan_ambil(jsonb)` dan `public.cadangan_pulihkan(jsonb)` khusus `service_role`.
- `berkas/Cadangan.js` — Menambahkan `cadanganHarian()` (simpan JSON harian ke subfolder `Cadangan`, cek folder privat, retensi 30 hari) dan `pulihkanDariFile(fileId)`.
- `berkas/Pindah.js` — Menambahkan `pindahkanDariSpreadsheet()` untuk membaca seluruh sheet sesuai `PETA_SHEET` secara *read-only* dan memulihkannya ke database kosong.
- `berkas/Rapikan.js` — Memperbarui `pasangPemicu()` agar mengelola jadwal `rapikanTiapJam` (tiap 1 jam) dan `cadanganHarian` (tiap hari pukul 01.00 WIB) tanpa duplikasi.
- `tests/sql/cadangan.test.js` — Pengujian PGlite untuk siklus cadangan-pemulihan, validasi konflik/versi, impor data teks ala Spreadsheet beserta status arsip `bk.berkas`, dan kelanjutan urutan `urut`.
- `tests/cadangan-berkas.test.js` — Pengujian sandbox `vm` untuk `Cadangan.js`, `Pindah.js`, dan `Rapikan.js`.
- `docs/SETUP-CADANGAN.md` — Panduan langkah demi langkah bagian **D. Cadangan dan pemulihan** untuk pengelola non-teknis.

## 2. Keputusan Teknis yang Diambil
- **Pengurutan data di `cadangan_ambil`:** Setiap tabel dalam array `urutan` diperiksa melalui `pg_catalog.pg_attribute`. Tabel dengan kolom `urut` diurutkan berdasarkan `urut` lalu atribut `urut` dibuang (`to_jsonb(x) - 'urut'`) agar saat dipulihkan kolom *identity* terisi ulang secara berurutan tanpa tabrakan sequence. Tabel `bk.berkas` yang tidak memiliki kolom `urut` maupun `id` diurutkan menggunakan `drive_file_id collate "C"` agar keluarannya deterministik.
- **Validasi pra-pindah di `Pindah.js`:** Keberadaan `SPREADSHEET_ID`, seluruh nama sheet di `PETA_SHEET`, dan keberadaan kolom `id` pada baris header diverifikasi terlebih dahulu sebelum mengirim payload ke `cadangan_pulihkan`, sehingga tidak terjadi pemindahan sebagian.
- **Penghitungan umur file cadangan di `Cadangan.js`:** Umur file dihitung murni dari tanggal `YYYY-MM-DD` pada nama file (`cadangan-YYYY-MM-DD.json`) dibandingkan tanggal WIB hari ini dikurangi 30 hari (`Date.UTC`), sehingga tidak terpengaruh zona waktu server maupun waktu modifikasi file. File dengan nama lain di dalam folder `Cadangan` dibiarkan apa adanya.

## 3. Catatan / Hal yang Perlu Diperhatikan
- Seluruh file SQL dan JavaScript ditulis sesuai spesifikasi dan pola pengujian yang ada, namun belum dijalankan langsung di terminal pada sesi ini sehingga perlu dijalankan lewat runner tes proyek (`node --test tests/sql/cadangan.test.js tests/cadangan-berkas.test.js`).
- Pada bagian `docs/SETUP-CADANGAN.md` langkah pemulihan (poin 4), pemanggilan `pulihkanDariFile('...')` dijelaskan dengan membuat fungsi pembungkus sementara di editor Apps Script karena editor Apps Script tidak menerima argumen fungsi secara langsung dari tombol *Run*.
