// Pemindahan satu kali dari Google Spreadsheet lama ke database Supabase baru.
// Hanya membaca Spreadsheet; tidak pernah menulis atau mengubah isi sheet.

function pindahkanDariSpreadsheet() {
  var ssId = getProp('SPREADSHEET_ID');
  if (!ssId) {
    throw createAppError('VALIDATION', 'SPREADSHEET_ID belum diisi di Script Properties.');
  }

  var ss;
  try {
    ss = SpreadsheetApp.openById(ssId);
  } catch (e) {
    throw createAppError('NOT_FOUND', 'Spreadsheet dengan ID "' + ssId + '" tidak dapat dibuka: ' + e.message);
  }

  var namaSheets = Object.keys(PETA_SHEET);
  var sheets = {};

  // Periksa keberadaan semua sheet dulu agar tidak memindahkan data sebagian.
  for (var i = 0; i < namaSheets.length; i++) {
    var namaSheet = namaSheets[i];
    var sheet = ss.getSheetByName(namaSheet);
    if (!sheet) {
      throw createAppError('VALIDATION', 'Sheet "' + namaSheet + '" tidak ditemukan di Spreadsheet.');
    }
    sheets[namaSheet] = sheet;
  }

  var tabel = {};
  var ringkasan = [];

  for (var j = 0; j < namaSheets.length; j++) {
    var nama = namaSheets[j];
    var namaTabel = PETA_SHEET[nama];
    var values = sheets[nama].getDataRange().getDisplayValues();

    if (!values || values.length <= 1) {
      tabel[namaTabel] = [];
      ringkasan.push({ sheet: nama, tabel: namaTabel, barisSheet: 0, masuk: 0 });
      continue;
    }

    var header = values[0].map(function (h) { return String(h || '').trim(); });
    var idxId = header.indexOf('id');
    if (idxId === -1) {
      throw createAppError('VALIDATION', 'Kolom "id" tidak ditemukan pada baris pertama sheet "' + nama + '".');
    }

    var barisMasuk = [];
    var totalBarisData = values.length - 1;

    for (var r = 1; r < values.length; r++) {
      var row = values[r];
      var idVal = String(row[idxId] || '').trim();
      // Lewati baris kosong atau baris tanpa id.
      if (!idVal) {
        continue;
      }

      var obj = {};
      for (var c = 0; c < header.length; c++) {
        if (!header[c]) {
          continue;
        }
        obj[header[c]] = row[c] !== undefined && row[c] !== null ? String(row[c]) : '';
      }
      barisMasuk.push(obj);
    }

    tabel[namaTabel] = barisMasuk;
    ringkasan.push({ sheet: nama, tabel: namaTabel, barisSheet: totalBarisData, masuk: barisMasuk.length });
  }

  var hasil = rpcServer('cadangan_pulihkan', { versi: 1, tabel: tabel });

  for (var k = 0; k < ringkasan.length; k++) {
    var info = ringkasan[k];
    var jumlahDb = hasil && hasil.jumlah && hasil.jumlah[info.tabel] !== undefined
      ? hasil.jumlah[info.tabel]
      : info.masuk;
    console.log(
      'Tabel ' + info.tabel + ' (' + info.sheet + '): ' +
      info.barisSheet + ' baris di sheet, ' + jumlahDb + ' masuk ke database.'
    );
  }

  return hasil;
}
