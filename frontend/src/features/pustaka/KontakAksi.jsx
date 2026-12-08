import React from 'react';
import { Mail, MessageCircle, Phone } from 'lucide-react';
import { nomorWa } from './modul.js';

// Tombol cepat telepon, WhatsApp, dan email.
export default function KontakAksi({ kontak, denganTeks = false }) {
  const { hp, email } = kontak.data;
  const tombol = [
    hp && ['Telepon', Phone, `tel:${hp.replace(/[^\d+]/g, '')}`],
    hp && ['WhatsApp', MessageCircle, `https://wa.me/${nomorWa(hp)}`],
    email && ['Email', Mail, `mailto:${email}`]
  ].filter(Boolean);

  return (
    <div className="pustaka-aksi">
      {tombol.map(([label, Ikon, href]) => (
        <a key={label} href={href} className="btn btn-secondary btn-sm pustaka-tombol"
          {...(href.startsWith('https') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
          aria-label={denganTeks ? undefined : `${label} ${kontak.judul}`} title={denganTeks ? undefined : label}>
          <Ikon size={15} aria-hidden="true" />
          {denganTeks && label}
        </a>
      ))}
    </div>
  );
}
