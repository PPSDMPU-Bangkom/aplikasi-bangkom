# Rencana pindah ke Supabase (versi 2)

Status: **menunggu persetujuan**. Belum ada kode aplikasi yang diubah.
Rencana kerja langkah demi langkah untuk yang menulis kode: `docs/superpowers/plans/2026-12-07-pindah-supabase.md`.

## 1. Tujuan

Buka halaman dan simpan data terasa hampir instan (target: di bawah 0,5 detik), tanpa mengurangi fitur dan aturan yang sudah ada, dan tetap Rp0 per bulan.

## 2. Hasil ukur (7 Desember 2026, proyek uji, data palsu)

| Cara | Aksi pertama setelah lama diam | Aksi berikutnya |
|---|---|---|
| Aplikasi sekarang (Apps Script + Spreadsheet) | 1,6–1,9 dtk (sapa saja) | 2–5 dtk per aksi |
| Edge Function Supabase | **4,4 dtk** | 0,2–0,5 dtk, kadang melonjak 1,5–2,9 dtk |
| Fungsi di dalam database Supabase | 0,14–0,38 dtk | sekitar 0,05 dtk di browser |

**Keputusan: semua aturan ditulis sebagai fungsi di dalam database.** Edge Function tidak dipakai karena "bangun tidurnya" lebih lambat dari aplikasi sekarang. Pilihan ini juga sudah dicoba di komputer: fungsi database bisa dites otomatis tanpa internet.

## 3. Pembagian tugas setelah pindah

| Bagian | Sekarang | Sesudah |
|---|---|---|
| Tampilan | GitHub Pages | Tetap |
| Login | Tombol Google + Apps Script | Tombol Google yang sama + Supabase |
| Data | Google Spreadsheet | Database Supabase, server Singapura |
| Aturan dan hak akses | Apps Script | Fungsi di dalam database |
| File (scan, bukti) | Google Drive | **Tetap di Drive**, folder yang sama |
| Pengantar file ke Drive | Apps Script | Apps Script, dirampingkan khusus file |
| Cadangan data | Riwayat versi Spreadsheet | Salinan harian otomatis ke folder Drive privat |

Yang **tidak** jadi lebih cepat: unggah file (tetap lewat Apps Script, tapi sudah berjalan di belakang).

## 4. Keputusan penting dan alasannya

1. **Tabel dikunci total.** Tabel disimpan di bagian database yang tidak bisa dibuka dari browser. Browser hanya bisa memanggil fungsi, dan setiap fungsi memeriksa sendiri siapa pemanggilnya.
2. **Tampilan nyaris tidak berubah.** Setiap fungsi baru mengembalikan data dengan bentuk yang persis sama dengan backend lama. Ini dibuktikan dengan **uji pembanding**: data yang sama dimasukkan ke backend lama dan baru, hasilnya harus identik.
3. **Login.** Tombol Google tetap. Di setiap permintaan, database mengecek: email terdaftar, aktif, tidak dihapus, login lewat Google, dan login belum lewat **7 hari**. Kalau admin mengganti email atau menonaktifkan anggota, aksesnya putus saat itu juga.
4. **Hanya login Google yang hidup.** Login email/password bawaan Supabase dimatikan. Email yang tidak terdaftar ditolak sebelum akunnya sempat dibuat.
5. **File tetap di Drive.** Apps Script menerima file, memeriksa izin ke database atas nama pengguna, menyimpan file, lalu mencatatnya memakai **kunci rahasia** yang hanya ada di Script Properties. Pengguna tidak bisa mencatat file palsu.
6. **Arsip dan akses Drive dirapikan otomatis.** File milik data yang dihapus dipindah ke folder Arsip paling lambat 1 jam kemudian. Akses folder diperbarui langsung saat admin mengubah anggota, dan dicek ulang tiap jam.
7. **Satu pintu impor data**, dipakai untuk tiga hal: memulihkan cadangan, memindahkan data dari Spreadsheet saat ganti, dan menyiapkan data uji. Karena dipakai berulang, pintu ini teruji sebelum hari pindah. Pintu ini menolak bekerja kalau database tujuan sudah berisi anggota, jadi tidak bisa menimpa data asli.
8. **Lingkungan uji terpisah.** Proyek `bangkom-uji-coba` (Supabase), proyek Apps Script uji, dan folder Drive uji. Situs asli tidak tersentuh sampai Tahap 5.
9. **Kode backend lama disimpan**, tidak dihapus, sampai situs baru terbukti stabil. Jalan mundur tetap tersedia.

## 5. Keamanan (sama atau lebih ketat dari sekarang)

- Browser tidak bisa membaca atau menulis tabel secara langsung, hanya lewat fungsi.
- Fungsi khusus server (catat file, cadangan, daftar akses Drive) tidak bisa dipanggil dari browser sama sekali.
- Daftar anggota, status aktif, dan umur login dicek **di setiap permintaan**.
- Keterangan dan bukti absensi tetap hanya untuk pemilik dan admin.
- Hapus tetap *soft delete* (bisa dipulihkan), file pindah ke folder Arsip.
- Kunci rahasia Supabase hanya di Script Properties Apps Script, ditempel sendiri oleh Anda. Tidak pernah masuk repo atau tampilan.
- Repo tetap publik; keamanan tidak bergantung pada kode yang disembunyikan. Kunci *publishable* Supabase memang aman dipajang (setara Client ID Google).
- Ada tes otomatis yang memeriksa hak panggil **setiap** fungsi, jadi fungsi baru yang lupa dikunci langsung ketahuan.

## 6. Tahapan

Dikerjakan di cabang (*branch*) `pindah-supabase`. Situs sekarang tetap jalan sampai Tahap 5. Tiap tahap berhenti dulu untuk Anda cek.

| Tahap | Isi | Tugas Anda | Selesai bila |
|---|---|---|---|
| 0. Fondasi | Struktur database, login, cek 7 hari, tampilan bicara ke Supabase, ukur dengan login | Atur login Google, matikan login email, pasang penjaga pendaftaran di dashboard Supabase (panduan di SETUP.md); hapus Edge Function uji | Admin bisa masuk di laptop (localhost), akun asing ditolak, `auth.me` di bawah 0,5 dtk |
| 1. Anggota dan persuratan | Anggota, surat, disposisi, tindak lanjut, komentar, Tugas Saya, riwayat | Coba sebagai admin dan sebagai anggota biasa | Semua tes lolos, uji pembanding identik |
| 2. Absensi | Rencana kehadiran, saldo cuti, hari libur, rekap, pengaturan | Coba sebagai admin dan anggota biasa | Hitungan cuti sama dengan sekarang; anggota biasa tidak melihat keterangan/bukti orang lain |
| 3. File | Apps Script ramping, unggah, arsip, akses Drive | Tempel kunci ke Script Properties proyek uji; setujui izin Apps Script | Unggah, pratinjau, hapus, arsip, dan hak akses bukti berjalan di folder uji |
| 4. Cadangan | Salinan harian, simpan 30 hari | — | Satu cadangan sudah **dicoba dipulihkan** |
| 5. Ganti | Gladi bersih dengan salinan data asli di proyek uji, lalu pindah sungguhan | Izinkan tayang; umumkan jeda input ±30 menit ke anggota; tempel kunci proyek asli | Situs asli memakai Supabase, semua tes di situs asli lolos |

**Jalan mundur di Tahap 5:** kembalikan satu versi tampilan, situs kembali memakai server lama (deployment lama tidak diubah). Data yang diisi setelah pindah tidak ikut kembali.

Fase 3–5 dari spesifikasi (dashboard, notifikasi, agenda, bank dokumen, dan seterusnya) dibangun setelah pindah, langsung di Supabase. Email notifikasi nanti dikirim lewat Apps Script.

## 7. Risiko

| Risiko | Penanganan |
|---|---|
| Bentuk data berubah, halaman jadi kosong atau error | Uji pembanding backend lama vs baru untuk semua bacaan |
| Aturan akses bocor saat ditulis ulang | Tes per aturan, tes hak panggil semua fungsi, uji dengan akun anggota biasa |
| Pindah data asli gagal di hari H | Gladi bersih dengan salinan data asli di proyek uji dulu |
| File uji nyasar ke folder asli | Apps Script uji wajib diberi folder sendiri dan menolak jalan tanpanya |
| Proyek gratis dijeda karena sepi | Apps Script menyapa database tiap jam; panduan menghidupkan lagi di SETUP.md |
| Data hilang | Cadangan harian ke Drive, sudah dicoba dipulihkan |
| Syarat paket gratis berubah | Cadangan bisa dipulihkan ke tempat lain |

## 8. Yang perlu Anda putuskan atau lakukan

1. **Boleh tidaknya data kantor** (surat dinas, catatan sakit) disimpan di server Singapura. Tahap 0–4 hanya memakai data palsu, ditambah email Anda dan akun bangkom untuk login. **Gladi bersih Tahap 5 sudah memakai salinan data asli**, jadi izin ini dibutuhkan sebelum Tahap 5.
2. **Folder Drive uji dan proyek Apps Script uji.** Usul: folder baru "Aplikasi Bangkom - Uji Coba" di akun bangkom (terpisah dari folder asli, dihapus setelah pindah) dan satu proyek Apps Script uji. Tanpa ini, unggah file hanya bisa dites langsung di folder asli.
3. Hapus Edge Function `uji-kecepatan` di dashboard Supabase (alat Claude tidak bisa menghapusnya).
4. Aktifkan **verifikasi dua langkah** di akun Supabase.
5. Penulis kode: Claude Sonnet (keputusan Anda). Rencana kerja ditulis cukup rinci untuk itu.
