// Kalender dan saringan halaman Agenda.
import test from 'node:test';
import assert from 'node:assert/strict';
import { geserBulan, kisiBulan, padaTanggal, saringAgenda, tautanSah } from '../frontend/src/features/agenda/agendaUtil.js';

test('kisi bulan mulai Senin dan geser bulan melewati tahun', () => {
  const des = kisiBulan('2026-12'); // 1 Desember 2026 = Selasa
  assert.deepEqual(des[0].slice(0, 2), ['', '2026-12-01']);
  assert.ok(des.every((m) => m.length === 7));
  assert.equal(des.flat().filter(Boolean).length, 31);
  assert.equal(kisiBulan('2027-02').flat().filter(Boolean).length, 28);
  assert.equal(geserBulan('2026-12', 1), '2027-01');
  assert.equal(geserBulan('2026-01', -1), '2025-12');
});

test('kegiatan beberapa hari muncul di tiap tanggalnya; saringan jenis dan kata; tautan hanya http', () => {
  const items = [{ judul: 'Diklat', jenis: 'Diklat', lokasi: 'Bogor', deskripsi: '', tanggal_mulai: '2026-12-01', tanggal_selesai: '2026-12-03' }];
  assert.equal(padaTanggal(items, '2026-12-02').length, 1);
  assert.equal(padaTanggal(items, '2026-12-04').length, 0);
  assert.equal(saringAgenda(items, { jenis: '', cari: 'bogor' }).length, 1);
  assert.equal(saringAgenda(items, { jenis: 'Rapat', cari: '' }).length, 0);
  assert.equal(tautanSah('https://meet.example.test/x'), true);
  assert.equal(tautanSah('javascript:alert(1)'), false);
});
