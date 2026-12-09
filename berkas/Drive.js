/**
 * Folder dan file Google Drive (disalin dari backend/Drive.js, tanpa Spreadsheet).
 * Aturan keamanan:
 * - Folder utama hanya dari ROOT_FOLDER_ID: tidak pernah dicari berdasarkan nama atau dibuat otomatis.
 * - Folder utama, "Arsip", dan "Absensi - Bukti" tidak pernah dibagikan ke semua anggota.
 * - Hanya subfolder di SHARED_SUBFOLDERS yang dibagikan ke anggota aktif sebagai Viewer.
 * - File bukti absensi dibagikan per file ke pemilik data dan admin aktif.
 */

var NAMA_FOLDER_UJI = 'Aplikasi Bangkom - Uji Coba';

var ARCHIVE_FOLDER_NAME = 'Arsip';

var ABSENSI_BUKTI_FOLDER_NAME = 'Absensi - Bukti';

var SHARED_SUBFOLDERS = [
  'Surat Masuk',
  'Surat Keluar',
  'Surat Keputusan',
  'Nota Dinas',
  'Surat Tugas',
  'Tindak Lanjut',
  'Agenda & Notulen',
  'Kegiatan',
  'Bank Dokumen & Template',
  'Pustaka Regulasi'
];

var JENIS_TO_FOLDER = {
  masuk: 'Surat Masuk',
  keluar: 'Surat Keluar',
  sk: 'Surat Keputusan',
  nota_dinas: 'Nota Dinas',
  surat_tugas: 'Surat Tugas'
};

var ALLOWED_UPLOAD_TYPES = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
};

// Satu-satunya jalan ke folder utama, supaya proyek uji tidak mungkin menulis ke folder asli.
function ambilFolderUtama() {
  var id = getProp('ROOT_FOLDER_ID');
  if (!id) {
    throw createAppError('SERVER', 'ROOT_FOLDER_ID belum diisi di Script Properties.');
  }
  var folder = DriveApp.getFolderById(id);
  if (folder.isTrashed()) {
    throw createAppError('SERVER', 'Folder utama aplikasi ada di Sampah Drive.');
  }
  return folder;
}

/**
 * Mengambil atau membuat subfolder langsung di bawah parentFolder.
 */
function getOrCreateChildFolder(parentFolder, name) {
  var matches = parentFolder.getFoldersByName(name);
  if (matches.hasNext()) {
    return matches.next();
  }
  return parentFolder.createFolder(name);
}

// Folder utama berisi Arsip dan bukti, jadi tidak boleh bisa dibuka orang lain.
function assertFolderPrivate(folder) {
  var owner = folder.getOwner().getEmail();
  var others = folder.getEditors().concat(folder.getViewers()).filter(function (u) {
    return u.getEmail() !== owner;
  });
  if (others.length || folder.getSharingAccess() !== DriveApp.Access.PRIVATE) {
    throw new Error(
      'Folder "' + folder.getName() + '" di Drive sudah dibagikan ke orang lain. ' +
      'Hapus semua akses berbagi folder itu (atau ganti namanya), lalu jalankan siapkanFolder lagi.'
    );
  }
}

/**
 * Mencabut semua akses Viewer/Editor non-pemilik dan mengubah akses berbagi ke PRIVATE
 * pada satu folder atau file Drive.
 */
function revokeDriveItemAccess(item) {
  var ownerEmail = '';
  try {
    var owner = item.getOwner();
    if (owner) {
      ownerEmail = normalizeEmail(owner.getEmail());
    }
  } catch (e) {
    // Abaikan jika pemilik tidak terbaca.
  }

  var removed = [];
  var viewers = item.getViewers ? item.getViewers() : [];
  for (var i = 0; i < viewers.length; i++) {
    var vEmail = normalizeEmail(viewers[i].getEmail());
    if (vEmail && vEmail !== ownerEmail) {
      item.removeViewer(vEmail);
      removed.push(vEmail);
    }
  }

  var editors = item.getEditors ? item.getEditors() : [];
  for (var j = 0; j < editors.length; j++) {
    var eEmail = normalizeEmail(editors[j].getEmail());
    if (eEmail && eEmail !== ownerEmail) {
      item.removeEditor(eEmail);
      if (removed.indexOf(eEmail) === -1) {
        removed.push(eEmail);
      }
    }
  }

  if (item.getSharingAccess && item.setSharing && item.getSharingAccess() !== DriveApp.Access.PRIVATE) {
    item.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
  }

  return removed;
}

/**
 * Jalankan dari editor setelah ROOT_FOLDER_ID diisi. Aman diulang.
 */
function siapkanFolder() {
  var root = ambilFolderUtama();
  assertFolderPrivate(root);
  SHARED_SUBFOLDERS.concat([ARCHIVE_FOLDER_NAME]).forEach(function (nama) {
    getOrCreateChildFolder(root, nama);
  });
  revokeDriveItemAccess(getOrCreateChildFolder(root, ABSENSI_BUKTI_FOLDER_NAME));
  return root.getId();
}

/**
 * Khusus proyek uji: buat folder uji yang terpisah dari folder asli, lalu siapkan.
 */
function siapkanUjiCoba() {
  if (getProp('ROOT_FOLDER_ID')) {
    throw new Error('ROOT_FOLDER_ID sudah terisi. Untuk proyek uji, hapus dulu properti itu.');
  }
  setProp('ROOT_FOLDER_ID', DriveApp.getRootFolder().createFolder(NAMA_FOLDER_UJI).getId());
  return siapkanFolder();
}

function hariIniWib() {
  return Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd');
}

/**
 * Membersihkan nama file atau folder dari karakter yang tidak aman.
 */
function sanitizeDriveName(name, fallback) {
  var clean = String(name || '')
    .replace(/[\\/:*?"<>|\r\n\t]+/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/^-+|-+$/g, '')
    .trim();
  if (!clean) {
    return fallback || 'dokumen';
  }
  return clean.length > 80 ? clean.slice(0, 80).trim() : clean;
}

/**
 * Membentuk nama subfolder Tindak Lanjut yang aman sekaligus unik per dokumen
 * agar dua dokumen dengan nomor agenda/nomor surat yang sama tidak tercampur.
 */
function buildTindakLanjutFolderName(surat) {
  var baseRaw = String(surat.no_agenda || '').trim() || String(surat.nomor_surat || '').trim();
  var safeBase = sanitizeDriveName(baseRaw, 'dokumen');
  if (safeBase.length > 60) {
    safeBase = safeBase.slice(0, 60).trim();
  }
  var shortId = String(surat.id || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8);
  return shortId ? safeBase + ' [' + shortId + ']' : safeBase;
}

/**
 * Mengecek header byte sederhana untuk PDF, JPG, dan PNG.
 */
function hasValidFileSignature(ext, bytes) {
  if (!bytes || bytes.length < 4) {
    return false;
  }
  var b0 = bytes[0] & 0xff;
  var b1 = bytes[1] & 0xff;
  var b2 = bytes[2] & 0xff;
  var b3 = bytes[3] & 0xff;

  if (ext === 'pdf') {
    // %PDF
    return b0 === 0x25 && b1 === 0x50 && b2 === 0x44 && b3 === 0x46;
  }
  if (ext === 'jpg' || ext === 'jpeg') {
    // FF D8 FF
    return b0 === 0xff && b1 === 0xd8 && b2 === 0xff;
  }
  if (ext === 'png') {
    // 89 50 4E 47
    return b0 === 0x89 && b1 === 0x50 && b2 === 0x4e && b3 === 0x47;
  }
  return true;
}

/**
 * Memvalidasi file unggahan base64 (ekstensi, signature dasar, dan ukuran).
 * Tipe MIME ditentukan dari ekstensi: label dari browser diabaikan karena berbeda-beda
 * (mis. laptop ber-WPS Office) dan bisa dipalsukan.
 * Mengembalikan { nama, mime, bytes, ukuran }.
 */
function validateAndDecodeUpload(namaFile, base64Input, maxMb) {
  var rawName = String(namaFile || '').trim();
  var dotIdx = rawName.lastIndexOf('.');
  if (dotIdx === -1) {
    throw createAppError('VALIDATION', 'Nama file beserta ekstensinya wajib diisi.');
  }

  var ext = rawName.slice(dotIdx + 1).toLowerCase();
  var canonicalMime = ALLOWED_UPLOAD_TYPES[ext];
  if (!canonicalMime) {
    throw createAppError(
      'VALIDATION',
      'Tipe file .' + ext + ' tidak didukung. Gunakan PDF, JPG, PNG, DOC, DOCX, XLS, XLSX, PPT, atau PPTX.'
    );
  }

  // Yang dipotong (maks. 80 karakter) hanya namanya, ekstensinya disambung lagi.
  var cleanName = sanitizeDriveName(rawName.slice(0, dotIdx), 'dokumen') + rawName.slice(dotIdx);

  var rawB64 = String(base64Input || '').trim();
  if (!rawB64) {
    throw createAppError('VALIDATION', 'Isi file kosong.');
  }
  // Hapus prefix data URI jika frontend sempat mengirimkannya.
  var commaIdx = rawB64.indexOf(',');
  if (rawB64.indexOf('data:') === 0 && commaIdx !== -1) {
    rawB64 = rawB64.slice(commaIdx + 1);
  }

  var maxBytes = maxMb * 1024 * 1024;
  // Cek estimasi ukuran sebelum decode agar payload kelewat besar langsung ditolak.
  var estimatedBytes = Math.floor((rawB64.length * 3) / 4);
  if (estimatedBytes > maxBytes + 1024) {
    throw createAppError(
      'VALIDATION',
      'Ukuran file melebihi batas maksimal ' + maxMb + ' MB.'
    );
  }

  var bytes;
  try {
    bytes = Utilities.base64Decode(rawB64);
  } catch (e) {
    throw createAppError('VALIDATION', 'Format data file (base64) tidak valid.');
  }

  if (!bytes || bytes.length === 0) {
    throw createAppError('VALIDATION', 'File kosong tidak dapat diunggah.');
  }
  if (bytes.length > maxBytes) {
    throw createAppError(
      'VALIDATION',
      'Ukuran file melebihi batas maksimal ' + maxMb + ' MB.'
    );
  }
  if (!hasValidFileSignature(ext, bytes)) {
    throw createAppError(
      'VALIDATION',
      'Isi file tidak cocok dengan format .' + ext + '.'
    );
  }

  return {
    nama: cleanName,
    mime: canonicalMime,
    bytes: bytes,
    ukuran: bytes.length
  };
}

/**
 * Mengunggah satu file dokumen persuratan ke <Jenis>/<tahun>/<bulan>/.
 */
function uploadSuratFileToDrive(surat, namaFile, base64Input, maxMb) {
  var parsed = validateAndDecodeUpload(namaFile, base64Input, maxMb);
  var folderJenisName = JENIS_TO_FOLDER[surat.jenis];
  if (!folderJenisName) {
    throw createAppError('VALIDATION', 'Jenis dokumen tidak dikenali untuk penyimpanan Drive.');
  }

  var tanggalAcuan = (surat.jenis === 'masuk' || surat.jenis === 'keluar')
    ? (surat.tanggal_terima_kirim || surat.tanggal_surat)
    : surat.tanggal_surat;
  var tahun = String(surat.tahun || (tanggalAcuan ? tanggalAcuan.slice(0, 4) : hariIniWib().slice(0, 4)));
  var bulan = (tanggalAcuan && tanggalAcuan.length >= 7)
    ? tanggalAcuan.slice(5, 7)
    : hariIniWib().slice(5, 7);

  var root = ambilFolderUtama();
  var jenisFolder = getOrCreateChildFolder(root, folderJenisName);
  var tahunFolder = getOrCreateChildFolder(jenisFolder, tahun);
  var bulanFolder = getOrCreateChildFolder(tahunFolder, bulan);

  var blob = Utilities.newBlob(parsed.bytes, parsed.mime, parsed.nama);
  var createdFile = bulanFolder.createFile(blob);

  return {
    drive_file_id: createdFile.getId(),
    nama: parsed.nama,
    mime: parsed.mime,
    ukuran: parsed.ukuran
  };
}

/**
 * Mengunggah satu file lampiran tindak lanjut ke Tindak Lanjut/<folder dokumen>/.
 */
function uploadTindakLanjutFileToDrive(surat, namaFile, base64Input, maxMb) {
  var parsed = validateAndDecodeUpload(namaFile, base64Input, maxMb);
  var root = ambilFolderUtama();
  var tlRoot = getOrCreateChildFolder(root, 'Tindak Lanjut');
  var docFolder = getOrCreateChildFolder(tlRoot, buildTindakLanjutFolderName(surat));

  var blob = Utilities.newBlob(parsed.bytes, parsed.mime, parsed.nama);
  var createdFile = docFolder.createFile(blob);

  return {
    drive_file_id: createdFile.getId(),
    nama: parsed.nama,
    mime: parsed.mime,
    ukuran: parsed.ukuran
  };
}

/**
 * Mengunggah satu file notulen atau foto kegiatan ke Agenda & Notulen/<tahun>/.
 */
function uploadAgendaFileToDrive(tahun, namaFile, base64Input, maxMb) {
  var parsed = validateAndDecodeUpload(namaFile, base64Input, maxMb);
  var induk = getOrCreateChildFolder(ambilFolderUtama(), 'Agenda & Notulen');
  var createdFile = getOrCreateChildFolder(induk, String(tahun))
    .createFile(Utilities.newBlob(parsed.bytes, parsed.mime, parsed.nama));
  return { drive_file_id: createdFile.getId(), nama: parsed.nama, mime: parsed.mime, ukuran: parsed.ukuran };
}

// Kegiatan/<tahun>/<nama kegiatan>/<jenis dokumen>/
function uploadKegiatanFileToDrive(tahun, namaKegiatan, kategori, namaFile, base64Input, maxMb) {
  var parsed = validateAndDecodeUpload(namaFile, base64Input, maxMb);
  var folderTahun = getOrCreateChildFolder(getOrCreateChildFolder(ambilFolderUtama(), 'Kegiatan'), String(tahun));
  var folderKegiatan = getOrCreateChildFolder(folderTahun, sanitizeDriveName(namaKegiatan, 'Kegiatan'));
  var createdFile = getOrCreateChildFolder(folderKegiatan, sanitizeDriveName(kategori, 'Lainnya'))
    .createFile(Utilities.newBlob(parsed.bytes, parsed.mime, parsed.nama));
  return { drive_file_id: createdFile.getId(), nama: parsed.nama, mime: parsed.mime, ukuran: parsed.ukuran };
}

// Bank Dokumen & Template/<kategori>/ atau Pustaka Regulasi/<kategori>/
function uploadPustakaFileToDrive(namaFolder, kategori, namaFile, base64Input, maxMb) {
  var parsed = validateAndDecodeUpload(namaFile, base64Input, maxMb);
  var induk = getOrCreateChildFolder(ambilFolderUtama(), namaFolder);
  var createdFile = getOrCreateChildFolder(induk, sanitizeDriveName(kategori, 'Lainnya'))
    .createFile(Utilities.newBlob(parsed.bytes, parsed.mime, parsed.nama));
  return { drive_file_id: createdFile.getId(), nama: parsed.nama, mime: parsed.mime, ukuran: parsed.ukuran };
}

/**
 * Mengunggah satu file bukti absensi ke Absensi - Bukti/<tahun>/<nama anggota>/
 * lalu memberikan akses Viewer per file hanya kepada pemilik data dan admin aktif.
 */
function uploadAbsensiBuktiToDrive(namaAnggota, tahun, namaFile, base64Input, penerima, maxMb) {
  var parsed = validateAndDecodeUpload(namaFile, base64Input, maxMb);
  var root = ambilFolderUtama();
  var buktiRoot = getOrCreateChildFolder(root, ABSENSI_BUKTI_FOLDER_NAME);
  var tahunFolder = getOrCreateChildFolder(buktiRoot, String(tahun || hariIniWib().slice(0, 4)));
  var memberFolder = getOrCreateChildFolder(
    tahunFolder,
    sanitizeDriveName(namaAnggota, 'anggota')
  );

  var blob = Utilities.newBlob(parsed.bytes, parsed.mime, parsed.nama);
  var createdFile = memberFolder.createFile(blob);

  var recipients = [];
  var seen = {};
  function pushEmail(em) {
    var norm = normalizeEmail(em);
    if (isValidEmail(norm) && !seen[norm]) {
      seen[norm] = true;
      recipients.push(norm);
    }
  }

  (penerima || []).forEach(pushEmail);

  var ownerDriveEmail = '';
  try {
    var fileOwner = createdFile.getOwner();
    if (fileOwner) {
      ownerDriveEmail = normalizeEmail(fileOwner.getEmail());
    }
  } catch (e) {
    // Abaikan jika pemilik tidak terbaca.
  }

  var failed = [];
  for (var j = 0; j < recipients.length; j++) {
    if (recipients[j] === ownerDriveEmail) {
      continue;
    }
    try {
      createdFile.addViewer(recipients[j]);
    } catch (e) {
      failed.push(recipients[j]);
    }
  }

  return {
    drive_file_id: createdFile.getId(),
    nama: parsed.nama,
    mime: parsed.mime,
    ukuran: parsed.ukuran,
    warning: failed.length
      ? 'File bukti tersimpan, tetapi gagal memberi akses Viewer ke: ' + failed.join(', ')
      : ''
  };
}

/**
 * Memindahkan file Drive ke folder Arsip (private, tidak di-share) saat soft delete.
 * Jika revokeViewers bernilai true (mis. bukti absensi yang memakai izin per file),
 * semua Viewer/Editor non-pemilik ikut dicabut.
 */
function moveFileToArchive(driveFileId, revokeViewers) {
  if (!driveFileId) {
    return { ok: true, warning: '' };
  }
  try {
    var root = ambilFolderUtama();
    var archiveFolder = getOrCreateChildFolder(root, ARCHIVE_FOLDER_NAME);
    var file = DriveApp.getFileById(driveFileId);
    var asal = '';
    if (!file.isTrashed()) {
      // Folder asal dicatat supaya pemulihan bisa mengembalikan file ke tempatnya.
      var induk = file.getParents();
      if (induk.hasNext()) {
        var folderLama = induk.next();
        if (folderLama.getId() !== archiveFolder.getId()) {
          asal = folderLama.getId();
        }
      }
      // Pindah dulu: akses warisan dari folder bersama baru hilang setelah file keluar.
      file.moveTo(archiveFolder);
      if (revokeViewers) {
        revokeDriveItemAccess(file);
      }
    }
    return { ok: true, warning: '', asal: asal };
  } catch (e) {
    return {
      ok: false,
      warning: 'File di Drive tidak berhasil dipindahkan ke Arsip: ' + e.message
    };
  }
}
