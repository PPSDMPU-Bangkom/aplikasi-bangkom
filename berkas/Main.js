/**
 * Apps Script khusus file Google Drive. Data ada di Supabase; di sini hanya unggah file,
 * akses folder, dan pemindahan ke Arsip.
 * Script Properties: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY, ROOT_FOLDER_ID.
 */

// Setiap rute menanyakan izin ke database memakai token pengguna sebelum menyentuh Drive.
var RUTE = {
  'surat.uploadFile': function (payload, token) { return unggahSurat(payload, token); },
  'tindaklanjut.uploadFile': function (payload, token) { return unggahTindakLanjut(payload, token); },
  'agenda.uploadFile': function (payload, token) { return unggahAgenda(payload, token); },
  'kegiatan.uploadFile': function (payload, token) { return unggahKegiatan(payload, token); },
  'pustaka.uploadFile': function (payload, token) { return unggahPustaka(payload, token); },
  'absensi.uploadBukti': function (payload, token) { return unggahBukti(payload, token); },
  'wfh.uploadFoto': function (payload, token) { return unggahFotoWfh(payload, token); },
  'wfh.pdf': function (payload, token) { return buatPdfWfh(payload, token); },
  'drive.sinkronAkses': function (payload, token) { return sinkronAksesOlehAdmin(token); }
};

function createAppError(code, message) {
  var err = new Error(message);
  err.appCode = code;
  return err;
}

function getProp(key) {
  return PropertiesService.getScriptProperties().getProperty(key);
}

function setProp(key, value) {
  PropertiesService.getScriptProperties().setProperty(key, String(value));
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(email));
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return jsonResponse({ ok: true, data: { app: 'Aplikasi Bangkom Berkas', status: 'aktif' } });
}

// Amplopnya sama dengan backend lama; "session" berisi token akses Supabase.
function doPost(e) {
  try {
    var req;
    try {
      req = JSON.parse(e.postData.contents);
    } catch (parseErr) {
      throw createAppError('VALIDATION', 'Format JSON permintaan tidak valid.');
    }

    var action = req && req.action;
    if (!action || !Object.prototype.hasOwnProperty.call(RUTE, action)) {
      throw createAppError('NOT_FOUND', 'Aksi tidak dikenali.');
    }
    if (!req.session) {
      throw createAppError('UNAUTHORIZED', 'Sesi login berakhir. Silakan masuk lagi.');
    }

    return jsonResponse({ ok: true, data: RUTE[action](req.payload || {}, req.session) });
  } catch (err) {
    if (err && err.appCode) {
      return jsonResponse({ ok: false, error: { code: err.appCode, message: err.message } });
    }
    console.error('Server error: ' + (err && err.stack ? err.stack : err));
    return jsonResponse({ ok: false, error: { code: 'SERVER', message: 'Terjadi kesalahan pada server. Silakan coba lagi.' } });
  }
}
