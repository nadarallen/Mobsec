import { createContext, useState, useEffect, useLayoutEffect, useCallback } from 'react';
import api, {
    SESSION_EXPIRED_KEY,
    SESSION_EXPIRED_MSG,
    setAuthToken,
    setUnauthorizedHandler
} from '../api';

// Create Context
export const AuthContext = createContext();

const USER_STORAGE_KEY = 'mobsf_user';
const MANUAL_LOGOUT_STORAGE_KEY = 'mobsf_manual_logout';

const removeStoredUser = () => {
    try {
        window.localStorage.removeItem(USER_STORAGE_KEY);
    } catch {
        // Storage can be unavailable; in-memory auth still works.
    }
};

const parseUser = (raw) => {
    if (!raw) return null;
    try {
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
            && typeof parsed.token === 'string' && parsed.token
            ? parsed
            : null;
    } catch {
        return null;
    }
};

const readStoredUser = (cleanInvalid = true) => {
    try {
        const raw = window.localStorage.getItem(USER_STORAGE_KEY);
        const user = parseUser(raw);
        if (cleanInvalid && raw && !user) removeStoredUser();
        return user;
    } catch {
        if (cleanInvalid) removeStoredUser();
        return null;
    }
};

const readSessionExpired = () => {
    try {
        return window.sessionStorage.getItem(SESSION_EXPIRED_KEY) === SESSION_EXPIRED_MSG;
    } catch {
        return false;
    }
};

// Create Provider
export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(() => {
        return readStoredUser();
    });
    const [sessionExpired, setSessionExpired] = useState(
        () => !user && readSessionExpired()
    );
    const [manualLogout, setManualLogout] = useState(false);
    const [sessionExpiredNoticeReset, setSessionExpiredNoticeReset] = useState(0);
    const loading = false;

    const consumeSessionExpired = useCallback(() => {
        setSessionExpired(false);
        try {
            window.sessionStorage.removeItem(SESSION_EXPIRED_KEY);
        } catch {
            // The in-memory notice remains authoritative for this page.
        }
    }, []);

    const clearSessionExpired = useCallback(() => {
        consumeSessionExpired();
        setSessionExpiredNoticeReset((version) => version + 1);
    }, [consumeSessionExpired]);

    const clearManualLogout = useCallback(() => {
        setManualLogout(false);
        try {
            window.localStorage.removeItem(MANUAL_LOGOUT_STORAGE_KEY);
        } catch {
            // The in-memory sign-out state remains authoritative for this page.
        }
    }, []);

    const handleUnauthorized = useCallback((expiredToken) => {
        const storedUser = readStoredUser(false);
        if (storedUser && storedUser.token !== expiredToken) {
            setAuthToken(storedUser.token);
            setUser(storedUser);
            setManualLogout(false);
            clearSessionExpired();
            return;
        }

        if (storedUser?.token === expiredToken) {
            removeStoredUser();
        }
        setAuthToken(null);
        setUser(null);
        setManualLogout(false);
        setSessionExpired(true);
        try {
            window.sessionStorage.setItem(SESSION_EXPIRED_KEY, SESSION_EXPIRED_MSG);
        } catch {
            // The in-memory notice remains authoritative for this page.
        }
    }, [clearSessionExpired]);

    useEffect(() => {
        const handleStorage = (event) => {
            if (event.key === MANUAL_LOGOUT_STORAGE_KEY) {
                if (event.newValue !== null) setManualLogout(true);
                return;
            }
            if (event.key !== USER_STORAGE_KEY && event.key !== null) return;
            const nextUser = parseUser(event.newValue);
            setAuthToken(nextUser?.token);
            setUser(nextUser);
            if (nextUser) setManualLogout(false);
            clearSessionExpired();
        };

        window.addEventListener('storage', handleStorage);
        return () => {
            window.removeEventListener('storage', handleStorage);
        };
    }, [clearSessionExpired]);

    useLayoutEffect(() => {
        setAuthToken(user?.token);
        setUnauthorizedHandler(handleUnauthorized);
        return () => {
            setUnauthorizedHandler(null);
        };
    }, [user?.token, handleUnauthorized]);

    const login = async (email, password) => {
        try {
            const res = await api.post('/api/auth/login', { email, password });
            const nextUser = parseUser(JSON.stringify(res.data));
            if (!nextUser) {
                return { success: false, error: 'Login failed' };
            }
            setAuthToken(nextUser.token);
            setUser(nextUser);
            clearManualLogout();
            try {
                window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(nextUser));
            } catch {
                // Keep the authenticated session available in memory for this page.
            }
            clearSessionExpired();
            return { success: true };
        } catch (error) {
            return {
                success: false,
                error: error.response?.data?.error || 'Login failed'
            };
        }
    };

    const logout = () => {
        setManualLogout(true);
        try {
            window.localStorage.removeItem(MANUAL_LOGOUT_STORAGE_KEY);
            window.localStorage.setItem(MANUAL_LOGOUT_STORAGE_KEY, 'manual');
        } catch {
            // The in-memory sign-out state remains authoritative for this page.
        }
        setAuthToken(null);
        setUser(null);
        removeStoredUser();
        clearSessionExpired();
    };

    return (
        <AuthContext.Provider value={{
            user,
            loading,
            login,
            logout,
            sessionExpired,
            manualLogout,
            clearSessionExpired,
            clearManualLogout,
            consumeSessionExpired,
            sessionExpiredNoticeReset
        }}>
            {children}
        </AuthContext.Provider>
    );
};
