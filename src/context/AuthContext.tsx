import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  auth,
  configuredAdminEmails,
  googleProvider,
  isFirebaseConfigured,
} from '../lib/firebase';
import { checkIsAdminInFirestore } from '../services/dataService';
import type { UserProfile } from '../types';

export type DemoRole = 'admin' | 'user' | 'guest';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  isDemoMode: boolean;
  demoRole: DemoRole;
  setDemoRole: (role: DemoRole) => void;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  authError: string | null;
  clearAuthError: () => void;
}

const DEMO_ROLE_KEY = 'cordweb_demo_role';

const DEMO_USERS: Record<Exclude<DemoRole, 'guest'>, UserProfile> = {
  admin: {
    uid: 'demo-admin',
    email: 'admin@cordweb.local',
    displayName: 'Demo Admin',
    isAdmin: true,
  },
  user: {
    uid: 'demo-user',
    email: 'player@cordweb.local',
    displayName: 'Demo Player',
    isAdmin: false,
  },
};

const AuthContext = createContext<AuthContextValue | null>(null);

function getInitialDemoRole(): DemoRole {
  if (typeof window === 'undefined') return 'guest';
  const stored = localStorage.getItem(DEMO_ROLE_KEY);
  if (stored === 'admin' || stored === 'user' || stored === 'guest') return stored;
  return 'guest';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(isFirebaseConfigured);
  const [demoRole, setDemoRoleState] = useState<DemoRole>(getInitialDemoRole);
  const [authError, setAuthError] = useState<string | null>(null);

  const isDemoMode = !isFirebaseConfigured;

  // Demo mode identity switcher
  useEffect(() => {
    if (!isDemoMode) return;
    setUser(demoRole === 'guest' ? null : DEMO_USERS[demoRole]);
    setLoading(false);
    localStorage.setItem(DEMO_ROLE_KEY, demoRole);
  }, [isDemoMode, demoRole]);

  // Firebase Auth listener with sequence guard so stale admin checks never overwrite newer auth state
  useEffect(() => {
    if (!isFirebaseConfigured || !auth) return;

    let authSeq = 0;

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      const seq = ++authSeq;

      if (!fbUser) {
        setUser(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      const email = (fbUser.email || '').trim().toLowerCase();
      const envAdmin = Boolean(email) && configuredAdminEmails.includes(email);
      const firestoreAdmin = email ? await checkIsAdminInFirestore(email) : false;

      if (seq !== authSeq) return;

      setUser({
        uid: fbUser.uid,
        email: fbUser.email || '',
        displayName: fbUser.displayName || email || 'Guitarist',
        photoURL: fbUser.photoURL || undefined,
        isAdmin: Boolean(email) && (firestoreAdmin || envAdmin),
      });
      setLoading(false);
    });

    return () => {
      authSeq += 1;
      unsubscribe();
    };
  }, []);

  const setDemoRole = (role: DemoRole) => {
    setDemoRoleState(role);
  };

  const signInWithGoogle = async () => {
    setAuthError(null);
    if (isDemoMode) {
      setDemoRoleState('user');
      return;
    }
    if (!auth || !googleProvider) return;
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in with Google.';
      setAuthError(msg);
    }
  };

  const signOut = async () => {
    setAuthError(null);
    if (isDemoMode) {
      setDemoRoleState('guest');
      setUser(null);
      return;
    }
    setUser(null);
    if (!auth) return;
    await firebaseSignOut(auth);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isDemoMode,
        demoRole,
        setDemoRole,
        signInWithGoogle,
        signOut,
        authError,
        clearAuthError: () => setAuthError(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
