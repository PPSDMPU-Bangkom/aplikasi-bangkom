// Supabase menolak DELETE/UPDATE tanpa WHERE untuk panggilan lewat API; PGlite tidak. Jadi diperiksa dari kodenya.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bukaDb } from '../bantu/pg.js';

test('tidak ada fungsi yang menghapus atau mengubah tabel tanpa WHERE', async () => {
  const db = await bukaDb();
  const { rows } = await db.query(`select n.nspname || '.' || p.proname as nama, p.prosrc as isi
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('bk', 'public')`);
  const salah = [];
  for (const { nama, isi } of rows) {
    const kode = isi.replace(/--.*$/gm, '');
    // Satu perintah berakhir di ";" atau, untuk perintah di dalam format(), di tanda kutip.
    const perintah = [
      ...(kode.match(/\bdelete\s+from\s+[\w.%]+[^;']*/gi) || []),
      ...(kode.match(/\bupdate\s+bk\.[\w%]+[^;]*/gi) || [])
    ];
    for (const p of perintah) if (!/\bwhere\b/i.test(p)) salah.push(`${nama}: ${p.trim()}`);
  }
  assert.deepEqual(salah, []);
});
