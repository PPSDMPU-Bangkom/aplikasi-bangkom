/**
 * Modul Disposisi, Laporan Tindak Lanjut, Komentar, dan Tugas Saya.
 * Aturan hak akses:
 * - Semua anggota boleh membuat disposisi, mengubah status antara Belum Dikerjakan
 *   dan Proses, serta mengunggah laporan tindak lanjut untuk disposisi siapa pun.
 * - Menandai Selesai dan membuka kembali disposisi yang sudah Selesai HANYA boleh
 *   dilakukan oleh penerima disposisi tersebut (dicek di backend).
 * - Mengubah atau menghapus disposisi boleh oleh pembuat disposisi atau admin
 *   selama statusnya belum Selesai.
 * - Menghapus laporan tindak lanjut dan komentar boleh oleh pembuatnya atau admin
 *   (soft delete; file laporan dipindah ke Arsip; tercatat di log).
 */

var ALLOWED_DISPOSISI_STATUS = ['belum_dikerjakan', 'proses', 'selesai'];

/**
 * Mengecek izin perubahan status disposisi di backend.
 */
function assertCanChangeDisposisiStatus(disposisi, nextStatus, actor) {
  if (ALLOWED_DISPOSISI_STATUS.indexOf(nextStatus) === -1) {
    throw createAppError('VALIDATION', 'Status disposisi tidak valid.');
  }

  var isPenerima = disposisi.penerima_id === actor.id;
  if (nextStatus === 'selesai' && !isPenerima) {
    throw createAppError(
      'FORBIDDEN',
      'Hanya penerima disposisi yang dapat menandai disposisi ini Selesai.'
    );
  }
  if (disposisi.status === 'selesai' && nextStatus !== 'selesai' && !isPenerima) {
    throw createAppError(
      'FORBIDDEN',
      'Hanya penerima disposisi yang dapat membuka kembali disposisi yang sudah Selesai.'
    );
  }
}

/**
 * Mengecek izin ubah/hapus disposisi: pembuat disposisi atau admin, dan belum Selesai.
 */
function assertCanManageDisposisi(disposisi, actor) {
  if (disposisi.status === 'selesai') {
    throw createAppError(
      'VALIDATION',
      'Disposisi yang sudah Selesai tidak dapat diubah atau dihapus.'
    );
  }
  if (actor.role !== 'admin' && disposisi.created_by !== actor.id) {
    throw createAppError(
      'FORBIDDEN',
      'Hanya pembuat disposisi atau admin yang dapat mengubah atau menghapus disposisi ini.'
    );
  }
}

/**
 * Mengecek izin hapus laporan tindak lanjut: pembuat atau admin.
 */
function canDeleteTindakLanjut(tl, actor) {
  return actor.role === 'admin' || tl.created_by === actor.id;
}

/**
 * Mengecek izin hapus komentar: pembuat atau admin.
 */
function canDeleteKomentar(komentar, actor) {
  return actor.role === 'admin' || komentar.created_by === actor.id;
}

/**
 * Action: disposisi.create
 */
function handleDisposisiCreate(payload, ctx) {
  var suratId = String((payload && payload.surat_id) || '').trim();
  var penerimaIds = Array.isArray(payload && payload.penerima_ids)
    ? payload.penerima_ids
    : [];
  var instruksi = String((payload && payload.instruksi) || '').trim();
  var catatan = String((payload && payload.catatan) || '').trim();
  var deadline = String((payload && payload.deadline) || '').trim();

  if (!suratId) {
    throw createAppError('VALIDATION', 'ID dokumen wajib diisi.');
  }
  if (penerimaIds.length === 0) {
    throw createAppError('VALIDATION', 'Pilih minimal satu penerima disposisi.');
  }
  if (!instruksi) {
    throw createAppError('VALIDATION', 'Instruksi disposisi wajib diisi.');
  }
  if (deadline && !isValidYmd(deadline)) {
    throw createAppError('VALIDATION', 'Format deadline harus YYYY-MM-DD.');
  }

  // Hilangkan duplikat ID penerima dalam satu permintaan.
  var uniqueIds = [];
  var seen = {};
  for (var i = 0; i < penerimaIds.length; i++) {
    var pid = String(penerimaIds[i] || '').trim();
    if (pid && !seen[pid]) {
      seen[pid] = true;
      uniqueIds.push(pid);
    }
  }
  if (uniqueIds.length === 0) {
    throw createAppError('VALIDATION', 'Pilih minimal satu penerima disposisi.');
  }

  return withScriptLock(function () {
    var surat = dbFindById('Surat', suratId);
    if (!surat) {
      throw createAppError('NOT_FOUND', 'Dokumen tidak ditemukan.');
    }

    var activeUsers = dbList('Users');
    var activeUserMap = {};
    for (var u = 0; u < activeUsers.length; u++) {
      if (activeUsers[u].aktif === 'true') {
        activeUserMap[activeUsers[u].id] = activeUsers[u];
      }
    }

    for (var j = 0; j < uniqueIds.length; j++) {
      if (!activeUserMap[uniqueIds[j]]) {
        throw createAppError('VALIDATION', 'Ada penerima disposisi yang tidak valid atau sudah nonaktif.');
      }
    }

    // Jika dokumen sebelumnya ditandai terlaksana manual, bersihkan karena status kini mengikuti disposisi.
    if (surat.terlaksana_manual === 'true') {
      dbUpdate('Surat', suratId, {
        terlaksana_manual: 'false',
        terlaksana_at: '',
        terlaksana_by: ''
      }, ctx.user.id);
    }

    var createdItems = [];
    for (var k = 0; k < uniqueIds.length; k++) {
      var rec = dbInsert('Disposisi', {
        surat_id: suratId,
        penerima_id: uniqueIds[k],
        instruksi: instruksi,
        catatan: catatan,
        deadline: deadline,
        status: 'belum_dikerjakan',
        selesai_at: '',
        status_by: ctx.user.id,
        status_at: nowWibIso()
      }, ctx.user.id);

      dbWriteLog(ctx.user.id, 'create', 'Disposisi', rec.id, {
        surat_id: suratId,
        penerima_id: uniqueIds[k],
        instruksi: instruksi,
        deadline: deadline
      });

      createdItems.push({
        id: rec.id,
        surat_id: rec.surat_id,
        penerima_id: rec.penerima_id,
        penerima_nama: activeUserMap[uniqueIds[k]].nama,
        instruksi: rec.instruksi,
        catatan: rec.catatan,
        deadline: rec.deadline,
        status: rec.status,
        selesai_at: '',
        created_at: rec.created_at,
        created_by: rec.created_by,
        created_by_nama: ctx.user.nama
      });
    }

    return { items: createdItems };
  });
}

/**
 * Action: disposisi.update
 */
function handleDisposisiUpdate(payload, ctx) {
  var id = String((payload && payload.id) || '').trim();
  var instruksi = String((payload && payload.instruksi) || '').trim();
  var catatan = String((payload && payload.catatan) || '').trim();
  var deadline = String((payload && payload.deadline) || '').trim();

  if (!id) {
    throw createAppError('VALIDATION', 'ID disposisi wajib diisi.');
  }
  if (!instruksi) {
    throw createAppError('VALIDATION', 'Instruksi disposisi wajib diisi.');
  }
  if (deadline && !isValidYmd(deadline)) {
    throw createAppError('VALIDATION', 'Format deadline harus YYYY-MM-DD.');
  }

  return withScriptLock(function () {
    var disp = dbFindById('Disposisi', id);
    if (!disp) {
      throw createAppError('NOT_FOUND', 'Disposisi tidak ditemukan.');
    }

    assertCanManageDisposisi(disp, ctx.user);

    var updated = dbUpdate('Disposisi', id, {
      instruksi: instruksi,
      catatan: catatan,
      deadline: deadline
    }, ctx.user.id);

    dbWriteLog(ctx.user.id, 'update', 'Disposisi', id, {
      surat_id: disp.surat_id,
      penerima_id: disp.penerima_id,
      instruksi: instruksi,
      deadline: deadline
    });

    return { item: updated };
  });
}

/**
 * Action: disposisi.delete (soft delete)
 */
function handleDisposisiDelete(payload, ctx) {
  var id = String((payload && payload.id) || '').trim();
  if (!id) {
    throw createAppError('VALIDATION', 'ID disposisi wajib diisi.');
  }

  return withScriptLock(function () {
    var disp = dbFindById('Disposisi', id);
    if (!disp) {
      throw createAppError('NOT_FOUND', 'Disposisi tidak ditemukan.');
    }

    assertCanManageDisposisi(disp, ctx.user);

    dbUpdate('Disposisi', id, { deleted: 'true' }, ctx.user.id);
    dbWriteLog(ctx.user.id, 'delete', 'Disposisi', id, {
      surat_id: disp.surat_id,
      penerima_id: disp.penerima_id
    });

    return { deleted: true, id: id };
  });
}

/**
 * Action: disposisi.updateStatus
 */
function handleDisposisiUpdateStatus(payload, ctx) {
  var id = String((payload && payload.id) || '').trim();
  var nextStatus = String((payload && payload.status) || '').trim();

  if (!id) {
    throw createAppError('VALIDATION', 'ID disposisi wajib diisi.');
  }

  return withScriptLock(function () {
    var disp = dbFindById('Disposisi', id);
    if (!disp) {
      throw createAppError('NOT_FOUND', 'Disposisi tidak ditemukan.');
    }

    assertCanChangeDisposisiStatus(disp, nextStatus, ctx.user);

    var now = nowWibIso();
    var updated = dbUpdate('Disposisi', id, {
      status: nextStatus,
      selesai_at: nextStatus === 'selesai' ? now : '',
      status_by: ctx.user.id,
      status_at: now
    }, ctx.user.id);

    dbWriteLog(ctx.user.id, 'status', 'Disposisi', id, {
      surat_id: disp.surat_id,
      penerima_id: disp.penerima_id,
      status_lama: disp.status,
      status_baru: nextStatus
    });

    return { item: updated };
  });
}

/**
 * Action: tindaklanjut.create
 */
function handleTindakLanjutCreate(payload, ctx) {
  var suratId = String((payload && payload.surat_id) || '').trim();
  var disposisiId = String((payload && payload.disposisi_id) || '').trim();
  var isi = String((payload && payload.isi) || '').trim();
  var suratBalasanId = String((payload && payload.surat_balasan_id) || '').trim();
  var hasFiles = Boolean(payload && payload.has_files);

  if (!suratId) {
    throw createAppError('VALIDATION', 'ID dokumen wajib diisi.');
  }
  if (!isi && !hasFiles && !suratBalasanId) {
    throw createAppError(
      'VALIDATION',
      'Isi laporan, lampiran file, atau tautan surat balasan minimal salah satu wajib diisi.'
    );
  }

  return withScriptLock(function () {
    var surat = dbFindById('Surat', suratId);
    if (!surat) {
      throw createAppError('NOT_FOUND', 'Dokumen tidak ditemukan.');
    }

    if (disposisiId) {
      var disp = dbFindById('Disposisi', disposisiId);
      if (!disp || disp.surat_id !== suratId) {
        throw createAppError('VALIDATION', 'Disposisi yang dipilih tidak ditemukan pada dokumen ini.');
      }
    }

    if (suratBalasanId) {
      var balasan = dbFindById('Surat', suratBalasanId);
      if (!balasan || balasan.jenis !== 'keluar') {
        throw createAppError('VALIDATION', 'Surat keluar balasan yang dipilih tidak ditemukan.');
      }
    }

    var created = dbInsert('TindakLanjut', {
      disposisi_id: disposisiId,
      surat_id: suratId,
      isi: isi,
      file_ids: '[]',
      surat_balasan_id: suratBalasanId
    }, ctx.user.id);

    dbWriteLog(ctx.user.id, 'create', 'TindakLanjut', created.id, {
      surat_id: suratId,
      disposisi_id: disposisiId
    });

    return {
      item: {
        id: created.id,
        disposisi_id: created.disposisi_id,
        surat_id: created.surat_id,
        isi: created.isi,
        files: [],
        surat_balasan_id: created.surat_balasan_id,
        created_at: created.created_at,
        created_by: created.created_by,
        created_by_nama: ctx.user.nama
      }
    };
  });
}

/**
 * Action: tindaklanjut.uploadFile (satu file per request)
 */
function handleTindakLanjutUploadFile(payload, ctx) {
  var tlId = String((payload && payload.tindak_lanjut_id) || '').trim();
  if (!tlId) {
    throw createAppError('VALIDATION', 'ID laporan tindak lanjut wajib diisi.');
  }

  var tl = dbFindById('TindakLanjut', tlId);
  if (!tl) {
    throw createAppError('NOT_FOUND', 'Laporan tindak lanjut tidak ditemukan.');
  }

  var surat = dbFindById('Surat', tl.surat_id);
  if (!surat) {
    throw createAppError('NOT_FOUND', 'Dokumen induk tidak ditemukan.');
  }

  var uploaded = uploadTindakLanjutFileToDrive(
    surat,
    payload && payload.nama,
    payload && payload.content_base64
  );

  return withScriptLock(function () {
    var latest = dbFindById('TindakLanjut', tlId);
    if (!latest) {
      throw createAppError('NOT_FOUND', 'Laporan tindak lanjut tidak ditemukan.');
    }

    var existingFiles = parseJsonSafe(latest.file_ids, []);
    var fileEntry = {
      id: Utilities.getUuid(),
      drive_file_id: uploaded.drive_file_id,
      nama: uploaded.nama,
      mime: uploaded.mime,
      ukuran: uploaded.ukuran
    };
    existingFiles.push(fileEntry);

    dbUpdate('TindakLanjut', tlId, {
      file_ids: JSON.stringify(existingFiles)
    }, ctx.user.id);

    dbWriteLog(ctx.user.id, 'upload', 'TindakLanjut', tlId, {
      surat_id: tl.surat_id,
      nama: uploaded.nama
    });

    return { file: fileEntry };
  });
}

/**
 * Action: tindaklanjut.delete (soft delete, hanya pembuat atau admin; file dipindah ke Arsip)
 */
function handleTindakLanjutDelete(payload, ctx) {
  var id = String((payload && payload.id) || '').trim();
  if (!id) {
    throw createAppError('VALIDATION', 'ID laporan tindak lanjut wajib diisi.');
  }

  return withScriptLock(function () {
    var tl = dbFindById('TindakLanjut', id);
    if (!tl) {
      throw createAppError('NOT_FOUND', 'Laporan tindak lanjut tidak ditemukan.');
    }

    if (!canDeleteTindakLanjut(tl, ctx.user)) {
      throw createAppError(
        'FORBIDDEN',
        'Hanya pembuat laporan atau admin yang dapat menghapus laporan tindak lanjut ini.'
      );
    }

    var gagalArsip = [];
    var files = parseJsonSafe(tl.file_ids, []);
    for (var i = 0; i < files.length; i++) {
      if (files[i] && files[i].drive_file_id) {
        if (!moveFileToArchive(files[i].drive_file_id).ok) {
          gagalArsip.push(files[i].nama || files[i].drive_file_id);
        }
      }
    }

    dbUpdate('TindakLanjut', id, { deleted: 'true' }, ctx.user.id);
    dbWriteLog(ctx.user.id, 'delete', 'TindakLanjut', id, {
      surat_id: tl.surat_id,
      disposisi_id: tl.disposisi_id || ''
    });

    return {
      deleted: true,
      id: id,
      warning: gagalArsip.length
        ? 'Laporan sudah dihapus, tetapi file ini gagal dipindahkan ke Arsip: ' + gagalArsip.join(', ')
        : ''
    };
  });
}

/**
 * Action: komentar.create
 */
function handleKomentarCreate(payload, ctx) {
  var suratId = String((payload && payload.surat_id) || '').trim();
  var isi = String((payload && payload.isi) || '').trim();

  if (!suratId) {
    throw createAppError('VALIDATION', 'ID dokumen wajib diisi.');
  }
  if (!isi) {
    throw createAppError('VALIDATION', 'Komentar tidak boleh kosong.');
  }

  return withScriptLock(function () {
    var surat = dbFindById('Surat', suratId);
    if (!surat) {
      throw createAppError('NOT_FOUND', 'Dokumen tidak ditemukan.');
    }

    var created = dbInsert('Komentar', {
      surat_id: suratId,
      isi: isi
    }, ctx.user.id);

    dbWriteLog(ctx.user.id, 'create', 'Komentar', created.id, {
      surat_id: suratId
    });

    return {
      item: {
        id: created.id,
        surat_id: created.surat_id,
        isi: created.isi,
        created_at: created.created_at,
        created_by: created.created_by,
        created_by_nama: ctx.user.nama
      }
    };
  });
}

/**
 * Action: komentar.delete (soft delete, hanya pembuat atau admin)
 */
function handleKomentarDelete(payload, ctx) {
  var id = String((payload && payload.id) || '').trim();
  if (!id) {
    throw createAppError('VALIDATION', 'ID komentar wajib diisi.');
  }

  return withScriptLock(function () {
    var kom = dbFindById('Komentar', id);
    if (!kom) {
      throw createAppError('NOT_FOUND', 'Komentar tidak ditemukan.');
    }

    if (!canDeleteKomentar(kom, ctx.user)) {
      throw createAppError(
        'FORBIDDEN',
        'Hanya pembuat komentar atau admin yang dapat menghapus komentar ini.'
      );
    }

    dbUpdate('Komentar', id, { deleted: 'true' }, ctx.user.id);
    dbWriteLog(ctx.user.id, 'delete', 'Komentar', id, {
      surat_id: kom.surat_id
    });

    return {
      deleted: true,
      id: id
    };
  });
}

/**
 * Menghitung selisih hari (targetYmd - baseYmd) untuk pengelompokan Tugas Saya.
 */
function diffDaysYmd(baseYmd, targetYmd) {
  var a = baseYmd.split('-');
  var b = targetYmd.split('-');
  var msA = Date.UTC(Number(a[0]), Number(a[1]) - 1, Number(a[2]));
  var msB = Date.UTC(Number(b[0]), Number(b[1]) - 1, Number(b[2]));
  return Math.round((msB - msA) / 86400000);
}

/**
 * Mengelompokkan satu disposisi ke kategori Tugas Saya:
 * 'terlambat', 'mendekati' (<= 3 hari), 'aktif', atau 'selesai'.
 */
function classifyTugasGroup(disposisi, todayYmd) {
  if (disposisi.status === 'selesai') {
    return 'selesai';
  }
  var dl = String(disposisi.deadline || '').trim();
  if (!dl) {
    return 'aktif';
  }
  if (dl < todayYmd) {
    return 'terlambat';
  }
  if (diffDaysYmd(todayYmd, dl) <= 3) {
    return 'mendekati';
  }
  return 'aktif';
}

/**
 * Action: tugas.list (disposisi milik user yang sedang login)
 */
function handleTugasList(payload, ctx) {
  var todayYmd = todayWibYmd();
  var userMap = buildUserMap();
  var allSurat = dbList('Surat');
  var suratMap = {};
  for (var i = 0; i < allSurat.length; i++) {
    suratMap[allSurat[i].id] = allSurat[i];
  }

  var myDisp = dbList('Disposisi').filter(function (d) {
    return d.penerima_id === ctx.user.id && Boolean(suratMap[d.surat_id]);
  });

  var items = myDisp.map(function (d) {
    var s = suratMap[d.surat_id];
    var dl = String(d.deadline || '').trim();
    var kelompok = classifyTugasGroup(d, todayYmd);
    return {
      id: d.id,
      surat_id: d.surat_id,
      surat_jenis: s.jenis,
      surat_nomor: s.nomor_surat,
      surat_no_agenda: s.no_agenda || '',
      surat_perihal: s.perihal,
      surat_sifat: s.sifat || 'Biasa',
      surat_asal_tujuan: s.asal_tujuan || '',
      instruksi: d.instruksi || '',
      catatan: d.catatan || '',
      deadline: dl,
      status: d.status || 'belum_dikerjakan',
      selesai_at: d.selesai_at || '',
      created_at: d.created_at,
      created_by: d.created_by,
      created_by_nama: getUserName(userMap, d.created_by),
      kelompok: kelompok,
      terlambat: kelompok === 'terlambat'
    };
  });

  // Urutkan: yang punya deadline lebih awal di atas, tanpa deadline di bawah.
  items.sort(function (a, b) {
    if (a.deadline && b.deadline) {
      return a.deadline.localeCompare(b.deadline);
    }
    if (a.deadline) return -1;
    if (b.deadline) return 1;
    return String(b.created_at).localeCompare(String(a.created_at));
  });

  return {
    items: items,
    hari_ini: todayYmd
  };
}
