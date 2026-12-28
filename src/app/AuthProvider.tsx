import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from '../api';
import type { CreateAccountInput, Credentials, OwnerProfile, UpdateProfileInput } from '../types/domain';

export type AuthStatus = 'loading' | 'signed-in' | 'signed-out';

interface AuthValue {
  status: AuthStatus;
  user: OwnerProfile | null;
  signIn: (credentials: Credentials) => Promise<void>;
  createAccount: (input: CreateAccountInput) => Promise<boolean>;
  signOut: () => Promise<void>;
  updateProfile: (input: UpdateProfileInput) => Promise<OwnerProfile>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<OwnerProfile | null>(null);

  // Restore the persisted Supabase session when the app starts.
  useEffect(() => {
    let active = true;
    api
      .getCurrentUser()
      .then((current) => {
        if (!active) return;
        setUser(current);
        setStatus(current ? 'signed-in' : 'signed-out');
      })
      .catch(() => {
        if (active) setStatus('signed-out');
      });
    return () => {
      active = false;
    };
  }, []);

  const signIn = useCallback(async (credentials: Credentials) => {
    const session = await api.signIn(credentials);
    setUser(session.user);
    setStatus('signed-in');
  }, []);

  const createAccount = useCallback(async (input: CreateAccountInput) => {
    const session = await api.createAccount(input);
    setUser(session.user);
    const signedIn = !session.requiresEmailVerification;
    setStatus(signedIn ? 'signed-in' : 'signed-out');
    return signedIn;
  }, []);

  const signOut = useCallback(async () => {
    await api.signOut();
    setUser(null);
    setStatus('signed-out');
  }, []);

  const updateProfile = useCallback(async (input: UpdateProfileInput) => {
    const updated = await api.updateProfile(input);
    setUser(updated);
    return updated;
  }, []);

  const value = useMemo(
    () => ({ status, user, signIn, createAccount, signOut, updateProfile }),
    [status, user, signIn, createAccount, signOut, updateProfile],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
