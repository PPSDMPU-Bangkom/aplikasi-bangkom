// Database tes: PGlite (Postgres di dalam Node) + semua migrasi.
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const SUPABASE = new URL('../../supabase/', import.meta.url);

export class GalatSql extends Error {
  constructor(e) {
    super(e.message);
    this.kode = e.hint || e.code;
    this.pesan = e.message;
  }
}

export async function bukaDb() {
  const db = new PGlite();
  await db.exec(fs.readFileSync(new URL('tests/stub-auth.sql', SUPABASE), 'utf8'));
  const migrasi = new URL('migrations/', SUPABASE);
  for (const nama of fs.readdirSync(migrasi).filter((f) => f.endsWith('.sql')).sort()) {
    await db.exec(fs.readFileSync(new URL(nama, migrasi), 'utf8'));
  }
  await db.exec("set timezone to 'Asia/Jakarta'");
  return db;
}

// Panggil fungsi API seperti PostgREST: peran + klaim JWT berlaku selama satu transaksi.
export async function panggil(db, fungsi, payload = {}, { email, sesi = 'sesi-uji', provider = 'google', peran = 'authenticated', meta = {} } = {}) {
  let klaim = '';
  if (peran === 'service_role') klaim = JSON.stringify({ role: peran });
  else if (peran !== 'anon') {
    klaim = JSON.stringify({ sub: `uid-${email}`, email, role: peran, session_id: sesi, app_metadata: { provider }, user_metadata: meta });
  }
  try {
    return await db.transaction(async (tx) => {
      await tx.query("select set_config('request.jwt.claims', $1, true)", [klaim]);
      await tx.exec(`set local role ${peran}`);
      const { rows } = await tx.query(`select public.${fungsi}($1::jsonb) as hasil`, [JSON.stringify(payload)]);
      return rows[0].hasil;
    });
  } catch (e) {
    throw new GalatSql(e);
  }
}

export async function isi(db, data) {
  try {
    await db.query('select bk.impor($1::jsonb)', [JSON.stringify(data)]);
  } catch (e) {
    throw new GalatSql(e);
  }
}

// Mengunci jam yang dilihat bk.sekarang(); null = jam asli.
export async function aturWaktu(db, iso) {
  await db.query("select set_config('bk.sekarang_uji', $1, false)", [iso ?? '']);
}

// Mendaftarkan sesi langsung (tanpa auth_login, jadi tanpa menulis log).
export async function bukaSesi(db, email, sesi = 'sesi-uji', dibuat = null) {
  await db.query(`insert into bk.sesi_login (session_id, anggota_id, dibuat)
    select $1, id, coalesce($3::timestamptz, bk.sekarang()) from bk.anggota where lower(email) = lower($2) and not deleted
    on conflict (session_id) do update set anggota_id = excluded.anggota_id, dibuat = excluded.dibuat`, [sesi, email, dibuat]);
}
