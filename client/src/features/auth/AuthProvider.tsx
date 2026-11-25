import { useEffect, useState, type ReactNode } from 'react';
import type { AuthResponse, LoginInput, PublicUser, RegisterInput } from '@eventsync/shared';
import { api, refreshSession, setAccessToken } from '../../lib/api';
import { AuthContext } from './auth-context';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;

    void refreshSession().then((session) => {
      if (!active) return;
      if (session) setUser(session.user);
      setIsLoading(false);
    });

    return () => {
      active = false;
    };
  }, []);

  async function login(input: LoginInput): Promise<void> {
    const session = await api.post<AuthResponse>('/auth/login', input);
    setAccessToken(session.accessToken);
    setUser(session.user);
  }

  async function register(input: RegisterInput): Promise<void> {
    const session = await api.post<AuthResponse>('/auth/register', input);
    setAccessToken(session.accessToken);
    setUser(session.user);
  }

  async function logout(): Promise<void> {
    try {
      await api.post<void>('/auth/logout');
    } catch {
      // Local session must still be cleared if the API is unreachable.
    } finally {
      setAccessToken(null);
      setUser(null);
    }
  }

  return (
    <AuthContext.Provider value={{ user, isLoading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}
