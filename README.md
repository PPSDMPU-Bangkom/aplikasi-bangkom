# Aplikasi Bangkom

Aplikasi kerja internal Unit Bangkom: persuratan, disposisi dan tindak lanjut, absensi, agenda dan notulen, bank dokumen, pustaka regulasi, dan buku kontak. Dibuat untuk tim kecil (sekitar 6 orang), dipakai di laptop maupun HP.

## Isi menu

| Menu | Gunanya |
| --- | --- |
| Beranda | Ringkasan surat dan tugas, siapa di mana hari ini, agenda 7 hari ke depan, rekap kinerja |
| Persuratan | Surat masuk, surat keluar, SK, nota dinas, surat tugas, disposisi, komentar, file |
| Tugas Saya | Disposisi untuk Anda beserta tenggatnya |
| Absensi | Kalender tim, rencana kehadiran, saldo cuti, rekap dan ekspor Excel |
| Agenda & Notulen | Kegiatan, peserta, notulen, foto, dan pengisian Dinas Luar |
| Bank Dokumen | Template dan dokumen dengan riwayat versi |
| Pustaka Regulasi | Peraturan beserta status berlaku, dicabut, atau diganti |
| Buku Kontak | Kontak mitra dengan tombol telepon, WhatsApp, dan email |
| Notifikasi (lonceng kanan atas), Profil | Pemberitahuan di aplikasi dan pilihan email |
| Admin | Kelola Anggota, Pengaturan (kategori, ukuran file, data terhapus), Log Aktivitas |

Tombol bulan/matahari di kanan atas mengganti tema gelap/terang (tersimpan di perangkat). Kotak pencarian di bagian atas menu mencari di surat, dokumen, regulasi, kontak, dan agenda sekaligus.

## Susunan sistem

- `frontend/` : tampilan (Vite + React), diterbitkan ke GitHub Pages, bisa dipasang di HP (PWA).
- `supabase/migrations/` : database dan semua aturan akses (Supabase Postgres). Login memakai akun Google.
- `berkas/` : Google Apps Script untuk file di Google Drive, email, dan cadangan harian.
- `backend/` : backend lama (Apps Script + Spreadsheet), disimpan sampai pemindahan selesai.
- `tests/` : tes otomatis; database diuji di dalam Node (PGlite), tanpa server.

## Aturan keamanan

- Tidak ada kunci rahasia di repo ini atau di frontend.
- Setiap permintaan diperiksa di database: hanya email terdaftar dan aktif yang diterima.
- Hapus bersifat sementara: admin bisa memulihkan lewat Pengaturan, file dipindah ke folder Arsip di Drive.

## Panduan pemasangan

Langkah lengkap berbahasa Indonesia ada di [`SETUP.md`](./SETUP.md).

## Menjalankan di komputer

Tes (perlu Node 20 atau lebih baru):

```bash
npm install
npm test
```

Tampilan:

```bash
cd frontend
npm install
npm run dev
```
