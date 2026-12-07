// Backend lama (Apps Script) yang dijalankan di memori, sebagai pembanding backend baru.
// Isi backend/ tidak diubah; hanya lapisan Spreadsheet dan Drive yang ditiru.
import fs from 'node:fs';
import vm from 'node:vm';

const FILE = ['Db', 'Drive', 'Auth', 'Surat', 'Disposisi', 'Absensi', 'Anggota', 'Setup', 'Main'];
const SESI_MS = 7 * 24 * 60 * 60 * 1000;

export function muatBackendLama(seedLama, { hariIni, sekarang } = {}) {
  const tabel = structuredClone(seedLama);
  let urut = 1;
  const box = {
    console,
    Logger: { log: () => {} },
    Utilities: { getUuid: () => `uuid-${urut++}` },
    DriveApp: { Access: {}, Permission: {} }
  };
  vm.createContext(box);
  for (const nama of FILE) {
    const kode = fs.readFileSync(new URL(`../../backend/${nama}.js`, import.meta.url), 'utf8');
    vm.runInContext(kode, box, { filename: `backend/${nama}.js` });
  }

  const sel = (nilai) => (nilai === undefined || nilai === null ? '' : String(nilai));
  box.todayWibYmd = () => hariIni;
  box.nowWibIso = () => sekarang;
  box.withScriptLock = (fn) => fn();
  box.dbList = (sheet, opsi = {}) =>
    (tabel[sheet] || []).filter((r) => opsi.includeDeleted || r.deleted !== 'true').map((r) => ({ ...r }));
  box.dbInsertMany = (sheet, daftar, pelaku) =>
    daftar.map((data) => {
      const baris = Object.fromEntries(box.DB_SCHEMAS[sheet].map((k) => [k, sel(data[k])]));
      Object.assign(baris, {
        id: data.id || box.Utilities.getUuid(),
        created_at: sekarang,
        created_by: pelaku || 'system',
        updated_at: sekarang,
        updated_by: pelaku || 'system',
        deleted: 'false'
      });
      (tabel[sheet] ||= []).push(baris);
      return { ...baris };
    });
  box.dbUpdate = (sheet, id, ubahan, pelaku) => {
    const baris = (tabel[sheet] || []).find((r) => r.id === id);
    if (!baris) throw box.createAppError('NOT_FOUND', 'Data tidak ditemukan.');
    for (const [k, v] of Object.entries(ubahan)) {
      if (box.DB_SCHEMAS[sheet].includes(k) && !['id', 'created_at', 'created_by'].includes(k)) baris[k] = sel(v);
    }
    baris.updated_at = sekarang;
    baris.updated_by = pelaku || 'system';
    return { ...baris };
  };
  box.moveFileToArchive = () => ({ ok: true, warning: '' });
  box.syncMemberFolderAccess = () => ({ ok: true, warning: '' });
  box.syncAbsensiBuktiAccessForUser = () => ({ ok: true, warning: '' });
  box.updateSingleFileViewer = () => {};

  // Meniru doPost: cek sesi + peran, lalu handler; hasilnya lewat JSON seperti jawaban asli.
  function jalankan(action, payload, pelakuId) {
    try {
      const pelaku = tabel.Users.find((u) => u.id === pelakuId);
      const sesi = { email: pelaku.email, exp: Date.parse(sekarang) + SESI_MS };
      box.verifySessionToken = () => sesi;
      const rute = box.ROUTES[action];
      const ctx = box.authenticateSession('token');
      if (!box.hasRequiredRole(ctx.user.role, rute.minRole)) {
        throw box.createAppError('FORBIDDEN', 'Anda tidak memiliki hak akses untuk tindakan ini.');
      }
      return { ok: true, data: JSON.parse(JSON.stringify(rute.handler(structuredClone(payload), ctx))) };
    } catch (e) {
      if (!e.appCode) throw e;
      return { ok: false, code: e.appCode, message: e.message };
    }
  }

  return { jalankan, routes: box.ROUTES, skema: box.DB_SCHEMAS };
}
