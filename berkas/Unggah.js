// Satu file per permintaan: minta izin -> simpan ke Drive -> catat di database.

function unggahSurat(payload, token) {
  var sasaran = { aksi: 'surat.uploadFile', surat_id: payload.surat_id };
  var izin = rpcPengguna(token, 'berkas_izin', sasaran);
  return catatBerkas(izin, sasaran, uploadSuratFileToDrive(
    izin.surat, payload.nama, payload.content_base64, izin.max_upload_mb));
}

function unggahTindakLanjut(payload, token) {
  var sasaran = { aksi: 'tindaklanjut.uploadFile', tindak_lanjut_id: payload.tindak_lanjut_id };
  var izin = rpcPengguna(token, 'berkas_izin', sasaran);
  return catatBerkas(izin, sasaran, uploadTindakLanjutFileToDrive(
    izin.surat, payload.nama, payload.content_base64, izin.max_upload_mb));
}

function unggahAgenda(payload, token) {
  var sasaran = { agenda_id: payload.agenda_id };
  var izin = rpcPengguna(token, 'agenda_izinunggah', sasaran);
  return catatBerkas(izin, sasaran, uploadAgendaFileToDrive(
    izin.tahun, payload.nama, payload.content_base64, izin.max_upload_mb), 'agenda_catatfile');
}

function unggahKegiatan(payload, token) {
  var sasaran = { kegiatan_id: payload.kegiatan_id, kategori: payload.kategori };
  var izin = rpcPengguna(token, 'kegiatan_izinunggah', sasaran);
  return catatBerkas(izin, sasaran, uploadKegiatanFileToDrive(
    izin.tahun, izin.nama, payload.kategori, payload.nama, payload.content_base64, izin.max_upload_mb), 'kegiatan_catatfile');
}

// Bank dokumen dan pustaka regulasi.
function unggahPustaka(payload, token) {
  var sasaran = { pustaka_id: payload.pustaka_id };
  var izin = rpcPengguna(token, 'pustaka_izinunggah', sasaran);
  return catatBerkas(izin, sasaran, uploadPustakaFileToDrive(
    izin.folder, izin.subfolder, payload.nama, payload.content_base64, izin.max_upload_mb), 'pustaka_catatfile');
}

function unggahBukti(payload, token) {
  var sasaran = { aksi: 'absensi.uploadBukti', absensi_ids: payload.absensi_ids, absensi_id: payload.absensi_id };
  var izin = rpcPengguna(token, 'berkas_izin', sasaran);
  var file = uploadAbsensiBuktiToDrive(
    izin.pemilik_nama, izin.tahun, payload.nama, payload.content_base64,
    [izin.pemilik_email].concat(izin.admin_emails), izin.max_upload_mb);
  var hasil = catatBerkas(izin, sasaran, file);
  hasil.warning = file.warning;
  return hasil;
}

// File yang gagal dicatat tidak boleh tertinggal di folder aktif tanpa tuan.
function catatBerkas(izin, sasaran, file, fungsiCatat) {
  var data = {
    oleh: izin.oleh,
    drive_file_id: file.drive_file_id,
    nama: file.nama,
    mime: file.mime,
    ukuran: file.ukuran
  };
  Object.keys(sasaran).forEach(function (k) { data[k] = sasaran[k]; });
  try {
    return rpcServer(fungsiCatat || 'berkas_catat', data);
  } catch (e) {
    var arsip = moveFileToArchive(file.drive_file_id, true);
    if (!arsip.ok) {
      console.error(arsip.warning + ' (' + file.drive_file_id + ')');
    }
    throw e;
  }
}
