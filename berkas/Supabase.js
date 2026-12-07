// Panggilan ke fungsi database lewat REST Supabase.

var KODE_DIKENAL = ['UNAUTHORIZED', 'FORBIDDEN', 'VALIDATION', 'NOT_FOUND', 'CONFLICT'];
var PESAN_PUTUS = 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.';

// Atas nama pengguna: database sendiri yang memeriksa siapa dia dan boleh atau tidak.
function rpcPengguna(token, fungsi, payload) {
  return panggilRpc(fungsi, payload, {
    apikey: getProp('SUPABASE_PUBLISHABLE_KEY'),
    Authorization: 'Bearer ' + token
  }, true);
}

// Atas nama server (kunci rahasia). Kunci ini tidak pernah keluar dari Apps Script.
function rpcServer(fungsi, payload) {
  return panggilRpc(fungsi, payload, { apikey: getProp('SUPABASE_SECRET_KEY') }, false);
}

function panggilRpc(fungsi, payload, headers, olehPengguna) {
  var status;
  var body = null;
  try {
    var res = UrlFetchApp.fetch(getProp('SUPABASE_URL') + '/rest/v1/rpc/' + fungsi, {
      method: 'post',
      contentType: 'application/json',
      headers: headers,
      payload: JSON.stringify(payload || {}),
      muteHttpExceptions: true
    });
    status = res.getResponseCode();
    body = JSON.parse(res.getContentText());
  } catch (e) {
    if (!status) {
      throw createAppError('SERVER', PESAN_PUTUS);
    }
  }
  if (status >= 200 && status < 300) {
    return body;
  }

  var galat = body || {};
  if (KODE_DIKENAL.indexOf(galat.hint) !== -1) {
    throw createAppError(galat.hint, galat.message);
  }
  // Hanya token pengguna yang boleh berujung "silakan masuk lagi"; kunci server salah = salah pasang.
  if (olehPengguna && (status === 401 || ['42501', 'PGRST301', 'PGRST303'].indexOf(galat.code) !== -1)) {
    throw createAppError('UNAUTHORIZED', 'Sesi login berakhir. Silakan masuk lagi.');
  }
  console.error('Supabase ' + fungsi + ' gagal: ' + status + ' ' + (galat.code || '') + ' ' + (galat.message || ''));
  throw createAppError('SERVER', 'Terjadi kesalahan pada server.');
}
