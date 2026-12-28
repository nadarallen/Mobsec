import { useState, useContext, useEffect, useRef } from 'react';
import { AuthContext } from '../context/AuthContext';
import { SESSION_EXPIRED_MSG } from '../api';
import { Lock, Mail, ShieldAlert } from 'lucide-react';

export default function Login() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const {
        login,
        sessionExpired,
        clearSessionExpired,
        consumeSessionExpired,
        sessionExpiredNoticeReset
    } = useContext(AuthContext);
    const lastNoticeReset = useRef(sessionExpiredNoticeReset);

    useEffect(() => {
        if (sessionExpired) {
            setError(SESSION_EXPIRED_MSG);
            consumeSessionExpired();
        }
        if (lastNoticeReset.current !== sessionExpiredNoticeReset) {
            lastNoticeReset.current = sessionExpiredNoticeReset;
            setError((currentError) =>
                currentError === SESSION_EXPIRED_MSG ? '' : currentError
            );
        }
    }, [sessionExpired, sessionExpiredNoticeReset, consumeSessionExpired]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');
        clearSessionExpired();

        const res = await login(email, password);
        if (!res.success) {
            setError(res.error);
            setLoading(false);
        }
    };

    return (
        <div className="min-h-[80vh] flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
            <div className="max-w-md w-full space-y-8 glass-card">
                <div>
                    <ShieldAlert className="mx-auto h-12 w-12 text-brand-500 animate-pulse-slow" />
                    <h2 className="mt-6 text-center text-3xl font-extrabold text-white">
                        Sign in
                    </h2>
                    <p className="mt-2 text-center text-sm text-gray-400">
                        Sign in to upload APKs and see your scan results.
                    </p>
                </div>

                {error && (
                    <div className="bg-danger-900/50 border border-danger-500 text-danger-200 px-4 py-3 rounded-lg relative" role="alert">
                        <span className="block sm:inline">{error}</span>
                    </div>
                )}

                <form className="mt-8 space-y-6" onSubmit={handleSubmit}>
                    <div className="rounded-md shadow-sm space-y-4">
                        <div>
                            <label htmlFor="login-email" className="sr-only">Email address</label>
                            <div className="relative">
                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                    <Mail className="h-5 w-5 text-gray-500" />
                                </div>
                                <input
                                    id="login-email"
                                    type="email"
                                    autoComplete="email"
                                    required
                                    className="appearance-none rounded-lg relative block w-full pl-10 px-3 py-3 border border-gray-700 placeholder-gray-500 text-white bg-gray-900/50 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500 focus:z-10 sm:text-sm transition-all"
                                    placeholder="Email address"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                />
                            </div>
                        </div>
                        <div>
                            <label htmlFor="login-password" className="sr-only">Password</label>
                            <div className="relative">
                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                    <Lock className="h-5 w-5 text-gray-500" />
                                </div>
                                <input
                                    id="login-password"
                                    type="password"
                                    autoComplete="current-password"
                                    required
                                    className="appearance-none rounded-lg relative block w-full pl-10 px-3 py-3 border border-gray-700 placeholder-gray-500 text-white bg-gray-900/50 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500 focus:z-10 sm:text-sm transition-all"
                                    placeholder="Password"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                />
                            </div>
                        </div>
                    </div>

                    <div>
                        <button
                            type="submit"
                            disabled={loading}
                            className="group relative w-full flex justify-center py-3 px-4 border border-transparent text-sm font-medium rounded-lg text-white bg-brand-600 hover:bg-brand-500 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500 focus:ring-offset-gray-900 transition-all shadow-lg shadow-brand-500/20 disabled:opacity-50"
                        >
                            {loading ? 'Authenticating...' : 'Sign in'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
