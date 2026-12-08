// Satu-satunya klien Supabase. Kunci "publishable" memang untuk dipakai di browser;
// akses dibatasi oleh fungsi database.
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from '../config.js';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false, // aplikasi memakai HashRouter
    storageKey: 'bangkom_sesi'
  }
});
