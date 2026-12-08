import React, { useEffect, useState } from 'react';

export default function BannerOffline() {
  const [offline, setOffline] = useState(!navigator.onLine);

  useEffect(() => {
    const periksa = () => setOffline(!navigator.onLine);
    window.addEventListener('online', periksa);
    window.addEventListener('offline', periksa);
    return () => {
      window.removeEventListener('online', periksa);
      window.removeEventListener('offline', periksa);
    };
  }, []);

  return offline && (
    <div className="banner-offline" role="status">Anda sedang offline. Data tidak bisa dimuat atau disimpan.</div>
  );
}
