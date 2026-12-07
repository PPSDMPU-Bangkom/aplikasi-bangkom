/**
 * Modul Persuratan (5 jenis dokumen: masuk, keluar, sk, nota_dinas, surat_tugas).
 * - Penomoran bersifat manual (nomor_surat wajib, no_agenda opsional).
 * - Dokumen tanpa disposisi bisa ditandai Terlaksana secara manual oleh semua anggota.
 * - Dokumen dengan disposisi mengikuti status penyelesaian disposisinya.
 * - Menghapus dokumen hanya boleh oleh pencatatnya atau admin (soft delete + arsip file Drive).
 */

var ALLOWED_JENIS = ['masuk', 'keluar', 'sk', 'nota_dinas', 'surat_tugas'];
var ALLOWED_SIFAT = ['Biasa', 'Segera', 'Sangat Segera', 'Rahasia'];

function buildUserMap() {
  var users = dbList('Users', { includeDeleted: true });
  var map = {};
  for (var i = 0; i < users.length; i++) {
    map[users[i].id] = users[i];
  }
  return map;
}

function getUserName(userMap, userId) {
  if (!userId || userId === 'system') {
    return 'Sistem';
  }
  return (userMap[userId] && userMap[userId].nama) || 'Pengguna';
}

/**
 * Menghitung status terlaksana, deadline efektif, dan penanda terlambat satu dokumen.
 * Fungsi murni agar mudah dipakai konsisten di daftar/detail dan diuji dengan node --test.
 */
function computeSuratStatus(surat, disposisiList, todayYmd) {
  var activeDisp = (disposisiList || []).filter(function (d) {
    return d.deleted !== 'true';
  });

  var docDeadline = String(surat.deadline || '').trim();
  var status = 'belum_terlaksana';
  var terlaksana = false;
  var effectiveDeadline = docDeadline;
  var terlambat = false;
  var selesaiCount = 0;
  var prosesCount = 0;

  if (activeDisp.length === 0) {
    terlaksana = surat.terlaksana_manual === 'true';
    status = terlaksana ? 'terlaksana' : 'belum_terlaksana';
    terlambat = !terlaksana && Boolean(docDeadline) && docDeadline < todayYmd;
  } else {
    var openDispDeadlines = [];
    for (var i = 0; i < activeDisp.length; i++) {
      var d = activeDisp[i];
      if (d.status === 'selesai') {
        selesaiCount++;
      } else {
        if (d.status === 'proses') {
          prosesCount++;
        }
        var dl = String(d.deadline || '').trim();
        if (dl) {
          openDispDeadlines.push(dl);
        }
      }
    }

    if (selesaiCount === activeDisp.length) {
      status = 'terlaksana';
      terlaksana = true;
    } else if (prosesCount > 0 || selesaiCount > 0) {
      status = 'dalam_proses';
      terlaksana = false;
    } else {
      status = 'didisposisi';
      terlaksana = false;
    }

    openDispDeadlines.sort();
    if (!effectiveDeadline && openDispDeadlines.length > 0) {
      effectiveDeadline = openDispDeadlines[0];
    }

    var docOverdue = Boolean(docDeadline) && docDeadline < todayYmd;
    var dispOverdue = openDispDeadlines.some(function (dl) {
      return dl < todayYmd;
    });
    terlambat = !terlaksana && (docOverdue || dispOverdue);
  }

  return {
    status: status,
    terlaksana: terlaksana,
    effective_deadline: effectiveDeadline,
    terlambat: terlambat,
    disposisi_count: activeDisp.length,
    disposisi_selesai_count: selesaiCount
  };
}

/**
 * Mengecek apakah nomor_surat yang sama sudah ada pada jenis dan tahun yang sama.
 */
function findDuplicateNomorSurat(jenis, tahun, nomorSurat, excludeId) {
  var targetNomor = String(nomorSurat || '').trim().toLowerCase();
  var targetTahun = String(tahun || '').trim();
  if (!targetNomor) {
    return null;
  }
  var all = dbList('Surat');
  for (var i = 0; i < all.length; i++) {
    var s = all[i];
    if (excludeId && s.id === excludeId) {
      continue;
    }
    if (
      s.jenis === jenis &&
      String(s.tahun) === targetTahun &&
      String(s.nomor_surat || '').trim().toLowerCase() === targetNomor
    ) {
      return s;
    }
  }
  return null;
}

/**
 * Memvalidasi dan menormalkan payload surat untuk create maupun update.
 */
function validateSuratPayload(payload, forcedJenis, balasanLama) {
  var jenis = forcedJenis || String((payload && payload.jenis) || '').trim();
  if (ALLOWED_JENIS.indexOf(jenis) === -1) {
    throw createAppError('VALIDATION', 'Jenis dokumen tidak valid.');
  }

  var isMasukKeluar = jenis === 'masuk' || jenis === 'keluar';
  var nomorSurat = String((payload && payload.nomor_surat) || '').trim();
  var noAgenda = String((payload && payload.no_agenda) || '').trim();
  var tanggalSurat = String((payload && payload.tanggal_surat) || '').trim();
  var tanggalTerimaKirim = isMasukKeluar
    ? String((payload && payload.tanggal_terima_kirim) || '').trim()
    : '';
  var asalTujuan = String((payload && payload.asal_tujuan) || '').trim();
  var perihal = String((payload && payload.perihal) || '').trim();
  var ringkasan = String((payload && payload.ringkasan) || '').trim();
  var sifat = String((payload && payload.sifat) || 'Biasa').trim();
  var balasanDariId = jenis === 'keluar'
    ? String((payload && payload.balasan_dari_id) || '').trim()
    : '';
  var deadline = String((payload && payload.deadline) || '').trim();

  if (!nomorSurat) {
    throw createAppError('VALIDATION', 'Nomor surat wajib diisi.');
  }
  if (!isValidYmd(tanggalSurat)) {
    throw createAppError('VALIDATION', 'Tanggal surat wajib diisi dengan format YYYY-MM-DD.');
  }
  if (isMasukKeluar) {
    if (!isValidYmd(tanggalTerimaKirim)) {
      throw createAppError(
        'VALIDATION',
        jenis === 'masuk'
          ? 'Tanggal diterima wajib diisi dengan format YYYY-MM-DD.'
          : 'Tanggal dikirim wajib diisi dengan format YYYY-MM-DD.'
      );
    }
    if (!asalTujuan) {
      throw createAppError(
        'VALIDATION',
        jenis === 'masuk' ? 'Asal surat wajib diisi.' : 'Tujuan surat wajib diisi.'
      );
    }
  }
  if (!perihal) {
    throw createAppError('VALIDATION', 'Perihal wajib diisi.');
  }
  if (ALLOWED_SIFAT.indexOf(sifat) === -1) {
    throw createAppError('VALIDATION', 'Sifat dokumen tidak valid.');
  }
  if (deadline && !isValidYmd(deadline)) {
    throw createAppError('VALIDATION', 'Format deadline harus YYYY-MM-DD.');
  }
  // Tautan lama tidak dicek ulang: dokumennya bisa saja sudah dihapus (masih bisa dipulihkan).
  if (balasanDariId && balasanDariId !== balasanLama) {
    var targetMasuk = dbFindById('Surat', balasanDariId);
    if (!targetMasuk || targetMasuk.jenis !== 'masuk') {
      throw createAppError('VALIDATION', 'Surat masuk yang dibalas tidak ditemukan.');
    }
  }

  // Tahun diambil dari tanggal diterima/dikirim untuk masuk/keluar, dan tanggal surat untuk 3 jenis lain.
  var tahun = isMasukKeluar ? tanggalTerimaKirim.slice(0, 4) : tanggalSurat.slice(0, 4);

  return {
    jenis: jenis,
    no_agenda: noAgenda,
    tahun: tahun,
    nomor_surat: nomorSurat,
    tanggal_surat: tanggalSurat,
    tanggal_terima_kirim: tanggalTerimaKirim,
    asal_tujuan: asalTujuan,
    perihal: perihal,
    ringkasan: ringkasan,
    sifat: sifat,
    balasan_dari_id: balasanDariId,
    deadline: deadline
  };
}

function enrichSuratItem(surat, dispList, filesCount, userMap, todayYmd) {
  var computed = computeSuratStatus(surat, dispList, todayYmd);
  var penerimaIds = [];
  var penerimaNama = [];
  var seen = {};
  for (var i = 0; i < dispList.length; i++) {
    var pid = dispList[i].penerima_id;
    if (pid && !seen[pid]) {
      seen[pid] = true;
      penerimaIds.push(pid);
      penerimaNama.push(getUserName(userMap, pid));
    }
  }

  return {
    id: surat.id,
    jenis: surat.jenis,
    no_agenda: surat.no_agenda || '',
    tahun: surat.tahun || '',
    nomor_surat: surat.nomor_surat || '',
    tanggal_surat: surat.tanggal_surat || '',
    tanggal_terima_kirim: surat.tanggal_terima_kirim || '',
    asal_tujuan: surat.asal_tujuan || '',
    perihal: surat.perihal || '',
    ringkasan: surat.ringkasan || '',
    sifat: surat.sifat || 'Biasa',
    balasan_dari_id: surat.balasan_dari_id || '',
    deadline: surat.deadline || '',
    terlaksana_manual: surat.terlaksana_manual === 'true',
    terlaksana_at: surat.terlaksana_at || '',
    terlaksana_by: surat.terlaksana_by || '',
    terlaksana_by_nama: surat.terlaksana_by ? getUserName(userMap, surat.terlaksana_by) : '',
    created_at: surat.created_at,
    created_by: surat.created_by,
    created_by_nama: getUserName(userMap, surat.created_by),
    updated_at: surat.updated_at,
    updated_by: surat.updated_by,
    status: computed.status,
    terlaksana: computed.terlaksana,
    effective_deadline: computed.effective_deadline,
    terlambat: computed.terlambat,
    disposisi_count: computed.disposisi_count,
    disposisi_selesai_count: computed.disposisi_selesai_count,
    penerima_ids: penerimaIds,
    penerima_nama: penerimaNama,
    file_count: filesCount
  };
}

/**
 * Cek hak hapus dokumen: hanya pencatat atau admin.
 */
function canDeleteSurat(surat, actor) {
  return actor.role === 'admin' || surat.created_by === actor.id;
}

/**
 * Cek hak hapus file lampiran: pencatat surat, pengunggah file, atau admin.
 */
function canDeleteSuratFile(surat, fileRecord, actor) {
  return (
    actor.role === 'admin' ||
    surat.created_by === actor.id ||
    fileRecord.created_by === actor.id
  );
}

/**
 * Action: surat.list
 */
function handleSuratList(payload, ctx) {
  var jenisFilter = String((payload && payload.jenis) || '').trim();
  if (jenisFilter && ALLOWED_JENIS.indexOf(jenisFilter) === -1) {
    throw createAppError('VALIDATION', 'Filter jenis dokumen tidak valid.');
  }

  var todayYmd = todayWibYmd();
  var userMap = buildUserMap();
  var allSurat = dbList('Surat');
  var allDisp = dbList('Disposisi');
  var allFiles = dbList('SuratFile');

  var dispBySurat = {};
  for (var i = 0; i < allDisp.length; i++) {
    var d = allDisp[i];
    if (!dispBySurat[d.surat_id]) {
      dispBySurat[d.surat_id] = [];
    }
    dispBySurat[d.surat_id].push(d);
  }

  var fileCountBySurat = {};
  for (var f = 0; f < allFiles.length; f++) {
    var sf = allFiles[f];
    fileCountBySurat[sf.surat_id] = (fileCountBySurat[sf.surat_id] || 0) + 1;
  }

  var filtered = jenisFilter
    ? allSurat.filter(function (s) { return s.jenis === jenisFilter; })
    : allSurat;

  var items = filtered.map(function (s) {
    return enrichSuratItem(
      s,
      dispBySurat[s.id] || [],
      fileCountBySurat[s.id] || 0,
      userMap,
      todayYmd
    );
  });

  // Bawaan urut terbaru dicatat.
  items.sort(function (a, b) {
    return String(b.created_at).localeCompare(String(a.created_at));
  });

  return {
    items: items,
    hari_ini: todayYmd,
    max_upload_mb: getMaxUploadMb()
  };
}

function parseJsonSafe(str, fallback) {
  if (!str) {
    return fallback;
  }
  try {
    return JSON.parse(str);
  } catch (e) {
    return fallback;
  }
}

/**
 * Menyusun timeline riwayat yang mudah dibaca untuk satu dokumen.
 */
function buildSuratRiwayat(suratId, userMap) {
  var logs = dbList('LogAktivitas');
  var matched = [];

  for (var i = 0; i < logs.length; i++) {
    var log = logs[i];
    var detailObj = parseJsonSafe(log.detail, null);
    var belongs =
      (log.entitas === 'Surat' && log.entitas_id === suratId) ||
      (detailObj && detailObj.surat_id === suratId);

    if (!belongs) {
      continue;
    }

    matched.push({
      id: log.id,
      waktu: log.created_at,
      pelaku_id: log.user_id,
      pelaku_nama: getUserName(userMap, log.user_id),
      aksi: log.aksi,
      entitas: log.entitas,
      ringkasan: formatLogRingkasan(log, detailObj, userMap)
    });
  }

  matched.sort(function (a, b) {
    return String(a.waktu).localeCompare(String(b.waktu));
  });

  return matched;
}

function formatLogRingkasan(log, detailObj, userMap) {
  var d = detailObj || {};
  if (log.entitas === 'Surat') {
    if (log.aksi === 'create') return 'Mencatat dokumen';
    if (log.aksi === 'update') return 'Memperbarui data dokumen';
    if (log.aksi === 'delete') return 'Menghapus dokumen';
    if (log.aksi === 'terlaksana') {
      return d.terlaksana
        ? 'Menandai dokumen Terlaksana'
        : 'Membatalkan tanda Terlaksana';
    }
  }
  if (log.entitas === 'SuratFile') {
    if (log.aksi === 'upload') return 'Mengunggah file "' + (d.nama || '') + '"';
    if (log.aksi === 'delete') return 'Menghapus file "' + (d.nama || '') + '"';
  }
  if (log.entitas === 'Disposisi') {
    var penerima = d.penerima_id ? getUserName(userMap, d.penerima_id) : (d.penerima_nama || '');
    if (log.aksi === 'create') {
      return 'Mendisposisikan ke ' + penerima + (d.instruksi ? ' (' + d.instruksi + ')' : '');
    }
    if (log.aksi === 'update') {
      return 'Memperbarui disposisi untuk ' + penerima;
    }
    if (log.aksi === 'delete') {
      return 'Menghapus disposisi untuk ' + penerima;
    }
    if (log.aksi === 'status') {
      var labelMap = {
        belum_dikerjakan: 'Belum Dikerjakan',
        proses: 'Proses',
        selesai: 'Selesai'
      };
      return 'Mengubah status disposisi ' + penerima + ' menjadi ' + (labelMap[d.status_baru] || d.status_baru);
    }
  }
  if (log.entitas === 'TindakLanjut') {
    if (log.aksi === 'create') return 'Menambahkan laporan tindak lanjut';
    if (log.aksi === 'upload') return 'Mengunggah file laporan "' + (d.nama || '') + '"';
    if (log.aksi === 'delete') return 'Menghapus laporan tindak lanjut';
  }
  if (log.entitas === 'Komentar') {
    if (log.aksi === 'create') return 'Menambahkan komentar';
    if (log.aksi === 'delete') return 'Menghapus komentar';
  }
  return log.aksi + ' ' + log.entitas;
}

/**
 * Action: surat.detail
 */
function handleSuratDetail(payload, ctx) {
  var id = String((payload && payload.id) || '').trim();
  if (!id) {
    throw createAppError('VALIDATION', 'ID dokumen wajib diisi.');
  }

  var surat = dbFindById('Surat', id);
  if (!surat) {
    throw createAppError('NOT_FOUND', 'Dokumen tidak ditemukan.');
  }

  var todayYmd = todayWibYmd();
  var userMap = buildUserMap();
  var allSurat = dbList('Surat');
  var suratById = {};
  for (var sIdx = 0; sIdx < allSurat.length; sIdx++) {
    suratById[allSurat[sIdx].id] = allSurat[sIdx];
  }

  var files = dbList('SuratFile').filter(function (f) {
    return f.surat_id === id;
  }).map(function (f) {
    return {
      id: f.id,
      surat_id: f.surat_id,
      drive_file_id: f.drive_file_id,
      nama: f.nama,
      mime: f.mime,
      ukuran: Number(f.ukuran) || 0,
      created_at: f.created_at,
      created_by: f.created_by,
      created_by_nama: getUserName(userMap, f.created_by)
    };
  });

  var disposisiRows = dbList('Disposisi').filter(function (d) {
    return d.surat_id === id;
  });
  disposisiRows.sort(function (a, b) {
    return String(a.created_at).localeCompare(String(b.created_at));
  });

  var disposisi = disposisiRows.map(function (d) {
    var dl = String(d.deadline || '').trim();
    var terlambat = d.status !== 'selesai' && Boolean(dl) && dl < todayYmd;
    return {
      id: d.id,
      surat_id: d.surat_id,
      penerima_id: d.penerima_id,
      penerima_nama: getUserName(userMap, d.penerima_id),
      instruksi: d.instruksi || '',
      catatan: d.catatan || '',
      deadline: dl,
      status: d.status || 'belum_dikerjakan',
      selesai_at: d.selesai_at || '',
      status_by: d.status_by || '',
      status_by_nama: d.status_by ? getUserName(userMap, d.status_by) : '',
      status_at: d.status_at || '',
      created_at: d.created_at,
      created_by: d.created_by,
      created_by_nama: getUserName(userMap, d.created_by),
      terlambat: terlambat
    };
  });

  var tindakLanjutRows = dbList('TindakLanjut').filter(function (t) {
    return t.surat_id === id;
  });
  tindakLanjutRows.sort(function (a, b) {
    return String(b.created_at).localeCompare(String(a.created_at));
  });

  var tindakLanjut = tindakLanjutRows.map(function (t) {
    var balasan = t.surat_balasan_id ? suratById[t.surat_balasan_id] : null;
    return {
      id: t.id,
      disposisi_id: t.disposisi_id || '',
      surat_id: t.surat_id,
      isi: t.isi || '',
      files: parseJsonSafe(t.file_ids, []),
      surat_balasan_id: t.surat_balasan_id || '',
      surat_balasan: balasan
        ? { id: balasan.id, nomor_surat: balasan.nomor_surat, perihal: balasan.perihal }
        : null,
      created_at: t.created_at,
      created_by: t.created_by,
      created_by_nama: getUserName(userMap, t.created_by)
    };
  });

  var komentarRows = dbList('Komentar').filter(function (k) {
    return k.surat_id === id;
  });
  komentarRows.sort(function (a, b) {
    return String(a.created_at).localeCompare(String(b.created_at));
  });

  var komentar = komentarRows.map(function (k) {
    return {
      id: k.id,
      surat_id: k.surat_id,
      isi: k.isi,
      created_at: k.created_at,
      created_by: k.created_by,
      created_by_nama: getUserName(userMap, k.created_by)
    };
  });

  var item = enrichSuratItem(surat, disposisiRows, files.length, userMap, todayYmd);

  // Tautan balasan (hanya antara surat masuk & surat keluar).
  var balasanDari = null;
  if (surat.jenis === 'keluar' && surat.balasan_dari_id && suratById[surat.balasan_dari_id]) {
    var src = suratById[surat.balasan_dari_id];
    balasanDari = {
      id: src.id,
      nomor_surat: src.nomor_surat,
      perihal: src.perihal,
      tanggal_surat: src.tanggal_surat
    };
  }

  var suratBalasan = [];
  if (surat.jenis === 'masuk') {
    for (var bIdx = 0; bIdx < allSurat.length; bIdx++) {
      var candidate = allSurat[bIdx];
      if (candidate.jenis === 'keluar' && candidate.balasan_dari_id === id) {
        suratBalasan.push({
          id: candidate.id,
          nomor_surat: candidate.nomor_surat,
          perihal: candidate.perihal,
          tanggal_surat: candidate.tanggal_surat
        });
      }
    }
  }

  item.balasan_dari = balasanDari;
  item.surat_balasan = suratBalasan;

  return {
    surat: item,
    files: files,
    disposisi: disposisi,
    tindak_lanjut: tindakLanjut,
    komentar: komentar,
    riwayat: buildSuratRiwayat(id, userMap),
    hari_ini: todayYmd,
    max_upload_mb: getMaxUploadMb()
  };
}

/**
 * Action: surat.create
 */
function handleSuratCreate(payload, ctx) {
  var data = validateSuratPayload(payload, null);

  return withScriptLock(function () {
    var dup = findDuplicateNomorSurat(data.jenis, data.tahun, data.nomor_surat, null);
    var warning = dup
      ? 'Peringatan: Nomor surat "' + data.nomor_surat + '" sudah pernah dicatat pada jenis dan tahun yang sama. Dokumen tetap disimpan.'
      : '';

    var created = dbInsert('Surat', {
      jenis: data.jenis,
      no_agenda: data.no_agenda,
      tahun: data.tahun,
      nomor_surat: data.nomor_surat,
      tanggal_surat: data.tanggal_surat,
      tanggal_terima_kirim: data.tanggal_terima_kirim,
      asal_tujuan: data.asal_tujuan,
      perihal: data.perihal,
      ringkasan: data.ringkasan,
      sifat: data.sifat,
      balasan_dari_id: data.balasan_dari_id,
      deadline: data.deadline,
      terlaksana_manual: 'false',
      terlaksana_at: '',
      terlaksana_by: ''
    }, ctx.user.id);

    dbWriteLog(ctx.user.id, 'create', 'Surat', created.id, {
      surat_id: created.id,
      jenis: data.jenis,
      nomor_surat: data.nomor_surat
    });

    var userMap = buildUserMap();
    return {
      item: enrichSuratItem(created, [], 0, userMap, todayWibYmd()),
      warning: warning
    };
  });
}

/**
 * Action: surat.update
 */
function handleSuratUpdate(payload, ctx) {
  var id = String((payload && payload.id) || '').trim();
  if (!id) {
    throw createAppError('VALIDATION', 'ID dokumen wajib diisi.');
  }

  return withScriptLock(function () {
    var existing = dbFindById('Surat', id);
    if (!existing) {
      throw createAppError('NOT_FOUND', 'Dokumen tidak ditemukan.');
    }

    var data = validateSuratPayload(payload, existing.jenis, existing.balasan_dari_id);
    var dup = findDuplicateNomorSurat(existing.jenis, data.tahun, data.nomor_surat, id);
    var warning = dup
      ? 'Peringatan: Nomor surat "' + data.nomor_surat + '" sudah pernah dicatat pada jenis dan tahun yang sama. Perubahan tetap disimpan.'
      : '';

    var updated = dbUpdate('Surat', id, {
      no_agenda: data.no_agenda,
      tahun: data.tahun,
      nomor_surat: data.nomor_surat,
      tanggal_surat: data.tanggal_surat,
      tanggal_terima_kirim: data.tanggal_terima_kirim,
      asal_tujuan: data.asal_tujuan,
      perihal: data.perihal,
      ringkasan: data.ringkasan,
      sifat: data.sifat,
      balasan_dari_id: data.balasan_dari_id,
      deadline: data.deadline
    }, ctx.user.id);

    dbWriteLog(ctx.user.id, 'update', 'Surat', id, {
      surat_id: id,
      nomor_surat: data.nomor_surat
    });

    var userMap = buildUserMap();
    var disp = dbList('Disposisi').filter(function (d) { return d.surat_id === id; });
    var filesCount = dbList('SuratFile').filter(function (f) { return f.surat_id === id; }).length;
    return {
      item: enrichSuratItem(updated, disp, filesCount, userMap, todayWibYmd()),
      warning: warning
    };
  });
}

/**
 * Action: surat.toggleTerlaksana (hanya dokumen tanpa disposisi)
 */
function handleSuratToggleTerlaksana(payload, ctx) {
  var id = String((payload && payload.id) || '').trim();
  if (!id) {
    throw createAppError('VALIDATION', 'ID dokumen wajib diisi.');
  }

  return withScriptLock(function () {
    var existing = dbFindById('Surat', id);
    if (!existing) {
      throw createAppError('NOT_FOUND', 'Dokumen tidak ditemukan.');
    }

    var activeDisp = dbList('Disposisi').filter(function (d) {
      return d.surat_id === id;
    });
    if (activeDisp.length > 0) {
      throw createAppError(
        'VALIDATION',
        'Status dokumen yang sudah didisposisikan mengikuti penyelesaian disposisi dan tidak dapat diubah manual.'
      );
    }

    var nextState = typeof (payload && payload.terlaksana) === 'boolean'
      ? payload.terlaksana
      : existing.terlaksana_manual !== 'true';

    var updated = dbUpdate('Surat', id, {
      terlaksana_manual: nextState ? 'true' : 'false',
      terlaksana_at: nextState ? nowWibIso() : '',
      terlaksana_by: nextState ? ctx.user.id : ''
    }, ctx.user.id);

    dbWriteLog(ctx.user.id, 'terlaksana', 'Surat', id, {
      surat_id: id,
      terlaksana: nextState
    });

    var userMap = buildUserMap();
    var filesCount = dbList('SuratFile').filter(function (f) { return f.surat_id === id; }).length;
    return {
      item: enrichSuratItem(updated, [], filesCount, userMap, todayWibYmd())
    };
  });
}

/**
 * Action: surat.delete (soft delete, hanya pencatat atau admin)
 */
function handleSuratDelete(payload, ctx) {
  var id = String((payload && payload.id) || '').trim();
  if (!id) {
    throw createAppError('VALIDATION', 'ID dokumen wajib diisi.');
  }

  return withScriptLock(function () {
    var existing = dbFindById('Surat', id);
    if (!existing) {
      throw createAppError('NOT_FOUND', 'Dokumen tidak ditemukan.');
    }
    if (!canDeleteSurat(existing, ctx.user)) {
      throw createAppError(
        'FORBIDDEN',
        'Hanya pencatat dokumen atau admin yang dapat menghapus dokumen ini.'
      );
    }

    var gagalArsip = [];

    // Soft delete & arsipkan seluruh file lampiran surat.
    var files = dbList('SuratFile').filter(function (f) { return f.surat_id === id; });
    for (var f = 0; f < files.length; f++) {
      dbUpdate('SuratFile', files[f].id, { deleted: 'true' }, ctx.user.id);
      if (!moveFileToArchive(files[f].drive_file_id).ok) {
        gagalArsip.push(files[f].nama);
      }
    }

    // Soft delete tindak lanjut dan arsipkan file lampirannya.
    var tlRows = dbList('TindakLanjut').filter(function (t) { return t.surat_id === id; });
    for (var t = 0; t < tlRows.length; t++) {
      dbUpdate('TindakLanjut', tlRows[t].id, { deleted: 'true' }, ctx.user.id);
      var tlFiles = parseJsonSafe(tlRows[t].file_ids, []);
      for (var tf = 0; tf < tlFiles.length; tf++) {
        if (!moveFileToArchive(tlFiles[tf].drive_file_id).ok) {
          gagalArsip.push(tlFiles[tf].nama);
        }
      }
    }

    // Soft delete disposisi dan komentar terkait.
    var dispRows = dbList('Disposisi').filter(function (d) { return d.surat_id === id; });
    for (var d = 0; d < dispRows.length; d++) {
      dbUpdate('Disposisi', dispRows[d].id, { deleted: 'true' }, ctx.user.id);
    }
    var komRows = dbList('Komentar').filter(function (k) { return k.surat_id === id; });
    for (var k = 0; k < komRows.length; k++) {
      dbUpdate('Komentar', komRows[k].id, { deleted: 'true' }, ctx.user.id);
    }

    dbUpdate('Surat', id, { deleted: 'true' }, ctx.user.id);
    dbWriteLog(ctx.user.id, 'delete', 'Surat', id, {
      surat_id: id,
      nomor_surat: existing.nomor_surat
    });

    return {
      deleted: true,
      id: id,
      warning: gagalArsip.length
        ? 'File ini gagal dipindahkan ke Arsip dan masih bisa dibuka anggota di Drive: ' + gagalArsip.join(', ')
        : ''
    };
  });
}

/**
 * Action: surat.uploadFile (satu file per request, validasi di backend)
 */
function handleSuratUploadFile(payload, ctx) {
  var suratId = String((payload && payload.surat_id) || '').trim();
  if (!suratId) {
    throw createAppError('VALIDATION', 'ID dokumen wajib diisi.');
  }

  var surat = dbFindById('Surat', suratId);
  if (!surat) {
    throw createAppError('NOT_FOUND', 'Dokumen tidak ditemukan.');
  }

  // Upload ke Drive dilakukan di luar lock agar tidak menahan lock terlalu lama.
  var uploaded = uploadSuratFileToDrive(
    surat,
    payload && payload.nama,
    payload && payload.content_base64
  );

  return withScriptLock(function () {
    var created = dbInsert('SuratFile', {
      surat_id: suratId,
      drive_file_id: uploaded.drive_file_id,
      nama: uploaded.nama,
      mime: uploaded.mime,
      ukuran: String(uploaded.ukuran)
    }, ctx.user.id);

    dbWriteLog(ctx.user.id, 'upload', 'SuratFile', created.id, {
      surat_id: suratId,
      nama: uploaded.nama
    });

    return {
      file: {
        id: created.id,
        surat_id: created.surat_id,
        drive_file_id: created.drive_file_id,
        nama: created.nama,
        mime: created.mime,
        ukuran: uploaded.ukuran,
        created_at: created.created_at,
        created_by: created.created_by,
        created_by_nama: ctx.user.nama
      }
    };
  });
}

/**
 * Action: surat.deleteFile (hanya pencatat dokumen, pengunggah file, atau admin)
 */
function handleSuratDeleteFile(payload, ctx) {
  var id = String((payload && payload.id) || '').trim();
  if (!id) {
    throw createAppError('VALIDATION', 'ID file wajib diisi.');
  }

  return withScriptLock(function () {
    var fileRec = dbFindById('SuratFile', id);
    if (!fileRec) {
      throw createAppError('NOT_FOUND', 'File tidak ditemukan.');
    }

    var surat = dbFindById('Surat', fileRec.surat_id);
    if (!surat) {
      throw createAppError('NOT_FOUND', 'Dokumen induk tidak ditemukan.');
    }

    if (!canDeleteSuratFile(surat, fileRec, ctx.user)) {
      throw createAppError(
        'FORBIDDEN',
        'Hanya pencatat dokumen, pengunggah file, atau admin yang dapat menghapus file ini.'
      );
    }

    dbUpdate('SuratFile', id, { deleted: 'true' }, ctx.user.id);
    var archived = moveFileToArchive(fileRec.drive_file_id);

    dbWriteLog(ctx.user.id, 'delete', 'SuratFile', id, {
      surat_id: fileRec.surat_id,
      nama: fileRec.nama
    });

    return {
      deleted: true,
      id: id,
      warning: archived.warning
    };
  });
}
