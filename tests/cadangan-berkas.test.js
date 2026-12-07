// Pengujian Apps Script untuk cadangan harian, pemulihan, pindah Spreadsheet, dan pemicu.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const FILE = ['PetaSheet.js', 'Main.js', 'Supabase.js', 'Drive.js', 'Rapikan.js', 'Cadangan.js', 'Pindah.js'];
const PEMILIK = 'bangkom@uji.test';

function driveTiruan() {
  const semua = new Map();
  let nomor = 0;
  const user = (email) => ({ getEmail: () => email });
  const iter = (arr) => { let i = 0; return { hasNext: () => i < arr.length, next: () => arr[i++] }; };

  function buat(nama, induk, isFolder = false) {
    const item = {
      id: `d${++nomor}`,
      nama,
      induk,
      folder: isFolder,
      isi: '',
      viewers: new Set(),
      editors: new Set(),
      akses: 'PRIVATE',
      sampah: false,
      anak: [],
      getId: () => item.id,
      getName: () => item.nama,
      getOwner: () => user(PEMILIK),
      getViewers: () => [...item.viewers].map(user),
      getEditors: () => [...item.editors].map(user),
      addViewer: (e) => item.viewers.add(e),
      removeViewer: (e) => item.viewers.delete(e),
      removeEditor: (e) => item.editors.delete(e),
      getSharingAccess: () => item.akses,
      setSharing: (akses) => { item.akses = akses; },
      isTrashed: () => item.sampah,
      setTrashed: (v) => { item.sampah = Boolean(v); },
      setContent: (teks) => { item.isi = String(teks); },
      getBlob: () => ({ getDataAsString: () => item.isi }),
      getFoldersByName: (n) => iter(item.anak.filter((a) => a.folder && a.nama === n)),
      getFilesByName: (n) => iter(item.anak.filter((a) => !a.folder && a.nama === n)),
      getFiles: () => iter([...item.anak.filter((a) => !a.folder)]),
      createFolder: (n) => {
        const f = buat(n, item, true);
        item.anak.push(f);
        return f;
      },
      createFile: (blob) => {
        const f = buat(blob.nama, item, false);
        f.isi = blob.isi || '';
        item.anak.push(f);
        return f;
      }
    };
    semua.set(item.id, item);
    return item;
  }

  const akar = buat('My Drive', null, true);
  const ambil = (id) => {
    if (!semua.has(id)) throw new Error('Item tidak ditemukan: ' + id);
    return semua.get(id);
  };

  return {
    akar,
    semua,
    cari: (jalur) => jalur.split('/').reduce((f, n) => f?.anak.find((a) => a.nama === n), akar),
    DriveApp: {
      Access: { PRIVATE: 'PRIVATE' },
      Permission: { NONE: 'NONE' },
      getRootFolder: () => akar,
      getFolderById: ambil,
      getFileById: ambil
    }
  };
}

function spreadsheetTiruan(dataSheets = {}) {
  let penulisanTerjadi = false;
  const buatSheet = (rows) => ({
    getDataRange: () => ({
      getDisplayValues: () => rows.map((r) => [...r])
    }),
    setValues: () => { penulisanTerjadi = true; throw new Error('Dilarang menulis ke Spreadsheet'); },
    appendRow: () => { penulisanTerjadi = true; throw new Error('Dilarang menulis ke Spreadsheet'); }
  });

  return {
    get penulisanTerjadi() { return penulisanTerjadi; },
    SpreadsheetApp: {
      openById: (id) => {
        if (!dataSheets[id]) throw new Error('Spreadsheet tidak ditemukan');
        const buku = dataSheets[id];
        return {
          getSheetByName: (nama) => (Object.prototype.hasOwnProperty.call(buku, nama) ? buatSheet(buku[nama]) : null)
        };
      }
    }
  };
}

function muat({ props = {}, jawab = () => ({}), tanggalWib = '2026-12-07', sheets = {} } = {}) {
  const drive = driveTiruan();
  const rootFolder = drive.akar.createFolder('Folder Utama Bangkom');
  const ssMock = spreadsheetTiruan(sheets);
  const panggilan = [];
  const pemicu = [];
  const catatanError = [];
  const catatanLog = [];

  const simpan = {
    SUPABASE_URL: 'https://uji.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_uji',
    SUPABASE_SECRET_KEY: 'sb_secret_uji',
    ROOT_FOLDER_ID: rootFolder.id,
    ...props
  };

  const box = {
    DriveApp: drive.DriveApp,
    SpreadsheetApp: ssMock.SpreadsheetApp,
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (k in simpan ? simpan[k] : null),
        setProperty: (k, v) => { simpan[k] = v; }
      })
    },
    UrlFetchApp: {
      fetch: (url, opsi) => {
        const fungsi = url.split('/rpc/')[1];
        const isi = JSON.parse(opsi.payload);
        panggilan.push({ fungsi, headers: opsi.headers, isi });
        const hasil = jawab(fungsi, isi);
        return {
          getResponseCode: () => hasil?.status || 200,
          getContentText: () => JSON.stringify(hasil?.galat || hasil)
        };
      }
    },
    Utilities: {
      newBlob: (isi, mime, nama) => ({ isi: String(isi), mime, nama }),
      formatDate: () => tanggalWib
    },
    ScriptApp: {
      getProjectTriggers: () => [...pemicu],
      deleteTrigger: (t) => {
        const idx = pemicu.indexOf(t);
        if (idx !== -1) pemicu.splice(idx, 1);
      },
      newTrigger: (fungsi) => ({
        timeBased: () => ({
          everyMinutes: (n) => ({
            create: () => pemicu.push({ getHandlerFunction: () => fungsi, tipe: 'menit', nilai: n })
          }),
          everyHours: (jam) => ({
            create: () => pemicu.push({ getHandlerFunction: () => fungsi, tipe: 'jam', nilai: jam })
          }),
          atHour: (pukul) => ({
            everyDays: (hari) => ({
              create: () => pemicu.push({ getHandlerFunction: () => fungsi, tipe: 'harian', pukul, hari })
            })
          })
        })
      })
    },
    console: {
      error: (...a) => catatanError.push(a.join(' ')),
      log: (...a) => catatanLog.push(a.join(' '))
    }
  };

  vm.createContext(box);
  for (const f of FILE) {
    vm.runInContext(fs.readFileSync(new URL(`../berkas/${f}`, import.meta.url), 'utf8'), box, { filename: f });
  }

  return { box, drive, rootFolder, ssMock, panggilan, pemicu, catatanError, catatanLog, simpan };
}

test('cadangan harian menyimpan satu file dan membuang yang lebih dari 30 hari', () => {
  const s = muat({
    tanggalWib: '2026-12-08',
    jawab: () => ({ versi: 1, dibuat: '2026-12-08T01:00:00+07:00', tabel: { anggota: [{ id: 'a-1' }] } })
  });

  // Siapkan subfolder Cadangan dengan file lama (31 hari lalu), file pas 30 hari lalu, dan file catatan lain.
  const folderCadangan = s.rootFolder.createFolder('Cadangan');
  const file31Hari = folderCadangan.createFile({ nama: 'cadangan-2026-11-07.json', isi: '{}' });
  const file30Hari = folderCadangan.createFile({ nama: 'cadangan-2026-11-08.json', isi: '{}' });
  const fileLain = folderCadangan.createFile({ nama: 'catatan-admin.txt', isi: 'jangan hapus' });

  // Jalankan dua kali pada hari yang sama -> tetap hanya satu file hari ini (ditimpa).
  s.box.cadanganHarian();
  s.box.cadanganHarian();

  const fileHariIni = folderCadangan.anak.filter((f) => f.nama === 'cadangan-2026-12-08.json');
  assert.equal(fileHariIni.length, 1);
  assert.equal(JSON.parse(fileHariIni[0].isi).versi, 1);

  assert.equal(file31Hari.isTrashed(), true);
  assert.equal(file30Hari.isTrashed(), false);
  assert.equal(fileLain.isTrashed(), false);

  // Uji juga pemulihan dari file cadangan tersebut.
  const pulih = s.box.pulihkanDariFile(fileHariIni[0].id);
  assert.equal(s.panggilan.at(-1).fungsi, 'cadangan_pulihkan');
  assert.equal(s.panggilan.at(-1).isi.versi, 1);
  assert.ok(pulih);
});

test('file hari ini yang ada di Sampah tidak dipakai: dibuat file baru', () => {
  const s = muat({ tanggalWib: '2026-12-08', jawab: () => ({ versi: 1, tabel: {} }) });
  const folderCadangan = s.rootFolder.createFolder('Cadangan');
  const dibuang = folderCadangan.createFile({ nama: 'cadangan-2026-12-08.json', isi: 'lama' });
  dibuang.sampah = true;
  s.box.cadanganHarian();
  const baru = folderCadangan.anak.filter((f) => !f.sampah);
  assert.equal(baru.length, 1);
  assert.equal(JSON.parse(baru[0].isi).versi, 1);
  assert.equal(dibuang.isi, 'lama');
});

test('cadangan tidak disimpan bila folder Cadangan dibagikan', () => {
  const s = muat({ tanggalWib: '2026-12-08' });
  const folderCadangan = s.rootFolder.createFolder('Cadangan');
  folderCadangan.viewers.add('orang-lain@example.test');

  s.box.cadanganHarian();

  assert.equal(folderCadangan.anak.length, 0);
  assert.equal(s.panggilan.length, 0);
  assert.match(s.catatanError.join(' '), /tidak privat/);
});

test('pindah dari Spreadsheet membaca nilai tampilan semua sheet sesuai peta dan melewati baris tanpa id', () => {
  const bukuLama = {
    Users: [
      ['id', 'nama', 'email', 'role', 'aktif'],
      ['a-1', 'Budi Uji', 'budi@example.test', 'admin', 'true'],
      ['', 'Baris Kosong', 'kosong@example.test', 'anggota', 'false']
    ],
    Surat: [
      ['id', 'jenis', 'nomor_surat'],
      ['s-1', 'masuk', '001/UJI/2026']
    ],
    SuratFile: [['id', 'surat_id']],
    Disposisi: [['id', 'surat_id']],
    TindakLanjut: [['id', 'surat_id']],
    Komentar: [['id', 'surat_id']],
    Absensi: [['id', 'user_id']],
    SaldoCuti: [['id', 'user_id']],
    HariLibur: [['id', 'tanggal']],
    LogAktivitas: [['id', 'aksi']],
    Pengaturan: [['id', 'kunci', 'nilai'], ['p-1', 'max_upload_mb', '20']]
  };

  const s = muat({
    props: { SPREADSHEET_ID: 'ss-lama-123' },
    sheets: { 'ss-lama-123': bukuLama },
    jawab: (fn, isi) => {
      assert.equal(fn, 'cadangan_pulihkan');
      return {
        jumlah: Object.fromEntries(Object.entries(isi.tabel).map(([k, v]) => [k, v.length]))
      };
    }
  });

  const hasil = s.box.pindahkanDariSpreadsheet();
  assert.equal(s.ssMock.penulisanTerjadi, false);
  assert.equal(s.panggilan.length, 1);

  const terkirim = s.panggilan[0].isi;
  assert.equal(terkirim.versi, 1);
  assert.deepEqual(terkirim.tabel.anggota, [
    { id: 'a-1', nama: 'Budi Uji', email: 'budi@example.test', role: 'admin', aktif: 'true' }
  ]);
  assert.deepEqual(terkirim.tabel.surat, [
    { id: 's-1', jenis: 'masuk', nomor_surat: '001/UJI/2026' }
  ]);
  assert.equal(hasil.jumlah.anggota, 1);
  assert.match(s.catatanLog.join('\n'), /Tabel anggota \(Users\): 2 baris di sheet, 1 masuk ke database/);

  // Tolak jika SPREADSHEET_ID kosong atau ada sheet yang hilang.
  const tanpaId = muat({ props: {} });
  assert.throws(() => tanpaId.box.pindahkanDariSpreadsheet(), /SPREADSHEET_ID/);

  const sheetKurang = muat({
    props: { SPREADSHEET_ID: 'ss-kurang' },
    sheets: { 'ss-kurang': { Users: [['id']] } }
  });
  assert.throws(() => sheetKurang.box.pindahkanDariSpreadsheet(), /Sheet "Surat" tidak ditemukan/);
  assert.equal(sheetKurang.panggilan.length, 0);
});

test('pasangPemicu memasang empat pemicu tanpa berganda', () => {
  const s = muat();
  s.box.pasangPemicu();
  s.box.pasangPemicu();

  assert.equal(s.pemicu.length, 4);
  const perFungsi = Object.fromEntries(s.pemicu.map((p) => [p.getHandlerFunction(), p]));
  assert.deepEqual(
    { fungsi: perFungsi.rapikanTiapJam.getHandlerFunction(), tipe: perFungsi.rapikanTiapJam.tipe, nilai: perFungsi.rapikanTiapJam.nilai },
    { fungsi: 'rapikanTiapJam', tipe: 'jam', nilai: 1 }
  );
  assert.deepEqual(
    { fungsi: perFungsi.cadanganHarian.getHandlerFunction(), tipe: perFungsi.cadanganHarian.tipe, pukul: perFungsi.cadanganHarian.pukul, hari: perFungsi.cadanganHarian.hari },
    { fungsi: 'cadanganHarian', tipe: 'harian', pukul: 1, hari: 1 }
  );
});
