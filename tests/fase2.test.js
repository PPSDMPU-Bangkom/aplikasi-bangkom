// Tes unit logika inti Fase 2: hari kerja, potong saldo cuti, sisa dibawa maksimal 6,
// rentang tanggal, hak ubah absensi, privasi keterangan & bukti, sinkronisasi akses Drive,
// hari libur awal, hak hapus laporan & komentar, serta pembentuk file Excel (.xlsx).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { buildXlsxBytes } from '../frontend/src/lib/xlsxExport.js';

function createMemoryBackend(seed = {}) {
  let seq = 1;
  const tables = {
    Users: [],
    Surat: [],
    SuratFile: [],
    Disposisi: [],
    TindakLanjut: [],
    Komentar: [],
    Absensi: [],
    SaldoCuti: [],
    HariLibur: [],
    LogAktivitas: [],
    Pengaturan: [
      { id: 'p1', kunci: 'max_upload_mb', nilai: '20', deleted: 'false' },
      { id: 'p2', kunci: 'saldo_cuti_tahunan_default', nilai: '12', deleted: 'false' },
      { id: 'p3', kunci: 'sisa_cuti_maks', nilai: '6', deleted: 'false' },
      { id: 'p4', kunci: 'cuti_bersama_potong_saldo', nilai: 'false', deleted: 'false' }
    ],
    ...seed
  };
  const archivedDriveCalls = [];
  const viewerUpdates = [];

  const box = {
    console,
    Date,
    JSON,
    Math,
    Number,
    Object,
    String,
    Error,
    RegExp,
    Array,
    Boolean,
    isNaN,
    Logger: { log: () => {} },
    Utilities: {
      getUuid: () => `uuid-${seq++}`,
      base64Decode: (b64) => Array.from(Buffer.from(b64, 'base64'))
    },
    DriveApp: {
      Access: { PRIVATE: 'PRIVATE', ANYONE_WITH_LINK: 'ANYONE_WITH_LINK' },
      Permission: { NONE: 'NONE' }
    }
  };

  vm.createContext(box);
  for (const file of [
    'Db.js',
    'Drive.js',
    'Auth.js',
    'Surat.js',
    'Disposisi.js',
    'Absensi.js',
    'Anggota.js',
    'Setup.js'
  ]) {
    const code = fs.readFileSync(new URL(`../backend/${file}`, import.meta.url), 'utf8');
    vm.runInContext(code, box, { filename: `backend/${file}` });
  }

  // Timpa lapisan Spreadsheet/Drive dengan memori uji.
  box.withScriptLock = (fn) => fn();
  box.dbList = (sheet, opts = {}) => {
    const rows = tables[sheet] || [];
    return opts.includeDeleted ? rows.slice() : rows.filter((r) => r.deleted !== 'true');
  };
  box.dbFindById = (sheet, id, opts = {}) => {
    const rows = box.dbList(sheet, opts);
    return rows.find((r) => r.id === id) || null;
  };
  box.dbInsert = (sheet, data, actorId) => {
    const rec = {
      id: data.id || `id-${seq++}`,
      created_at: '2026-12-07T09:00:00+07:00',
      created_by: actorId || 'system',
      updated_at: '2026-12-07T09:00:00+07:00',
      updated_by: actorId || 'system',
      deleted: 'false',
      ...data
    };
    if (!tables[sheet]) tables[sheet] = [];
    tables[sheet].push(rec);
    return rec;
  };
  box.dbInsertMany = (sheet, list, actorId) => list.map((d) => box.dbInsert(sheet, d, actorId));
  box.dbUpdate = (sheet, id, patch, actorId) => {
    const list = tables[sheet] || [];
    const idx = list.findIndex((r) => r.id === id);
    if (idx === -1) {
      throw box.createAppError('NOT_FOUND', 'Data tidak ditemukan.');
    }
    list[idx] = {
      ...list[idx],
      ...patch,
      updated_at: '2026-12-07T10:00:00+07:00',
      updated_by: actorId || 'system'
    };
    return list[idx];
  };
  box.dbWriteLog = (userId, aksi, entitas, entitasId, detail) => {
    box.dbInsert('LogAktivitas', {
      user_id: userId,
      aksi,
      entitas,
      entitas_id: entitasId,
      detail: typeof detail === 'string' ? detail : JSON.stringify(detail || {})
    }, userId);
  };
  box.moveFileToArchive = (driveId, revokeViewers = false) => {
    archivedDriveCalls.push({ driveId, revokeViewers: Boolean(revokeViewers) });
    return { ok: true, warning: '' };
  };
  box.syncMemberFolderAccess = () => ({ ok: true, warning: '' });
  box.updateSingleFileViewer = (driveFileId, email, grant) => {
    viewerUpdates.push({ driveFileId, email, grant });
  };
  box.todayWibYmd = () => '2026-12-07';

  return { box, tables, archivedDriveCalls, viewerUpdates };
}

const ADMIN = {
  id: 'u-admin',
  nama: 'Admin Bangkom',
  email: 'admin@uji.test',
  role: 'admin',
  aktif: 'true',
  deleted: 'false',
  created_at: '2026-01-01T00:00:00+07:00'
};
const ADMIN2 = {
  id: 'u-admin2',
  nama: 'Admin Dua',
  email: 'admin2@uji.test',
  role: 'admin',
  aktif: 'true',
  deleted: 'false',
  created_at: '2026-01-02T00:00:00+07:00'
};
const BUDI = {
  id: 'u-budi',
  nama: 'Budi',
  email: 'budi@uji.test',
  role: 'anggota',
  aktif: 'true',
  deleted: 'false',
  created_at: '2026-01-03T00:00:00+07:00'
};
const CITRA = {
  id: 'u-citra',
  nama: 'Citra',
  email: 'citra@uji.test',
  role: 'anggota',
  aktif: 'true',
  deleted: 'false',
  created_at: '2026-01-04T00:00:00+07:00'
};

const LIBUR_DES_2026 = [
  { id: 'hl1', tanggal: '2026-12-24', jenis: 'cuti_bersama', nama: 'Natal', deleted: 'false' },
  { id: 'hl2', tanggal: '2026-12-25', jenis: 'libur', nama: 'Natal', deleted: 'false' }
];

test('Hitung hari kerja melewati Sabtu, Minggu, libur nasional, dan cuti bersama', () => {
  const { box } = createMemoryBackend();
  const liburMap = box.buildHariLiburMap(LIBUR_DES_2026);

  assert.equal(box.isHariKerja('2026-12-23', liburMap), true); // Rabu
  assert.equal(box.isHariKerja('2026-12-24', liburMap), false); // Kamis, cuti bersama
  assert.equal(box.isHariKerja('2026-12-25', liburMap), false); // Jumat, libur nasional
  assert.equal(box.isHariKerja('2026-12-26', liburMap), false); // Sabtu
  assert.equal(box.isHariKerja('2026-12-27', liburMap), false); // Minggu
  assert.equal(box.isHariKerja('2026-12-28', liburMap), true); // Senin
});

test('Rentang tanggal melewati akhir pekan/libur, mendukung pilih hari minggu & centang hari libur', () => {
  const { box } = createMemoryBackend();
  const liburMap = box.buildHariLiburMap(LIBUR_DES_2026);

  // 21..28 Des 2026 untuk WFO -> melewati 24 (CB), 25 (Libur), 26 (Sab), 27 (Min)
  const rWfo = box.expandAbsensiDates('2026-12-21', '2026-12-28', [], 'WFO', false, liburMap);
  assert.deepEqual(Array.from(rWfo.dates), ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-28']);
  assert.equal(rWfo.skippedNonWorking, 4);

  // Centang termasukHariLibur diabaikan untuk status selain Dinas Luar & Tugas Belajar
  const rWfoTry = box.expandAbsensiDates('2026-12-24', '2026-12-26', [], 'WFO', true, liburMap);
  assert.equal(rWfoTry.dates.length, 0);

  // Dinas Luar & Tugas Belajar boleh mencentang termasukHariLibur
  const rDl = box.expandAbsensiDates('2026-12-24', '2026-12-26', [], 'Dinas Luar', true, liburMap);
  assert.deepEqual(Array.from(rDl.dates), ['2026-12-24', '2026-12-25', '2026-12-26']);
  const rTb = box.expandAbsensiDates('2026-12-25', '2026-12-26', [], 'Tugas Belajar', true, liburMap);
  assert.deepEqual(Array.from(rTb.dates), ['2026-12-25', '2026-12-26']);

  // WFH tiap Jumat (dow = 5) di Desember 2026: 4, 11, 18 (25 Natal dilewati)
  const rJumat = box.expandAbsensiDates('2026-12-01', '2026-12-31', [5], 'WFH', false, liburMap);
  assert.deepEqual(Array.from(rJumat.dates), ['2026-12-04', '2026-12-11', '2026-12-18']);
  assert.equal(rJumat.skippedNonWorking, 1);
});

test('Potong saldo hanya untuk Cuti Tahunan di hari kerja dan mengikuti pengaturan cuti bersama', () => {
  const { box } = createMemoryBackend();
  const absensi = [
    { user_id: BUDI.id, tanggal: '2026-12-21', status: 'Cuti', jenis_cuti: 'Tahunan', deleted: 'false' },
    { user_id: BUDI.id, tanggal: '2026-12-22', status: 'Cuti', jenis_cuti: 'Tahunan', deleted: 'false' },
    // Bukan Cuti Tahunan -> tidak memotong
    { user_id: BUDI.id, tanggal: '2026-12-23', status: 'Cuti', jenis_cuti: 'Alasan Penting', deleted: 'false' },
    // Di hari libur/akhir pekan -> tidak memotong walau Cuti Tahunan
    { user_id: BUDI.id, tanggal: '2026-12-25', status: 'Cuti', jenis_cuti: 'Tahunan', deleted: 'false' },
    { user_id: BUDI.id, tanggal: '2026-12-26', status: 'Cuti', jenis_cuti: 'Tahunan', deleted: 'false' }
  ];

  // Default: cuti bersama tidak memotong
  const pDefault = box.countPemakaianCutiTahunan(BUDI.id, '2026', absensi, LIBUR_DES_2026, false);
  assert.equal(pDefault.terpakai_cuti, 2);
  assert.equal(pDefault.potong_cuti_bersama, 0);
  assert.equal(pDefault.total_terpakai, 2);

  // Jika cuti_bersama_potong_saldo = true -> 24 Des ikut memotong 1 hari
  const pCb = box.countPemakaianCutiTahunan(BUDI.id, '2026', absensi, LIBUR_DES_2026, true);
  assert.equal(pCb.terpakai_cuti, 2);
  assert.equal(pCb.potong_cuti_bersama, 1);
  assert.equal(pCb.total_terpakai, 3);
});

test('Sisa cuti 2026 dibawa ke 2027 maksimal 6 hari, otomatis 12 + sisa, bisa dikoreksi admin', () => {
  const { box } = createMemoryBackend({
    Users: [ADMIN, BUDI, CITRA],
    HariLibur: LIBUR_DES_2026,
    SaldoCuti: [
      // Budi punya sisa awal 2026 = 10 hari; Citra = 4 hari
      { id: 'sc1', user_id: BUDI.id, tahun: '2026', saldo_awal: '10', sisa_tahun_lalu: '0', deleted: 'false' },
      { id: 'sc2', user_id: CITRA.id, tahun: '2026', saldo_awal: '4', sisa_tahun_lalu: '0', deleted: 'false' }
    ],
    Absensi: [
      // Budi pakai 2 hari -> sisa 2026 = 8 -> dibawa ke 2027 maksimal 6
      { id: 'a1', user_id: BUDI.id, tanggal: '2026-12-21', status: 'Cuti', jenis_cuti: 'Tahunan', deleted: 'false' },
      { id: 'a2', user_id: BUDI.id, tanggal: '2026-12-22', status: 'Cuti', jenis_cuti: 'Tahunan', deleted: 'false' },
      // Citra pakai 1 hari -> sisa 2026 = 3 -> dibawa ke 2027 = 3
      { id: 'a3', user_id: CITRA.id, tanggal: '2026-12-21', status: 'Cuti', jenis_cuti: 'Tahunan', deleted: 'false' }
    ]
  });

  const list2027 = box.handleSaldoCutiList({ tahun: 2027 }, { user: ADMIN });
  const saldoBudi = list2027.items.find((x) => x.user_id === BUDI.id);
  const saldoCitra = list2027.items.find((x) => x.user_id === CITRA.id);

  assert.equal(saldoBudi.saldo_awal, 12);
  assert.equal(saldoBudi.sisa_tahun_lalu, 6);
  assert.equal(saldoBudi.total_hak, 18);
  assert.equal(saldoBudi.sumber, 'otomatis');

  assert.equal(saldoCitra.saldo_awal, 12);
  assert.equal(saldoCitra.sisa_tahun_lalu, 3);
  assert.equal(saldoCitra.total_hak, 15);

  // Admin mengoreksi saldo 2027 Budi secara manual
  const koreksi = box.handleSaldoCutiSave(
    { user_id: BUDI.id, tahun: 2027, saldo_awal: 12, sisa_tahun_lalu: 5 },
    { user: ADMIN }
  );
  assert.equal(koreksi.item.total_hak, 17);
  assert.equal(koreksi.item.sumber, 'manual');

  // Admin mengembalikan ke hitungan otomatis
  const reset = box.handleSaldoCutiSave(
    { user_id: BUDI.id, tahun: 2027, reset_otomatis: true },
    { user: ADMIN }
  );
  assert.equal(reset.item.total_hak, 18);
  assert.equal(reset.item.sumber, 'otomatis');
});

test('Saldo cuti tidak cukup menampilkan peringatan tetapi tetap disimpan', () => {
  const { box } = createMemoryBackend({
    Users: [ADMIN, BUDI],
    HariLibur: LIBUR_DES_2026,
    SaldoCuti: [
      { id: 'sc1', user_id: BUDI.id, tahun: '2026', saldo_awal: '1', sisa_tahun_lalu: '0', deleted: 'false' }
    ]
  });

  const res = box.handleAbsensiSave({
    user_id: BUDI.id,
    tanggal_mulai: '2026-12-21',
    tanggal_selesai: '2026-12-23',
    status: 'Cuti',
    jenis_cuti: 'Tahunan'
  }, { user: BUDI });

  assert.equal(res.saved_count, 3);
  assert.equal(res.saldo[2026].sisa, -2);
  assert.match(res.warning, /tidak mencukupi/i);

  // Sisa negatif di 2026 tidak membuat bawaan 2027 menjadi negatif (minimal 0)
  const list2027 = box.handleSaldoCutiList({ tahun: 2027 }, { user: BUDI });
  assert.equal(list2027.items[0].sisa_tahun_lalu, 0);
  assert.equal(list2027.items[0].total_hak, 12);
});

test('Hak ubah absensi: anggota hanya milik sendiri, admin boleh milik lain, tanggal lewat tercatat di log', () => {
  const { box, tables } = createMemoryBackend({
    Users: [ADMIN, BUDI, CITRA],
    HariLibur: LIBUR_DES_2026
  });

  // Budi ditolak mengisi absensi milik Citra
  assert.throws(
    () => box.handleAbsensiSave({
      user_id: CITRA.id,
      tanggal_mulai: '2026-12-08',
      status: 'WFO'
    }, { user: BUDI }),
    { appCode: 'FORBIDDEN' }
  );

  // Admin boleh mengisi absensi Citra untuk tanggal yang sudah lewat (2026-12-04 < 2026-12-07)
  const res = box.handleAbsensiSave({
    user_id: CITRA.id,
    tanggal_mulai: '2026-12-04',
    status: 'Sakit',
    keterangan: 'Demam'
  }, { user: ADMIN });
  assert.equal(res.saved_count, 1);

  const logEntry = tables.LogAktivitas.find((l) => l.entitas === 'Absensi');
  assert.ok(logEntry);
  const detail = JSON.parse(logEntry.detail);
  assert.equal(detail.oleh_admin, true);
  assert.equal(detail.tanggal_lewat, true);
  assert.equal(detail.target_user_id, CITRA.id);

  // Budi ditolak menghapus catatan milik Citra
  assert.throws(
    () => box.handleAbsensiDelete({ id: res.ids[0] }, { user: BUDI }),
    { appCode: 'FORBIDDEN' }
  );
});

test('Privasi kalender tim: keterangan dan bukti hanya dikirim ke pemilik data dan admin', () => {
  const { box } = createMemoryBackend({
    Users: [ADMIN, BUDI, CITRA],
    Absensi: [
      {
        id: 'abs-1',
        user_id: BUDI.id,
        tanggal: '2026-12-08',
        status: 'Cuti',
        jenis_cuti: 'Alasan Penting',
        keterangan: 'Keperluan keluarga pribadi',
        bukti_file_id: 'drv-bukti-1',
        bukti_nama: 'surat-keterangan.pdf',
        bukti_mime: 'application/pdf',
        bukti_ukuran: '12345',
        deleted: 'false'
      }
    ]
  });

  // Citra (anggota lain): melihat status dan jenis cuti, TIDAK menerima keterangan & bukti
  const viewCitra = box.handleAbsensiList({ bulan: '2026-12' }, { user: CITRA });
  const itemForCitra = viewCitra.items[0];
  assert.equal(itemForCitra.status, 'Cuti');
  assert.equal(itemForCitra.jenis_cuti, 'Alasan Penting');
  assert.equal('keterangan' in itemForCitra, false);
  assert.equal('bukti' in itemForCitra, false);

  // Budi (pemilik data): menerima keterangan & bukti
  const viewBudi = box.handleAbsensiList({ bulan: '2026-12' }, { user: BUDI });
  const itemForBudi = viewBudi.items[0];
  assert.equal(itemForBudi.keterangan, 'Keperluan keluarga pribadi');
  assert.equal(itemForBudi.bukti.drive_file_id, 'drv-bukti-1');

  // Admin: menerima keterangan & bukti
  const viewAdmin = box.handleAbsensiList({ bulan: '2026-12' }, { user: ADMIN });
  const itemForAdmin = viewAdmin.items[0];
  assert.equal(itemForAdmin.keterangan, 'Keperluan keluarga pribadi');
  assert.equal(itemForAdmin.bukti.drive_file_id, 'drv-bukti-1');
});

test('Folder Absensi - Bukti keluar dari SHARED_SUBFOLDERS dan akses bukti dicabut saat nonaktif/turun peran', () => {
  const { box, viewerUpdates } = createMemoryBackend({
    Users: [ADMIN, ADMIN2, BUDI],
    Absensi: [
      { id: 'a1', user_id: BUDI.id, tanggal: '2026-12-08', status: 'Sakit', bukti_file_id: 'drv-budi', deleted: 'false' },
      { id: 'a2', user_id: ADMIN2.id, tanggal: '2026-12-09', status: 'Dinas Luar', bukti_file_id: 'drv-admin2', deleted: 'false' }
    ]
  });

  // Folder "Absensi - Bukti" tidak boleh ada di SHARED_SUBFOLDERS
  assert.equal(box.SHARED_SUBFOLDERS.includes('Absensi - Bukti'), false);

  // Admin2 diturunkan menjadi anggota -> akses ke bukti milik orang lain (drv-budi) dicabut, milik sendiri tidak
  box.handleAnggotaUpdate({ id: ADMIN2.id, nama: ADMIN2.nama, role: 'anggota' }, { user: ADMIN });
  assert.deepEqual(viewerUpdates, [
    { driveFileId: 'drv-budi', email: 'admin2@uji.test', grant: false }
  ]);

  // Budi dinonaktifkan -> seluruh akses bukti (termasuk miliknya sendiri) dicabut
  viewerUpdates.length = 0;
  box.handleAnggotaToggleActive({ id: BUDI.id }, { user: ADMIN });
  assert.equal(viewerUpdates.length, 2);
  assert.ok(viewerUpdates.every((u) => u.email === 'budi@uji.test' && u.grant === false));

  // revokeDriveItemAccess mencabut viewer, editor, dan mengembalikan akses folder ke PRIVATE
  const removedViewers = [];
  const removedEditors = [];
  let sharingChanged = false;
  const fakeFolder = {
    getOwner: () => ({ getEmail: () => 'bangkom@uji.test' }),
    getViewers: () => [{ getEmail: () => 'budi@uji.test' }, { getEmail: () => 'bangkom@uji.test' }],
    getEditors: () => [{ getEmail: () => 'citra@uji.test' }],
    removeViewer: (em) => removedViewers.push(em),
    removeEditor: (em) => removedEditors.push(em),
    getSharingAccess: () => 'ANYONE_WITH_LINK',
    setSharing: () => { sharingChanged = true; }
  };
  const removed = box.revokeDriveItemAccess(fakeFolder);
  assert.deepEqual(removedViewers, ['budi@uji.test']);
  assert.deepEqual(removedEditors, ['citra@uji.test']);
  assert.equal(sharingChanged, true);
  assert.equal(removed.length, 2);
});

test('ensureInitialHariLibur mengisi 28 hari libur awal hanya saat sheet HariLibur masih kosong', () => {
  const { box, tables } = createMemoryBackend();
  assert.equal(box.DEFAULT_HARI_LIBUR.length, 28);

  const pertama = box.ensureInitialHariLibur();
  assert.equal(pertama, 28);
  assert.equal(tables.HariLibur.length, 28);

  // Panggilan kedua tidak boleh menggandakan data
  const kedua = box.ensureInitialHariLibur();
  assert.equal(kedua, 0);
  assert.equal(tables.HariLibur.length, 28);
});

test('Hak hapus laporan tindak lanjut dan komentar: hanya pembuat atau admin, file dipindah ke Arsip', () => {
  const { box, tables, archivedDriveCalls } = createMemoryBackend({
    Users: [ADMIN, BUDI, CITRA],
    Surat: [{ id: 's1', jenis: 'masuk', nomor_surat: '01', deleted: 'false' }],
    TindakLanjut: [
      {
        id: 'tl1',
        surat_id: 's1',
        isi: 'Laporan Budi',
        file_ids: JSON.stringify([{ id: 'f1', drive_file_id: 'drv-tl-1', nama: 'bukti.pdf' }]),
        created_by: BUDI.id,
        deleted: 'false'
      },
      {
        id: 'tl2',
        surat_id: 's1',
        isi: 'Laporan Citra',
        file_ids: '[]',
        created_by: CITRA.id,
        deleted: 'false'
      }
    ],
    Komentar: [
      { id: 'k1', surat_id: 's1', isi: 'Komentar Budi', created_by: BUDI.id, deleted: 'false' }
    ]
  });

  // Citra ditolak menghapus laporan dan komentar milik Budi
  assert.throws(
    () => box.handleTindakLanjutDelete({ id: 'tl1' }, { user: CITRA }),
    { appCode: 'FORBIDDEN' }
  );
  assert.throws(
    () => box.handleKomentarDelete({ id: 'k1' }, { user: CITRA }),
    { appCode: 'FORBIDDEN' }
  );

  // Budi (pembuat) boleh menghapus laporannya -> soft delete + file dipindah ke Arsip + tercatat di log
  const delTl = box.handleTindakLanjutDelete({ id: 'tl1' }, { user: BUDI });
  assert.equal(delTl.deleted, true);
  assert.equal(tables.TindakLanjut.find((x) => x.id === 'tl1').deleted, 'true');
  assert.deepEqual(archivedDriveCalls, [{ driveId: 'drv-tl-1', revokeViewers: false }]);
  assert.ok(tables.LogAktivitas.some((l) => l.entitas === 'TindakLanjut' && l.aksi === 'delete' && l.entitas_id === 'tl1'));

  // Admin boleh menghapus laporan milik Citra dan komentar milik Budi
  const delTlAdmin = box.handleTindakLanjutDelete({ id: 'tl2' }, { user: ADMIN });
  assert.equal(delTlAdmin.deleted, true);
  const delKomAdmin = box.handleKomentarDelete({ id: 'k1' }, { user: ADMIN });
  assert.equal(delKomAdmin.deleted, true);
  assert.equal(tables.Komentar.find((x) => x.id === 'k1').deleted, 'true');
  assert.ok(tables.LogAktivitas.some((l) => l.entitas === 'Komentar' && l.aksi === 'delete' && l.entitas_id === 'k1'));
});

test('Export Excel (.xlsx) menghasilkan arsip ZIP OOXML valid berisi data rekap', () => {
  const bytes = buildXlsxBytes([
    {
      name: 'Ringkasan Desember 2026',
      rows: [
        ['Nama Anggota', 'WFO', 'WFH'],
        ['Budi Santoso', 15, 5]
      ],
      colWidths: [24, 10, 10],
      headerRows: 1
    }
  ]);

  assert.ok(bytes instanceof Uint8Array);
  // Signature ZIP lokal: PK\x03\x04
  assert.equal(bytes[0], 0x50);
  assert.equal(bytes[1], 0x4b);
  assert.equal(bytes[2], 0x03);
  assert.equal(bytes[3], 0x04);

  const text = Buffer.from(bytes).toString('utf8');
  assert.ok(text.includes('xl/worksheets/sheet1.xml'));
  assert.ok(text.includes('Budi Santoso'));
});

test('Sisa 2026 yang diisi admin sudah mencakup cuti sebelum tanggal pengisian', () => {
  const { box } = createMemoryBackend({
    Users: [ADMIN, BUDI],
    SaldoCuti: [
      { id: 'sc1', user_id: BUDI.id, tahun: '2026', saldo_awal: '5', sisa_tahun_lalu: '0', updated_at: '2026-12-07T09:00:00+07:00', deleted: 'false' }
    ],
    Absensi: [
      // Sudah diperhitungkan di angka 5 (sebelum dan pada hari pengisian).
      { id: 'a1', user_id: BUDI.id, tanggal: '2026-12-01', status: 'Cuti', jenis_cuti: 'Tahunan', deleted: 'false' },
      { id: 'a2', user_id: BUDI.id, tanggal: '2026-12-07', status: 'Cuti', jenis_cuti: 'Tahunan', deleted: 'false' },
      // Sesudah pengisian: memotong.
      { id: 'a3', user_id: BUDI.id, tanggal: '2026-12-08', status: 'Cuti', jenis_cuti: 'Tahunan', deleted: 'false' }
    ]
  });

  const res = box.handleSaldoCutiList({ tahun: 2026 }, { user: BUDI });
  assert.equal(res.items[0].terpakai, 1);
  assert.equal(res.items[0].sisa, 4);
});
