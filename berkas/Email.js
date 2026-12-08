// Mengirim antrean email dari database lewat akun bangkom.
// Script Property opsional APP_URL: alamat aplikasi, dipakai untuk tautan di isi email.

// Kuota harian terbatas (Gmail biasa 100); sisakan beberapa untuk pengingat pagi.
var KUOTA_CADANGAN = 5;

function kirimEmailTertunda() {
  kirimAntrean(KUOTA_CADANGAN);
}

function pengingatPagi() {
  rpcServer('email_pengingat', {});
  kirimAntrean(0);
}

function kirimAntrean(cadangan) {
  var batas = MailApp.getRemainingDailyQuota() - cadangan;
  if (batas < 1) {
    return;
  }
  // Database langsung menandai yang diambil, jadi tidak ada yang terkirim dua kali.
  var penerima = rpcServer('email_ambil', { batas: batas }).penerima;
  if (!penerima.length) {
    return;
  }

  var hasil = { terkirim: [], gagal: [] };
  penerima.forEach(function (p) {
    var status = 'terkirim';
    try {
      MailApp.sendEmail(susunEmail(p));
    } catch (e) {
      status = 'gagal';
      console.error('Email gagal dikirim: ' + e.message);
    }
    p.items.forEach(function (i) { hasil[status].push(i.id); });
  });
  rpcServer('email_lapor', hasil);
}

// Teks biasa: isi dari pengguna tidak perlu di-escape.
function susunEmail(p) {
  var app = String(getProp('APP_URL') || '').replace(/\/+$/, '');
  var satuBaris = function (t) { return String(t).replace(/\s+/g, ' '); };
  var butir = p.items.map(function (i) {
    var baris = [satuBaris(i.judul), satuBaris(i.pesan)];
    if (app) {
      baris.push(app + '/#' + i.tautan);
    }
    return baris.filter(Boolean).join('\n');
  });

  return {
    to: p.email,
    name: 'Aplikasi Bangkom',
    subject: p.items.length === 1 ? satuBaris(p.items[0].judul) : 'Bangkom: ' + p.items.length + ' pemberitahuan',
    body: 'Halo ' + p.nama + ',\n\n' + butir.join('\n\n') +
      '\n\nAnda bisa mengatur jenis email di menu Profil.'
  };
}
