import React, { createContext, useContext, useState, useEffect } from 'react';
import { User } from '../types';
import { jwtDecode } from 'jwt-decode';

type Session = { token: string; user: User };

interface AuthContextType {
  user: User | null;
  token: string | null;
  /** The admin who started impersonation, when the current session is an impersonation. */
  impersonator: User | null;
  isImpersonating: boolean;
  login: (data: Session) => void;
  logout: () => void;
  updateUser: (user: User) => void;
  /** Switch to another user's session; the admin session is kept so it can be restored. */
  startImpersonation: (data: Session) => void;
  /** Return to the admin session that started impersonation. */
  stopImpersonation: () => void;
  isAuthenticated: boolean;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const TOKEN_KEY = 'token';
const USER_KEY = 'user';
const IMPERSONATOR_KEY = 'impersonator';

const isValid = (token: string | null | undefined) => {
  if (!token) return false;
  try {
    const decoded: any = jwtDecode(token);
    return decoded.exp * 1000 > Date.now();
  } catch {
    return false;
  }
};

const readJSON = <T,>(key: string): T | null => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
};

const writeSession = (s: Session) => {
  localStorage.setItem(TOKEN_KEY, s.token);
  localStorage.setItem(USER_KEY, JSON.stringify(s.user));
};

const clearAll = () => {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  localStorage.removeItem(IMPERSONATOR_KEY);
  // legacy keys from the old "select an owner" flow
  localStorage.removeItem('actingOwnerId');
  localStorage.removeItem('actingOwnerName');
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [impersonatorSession, setImpersonatorSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    localStorage.removeItem('actingOwnerId');
    localStorage.removeItem('actingOwnerName');

    const savedToken = localStorage.getItem(TOKEN_KEY);
    const savedUser = readJSON<User>(USER_KEY);
    const savedImpersonator = readJSON<Session>(IMPERSONATOR_KEY);

    if (savedImpersonator && !isValid(savedImpersonator.token)) {
      // Admin session itself expired: sign out completely.
      clearAll();
    } else if (savedToken && savedUser && isValid(savedToken)) {
      setToken(savedToken);
      setUser(savedUser);
      setImpersonatorSession(savedImpersonator);
    } else if (savedImpersonator) {
      // Impersonation expired but the admin session is still good: go back to it.
      writeSession(savedImpersonator);
      localStorage.removeItem(IMPERSONATOR_KEY);
      setToken(savedImpersonator.token);
      setUser(savedImpersonator.user);
    } else {
      clearAll();
    }

    setIsLoading(false);
  }, []);

  const login = (data: Session) => {
    clearAll();
    writeSession(data);
    setToken(data.token);
    setUser(data.user);
    setImpersonatorSession(null);
  };

  const logout = () => {
    clearAll();
    setToken(null);
    setUser(null);
    setImpersonatorSession(null);
  };

  const updateUser = (updatedUser: User) => {
    localStorage.setItem(USER_KEY, JSON.stringify(updatedUser));
    setUser(updatedUser);
  };

  const startImpersonation = (data: Session) => {
    if (!token || !user) return;
    // Keep the original admin session (not a nested impersonation).
    const original = impersonatorSession ?? { token, user };
    localStorage.setItem(IMPERSONATOR_KEY, JSON.stringify(original));
    writeSession(data);
    setImpersonatorSession(original);
    setToken(data.token);
    setUser(data.user);
  };

  const stopImpersonation = () => {
    if (!impersonatorSession) return;
    writeSession(impersonatorSession);
    localStorage.removeItem(IMPERSONATOR_KEY);
    setToken(impersonatorSession.token);
    setUser(impersonatorSession.user);
    setImpersonatorSession(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        impersonator: impersonatorSession?.user ?? null,
        isImpersonating: !!impersonatorSession,
        login,
        logout,
        updateUser,
        startImpersonation,
        stopImpersonation,
        isAuthenticated: !!user && !!token,
        isLoading,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
