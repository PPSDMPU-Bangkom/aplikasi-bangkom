/**
 * Semua permintaan data lewat apiRequest(action, payload).
 * - Data dan aturan: fungsi database Supabase ('surat.list' -> rpc 'surat_list').
 * - File Drive (unggah, akses folder): Web App Apps Script.
 */
import { BERKAS_URL } from '../config.js';
import { supabase } from './supabase.js';

const AKSI_BERKAS = new Set(['surat.uploadFile', 'tindaklanjut.uploadFile', 'absensi.uploadBukti', 'wfh.uploadFoto', 'wfh.pdf', 'agenda.uploadFile', 'kegiatan.uploadFile', 'pustaka.uploadFile', 'drive.sinkronAkses']);
const KODE_DIKENAL = new Set(['UNAUTHORIZED', 'FORBIDDEN', 'VALIDATION', 'NOT_FOUND', 'CONFLICT']);
const PESAN_PUTUS = 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.';

// Ingatan data terakhir (hanya selama tab terbuka) supaya halaman yang pernah
// dibuka langsung tampil, lalu diperbarui di belakang.
const ingatan = new Map();
const AKSI_BACA = /\.(list|detail|me)$/;
let generasi = 0;

function lupakanSemua() {
  generasi += 1;
  ingatan.clear();
}

export function dataTerakhir(action, payload = {}) {
  return ingatan.get(action + JSON.stringify(payload));
}

// Id pengguna yang sedang login ('' bila tidak ada). Dipakai antrean unggah dan App.
let idPengguna = '';
supabase.auth.onAuthStateChange((_peristiwa, sesi) => {
  const id = sesi?.user?.id || '';
  if (id !== idPengguna) {
    idPengguna = id;
    lupakanSemua();
  }
});

export function getStoredSession() {
  return idPengguna;
}

export class ApiError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export function namaRpc(action) {
  return action.replace('.', '_').toLowerCase();
}

// Pesan mentah Postgres tidak pernah ditampilkan ke pengguna.
export function galatSupabase(error, status) {
  if (KODE_DIKENAL.has(error.hint)) return new ApiError(error.hint, error.message);
  if (status === 401 || ['42501', 'PGRST301', 'PGRST303'].includes(error.code)) {
    return new ApiError('UNAUTHORIZED', 'Sesi login berakhir. Silakan masuk lagi.');
  }
  if (!error.code) return new ApiError('SERVER', PESAN_PUTUS);
  return new ApiError('SERVER', 'Terjadi kesalahan pada server.');
}

/**
 * Header Content-Type sengaja text/plain agar browser tidak mengirim
 * preflight OPTIONS (yang tidak didukung Apps Script).
 */
export async function kirimKeBerkas(action, payload, token) {
  let response;
  try {
    response = await fetch(BERKAS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, session: token, payload })
    });
  } catch (err) {
    throw new ApiError('SERVER', PESAN_PUTUS);
  }

  let body;
  try {
    body = await response.json();
  } catch (err) {
    throw new ApiError(
      'SERVER',
      'Respons server tidak dapat dibaca. Pastikan Web App Apps Script sudah di-deploy dengan akses Anyone.'
    );
  }

  if (!body || body.ok !== true) {
    throw new ApiError(body?.error?.code || 'SERVER', body?.error?.message || 'Terjadi kesalahan pada server.');
  }
  return body.data;
}

async function kirim(action, payload) {
  if (AKSI_BERKAS.has(action)) {
    const { data } = await supabase.auth.getSession();
    return kirimKeBerkas(action, payload, data.session?.access_token || '');
  }
  const { data, error, status } = await supabase.rpc(namaRpc(action), payload);
  if (error) throw galatSupabase(error, status);
  return data;
}

export async function apiRequest(action, payload = {}) {
  const baca = AKSI_BACA.test(action);
  // Setiap perubahan data membuang ingatan, supaya yang sudah dihapus tidak muncul lagi.
  if (!baca) lupakanSemua();
  const generasiMulai = generasi;
  let data;

  try {
    data = await kirim(action, payload);
  } catch (err) {
    if (err.code === 'UNAUTHORIZED') {
      lupakanSemua();
      await supabase.auth.signOut({ scope: 'local' });
      // Satu tempat untuk semua layar: AuthContext mengembalikan pengguna ke login.
      window.dispatchEvent(new CustomEvent('bangkom:sesi-berakhir', { detail: err.message }));
    }
    throw err;
  } finally {
    // Bacaan yang berjalan selagi data diubah bisa berisi data lama.
    if (!baca) lupakanSemua();
  }

  if (baca && generasi === generasiMulai) {
    ingatan.set(action + JSON.stringify(payload), data);
  }
  return data;
}
