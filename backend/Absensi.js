/**
 * Modul Absensi / Rencana Kehadiran, Hari Libur, dan Saldo Cuti.
 *
 * Aturan utama:
 * - Satu baris per orang per tanggal di sheet Absensi.
 * - Status dan jenis cuti terlihat semua anggota; keterangan dan bukti HANYA
 *   dikirim ke pemilik data dan admin.
 * - Admin boleh mengisi/mengubah/menghapus absensi anggota lain; tercatat di log.
 * - Tanggal yang sudah lewat masih boleh diubah; tercatat di log.
 * - Isian rentang tanggal melewati Sabtu, Minggu, dan hari libur; khusus
 *   Dinas Luar dan Tugas Belajar boleh mencentang "termasuk hari libur".
 * - Hanya Cuti Tahunan pada hari kerja yang memotong saldo cuti. Cuti bersama
 *   default tidak memotong saldo (dikendalikan pengaturan cuti_bersama_potong_saldo).
 * - Jika saldo cuti tidak cukup, tampilkan peringatan tetapi tetap boleh disimpan.
 * - Sisa cuti 2026 diisi admin per hari ini; saldo 2027+ dihitung otomatis
 *   (default 12 + sisa tahun lalu maksimal 6) dan dapat dikoreksi admin.
 */

var ALLOWED_ABSENSI_STATUS = [
  'WFO',
  'WFH',
  'Cuti',
  'Sakit',
  'Dinas Luar',
  'Tugas Belajar'
];

var ALLOWED_JENIS_CUTI = [
  'Tahunan',
  'Besar',
  'Sakit',
  'Melahirkan',
  'Alasan Penting',
  'Di Luar Tanggungan Negara'
];

var ALLOWED_HARI_LIBUR_JENIS = ['libur', 'cuti_bersama'];

var STATUS_BOLEH_HARI_LIBUR = ['Dinas Luar', 'Tugas Belajar'];

var MAX_RENTANG_HARI = 366;

/**
 * Mengembalikan hari dalam minggu untuk tanggal YYYY-MM-DD:
 * 0 = Minggu, 1 = Senin, ..., 5 = Jumat, 6 = Sabtu.
 */
function getDayOfWeekYmd(ymd) {
  var parts = ymd.split('-');
  var dt = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])));
  return dt.getUTCDay();
}

function isWeekendYmd(ymd) {
  var dow = getDayOfWeekYmd(ymd);
  return dow === 0 || dow === 6;
}

function addDaysYmd(ymd, deltaDays) {
  var parts = ymd.split('-');
  var dt = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]) + deltaDays));
  var y = dt.getUTCFullYear();
  var m = String(dt.getUTCMonth() + 1);
  var d = String(dt.getUTCDate());
  return y + '-' + (m.length < 2 ? '0' + m : m) + '-' + (d.length < 2 ? '0' + d : d);
}

/**
 * Membangun peta tanggal -> record HariLibur untuk pencarian cepat.
 */
function buildHariLiburMap(hariLiburRows) {
  var map = {};
  var rows = hariLiburRows || [];
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].deleted === 'true') {
      continue;
    }
    var tgl = String(rows[i].tanggal || '').trim();
    if (tgl) {
      map[tgl] = rows[i];
    }
  }
  return map;
}

/**
 * Mengecek apakah tanggal YYYY-MM-DD adalah hari kerja (Senin-Jumat dan bukan
 * hari libur nasional maupun cuti bersama).
 */
function isHariKerja(ymd, hariLiburMap) {
  if (!isValidYmd(ymd) || isWeekendYmd(ymd)) {
    return false;
  }
  if (hariLiburMap && hariLiburMap[ymd]) {
    return false;
  }
  return true;
}

/**
 * Memperluas rentang tanggal mulai..selesai menjadi daftar tanggal YYYY-MM-DD
 * sesuai aturan hari dalam minggu, akhir pekan, dan hari libur.
 */
function expandAbsensiDates(mulaiYmd, selesaiYmd, hariMinggu, status, termasukHariLibur, hariLiburMap) {
  if (!isValidYmd(mulaiYmd)) {
    throw createAppError('VALIDATION', 'Tanggal mulai wajib diisi dengan format YYYY-MM-DD.');
  }
  var endYmd = selesaiYmd ? String(selesaiYmd).trim() : mulaiYmd;
  if (!isValidYmd(endYmd)) {
    throw createAppError('VALIDATION', 'Tanggal selesai tidak valid (format YYYY-MM-DD).');
  }
  if (endYmd < mulaiYmd) {
    throw createAppError('VALIDATION', 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.');
  }

  var allowHoliday = Boolean(termasukHariLibur) && STATUS_BOLEH_HARI_LIBUR.indexOf(status) !== -1;

  // Normalisasi filter hari dalam minggu (0..6). Jika kosong, semua hari dalam rentang dicek.
  var hariSet = null;
  if (Array.isArray(hariMinggu) && hariMinggu.length > 0) {
    hariSet = {};
    for (var h = 0; h < hariMinggu.length; h++) {
      var num = Number(hariMinggu[h]);
      if (num >= 0 && num <= 6) {
        hariSet[num] = true;
      }
    }
    if (Object.keys(hariSet).length === 0) {
      hariSet = null;
    }
  }

  var dates = [];
  var skipped = 0;
  var cur = mulaiYmd;
  var guard = 0;

  while (cur <= endYmd) {
    guard++;
    if (guard > MAX_RENTANG_HARI) {
      throw createAppError(
        'VALIDATION',
        'Rentang tanggal maksimal ' + MAX_RENTANG_HARI + ' hari dalam satu kali pengisian.'
      );
    }

    var dow = getDayOfWeekYmd(cur);
    var matchDow = !hariSet || Boolean(hariSet[dow]);
    var nonWorking = isWeekendYmd(cur) || Boolean(hariLiburMap && hariLiburMap[cur]);

    if (matchDow) {
      if (!nonWorking || allowHoliday) {
        dates.push(cur);
      } else {
        skipped++;
      }
    }

    cur = addDaysYmd(cur, 1);
  }

  return {
    dates: dates,
    skippedNonWorking: skipped
  };
}

/**
 * Hak melihat keterangan & bukti absensi: hanya pemilik data atau admin.
 */
function canViewAbsensiPrivate(record, actor) {
  return Boolean(actor) && (actor.role === 'admin' || record.user_id === actor.id);
}

/**
 * Hak mengisi/mengubah/menghapus absensi: pemilik data sendiri atau admin.
 */
function canEditAbsensi(targetUserId, actor) {
  return Boolean(actor) && (actor.role === 'admin' || targetUserId === actor.id);
}

/**
 * Membentuk objek respons satu baris absensi sesuai hak akses penonton.
 * Untuk selain pemilik data dan admin, keterangan dan bukti TIDAK dikirim.
 */
function serializeAbsensiRecord(rec, actor, userMap) {
  var canSeePrivate = canViewAbsensiPrivate(rec, actor);
  var out = {
    id: rec.id,
    user_id: rec.user_id,
    user_nama: userMap ? getUserName(userMap, rec.user_id) : '',
    tanggal: rec.tanggal,
    status: rec.status,
    jenis_cuti: rec.status === 'Cuti' ? (rec.jenis_cuti || '') : '',
    updated_at: rec.updated_at || '',
    updated_by: rec.updated_by || '',
    updated_by_nama: userMap && rec.updated_by ? getUserName(userMap, rec.updated_by) : '',
    can_view_private: canSeePrivate,
    can_edit: canEditAbsensi(rec.user_id, actor)
  };

  if (canSeePrivate) {
    out.keterangan = rec.keterangan || '';
    out.bukti = rec.bukti_file_id
      ? {
          drive_file_id: rec.bukti_file_id,
          nama: rec.bukti_nama || 'Bukti Absensi',
          mime: rec.bukti_mime || 'application/octet-stream',
          ukuran: Number(rec.bukti_ukuran) || 0
        }
      : null;
  }

  return out;
}

/**
 * Membaca pengaturan absensi dengan fallback aman.
 */
function getAbsensiSettings() {
  var defaultTahunan = Number(getSettingValue('saldo_cuti_tahunan_default', '12'));
  if (isNaN(defaultTahunan) || defaultTahunan < 0) {
    defaultTahunan = 12;
  }
  var sisaMaks = Number(getSettingValue('sisa_cuti_maks', '6'));
  if (isNaN(sisaMaks) || sisaMaks < 0) {
    sisaMaks = 6;
  }
  var cutiBersamaPotong = getSettingValue('cuti_bersama_potong_saldo', 'false') === 'true';

  return {
    saldo_cuti_tahunan_default: defaultTahunan,
    sisa_cuti_maks: sisaMaks,
    cuti_bersama_potong_saldo: cutiBersamaPotong,
    max_upload_mb: getMaxUploadMb()
  };
}

/**
 * Menghitung pemakaian Cuti Tahunan (hari kerja) dan potongan cuti bersama
 * untuk satu user pada satu tahun tertentu.
 */
function countPemakaianCutiTahunan(userId, tahunStr, absensiRows, hariLiburRows, cutiBersamaPotong, setelahYmd) {
  var liburMap = buildHariLiburMap(hariLiburRows);
  var cutiBersamaDates = {};
  var potongCutiBersama = 0;

  if (cutiBersamaPotong) {
    for (var i = 0; i < hariLiburRows.length; i++) {
      var hl = hariLiburRows[i];
      if (hl.deleted === 'true') continue;
      if (
        hl.jenis === 'cuti_bersama' &&
        String(hl.tanggal || '').slice(0, 4) === tahunStr &&
        !isWeekendYmd(hl.tanggal) &&
        (!setelahYmd || hl.tanggal > setelahYmd)
      ) {
        if (!cutiBersamaDates[hl.tanggal]) {
          cutiBersamaDates[hl.tanggal] = true;
          potongCutiBersama++;
        }
      }
    }
  }

  var terpakaiCuti = 0;
  var countedDates = {};
  for (var j = 0; j < absensiRows.length; j++) {
    var r = absensiRows[j];
    if (r.deleted === 'true') continue;
    if (r.user_id !== userId) continue;
    if (String(r.tanggal || '').slice(0, 4) !== tahunStr) continue;
    if (r.status !== 'Cuti' || r.jenis_cuti !== 'Tahunan') continue;
    if (countedDates[r.tanggal]) continue;
    if (setelahYmd && r.tanggal <= setelahYmd) continue;
    // Hanya hari kerja (bukan Sabtu/Minggu dan bukan libur/cuti bersama) yang memotong.
    if (isHariKerja(r.tanggal, liburMap)) {
      countedDates[r.tanggal] = true;
      terpakaiCuti++;
    }
  }

  return {
    terpakai_cuti: terpakaiCuti,
    potong_cuti_bersama: potongCutiBersama,
    total_terpakai: terpakaiCuti + potongCutiBersama
  };
}

/**
 * Menghitung saldo cuti tahunan satu user untuk satu tahun (fungsi murni).
 * - Tahun 2026: saldo awal diisi admin (sisa cuti 2026 per hari ini).
 * - Tahun >= 2027: jika belum ada baris manual di SaldoCuti, dihitung otomatis
 *   = default (12) + sisa akhir tahun sebelumnya (minimal 0, maksimal sisa_cuti_maks).
 */
function computeSaldoCutiUser(userId, tahunNum, saldoRows, absensiRows, hariLiburRows, settings) {
  var tahunStr = String(tahunNum);
  var cfg = settings || {
    saldo_cuti_tahunan_default: 12,
    sisa_cuti_maks: 6,
    cuti_bersama_potong_saldo: false
  };

  var manualRow = null;
  for (var i = 0; i < saldoRows.length; i++) {
    if (
      saldoRows[i].deleted !== 'true' &&
      saldoRows[i].user_id === userId &&
      String(saldoRows[i].tahun) === tahunStr
    ) {
      manualRow = saldoRows[i];
      break;
    }
  }

  var pemakaian = countPemakaianCutiTahunan(
    userId,
    tahunStr,
    absensiRows,
    hariLiburRows,
    cfg.cuti_bersama_potong_saldo,
    // Angka 2026 adalah "sisa per hari diisi": cuti sampai hari itu sudah terhitung.
    manualRow && tahunNum <= 2026 ? String(manualRow.updated_at || '').slice(0, 10) : ''
  );

  var saldoAwal = 0;
  var sisaTahunLalu = 0;
  var sumber = 'otomatis';
  var belumDiatur = false;

  if (manualRow) {
    saldoAwal = Number(manualRow.saldo_awal) || 0;
    sisaTahunLalu = Number(manualRow.sisa_tahun_lalu) || 0;
    sumber = 'manual';
  } else if (tahunNum <= 2026) {
    saldoAwal = 0;
    sisaTahunLalu = 0;
    sumber = 'belum_diatur';
    belumDiatur = true;
  } else {
    // Hitung otomatis dari sisa akhir tahun sebelumnya (dibatasi 0 .. sisa_cuti_maks).
    var prev = computeSaldoCutiUser(
      userId,
      tahunNum - 1,
      saldoRows,
      absensiRows,
      hariLiburRows,
      cfg
    );
    var carry = prev.sisa;
    if (carry < 0) carry = 0;
    if (carry > cfg.sisa_cuti_maks) carry = cfg.sisa_cuti_maks;

    saldoAwal = cfg.saldo_cuti_tahunan_default;
    sisaTahunLalu = carry;
    sumber = 'otomatis';
    belumDiatur = prev.belum_diatur;
  }

  var totalHak = saldoAwal + sisaTahunLalu;
  var sisa = totalHak - pemakaian.total_terpakai;

  return {
    user_id: userId,
    tahun: tahunNum,
    saldo_awal: saldoAwal,
    sisa_tahun_lalu: sisaTahunLalu,
    total_hak: totalHak,
    terpakai_cuti: pemakaian.terpakai_cuti,
    potong_cuti_bersama: pemakaian.potong_cuti_bersama,
    terpakai: pemakaian.total_terpakai,
    sisa: sisa,
    sumber: sumber,
    belum_diatur: belumDiatur,
    record_id: manualRow ? manualRow.id : ''
  };
}

/**
 * Mengecek apakah sebuah drive_file_id masih dipakai oleh baris Absensi aktif lainnya.
 * Jika tidak dipakai lagi, pindahkan ke folder Arsip dan cabut semua akses Viewer.
 */
function archiveBuktiIfUnused(driveFileId, excludeAbsensiId) {
  if (!driveFileId) {
    return { ok: true, warning: '' };
  }
  var all = dbList('Absensi');
  for (var i = 0; i < all.length; i++) {
    if (all[i].id === excludeAbsensiId) continue;
    if (all[i].bukti_file_id === driveFileId) {
      return { ok: true, warning: '' };
    }
  }
  return moveFileToArchive(driveFileId, true);
}

function getActiveAdminEmails() {
  var users = dbList('Users');
  var emails = [];
  for (var i = 0; i < users.length; i++) {
    if (users[i].aktif === 'true' && users[i].role === 'admin') {
      emails.push(users[i].email);
    }
  }
  return emails;
}

/**
 * Action: absensi.list
 * Payload opsional: { bulan: 'YYYY-MM' } (bawaan bulan ini WIB).
 */
function handleAbsensiList(payload, ctx) {
  var todayYmd = todayWibYmd();
  var bulan = String((payload && payload.bulan) || todayYmd.slice(0, 7)).trim();
  if (!/^\d{4}-\d{2}$/.test(bulan)) {
    throw createAppError('VALIDATION', 'Format bulan harus YYYY-MM.');
  }

  var tahunNum = Number(bulan.slice(0, 4));
  var settings = getAbsensiSettings();
  var users = dbList('Users');
  users.sort(function (a, b) {
    return String(a.created_at).localeCompare(String(b.created_at));
  });
  var userMap = buildUserMap();

  var allAbsensi = dbList('Absensi');
  var allHariLibur = dbList('HariLibur');
  var allSaldo = dbList('SaldoCuti');

  var monthItems = [];
  for (var i = 0; i < allAbsensi.length; i++) {
    if (String(allAbsensi[i].tanggal || '').slice(0, 7) === bulan) {
      monthItems.push(serializeAbsensiRecord(allAbsensi[i], ctx.user, userMap));
    }
  }
  monthItems.sort(function (a, b) {
    var cmp = String(a.tanggal).localeCompare(String(b.tanggal));
    return cmp !== 0 ? cmp : String(a.user_nama).localeCompare(String(b.user_nama));
  });

  // Hari libur untuk bulan yang diminta + daftar lengkap tahun aktif.
  var hariLiburBulan = allHariLibur
    .filter(function (hl) { return String(hl.tanggal || '').slice(0, 7) === bulan; })
    .sort(function (a, b) { return String(a.tanggal).localeCompare(String(b.tanggal)); });

  // Saldo cuti tahun aktif: untuk anggota hanya miliknya, untuk admin semua anggota aktif.
  var saldoSaya = computeSaldoCutiUser(
    ctx.user.id,
    tahunNum,
    allSaldo,
    allAbsensi,
    allHariLibur,
    settings
  );

  var saldoTim = [];
  if (ctx.user.role === 'admin') {
    for (var u = 0; u < users.length; u++) {
      if (users[u].aktif !== 'true') continue;
      var s = computeSaldoCutiUser(
        users[u].id,
        tahunNum,
        allSaldo,
        allAbsensi,
        allHariLibur,
        settings
      );
      s.user_nama = users[u].nama;
      saldoTim.push(s);
    }
  }

  // Anggota aktif (ditambah anggota nonaktif jika punya catatan absensi di bulan tersebut).
  var hasRecordUserIds = {};
  for (var m = 0; m < monthItems.length; m++) {
    hasRecordUserIds[monthItems[m].user_id] = true;
  }
  var anggotaList = [];
  for (var k = 0; k < users.length; k++) {
    if (users[k].aktif === 'true' || hasRecordUserIds[users[k].id]) {
      anggotaList.push({
        id: users[k].id,
        nama: users[k].nama,
        role: users[k].role,
        aktif: users[k].aktif === 'true'
      });
    }
  }

  return {
    bulan: bulan,
    tahun: tahunNum,
    hari_ini: todayYmd,
    anggota: anggotaList,
    items: monthItems,
    hari_libur: hariLiburBulan,
    saldo_saya: saldoSaya,
    saldo_tim: saldoTim,
    pengaturan: settings
  };
}

/**
 * Action: absensi.save
 * Menyimpan satu tanggal atau rentang tanggal (memakai LockService).
 */
function handleAbsensiSave(payload, ctx) {
  var targetUserId = String((payload && payload.user_id) || ctx.user.id).trim();
  var status = String((payload && payload.status) || '').trim();
  var jenisCuti = status === 'Cuti' ? String((payload && payload.jenis_cuti) || '').trim() : '';
  var keterangan = String((payload && payload.keterangan) || '').trim();
  var tanggalMulai = String((payload && (payload.tanggal_mulai || payload.tanggal)) || '').trim();
  var tanggalSelesai = String((payload && payload.tanggal_selesai) || tanggalMulai).trim();
  var hariMinggu = Array.isArray(payload && payload.hari_minggu) ? payload.hari_minggu : [];
  var termasukHariLibur = Boolean(payload && payload.termasuk_hari_libur);
  var hapusBukti = Boolean(payload && payload.hapus_bukti);

  if (!canEditAbsensi(targetUserId, ctx.user)) {
    throw createAppError(
      'FORBIDDEN',
      'Anda hanya dapat mengisi atau mengubah rencana kehadiran milik sendiri.'
    );
  }
  if (ALLOWED_ABSENSI_STATUS.indexOf(status) === -1) {
    throw createAppError('VALIDATION', 'Status kehadiran tidak valid.');
  }
  if (status === 'Cuti' && ALLOWED_JENIS_CUTI.indexOf(jenisCuti) === -1) {
    throw createAppError('VALIDATION', 'Pilih jenis cuti yang valid.');
  }

  return withScriptLock(function () {
    var targetUser = dbFindById('Users', targetUserId);
    if (!targetUser) {
      throw createAppError('NOT_FOUND', 'Anggota tidak ditemukan.');
    }

    var allHariLibur = dbList('HariLibur');
    var liburMap = buildHariLiburMap(allHariLibur);

    var expanded = expandAbsensiDates(
      tanggalMulai,
      tanggalSelesai,
      hariMinggu,
      status,
      termasukHariLibur,
      liburMap
    );

    if (expanded.dates.length === 0) {
      if (STATUS_BOLEH_HARI_LIBUR.indexOf(status) !== -1 && expanded.skippedNonWorking > 0) {
        throw createAppError(
          'VALIDATION',
          'Tidak ada hari kerja pada tanggal yang dipilih. Centang "Termasuk hari libur" jika tetap ingin menyimpannya.'
        );
      }
      throw createAppError(
        'VALIDATION',
        'Tidak ada hari kerja yang cocok pada tanggal atau rentang yang dipilih.'
      );
    }

    var allAbsensi = dbList('Absensi');
    var existingByDate = {};
    for (var i = 0; i < allAbsensi.length; i++) {
      if (allAbsensi[i].user_id === targetUserId) {
        existingByDate[allAbsensi[i].tanggal] = allAbsensi[i];
      }
    }

    var todayYmd = todayWibYmd();
    var savedRecords = [];
    var updatedCount = 0;
    var createdCount = 0;
    var hasPastDate = false;
    var yearsTouched = {};
    var archiveWarnings = [];
    var barisBaru = [];

    for (var d = 0; d < expanded.dates.length; d++) {
      var ymd = expanded.dates[d];
      if (ymd < todayYmd) {
        hasPastDate = true;
      }
      yearsTouched[Number(ymd.slice(0, 4))] = true;

      var existing = existingByDate[ymd];
      if (existing) {
        var patch = {
          status: status,
          jenis_cuti: jenisCuti,
          keterangan: keterangan
        };
        var oldFileId = existing.bukti_file_id;
        if (hapusBukti && oldFileId) {
          patch.bukti_file_id = '';
          patch.bukti_nama = '';
          patch.bukti_mime = '';
          patch.bukti_ukuran = '';
        }

        var updated = dbUpdate('Absensi', existing.id, patch, ctx.user.id);
        if (hapusBukti && oldFileId) {
          var arch = archiveBuktiIfUnused(oldFileId, existing.id);
          if (!arch.ok) archiveWarnings.push(arch.warning);
        }
        savedRecords.push(updated);
        updatedCount++;
      } else {
        barisBaru.push({
          user_id: targetUserId,
          tanggal: ymd,
          status: status,
          jenis_cuti: jenisCuti,
          keterangan: keterangan,
          bukti_file_id: '',
          bukti_nama: '',
          bukti_mime: '',
          bukti_ukuran: ''
        });
        createdCount++;
      }
    }
    savedRecords = savedRecords.concat(dbInsertMany('Absensi', barisBaru, ctx.user.id));

    var isByAdminForOther = ctx.user.id !== targetUserId;
    dbWriteLog(ctx.user.id, updatedCount > 0 && createdCount === 0 ? 'update' : 'save', 'Absensi', savedRecords[0].id, {
      target_user_id: targetUserId,
      target_user_nama: targetUser.nama,
      oleh_admin: isByAdminForOther,
      tanggal_mulai: expanded.dates[0],
      tanggal_selesai: expanded.dates[expanded.dates.length - 1],
      jumlah_tanggal: expanded.dates.length,
      dibuat: createdCount,
      diperbarui: updatedCount,
      status: status,
      jenis_cuti: jenisCuti,
      tanggal_lewat: hasPastDate
    });

    // Hitung ulang saldo cuti untuk tahun-tahun yang tersentuh agar peringatan akurat.
    var settings = getAbsensiSettings();
    var latestAbsensi = dbList('Absensi');
    var allSaldo = dbList('SaldoCuti');
    var warnings = [];
    var saldoRingkas = {};

    var yearKeys = Object.keys(yearsTouched).sort();
    for (var y = 0; y < yearKeys.length; y++) {
      var yr = Number(yearKeys[y]);
      var saldo = computeSaldoCutiUser(
        targetUserId,
        yr,
        allSaldo,
        latestAbsensi,
        allHariLibur,
        settings
      );
      saldoRingkas[yr] = saldo;
      if (status === 'Cuti' && jenisCuti === 'Tahunan' && saldo.sisa < 0) {
        warnings.push(
          'Peringatan: Sisa saldo Cuti Tahunan ' + yr + ' ' +
          (isByAdminForOther ? targetUser.nama : 'Anda') +
          ' tidak mencukupi (menjadi ' + saldo.sisa + ' hari). Data tetap disimpan.'
        );
      }
    }

    if (archiveWarnings.length > 0) {
      warnings.push(archiveWarnings[0]);
    }

    var userMap = buildUserMap();
    return {
      saved_count: savedRecords.length,
      created_count: createdCount,
      updated_count: updatedCount,
      skipped_non_working: expanded.skippedNonWorking,
      ids: savedRecords.map(function (r) { return r.id; }),
      items: savedRecords.map(function (r) { return serializeAbsensiRecord(r, ctx.user, userMap); }),
      saldo: saldoRingkas,
      warning: warnings.join(' ')
    };
  });
}

/**
 * Action: absensi.delete (soft delete satu baris absensi -> kembali jadi "Belum diisi")
 */
function handleAbsensiDelete(payload, ctx) {
  var id = String((payload && payload.id) || '').trim();
  if (!id) {
    throw createAppError('VALIDATION', 'ID absensi wajib diisi.');
  }

  return withScriptLock(function () {
    var rec = dbFindById('Absensi', id);
    if (!rec) {
      throw createAppError('NOT_FOUND', 'Data absensi tidak ditemukan.');
    }
    if (!canEditAbsensi(rec.user_id, ctx.user)) {
      throw createAppError(
        'FORBIDDEN',
        'Anda hanya dapat menghapus rencana kehadiran milik sendiri.'
      );
    }

    dbUpdate('Absensi', id, { deleted: 'true' }, ctx.user.id);

    var archiveRes = { ok: true, warning: '' };
    if (rec.bukti_file_id) {
      archiveRes = archiveBuktiIfUnused(rec.bukti_file_id, id);
    }

    var todayYmd = todayWibYmd();
    dbWriteLog(ctx.user.id, 'delete', 'Absensi', id, {
      target_user_id: rec.user_id,
      oleh_admin: ctx.user.id !== rec.user_id,
      tanggal: rec.tanggal,
      status_lama: rec.status,
      tanggal_lewat: rec.tanggal < todayYmd
    });

    return {
      deleted: true,
      id: id,
      warning: archiveRes.warning
    };
  });
}

/**
 * Action: absensi.uploadBukti
 * Mengunggah satu file bukti lalu menautkannya ke satu atau beberapa baris absensi
 * milik user yang sama (mis. hasil isian rentang tanggal).
 */
function handleAbsensiUploadBukti(payload, ctx) {
  var idsRaw = Array.isArray(payload && payload.absensi_ids)
    ? payload.absensi_ids
    : (payload && payload.absensi_id ? [payload.absensi_id] : []);

  var ids = [];
  var seen = {};
  for (var i = 0; i < idsRaw.length; i++) {
    var val = String(idsRaw[i] || '').trim();
    if (val && !seen[val]) {
      seen[val] = true;
      ids.push(val);
    }
  }
  if (ids.length === 0) {
    throw createAppError('VALIDATION', 'ID absensi wajib diisi untuk mengunggah bukti.');
  }

  // Validasi semua target baris sebelum mengunggah ke Drive.
  var records = [];
  var ownerUserId = '';
  var barisById = {};
  dbList('Absensi').forEach(function (r) { barisById[r.id] = r; });
  for (var j = 0; j < ids.length; j++) {
    var rec = barisById[ids[j]];
    if (!rec) {
      throw createAppError('NOT_FOUND', 'Data absensi tidak ditemukan.');
    }
    if (!ownerUserId) {
      ownerUserId = rec.user_id;
    } else if (rec.user_id !== ownerUserId) {
      throw createAppError('VALIDATION', 'Satu bukti hanya dapat ditautkan ke absensi satu anggota.');
    }
    if (!canEditAbsensi(rec.user_id, ctx.user)) {
      throw createAppError(
        'FORBIDDEN',
        'Anda tidak berhak mengunggah bukti pada absensi anggota lain.'
      );
    }
    records.push(rec);
  }

  var ownerUser = dbFindById('Users', ownerUserId);
  if (!ownerUser) {
    throw createAppError('NOT_FOUND', 'Pemilik data absensi tidak ditemukan.');
  }

  var tahun = String(records[0].tanggal || todayWibYmd()).slice(0, 4);
  var adminEmails = getActiveAdminEmails();

  // Upload ke Drive dilakukan di luar lock.
  var uploaded = uploadAbsensiBuktiToDrive(
    ownerUser,
    tahun,
    payload && payload.nama,
    payload && payload.content_base64,
    adminEmails
  );

  return withScriptLock(function () {
    var oldFileIds = {};
    var terbaru = {};
    dbList('Absensi').forEach(function (r) { terbaru[r.id] = r; });
    for (var k = 0; k < ids.length; k++) {
      var latest = terbaru[ids[k]];
      if (!latest) continue;
      if (latest.bukti_file_id && latest.bukti_file_id !== uploaded.drive_file_id) {
        oldFileIds[latest.bukti_file_id] = true;
      }
      dbUpdate('Absensi', ids[k], {
        bukti_file_id: uploaded.drive_file_id,
        bukti_nama: uploaded.nama,
        bukti_mime: uploaded.mime,
        bukti_ukuran: String(uploaded.ukuran)
      }, ctx.user.id);
    }

    var warnings = [];
    if (uploaded.warning) {
      warnings.push(uploaded.warning);
    }
    var oldKeys = Object.keys(oldFileIds);
    for (var o = 0; o < oldKeys.length; o++) {
      var arch = archiveBuktiIfUnused(oldKeys[o], '');
      if (!arch.ok) warnings.push(arch.warning);
    }

    dbWriteLog(ctx.user.id, 'upload_bukti', 'Absensi', ids[0], {
      target_user_id: ownerUserId,
      oleh_admin: ctx.user.id !== ownerUserId,
      absensi_ids: ids,
      nama: uploaded.nama
    });

    return {
      bukti: {
        drive_file_id: uploaded.drive_file_id,
        nama: uploaded.nama,
        mime: uploaded.mime,
        ukuran: uploaded.ukuran
      },
      warning: warnings.join(' ')
    };
  });
}

/**
 * Action: absensi.deleteBukti (menghapus bukti dari satu baris absensi)
 */
function handleAbsensiDeleteBukti(payload, ctx) {
  var id = String((payload && payload.id) || '').trim();
  if (!id) {
    throw createAppError('VALIDATION', 'ID absensi wajib diisi.');
  }

  return withScriptLock(function () {
    var rec = dbFindById('Absensi', id);
    if (!rec) {
      throw createAppError('NOT_FOUND', 'Data absensi tidak ditemukan.');
    }
    if (!canEditAbsensi(rec.user_id, ctx.user)) {
      throw createAppError('FORBIDDEN', 'Anda tidak berhak menghapus bukti milik anggota lain.');
    }
    if (!rec.bukti_file_id) {
      return { deleted: true, id: id, warning: '' };
    }

    var oldFileId = rec.bukti_file_id;
    dbUpdate('Absensi', id, {
      bukti_file_id: '',
      bukti_nama: '',
      bukti_mime: '',
      bukti_ukuran: ''
    }, ctx.user.id);

    var arch = archiveBuktiIfUnused(oldFileId, id);
    dbWriteLog(ctx.user.id, 'delete_bukti', 'Absensi', id, {
      target_user_id: rec.user_id,
      oleh_admin: ctx.user.id !== rec.user_id,
      tanggal: rec.tanggal
    });

    return {
      deleted: true,
      id: id,
      warning: arch.warning
    };
  });
}

/**
 * Action: harilibur.list
 */
function handleHariLiburList(payload, ctx) {
  var tahunFilter = String((payload && payload.tahun) || '').trim();
  var rows = dbList('HariLibur');
  if (tahunFilter) {
    rows = rows.filter(function (r) {
      return String(r.tanggal || '').slice(0, 4) === tahunFilter;
    });
  }
  rows.sort(function (a, b) {
    return String(a.tanggal).localeCompare(String(b.tanggal));
  });
  return {
    items: rows.map(function (r) {
      return {
        id: r.id,
        tanggal: r.tanggal,
        nama: r.nama,
        jenis: r.jenis
      };
    })
  };
}

/**
 * Action: harilibur.save (khusus admin)
 */
function handleHariLiburSave(payload, ctx) {
  var id = String((payload && payload.id) || '').trim();
  var tanggal = String((payload && payload.tanggal) || '').trim();
  var nama = String((payload && payload.nama) || '').trim();
  var jenis = String((payload && payload.jenis) || 'libur').trim();

  if (!isValidYmd(tanggal)) {
    throw createAppError('VALIDATION', 'Tanggal hari libur wajib diisi (format YYYY-MM-DD).');
  }
  if (!nama) {
    throw createAppError('VALIDATION', 'Nama hari libur wajib diisi.');
  }
  if (ALLOWED_HARI_LIBUR_JENIS.indexOf(jenis) === -1) {
    throw createAppError('VALIDATION', 'Jenis harus "libur" atau "cuti_bersama".');
  }

  return withScriptLock(function () {
    var existing = dbList('HariLibur');
    for (var i = 0; i < existing.length; i++) {
      if (existing[i].tanggal === tanggal && existing[i].id !== id) {
        throw createAppError(
          'VALIDATION',
          'Tanggal ' + tanggal + ' sudah terdaftar sebagai "' + existing[i].nama + '".'
        );
      }
    }

    var rec;
    if (id) {
      var target = dbFindById('HariLibur', id);
      if (!target) {
        throw createAppError('NOT_FOUND', 'Data hari libur tidak ditemukan.');
      }
      rec = dbUpdate('HariLibur', id, {
        tanggal: tanggal,
        nama: nama,
        jenis: jenis
      }, ctx.user.id);
      dbWriteLog(ctx.user.id, 'update', 'HariLibur', id, {
        tanggal: tanggal,
        nama: nama,
        jenis: jenis
      });
    } else {
      rec = dbInsert('HariLibur', {
        tanggal: tanggal,
        nama: nama,
        jenis: jenis
      }, ctx.user.id);
      dbWriteLog(ctx.user.id, 'create', 'HariLibur', rec.id, {
        tanggal: tanggal,
        nama: nama,
        jenis: jenis
      });
    }

    return {
      item: {
        id: rec.id,
        tanggal: rec.tanggal,
        nama: rec.nama,
        jenis: rec.jenis
      }
    };
  });
}

/**
 * Action: harilibur.delete (khusus admin, soft delete)
 */
function handleHariLiburDelete(payload, ctx) {
  var id = String((payload && payload.id) || '').trim();
  if (!id) {
    throw createAppError('VALIDATION', 'ID hari libur wajib diisi.');
  }

  return withScriptLock(function () {
    var target = dbFindById('HariLibur', id);
    if (!target) {
      throw createAppError('NOT_FOUND', 'Data hari libur tidak ditemukan.');
    }
    dbUpdate('HariLibur', id, { deleted: 'true' }, ctx.user.id);
    dbWriteLog(ctx.user.id, 'delete', 'HariLibur', id, {
      tanggal: target.tanggal,
      nama: target.nama
    });
    return { deleted: true, id: id };
  });
}

/**
 * Action: saldocuti.list
 * Anggota biasa hanya menerima saldonya sendiri; admin menerima semua anggota aktif.
 */
function handleSaldoCutiList(payload, ctx) {
  var tahunNum = Number((payload && payload.tahun) || todayWibYmd().slice(0, 4));
  if (!tahunNum || tahunNum < 2020 || tahunNum > 2100) {
    throw createAppError('VALIDATION', 'Tahun saldo cuti tidak valid.');
  }

  var settings = getAbsensiSettings();
  var allSaldo = dbList('SaldoCuti');
  var allAbsensi = dbList('Absensi');
  var allHariLibur = dbList('HariLibur');

  if (ctx.user.role !== 'admin') {
    var mine = computeSaldoCutiUser(
      ctx.user.id,
      tahunNum,
      allSaldo,
      allAbsensi,
      allHariLibur,
      settings
    );
    mine.user_nama = ctx.user.nama;
    return {
      tahun: tahunNum,
      items: [mine],
      pengaturan: settings
    };
  }

  var users = dbList('Users').filter(function (u) { return u.aktif === 'true'; });
  users.sort(function (a, b) {
    return String(a.created_at).localeCompare(String(b.created_at));
  });

  var items = users.map(function (u) {
    var s = computeSaldoCutiUser(
      u.id,
      tahunNum,
      allSaldo,
      allAbsensi,
      allHariLibur,
      settings
    );
    s.user_nama = u.nama;
    // Untuk tahun >= 2027, sertakan juga hitungan otomatis murni sebagai pembanding di layar admin.
    if (tahunNum >= 2027) {
      var prev = computeSaldoCutiUser(
        u.id,
        tahunNum - 1,
        allSaldo,
        allAbsensi,
        allHariLibur,
        settings
      );
      var carryAuto = Math.max(0, Math.min(prev.sisa, settings.sisa_cuti_maks));
      s.otomatis_saldo_awal = settings.saldo_cuti_tahunan_default;
      s.otomatis_sisa_tahun_lalu = carryAuto;
      s.sisa_tahun_sebelumnya = prev.sisa;
      s.tahun_sebelumnya_belum_diatur = prev.belum_diatur;
    }
    return s;
  });

  return {
    tahun: tahunNum,
    items: items,
    pengaturan: settings
  };
}

/**
 * Action: saldocuti.save (khusus admin, memakai LockService)
 * Untuk tahun 2026: saldo_awal menyimpan sisa cuti 2026 per hari ini, sisa_tahun_lalu = 0.
 * Untuk tahun >= 2027: dapat menyimpan koreksi manual atau reset_otomatis = true.
 */
function handleSaldoCutiSave(payload, ctx) {
  var userId = String((payload && payload.user_id) || '').trim();
  var tahunNum = Number(payload && payload.tahun);
  var resetOtomatis = Boolean(payload && payload.reset_otomatis);

  if (!userId) {
    throw createAppError('VALIDATION', 'ID anggota wajib diisi.');
  }
  if (!tahunNum || tahunNum < 2020 || tahunNum > 2100) {
    throw createAppError('VALIDATION', 'Tahun tidak valid.');
  }

  var saldoAwal = Number(payload && payload.saldo_awal);
  var sisaTahunLalu = tahunNum <= 2026 ? 0 : Number((payload && payload.sisa_tahun_lalu) || 0);

  if (!resetOtomatis) {
    if (isNaN(saldoAwal) || saldoAwal < 0 || saldoAwal > 100) {
      throw createAppError('VALIDATION', 'Nilai saldo harus berupa angka antara 0 sampai 100.');
    }
    if (isNaN(sisaTahunLalu) || sisaTahunLalu < 0 || sisaTahunLalu > 100) {
      throw createAppError('VALIDATION', 'Sisa tahun lalu harus berupa angka antara 0 sampai 100.');
    }
  }

  return withScriptLock(function () {
    var targetUser = dbFindById('Users', userId);
    if (!targetUser) {
      throw createAppError('NOT_FOUND', 'Anggota tidak ditemukan.');
    }

    var tahunStr = String(tahunNum);
    var allSaldo = dbList('SaldoCuti');
    var existing = null;
    for (var i = 0; i < allSaldo.length; i++) {
      if (allSaldo[i].user_id === userId && String(allSaldo[i].tahun) === tahunStr) {
        existing = allSaldo[i];
        break;
      }
    }

    if (resetOtomatis) {
      if (tahunNum <= 2026) {
        throw createAppError('VALIDATION', 'Tahun 2026 diisi langsung sebagai sisa cuti per hari ini.');
      }
      if (existing) {
        dbUpdate('SaldoCuti', existing.id, { deleted: 'true' }, ctx.user.id);
        dbWriteLog(ctx.user.id, 'reset', 'SaldoCuti', existing.id, {
          target_user_id: userId,
          tahun: tahunNum
        });
      }
    } else if (existing) {
      dbUpdate('SaldoCuti', existing.id, {
        saldo_awal: String(saldoAwal),
        sisa_tahun_lalu: String(sisaTahunLalu)
      }, ctx.user.id);
      dbWriteLog(ctx.user.id, 'update', 'SaldoCuti', existing.id, {
        target_user_id: userId,
        tahun: tahunNum,
        saldo_awal: saldoAwal,
        sisa_tahun_lalu: sisaTahunLalu
      });
    } else {
      var created = dbInsert('SaldoCuti', {
        user_id: userId,
        tahun: tahunStr,
        saldo_awal: String(saldoAwal),
        sisa_tahun_lalu: String(sisaTahunLalu)
      }, ctx.user.id);
      dbWriteLog(ctx.user.id, 'create', 'SaldoCuti', created.id, {
        target_user_id: userId,
        tahun: tahunNum,
        saldo_awal: saldoAwal,
        sisa_tahun_lalu: sisaTahunLalu
      });
    }

    var latestSaldo = dbList('SaldoCuti');
    var allAbsensi = dbList('Absensi');
    var allHariLibur = dbList('HariLibur');
    var settings = getAbsensiSettings();
    var computed = computeSaldoCutiUser(
      userId,
      tahunNum,
      latestSaldo,
      allAbsensi,
      allHariLibur,
      settings
    );
    computed.user_nama = targetUser.nama;

    return { item: computed };
  });
}

/**
 * Action: pengaturan.updateAbsensi (khusus admin)
 */
function handlePengaturanUpdateAbsensi(payload, ctx) {
  var cutiBersamaPotong = Boolean(payload && payload.cuti_bersama_potong_saldo);
  var sisaMaks = Number(payload && payload.sisa_cuti_maks);
  var saldoDefault = Number(payload && payload.saldo_cuti_tahunan_default);

  if (isNaN(sisaMaks) || sisaMaks < 0 || sisaMaks > 30) {
    throw createAppError('VALIDATION', 'Batas maksimal sisa cuti dibawa harus antara 0 sampai 30 hari.');
  }
  if (isNaN(saldoDefault) || saldoDefault < 0 || saldoDefault > 60) {
    throw createAppError('VALIDATION', 'Jatah cuti tahunan default harus antara 0 sampai 60 hari.');
  }

  return withScriptLock(function () {
    setSettingValue('cuti_bersama_potong_saldo', cutiBersamaPotong ? 'true' : 'false', ctx.user.id);
    setSettingValue('sisa_cuti_maks', String(sisaMaks), ctx.user.id);
    setSettingValue('saldo_cuti_tahunan_default', String(saldoDefault), ctx.user.id);

    dbWriteLog(ctx.user.id, 'update', 'Pengaturan', 'absensi', {
      cuti_bersama_potong_saldo: cutiBersamaPotong,
      sisa_cuti_maks: sisaMaks,
      saldo_cuti_tahunan_default: saldoDefault
    });

    return {
      pengaturan: getAbsensiSettings()
    };
  });
}
