import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState
} from "react";

import {
  getProfile,
  login as loginApi,
  logout as logoutApi,
  refreshToken as refreshTokenApi,
  register as registerApi,
  setAccessToken
} from "../services/api";
import { LoginResponse, TokenPair, UserProfile } from "../types/api";

interface AuthState {
  user: UserProfile | null;
  accessToken: string | null;
  refreshToken: string | null;
  accessExpiresAt: number | null;
  refreshExpiresAt: number | null;
  loading: boolean;
}

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  isAuthenticated: boolean;
  accessToken: string | null;
  refreshToken: string | null;
  login: (email: string, password: string) => Promise<void>;
  register: (username: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  setUser: (user: UserProfile) => void;
}

const STORAGE_KEY = "echoo.auth";

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const computeExpiresAt = (seconds: number) => Date.now() + seconds * 1000;

const persistState = (state: AuthState) => {
  if (!state.accessToken || !state.refreshToken) {
    localStorage.removeItem(STORAGE_KEY);
    return;
  }
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      accessToken: state.accessToken,
      refreshToken: state.refreshToken,
      accessExpiresAt: state.accessExpiresAt,
      refreshExpiresAt: state.refreshExpiresAt
    })
  );
};

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [state, setState] = useState<AuthState>({
    user: null,
    accessToken: null,
    refreshToken: null,
    accessExpiresAt: null,
    refreshExpiresAt: null,
    loading: true
  });

  const setAuthTokens = useCallback(
    (tokens: { access: string; refresh: string; accessExpiresAt: number; refreshExpiresAt: number }) => {
      setState((prev) => {
        const next: AuthState = {
          ...prev,
          accessToken: tokens.access,
          refreshToken: tokens.refresh,
          accessExpiresAt: tokens.accessExpiresAt,
          refreshExpiresAt: tokens.refreshExpiresAt
        };
        persistState(next);
        setAccessToken(tokens.access);
        return next;
      });
    },
    []
  );

  const clearAuth = useCallback(() => {
    setAccessToken(null);
    setState({
      user: null,
      accessToken: null,
      refreshToken: null,
      accessExpiresAt: null,
      refreshExpiresAt: null,
      loading: false
    });
    localStorage.removeItem(STORAGE_KEY);
  }, []);

  const hydrate = useCallback(async () => {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      setState((prev) => ({ ...prev, loading: false }));
      setAccessToken(null);
      return;
    }
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    timeoutId = window.setTimeout(() => {
      setState((prev) => (prev.loading ? { ...prev, loading: false } : prev));
    }, 8000);
    try {
      const parsed = JSON.parse(raw) as {
        accessToken: string;
        refreshToken: string;
        accessExpiresAt: number;
        refreshExpiresAt: number;
      };
      if (parsed.refreshExpiresAt < Date.now()) {
        clearAuth();
        return;
      }
      setAccessToken(parsed.accessToken);
      setState((prev) => ({
        ...prev,
        accessToken: parsed.accessToken,
        refreshToken: parsed.refreshToken,
        accessExpiresAt: parsed.accessExpiresAt,
        refreshExpiresAt: parsed.refreshExpiresAt
      }));
      const profile = await getProfile();
      setState((prev) => ({
        ...prev,
        user: profile,
        loading: false
      }));
    } catch {
      clearAuth();
    } finally {
      if (timeoutId != null) window.clearTimeout(timeoutId);
      setState((prev) => ({ ...prev, loading: false }));
    }
  }, [clearAuth]);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  const scheduleRefresh = useMemo(() => {
    let timeoutId: number | undefined;
    return {
      reset(accessExpiresAt: number | null, refreshFn: () => Promise<void>) {
        if (timeoutId) {
          window.clearTimeout(timeoutId);
        }
        if (!accessExpiresAt) {
          return;
        }
        const delay = Math.max(10_000, accessExpiresAt - Date.now() - 60_000);
        timeoutId = window.setTimeout(() => {
          void refreshFn();
        }, delay);
      },
      clear() {
        if (timeoutId) {
          window.clearTimeout(timeoutId);
        }
      }
    };
  }, []);

  const handleLoginResponse = useCallback(
    async (response: LoginResponse | TokenPair, fetchProfile: boolean) => {
      const access = response.access_token;
      const refresh = response.refresh_token;
      const accessExpiresAt = computeExpiresAt(response.expires_in);
      const refreshExpiresAt = computeExpiresAt(response.refresh_expires_in ?? 7 * 24 * 3600);
      setAuthTokens({ access, refresh, accessExpiresAt, refreshExpiresAt });
      if (fetchProfile) {
        const profile = await getProfile();
        setState((prev) => ({
          ...prev,
          user: profile,
          loading: false
        }));
      }
    },
    [setAuthTokens]
  );

  const login = useCallback(
    async (email: string, password: string) => {
      const response = await loginApi(email, password);
      await handleLoginResponse(response, true);
    },
    [handleLoginResponse]
  );

  const register = useCallback(
    async (username: string, email: string, password: string) => {
      const response = await registerApi(username, email, password);
      await handleLoginResponse(response, true);
    },
    [handleLoginResponse]
  );

  const refresh = useCallback(async () => {
    if (!state.refreshToken) {
      clearAuth();
      return;
    }
    try {
      const response = await refreshTokenApi(state.refreshToken);
      await handleLoginResponse(response, false);
    } catch (error) {
      clearAuth();
    }
  }, [state.refreshToken, handleLoginResponse, clearAuth]);

  const logout = useCallback(async () => {
    if (state.refreshToken) {
      await logoutApi(state.refreshToken);
    }
    clearAuth();
  }, [state.refreshToken, clearAuth]);

  useEffect(() => {
    if (!state.accessToken) {
      scheduleRefresh.clear();
      return;
    }
    scheduleRefresh.reset(state.accessExpiresAt, async () => {
      await refresh();
    });
  }, [state.accessToken, state.accessExpiresAt, refresh]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: state.user,
      loading: state.loading,
      isAuthenticated: Boolean(state.accessToken && state.user),
      accessToken: state.accessToken,
      refreshToken: state.refreshToken,
      login,
      register,
      logout,
      refresh,
      setUser: (user: UserProfile) => setState((prev) => ({ ...prev, user }))
    }),
    [
      state.user,
      state.loading,
      state.accessToken,
      state.refreshToken,
      login,
      register,
      logout,
      refresh
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextValue => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
};
