import React, { createContext, useContext, useState, useEffect } from 'react';
import type { User } from '../types';
import { backend, configurationMessage } from '../services/client';
import { storageService } from '../services/storageService';

interface AuthContextType {
  user: User;
  isAuthenticated: boolean;
  loading: boolean;
  error: string;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, name: string, requestedLocationIds?: string[]) => Promise<boolean>;
  logout: () => Promise<void>;
}
const emptyUser: User = { id: '', name: '', email: '', role: 'student' };
const AuthContext = createContext<AuthContextType | undefined>(undefined);
export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User>(emptyUser);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (!backend) { setError(configurationMessage); return; }
        if (backend.hasSession()) {
          const profile = await storageService.refresh();
          if (!cancelled) setUser(profile);
        }
      } catch (cause) {
        backend?.clearSession(); storageService.clear();
        if (!cancelled) setError(cause instanceof Error ? cause.message : 'Please sign in again.');
      } finally { if (!cancelled) setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, []);
  useEffect(() => {
    if (!user.id) return;
    let cancelled = false;
    const timer = setInterval(async () => {
      try {
        const profile = await storageService.refresh();
        if (!cancelled) setUser(profile);
      } catch (cause) {
        if (cancelled) return;
        const message = cause instanceof Error ? cause.message : 'Unable to refresh your account.';
        if (!backend?.hasSession() || message === 'Please sign in with an active account.') {
          backend?.clearSession();
          storageService.clear();
          setUser(emptyUser);
        }
        setError(message);
      }
    }, 15000);
    return () => { cancelled = true; clearInterval(timer); };
  }, [user.id]);
  const signIn = async (email: string, password: string) => {
    if (!backend) throw new Error(configurationMessage);
    setError('');
    try {
      await backend.signIn(email, password);
      setUser(await storageService.refresh());
    } catch (cause) { backend.clearSession(); storageService.clear(); setUser(emptyUser); throw cause; }
  };
  const signUp = async (email: string, password: string, name: string, requestedLocationIds?: string[]) => {
    if (!backend) throw new Error(configurationMessage);
    const signedIn = await backend.signUp(email, password, name, requestedLocationIds);
    if (signedIn) {
      try { setUser(await storageService.refresh()); }
      catch (error) { backend.clearSession(); storageService.clear(); throw error; }
    }
    return signedIn;
  };
  const logout = async () => {
    try { await backend?.signOut(); }
    finally { storageService.clear(); setUser(emptyUser); setError(''); }
  };
  return <AuthContext.Provider value={{ user, loading, error, isAuthenticated: !!user.id, signIn, signUp, logout }}>{children}</AuthContext.Provider>;
};
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};
