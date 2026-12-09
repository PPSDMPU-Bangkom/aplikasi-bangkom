# Panduan Pemasangan Aplikasi Bangkom

Panduan ini disusun untuk laptop **Windows** yang sudah memiliki **Git** dan **Node.js**. Ikuti langkah secara berurutan dari atas ke bawah.

---

## Bagian 1: Siapkan Repo GitHub

1. Buat repositori baru di GitHub (misalnya bernama `aplikasi-bangkom`, boleh **Public** agar GitHub Pages gratis). Jangan centang pilihan menambah README, .gitignore, atau license.
2. Aktifkan GitHub Pages **sebelum** mengunggah kode:
   - Buka repo di GitHub → **Settings** → **Pages**.
   - Pada bagian **Build and deployment → Source**, pilih **GitHub Actions**.
   - Catat alamat situs Anda nanti: `https://USERNAME_ANDA.github.io/NAMA_REPO_ANDA/`.
3. Atur identitas Git (sekali saja). Karena repo publik, pakai email samaran dari GitHub:
   - Di GitHub: **Settings** (akun) → **Emails** → centang **Keep my email addresses private**, lalu salin alamat yang berakhiran `@users.noreply.github.com`.
   - Di PowerShell:
     ```powershell
     git config --global user.name "USERNAME_ANDA"
     git config --global user.email "ALAMAT_NOREPLY_ANDA"
     ```
4. Buka **PowerShell** di folder proyek lalu unggah kode:
   ```powershell
   git init
   git add .
   git commit -m "Fase 0: fondasi dan kelola anggota"
   git branch -M main
   git remote add origin https://github.com/USERNAME_ANDA/NAMA_REPO_ANDA.git
   git push -u origin main
   ```
   Jika muncul jendela login GitHub, masuk dengan akun Anda.

---

## Bagian 2: Buat Google OAuth Client ID (untuk Login Google)

Gunakan akun Google **bangkom** untuk langkah ini.

1. Buka [Google Cloud Console](https://console.cloud.google.com/).
2. Buat project baru bernama **Aplikasi Bangkom** (klik pemilih project di kiri atas → **New Project**).
3. Di menu kiri, buka **APIs & Services → OAuth consent screen** (atau **Google Auth Platform → Branding / Audience**):
   - Pilih tipe **External** (karena memakai akun Gmail biasa).
   - Isi **App name**: `Aplikasi Bangkom`.
   - Isi **User support email** dan **Developer contact**: email akun bangkom.
   - Simpan sampai selesai.
   - Jika status aplikasi masih **Testing**, tambahkan email 6 anggota di menu **Audience → Test users**, atau klik **Publish App** agar semua anggota yang masuk whitelist bisa login tanpa perlu didaftarkan dua kali di Google Cloud.
4. Buat **Client ID**:
   - Buka **APIs & Services → Credentials → Create Credentials → OAuth client ID**.
   - Application type: **Web application**.
   - Name: `Aplikasi Bangkom Web`.
   - Di **Authorized JavaScript origins**, tambahkan TIGA alamat:
     - `http://localhost` (untuk tes di laptop)
     - `http://localhost:5173` (untuk tes di laptop)
     - `https://USERNAME_ANDA.github.io` (ganti dengan username GitHub Anda, tanpa garis miring di akhir)
   - Kosongkan **Authorized redirect URIs** (tidak dipakai oleh Google Identity Services).
   - Klik **Create**.
5. Salin **Client ID** yang muncul (bentuknya seperti `1234567890-xxxx.apps.googleusercontent.com`). Simpan di Notepad sementara.

---

## Bagian 3: Pasang `clasp` dan Deploy Backend Apps Script

Gunakan akun Google **bangkom** saat login `clasp`.

1. Di PowerShell, pasang `clasp` secara global:
   ```powershell
   npm install -g @google/clasp
   ```
2. Aktifkan Apps Script API di akun bangkom:
   - Buka https://script.google.com/home/usersettings
   - Nyalakan **Google Apps Script API** (ON).
3. Login `clasp` dari PowerShell:
   ```powershell
   clasp login
   ```
   Browser akan terbuka. Pilih akun Google **bangkom** dan klik **Allow**.
4. Masuk ke folder `backend` dan buat proyek Apps Script baru:
   ```powershell
   cd backend
   clasp create-script --type standalone --title "Aplikasi Bangkom Backend"
   ```
   Perintah ini akan membuat file `.clasp.json` (sudah diabaikan oleh `.gitignore`, jadi tidak akan terunggah ke GitHub).

   **Cek:** buka `appsscript.json`. Harus masih ada tulisan `Asia/Jakarta` dan `ANYONE_ANONYMOUS`. Kalau hilang (tertimpa), kembalikan dengan:
   ```powershell
   git checkout -- appsscript.json
   ```
5. Unggah seluruh kode backend ke Apps Script:
   ```powershell
   clasp push
   ```
   Jika ditanya apakah ingin menimpa `appsscript.json`, jawab **y**.
6. Buka proyek di browser:
   ```powershell
   clasp open-script
   ```

---

## Bagian 4: Isi Script Properties & Jalankan `setup()`

Di halaman editor Apps Script yang baru terbuka:

1. Klik ikon roda gigi (**Project Settings**) di menu kiri.
2. Gulir ke bawah ke bagian **Script Properties** → klik **Add script property** dan tambahkan 3 properti berikut:
   - `GOOGLE_CLIENT_ID` → isi Client ID dari Bagian 2.
   - `ADMIN_EMAIL` → isi email Gmail pribadi Anda (sebagai admin pertama).
   - `ADMIN_NAME` → isi nama lengkap Anda.
   - Klik **Save script properties**.
   *(Properti `SESSION_SECRET`, `SPREADSHEET_ID`, dan `ROOT_FOLDER_ID` akan diisi otomatis oleh `setup()`.)*
3. Kembali ke menu **Editor** (ikon `<>` di kiri), buka file `Setup.js`.
4. Di bilah atas, pilih fungsi **`setup`** lalu klik **Run**.
5. Saat diminta izin (Authorization required):
   - Klik **Review permissions** → pilih akun Google **bangkom**.
   - Jika muncul layar *"Google hasn't verified this app"*, klik **Advanced → Go to Aplikasi Bangkom Backend (unsafe) → Allow**.
6. Tunggu hingga selesai. Di bagian **Execution log** akan muncul `Setup selesai: {"status":"OK", ...}`.
   - Bagian `aksesDriveGagal` harus kosong (`[]`). Kalau ada isinya, perbaiki email yang disebut lalu jalankan `setup()` lagi.
   - Kalau muncul pesan folder **sudah dibagikan**: di Drive akun bangkom sudah ada folder `Aplikasi Bangkom` yang di-share. Hapus akses berbaginya (atau ganti namanya), lalu jalankan `setup()` lagi.
7. Cek Google Drive akun bangkom: sekarang sudah ada folder **`Aplikasi Bangkom`** berisi spreadsheet **`Database Bangkom`**, folder **`Arsip`**, dan 7 subfolder file.

---

## Bagian 5: Deploy Backend sebagai Web App

1. Di editor Apps Script, klik **Deploy → New deployment** di kanan atas.
2. Klik ikon roda gigi di sebelah *Select type* → pilih **Web app**.
3. Isi:
   - Description: `Fase 0`
   - Execute as: **Me** (akun bangkom)
   - Who has access: **Anyone**
4. Klik **Deploy**.
5. Salin **Web app URL** yang muncul (berakhiran `/exec`).

*(Catatan: Setiap kali Anda mengubah kode backend di masa depan dan menjalankan `clasp push`, buat versi baru lewat **Deploy → Manage deployments → Edit (ikon pensil) → New version → Deploy** agar URL-nya tidak berubah.)*

---

## Bagian 6: Hubungkan Frontend & Terbitkan ke GitHub Pages

1. Buka file `frontend/src/config.js` di komputer Anda, lalu isi:
   ```javascript
   export const API_URL = 'TEMPEL_WEB_APP_URL_DARI_BAGIAN_5';
   export const GOOGLE_CLIENT_ID = 'TEMPEL_CLIENT_ID_DARI_BAGIAN_2';
   ```
2. Tes dulu di komputer lokal:
   ```powershell
   cd frontend
   npm install
   npm run dev
   ```
   Buka `http://localhost:5173` di browser dan coba masuk dengan akun Google admin.
3. Jika sudah berjalan baik, kirim perubahan `config.js` ke GitHub agar otomatis tayang di GitHub Pages:
   ```powershell
   git add frontend/src/config.js
   git commit -m "Isi konfigurasi API dan Google Client ID"
   git push
   ```
4. Cek tab **Actions** di repo GitHub Anda. Setelah centang hijau, buka alamat GitHub Pages Anda.

---

# Pembaruan Fase 1 (Persuratan, Disposisi, Tugas Saya)

Kerjakan sesudah Fase 0 berjalan. `frontend/src/config.js`, `appsscript.json`, dan pengaturan Google Cloud **tidak berubah**. Urutannya penting: backend dulu, baru tampilan.

## Langkah 1: Cek di laptop

Di PowerShell, dari folder utama proyek:

```powershell
node --test tests/*.test.js
```

Semua tes harus lulus (`fail 0`).

## Langkah 2: Kirim backend baru

```powershell
cd backend
```
```powershell
clasp push -f
```
```powershell
clasp open-script
```

## Langkah 3: Jalankan `setup()` lagi

1. Di editor Apps Script, buka file **Setup.gs**.
2. Pilih fungsi **setup** di bilah atas, lalu klik **Run**.
3. Tunggu sampai **Execution log** menampilkan `Setup selesai` dengan `"totalSharedSubfolders":10` dan `"aksesDriveGagal":[]`.

Aman untuk data lama: hanya menambah 3 subfolder Drive (Surat Keputusan, Nota Dinas, Surat Tugas) dan judul kolom baru di sheet `Surat` serta `Disposisi`.

## Langkah 4: Perbarui Web App (URL tetap sama)

1. Klik **Deploy → Manage deployments**.
2. Klik ikon pensil pada deployment yang sudah ada. Jangan membuat deployment baru.
3. Pada **Version**, pilih **New version**, isi keterangan `Fase 1`, klik **Deploy**.
4. Buka URL Web App di tab baru. Harus tampil `"fase":1`.

## Langkah 5: Tayangkan tampilan

Kembali ke folder utama proyek:

```powershell
cd ..
```
```powershell
git add -A
```
```powershell
git commit -m "Fase 1: persuratan, disposisi, dan Tugas Saya"
```
```powershell
git push
```

Tunggu tab **Actions** di GitHub centang hijau, lalu buka situsnya dan tekan `Ctrl+Shift+R` sekali.

## Langkah 6: Cara mengetes

#### 1. Menu & 5 Tab Persuratan
1. Masuk ke aplikasi. Pastikan menu **Persuratan** dan **Tugas Saya** sudah aktif di sidebar.
2. Buka **Persuratan**. Pastikan ada 5 tab terpisah: **Surat Masuk**, **Surat Keluar**, **SK**, **Nota Dinas**, dan **Surat Tugas**.
3. Di tab **Surat Masuk**, klik **Catat Surat Masuk**:
   - Isi nomor surat manual, tanggal surat, tanggal diterima, asal surat, perihal, deadline (coba isi tanggal kemarin untuk menguji tanda Terlambat), dan pilih 1 file PDF atau gambar.
   - Klik **Simpan Dokumen**. Pastikan dokumen muncul di daftar dengan status **Belum Terlaksana** dan tanda **Terlambat**.
4. Coba catat satu **Surat Masuk** lagi dengan **nomor surat yang sama** pada tahun yang sama. Pastikan muncul peringatan duplikat (kuning), tetapi dokumen **tetap tersimpan**.
5. Coba catat satu **SK** atau **Nota Dinas**: pastikan kolom Tanggal Diterima/Dikirim tidak muncul dan Asal/Tujuan boleh dikosongkan.

#### 2. Saringan & Urutan Daftar
1. Uji kotak pencarian, saringan **Belum Terlaksana**, **Terlambat**, tahun, bulan, sifat, dan PIC.
2. Ubah urutan ke **Urut: Deadline terdekat** dan pastikan dokumen dengan deadline lebih awal berada di atas.

#### 3. Halaman Detail, File, & Tanda Terlaksana Manual
1. Klik **Detail** pada salah satu dokumen tanpa disposisi.
2. Klik **Pratinjau** pada file lampiran. Pastikan muncul pratinjau Drive beserta tombol **Buka di Drive** dan **Unduh**.
3. Cek Google Drive akun bangkom: pastikan file tersimpan di `Aplikasi Bangkom/<Jenis>/<tahun>/<bulan>/`.
4. Klik **Tandai Terlaksana** di kanan atas. Pastikan status berubah menjadi **Terlaksana** dan tercatat nama pelaku beserta waktunya. Coba klik **Batalkan Terlaksana**.

#### 4. Disposisi, Hak Akses Selesai, & Laporan Tindak Lanjut
1. Di halaman detail dokumen, klik **Tambah Disposisi**:
   - Pastikan kolom **Deadline** otomatis terisi dari deadline dokumen dan tetap bisa diubah.
   - Pilih 1 anggota lain (misal Anggota B) dan simpan.
   - Pastikan tombol **Tandai Terlaksana** manual di kanan atas hilang (status dokumen sekarang mengikuti disposisi: **Didisposisi**).
2. Masih dengan akun Anda (bukan penerima disposisi):
   - Klik **Mulai Proses** → harus berhasil (status berubah menjadi **Proses** dan dokumen menjadi **Dalam Proses**).
   - Pastikan tombol **Tandai Selesai** tidak muncul untuk disposisi milik orang lain.
   - Klik **Tambah Laporan**, tulis uraian dan unggah 1 file lampiran. Cek di Drive bahwa file masuk ke `Aplikasi Bangkom/Tindak Lanjut/<nomor agenda atau nomor surat> [<id singkat>]/`.
3. Masuk menggunakan akun **Anggota B** (penerima disposisi):
   - Buka menu **Tugas Saya**. Pastikan disposisi muncul di kelompok yang sesuai (**Terlambat**, **Mendekati Deadline**, atau **Aktif**).
   - Klik **Selesai** (dari Tugas Saya atau dari detail dokumen) → harus berhasil, dan status dokumen berubah menjadi **Terlaksana**.
   - Coba klik **Buka Kembali** → harus berhasil kembali ke **Proses**.

#### 5. Komentar, Riwayat, & Hapus (Soft Delete)
1. Kirim komentar di kolom kanan halaman detail dan pastikan langsung muncul.
2. Cek panel **Riwayat Aktivitas**: pastikan urutan kejadian (catat, unggah file, disposisi, ubah status, laporan, komentar) tercatat lengkap.
3. Uji hak hapus:
   - Login sebagai anggota lain (bukan pencatat dokumen dan bukan admin) → tombol **Hapus** dokumen tidak muncul.
   - Login sebagai pencatat dokumen atau admin → klik **Hapus** dokumen, konfirmasi di dialog.
   - Pastikan dokumen hilang dari daftar dan file lampirannya berpindah ke folder `Aplikasi Bangkom/Arsip` di Drive.

### 6. Hal yang diperbaiki saat review
1. Unggah file dengan nama sangat panjang (lebih dari 80 karakter) dan satu file Word atau Excel: keduanya harus berhasil.
2. Di halaman detail, gulir ke bawah lalu ubah status disposisi: halaman tidak boleh kosong atau loncat ke atas, dan pemberitahuan tetap terlihat.
3. Pada sebuah laporan tindak lanjut, klik **Tambah File** (dipakai juga kalau unggahan laporan sebelumnya gagal).
4. Tekan `Tab` sampai tombol **Unggah File** bergaris biru, lalu tekan `Enter`: jendela pilih file harus muncul.

---

# Pembaruan Fase 2 (Absensi)

Tidak ada pustaka npm baru dan tidak ada perubahan pada `config.js` maupun `appsscript.json`.

## Langkah 1: Memasang Kode Baru di Komputer

1. Pastikan tes otomatis berjalan lancar di PowerShell (dari folder utama proyek):
   ```powershell
   node --test tests/*.test.js
   ```
   Semua tes harus menunjukkan status **pass**.
2. Pastikan build frontend tidak ada kesalahan:
   ```powershell
   cd frontend
   npm run build
   cd ..
   ```

---

## Langkah 2: Mengunggah Backend ke Google Apps Script

1. Masuk ke folder `backend` lalu dorong perubahan lewat `clasp`:
   ```powershell
   cd backend
   clasp push
   cd ..
   ```
2. Buka editor Google Apps Script (akun Google bangkom).
3. **Jalankan fungsi `setup()` sekali** dari menu fungsi di bagian atas editor, lalu klik **Run**.
   Langkah ini aman dijalankan ulang dan akan otomatis melakukan tiga hal penting:
   - Menambahkan 3 judul kolom baru (`bukti_nama`, `bukti_mime`, `bukti_ukuran`) di akhir sheet `Absensi` tanpa menyentuh data lama.
   - Mengisi 28 hari libur awal (Desember 2026 dan tahun 2027) ke sheet `HariLibur` jika sheet tersebut masih kosong.
   - **Mencabut akses berbagi** yang sebelumnya terlanjur diberikan pada folder Drive `Absensi - Bukti`, sehingga folder itu menjadi privat dan file bukti di dalamnya hanya dibagikan ke pemilik data dan admin aktif.
4. Periksa **Execution log** setelah `setup()` selesai. Pastikan muncul `"status":"OK"` dan cek bagian `"absensiBuktiAksesDicabut"`.
5. **Perbarui versi Web App** agar endpoint baru aktif:
   - Di editor Apps Script, klik **Deploy** → **Manage deployments**.
   - Klik ikon pensil (**Edit**) pada deployment yang sedang aktif (jangan buat deployment baru agar URL `API_URL` tidak berubah).
   - Pada bagian **Version**, pilih **New version**, isi deskripsi mis. `Fase 2 - Absensi`, lalu klik **Deploy**.
   - Verifikasi cepat: buka URL Web App di browser, pastikan respons menampilkan `"fase":2`.

---

## Langkah 3: Memublikasikan Frontend ke GitHub Pages

1. Dari folder utama proyek, simpan dan dorong perubahan ke GitHub:
   ```powershell
   git status
   git add .
   git commit -m "Fase 2: modul absensi dan hapus laporan/komentar"
   git push
   ```
2. Tunggu GitHub Actions selesai mem-build dan memperbarui GitHub Pages (biasanya 1–2 menit).

---

## Langkah 4: Langkah Pertama Setelah Online (Khusus Admin)

1. Masuk sebagai **Admin**, lalu buka menu **Absensi** → tab **Pengaturan Absensi**.
2. Di bagian **Saldo Cuti Anggota — Tahun 2026**, klik **Isi / Ubah** pada tiap anggota untuk memasukkan **sisa cuti 2026 per hari ini**.
3. Pindahkan pilihan tahun ke **Tahun 2027** untuk memastikan saldo 2027 otomatis terhitung (`12 + sisa 2026`, maksimal 6 hari). Jika perlu koreksi khusus, gunakan tombol **Koreksi**.
4. Di bagian **Hari Libur Nasional & Cuti Bersama**, periksa daftar libur 2026–2027 (terutama 24–25 Desember 2026 dan tanggal 2027 agar sesuai SKB 3 Menteri resmi). Ubah atau tambah jika ada perubahan.

---

## Langkah 5: Cara Mengetes Manual (Langkah demi Langkah)

### A. Pengisian Rencana Kehadiran & Saldo Cuti

Saldo 2026 hanya berkurang oleh cuti bertanggal **sesudah** hari admin mengisi sisa cuti, jadi untuk mengetes pemotongan pakai tanggal besok atau sesudahnya.

1. Buka **Absensi** → tab **Rencana Saya**.
2. Coba isi **Satu Tanggal** (hari kerja) dengan status **WFO** → pastikan muncul di daftar sebelah kanan dan di tab **Kalender Tim**.
3. Coba mode **Rentang Tanggal / Rutin**:
   - Pilih rentang 1 bulan, centang hari **Jum**, status **WFH** → pastikan hanya hari Jumat yang merupakan hari kerja yang terisi (Jumat tanggal merah otomatis dilewati).
   - Pilih rentang yang melewati Sabtu/Minggu atau 24–25 Desember, status **Dinas Luar**, lalu centang **Termasuk hari libur** → pastikan tanggal merah/akhir pekan ikut tersimpan.
4. Coba isi **Cuti → Tahunan** melebihi sisa saldo → pastikan muncul **peringatan kuning**, tetapi data **tetap bisa disimpan** dan sisa saldo berkurang (menjadi minus).
5. Coba isi **Cuti → Alasan Penting** → pastikan sisa saldo Cuti Tahunan **tidak** berkurang.
6. Coba ubah status pada **tanggal yang sudah lewat** → pastikan berhasil tersimpan dan tercatat di sheet `LogAktivitas`.

### B. Privasi Bukti & Keterangan (Uji dengan 2 Akun: Admin & Anggota Biasa)
1. Masuk sebagai **Anggota A**, isi absensi **Sakit** disertai **keterangan** dan **upload file bukti** (PDF/JPG/PNG).
2. Masuk sebagai **Anggota B** (bukan admin):
   - Buka **Kalender Tim** → status `SKT` milik Anggota A terlihat.
   - Klik sel milik Anggota A → keterangan dan file bukti **tidak muncul**, ada pesan bahwa keterangan dan bukti hanya untuk pemilik data dan admin.
   - Coba buka folder `Aplikasi Bangkom` / `Absensi - Bukti` di Google Drive Anggota B → tidak boleh bisa diakses.
3. Masuk sebagai **Admin**:
   - Klik sel milik Anggota A di **Kalender Tim** → keterangan muncul, tombol **Pratinjau** dan **Buka di Drive** pada file bukti bisa dibuka.
   - Ubah status Anggota A dari modal tersebut → pastikan tersimpan dan tercatat di `LogAktivitas`.

### C. Rekap, Export Excel, dan Cetak/PDF
1. Buka tab **Rekap**.
2. Pastikan hari kerja yang belum diisi dihitung pada kolom **Belum Diisi** (tidak dianggap WFO).
3. Klik **Export Excel (.xlsx)** → buka file unduhan di Microsoft Excel atau Google Sheets. Pastikan terdapat 2 sheet: **Ringkasan** dan **Harian**.
4. Klik **Cetak / Simpan PDF** → pastikan sidebar dan tombol navigasi tersembunyi di pratinjau cetak, dan tabel tersusun rapi mendatar (landscape).

### D. Sisa Fase 1: Hapus Laporan Tindak Lanjut & Komentar
1. Buka salah satu dokumen di **Persuratan**.
2. Tambah 1 laporan tindak lanjut (dengan lampiran file) dan 1 komentar memakai **Akun A**.
3. Masuk sebagai **Akun B** (anggota biasa) → tombol **Hapus** tidak muncul pada laporan dan komentar milik Akun A.
4. Masuk kembali sebagai **Akun A** (atau **Admin**) → klik **Hapus** pada laporan dan komentar, konfirmasi di dialog → keduanya hilang dari halaman, file laporan berpindah ke folder `Arsip` di Drive, dan muncul entri penghapusan di **Riwayat Aktivitas**.

---

# Akun yang dipakai (sejak 7 Desember 2026)

| Bagian | Nilai |
|---|---|
| Akun Google pemilik data | bangkom.ppsdmpu@gmail.com |
| GitHub | https://github.com/PPSDMPU-Bangkom/aplikasi-bangkom |
| Alamat situs | https://ppsdmpu-bangkom.github.io/aplikasi-bangkom/ |
| Project Google Cloud | `aplikasi-bangkom-517010` |
| Project Apps Script | "Aplikasi Bangkom Backend" |
| Folder Drive | "Aplikasi Bangkom" |

Script ID Apps Script tersimpan di `backend/.clasp.json` (tidak ikut ke GitHub). Alamat Web App ada di `frontend/src/config.js`.

## Kalau muncul "Anda tidak memiliki izin untuk mengakses dokumen yang diminta"

Penyebab yang pernah terjadi: **penyimpanan Google Drive akun pemilik data penuh**. Saat penuh, data masih bisa dibaca tetapi tidak bisa disimpan, dan Gmail akun itu juga tidak bisa menerima email.

1. Login sebagai akun pemilik data, lalu buka https://drive.google.com/drive/quota.
2. Kalau terpakai melebihi batas, kosongkan file besar (unduh dulu sebagai cadangan), lalu **kosongkan Sampah**, atau tambah penyimpanan.
3. Jalankan ulang `setup()`.

Semua file yang diunggah lewat aplikasi ikut memakai jatah akun ini, jadi cek penyimpanannya sesekali.

# Unggah file berjalan di latar belakang

Setelah menekan Simpan, formulir langsung tertutup dan file dikirim menyusul. Progresnya terlihat di pojok kanan bawah.

1. Selama tulisan **Mengunggah ...** masih tampil, jangan tutup atau muat ulang tab. Pindah menu di dalam aplikasi boleh.
2. Kalau muncul kotak merah **gagal diunggah**, datanya sudah tersimpan tetapi filenya belum. Klik tautan **Unggah ulang di ...**, lalu pilih filenya lagi.
3. Untuk bukti absensi: buka tanggal yang disebut di kotak merah, pilih file bukti, lalu simpan.
4. Cara mengetes: catat surat dengan 1 file besar, pindah ke menu Beranda, tunggu tulisan **1 file selesai diunggah**, lalu buka surat itu dan cek filenya ada.


---

# Pindah ke Supabase

Sedang dikerjakan di cabang `pindah-supabase`. Situs yang tayang **belum berubah**.
Rancangan: `docs/RENCANA-PINDAH-SUPABASE.md`.

## A. Pengaturan di dashboard (Anda sendiri yang mengklik)

Dikerjakan dua kali: sekarang untuk proyek uji `bangkom-uji-coba`, nanti untuk proyek asli.
Jangan menyalin *client secret* atau kunci rahasia ke chat, file proyek, atau repo.

### A1. Ambil Client Secret Google

1. Masuk Google Cloud Console dengan akun bangkom, pilih project `aplikasi-bangkom-517010`.
2. Buka **Google Auth Platform → Clients**.
3. Klik client web yang Client ID-nya sama dengan yang ada di `frontend/src/config.js`.
4. Di bagian **Client secrets**, klik **Add secret**, lalu salin nilainya.
   Nilai hanya ditampilkan sekali; langsung tempel di langkah A2.

### A2. Nyalakan login Google di Supabase

1. Buka https://supabase.com/dashboard, pilih proyeknya.
2. Menu **Authentication → Sign In / Providers → Google**, nyalakan.
3. **Client IDs**: tempel Client ID dari `frontend/src/config.js`.
4. **Client Secret**: tempel nilai dari A1.
5. **Skip nonce checks**: biarkan **mati**.
6. Klik **Save**.

### A3. Matikan login email

1. Masih di **Sign In / Providers**, buka **Email**, matikan **Enable Email provider**, **Save**.
2. Pengaturan **Allow new users to sign up** biarkan **menyala** (penyaringnya langkah A4).

### A4. Pasang penjaga pendaftaran

1. Menu **Authentication → Hooks** (Auth Hooks) → **Add hook** → **Before User Created**.
2. Jenis: **Postgres**. Schema: `public`. Function: `hook_sebelum_user_dibuat`.
3. Nyalakan, lalu **Create hook**.

Hasilnya: akun Supabase hanya bisa dibuat untuk email yang terdaftar sebagai anggota aktif.

### A5. Amankan akun dan bersihkan sisa uji

1. Klik foto profil dashboard → **Account preferences → Security**, aktifkan verifikasi dua langkah (MFA).
2. Khusus proyek uji: menu **Edge Functions → uji-kecepatan → Delete function**.

## B. Menjalankan tes di laptop

Sekali saja:

```powershell
npm install
```

```powershell
npm install --prefix frontend
```

Setiap mau mengecek:

```powershell
npm test
```

## C. Apps Script berkas (urusan file Drive)

Apps Script ini hanya mengunggah file, mengatur akses folder, dan memindahkan file ke Arsip.
Proyek ujinya **terpisah** dari Apps Script yang sedang tayang, dan memakai folder Drive
tersendiri: **Aplikasi Bangkom - Uji Coba**. Folder asli tidak disentuh.

### C1. Buat proyek dan kirim kode (dikerjakan Claude setelah Anda izinkan)

`clasp` harus sedang login dengan akun bangkom.

```powershell
cd "C:\Users\stefa\Desktop\Aplikasi Bangkom\berkas"
```

```powershell
clasp create --type webapp --title "Aplikasi Bangkom Berkas - Uji"
```

Perintah di atas bisa menimpa `appsscript.json`. Kembalikan dulu, baru kirim:

```powershell
git checkout -- appsscript.json
```

```powershell
clasp push --force
```

### C2. Isi Script Properties (Anda sendiri)

1. Buka https://script.google.com dengan akun bangkom, pilih **Aplikasi Bangkom Berkas - Uji**.
2. Klik ikon roda gigi **Project Settings** → bagian **Script Properties** → **Add script property**.
3. Tambahkan tiga baris:

| Property | Isi |
|---|---|
| `SUPABASE_URL` | `https://bmgnrpvehrxnsjyspgzz.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | Supabase → **Project Settings → API Keys** → **Publishable key** |
| `SUPABASE_SECRET_KEY` | Halaman yang sama → **Secret keys** (diawali `sb_secret_`) |

4. Klik **Save script properties**.

Kunci rahasia (`sb_secret_...`) hanya ditempel di sini. Jangan di chat, file proyek, atau repo.
Jangan membuat `ROOT_FOLDER_ID` sendiri; langkah C3 yang mengisinya.

### C3. Siapkan folder dan jadwal (Anda sendiri)

1. Klik ikon **Editor** (`< >`), buka file `Drive.gs`.
2. Di bagian atas, pilih fungsi **siapkanUjiCoba** → klik **Run**.
3. Muncul permintaan izin: pilih akun bangkom, lalu setujui.
4. Buka file `Rapikan.gs`, pilih fungsi **pasangPemicu** → **Run**.
5. Cek Drive akun bangkom: ada folder **Aplikasi Bangkom - Uji Coba** berisi subfolder.

### C4. Terbitkan sebagai Web App (dikerjakan Claude)

```powershell
clasp create-deployment --description "uji"
```

Alamat `https://script.google.com/macros/s/<ID>/exec` lalu diisikan ke `BERKAS_URL`
di `frontend/src/config.js`.

### Yang perlu diketahui

- Akses folder bersama dan file bukti **diatur aplikasi**. Orang yang Anda tambahkan manual di Drive
  (di luar daftar anggota aktif) akan dicabut lagi paling lambat satu jam kemudian.
- File yang dihapus di aplikasi pindah ke **Arsip** paling lambat satu jam kemudian, tidak dihapus permanen.

## D. Cadangan dan pemulihan

Bagian ini menjelaskan cara kerja cadangan otomatis data aplikasi, cara memulihkan data jika suatu saat diperlukan, dan cara mengaktifkan kembali layanan Supabase apabila sempat dijeda.

### 1. Apa yang dicadangkan dan di mana letaknya?
- **Isi cadangan:** Seluruh data di database Supabase (daftar anggota, persuratan, disposisi, tindak lanjut, komentar, absensi, saldo cuti, hari libur, pengaturan, log aktivitas, dan daftar catatan file Drive). Data sesi login sementara tidak ikut dicadangkan karena pengguna cukup masuk ulang.
- **Lokasi penyimpanan:** Di Google Drive milik akun pengelola, di dalam **Folder Utama Aplikasi** → subfolder **`Cadangan`**.
- **Format nama file:** `cadangan-YYYY-MM-DD.json` (contoh: `cadangan-2026-12-08.json`), dibuat otomatis setiap hari pukul **01.00 WIB**.
- **Pembersihan otomatis:** File cadangan yang berumur lebih dari **30 hari** otomatis dipindahkan ke Sampah Google Drive agar penyimpanan tidak penuh.
- **Keamanan:** Folder `Cadangan` wajib bersifat **Privat (Hanya pemilik)**. Jika folder tersebut terdeteksi dibagikan ke orang lain, proses cadangan otomatis berhenti dan mencatat peringatan demi menjaga kerahasiaan data.

### 2. Mengaktifkan pemicu otomatis (sekali saja saat pemasangan)
1. Buka proyek **Apps Script** untuk berkas Drive.
2. Di bilah atas editor, pilih fungsi **`pasangPemicu`**, lalu klik tombol **Jalankan (Run)**.
3. Pastikan di menu **Pemicu (Triggers / ikon jam)** sebelah kiri muncul dua jadwal:
   - `rapikanTiapJam` (setiap 1 jam)
   - `cadanganHarian` (setiap hari pukul 01.00–02.00 WIB)

### 3. Cara memindahkan data pertama kali dari Spreadsheet lama
1. Pastikan database Supabase baru masih **kosong** (belum ada baris di tabel `bk.anggota`).
2. Buka **Apps Script** → **Setelan Proyek (Project Settings)** → **Properti Skrip (Script Properties)**, lalu tambahkan properti:
   - `SPREADSHEET_ID`: isi dengan ID file Google Spreadsheet lama.
3. Kembali ke **Editor**, pilih fungsi **`pindahkanDariSpreadsheet`**, lalu klik **Jalankan**.
4. Lihat bagian **Log Eksekusi** di bawah untuk memastikan jumlah baris dari setiap sheet berhasil masuk ke database. (Skrip ini hanya membaca Spreadsheet dan tidak mengubah data lama Anda).

### 4. Cara memulihkan data dari file cadangan ke database kosong
Pemulihan hanya dapat dilakukan ke database yang **belum berisi data anggota** agar tidak menimpa data yang sedang berjalan.

1. Siapkan database Supabase baru yang kosong dan jalankan seluruh file migrasi SQL (`0001` sampai `0009`).
   Isi Script Properties `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` dan
   `frontend/src/config.js` dengan milik database baru, lalu ulangi pengaturan dashboard (bagian A).
   Minta bantuan Claude untuk langkah ini.
2. Buka folder **`Cadangan`** di Google Drive, klik kanan pada file `cadangan-YYYY-MM-DD.json` yang ingin dipulihkan → **Bagikan** → **Salin link**.
3. Ambil **ID File** dari link tersebut (bagian acak di antara `/d/` dan `/view`, contoh: `1AbCdEfGhIjKlMnOpQrStUvWxYz`).
4. Buka proyek **Apps Script**, lalu di salah satu file (atau buat fungsi sementara) panggil:
   ```javascript
   function jalankanPemulihan() {
     pulihkanDariFile('TEMPEL_ID_FILE_CADANGAN_DI_SINI');
   }
   ```
5. Pilih **`jalankanPemulihan`** di bilah atas lalu klik **Jalankan**.
6. Periksa **Log Eksekusi** untuk melihat ringkasan jumlah data yang berhasil dipulihkan. Setelah selesai, jalankan **`sinkronAkses`** agar hak akses folder dan file di Google Drive kembali selaras dengan database.

### 5. Cara menghidupkan kembali proyek Supabase yang dijeda (Paused)
Pada paket gratis Supabase, proyek akan otomatis dijeda (*paused*) apabila tidak ada aktivitas selama 7 hari berturut-turut. Karena aplikasi ini memiliki jadwal otomatis setiap jam (`rapikanTiapJam`) dan setiap hari (`cadanganHarian`), proyek seharusnya tetap aktif. Namun jika suatu saat proyek sempat dijeda:

1. Buka [https://supabase.com/dashboard](https://supabase.com/dashboard) dan masuk dengan akun pengelola.
2. Pilih proyek **Aplikasi Bangkom**.
3. Jika muncul status **Project is paused**, klik tombol hijau **Restore project** (atau **Unpause**).
4. Tunggu sekitar **1–2 menit** hingga status proyek berubah menjadi **Active / Healthy**. Tidak ada data yang hilang saat proyek dijeda.
5. Setelah aktif kembali, buka halaman aplikasi di browser dan muat ulang (*refresh*) untuk memastikan aplikasi sudah bisa diakses normal.

## E. Email pemberitahuan

Yang dikirim dari akun bangkom: disposisi baru, komentar/laporan baru, serta pengingat tenggat
(3 hari dan 1 hari sebelumnya, hari pertama terlambat, lalu tiap Senin). Beberapa pemberitahuan
untuk satu orang digabung jadi satu email. Pengingat agenda menyusul bersama fitur Agenda.

**Perhatian:** setelah langkah E3, email sungguhan terkirim ke alamat anggota yang ada di database.
Di uji coba, pastikan daftar anggotanya hanya berisi alamat yang memang boleh menerima email.

### E1. Kirim kode terbaru (dikerjakan Claude setelah Anda izinkan)

```powershell
cd "C:\Users\stefa\Desktop\Aplikasi Bangkom\berkas"
```

```powershell
clasp push --force
```

### E2. Isi alamat aplikasi (Anda sendiri, boleh dilewati)

1. Buka https://script.google.com dengan akun bangkom, pilih proyek berkas.
2. **Project Settings** → **Script Properties** → **Add script property**.
3. Property `APP_URL`, isinya alamat aplikasi (alamat GitHub Pages), lalu **Save script properties**.

Tanpa `APP_URL`, email tetap terkirim tetapi tidak berisi tautan.

### E3. Beri izin dan pasang jadwal (Anda sendiri)

1. Klik ikon **Editor** (`< >`), buka file `Rapikan.gs`.
2. Pilih fungsi **pasangPemicu** → **Run**.
3. Muncul permintaan izin baru (mengirim email): pilih akun bangkom, lalu setujui.
4. Klik ikon jam **Triggers**: harus ada empat jadwal, termasuk `kirimEmailTertunda`
   (tiap 10 menit) dan `pengingatPagi` (sekitar pukul 07.00).

### E4. Cara mengetes

1. Dari akun anggota kedua, beri komentar pada surat yang Anda catat.
2. Tunggu paling lama 10 menit, lalu cek kotak masuk Anda (juga folder spam).
3. Di menu **Profil**, matikan **Komentar dan laporan**, ulangi: email tidak datang,
   tetapi pemberitahuan di aplikasi tetap muncul.

### Batas yang perlu diketahui

- Akun Gmail biasa bisa mengirim sekitar 100 penerima per hari; 5 disisakan untuk pengingat pagi.
- Email yang gagal tidak diulang otomatis (supaya tidak ada yang menerima dua kali).
  Pemberitahuannya tetap ada di aplikasi.
- Pemberitahuan yang lebih dari 3 hari belum terkirim tidak dikirim lagi.

## F. Agenda & Notulen

Isi fitur: daftar dan kalender kegiatan, peserta, tautan surat undangan, notulen (satu per kegiatan),
unggah file dan foto, pengingat email H-1 untuk peserta, serta tombol **Isi Dinas Luar**.
Agenda ikut dalam cadangan harian.

### F1. Perbarui Apps Script (dikerjakan Claude setelah Anda izinkan)

Unggah file notulen baru bisa dipakai setelah kode berkas dikirim dan Web App diperbarui.

```powershell
cd "C:\Users\stefa\Desktop\Aplikasi Bangkom\berkas"
```

```powershell
clasp push --force
```

```powershell
clasp update-deployment ID_DEPLOYMENT_UJI --description "agenda"
```

`ID_DEPLOYMENT_UJI` dilihat dengan `clasp list-deployments` (yang bertanda versi angka, bukan `@HEAD`).
Tidak perlu izin baru dan tidak perlu menjalankan `pasangPemicu` lagi.

### F2. Cara mengetes

1. Menu **Agenda & Notulen** → **Tambah kegiatan**, tanggal besok, centang diri sendiri sebagai peserta
   dan **Kegiatan di luar kantor**. Setelah disimpan, muncul tawaran mengisi **Dinas Luar**.
2. Cek menu **Absensi**: tanggal itu berstatus Dinas Luar.
3. Di halaman kegiatan: tulis notulen, unggah satu PDF dan satu foto, lalu buka pratinjaunya.
4. Hapus salah satu file: paling lama satu jam kemudian file itu pindah ke folder **Arsip** di Drive.
5. Besok paginya (sekitar pukul 07.00) peserta menerima pengingat. Untuk mengetes tanpa menunggu,
   buat kegiatan bertanggal besok lalu jalankan fungsi `pengingatPagi` di Apps Script (`Email.gs`).

## G. Dokumen, Regulasi, Kontak, Pencarian, Pengaturan, dan HP

### G1. Perbarui database (dikerjakan Claude di proyek uji coba)

File `supabase/migrations/0014_pustaka.sql` dijalankan sekali, setelah 0001 sampai 0013.

### G2. Perbarui Apps Script (dikerjakan Claude setelah Anda izinkan)

Dibutuhkan untuk unggah file dokumen dan regulasi, unggah notulen, serta mengembalikan file milik data
yang dipulihkan. Perintahnya sama dengan **F1**; cukup sekali untuk F dan G.

### G3. Cara mengetes

1. **Bank Dokumen** → **Tambah dokumen** → simpan → **Upload versi baru**. Unggah file kedua:
   file pertama tetap ada sebagai Versi 1.
2. **Pustaka Regulasi**: tambah satu regulasi berstatus **Diganti**, isi "Diganti oleh", lalu saring
   menurut tahun dan status.
3. **Buku Kontak**: tambah kontak dengan nomor HP dan email, lalu tekan tombol telepon, WhatsApp, dan email dari HP.
4. Kotak **Cari di semua data**: ketik sebagian judul data di atas.
5. Akun admin → **Pengaturan**: tambah satu kategori, simpan, lalu pastikan muncul di form.
6. Hapus satu data, lalu pulihkan di **Pengaturan → Data terhapus**. File kembali bisa dibuka paling
   lama satu jam kemudian (tersimpan di folder `Bank Dokumen & Template/Dipulihkan`).
7. Akun anggota biasa: menu Pengaturan dan Log Aktivitas tidak boleh terlihat.

### G4. Memasang di HP (setelah aplikasi terbit di alamat https)

- **Android (Chrome):** buka aplikasi → menu titik tiga → **Instal aplikasi**.
- **iPhone (Safari):** buka aplikasi → tombol **Bagikan** → **Tambah ke Layar Utama**.

Tanpa internet, aplikasi tetap terbuka dan menampilkan **Anda sedang offline**; data tidak bisa dimuat
atau disimpan sampai tersambung lagi.

### Batas yang perlu diketahui

- Ukuran file dibatasi 1 sampai 25 MB karena Apps Script menerima file sebagai teks.
- Penomoran agenda surat tetap diisi manual.
- Pencarian menampilkan paling banyak 10 hasil per jenis dan tidak membaca isi file.
- iPhone menampilkan layar kosong sebentar saat aplikasi dibuka (tidak ada gambar pembuka khusus).

## H. Arsip, Pemulihan, dan Pratinjau File

- File yang dihapus dari aplikasi **tidak dihapus permanen**. Paling lama satu jam kemudian file itu pindah
  ke folder **Arsip** di Drive dan akses anggota ke file itu dicabut.
- Saat admin memulihkan datanya, file kembali ke **folder asalnya** (juga paling lama satu jam).
  Kalau folder asalnya sudah tidak ada, file masuk `Bank Dokumen & Template/Dipulihkan`.
- PDF, gambar, Word, Excel, dan PowerPoint bisa dilihat langsung di aplikasi.
- Perubahan database: migrasi `supabase/migrations/0015_folder_asal.sql` (sudah dipasang di proyek uji coba).

### H1. Cara mengetes pemulihan

1. Di **Bank Dokumen**, buat dokumen berjudul `[TES] Arsip` dan unggah satu file.
2. Hapus dokumen itu. Setelah paling lama satu jam, cek Drive: file ada di folder **Arsip**.
3. Pulihkan dokumen itu lewat menu admin **Pengaturan**. Setelah paling lama satu jam,
   file kembali ke folder tempat ia berada sebelum dihapus.

Tidak mau menunggu: di editor Apps Script, jalankan fungsi `rapikanTiapJam` (`Rapikan.gs`).

## I. Produksi (dipindah 9 Desember 2026)

| Bagian | Tempat |
|---|---|
| Tampilan | GitHub Pages, terbit otomatis setiap ada push ke `main` |
| Data | Supabase proyek `bangkom` (`ciqmnybglgmktmmhpitl`), Singapura |
| File dan cadangan harian | Google Drive akun bangkom |
| Layanan file, email, jadwal | Apps Script "Aplikasi Bangkom Backend", kode dari folder `berkas/` |
| Proyek uji coba | Supabase `bangkom-uji-coba` dan Apps Script "Aplikasi Bangkom Berkas - Uji" |

- **Mengirim kode `berkas/` ke produksi:** `berkas/.clasp.json` sehari-hari menunjuk proyek uji.
  Salin dulu `.clasp.asli.json` ke `.clasp.json`, `clasp push --force`, lalu
  `clasp update-deployment` pada deployment "berkas supabase", dan kembalikan dari `.clasp.uji.json`.
- **Perubahan database:** jalankan file migrasi baru di uji coba dulu, baru di produksi.
- **Data terhapus:** admin memulihkannya dari menu **Pengaturan**.
- **Cadangan:** setiap pukul 01.00 di folder `Cadangan` (lihat bagian D).

### I1. Jalan mundur ke versi lama

Situs lama (data di Spreadsheet) tidak dihapus. Kalau versi baru bermasalah:

```powershell
git switch main; git revert -m 1 HEAD; git push origin main
```

Perintah itu berlaku selama commit teratas di `main` masih commit penggabungan versi baru.
Data yang diisi sesudah pindah **tidak** ikut kembali ke Spreadsheet. Matikan juga pemicu di
Apps Script supaya tidak ada email dari versi baru.

## J. Tab Absensi: bawaan WFO/WFH dan Laporan WFH

- **Kalender Tim dihapus.** Tab Absensi sekarang: Rencana Saya, Laporan WFH, Rekap (dan Pengaturan Absensi untuk admin).
- **Bawaan tim:** hari kerja tanpa catatan dianggap **WFO**, kecuali **Jumat = WFH**. Ini hanya tampilan dan hitungan
  (Rekap, Beranda); tidak ditulis ke database. Mengisi catatan sendiri menimpa bawaan, dan "Hapus Catatan" mengembalikannya.
- **Laporan WFH** (tab baru): satu laporan per tanggal WFH (Jumat bawaan, atau tanggal yang dicatat WFH).
  Isi: uraian kegiatan, hasil pekerjaan, keterangan, foto absensi pagi dan sore. Foto dikecilkan di browser
  lalu masuk Drive (folder `Absensi - Bukti`), hanya bisa dibuka pemilik dan admin.
- **PDF** dibuat Apps Script, satu halaman per tanggal, format seperti contoh laporan Qais Zulfikar.
  Tombolnya: **Unduh PDF Bulan Ini** (semua laporan bulan itu) dan **PDF** di tiap baris.

### J1. Persiapan sekali jalan (admin)

1. Tiap pegawai: tab **Laporan WFH** → **Ubah Data Diri**, isi NIP, status, pangkat/gol, jabatan, bagian, subbagian
   (admin bisa mengisikan untuk anggota lain lewat pilihan anggota di kanan atas).
2. Admin: tab **Pengaturan Absensi** → **Penandatangan Laporan WFH**, isi koordinator dan atasan.
   Pegawai yang NIP-nya sama dengan koordinator otomatis ditandatangani atasan (tanda tangan kiri diganti).
   NIP dan nama hanya disimpan di database, tidak ada di kode.

### J2. Memasang perubahan ini

1. Jalankan `supabase/migrations/0017_wfh.sql` di SQL Editor (uji coba dulu, lalu produksi). Hanya menambah kolom dan fungsi.
2. Kirim kode `berkas/` ke Apps Script (lihat bagian I), karena ada file baru `Wfh.js`.
3. Push ke `main` supaya tampilan baru terbit.

Catatan: PDF dibuat dari HTML oleh Apps Script, ukuran kertasnya mengikuti bawaan Google (bisa Letter, bukan A4).
Cek hasil PDF pertama, dan bila perlu bilang supaya kita pindah ke cara lain.

## K. Kegiatan, Agenda, dan Bank Dokumen

Pembagian tugasnya:

- **Agenda** = rencana dan penugasan Bangkom ke depan (rapat di Jakarta, "Ikram ambil dana", dst.). Semua anggota bisa melihat. Orang yang dipilih di "Ditugaskan atau hadir" juga mendapat item itu di **Tugas Saya** (bagian "Dari Agenda") dan bisa menandainya selesai. Orang lain tidak melihatnya di Tugas Saya.
- **Kegiatan** = kegiatan yang Bangkom selenggarakan (diklat, bimtek, workshop, dll.). Isinya nama, jenis, tanggal, tempat, jumlah dan asal peserta (angka dan teks, bukan akun), panitia dari Bangkom, surat terkait. Dokumennya diunggah per jenis: Daftar Hadir, Tanda Terima, Dokumentasi, Notulen, Laporan, Lainnya.
- **Bank Dokumen** punya dua tampilan. "Arsip Surat & Kegiatan" otomatis mengumpulkan file dari Persuratan, Tindak Lanjut, dan Kegiatan, disusun tahun lalu sumber. "Template & Dokumen Lain" adalah Bank Dokumen lama (upload manual dengan versi).

Folder Drive untuk file kegiatan: `Kegiatan/<tahun>/<nama kegiatan>/<jenis dokumen>/`. File lama tidak dipindah.

### Memasang

1. Jalankan `supabase/migrations/0019_kegiatan.sql` di database uji coba, lalu produksi. Migrasi ini menghapus daftar sementara dari 0018, jadi pasang bersama frontend baru.
2. Kirim folder `berkas/` ke Apps Script (lihat bagian C dan I), lalu `clasp update-deployment`.
3. Push ke `main`.

Agenda lama yang sebenarnya kegiatan penyelenggaraan: tambahkan ulang sebagai Kegiatan, lalu hapus dari Agenda. File yang sudah terlanjur diunggah ke Agenda tetap tampil di agendanya sebagai "File lama".
