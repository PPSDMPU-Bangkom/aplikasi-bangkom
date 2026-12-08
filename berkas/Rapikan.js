// Menyamakan Drive dengan database: siapa boleh membuka apa, dan file mana yang masuk Arsip.
// Dipanggil tiap jam, jadi yang gagal hari ini dicoba lagi sendiri.

function sinkronAksesOlehAdmin(token) {
  rpcPengguna(token, 'berkas_izin', { aksi: 'drive.sinkronAkses' });
  return sinkronAkses();
}

// Aplikasi ini penentu akses: berbagi manual ke folder bersama atau file bukti akan dicabut.
function sinkronAkses() {
  var data = rpcServer('drive_akses', {});
  var aktif = data.anggota
    .filter(function (a) { return a.aktif && isValidEmail(a.email); })
    .map(function (a) { return normalizeEmail(a.email); });

  var root = ambilFolderUtama();
  var gagalAnggota = {};
  SHARED_SUBFOLDERS.forEach(function (nama) {
    samakanViewer(getOrCreateChildFolder(root, nama), aktif, function (email, e) {
      gagalAnggota[email] = e.message;
    });
  });

  var gagalFile = 0;
  data.bukti.forEach(function (bukti) {
    var gagal = false;
    try {
      var file = DriveApp.getFileById(bukti.drive_file_id);
      if (!file.isTrashed()) {
        samakanViewer(file, bukti.pemirsa, function () { gagal = true; });
      }
    } catch (e) {
      gagal = true;
    }
    if (gagal) {
      gagalFile++;
    }
  });

  var pesan = Object.keys(gagalAnggota).map(function (email) { return email + ': ' + gagalAnggota[email]; });
  if (gagalFile) {
    pesan.push(gagalFile + ' file bukti absensi gagal disinkronkan');
  }
  return { warning: pesan.length ? 'Sebagian akses Drive perlu diperiksa. ' + pesan.join('; ') : '' };
}

// Selain pemilik: hanya Viewer, tepat sama dengan daftar yang diminta, tanpa tautan publik.
function samakanViewer(item, seharusnya, gagal) {
  if (item.getSharingAccess() !== DriveApp.Access.PRIVATE) {
    item.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
  }
  var pemilik = normalizeEmail(item.getOwner().getEmail());
  var ingin = seharusnya.map(normalizeEmail).filter(function (e) { return e !== pemilik; });
  var punya = [];

  function periksa(daftar, boleh, cabut) {
    daftar.forEach(function (u) {
      var email = normalizeEmail(u.getEmail());
      if (!email || email === pemilik) {
        return;
      }
      if (boleh.indexOf(email) !== -1) {
        punya.push(email);
        return;
      }
      try {
        cabut(email);
      } catch (e) {
        gagal(email, e);
      }
    });
  }
  // Editor dulu: anggota yang terlanjur Editor dicabut, lalu ditambahkan lagi sebagai Viewer di bawah.
  periksa(item.getEditors(), [], function (email) { item.removeEditor(email); });
  periksa(item.getViewers(), ingin, function (email) { item.removeViewer(email); });

  ingin.forEach(function (email) {
    if (punya.indexOf(email) === -1) {
      try {
        item.addViewer(email);
      } catch (e) {
        gagal(email, e);
      }
    }
  });
}

function rapikanArsip() {
  var selesai = [];
  var asal = {};
  var tugas = rpcServer('berkas_tugas', {});
  tugas.arsip.forEach(function (berkas) {
    var hasil = moveFileToArchive(berkas.drive_file_id, true);
    if (hasil.ok) {
      selesai.push(berkas.drive_file_id);
      if (hasil.asal) {
        asal[berkas.drive_file_id] = hasil.asal;
      }
    } else {
      console.error(hasil.warning + ' (' + berkas.drive_file_id + ')');
    }
  });
  var kembali = pulihkanDariArsip(tugas.kembali || []);
  if (selesai.length || kembali.length) {
    rpcServer('berkas_tandai_arsip', { ids: selesai, kembali: kembali, asal: asal });
  }
  return { jumlah: selesai.length };
}

// File milik data yang dipulihkan admin dikembalikan ke folder asalnya supaya bisa dibuka lagi.
// Folder asal tidak tercatat atau sudah hilang: masuk "Bank Dokumen & Template/Dipulihkan".
function pulihkanDariArsip(daftar) {
  var selesai = [];
  if (!daftar.length) {
    return selesai;
  }
  function folderTujuan(id) {
    if (id) {
      try {
        var asal = DriveApp.getFolderById(id);
        if (!asal.isTrashed()) {
          return asal;
        }
      } catch (e) {
        console.error('Folder asal tidak ditemukan: ' + id);
      }
    }
    var induk = getOrCreateChildFolder(ambilFolderUtama(), 'Bank Dokumen & Template');
    return getOrCreateChildFolder(induk, 'Dipulihkan');
  }
  daftar.forEach(function (berkas) {
    try {
      DriveApp.getFileById(berkas.drive_file_id).moveTo(folderTujuan(berkas.folder_asal));
      selesai.push(berkas.drive_file_id);
    } catch (e) {
      console.error('File gagal dipulihkan: ' + e.message + ' (' + berkas.drive_file_id + ')');
    }
  });
  return selesai;
}

function rapikanTiapJam() {
  try {
    rapikanArsip();
  } catch (e) {
    console.error('Rapikan arsip gagal: ' + e.message);
  }
  try {
    var hasil = sinkronAkses();
    if (hasil.warning) {
      console.error(hasil.warning);
    }
  } catch (e) {
    console.error('Sinkron akses gagal: ' + e.message);
  }
}

// Jalankan sekali dari editor.
function pasangPemicu() {
  var fungsiTerjadwal = ['rapikanTiapJam', 'cadanganHarian', 'kirimEmailTertunda', 'pengingatPagi'];
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (fungsiTerjadwal.indexOf(t.getHandlerFunction()) !== -1) {
      ScriptApp.deleteTrigger(t);
    }
  });
  ScriptApp.newTrigger('rapikanTiapJam').timeBased().everyHours(1).create();
  ScriptApp.newTrigger('cadanganHarian').timeBased().atHour(1).everyDays(1).create();
  ScriptApp.newTrigger('kirimEmailTertunda').timeBased().everyMinutes(10).create();
  ScriptApp.newTrigger('pengingatPagi').timeBased().atHour(7).everyDays(1).create();
}
