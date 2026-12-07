/**
 * Pengelolaan folder dan file Google Drive untuk Aplikasi Bangkom.
 * Aturan keamanan:
 * - Folder utama "Aplikasi Bangkom", file "Database Bangkom", folder "Arsip",
 *   dan folder "Absensi - Bukti" TIDAK pernah dibagikan ke semua anggota.
 * - Hanya subfolder di SHARED_SUBFOLDERS yang dibagikan ke anggota aktif sebagai Viewer.
 * - File di dalam "Absensi - Bukti" diberi akses Viewer per file khusus untuk
 *   pemilik data dan admin aktif.
 * - Jangan pernah menyentuh file/folder lain di luar "Aplikasi Bangkom".
 */

var ROOT_FOLDER_NAME = 'Aplikasi Bangkom';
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

/**
 * Mengambil folder root Aplikasi Bangkom dari Script Properties.
 * Jika belum ada, cari di My Drive berdasarkan nama atau buat baru.
 */
function getOrCreateRootFolder() {
  var savedId = getProp('ROOT_FOLDER_ID');
  if (savedId) {
    try {
      var existing = DriveApp.getFolderById(savedId);
      if (!existing.isTrashed()) {
        return existing;
      }
    } catch (e) {
      // Lanjut cari berdasarkan nama jika ID lama tidak valid.
    }
  }

  var matches = DriveApp.getRootFolder().getFoldersByName(ROOT_FOLDER_NAME);
  var folder = matches.hasNext()
    ? matches.next()
    : DriveApp.getRootFolder().createFolder(ROOT_FOLDER_NAME);

  setProp('ROOT_FOLDER_ID', folder.getId());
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

// Database ditaruh di folder utama, jadi folder itu tidak boleh bisa dibuka orang lain.
function assertFolderPrivate(folder) {
  var owner = folder.getOwner().getEmail();
  var others = folder.getEditors().concat(folder.getViewers()).filter(function (u) {
    return u.getEmail() !== owner;
  });
  if (others.length || folder.getSharingAccess() !== DriveApp.Access.PRIVATE) {
    throw new Error(
      'Folder "' + folder.getName() + '" di Drive sudah dibagikan ke orang lain. ' +
      'Hapus semua akses berbagi folder itu (atau ganti namanya), lalu jalankan setup() lagi.'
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
 * Mencabut akses berbagi yang sudah terlanjur diberikan hanya pada folder "Absensi - Bukti".
 * Dipanggil oleh setup() saat peningkatan ke Fase 2.
 */
function revokeAbsensiBuktiFolderAccess() {
  var root = getOrCreateRootFolder();
  var folder = getOrCreateChildFolder(root, ABSENSI_BUKTI_FOLDER_NAME);
  try {
    var removed = revokeDriveItemAccess(folder);
    return { ok: true, removed: removed, warning: '' };
  } catch (e) {
    return {
      ok: false,
      removed: [],
      warning: 'Gagal mencabut akses folder Absensi - Bukti: ' + e.message
    };
  }
}

/**
 * Memastikan folder utama, seluruh subfolder file, folder Absensi - Bukti (privat),
 * dan folder Arsip (privat) tersedia. Aman dijalankan berulang kali.
 */
function ensureDriveStructure() {
  var root = getOrCreateRootFolder();
  assertFolderPrivate(root);
  var createdSubfolders = [];

  for (var i = 0; i < SHARED_SUBFOLDERS.length; i++) {
    var folder = getOrCreateChildFolder(root, SHARED_SUBFOLDERS[i]);
    createdSubfolders.push(folder.getName());
  }

  // Folder Arsip dan Absensi - Bukti berada di dalam root dan tidak dibagikan ke semua anggota.
  getOrCreateChildFolder(root, ARCHIVE_FOLDER_NAME);
  getOrCreateChildFolder(root, ABSENSI_BUKTI_FOLDER_NAME);

  return {
    rootFolderId: root.getId(),
    rootFolderName: root.getName(),
    subfolders: createdSubfolders
  };
}

/**
 * Memberikan atau mencabut akses Viewer untuk satu email anggota
 * hanya pada subfolder di SHARED_SUBFOLDERS.
 */
function syncMemberFolderAccess(email, shouldHaveAccess) {
  var normalized = normalizeEmail(email);
  if (!isValidEmail(normalized)) {
    return { ok: false, warning: 'Format email tidak valid untuk sinkronisasi Drive.' };
  }

  var rootId = getProp('ROOT_FOLDER_ID');
  if (!rootId) {
    return { ok: false, warning: 'Folder Drive belum disiapkan. Jalankan setup() terlebih dahulu.' };
  }

  try {
    var root = DriveApp.getFolderById(rootId);
    for (var i = 0; i < SHARED_SUBFOLDERS.length; i++) {
      var sub = getOrCreateChildFolder(root, SHARED_SUBFOLDERS[i]);
      if (shouldHaveAccess) {
        sub.addViewer(normalized);
      } else {
        sub.removeViewer(normalized);
      }
    }
    return { ok: true, warning: '' };
  } catch (e) {
    return {
      ok: false,
      warning: 'Data anggota tersimpan, tetapi sinkronisasi akses Drive perlu diperiksa: ' + e.message
    };
  }
}

/**
 * Menambahkan atau mencabut Viewer pada satu file bukti absensi secara aman
 * (melewati akun pemilik Drive agar tidak menimbulkan error).
 */
function updateSingleFileViewer(driveFileId, email, grant) {
  var target = normalizeEmail(email);
  if (!driveFileId || !isValidEmail(target)) {
    return;
  }
  var file = DriveApp.getFileById(driveFileId);
  if (file.isTrashed()) {
    return;
  }
  var ownerEmail = '';
  try {
    var owner = file.getOwner();
    if (owner) {
      ownerEmail = normalizeEmail(owner.getEmail());
    }
  } catch (e) {
    // Abaikan jika pemilik tidak terbaca.
  }
  if (target === ownerEmail) {
    return;
  }
  if (grant) {
    file.addViewer(target);
  } else {
    file.removeViewer(target);
  }
}

/**
 * Menyelaraskan akses Viewer per file bukti absensi saat anggota dinonaktifkan,
 * diaktifkan, dihapus, atau berubah perannya (admin <-> anggota).
 * mode: 'revoke_all' | 'revoke_others' | 'grant_own' | 'grant_all'
 */
function syncAbsensiBuktiAccessForUser(targetUser, mode) {
  if (!targetUser || !isValidEmail(targetUser.email)) {
    return { ok: true, warning: '' };
  }
  var email = normalizeEmail(targetUser.email);
  var rows = dbList('Absensi');

  // Petakan setiap drive_file_id ke daftar user_id pemilik baris absensinya.
  var ownersByFile = {};
  for (var i = 0; i < rows.length; i++) {
    var fid = String(rows[i].bukti_file_id || '').trim();
    if (!fid) {
      continue;
    }
    if (!ownersByFile[fid]) {
      ownersByFile[fid] = {};
    }
    ownersByFile[fid][rows[i].user_id] = true;
  }

  var fileIds = Object.keys(ownersByFile);
  if (fileIds.length === 0) {
    return { ok: true, warning: '' };
  }

  var failedCount = 0;
  for (var j = 0; j < fileIds.length; j++) {
    var fileId = fileIds[j];
    var isOwner = Boolean(ownersByFile[fileId][targetUser.id]);
    var action = null;

    if (mode === 'revoke_all') {
      action = 'revoke';
    } else if (mode === 'revoke_others' && !isOwner) {
      action = 'revoke';
    } else if (mode === 'grant_own' && isOwner) {
      action = 'grant';
    } else if (mode === 'grant_all') {
      action = 'grant';
    }

    if (!action) {
      continue;
    }

    try {
      updateSingleFileViewer(fileId, email, action === 'grant');
    } catch (e) {
      failedCount++;
    }
  }

  if (failedCount > 0) {
    return {
      ok: false,
      warning: 'Sebagian akses file bukti absensi (' + failedCount + ' file) gagal disinkronkan di Drive.'
    };
  }
  return { ok: true, warning: '' };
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
 * Mengambil batas maksimal upload (MB) dari Pengaturan.
 */
function getMaxUploadMb() {
  var raw = Number(getSettingValue('max_upload_mb', '20'));
  if (!raw || raw <= 0 || raw > 50) {
    return 20;
  }
  return raw;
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
function validateAndDecodeUpload(namaFile, base64Input, maxMbOverride) {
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

  var maxMb = typeof maxMbOverride === 'number' ? maxMbOverride : getMaxUploadMb();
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
function uploadSuratFileToDrive(surat, namaFile, base64Input) {
  var parsed = validateAndDecodeUpload(namaFile, base64Input);
  var folderJenisName = JENIS_TO_FOLDER[surat.jenis];
  if (!folderJenisName) {
    throw createAppError('VALIDATION', 'Jenis dokumen tidak dikenali untuk penyimpanan Drive.');
  }

  var tanggalAcuan = (surat.jenis === 'masuk' || surat.jenis === 'keluar')
    ? (surat.tanggal_terima_kirim || surat.tanggal_surat)
    : surat.tanggal_surat;
  var tahun = String(surat.tahun || (tanggalAcuan ? tanggalAcuan.slice(0, 4) : todayWibYmd().slice(0, 4)));
  var bulan = (tanggalAcuan && tanggalAcuan.length >= 7)
    ? tanggalAcuan.slice(5, 7)
    : todayWibYmd().slice(5, 7);

  var root = getOrCreateRootFolder();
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
function uploadTindakLanjutFileToDrive(surat, namaFile, base64Input) {
  var parsed = validateAndDecodeUpload(namaFile, base64Input);
  var root = getOrCreateRootFolder();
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
 * Mengunggah satu file bukti absensi ke Absensi - Bukti/<tahun>/<nama anggota>/
 * lalu memberikan akses Viewer per file hanya kepada pemilik data dan admin aktif.
 */
function uploadAbsensiBuktiToDrive(ownerUser, tahun, namaFile, base64Input, activeAdminEmails) {
  var parsed = validateAndDecodeUpload(namaFile, base64Input);
  var root = getOrCreateRootFolder();
  var buktiRoot = getOrCreateChildFolder(root, ABSENSI_BUKTI_FOLDER_NAME);
  var tahunFolder = getOrCreateChildFolder(buktiRoot, String(tahun || todayWibYmd().slice(0, 4)));
  var memberFolder = getOrCreateChildFolder(
    tahunFolder,
    sanitizeDriveName(ownerUser && ownerUser.nama, 'anggota')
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

  if (ownerUser && ownerUser.aktif === 'true') {
    pushEmail(ownerUser.email);
  }
  var admins = Array.isArray(activeAdminEmails) ? activeAdminEmails : [];
  for (var i = 0; i < admins.length; i++) {
    pushEmail(admins[i]);
  }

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
    var root = getOrCreateRootFolder();
    var archiveFolder = getOrCreateChildFolder(root, ARCHIVE_FOLDER_NAME);
    var file = DriveApp.getFileById(driveFileId);
    if (!file.isTrashed()) {
      if (revokeViewers) {
        revokeDriveItemAccess(file);
      }
      file.moveTo(archiveFolder);
    }
    return { ok: true, warning: '' };
  } catch (e) {
    return {
      ok: false,
      warning: 'File di Drive tidak berhasil dipindahkan ke Arsip: ' + e.message
    };
  }
}
