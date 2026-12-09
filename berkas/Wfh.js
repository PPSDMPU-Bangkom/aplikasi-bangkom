// Laporan harian kinerja WFH: unggah foto absensi dan pembuatan PDF.
// Isi laporan ada di database (wfh_pdfdata); foto diambil dari Drive.

var NAMA_HARI_WFH = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', "Jum'at", 'Sabtu'];
var NAMA_BULAN_WFH = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus',
  'September', 'Oktober', 'November', 'Desember'];

// Foto absensi disimpan seperti bukti absensi (folder pemilik, dibuka pemilik dan admin saja).
function unggahFotoWfh(payload, token) {
  var sasaran = { absensi_id: payload.absensi_id, slot: payload.slot };
  var izin = rpcPengguna(token, 'wfh_izinunggah', sasaran);
  var file = uploadAbsensiBuktiToDrive(
    izin.pemilik_nama, izin.tahun, payload.nama, payload.content_base64,
    [izin.pemilik_email].concat(izin.admin_emails), izin.max_upload_mb);
  var hasil = catatBerkas(izin, sasaran, file, 'wfh_catatfile');
  hasil.warning = file.warning;
  return hasil;
}

// Mengembalikan PDF (base64) untuk satu tanggal atau satu bulan; satu halaman per tanggal.
function buatPdfWfh(payload, token) {
  var d = rpcPengguna(token, 'wfh_pdfdata', { user_id: payload.user_id, bulan: payload.bulan, tanggal: payload.tanggal });
  var html = htmlLaporanWfh(d, fotoDataUri);
  var pdf = HtmlService.createHtmlOutput(html).getBlob().getAs('application/pdf');
  var periode = payload.tanggal || payload.bulan;
  return {
    nama: 'Laporan WFH ' + sanitizeDriveName(d.pegawai.nama, 'pegawai') + ' ' + periode + '.pdf',
    content_base64: Utilities.base64Encode(pdf.getBytes())
  };
}

// Foto jadi data URI supaya ikut tertanam di PDF. Foto yang hilang tidak menggagalkan laporan.
function fotoDataUri(idFile) {
  if (!idFile) return '';
  try {
    var blob = DriveApp.getFileById(idFile).getBlob();
    return 'data:' + blob.getContentType() + ';base64,' + Utilities.base64Encode(blob.getBytes());
  } catch (e) {
    console.error('Foto laporan WFH tidak terbaca (' + idFile + '): ' + e.message);
    return '';
  }
}

function htmlAman(teks) {
  return String(teks == null ? '' : teks).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// "2026-11-06" -> "Jum'at, 06 November 2026"
function tanggalPanjang(ymd) {
  var p = String(ymd).split('-');
  var hari = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).getUTCDay();
  return NAMA_HARI_WFH[hari] + ', ' + p[2] + ' ' + NAMA_BULAN_WFH[+p[1] - 1] + ' ' + p[0];
}

// Fungsi murni (tanpa Drive) supaya bisa diuji: `ambilFoto(idFile)` mengembalikan data URI atau ''.
function htmlLaporanWfh(d, ambilFoto) {
  var gaya = 'body{font-family:Arial,sans-serif;font-size:11pt}'
    + 'table{border-collapse:collapse;width:100%}'
    + '.judul{text-align:center;font-weight:bold;font-size:13pt;margin:0}'
    + '.isi td,.isi th{border:1px solid #000;padding:6px;vertical-align:top;text-align:left}'
    + '.ttd td{width:50%;text-align:center;vertical-align:top}'
    + '.foto td{width:50%;text-align:center;vertical-align:top}';
  var halaman = d.items.map(function (it, i) {
    var pf = d.pegawai;
    var fotoSel = function (idFile, judul) {
      var uri = ambilFoto(idFile);
      return '<td><b>' + judul + '</b><br/>'
        + (uri ? '<img src="' + uri + '" width="260"/>' : '<i>(foto belum diunggah)</i>') + '</td>';
    };
    return '<div' + (i < d.items.length - 1 ? ' style="page-break-after:always"' : '') + '>'
      + '<p class="judul">LAPORAN HARIAN KINERJA</p><p class="judul">PEGAWAI WORK FROM ANYWHERE (WFA)</p><br/>'
      + '<table><tr><td width="55%">Nama : ' + htmlAman(pf.nama) + '</td><td>Bagian : ' + htmlAman(pf.bagian) + '</td></tr>'
      + '<tr><td>NIP : ' + htmlAman(pf.nip) + '</td><td>Subbagian : ' + htmlAman(pf.subbagian) + '</td></tr>'
      + '<tr><td>Status : ' + htmlAman(pf.status) + '</td><td></td></tr>'
      + '<tr><td>Pangkat/Gol : ' + htmlAman(pf.pangkat_gol) + '</td><td></td></tr>'
      + '<tr><td>Jabatan : ' + htmlAman(pf.jabatan) + '</td><td></td></tr></table><br/>'
      + '<table class="isi"><tr><th width="6%">No</th><th width="18%">Hari/Tanggal</th><th>Uraian Kegiatan</th>'
      + '<th>Hasil Pekerjaan</th><th width="16%">Keterangan</th></tr>'
      + '<tr><td>1</td><td>' + htmlAman(tanggalPanjang(it.tanggal)) + '</td><td>' + htmlAman(it.uraian) + '</td><td>'
      + htmlAman(it.hasil) + '</td><td>' + htmlAman(it.keterangan) + '</td></tr></table><br/><br/>'
      + '<table class="ttd"><tr><td>' + htmlAman(d.kiri.jabatan) + '<br/><br/><br/><br/><br/><b>' + htmlAman(d.kiri.nama)
      + '</b><br/>NIP. ' + htmlAman(d.kiri.nip) + '</td><td>Pegawai<br/><br/><br/><br/><br/><b>' + htmlAman(pf.nama)
      + '</b><br/>NIP. ' + htmlAman(pf.nip) + '</td></tr></table><br/>'
      + '<p class="judul" style="font-size:11pt">DOKUMENTASI</p><br/>'
      + '<table class="foto"><tr>' + fotoSel(it.foto_pagi, 'Absensi Pagi') + fotoSel(it.foto_sore, 'Absensi Sore')
      + '</tr></table></div>';
  }).join('');
  return '<html><head><meta charset="utf-8"><style>' + gaya + '</style></head><body>' + halaman + '</body></html>';
}
