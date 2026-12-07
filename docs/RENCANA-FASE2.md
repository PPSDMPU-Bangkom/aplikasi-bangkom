# Rencana Fase 2: Absensi / Rencana Kehadiran

Status: **disetujui pemilik** (7 Desember 2026, semua saran diterima). Belum ada kode yang ditulis.

## 1. Keputusan pemilik

1. Bukti (surat dokter, surat tugas) hanya bisa dibuka **pemilik data dan admin**. Folder Drive `Absensi - Bukti` berhenti dibagikan ke semua anggota (keluarkan dari `SHARED_SUBFOLDERS`, dan `setup()` mencabut akses yang sudah terlanjur diberikan, hanya pada folder itu). Pemilik data dan admin aktif diberi akses Viewer per file; akses ikut dicabut kalau anggota dinonaktifkan atau admin diturunkan perannya.
2. Di kalender tim, status dan jenis cuti terlihat semua anggota; **keterangan dan bukti** hanya pemilik data dan admin (backend tidak mengirimnya ke orang lain).
3. Admin boleh mengisi atau mengubah absensi anggota lain; tercatat di log.
4. Tanggal yang sudah lewat masih boleh diubah; tercatat di log.
5. Hari kerja yang tidak diisi ditampilkan "Belum diisi", tidak dianggap WFO.
6. Saldo cuti tidak cukup: tampilkan peringatan, tetap boleh disimpan.
7. Admin mengisi **sisa cuti 2026 tiap orang per hari ini**. Saldo 2027 dihitung otomatis: 12 + sisa 2026 (maksimal 6), admin bisa mengoreksi.
8. Isian rentang tanggal melewati Sabtu, Minggu, dan hari libur; untuk Dinas Luar dan Tugas Belajar ada centang "termasuk hari libur".

Sisa Fase 1 yang ikut dikerjakan sekarang: **laporan tindak lanjut dan komentar boleh dihapus oleh pembuatnya atau admin** (soft delete; file laporan dipindah ke Arsip; tercatat di log; dicek di backend; ada dialog konfirmasi).

## 2. Rencana pengerjaan

Dari spesifikasi 3.4, tanpa persetujuan atasan (aplikasi ini hanya rencana kehadiran).

**Menu Absensi**, tiga tab untuk semua anggota dan satu tab khusus admin:

1. **Kalender Tim**: tabel tanggal x anggota per bulan, kode warna plus singkatan teks, tanggal merah ditandai. Bisa juga tampilan kalender bulanan.
2. **Rencana Saya**: isi satu tanggal atau rentang, pilih hari dalam minggu (misalnya WFH tiap Jumat), status WFO / WFH / Cuti / Sakit / Dinas Luar / Tugas Belajar, jenis cuti, keterangan, upload bukti, sisa saldo cuti.
3. **Rekap**: tabel bulanan plus total per status per orang, export Excel (.xlsx) dan cetak/PDF lewat browser.
4. **Pengaturan Absensi (admin)**: hari libur dan saldo cuti. Spesifikasi menaruhnya di menu Pengaturan (Fase 5), tetapi dibutuhkan sejak Fase 2.

**Backend** (`backend/Absensi.js`): sheet `Absensi`, `SaldoCuti`, `HariLibur` sudah ada. Satu baris per orang per tanggal. Penyimpanan memakai `LockService` supaya saldo tidak bentrok. Hak akses dicek di backend.

**Aturan hitung saldo**: hanya Cuti **Tahunan** yang memotong, hanya hari kerja. Cuti bersama tidak memotong (bisa diubah lewat pengaturan `cuti_bersama_potong_saldo`).

**Hari libur awal**: `setup()` mengisi daftar di bagian 3 hanya kalau sheet `HariLibur` masih kosong.

**Export Excel** boleh menambah satu pustaka kecil di frontend; sebutkan namanya dan alasannya.

**Tes** (`tests/fase2.test.js`): hitung hari kerja, potong saldo, sisa dibawa maksimal 6, rentang tanggal, hak ubah, siapa boleh melihat keterangan dan bukti, hak hapus laporan dan komentar.

## 3. Daftar hari libur awal (bisa diubah admin)

2027 menurut SKB 3 Menteri No. 1205, 3, dan 2 Tahun 2026. Dicocokkan ke tiga halaman berita/Kemenag yang sepakat, **belum dicocokkan ke PDF resmi**:
https://kemenkopmk.go.id/sites/default/files/pengumuman/2026-09/SKB%20Libur%20Nasional%20dan%20Cuti%20Bersama%20Tahun%202027.pdf

Sisa Desember 2026 (`2026-12-24` cuti bersama, `2026-12-25` Natal) diisi dari pengetahuan Claude, **belum dicek ke sumber**.

```
tanggal,jenis,nama
2026-12-24,cuti_bersama,Natal
2026-12-25,libur,Natal
2027-01-01,libur,Tahun Baru Masehi
2027-01-05,libur,Isra Mikraj
2027-02-05,cuti_bersama,Tahun Baru Imlek
2027-02-06,libur,Tahun Baru Imlek
2027-03-08,libur,Hari Suci Nyepi
2027-03-09,cuti_bersama,Idul Fitri
2027-03-10,libur,Idul Fitri
2027-03-11,libur,Idul Fitri
2027-03-12,cuti_bersama,Idul Fitri
2027-03-15,cuti_bersama,Idul Fitri
2027-03-25,cuti_bersama,Wafat Yesus Kristus
2027-03-26,libur,Wafat Yesus Kristus
2027-03-28,libur,Paskah
2027-05-01,libur,Hari Buruh
2027-05-06,libur,Kenaikan Yesus Kristus
2027-05-17,libur,Idul Adha
2027-05-18,cuti_bersama,Idul Adha
2027-05-19,cuti_bersama,Waisak
2027-05-20,libur,Waisak
2027-06-01,libur,Hari Lahir Pancasila
2027-06-06,libur,Tahun Baru Islam
2027-08-15,libur,Maulid Nabi Muhammad
2027-08-17,libur,Proklamasi Kemerdekaan
2027-12-24,cuti_bersama,Natal
2027-12-25,libur,Natal
2027-12-26,libur,Isra Mikraj
```
