import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, ApiError } from '../api/client.js';
import { supabase } from '../api/supabase.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);
  const [authError, setAuthError] = useState('');

  const checkSession = useCallback(async () => {
    const { data: tersimpan } = await supabase.auth.getSession();
    if (!tersimpan.session) {
      setUser(null);
      setChecking(false);
      return;
    }

    setChecking(true);
    try {
      const data = await apiRequest('auth.me');
      setUser(data.user);
      setAuthError('');
    } catch (err) {
      setUser(null);
      setAuthError(err.message);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    checkSession();
  }, [checkSession]);

  useEffect(() => {
    function handleSessionEnd(event) {
      setUser(null);
      setAuthError(event.detail);
    }
    window.addEventListener('bangkom:sesi-berakhir', handleSessionEnd);
    return () => window.removeEventListener('bangkom:sesi-berakhir', handleSessionEnd);
  }, []);

  // Token Google ditukar jadi sesi Supabase, lalu database memeriksa keanggotaan.
  const loginWithGoogle = useCallback(async (credential, nonce) => {
    setAuthError('');
    const { error } = await supabase.auth.signInWithIdToken({ provider: 'google', token: credential, nonce });
    if (error) {
      throw new ApiError('UNAUTHORIZED', error.message);
    }
    try {
      const data = await apiRequest('auth.login');
      setUser(data.user);
      return data.user;
    } catch (err) {
      await supabase.auth.signOut({ scope: 'local' });
      throw err;
    }
  }, []);

  const logout = useCallback(() => {
    // Hanya perangkat ini yang keluar.
    supabase.auth.signOut({ scope: 'local' });
    setUser(null);
    setAuthError('');
    if (window.google?.accounts?.id) {
      window.google.accounts.id.disableAutoSelect();
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        checking,
        authError,
        setAuthError,
        loginWithGoogle,
        logout,
        perbaruiUser: setUser,
        refreshUser: checkSession
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth harus dipakai di dalam AuthProvider.');
  }
  return ctx;
}
