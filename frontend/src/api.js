import axios from 'axios';

export const SESSION_EXPIRED_KEY = 'mobsf_session_expired';
export const SESSION_EXPIRED_MSG = 'Your session has expired. Sign in again.';

let authToken = null;
let unauthorizedHandler = null;

export const setAuthToken = (token) => {
    authToken = typeof token === 'string' && token ? token : null;
};

export const setUnauthorizedHandler = (handler) => {
    unauthorizedHandler = handler;
};

const api = axios.create();

api.interceptors.request.use((config) => {
    config.headers = config.headers || {};
    config.__authToken = authToken;
    if (authToken) {
        config.headers.Authorization = `Bearer ${authToken}`;
    } else if (typeof config.headers.delete === 'function') {
        config.headers.delete('Authorization');
    } else {
        delete config.headers.Authorization;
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
            const failedToken = error.config?.__authToken;
            if (failedToken && failedToken === authToken) {
                unauthorizedHandler?.(failedToken);
            }
        }

        return Promise.reject(error);
    }
);

export default api;
