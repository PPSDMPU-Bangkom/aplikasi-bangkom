import test from 'node:test';
import assert from 'node:assert/strict';
import { ukuranBaru } from '../frontend/src/lib/gambar.js';

test('foto besar dikecilkan dengan perbandingan tetap, foto kecil tidak diperbesar', () => {
  assert.deepEqual(ukuranBaru(4000, 2000), [1280, 640]);
  assert.deepEqual(ukuranBaru(1080, 2400), [576, 1280]);
  assert.deepEqual(ukuranBaru(800, 600), [800, 600]);
  assert.deepEqual(ukuranBaru(1, 5000), [1, 1280]);
});
