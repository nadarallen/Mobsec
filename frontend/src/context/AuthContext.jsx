import { createContext, useState, useEffect } from 'react';
import api, { getStoredUser } from '../api';

// Create Context
export const AuthContext = createContext();

// Create Provider
export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        // Hydrate from localStorage safely
        setUser(getStoredUser());
        setLoading(false);

        const handleUnauthorized = () => {
            setUser(null);
        };

        window.addEventListener('mobsf:unauthorized', handleUnauthorized);
        return () => window.removeEventListener('mobsf:unauthorized', handleUnauthorized);
    }, []);

    const login = async (email, password) => {
        try {
            const res = await api.post('/api/auth/login', { email, password });
            setUser(res.data);
            localStorage.setItem('mobsf_user', JSON.stringify(res.data));
            return { success: true };
        } catch (error) {
            return {
                success: false,
                error: error.response?.data?.error || 'Login failed'
            };
        }
    };

    const logout = () => {
        setUser(null);
        localStorage.removeItem('mobsf_user');
    };

    return (
        <AuthContext.Provider value={{ user, loading, login, logout }}>
            {children}
        </AuthContext.Provider>
    );
};
