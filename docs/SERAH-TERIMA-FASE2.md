# Serah Terima Fase 2 – Absensi & Sisa Fase 1

Dokumen ini melengkapi `docs/SERAH-TERIMA.md` (Fase 0) dan `docs/SERAH-TERIMA-FASE1.md` (Fase 1) sebagai bahan review dan pijakan menuju Fase 3.

---

## 1. Daftar File Baru & Berubah (25 File)

### Backend (`backend/` – Google Apps Script)
- `backend/Db.js` *(diubah)* — Menambahkan 3 kolom baru di akhir skema `Absensi` (`bukti_nama`, `bukti_mime`, `bukti_ukuran`) agar metadata bukti tersimpan rapi tanpa menggeser kolom lama; menambahkan `HariLibur` ke `CACHEABLE_SHEETS`; menambahkan helper `setSettingValue`.
- `backend/Drive.js` *(diubah)* — Mengeluarkan `Absensi - Bukti` dari `SHARED_SUBFOLDERS`; menambahkan `revokeDriveItemAccess` dan `revokeAbsensiBuktiFolderAccess` (dipanggil `setup()`); menambahkan `uploadAbsensiBuktiToDrive` (`Absensi - Bukti/<tahun>/<nama anggota>/`) dengan akses Viewer per file khusus pemilik data dan admin aktif; menambahkan `syncAbsensiBuktiAccessForUser` (cabut/beri akses per file saat anggota nonaktif, dihapus, atau berubah peran); memperluas `moveFileToArchive(driveFileId, revokeViewers)` agar bukti absensi yang diarsipkan ikut dicabut akses Viewer-nya.
- `backend/Setup.js` *(diubah)* — Menambahkan 28 hari libur awal (`DEFAULT_HARI_LIBUR`: sisa Des 2026 & tahun 2027) dan `ensureInitialHariLibur()` yang hanya mengisi bila sheet `HariLibur` masih kosong; memanggil `revokeAbsensiBuktiFolderAccess()` saat `setup()` dijalankan.
- `backend/Anggota.js` *(diubah)* — Menyinkronkan akses file bukti absensi via `syncAbsensiBuktiAccessForUser` saat admin baru dibuat (`grant_all`), peran anggota aktif diubah (`grant_all` / `revoke_others`), anggota dinonaktifkan/diaktifkan (`revoke_all` / `grant_own` / `grant_all`), atau dihapus (`revoke_all`).
- `backend/Surat.js` *(diubah)* — Menambahkan ringkasan riwayat (`formatLogRingkasan`) untuk penghapusan `TindakLanjut` dan `Komentar`.
- `backend/Disposisi.js` *(diubah)* — Menambahkan `canDeleteTindakLanjut`, `canDeleteKomentar`, `handleTindakLanjutDelete` (soft delete, memindahkan file laporan ke `Arsip`, tercatat di log, dicek di backend), dan `handleKomentarDelete` (soft delete, tercatat di log, dicek di backend).
- `backend/Absensi.js` *(baru)* — Modul penuh Absensi: `absensi.list`, `absensi.save`, `absensi.delete`, `absensi.uploadBukti`, `absensi.deleteBukti`, `harilibur.list`, `harilibur.save`, `harilibur.delete`, `saldocuti.list`, `saldocuti.save`, `pengaturan.updateAbsensi`, serta fungsi murni `isHariKerja`, `expandAbsensiDates`, `countPemakaianCutiTahunan`, `computeSaldoCutiUser`, dan `serializeAbsensiRecord`.
- `backend/Main.js` *(diubah)* — Mendaftarkan 13 action baru (2 sisa Fase 1 + 11 Fase 2) ke tabel `ROUTES` dan memperbarui `fase: 2` pada `doGet`.

### Frontend (`frontend/` – Vite + React JS)
- `frontend/src/components/FileButton.jsx` *(diubah)* — Menambahkan prop opsional `multiple = true` agar tombol unggah bukti absensi bisa membatasi pemilihan 1 file saja sambil tetap mendukung multi-file di Persuratan.
- `frontend/src/lib/xlsxExport.js` *(baru)* — Pembentuk file Excel `.xlsx` (OOXML dalam arsip ZIP STORE + CRC32) mandiri tanpa menambah pustaka npm baru.
- `frontend/src/layout/AppLayout.jsx` *(diubah)* — Memindahkan menu **Absensi** dari grup "Segera hadir" menjadi menu aktif (`/absensi`).
- `frontend/src/App.jsx` *(diubah)* — Menambahkan route `/absensi`.
- `frontend/src/features/surat/SuratDetailPage.jsx` *(diubah)* — Menambahkan tombol **Hapus** pada laporan tindak lanjut dan komentar (hanya tampil untuk pembuat atau admin) beserta dialog konfirmasi.
- `frontend/src/features/anggota/AnggotaPage.jsx` *(diubah)* — Menampilkan `res.warning` dari `anggota.update` (mis. bila sinkronisasi akses bukti absensi sebagian gagal) dan menunggu `loadAnggota()` selesai sebelum menutup `ConfirmDialog`.
- `frontend/src/features/absensi/absensiConstants.js` *(baru)* — Konstanta 6 status kehadiran, singkatan teks, jenis cuti, pembuat hari kalender bulanan & minggu.
- `frontend/src/features/absensi/AbsensiDetailModal.jsx` *(baru)* — Modal detail/isi/ubah/hapus satu catatan kehadiran (pakai `Modal` & `ConfirmDialog`), menampilkan catatan privasi untuk anggota lain dan tombol pratinjau/unduh/hapus bukti bagi pemilik data & admin.
- `frontend/src/features/absensi/KalenderTimTab.jsx` *(baru)* — Tab Kalender Tim dengan dua mode tampilan: **Tabel Tim** (tanggal × anggota) dan **Kalender Bulanan**, lengkap dengan warna + singkatan teks, penanda tanggal merah, dan label "Belum diisi" untuk hari kerja kosong.
- `frontend/src/features/absensi/RencanaSayaTab.jsx` *(baru)* — Tab Rencana Saya: ringkasan saldo cuti, form satu tanggal & rentang tanggal/rutin (pilih hari dalam minggu), centang "Termasuk hari libur" khusus Dinas Luar & Tugas Belajar, peringatan saldo tidak cukup (tetap boleh disimpan), upload bukti, admin bisa memilih anggota lain, dan daftar jadwal bulan aktif.
- `frontend/src/features/absensi/RekapTab.jsx` *(baru)* — Tab Rekap: tabel ringkasan total per status per orang, tabel harian anggota × tanggal 1..31, tombol **Export Excel (.xlsx)**, dan tombol **Cetak / Simpan PDF** (`window.print()` dengan `@media print` landscape).
- `frontend/src/features/absensi/PengaturanAbsensiTab.jsx` *(baru)* — Tab khusus admin untuk mengatur aturan hitung saldo (`cuti_bersama_potong_saldo`, jatah tahunan default, maksimal sisa dibawa), mengisi sisa cuti 2026 & koreksi saldo 2027+, serta mengelola hari libur nasional & cuti bersama.
- `frontend/src/features/absensi/AbsensiPage.jsx` *(baru)* — Halaman utama Absensi dengan navigasi bulan, 3 tab anggota + 1 tab khusus admin, `.notice-stack`, dan integrasi `FilePreviewModal`.
- `frontend/src/index.css` *(diubah)* — Menambahkan gaya Fase 2 (badge 6 status, matriks Kalender Tim, grid Kalender Bulanan, pill hari dalam minggu, tabel Rekap harian, dan aturan `@media print`) di akhir file tanpa mengubah aturan Fase 0 & 1.

### Pengujian & Dokumentasi
- `tests/fase2.test.js` *(baru)* — 11 kasus uji unit menggunakan `node --test`.
- `SETUP.md` — panduan pemasangan Fase 2 sudah digabung ke sini.
- `docs/SERAH-TERIMA-FASE2.md` *(baru)* — Dokumen ini.

### File yang Sengaja Tidak Diubah
- `frontend/src/config.js`, `frontend/package.json`, `backend/appsscript.json`, `.github/workflows/deploy.yml`, `.gitignore`, `SETUP.md`, `docs/SERAH-TERIMA.md`, `docs/SERAH-TERIMA-FASE1.md`, `tests/fase0.test.js`, `tests/review.test.js`, `tests/fase1.test.js`.

---

## 2. Keputusan & Asumsi yang Diambil
1. **Export Excel `.xlsx` tanpa menambah pustaka npm:** Daripada menambahkan dependensi eksternal (seperti `xlsx` / `exceljs` yang berukuran besar atau memiliki riwayat isu keamanan di versi registry npm lama), dibuat utilitas ringan mandiri di `frontend/src/lib/xlsxExport.js` (~260 baris) yang membangun file `.xlsx` standar OOXML (ZIP metode STORE + CRC32). Dengan demikian `frontend/package.json` tidak berubah dan ukuran bundle tetap kecil.
2. **Privasi keterangan & bukti ditegakkan di backend:** `serializeAbsensiRecord()` tidak menyertakan properti `keterangan` maupun `bukti` pada respons API `absensi.list` ketika peminta bukan pemilik data dan bukan admin.
3. **Satu bukti dapat dipakai lintas baris rentang tanggal:** Ketika pengguna mengisi rentang tanggal (mis. Dinas Luar 3 hari) beserta 1 file surat tugas, file hanya diunggah sekali ke Drive dan `bukti_file_id` ditautkan ke seluruh baris hasil pengisian tersebut. Saat satu tanggal dihapus atau diganti buktinya, `archiveBuktiIfUnused()` memastikan file baru dipindah ke `Arsip` jika tidak lagi dirujuk oleh tanggal lain.
4. **Sisa cuti 2026 → 2027:** Tahun `<= 2026` diperlakukan sebagai saldo awal manual (diisi admin sebagai sisa cuti 2026 per hari ini). Tahun `>= 2027` otomatis dihitung `saldo_cuti_tahunan_default + clamp(sisa tahun sebelumnya, 0, sisa_cuti_maks)`, dan tetap dapat dikoreksi manual atau dikembalikan ke otomatis oleh admin.
5. **Satu baris per orang per tanggal:** Menyimpan tanggal yang sudah pernah diisi akan memperbarui baris yang sama (upsert), bukan membuat baris ganda.
6. **Sinkronisasi akses file bukti saat perubahan peran/status anggota:** Ditangani langsung pada `Anggota.js` melalui `syncAbsensiBuktiAccessForUser()` agar tidak ada bekas akses tersisa saat anggota dinonaktifkan/dihapus atau admin diturunkan perannya.

---

## 3. Yang Belum Dites
Karena kode ditulis tanpa akses eksekusi terminal maupun akun Google pemilik:
- `node --test tests/fase0.test.js tests/review.test.js tests/fase1.test.js tests/fase2.test.js` belum dijalankan secara aktual.
- `npm run build` di folder `frontend/` belum dijalankan.
- `clasp push`, eksekusi `setup()` ulang (termasuk pencabutan akses folder `Absensi - Bukti` dan pengisian 28 hari libur awal), upload bukti absensi nyata, pengecekan izin per file Drive lintas akun, serta pembukaan file hasil export `.xlsx` di Microsoft Excel belum diuji langsung.

---

## 4. Keterbatasan & Catatan untuk Fase Berikutnya
- **Verifikasi daftar hari libur awal:** Daftar 28 hari libur di `backend/Setup.js` belum dicocokkan langsung dengan PDF resmi SKB 3 Menteri 2027 (dan dua tanggal Desember 2026 masih perlu dicek). Admin dapat langsung mengoreksinya lewat tab **Pengaturan Absensi**.
- **Notifikasi email otomatis Google Drive saat `addViewer`:** Seperti pada Fase 0, pemanggilan `file.addViewer()` pada file bukti absensi dapat memicu email pemberitahuan standar dari Google Drive ke pemilik data/admin. Jika ke depan terasa mengganggu, bisa beralih ke Advanced Drive Service (`Drive.Permissions.create` dengan `sendNotificationEmail: false`).
- **Kecepatan sinkronisasi akses bukti bila file sudah ratusan:** Saat admin menurunkan peran admin lain atau menonaktifkan anggota, `syncAbsensiBuktiAccessForUser()` mengiterasi setiap `bukti_file_id` unik di sheet `Absensi` dan memanggil `DriveApp.getFileById()`. Untuk skala 6 orang selama 1–2 tahun masih sangat aman di bawah batas eksekusi Apps Script (6 menit), tetapi perlu dipantau bila jumlah file bukti mencapai ratusan.
- **Dashboard Beranda (Fase 3):** Data `absensi.list` sudah siap dipakai di Fase 3 untuk widget "Siapa di mana hari ini" di Beranda.

---

## 5. Hasil Review & Perbaikan di Claude (7 Desember 2026)
- Saldo 2026: cuti sampai tanggal admin mengisi sisa tidak lagi dipotong dua kali (`computeSaldoCutiUser`).
- Isian rentang menulis baris baru sekaligus (`dbInsertMany`) dan unggah bukti membaca sheet sekali.
- Isian rentang yang mengganti tanggal terisi sekarang memberi tahu jumlahnya.
- Ganti bulan beruntun tidak lagi bisa menampilkan data bulan yang salah.
- Rencana Saya: tabel jadwal tidak lagi memotong tombol Ubah/Isi.
- Percepatan: data terakhir diingat di frontend (`api/client.js`), spreadsheet dibuka sekali per request, halaman detail surat tidak menunggu `surat.list`.
- Simpan terasa langsung: komentar, status, tandai terlaksana, dan hapus tampil sebelum server menjawab (dikembalikan bila ditolak); formulir tertutup begitu server menyimpan, muat ulang di belakang.
- Sudah dijalankan: `node --test tests/*.test.js` (36 lulus), `vite build`, tes tampilan dengan jaringan tiruan, file Excel terbuka di Microsoft Excel.
- Belum dites: Apps Script dan Drive asli.

