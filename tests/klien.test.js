// Tes frontend/src/api/client.js dengan fetch tiruan (supabase-js memakai fetch global).
import test from 'node:test';
import assert from 'node:assert/strict';

const simpanan = new Map();
globalThis.localStorage = {
  getItem: (k) => simpanan.get(k) ?? null,
  setItem: (k, v) => simpanan.set(k, v),
  removeItem: (k) => simpanan.delete(k)
};
globalThis.window = new EventTarget();

let jawaban;
let terakhir;
const jawab = (status, isi) => { jawaban = { status, isi }; };
jawab(200, [{ id: 's1' }]);
globalThis.fetch = async (url, opts = {}) => {
  terakhir = { url: String(url), body: opts.body };
  return new Response(JSON.stringify(jawaban.isi), {
    status: jawaban.status,
    headers: { 'content-type': 'application/json' }
  });
};

const { apiRequest, dataTerakhir, namaRpc, galatSupabase, kirimKeBerkas } = await import('../frontend/src/api/client.js');
const { BERKAS_URL } = await import('../frontend/src/config.js');

test('nama aksi menjadi nama fungsi database', () => {
  assert.equal(namaRpc('surat.list'), 'surat_list');
  assert.equal(namaRpc('anggota.toggleActive'), 'anggota_toggleactive');
  assert.equal(namaRpc('pengaturan.updateAbsensi'), 'pengaturan_updateabsensi');
});

test('galat database diterjemahkan tanpa membocorkan pesan mentah', () => {
  const a = galatSupabase({ code: 'P0001', hint: 'FORBIDDEN', message: 'Hanya admin.' }, 400);
  assert.deepEqual([a.code, a.message], ['FORBIDDEN', 'Hanya admin.']);
  assert.equal(galatSupabase({ code: '42501', message: 'permission denied for function x' }, 401).code, 'UNAUTHORIZED');
  const c = galatSupabase({ code: '23505', message: 'duplicate key value' }, 409);
  assert.deepEqual([c.code, c.message], ['SERVER', 'Terjadi kesalahan pada server.']);
  assert.equal(galatSupabase({ code: '', message: 'TypeError: fetch failed' }, 0).message,
    'Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.');
});

test('aksi baca lewat RPC dan diingat; perubahan membuang ingatan', async () => {
  jawab(200, [{ id: 's1' }]);
  const data = await apiRequest('surat.list', {});
  assert.ok(terakhir.url.endsWith('/rest/v1/rpc/surat_list'), terakhir.url);
  assert.equal(terakhir.body, '{}');
  assert.deepEqual(dataTerakhir('surat.list', {}), data);

  await apiRequest('surat.delete', { id: 's1' });
  assert.equal(dataTerakhir('surat.list'), undefined);

  // Bacaan yang dimulai sebelum perubahan tidak boleh disimpan.
  const lambat = apiRequest('surat.list');
  const ubah = apiRequest('komentar.create', {});
  await Promise.all([lambat, ubah]);
  assert.equal(dataTerakhir('surat.list'), undefined);
});

test('aksi file dikirim ke Apps Script membawa token', async () => {
  jawab(200, { ok: true, data: { id: 'f1' } });
  assert.deepEqual(await kirimKeBerkas('surat.uploadFile', { surat_id: 's1' }, 'token-uji'), { id: 'f1' });
  assert.equal(terakhir.url, BERKAS_URL);
  assert.deepEqual(JSON.parse(terakhir.body), { action: 'surat.uploadFile', session: 'token-uji', payload: { surat_id: 's1' } });
  jawab(200, { ok: false, error: { code: 'FORBIDDEN', message: 'Tidak boleh.' } });
  await assert.rejects(kirimKeBerkas('surat.uploadFile', {}, 'token-uji'), (e) => e.code === 'FORBIDDEN');
});

test('aksi unggah lewat apiRequest tidak dikirim ke database', async () => {
  jawab(200, { ok: true, data: {} });
  await apiRequest('absensi.uploadBukti', { absensi_ids: ['x'] });
  assert.equal(terakhir.url, BERKAS_URL);
});

test('UNAUTHORIZED memicu bangkom:sesi-berakhir', async () => {
  const pesan = 'Sesi login berakhir. Silakan masuk lagi.';
  jawab(400, { code: 'P0001', details: null, hint: 'UNAUTHORIZED', message: pesan });
  let detail = null;
  window.addEventListener('bangkom:sesi-berakhir', (e) => { detail = e.detail; }, { once: true });
  await assert.rejects(apiRequest('auth.me'), (e) => e.code === 'UNAUTHORIZED');
  assert.equal(detail, pesan);
});
