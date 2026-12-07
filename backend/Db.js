/**
 * Lapisan akses data Google Spreadsheet untuk Aplikasi Bangkom.
 * Semua kolom disimpan sebagai teks biasa agar Google Sheets tidak mengubah
 * format tanggal atau nomor HP, dan setiap teks dari user disanitasi agar
 * tidak dieksekusi sebagai formula.
 */

var BASE_COLUMNS = [
  'id',
  'created_at',
  'created_by',
  'updated_at',
  'updated_by',
  'deleted'
];

// Kolom baru tiap fase ditambahkan di AKHIR skema agar data lama tidak bergeser.
var DB_SCHEMAS = {
  Users: BASE_COLUMNS.concat([
    'nama', 'email', 'role', 'aktif', 'foto_url', 'pref_email'
  ]),
  Surat: BASE_COLUMNS.concat([
    'jenis', 'no_agenda', 'tahun', 'nomor_surat', 'tanggal_surat',
    'tanggal_terima_kirim', 'asal_tujuan', 'perihal', 'ringkasan',
    'sifat', 'balasan_dari_id',
    'deadline', 'terlaksana_manual', 'terlaksana_at', 'terlaksana_by'
  ]),
  SuratFile: BASE_COLUMNS.concat([
    'surat_id', 'drive_file_id', 'nama', 'mime', 'ukuran'
  ]),
  Disposisi: BASE_COLUMNS.concat([
    'surat_id', 'penerima_id', 'instruksi', 'catatan', 'deadline',
    'status', 'selesai_at',
    'status_by', 'status_at'
  ]),
  TindakLanjut: BASE_COLUMNS.concat([
    'disposisi_id', 'surat_id', 'isi', 'file_ids', 'surat_balasan_id'
  ]),
  Komentar: BASE_COLUMNS.concat([
    'surat_id', 'isi'
  ]),
  Absensi: BASE_COLUMNS.concat([
    'user_id', 'tanggal', 'status', 'jenis_cuti', 'keterangan', 'bukti_file_id',
    'bukti_nama', 'bukti_mime', 'bukti_ukuran'
  ]),
  SaldoCuti: BASE_COLUMNS.concat([
    'user_id', 'tahun', 'saldo_awal', 'sisa_tahun_lalu'
  ]),
  HariLibur: BASE_COLUMNS.concat([
    'tanggal', 'nama', 'jenis'
  ]),
  Agenda: BASE_COLUMNS.concat([
    'judul', 'jenis', 'mulai', 'selesai', 'tempat', 'link',
    'peserta_ids', 'surat_id'
  ]),
  Notulen: BASE_COLUMNS.concat([
    'agenda_id', 'isi', 'file_ids'
  ]),
  Dokumen: BASE_COLUMNS.concat([
    'judul', 'kategori', 'deskripsi', 'versi', 'grup_id', 'drive_file_id'
  ]),
  Regulasi: BASE_COLUMNS.concat([
    'judul', 'nomor', 'tahun', 'kategori', 'status', 'diganti_oleh',
    'tag', 'ringkasan', 'drive_file_id'
  ]),
  Kontak: BASE_COLUMNS.concat([
    'nama', 'instansi', 'jabatan', 'hp', 'email', 'kategori', 'catatan'
  ]),
  Notifikasi: BASE_COLUMNS.concat([
    'user_id', 'jenis', 'pesan', 'link', 'dibaca'
  ]),
  LogAktivitas: BASE_COLUMNS.concat([
    'user_id', 'aksi', 'entitas', 'entitas_id', 'detail'
  ]),
  Pengaturan: BASE_COLUMNS.concat([
    'kunci', 'nilai'
  ])
};

var CACHEABLE_SHEETS = {
  Users: 60,
  Pengaturan: 120,
  HariLibur: 120
};

/**
 * Error terstruktur agar Main.js bisa mengembalikan kode error API yang tepat.
 */
function createAppError(code, message) {
  var err = new Error(message);
  err.appCode = code;
  return err;
}

/**
 * Waktu sekarang dalam format ISO-8601 WIB (+07:00).
 */
function nowWibIso() {
  if (typeof Utilities !== 'undefined' && Utilities.formatDate) {
    return Utilities.formatDate(
      new Date(),
      'Asia/Jakarta',
      "yyyy-MM-dd'T'HH:mm:ss'+07:00'"
    );
  }
  // Fallback untuk pengujian di Node.js
  var d = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return d.toISOString().replace('Z', '+07:00');
}

/**
 * Tanggal hari ini dalam format YYYY-MM-DD (zona waktu Asia/Jakarta).
 */
function todayWibYmd() {
  if (typeof Utilities !== 'undefined' && Utilities.formatDate) {
    return Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd');
  }
  var d = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

/**
 * Validasi string tanggal YYYY-MM-DD sekaligus memastikan tanggal kalender valid.
 */
function isValidYmd(str) {
  if (typeof str !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return false;
  }
  var parts = str.split('-');
  var y = Number(parts[0]);
  var m = Number(parts[1]);
  var d = Number(parts[2]);
  var dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

/**
 * Mencegah formula injection di Google Sheets.
 * Nilai string yang diawali =, +, -, @, tab, atau CR diberi awalan kutip tunggal.
 */
function sanitizeCellValue(value) {
  if (value === null || value === undefined) {
    return '';
  }
  var str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    return "'" + str;
  }
  return str;
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(email));
}

function getProp(key) {
  return PropertiesService.getScriptProperties().getProperty(key);
}

function setProp(key, value) {
  PropertiesService.getScriptProperties().setProperty(key, String(value));
}

var spreadsheetMemo = null;

function getSpreadsheet() {
  var id = getProp('SPREADSHEET_ID');
  if (!id) {
    throw createAppError(
      'SERVER',
      'Database belum siap. Jalankan fungsi setup() di Apps Script terlebih dahulu.'
    );
  }
  // Satu request membaca banyak sheet; membuka ulang tiap kali hanya membuang waktu.
  if (!spreadsheetMemo || spreadsheetMemo.id !== id) {
    spreadsheetMemo = { id: id, ss: SpreadsheetApp.openById(id) };
  }
  return spreadsheetMemo.ss;
}

function getSheetOrThrow(sheetName) {
  var ss = getSpreadsheet();
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    throw createAppError(
      'SERVER',
      'Sheet ' + sheetName + ' tidak ditemukan. Jalankan setup() ulang.'
    );
  }
  return sheet;
}

/**
 * Memastikan sheet memiliki kapasitas kolom minimal sesuai skema.
 * Mencegah error range jika skema bertambah sebelum setup() sempat dijalankan.
 */
function ensureSheetColumnCapacity(sheet, requiredCols) {
  var maxCols = sheet.getMaxColumns();
  if (maxCols < requiredCols) {
    sheet.insertColumnsAfter(maxCols, requiredCols - maxCols);
  }
}

function getCacheKey(sheetName) {
  return 'bangkom_sheet_' + sheetName;
}

function invalidateSheetCache(sheetName) {
  if (!CACHEABLE_SHEETS[sheetName]) {
    return;
  }
  try {
    CacheService.getScriptCache().remove(getCacheKey(sheetName));
  } catch (e) {
    // Abaikan kegagalan cache agar operasi tulis tetap berhasil.
  }
}

/**
 * Membaca nilai pengaturan berdasarkan kunci dengan nilai bawaan.
 */
function getSettingValue(kunci, defaultValue) {
  var rows = dbList('Pengaturan');
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].kunci === kunci && rows[i].nilai !== '') {
      return rows[i].nilai;
    }
  }
  return defaultValue;
}

/**
 * Menyimpan atau memperbarui satu kunci pengaturan di sheet Pengaturan.
 */
function setSettingValue(kunci, nilai, actorId) {
  var rows = dbList('Pengaturan');
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].kunci === kunci) {
      return dbUpdate('Pengaturan', rows[i].id, { nilai: String(nilai) }, actorId);
    }
  }
  return dbInsert('Pengaturan', { kunci: kunci, nilai: String(nilai) }, actorId);
}

/**
 * Membaca seluruh baris dari satu sheet sebagai array of object.
 * Secara default menyaring baris yang sudah di-soft-delete.
 */
function dbList(sheetName, options) {
  var opts = options || {};
  var includeDeleted = Boolean(opts.includeDeleted);
  var rows = readAllRowsRaw(sheetName);
  if (includeDeleted) {
    return rows;
  }
  return rows.filter(function (row) {
    return row.deleted !== 'true';
  });
}

function readAllRowsRaw(sheetName) {
  var ttl = CACHEABLE_SHEETS[sheetName];
  if (ttl) {
    try {
      var cached = CacheService.getScriptCache().get(getCacheKey(sheetName));
      if (cached) {
        return JSON.parse(cached);
      }
    } catch (e) {
      // Lanjut baca dari Spreadsheet jika cache tidak tersedia.
    }
  }

  var sheet = getSheetOrThrow(sheetName);
  var lastRow = sheet.getLastRow();
  var cols = DB_SCHEMAS[sheetName];
  if (lastRow <= 1) {
    return [];
  }

  // Baca sebanyak kolom yang tersedia di sheet agar tetap aman saat migrasi.
  var readCols = Math.min(cols.length, sheet.getMaxColumns());
  var values = sheet.getRange(2, 1, lastRow - 1, readCols).getDisplayValues();
  var result = [];
  for (var i = 0; i < values.length; i++) {
    var raw = values[i];
    if (!raw[0]) {
      continue;
    }
    var obj = {};
    for (var c = 0; c < cols.length; c++) {
      obj[cols[c]] = c < readCols ? raw[c] : '';
    }
    result.push(obj);
  }

  if (ttl) {
    try {
      var serialized = JSON.stringify(result);
      // Batas satu entri CacheService Apps Script adalah 100 KB.
      if (serialized.length < 90000) {
        CacheService.getScriptCache().put(getCacheKey(sheetName), serialized, ttl);
      }
    } catch (e) {
      // Abaikan kegagalan penyimpanan cache.
    }
  }

  return result;
}

function dbFindById(sheetName, id, options) {
  var rows = dbList(sheetName, options);
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].id === id) {
      return rows[i];
    }
  }
  return null;
}

/**
 * Menambahkan satu baris baru ke sheet dengan format teks biasa.
 */
function dbInsert(sheetName, data, actorId) {
  return dbInsertMany(sheetName, [data], actorId)[0];
}

/**
 * Menambahkan banyak baris dengan satu kali tulis (jauh lebih cepat daripada satu-satu).
 */
function dbInsertMany(sheetName, dataList, actorId) {
  var cols = DB_SCHEMAS[sheetName];
  if (!cols) {
    throw createAppError('SERVER', 'Skema sheet tidak dikenal: ' + sheetName);
  }
  if (!dataList.length) {
    return [];
  }

  var sheet = getSheetOrThrow(sheetName);
  ensureSheetColumnCapacity(sheet, cols.length);

  var now = nowWibIso();
  var records = dataList.map(function (data) {
    var record = {
      id: data.id || Utilities.getUuid(),
      created_at: now,
      created_by: actorId || 'system',
      updated_at: now,
      updated_by: actorId || 'system',
      deleted: 'false'
    };
    for (var c = BASE_COLUMNS.length; c < cols.length; c++) {
      var key = cols[c];
      record[key] = data[key] !== undefined && data[key] !== null ? String(data[key]) : '';
    }
    return record;
  });

  var nextRow = sheet.getLastRow() + 1;
  var kurang = nextRow + records.length - 1 - sheet.getMaxRows();
  if (kurang > 0) {
    sheet.insertRowsAfter(sheet.getMaxRows(), kurang);
  }
  var range = sheet.getRange(nextRow, 1, records.length, cols.length);
  range.setNumberFormat('@');
  range.setValues(records.map(function (record) {
    return cols.map(function (col) {
      return sanitizeCellValue(record[col]);
    });
  }));

  invalidateSheetCache(sheetName);
  return records;
}

/**
 * Memperbarui baris berdasarkan id. Hanya kolom yang ada di patch yang berubah.
 */
function dbUpdate(sheetName, id, patch, actorId) {
  var cols = DB_SCHEMAS[sheetName];
  if (!cols) {
    throw createAppError('SERVER', 'Skema sheet tidak dikenal: ' + sheetName);
  }

  var sheet = getSheetOrThrow(sheetName);
  ensureSheetColumnCapacity(sheet, cols.length);

  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) {
    throw createAppError('NOT_FOUND', 'Data tidak ditemukan.');
  }

  var idValues = sheet.getRange(2, 1, lastRow - 1, 1).getDisplayValues();
  var targetRowIndex = -1;
  for (var i = 0; i < idValues.length; i++) {
    if (idValues[i][0] === id) {
      targetRowIndex = i + 2;
      break;
    }
  }

  if (targetRowIndex === -1) {
    throw createAppError('NOT_FOUND', 'Data tidak ditemukan.');
  }

  var currentValues = sheet.getRange(targetRowIndex, 1, 1, cols.length).getDisplayValues()[0];
  var record = {};
  for (var c = 0; c < cols.length; c++) {
    record[cols[c]] = currentValues[c];
  }

  for (var key in patch) {
    if (
      Object.prototype.hasOwnProperty.call(patch, key) &&
      cols.indexOf(key) !== -1 &&
      key !== 'id' &&
      key !== 'created_at' &&
      key !== 'created_by'
    ) {
      record[key] = patch[key] !== undefined && patch[key] !== null ? String(patch[key]) : '';
    }
  }

  record.updated_at = nowWibIso();
  record.updated_by = actorId || 'system';

  var updatedValues = cols.map(function (col) {
    return sanitizeCellValue(record[col]);
  });

  var range = sheet.getRange(targetRowIndex, 1, 1, cols.length);
  range.setNumberFormat('@');
  range.setValues([updatedValues]);

  invalidateSheetCache(sheetName);
  return record;
}

/**
 * Menjalankan callback di dalam ScriptLock untuk mencegah bentrok data.
 */
function withScriptLock(fn) {
  var lock = LockService.getScriptLock();
  var acquired = lock.tryLock(10000);
  if (!acquired) {
    throw createAppError(
      'BUSY',
      'Sistem sedang memproses permintaan lain. Silakan coba beberapa detik lagi.'
    );
  }
  try {
    var result = fn();
    // Tulisan harus sudah masuk spreadsheet sebelum request lain boleh membaca.
    SpreadsheetApp.flush();
    return result;
  } finally {
    lock.releaseLock();
  }
}

/**
 * Mencatat aktivitas penting ke sheet LogAktivitas.
 */
function dbWriteLog(actorUserId, aksi, entitas, entitasId, detail) {
  try {
    dbInsert('LogAktivitas', {
      user_id: actorUserId || 'system',
      aksi: aksi,
      entitas: entitas,
      entitas_id: entitasId || '',
      detail: typeof detail === 'string' ? detail : JSON.stringify(detail || {})
    }, actorUserId || 'system');
  } catch (e) {
    // Kegagalan pencatatan log tidak boleh menggagalkan aksi utama user.
    Logger.log('Gagal mencatat log aktivitas: ' + e.message);
  }
}
