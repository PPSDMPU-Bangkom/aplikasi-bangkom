/**
 * Utilitas format tanggal Indonesia (WIB), file, dan validasi ringan.
 */

export const ALLOWED_EXTENSIONS = [
  'pdf', 'jpg', 'jpeg', 'png', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx'
];

export const FILE_INPUT_ACCEPT =
  '.pdf,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx,.ppt,.pptx';

export function formatTanggalJam(isoString) {
  if (!isoString) {
    return '-';
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta'
  }).format(date);
}

export function formatTanggal(ymdOrIso) {
  if (!ymdOrIso) {
    return '-';
  }
  const str = String(ymdOrIso).trim();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(str)
    ? new Date(`${str}T00:00:00+07:00`)
    : new Date(str);
  if (Number.isNaN(date.getTime())) {
    return str;
  }
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jakarta'
  }).format(date);
}

export function todayWibYmd() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
}

export function formatUkuranFile(bytes) {
  const num = Number(bytes) || 0;
  if (num < 1024) {
    return `${num} B`;
  }
  if (num < 1024 * 1024) {
    return `${(num / 1024).toFixed(1).replace('.', ',')} KB`;
  }
  return `${(num / (1024 * 1024)).toFixed(2).replace('.', ',')} MB`;
}

export function validateClientFile(file, maxMb = 20) {
  if (!file) {
    return 'File tidak valid.';
  }
  const dotIdx = file.name.lastIndexOf('.');
  const ext = dotIdx === -1 ? '' : file.name.slice(dotIdx + 1).toLowerCase();
  if (!ALLOWED_EXTENSIONS.includes(ext)) {
    return `File "${file.name}" tidak didukung. Gunakan PDF, JPG, PNG, Word, Excel, atau PowerPoint.`;
  }
  if (file.size === 0) {
    return `File "${file.name}" kosong dan tidak dapat diunggah.`;
  }
  const maxBytes = maxMb * 1024 * 1024;
  if (file.size > maxBytes) {
    return `Ukuran "${file.name}" melebihi batas maksimal ${maxMb} MB.`;
  }
  return '';
}

export function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx === -1 ? result : result.slice(commaIdx + 1));
    };
    reader.onerror = () => reject(new Error(`Gagal membaca file "${file.name}".`));
    reader.readAsDataURL(file);
  });
}

export function isPreviewableMime(mime) {
  const m = String(mime || '').toLowerCase();
  // Penampil Drive juga bisa menampilkan Word, Excel, dan PowerPoint.
  return m === 'application/pdf' || m.startsWith('image/') || /msword|ms-excel|ms-powerpoint|officedocument/.test(m);
}

export function getDrivePreviewUrl(fileId) {
  return `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/preview`;
}

export function getDriveViewUrl(fileId) {
  return `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/view`;
}

export function getDriveDownloadUrl(fileId) {
  return `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`;
}

export function getInitials(name) {
  if (!name) {
    return '?';
  }
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

// Menyimpan file dari data base64 (misalnya PDF buatan Apps Script) ke komputer pengguna.
export function unduhBase64(nama, base64, mime = 'application/pdf') {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
  const tautan = document.createElement('a');
  tautan.href = url;
  tautan.download = nama;
  document.body.appendChild(tautan);
  tautan.click();
  document.body.removeChild(tautan);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
