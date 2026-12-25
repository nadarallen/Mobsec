import axios from 'axios';

export const SESSION_EXPIRED_KEY = 'mobsf_session_expired';
export const SESSION_EXPIRED_MSG = 'Your session has expired. Sign in again.';

export const getStoredUser = () => {
    try {
        const raw = localStorage.getItem('mobsf_user');
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
        localStorage.removeItem('mobsf_user');
        return null;
    }
};

const api = axios.create();

api.interceptors.request.use((config) => {
    const user = getStoredUser();
    if (user?.token) {
        config.headers = config.headers || {};
        config.headers.Authorization = `Bearer ${user.token}`;
    }
    return config;
});

api.interceptors.response.use(
    (response) => response,
    (error) => {
        const status = error.response?.status;
        const url = error.config?.url || '';
        const isLoginCall = url.includes('/auth/login');

        if (status === 401 && !isLoginCall) {
            localStorage.removeItem('mobsf_user');
            sessionStorage.setItem(SESSION_EXPIRED_KEY, SESSION_EXPIRED_MSG);
            window.dispatchEvent(new CustomEvent('mobsf:unauthorized'));
        }

        return Promise.reject(error);
    }
);

export default api;
