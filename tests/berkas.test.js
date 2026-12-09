// Apps Script berkas (folder berkas/), dijalankan di sandbox dengan tiruan Drive dan Supabase.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const FILE = ['Main.js', 'Supabase.js', 'Drive.js', 'Unggah.js', 'Wfh.js', 'Rapikan.js', 'Email.js'];
const PEMILIK = 'bangkom@uji.test';
// Objek dari sandbox punya prototipe sendiri; disalin dulu supaya bisa dibandingkan.
const salin = (x) => JSON.parse(JSON.stringify(x));
const PDF = Buffer.from('%PDF-1.4 contoh').toString('base64');
const KUNCI = 'sb_secret_uji';

function driveTiruan() {
  const semua = new Map();
  let nomor = 0;
  const user = (email) => ({ getEmail: () => email });
  const iter = (arr) => { let i = 0; return { hasNext: () => i < arr.length, next: () => arr[i++] }; };

  function buat(nama, induk) {
    const item = {
      id: `d${++nomor}`, nama, induk, viewers: new Set(), editors: new Set(), akses: 'PRIVATE', sampah: false,
      anak: [],
      getId: () => item.id,
      getName: () => item.nama,
      getOwner: () => user(PEMILIK),
      getViewers: () => [...item.viewers].map(user),
      getEditors: () => [...item.editors].map(user),
      addViewer: (e) => { if (e.startsWith('rusak')) throw new Error('akun tidak dikenal'); item.viewers.add(e); },
      removeViewer: (e) => item.viewers.delete(e),
      removeEditor: (e) => item.editors.delete(e),
      getSharingAccess: () => item.akses,
      setSharing: (akses) => { item.akses = akses; },
      isTrashed: () => item.sampah,
      getParents: () => iter(item.induk ? [item.induk] : []),
      moveTo: (tujuan) => {
        item.induk.anak.splice(item.induk.anak.indexOf(item), 1);
        item.induk = tujuan;
        tujuan.anak.push(item);
      },
      getFoldersByName: (n) => iter(item.anak.filter((a) => a.folder && a.nama === n)),
      createFolder: (n) => { const f = buat(n, item); f.folder = true; item.anak.push(f); return f; },
      createFile: (blob) => { const f = buat(blob.nama, item); item.anak.push(f); return f; }
    };
    semua.set(item.id, item);
    return item;
  }

  const akar = buat('My Drive', null);
  const ambil = (id) => { if (!semua.has(id)) throw new Error('tidak ada'); return semua.get(id); };
  return {
    akar,
    semua,
    cari: (jalur) => jalur.split('/').reduce((f, n) => f.anak.find((a) => a.nama === n), akar),
    DriveApp: {
      Access: { PRIVATE: 'PRIVATE' }, Permission: { NONE: 'NONE' },
      getRootFolder: () => akar, getFolderById: ambil, getFileById: ambil
    }
  };
}

function muat({ props = {}, jawab = () => ({}), kuota = 100 } = {}) {
  const surel = [];
  const drive = driveTiruan();
  const panggilan = [];
  const pemicu = [];
  const catatan = [];
  const simpan = { SUPABASE_URL: 'https://uji.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_uji', SUPABASE_SECRET_KEY: KUNCI, ...props };

  const box = {
    DriveApp: drive.DriveApp,
    PropertiesService: { getScriptProperties: () => ({
      getProperty: (k) => (k in simpan ? simpan[k] : null), setProperty: (k, v) => { simpan[k] = v; }
    }) },
    UrlFetchApp: { fetch: (url, opsi) => {
      const fungsi = url.split('/rpc/')[1];
      const isi = JSON.parse(opsi.payload);
      panggilan.push({ fungsi, headers: opsi.headers, isi, opsi });
      const hasil = jawab(fungsi, isi);
      return {
        getResponseCode: () => hasil?.status || 200,
        getContentText: () => (typeof hasil?.teks === 'string' ? hasil.teks : JSON.stringify(hasil?.galat || hasil))
      };
    } },
    Utilities: {
      base64Decode: (s) => [...Buffer.from(s, 'base64')].map((b) => (b > 127 ? b - 256 : b)),
      newBlob: (bytes, mime, nama) => ({ nama }),
      formatDate: () => '2026-12-07'
    },
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: (teks) => ({ teks, setMimeType() { return this; } })
    },
    MailApp: {
      getRemainingDailyQuota: () => kuota,
      sendEmail: (pesan) => { if (pesan.to.startsWith('rusak')) throw new Error('alamat ditolak'); surel.push(pesan); }
    },
    ScriptApp: {
      getProjectTriggers: () => [...pemicu],
      deleteTrigger: (t) => pemicu.splice(pemicu.indexOf(t), 1),
      newTrigger: (fungsi) => {
        const buat = (jam) => ({ create: () => pemicu.push({ getHandlerFunction: () => fungsi, jam }) });
        return { timeBased: () => ({ everyHours: buat, everyMinutes: (n) => buat(`${n} menit`), atHour: (pukul) => ({ everyDays: () => buat(`pukul ${pukul}`) }) }) };
      }
    },
    console: { error: (...a) => catatan.push(a.join(' ')), log: () => {} }
  };
  vm.createContext(box);
  for (const f of FILE) vm.runInContext(fs.readFileSync(new URL(`../berkas/${f}`, import.meta.url), 'utf8'), box, { filename: f });

  const kirim = (action, payload, session = 'token-uji') =>
    JSON.parse(box.doPost({ postData: { contents: JSON.stringify({ action, session, payload }) } }).teks);
  return { box, drive, panggilan, pemicu, catatan, simpan, kirim, surel };
}

// Sandbox dengan folder uji yang sudah disiapkan.
function siap(opsi) {
  const s = muat(opsi);
  s.box.siapkanUjiCoba();
  s.utama = s.drive.cari('Aplikasi Bangkom - Uji Coba');
  return s;
}

const SURAT = { id: 'abcd1234-x', jenis: 'masuk', nomor_surat: 'UM/01', no_agenda: '', tahun: '2026', tanggal_surat: '2026-11-30', tanggal_terima_kirim: '2026-12-01' };
const izinSurat = { oleh: 'budi', max_upload_mb: 20, surat: SURAT };

test('unggah surat: izin, simpan di <Jenis>/<tahun>/<bulan>, lalu dicatat', () => {
  const s = siap({ jawab: (f) => (f === 'berkas_izin' ? izinSurat : { file: { id: 'f1' } }) });
  const res = s.kirim('surat.uploadFile', { surat_id: SURAT.id, nama: 'scan.pdf', content_base64: PDF });
  assert.deepEqual(res, { ok: true, data: { file: { id: 'f1' } } });
  const file = s.drive.cari('Aplikasi Bangkom - Uji Coba/Surat Masuk/2026/12/scan.pdf');
  assert.deepEqual(s.panggilan[1].isi, { aksi: 'surat.uploadFile', surat_id: SURAT.id, oleh: 'budi', drive_file_id: file.id, nama: 'scan.pdf', mime: 'application/pdf', ukuran: 15 });
});

test('unggah laporan dan bukti: foldernya benar, bukti hanya dibagikan ke pemilik dan admin', () => {
  const s = siap({ jawab: (f, isi) => {
    if (f !== 'berkas_izin') return isi.aksi === 'absensi.uploadBukti' ? { bukti: {}, warning: '' } : { file: {} };
    return isi.aksi === 'absensi.uploadBukti'
      ? { oleh: 'budi', max_upload_mb: 20, pemilik_email: 'budi@uji.test', pemilik_nama: 'Budi', tahun: '2026', admin_emails: ['admin@uji.test', PEMILIK, 'rusak@uji.test'] }
      : { ...izinSurat, tindak_lanjut: { id: 'tl1' } };
  } });
  s.kirim('tindaklanjut.uploadFile', { tindak_lanjut_id: 'tl1', nama: 'lap.pdf', content_base64: PDF });
  assert.ok(s.drive.cari('Aplikasi Bangkom - Uji Coba/Tindak Lanjut/UM-01 [abcd1234]/lap.pdf'));
  const res = s.kirim('absensi.uploadBukti', { absensi_ids: ['a1'], nama: 'surat sakit.pdf', content_base64: PDF });
  assert.match(res.data.warning, /gagal memberi akses Viewer ke: rusak@uji\.test/);
  const bukti = s.drive.cari('Aplikasi Bangkom - Uji Coba/Absensi - Bukti/2026/Budi/surat sakit.pdf');
  assert.deepEqual([...bukti.viewers].sort(), ['admin@uji.test', 'budi@uji.test']);
  assert.deepEqual(s.panggilan.at(-1).isi.absensi_ids, ['a1']);
});

test('izin ditolak: tidak ada yang diunggah dan pesannya diteruskan', () => {
  const s = siap({ jawab: () => ({ status: 400, galat: { code: 'P0001', hint: 'NOT_FOUND', message: 'Dokumen tidak ditemukan.' } }) });
  const jumlah = s.drive.semua.size;
  assert.deepEqual(s.kirim('surat.uploadFile', { surat_id: 'x', nama: 'a.pdf', content_base64: PDF }),
    { ok: false, error: { code: 'NOT_FOUND', message: 'Dokumen tidak ditemukan.' } });
  assert.equal(s.drive.semua.size, jumlah);
  assert.equal(s.panggilan.length, 1);
});

test('catat gagal: file yang baru diunggah dipindah ke Arsip dan galat diteruskan', () => {
  const s = siap({ jawab: (f) => (f === 'berkas_izin' ? izinSurat : { status: 400, galat: { code: 'P0001', hint: 'NOT_FOUND', message: 'Dokumen tidak ditemukan.' } }) });
  const res = s.kirim('surat.uploadFile', { surat_id: SURAT.id, nama: 'scan.pdf', content_base64: PDF });
  assert.equal(res.error.code, 'NOT_FOUND');
  assert.ok(s.drive.cari('Aplikasi Bangkom - Uji Coba/Arsip/scan.pdf'));
  assert.equal(s.drive.cari('Aplikasi Bangkom - Uji Coba/Surat Masuk/2026/12').anak.length, 0);
});

test('token pengguna hanya ke berkas_izin; kunci rahasia hanya ke fungsi server', () => {
  const s = siap({ jawab: (f) => (f === 'berkas_izin' ? izinSurat : { file: {} }) });
  s.kirim('surat.uploadFile', { surat_id: SURAT.id, nama: 'scan.pdf', content_base64: PDF });
  const [izin, catat] = s.panggilan;
  assert.deepEqual(salin(izin.headers), { apikey: 'sb_publishable_uji', Authorization: 'Bearer token-uji' });
  assert.equal(JSON.stringify(izin).includes(KUNCI), false);
  assert.deepEqual(salin(catat.headers), { apikey: KUNCI });
  assert.equal(JSON.stringify(catat).includes('token-uji'), false);
  assert.equal(izin.opsi.muteHttpExceptions, true);
  // Tanpa token tidak ada panggilan sama sekali.
  const t = siap();
  assert.equal(t.kirim('surat.uploadFile', { surat_id: 'x' }, '').error.code, 'UNAUTHORIZED');
  assert.equal(t.panggilan.length, 0);
});

test('jawaban galat Supabase diterjemahkan sama seperti di tampilan', () => {
  const coba = (hasil, aksi = 'surat.uploadFile') =>
    siap({ jawab: () => hasil }).kirim(aksi, { surat_id: 'x' }).error;
  assert.deepEqual(coba({ status: 400, galat: { hint: 'FORBIDDEN', message: 'Tidak boleh.' } }), { code: 'FORBIDDEN', message: 'Tidak boleh.' });
  const habis = { code: 'UNAUTHORIZED', message: 'Sesi login berakhir. Silakan masuk lagi.' };
  assert.deepEqual(coba({ status: 401, galat: { code: 'PGRST301', message: 'JWT expired' } }), habis);
  assert.deepEqual(coba({ status: 403, galat: { code: '42501', message: 'permission denied' } }), habis);
  assert.deepEqual(coba({ status: 500, galat: { code: 'XX000', message: 'rahasia internal' } }), { code: 'SERVER', message: 'Terjadi kesalahan pada server.' });
  assert.equal(coba({ status: 502, teks: '<html>' }).code, 'SERVER');
  // Kunci server yang salah bukan alasan mengeluarkan pengguna.
  const s = siap({ jawab: (f) => (f === 'berkas_izin' ? izinSurat : { status: 401, galat: { message: 'Invalid API key' } }) });
  assert.equal(s.kirim('surat.uploadFile', { surat_id: 'x', nama: 'a.pdf', content_base64: PDF }).error.code, 'SERVER');
  assert.deepEqual(siap().kirim('surat.delete', {}), { ok: false, error: { code: 'NOT_FOUND', message: 'Aksi tidak dikenali.' } });
});

test('tanpa ROOT_FOLDER_ID menolak bekerja dan tidak mencari folder berdasarkan nama', () => {
  const s = muat({ jawab: (f) => (f === 'berkas_izin' ? izinSurat : {}) });
  s.drive.akar.getFoldersByName = () => { throw new Error('tidak boleh mencari berdasarkan nama'); };
  s.drive.akar.createFolder = () => { throw new Error('tidak boleh membuat folder utama'); };
  assert.deepEqual(s.kirim('surat.uploadFile', { surat_id: 'x', nama: 'a.pdf', content_base64: PDF }).error,
    { code: 'SERVER', message: 'ROOT_FOLDER_ID belum diisi di Script Properties.' });
});

test('siapkanUjiCoba menolak bila ROOT_FOLDER_ID sudah terisi', () => {
  const s = muat({ props: { ROOT_FOLDER_ID: 'folder-asli' } });
  assert.throws(() => s.box.siapkanUjiCoba(), /sudah terisi/);
  assert.equal(s.drive.akar.anak.length, 0);
});

test('siapkanFolder membuat subfolder dan menolak folder utama yang sudah dibagikan', () => {
  const s = siap();
  const nama = s.utama.anak.map((a) => a.nama);
  assert.ok(['Surat Masuk', 'Tindak Lanjut', 'Arsip', 'Absensi - Bukti'].every((n) => nama.includes(n)));
  s.box.siapkanFolder();
  assert.equal(s.utama.anak.length, nama.length);
  s.utama.viewers.add('lain@uji.test');
  assert.throws(() => s.box.siapkanFolder(), /sudah dibagikan/);
  s.utama.viewers.clear();
  s.utama.akses = 'ANYONE_WITH_LINK';
  assert.throws(() => s.box.siapkanFolder(), /sudah dibagikan/);
});

test('validasi unggah: tipe, isi, ukuran, nama panjang, dan folder laporan unik per dokumen', () => {
  const { box } = muat();
  const cek = (nama, b64, maks = 20) => box.validateAndDecodeUpload(nama, b64, maks);
  assert.throws(() => cek('bahaya.exe', 'QUJD'), { appCode: 'VALIDATION' });
  assert.throws(() => cek('palsu.pdf', Buffer.from('NOT-A-PDF').toString('base64')), { appCode: 'VALIDATION' });
  assert.throws(() => cek('besar.pdf', Buffer.alloc(1100000, 'a').toString('base64'), 1), /batas maksimal 1 MB/);
  assert.equal(cek('surat/masuk:1.pdf', PDF).nama, 'surat-masuk-1.pdf');
  const panjang = cek(`${'Undangan Rapat Koordinasi '.repeat(6)}.PDF`, PDF);
  assert.ok(panjang.nama.endsWith('.PDF') && panjang.nama.length <= 90);
  const a = box.buildTindakLanjutFolderName({ id: 'aaaa1111-xxxx', no_agenda: '', nomor_surat: 'UM/01:2026' });
  assert.notEqual(a, box.buildTindakLanjutFolderName({ id: 'bbbb2222-xxxx', no_agenda: '', nomor_surat: 'UM/01:2026' }));
  assert.equal(/[/:]/.test(a), false);
});

test('rapikan arsip memindah file terdaftar lalu menandainya', () => {
  let tugas = [];
  const s = siap({ jawab: (f) => (f === 'berkas_tugas' ? { arsip: tugas } : { jumlah: 2 }) });
  const folder = s.utama.getFoldersByName('Surat Masuk').next();
  const aktif = folder.createFile({ nama: 'a.pdf' });
  aktif.viewers.add('budi@uji.test');
  const sampah = folder.createFile({ nama: 'b.pdf' });
  sampah.sampah = true;
  tugas = [{ drive_file_id: aktif.id }, { drive_file_id: sampah.id }, { drive_file_id: 'hilang' }];
  s.box.rapikanArsip();
  assert.equal(aktif.induk.nama, 'Arsip');
  assert.equal(aktif.viewers.size, 0);
  assert.equal(sampah.induk, folder);
  assert.deepEqual(s.panggilan.at(-1).isi, { ids: [aktif.id, sampah.id], kembali: [], asal: { [aktif.id]: folder.id } });
  assert.match(s.catatan.join(' '), /hilang/);
});

test('rapikan arsip mengembalikan file milik data yang dipulihkan', () => {
  let tugas = {};
  const s = siap({ jawab: (f) => (f === 'berkas_tugas' ? tugas : {}) });
  const file = s.utama.getFoldersByName('Arsip').next().createFile({ nama: 'a.pdf' });
  tugas = { arsip: [], kembali: [{ drive_file_id: file.id }] };
  s.box.rapikanArsip();
  assert.equal(file.induk.nama, 'Dipulihkan');
  assert.deepEqual(s.panggilan.at(-1).isi, { ids: [], kembali: [file.id], asal: {} });
});

test('file yang dipulihkan balik ke folder asalnya; folder asal hilang masuk Dipulihkan', () => {
  let tugas = {};
  const s = siap({ jawab: (f) => (f === 'berkas_tugas' ? tugas : {}) });
  const arsip = s.utama.getFoldersByName('Arsip').next();
  const asal = s.utama.getFoldersByName('Pustaka Regulasi').next().createFolder('SKKNI');
  const dibuang = s.utama.createFolder('Lama');
  dibuang.sampah = true;
  const [a, b, c] = ['a.pdf', 'b.pdf', 'c.pdf'].map((nama) => arsip.createFile({ nama }));
  tugas = { arsip: [], kembali: [
    { drive_file_id: a.id, folder_asal: asal.id },
    { drive_file_id: b.id, folder_asal: dibuang.id },
    { drive_file_id: c.id, folder_asal: 'tidak-ada' }
  ] };
  s.box.rapikanArsip();
  assert.equal(a.induk, asal);
  assert.equal(b.induk.nama, 'Dipulihkan');
  assert.equal(c.induk.nama, 'Dipulihkan');
});

test('file yang sudah di Arsip tidak mencatat Arsip sebagai folder asal', () => {
  let tugas = {};
  const s = siap({ jawab: (f) => (f === 'berkas_tugas' ? tugas : {}) });
  const file = s.utama.getFoldersByName('Arsip').next().createFile({ nama: 'a.pdf' });
  tugas = { arsip: [{ drive_file_id: file.id }] };
  s.box.rapikanArsip();
  assert.deepEqual(s.panggilan.at(-1).isi, { ids: [file.id], kembali: [], asal: {} });
});

test('sinkron akses menambah yang kurang, mencabut yang lebih, tidak menyentuh pemilik', () => {
  const anggota = [
    { email: 'admin@uji.test', role: 'admin', aktif: true }, { email: 'budi@uji.test', role: 'anggota', aktif: true },
    { email: 'nona@uji.test', role: 'anggota', aktif: false }, { email: PEMILIK, role: 'anggota', aktif: true }
  ];
  let bukti = [];
  const s = siap({ jawab: (f) => (f === 'berkas_izin' ? { oleh: 'admin' } : { anggota, bukti }) });
  const masuk = s.utama.getFoldersByName('Surat Masuk').next();
  masuk.viewers.add('nona@uji.test').add('budi@uji.test').add(PEMILIK);
  masuk.editors.add('orang-luar@uji.test');
  const file = s.utama.createFile({ nama: 'sakit.pdf' });
  file.viewers.add('mantan@uji.test').add('budi@uji.test');
  bukti = [{ drive_file_id: file.id, pemirsa: ['admin@uji.test', 'budi@uji.test'] }];

  assert.deepEqual(s.kirim('drive.sinkronAkses', {}), { ok: true, data: { warning: '' } });
  assert.deepEqual([...masuk.viewers].sort(), ['admin@uji.test', PEMILIK, 'budi@uji.test'].sort());
  assert.deepEqual([...masuk.editors], []);
  assert.deepEqual([...file.viewers].sort(), ['admin@uji.test', 'budi@uji.test']);
  // Arsip, Absensi - Bukti, dan folder utama tidak pernah dibagikan.
  for (const nama of ['Arsip', 'Absensi - Bukti']) assert.equal(s.utama.getFoldersByName(nama).next().viewers.size, 0, nama);
  assert.equal(s.utama.viewers.size, 0);

  anggota.push({ email: 'rusak@uji.test', role: 'anggota', aktif: true });
  bukti.push({ drive_file_id: 'tidak-ada', pemirsa: [] });
  const { warning } = s.kirim('drive.sinkronAkses', {}).data;
  assert.match(warning, /rusak@uji\.test: akun tidak dikenal/);
  assert.match(warning, /1 file/);
});

test('sinkron akses menurunkan anggota yang jadi Editor dan menutup tautan publik', () => {
  const anggota = [{ email: 'budi@uji.test', role: 'anggota', aktif: true }];
  const s = siap({ jawab: (f) => (f === 'berkas_izin' ? { oleh: 'admin' } : { anggota, bukti: [] }) });
  const masuk = s.utama.getFoldersByName('Surat Masuk').next();
  masuk.editors.add('budi@uji.test');
  masuk.akses = 'ANYONE_WITH_LINK';

  s.kirim('drive.sinkronAkses', {});
  assert.deepEqual([...masuk.editors], []);
  assert.deepEqual([...masuk.viewers], ['budi@uji.test']);
  assert.equal(masuk.akses, 'PRIVATE');
});

test('rapikanTiapJam tetap menyinkronkan walau arsip gagal; pemicu tidak berganda', () => {
  const s = siap({ jawab: (f) => (f === 'berkas_tugas' ? { status: 500, galat: {} } : { anggota: [], bukti: [] }) });
  s.box.rapikanTiapJam();
  assert.deepEqual(s.panggilan.map((p) => p.fungsi), ['berkas_tugas', 'drive_akses']);
  assert.match(s.catatan.join(' '), /Rapikan arsip gagal/);
  s.box.pasangPemicu();
  s.box.pasangPemicu();
  assert.deepEqual(s.pemicu.map((p) => [p.getHandlerFunction(), p.jam]), [
    ['rapikanTiapJam', 1], ['cadanganHarian', 'pukul 1'], ['kirimEmailTertunda', '10 menit'], ['pengingatPagi', 'pukul 7']
  ]);
});

const paket = (email, items) => ({ user_id: email, nama: 'Budi', email, items });
const butir = (id, judul) => ({ id, judul, pesan: 'Ani: Hadiri', tautan: '/persuratan/s-1' });

test('email: satu pesan per orang dengan tautan, lalu hasilnya dilaporkan', () => {
  const s = muat({
    props: { APP_URL: 'https://contoh.test/app/' },
    jawab: (f) => (f === 'email_ambil'
      ? { penerima: [paket('budi@uji.test', [butir('n1', 'Disposisi baru:\nRapat'), butir('n2', 'Komentar baru: Rapat')]), paket('rusak@uji.test', [butir('n3', 'Tenggat besok: Rapat')])] }
      : {})
  });
  s.box.kirimEmailTertunda();

  assert.deepEqual(salin(s.panggilan[0].isi), { batas: 95 }, 'sisakan kuota untuk pengingat pagi');
  assert.equal(s.panggilan[0].headers.apikey, KUNCI);
  assert.equal(s.surel.length, 1);
  assert.equal(s.surel[0].to, 'budi@uji.test');
  assert.equal(s.surel[0].name, 'Aplikasi Bangkom');
  assert.equal(s.surel[0].subject, 'Bangkom: 2 pemberitahuan');
  assert.match(s.surel[0].body, /Halo Budi,/);
  assert.ok(s.surel[0].body.includes(['Disposisi baru: Rapat', 'Ani: Hadiri', 'https://contoh.test/app/#/persuratan/s-1'].join('\n')));
  assert.deepEqual(salin(s.panggilan[1].isi), { terkirim: ['n1', 'n2'], gagal: ['n3'] });
  assert.match(s.catatan.join(' '), /alamat ditolak/);
});

test('email: satu butir memakai judulnya; tanpa APP_URL tidak ada tautan', () => {
  const s = muat({ jawab: (f) => (f === 'email_ambil' ? { penerima: [paket('budi@uji.test', [butir('n1', 'Tenggat besok: Rapat')])] } : {}) });
  s.box.kirimEmailTertunda();
  assert.equal(s.surel[0].subject, 'Tenggat besok: Rapat');
  assert.doesNotMatch(s.surel[0].body, /http|persuratan/);
});

test('email: kuota habis tidak mengambil antrean; pagi hari membuat pengingat dan boleh memakai semua kuota', () => {
  const habis = muat({ kuota: 5 });
  habis.box.kirimEmailTertunda();
  assert.equal(habis.panggilan.length, 0);

  const pagi = muat({ kuota: 5, jawab: (f) => (f === 'email_ambil' ? { penerima: [] } : {}) });
  pagi.box.pengingatPagi();
  assert.deepEqual(pagi.panggilan.map((p) => p.fungsi), ['email_pengingat', 'email_ambil']);
  assert.deepEqual(salin(pagi.panggilan[1].isi), { batas: 5 });
});

test('unggah notulen: izin agenda, folder per tahun, dicatat; gagal dicatat berarti diarsipkan', () => {
  const izin = { oleh: 'budi', max_upload_mb: 20, tahun: '2026' };
  const s = siap({ jawab: (f) => (f === 'agenda_izinunggah' ? izin : { file: { id: 'f1' } }) });
  const res = s.kirim('agenda.uploadFile', { agenda_id: 'a-1', nama: 'foto.pdf', content_base64: PDF });
  assert.deepEqual(res, { ok: true, data: { file: { id: 'f1' } } });
  const file = s.drive.cari('Aplikasi Bangkom - Uji Coba/Agenda & Notulen/2026/foto.pdf');
  assert.deepEqual(s.panggilan.map((p) => p.fungsi), ['agenda_izinunggah', 'agenda_catatfile']);
  assert.deepEqual(salin(s.panggilan[1].isi), { agenda_id: 'a-1', oleh: 'budi', drive_file_id: file.id, nama: 'foto.pdf', mime: 'application/pdf', ukuran: 15 });

  const gagal = siap({ jawab: (f) => (f === 'agenda_izinunggah' ? izin : { status: 500, galat: {} }) });
  assert.equal(gagal.kirim('agenda.uploadFile', { agenda_id: 'a-1', nama: 'x.pdf', content_base64: PDF }).ok, false);
  assert.ok(gagal.drive.cari('Aplikasi Bangkom - Uji Coba/Arsip/x.pdf'));
});

test('unggah dokumen: folder menurut modul dan kategori, dicatat lewat pustaka_catatfile', () => {
  const izin = { oleh: 'budi', folder: 'Pustaka Regulasi', subfolder: 'PM-KP Menhub', max_upload_mb: 20 };
  const s = siap({ jawab: (f) => (f === 'pustaka_izinunggah' ? izin : { file: { id: 'f1' } }) });
  assert.equal(s.kirim('pustaka.uploadFile', { pustaka_id: 'p-1', nama: 'pm.pdf', content_base64: PDF }).ok, true);
    assert.ok(s.drive.cari('Aplikasi Bangkom - Uji Coba/Pustaka Regulasi/PM-KP Menhub/pm.pdf'));
  assert.deepEqual(s.panggilan.map((p) => p.fungsi), ['pustaka_izinunggah', 'pustaka_catatfile']);
});

test('foto laporan WFH: masuk folder bukti pemilik, dibagikan ke pemilik dan admin, dicatat per slot', () => {
  const s = siap({ jawab: (f) => (f === 'wfh_izinunggah'
    ? { oleh: 'budi', max_upload_mb: 20, pemilik_email: 'budi@uji.test', pemilik_nama: 'Budi', tahun: '2026', admin_emails: ['admin@uji.test'] }
    : { foto: {} }) });
  const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]).toString('base64');
  const res = s.kirim('wfh.uploadFoto', { absensi_id: 'a1', slot: 'pagi', nama: 'pagi.jpg', content_base64: JPG });
  assert.equal(res.ok, true);
  const foto = s.drive.cari('Aplikasi Bangkom - Uji Coba/Absensi - Bukti/2026/Budi/pagi.jpg');
  assert.deepEqual([...foto.viewers].sort(), ['admin@uji.test', 'budi@uji.test']);
  const catat = s.panggilan.at(-1);
  assert.equal(catat.fungsi, 'wfh_catatfile');
  assert.deepEqual([catat.isi.absensi_id, catat.isi.slot, catat.isi.drive_file_id], ['a1', 'pagi', foto.id]);
});

test('HTML laporan WFH: satu halaman per tanggal, tanda tangan sesuai bahan, teks di-escape, foto hilang tidak menggagalkan', () => {
  const s = siap({ jawab: () => ({}) });
  const d = {
    pegawai: { nama: 'Budi <b>', nip: '111', status: 'PNS', pangkat_gol: 'III/a', jabatan: 'Analis', bagian: 'Pelatihan', subbagian: 'Kompetensi' },
    kiri: { jabatan: 'Ketua Tim / Koordinator', nama: 'Kora', nip: '222' },
    items: [
      { tanggal: '2026-11-06', uraian: 'Revisi & rapat', hasil: 'Selesai', keterangan: '', foto_pagi: 'p1', foto_sore: '' },
      { tanggal: '2026-11-13', uraian: 'Zoom', hasil: 'Hadir', keterangan: '', foto_pagi: '', foto_sore: '' }
    ]
  };
  const html = s.box.htmlLaporanWfh(d, (id) => (id === 'p1' ? 'data:image/jpeg;base64,AAAA' : ''));
  assert.equal(html.split('LAPORAN HARIAN KINERJA').length - 1, 2);
  assert.equal(html.split('page-break-after').length - 1, 1); // tidak ada halaman kosong di akhir
  assert.match(html, /Jum'at, 06 November 2026/);
  assert.match(html, /Budi &lt;b&gt;/);
  assert.match(html, /Revisi &amp; rapat/);
  assert.match(html, /NIP\. 222/);
  assert.match(html, /src="data:image\/jpeg;base64,AAAA"/);
  assert.match(html, /foto belum diunggah/);
});

test('unggah dokumen kegiatan: folder tahun/kegiatan/jenis, dicatat lewat kegiatan_catatfile', () => {
  const izin = { oleh: 'budi', max_upload_mb: 20, tahun: '2026', nama: 'Diklat: Instruktur/KKNI' };
  const s = siap({ jawab: (f) => (f === 'kegiatan_izinunggah' ? izin : { file: { id: 'f1' } }) });
  const res = s.kirim('kegiatan.uploadFile', { kegiatan_id: 'k-1', kategori: 'Daftar Hadir', nama: 'hadir.pdf', content_base64: PDF });
  assert.equal(res.ok, true);
  const file = s.drive.cari('Aplikasi Bangkom - Uji Coba/Kegiatan/2026/Diklat- Instruktur-KKNI/Daftar Hadir/hadir.pdf');
  assert.ok(file);
  assert.deepEqual(s.panggilan.map((p) => p.fungsi), ['kegiatan_izinunggah', 'kegiatan_catatfile']);
  assert.equal(salin(s.panggilan[1].isi).kategori, 'Daftar Hadir');
});
