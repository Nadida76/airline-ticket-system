import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  changeMyPassword,
  forgotPassword,
  getCurrentUser,
  loginUser,
  logoutAllSessions,
  logoutUser,
  refreshSession,
  registerUser,
  resetPassword,
  updateCurrentUser,
} from '../api/client';

const AuthContext = createContext(null);

const STORAGE_USER_KEY = 'user';
const STORAGE_TOKEN_KEY = 'token';
const STORAGE_REFRESH_KEY = 'refresh_token';

const AUTH_STORAGE_KEYS = new Set([
  STORAGE_USER_KEY,
  STORAGE_TOKEN_KEY,
  STORAGE_REFRESH_KEY,
  'access_token',
  'refreshToken',
]);

const safeParseUser = (raw) => {
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
};

const normalizeUser = (authUser) => {
  if (!authUser || typeof authUser !== 'object') {
    return null;
  }

  return {
    id: authUser?.id ?? null,
    username: authUser?.username || '',
    email: authUser?.email || '',
    phone: authUser?.phone || '',
    role: authUser?.role || 'passenger',
    account_status: authUser?.account_status || 'active',
    ...authUser,
  };
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() =>
    safeParseUser(localStorage.getItem(STORAGE_USER_KEY))
  );
  const [token, setToken] = useState(
    () => localStorage.getItem(STORAGE_TOKEN_KEY) || null
  );
  const [refreshToken, setRefreshToken] = useState(
    () => localStorage.getItem(STORAGE_REFRESH_KEY) || null
  );
  const [loading, setLoading] = useState(true);

  const applySession = useCallback((authUser, authToken = null, authRefreshToken = null) => {
    const normalizedUser = normalizeUser(authUser);

    if (normalizedUser) {
      localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(normalizedUser));
      setUser(normalizedUser);
    } else {
      localStorage.removeItem(STORAGE_USER_KEY);
      setUser(null);
    }

    if (authToken) {
      localStorage.setItem(STORAGE_TOKEN_KEY, authToken);
      setToken(authToken);
    } else {
      localStorage.removeItem(STORAGE_TOKEN_KEY);
      setToken(null);
    }

    if (authRefreshToken) {
      localStorage.setItem(STORAGE_REFRESH_KEY, authRefreshToken);
      setRefreshToken(authRefreshToken);
    } else {
      localStorage.removeItem(STORAGE_REFRESH_KEY);
      setRefreshToken(null);
    }
  }, []);

  const clearSession = useCallback(() => {
    localStorage.removeItem(STORAGE_USER_KEY);
    localStorage.removeItem(STORAGE_TOKEN_KEY);
    localStorage.removeItem(STORAGE_REFRESH_KEY);

    // старые/запасные ключи
    localStorage.removeItem('access_token');
    localStorage.removeItem('refreshToken');

    setUser(null);
    setToken(null);
    setRefreshToken(null);
  }, []);

  const bootstrapAuth = useCallback(async () => {
    setLoading(true);

    const storedToken = localStorage.getItem(STORAGE_TOKEN_KEY);
    const storedRefreshToken = localStorage.getItem(STORAGE_REFRESH_KEY);
    const storedUser = safeParseUser(localStorage.getItem(STORAGE_USER_KEY));

    if (!storedToken && !storedRefreshToken) {
      clearSession();
      setLoading(false);
      return;
    }

    try {
      if (storedUser) {
        setUser(normalizeUser(storedUser));
      }
      setToken(storedToken || null);
      setRefreshToken(storedRefreshToken || null);

      if (storedToken) {
        try {
          const currentUser = await getCurrentUser();
          applySession(currentUser, storedToken, storedRefreshToken);
          setLoading(false);
          return;
        } catch {
          // перейдём к refresh ниже
        }
      }

      if (!storedRefreshToken) {
        throw new Error('Токен обновления недоступен');
      }

      const refreshed = await refreshSession();
      applySession(
        refreshed.user,
        refreshed.access_token || null,
        refreshed.refresh_token || storedRefreshToken
      );
    } catch {
      clearSession();
    } finally {
      setLoading(false);
    }
  }, [applySession, clearSession]);

  useEffect(() => {
    bootstrapAuth();

    const handleStorage = (event) => {
      if (event?.key && !AUTH_STORAGE_KEYS.has(event.key)) {
        return;
      }
      bootstrapAuth();
    };

    const handleLogoutEvent = () => {
      clearSession();
      setLoading(false);
    };

    window.addEventListener('storage', handleStorage);
    window.addEventListener('auth:logout', handleLogoutEvent);

    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('auth:logout', handleLogoutEvent);
    };
  }, [bootstrapAuth, clearSession]);

  const loginWithCredentials = useCallback(
    async (username, password) => {
      const result = await loginUser({ username, password });
      applySession(result.user, result.access_token, result.refresh_token);
      return normalizeUser(result.user);
    },
    [applySession]
  );

  const registerWithCredentials = useCallback(
    async (payload) => {
      const result = await registerUser(payload);
      applySession(result.user, result.access_token, result.refresh_token);
      return normalizeUser(result.user);
    },
    [applySession]
  );

  const updateProfile = useCallback(
    async (payload) => {
      const updatedUser = await updateCurrentUser(payload);
      applySession(
        updatedUser,
        localStorage.getItem(STORAGE_TOKEN_KEY),
        localStorage.getItem(STORAGE_REFRESH_KEY)
      );
      return normalizeUser(updatedUser);
    },
    [applySession]
  );

  const changePassword = useCallback(async (payload) => {
    const result = await changeMyPassword(payload);
    return result;
  }, []);

  const requestPasswordReset = useCallback(
    async (payload) => forgotPassword(payload),
    []
  );

  const completePasswordReset = useCallback(
    async (payload) => resetPassword(payload),
    []
  );

  const logout = useCallback(async () => {
    try {
      if (token) {
        await logoutUser();
      }
    } catch {
      // backend может уже считать сессию невалидной
    } finally {
      clearSession();
    }
  }, [clearSession, token]);

  const logoutEverywhere = useCallback(async () => {
    try {
      if (token) {
        await logoutAllSessions();
      }
    } catch {
      // backend может уже считать сессию невалидной
    } finally {
      clearSession();
    }
  }, [clearSession, token]);

  const isAuthenticated = Boolean(user && (token || refreshToken));
  const isAdmin = user?.role === 'admin';
  const isOperator = user?.role === 'operator';
  const isPassenger = user?.role === 'passenger';

  const hasRole = useCallback(
    (roles = []) => {
      if (!user || !user.role) return false;
      if (!Array.isArray(roles) || roles.length === 0) return true;
      return roles.includes(user.role);
    },
    [user]
  );

  const value = useMemo(
    () => ({
      user,
      token,
      refreshToken,
      loading,
      isAuthenticated,
      isAdmin,
      isOperator,
      isPassenger,
      loginWithCredentials,
      registerWithCredentials,
      updateProfile,
      changePassword,
      requestPasswordReset,
      completePasswordReset,
      logout,
      logoutEverywhere,
      hasRole,
      refreshAuth: bootstrapAuth,
    }),
    [
      user,
      token,
      refreshToken,
      loading,
      isAuthenticated,
      isAdmin,
      isOperator,
      isPassenger,
      loginWithCredentials,
      registerWithCredentials,
      updateProfile,
      changePassword,
      requestPasswordReset,
      completePasswordReset,
      logout,
      logoutEverywhere,
      hasRole,
      bootstrapAuth,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth необходимо использовать внутри AuthProvider');
  }

  return context;
};

export default AuthContext;