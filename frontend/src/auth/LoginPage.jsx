import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { GOOGLE_CLIENT_ID } from '../config.js';
import { useAuth } from './AuthContext.jsx';

export default function LoginPage() {
  const { loginWithGoogle, authError, setAuthError } = useAuth();
  const buttonRef = useRef(null);
  const [submitting, setSubmitting] = useState(false);
  const [gisReady, setGisReady] = useState(false);

  const clientIdMissing =
    !GOOGLE_CLIENT_ID || GOOGLE_CLIENT_ID.includes('ISI_GOOGLE_OAUTH_CLIENT_ID');

  useEffect(() => {
    if (clientIdMissing) {
      return;
    }

    let timerId = null;
    let batal = false;

    async function initGoogleButton() {
      if (!window.google?.accounts?.id || !buttonRef.current) {
        timerId = window.setTimeout(initGoogleButton, 200);
        return;
      }

      // Nonce: Google menerima sidik (SHA-256), Supabase menerima aslinya.
      const nonce = crypto.randomUUID();
      const sidik = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(nonce));
      if (batal) {
        return;
      }

      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        nonce: Array.from(new Uint8Array(sidik), (b) => b.toString(16).padStart(2, '0')).join(''),
        callback: async (response) => {
          if (!response?.credential) {
            setAuthError('Login Google dibatalkan atau tidak mengembalikan token.');
            return;
          }
          setSubmitting(true);
          try {
            await loginWithGoogle(response.credential, nonce);
          } catch (err) {
            setAuthError(err.message || 'Gagal masuk. Silakan coba lagi.');
          } finally {
            setSubmitting(false);
          }
        }
      });

      buttonRef.current.innerHTML = '';
      window.google.accounts.id.renderButton(buttonRef.current, {
        // Tombol Google ikut tema supaya tidak jadi kotak putih di mode gelap.
        theme: document.documentElement.dataset.theme === 'dark' ? 'filled_black' : 'outline',
        size: 'large',
        text: 'signin_with',
        shape: 'rectangular',
        locale: 'id',
        // Lebar tetap membuat tombol keluar layar di HP.
        width: Math.min(354, buttonRef.current.clientWidth || 354)
      });
      setGisReady(true);
    }

    initGoogleButton();

    return () => {
      batal = true;
      if (timerId) {
        window.clearTimeout(timerId);
      }
    };
  }, [clientIdMissing, loginWithGoogle, setAuthError]);

  return (
    <main className="login-page">
      <section className="login-box" aria-labelledby="login-heading">
        <div className="login-header">
          <img src="./ikon/logo-pusbang.png" alt="Logo Pusbang Udara" className="login-logo" width="64" height="64" />
          <h1 id="login-heading" className="login-title">
            Aplikasi Bangkom
          </h1>
          <p className="login-subtitle">
            Masuk memakai akun Google yang sudah didaftarkan admin.
          </p>
        </div>

        {clientIdMissing && (
          <div className="alert alert-warning" role="alert">
            <div className="alert-content">
              <AlertCircle size={16} aria-hidden="true" />
              <span>
                GOOGLE_CLIENT_ID belum diisi di <code>frontend/src/config.js</code>.
                Ikuti langkah di <code>SETUP.md</code>.
              </span>
            </div>
          </div>
        )}

        {authError && (
          <div className="alert alert-error" role="alert">
            <div className="alert-content">
              <AlertCircle size={16} aria-hidden="true" />
              <span>{authError}</span>
            </div>
          </div>
        )}

        <div>
          <div className="google-btn-wrap" ref={buttonRef} />
          {!clientIdMissing && !gisReady && (
            <p className="form-hint">Memuat tombol masuk Google...</p>
          )}
          {submitting && (
            <p className="form-hint">Memverifikasi akun Anda...</p>
          )}
        </div>

        <p className="login-note">
          Akses terbatas untuk anggota terdaftar Unit Bangkom. Jika akun Anda belum
          terdaftar, hubungi admin Bangkom.
        </p>
      </section>
    </main>
  );
}
