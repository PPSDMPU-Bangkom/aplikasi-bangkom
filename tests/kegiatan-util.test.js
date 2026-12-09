import test from 'node:test';
import assert from 'node:assert/strict';
import { saringKegiatan, tahunKegiatan } from '../frontend/src/features/kegiatan/kegiatanUtil.js';
import { saringArsip, susunArsip } from '../frontend/src/features/bankdokumen/arsipUtil.js';

const K = [
  { nama: 'Diklat KKNI', tempat: 'Jakarta', asal_peserta: 'UPT', jenis: 'Diklat', tanggal_mulai: '2026-11-18' },
  { nama: 'Bimtek Modul', tempat: 'Bali', asal_peserta: 'LSP', jenis: 'Bimtek', tanggal_mulai: '2025-05-02' }
];

test('kegiatan: saring tahun, jenis, dan kata; daftar tahun selalu memuat tahun ini', () => {
  assert.deepEqual(saringKegiatan(K, { tahun: '2026' }).map((k) => k.nama), ['Diklat KKNI']);
  assert.deepEqual(saringKegiatan(K, { jenis: 'Bimtek' }).map((k) => k.nama), ['Bimtek Modul']);
  assert.deepEqual(saringKegiatan(K, { cari: ' lsp ' }).map((k) => k.nama), ['Bimtek Modul']);
  assert.deepEqual(tahunKegiatan(K, '2027'), ['2027', '2026', '2025']);
});

const A = [
  { nama: 'a.pdf', induk: '1/UJI - Undangan', sub: '', tahun: 2026, sumber: 'Kegiatan' },
  { nama: 'b.pdf', induk: '2/UJI', sub: '', tahun: 2026, sumber: 'Surat Masuk' },
  { nama: 'c.pdf', induk: 'Diklat', sub: 'Daftar Hadir', tahun: 2025, sumber: 'Kegiatan' }
];

test('arsip: disusun tahun terbaru dulu lalu sumber menurut urutan tetap; disaring menurut kata', () => {
  assert.deepEqual(susunArsip(A).map((t) => [t.tahun, t.sumber.map((s) => s.nama)]), [[2026, ['Surat Masuk', 'Kegiatan']], [2025, ['Kegiatan']]]);
  assert.deepEqual(saringArsip(A, { cari: 'hadir' }).map((i) => i.nama), ['c.pdf']);
  assert.deepEqual(saringArsip(A, { tahun: '2026', sumber: 'Kegiatan' }).map((i) => i.nama), ['a.pdf']);
});
