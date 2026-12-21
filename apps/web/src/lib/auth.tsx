import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from 'react';
import { api, setAccessToken } from './api';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  emailVerifiedAt: string | null;
  createdAt: string;
  avatarUrl: string | null;
  roles: string[];
}

export interface SavedAccount {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  isActive: boolean;
}

interface AuthContextValue {
  user: AuthUser | null;
  accounts: SavedAccount[];
  loading: boolean;
  isAdmin: boolean;
  login: (email: string, password: string) => Promise<void>;
  googleLogin: (credential: string) => Promise<void>;
  sendPhoneOtp: (phone: string) => Promise<{ devOtp?: string; smsSent?: boolean; phone: string }>;
  verifyPhoneOtp: (phone: string, code: string, name?: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  switchAccount: (userId: string) => Promise<void>;
  removeAccount: (userId: string) => Promise<void>;
  refreshUser: () => Promise<void>;
  refreshAccounts: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [accounts, setAccounts] = useState<SavedAccount[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchMe = useCallback(async () => {
    const res = await api.get<{ data: { user: AuthUser } }>('/auth/me');
    setUser(res.data.data.user);
  }, []);

  const refreshAccounts = useCallback(async () => {
    try {
      const res = await api.get<{ data: SavedAccount[] }>('/auth/accounts');
      setAccounts(res.data.data);
    } catch {
      setAccounts([]);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await api.post<{ data: { accessToken: string } }>('/auth/refresh');
        setAccessToken(res.data.data.accessToken);
        if (active) {
          await fetchMe();
          await refreshAccounts();
        }
      } catch {
        setAccessToken(null);
        if (active) {
          setUser(null);
          await refreshAccounts();
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [fetchMe, refreshAccounts]);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await api.post<{ data: { accessToken: string } }>('/auth/login', {
        email,
        password,
      });
      setAccessToken(res.data.data.accessToken);
      await fetchMe();
      await refreshAccounts();
    },
    [fetchMe, refreshAccounts],
  );

  const googleLogin = useCallback(
    async (credential: string) => {
      const res = await api.post<{ data: { accessToken: string } }>('/auth/google', { credential });
      setAccessToken(res.data.data.accessToken);
      await fetchMe();
      await refreshAccounts();
    },
    [fetchMe, refreshAccounts],
  );

  const sendPhoneOtp = useCallback(async (phone: string) => {
    const res = await api.post<{ data: { devOtp?: string; smsSent?: boolean; phone: string } }>('/auth/phone/send-otp', { phone });
    return res.data.data;
  }, []);

  const verifyPhoneOtp = useCallback(
    async (phone: string, code: string, name?: string) => {
      const res = await api.post<{ data: { accessToken: string } }>('/auth/phone/verify-otp', {
        phone,
        code,
        ...(name?.trim() ? { name: name.trim() } : {}),
      });
      setAccessToken(res.data.data.accessToken);
      await fetchMe();
      await refreshAccounts();
    },
    [fetchMe, refreshAccounts],
  );

  const register = useCallback(async (name: string, email: string, password: string) => {
    await api.post('/auth/register', { name, email, password });
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      setAccessToken(null);
      setUser(null);
      await refreshAccounts();
    }
  }, [refreshAccounts]);

  const switchAccount = useCallback(
    async (userId: string) => {
      const res = await api.post<{ data: { accessToken: string } }>('/auth/switch-account', { userId });
      setAccessToken(res.data.data.accessToken);
      await fetchMe();
      await refreshAccounts();
    },
    [fetchMe, refreshAccounts],
  );

  const removeAccount = useCallback(
    async (userId: string) => {
      await api.post('/auth/accounts/remove', { userId });
      if (user?.id === userId) {
        setAccessToken(null);
        setUser(null);
      }
      await refreshAccounts();
    },
    [user?.id, refreshAccounts],
  );

  const isAdmin = Boolean(user?.roles.includes('ADMIN'));

  return (
    <AuthContext.Provider
      value={{
        user,
        accounts,
        loading,
        isAdmin,
        login,
        googleLogin,
        sendPhoneOtp,
        verifyPhoneOtp,
        register,
        logout,
        switchAccount,
        removeAccount,
        refreshUser: fetchMe,
        refreshAccounts,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
