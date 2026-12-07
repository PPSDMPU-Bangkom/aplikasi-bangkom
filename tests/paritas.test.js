// Uji pembanding: untuk data yang sama, database baru harus menjawab persis seperti backend lama.
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { bukaDb, isi, aturWaktu, panggil, bukaSesi } from './bantu/pg.js';
import { muatBackendLama } from './bantu/backendLama.js';
import { SEED_LAMA, HARI_INI, SEKARANG, KASUS_BACA, KASUS_TOLAK, keSeedBaru } from './bantu/seed.js';

const namaRpc = (action) => action.replace('.', '_').toLowerCase();

let db;
before(async () => { db = await bukaDb(); });

async function siapkan(action, payload, pelaku) {
  await aturWaktu(db, SEKARANG);
  await isi(db, keSeedBaru(SEED_LAMA));
  await bukaSesi(db, pelaku.email);
  return muatBackendLama(SEED_LAMA, { hariIni: HARI_INI, sekarang: SEKARANG }).jalankan(action, payload, pelaku.id);
}

for (const [action, payload, pelaku] of KASUS_BACA) {
  test(`sama: ${action} ${JSON.stringify(payload)} oleh ${pelaku.nama}`, async () => {
    const lama = await siapkan(action, payload, pelaku);
    assert.equal(lama.ok, true, lama.message);
    assert.deepEqual(await panggil(db, namaRpc(action), payload, { email: pelaku.email }), lama.data);
  });
}

for (const [action, payload, pelaku] of KASUS_TOLAK) {
  test(`sama-sama menolak: ${action} ${JSON.stringify(payload)} oleh ${pelaku.nama}`, async () => {
    const lama = await siapkan(action, payload, pelaku);
    assert.equal(lama.ok, false, 'backend lama seharusnya menolak');
    await assert.rejects(panggil(db, namaRpc(action), payload, { email: pelaku.email }), (e) => {
      assert.deepEqual([e.kode, e.pesan], [lama.code, lama.message]);
      return true;
    });
  });
}

test('setiap aksi lama punya fungsi database', { todo: 'lengkap setelah Task 11' }, async () => {
  const KE_APPS_SCRIPT = ['surat.uploadFile', 'tindaklanjut.uploadFile', 'absensi.uploadBukti'];
  for (const action of Object.keys(muatBackendLama(SEED_LAMA).routes).filter((a) => !KE_APPS_SCRIPT.includes(a))) {
    const { rows } = await db.query(
      "select count(*)::int n from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = $1",
      [namaRpc(action)]
    );
    assert.equal(rows[0].n, 1, action);
  }
});
