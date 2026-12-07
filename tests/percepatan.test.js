// Tes percepatan: tulis banyak baris sekaligus, buka spreadsheet sekali, dan ingatan data frontend.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

test('dbInsertMany menulis sekali, menambah baris bila kurang, dan spreadsheet dibuka sekali', () => {
  const writes = [];
  let opens = 0;
  let maxRows = 3;
  const sheet = {
    getMaxColumns: () => 40,
    getLastRow: () => 2,
    getMaxRows: () => maxRows,
    insertRowsAfter: (_, n) => { maxRows += n; },
    getRange: (row, col, numRows) => {
      assert.ok(row + numRows - 1 <= maxRows, 'menulis di luar ukuran sheet');
      return { setNumberFormat() {}, setValues: (v) => writes.push(v) };
    }
  };
  const box = {
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => 'ss1' }) },
    SpreadsheetApp: { openById: () => { opens++; return { getSheetByName: () => sheet }; } },
    Utilities: { getUuid: () => 'u', formatDate: () => '2026-12-07T09:00:00+07:00' },
    CacheService: { getScriptCache: () => ({ remove() {} }) }
  };
  vm.createContext(box);
  vm.runInContext(fs.readFileSync(new URL('../backend/Db.js', import.meta.url), 'utf8'), box);

  box.dbInsertMany('Absensi', [{ user_id: 'a', keterangan: '=1+1' }, { user_id: 'b' }, { user_id: 'c' }], 'x');
  box.dbInsert('Absensi', { user_id: 'd' }, 'x');

  assert.equal(writes.length, 2);
  assert.equal(writes[0].length, 3);
  assert.ok(writes[0][0].includes("'=1+1"), 'formula tetap disanitasi');
  assert.equal(opens, 1);
});

test('Ingatan data frontend: dipakai ulang setelah dibaca, dibuang setiap ada perubahan', async () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v),
    removeItem: (k) => store.delete(k)
  };
  globalThis.fetch = async (_, opts) => ({
    json: async () => ({ ok: true, data: { aksi: JSON.parse(opts.body).action } })
  });
  const { apiRequest, dataTerakhir, setStoredSession } = await import('../frontend/src/api/client.js');

  await apiRequest('surat.list');
  assert.deepEqual(dataTerakhir('surat.list'), { aksi: 'surat.list' });

  await apiRequest('surat.delete', { id: '1' });
  assert.equal(dataTerakhir('surat.list'), undefined);

  // Bacaan yang dimulai sebelum perubahan tidak boleh disimpan.
  const lambat = apiRequest('surat.list');
  const ubah = apiRequest('komentar.create', {});
  await Promise.all([lambat, ubah]);
  assert.equal(dataTerakhir('surat.list'), undefined);

  await apiRequest('anggota.list');
  setStoredSession('');
  assert.equal(dataTerakhir('anggota.list'), undefined);
});
