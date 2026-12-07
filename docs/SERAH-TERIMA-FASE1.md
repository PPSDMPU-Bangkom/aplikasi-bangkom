# Serah Terima Fase 1 – Persuratan, Disposisi, & Tugas Saya

Dokumen ini melengkapi `docs/SERAH-TERIMA.md` (Fase 0) dengan rangkuman seluruh perubahan pada Fase 1, keputusan teknis, hal yang belum dites, serta keterbatasan untuk bahan review dan Fase 2.

---

## 1. Daftar File Baru & Berubah

### Backend (`backend/` – Google Apps Script)
- `backend/Db.js` *(diubah)* — Menambahkan kolom baru di akhir skema `Surat` (`deadline`, `terlaksana_manual`, `terlaksana_at`, `terlaksana_by`) dan `Disposisi` (`status_by`, `status_at`); menambahkan helper `todayWibYmd`, `isValidYmd`, `getSettingValue`, dan `ensureSheetColumnCapacity` agar pembacaan/penulisan aman terhadap sheet lama.
- `backend/Drive.js` *(diubah)* — Menambahkan `Surat Keputusan`, `Nota Dinas`, dan `Surat Tugas` ke `SHARED_SUBFOLDERS`; menambahkan validasi upload di backend (`validateAndDecodeUpload`, cek ekstensi, MIME, signature header PDF/JPG/PNG, dan ukuran dari `Pengaturan.max_upload_mb`), `uploadSuratFileToDrive` (`<Jenis>/<tahun>/<bulan>/`), `uploadTindakLanjutFileToDrive` (`Tindak Lanjut/<nama aman> [<id singkat>]/`), dan `moveFileToArchive` (ke folder `Arsip` privat).
- `backend/Setup.js` *(diubah)* — Memperbarui `ensureAllSheets` agar menulis judul kolom baru yang masih kosong di baris 1 tanpa mengubah data lama; menghapus seed `format_no_agenda_*` dari `DEFAULT_PENGATURAN` karena penomoran manual.
- `backend/Surat.js` *(baru)* — Handler `surat.list`, `surat.detail`, `surat.create`, `surat.update`, `surat.delete`, `surat.toggleTerlaksana`, `surat.uploadFile`, `surat.deleteFile`, fungsi murni `computeSuratStatus`, cek nomor surat duplikat (peringatan non-blocking), tautan balasan masuk↔keluar, dan penyusunan timeline `riwayat` dari `LogAktivitas`.
- `backend/Disposisi.js` *(baru)* — Handler `disposisi.create`, `disposisi.update`, `disposisi.delete`, `disposisi.updateStatus`, `tindaklanjut.create`, `tindaklanjut.uploadFile`, `komentar.create`, `tugas.list`, serta fungsi murni pemeriksaan hak akses (`assertCanChangeDisposisiStatus`, `assertCanManageDisposisi`) dan pengelompokan Tugas Saya (`classifyTugasGroup`).
- `backend/Main.js` *(diubah)* — Mendaftarkan 14 action baru Fase 1 ke tabel `ROUTES` dan memperbarui info `fase: 1` pada `doGet`.

### Frontend (`frontend/` – Vite + React JS)
- `frontend/src/lib/format.js` *(diubah)* — Menambahkan `formatTanggal`, `todayWibYmd`, `formatUkuranFile`, `validateClientFile`, `readFileAsBase64`, `isPreviewableMime`, serta pembentuk URL Drive (`getDrivePreviewUrl`, `getDriveViewUrl`, `getDriveDownloadUrl`).
- `frontend/src/layout/AppLayout.jsx` *(diubah)* — Memindahkan menu **Persuratan** (`/persuratan`) dan **Tugas Saya** (`/tugas`) ke navigasi aktif; sisanya tetap di grup "Segera hadir".
- `frontend/src/App.jsx` *(diubah)* — Menambahkan route `/persuratan`, `/persuratan/:id`, dan `/tugas`.
- `frontend/src/index.css` *(diubah)* — Menambahkan CSS Fase 1 di bagian akhir file (tab, filter bar, badge status surat/terlambat, layout detail 2 kolom, daftar file, preview iframe, checkbox penerima, timeline riwayat, dan header grup Tugas Saya) tanpa mengubah aturan Fase 0.
- `frontend/src/features/surat/suratConstants.js` *(baru)* — Definisi 5 tab dokumen, pilihan sifat, instruksi cepat disposisi, pilihan bulan, dan pemetaan label/badge status.
- `frontend/src/features/surat/FilePreviewModal.jsx` *(baru)* — Popup pratinjau file Drive (memakai `Modal`) dengan catatan akun Google dan tautan wajib "Buka di Drive" + tombol "Unduh".
- `frontend/src/features/surat/SuratFormModal.jsx` *(baru)* — Modal catat/ubah dokumen untuk 5 jenis (memakai `Modal`), menyembunyikan Tanggal Diterima/Dikirim untuk SK/Nota Dinas/Surat Tugas, mendukung pilih beberapa file saat mencatat (diunggah satu per satu per request).
- `frontend/src/features/surat/SuratPage.jsx` *(baru)* — Halaman daftar Persuratan dengan 5 tab terpisah, pencarian, saringan (status termasuk Belum Terlaksana & Terlambat, tahun, bulan, sifat, PIC), dan urutan (Terbaru / Deadline terdekat).
- `frontend/src/features/surat/SuratDetailPage.jsx` *(baru)* — Halaman detail dokumen lengkap: metadata, tautan balasan, tanda Terlaksana manual (jika tanpa disposisi), file lampiran + pratinjau + hapus, disposisi + ubah status sesuai hak akses + ubah/hapus, laporan tindak lanjut + upload file + tautan surat balasan, komentar, dan timeline riwayat.
- `frontend/src/features/tugas/TugasSayaPage.jsx` *(baru)* — Halaman Tugas Saya dengan 4 kelompok (Terlambat, Mendekati Deadline ≤ 3 hari, Aktif, Selesai) dan tombol cepat ubah status disposisi milik sendiri.

### Pengujian & Dokumentasi
- `tests/fase1.test.js` *(baru)* — 9 kasus uji unit menggunakan `node --test` (meniru pola `tests/review.test.js`).
- `SETUP.md` *(diubah saat review)*: panduan pemasangan dan uji manual Fase 1 digabung ke sini.
- `docs/SERAH-TERIMA-FASE1.md` *(baru)* — Dokumen ini.

### File yang Sengaja Tidak Diubah
- `frontend/src/config.js`, `backend/appsscript.json`, `.github/workflows/deploy.yml`, `.gitignore`, `frontend/package.json`, `docs/SERAH-TERIMA.md`, `tests/fase0.test.js`, `tests/review.test.js`.

---

## 2. Keputusan & Asumsi yang Diambil
1. **Satu kolom status gabungan di tabel Persuratan:** Tanpa disposisi menampilkan *Belum Terlaksana* / *Terlaksana*; dengan disposisi menampilkan *Didisposisi* / *Dalam Proses* / *Terlaksana*. Saringan "Belum Terlaksana" menampilkan semua dokumen dengan `terlaksana === false`.
2. **Aturan Terlambat & Deadline Efektif:** Dokumen ditandai *Terlambat* jika `terlaksana === false` DAN (`deadline dokumen < hari ini WIB` ATAU ada disposisi belum Selesai dengan `deadline < hari ini WIB`). Kolom deadline di daftar menampilkan deadline dokumen, atau jika kosong menampilkan deadline terdekat dari disposisi yang belum Selesai; pengurutan "Deadline terdekat" memakai nilai yang sama (`effective_deadline`).
3. **Deadline Disposisi Baru:** Saat membuka modal Tambah Disposisi, field deadline terisi otomatis mengikuti deadline dokumen dan tetap bisa diubah.
4. **Hak Ubah/Hapus Disposisi & File Lampiran:** Disposisi boleh diubah atau dihapus oleh pembuat disposisi atau admin selama statusnya belum Selesai. File lampiran boleh dihapus (dipindah ke `Arsip`) oleh pencatat dokumen, pengunggah file, atau admin.
5. **Menambahkan Disposisi pada Dokumen yang Sudah Terlaksana Manual:** Jika dokumen sebelumnya ditandai Terlaksana manual lalu diberi disposisi baru, `terlaksana_manual` otomatis di-reset menjadi `false` karena status dokumen kini mengikuti disposisinya.
6. **Penamaan Folder Tindak Lanjut Unik:** Memakai format `<no_agenda atau nomor_surat yang disanitasi> [<8 karakter awal id surat>]` sehingga karakter ilegal Drive dibersihkan dan dua dokumen berbeda dengan nomor sama tidak pernah tercampur.
7. **Upload Bertahap (Satu File per Request):** Saat mencatat dokumen atau laporan tindak lanjut dengan beberapa file, metadata disimpan dulu lalu file diunggah satu per satu per request. Jika salah satu file gagal diunggah, data tetap tersimpan dan user mendapat peringatan file mana yang gagal untuk diunggah ulang.

---

## 3. Yang Belum Dites
Karena kode ditulis tanpa akses eksekusi terminal maupun akun Google pemilik:
- `node --test tests/fase0.test.js tests/review.test.js tests/fase1.test.js` belum dijalankan secara aktual.
- `npm run build` di folder `frontend/` belum dijalankan.
- `clasp push`, eksekusi `setup()` ulang pada spreadsheet produksi, upload file nyata (PDF/gambar/Office), preview iframe Drive, dan perpindahan file ke `Arsip` belum diuji langsung di akun Google bangkom.

---

## 4. Keterbatasan & Catatan untuk Fase Berikutnya
- **Payload Base64 pada Apps Script:** Encoding base64 memperbesar ukuran permintaan sekitar 33% (file 20 MB menjadi ~27 MB teks JSON). Pada koneksi lambat, upload file besar mendekati 20 MB bisa memakan waktu belasan detik atau terkena batas waktu/memori Apps Script (`doPost` / `JSON.parse`). Solusi saat ini: validasi batas ukuran di klien dan backend dari `Pengaturan.max_upload_mb` (default 20 MB) dan satu file per request; jika tim sering mengunggah scan > 10 MB, disarankan mengompres PDF sebelum unggah atau menurunkan `max_upload_mb` di Pengaturan (Fase 5).
- **Preview Drive di Browser Multi-Akun:** Iframe `drive.google.com/file/d/.../preview` memakai akun Google yang sedang aktif sebagai akun default di browser. Jika pengguna login Chrome dengan akun lain yang tidak masuk whitelist, preview bisa meminta izin akses. Sudah diantisipasi dengan catatan jelas dan tombol **Buka di Drive** di setiap baris file dan di dalam modal pratinjau.
- **Pembacaan Riwayat dari `LogAktivitas`:** `buildSuratRiwayat` membaca seluruh baris `LogAktivitas` saat membuka halaman detail dokumen (pola yang sama seperti `terakhir_login` di Fase 0). Masih cepat untuk ratusan hingga beberapa ribu baris, namun perlu dipertimbangkan arsip tahunan atau indeks terpisah bila log sudah sangat besar di masa mendatang.
- **Notifikasi & Email:** Belum dikirim di Fase 1 (dijadwalkan di Fase 3 sesuai aturan).

---

## 5. Perbaikan setelah review (wajib dipertahankan)
- Upload: tipe MIME dari browser **diabaikan**, ditentukan dari ekstensi (`validateAndDecodeUpload(nama, base64, maxMb)`). Yang dipotong 80 karakter hanya nama, bukan ekstensi.
- `surat.update`: tautan balasan lama tidak dicek ulang walau surat masuknya sudah dihapus.
- `surat.delete`: peringatan menyebut nama file yang gagal diarsipkan, dan ditampilkan di halaman daftar.
- Detail dokumen dan Tugas Saya: kerangka muat hanya untuk muatan pertama. Halaman detail diberi `key={id}`; reset `SuratFormModal` hanya bergantung pada `[open, initialData?.id]`.
- Pilih file selalu lewat `components/FileButton.jsx` (bisa di-Tab); jangan pakai input `display: none`.
- Pemberitahuan di dua halaman itu dibungkus `.notice-stack` (menempel saat digulir).
- Setiap laporan punya tombol **Tambah File**.
- Saringan tahun direset saat pindah tab; nama PIC satu per baris.
- Dialog hapus ditutup **setelah** muat ulang selesai (item terhapus tidak bisa diklik lagi).
- "Status diubah …" hanya tampil saat status disposisi `proses`.
- `.modal-box` memakai `overflow-wrap: anywhere` (nama file panjang tidak meluber).
- Sudah diputuskan, dikerjakan di Fase 2: laporan dan komentar boleh **dihapus** pembuatnya atau admin (lihat `docs/RENCANA-FASE2.md`).
