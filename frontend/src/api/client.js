import { API_URL } from '../config.js';

const SESSION_STORAGE_KEY = 'bangkom_session_token';

export function getStoredSession() {
  return localStorage.getItem(SESSION_STORAGE_KEY) || '';
}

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

export function setStoredSession(token) {
  lupakanSemua();
  if (token) {
    localStorage.setItem(SESSION_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  }
}

export class ApiError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

/**
 * Mengirim permintaan ke satu endpoint Web App Apps Script.
 * Header Content-Type sengaja memakai text/plain agar browser tidak mengirim
 * preflight OPTIONS (yang tidak didukung Apps Script).
 */
export async function apiRequest(action, payload = {}, options = {}) {
  if (!API_URL || API_URL.includes('ISI_URL_WEB_APP')) {
    throw new ApiError(
      'SERVER',
      'URL backend belum diisi di frontend/src/config.js. Ikuti panduan di SETUP.md.'
    );
  }

  const session = options.skipSession ? '' : getStoredSession();
  const baca = AKSI_BACA.test(action);
  // Setiap perubahan data membuang ingatan, supaya yang sudah dihapus tidak muncul lagi.
  if (!baca) lupakanSemua();
  const generasiMulai = generasi;
  let response;

  try {
    response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8'
      },
      body: JSON.stringify({
        action,
        session,
        payload
      })
    });
  } catch (err) {
    if (!baca) lupakanSemua();
    throw new ApiError(
      'SERVER',
      'Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.'
    );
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

  // Bacaan yang berjalan selagi data diubah bisa berisi data lama.
  if (!baca) lupakanSemua();

  if (!body || body.ok !== true) {
    const code = body?.error?.code || 'SERVER';
    const message = body?.error?.message || 'Terjadi kesalahan pada server.';
    if (code === 'UNAUTHORIZED' && !options.skipSession) {
      setStoredSession('');
      // Satu tempat untuk semua layar: AuthContext mengembalikan pengguna ke login.
      window.dispatchEvent(new CustomEvent('bangkom:sesi-berakhir', { detail: message }));
    }
    throw new ApiError(code, message);
  }

  if (baca && generasi === generasiMulai) {
    ingatan.set(action + JSON.stringify(payload), body.data);
  }
  return body.data;
}
