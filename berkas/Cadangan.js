// Cadangan harian database ke Google Drive dan pemulihan dari file cadangan.

var BACKUP_FOLDER_NAME = 'Cadangan';
var BACKUP_RETENTION_DAYS = 30;

// Menjalankan cadangan harian (dipanggil pemicu pukul 01.00 WIB atau manual).
function cadanganHarian() {
  var root = ambilFolderUtama();
  var folderCadangan = getOrCreateChildFolder(root, BACKUP_FOLDER_NAME);

  // Keamanan: file cadangan memuat seluruh data termasuk email dan log, jangan simpan jika folder dibagikan.
  try {
    assertFolderPrivate(folderCadangan);
  } catch (e) {
    console.error('Cadangan dibatalkan karena folder tidak privat: ' + e.message);
    return;
  }

  var data = rpcServer('cadangan_ambil', {});
  var isiJson = JSON.stringify(data, null, 2);
  var hariIni = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd');
  var namaFile = 'cadangan-' + hariIni + '.json';

  // Timpa isi jika file hari ini sudah ada (misal dijalankan ulang manual).
  // Drive juga mengembalikan file di Sampah; menulis ke sana berarti cadangannya ikut terbuang.
  var existing = folderCadangan.getFilesByName(namaFile);
  var fileLama = null;
  while (existing.hasNext() && !fileLama) {
    var calon = existing.next();
    if (!calon.isTrashed()) {
      fileLama = calon;
    }
  }
  if (fileLama) {
    fileLama.setContent(isiJson);
  } else {
    var blob = Utilities.newBlob(isiJson, 'application/json', namaFile);
    folderCadangan.createFile(blob);
  }

  bersihkanCadanganLama(folderCadangan, hariIni);
}

// Membuang ke Sampah Drive file cadangan yang tanggal di namanya lebih dari 30 hari lalu.
function bersihkanCadanganLama(folderCadangan, hariIniStr) {
  var bagianHariIni = hariIniStr.split('-');
  var batasMs = Date.UTC(
    parseInt(bagianHariIni[0], 10),
    parseInt(bagianHariIni[1], 10) - 1,
    parseInt(bagianHariIni[2], 10)
  ) - BACKUP_RETENTION_DAYS * 24 * 60 * 60 * 1000;

  var files = folderCadangan.getFiles();
  while (files.hasNext()) {
    var file = files.next();
    if (file.isTrashed()) {
      continue;
    }
    var nama = file.getName();
    var cocok = /^cadangan-(\d{4})-(\d{2})-(\d{2})\.json$/.exec(nama);
    if (!cocok) {
      // File lain di folder Cadangan jangan disentuh.
      continue;
    }
    var tglFileMs = Date.UTC(
      parseInt(cocok[1], 10),
      parseInt(cocok[2], 10) - 1,
      parseInt(cocok[3], 10)
    );
    if (tglFileMs < batasMs) {
      file.setTrashed(true);
    }
  }
}

// Memulihkan database kosong dari satu file cadangan JSON di Google Drive.
function pulihkanDariFile(fileId) {
  if (!fileId) {
    throw createAppError('VALIDATION', 'ID file cadangan wajib diisi.');
  }
  var file = DriveApp.getFileById(fileId);
  var isi = JSON.parse(file.getBlob().getDataAsString());
  var hasil = rpcServer('cadangan_pulihkan', isi);
  console.log('Pemulihan selesai: ' + JSON.stringify(hasil.jumlah));
  return hasil;
}
