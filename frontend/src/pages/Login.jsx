import { useState, useContext, useEffect, useRef } from 'react';
import { AuthContext } from '../context/AuthContext';
import { SESSION_EXPIRED_MSG } from '../api';
import { Eye, EyeOff, Loader2, Lock, Mail, ShieldAlert } from 'lucide-react';

export default function Login() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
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
    const errorRef = useRef(null);

    useEffect(() => {
        document.title = 'Sign in, Mobsec';
    }, []);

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

    useEffect(() => {
        if (error) {
            errorRef.current?.focus();
        }
    }, [error]);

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
        <div className="min-h-[75vh] flex items-center justify-center py-8 sm:py-12">
            <div className="max-w-md w-full space-y-6 surface-card">
                <div>
                    <ShieldAlert className="mx-auto h-10 w-10 text-brand-500" aria-hidden="true" />
                    <h1 className="mt-4 text-center text-2xl sm:text-3xl font-bold text-white">
                        Sign in
                    </h1>
                    <p className="mt-2 text-center text-sm text-gray-300">
                        Sign in to upload APKs and see your scan results.
                    </p>
                </div>

                {error && (
                    <div
                        ref={errorRef}
                        tabIndex={-1}
                        className="bg-danger-950 border border-danger-500 text-danger-200 px-4 py-3 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-danger-400"
                        role="alert"
                    >
                        {error}
                    </div>
                )}

                <form className="space-y-4" onSubmit={handleSubmit}>
                    <div>
                        <label htmlFor="login-email" className="block text-sm font-medium text-gray-200 mb-1.5">
                            Email address
                        </label>
                        <div className="relative">
                            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                <Mail className="h-5 w-5 text-gray-400" aria-hidden="true" />
                            </div>
                            <input
                                id="login-email"
                                type="email"
                                autoComplete="email"
                                required
                                className="appearance-none rounded-lg block w-full min-h-[44px] pl-10 pr-3 py-2.5 border border-gray-600 placeholder-gray-400 text-white bg-gray-950 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500 transition-colors"
                                placeholder="you@example.com"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                            />
                        </div>
                    </div>

                    <div>
                        <label htmlFor="login-password" className="block text-sm font-medium text-gray-200 mb-1.5">
                            Password
                        </label>
                        <div className="relative">
                            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                <Lock className="h-5 w-5 text-gray-400" aria-hidden="true" />
                            </div>
                            <input
                                id="login-password"
                                type={showPassword ? 'text' : 'password'}
                                autoComplete="current-password"
                                required
                                className="appearance-none rounded-lg block w-full min-h-[44px] pl-10 pr-12 py-2.5 border border-gray-600 placeholder-gray-400 text-white bg-gray-950 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500 transition-colors"
                                placeholder="Enter your password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                            />
                            <button
                                type="button"
                                onClick={() => setShowPassword((prev) => !prev)}
                                aria-label={showPassword ? 'Hide password' : 'Show password'}
                                className="absolute inset-y-0 right-0 min-w-[44px] min-h-[44px] flex items-center justify-center text-gray-400 hover:text-gray-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 rounded-r-lg"
                            >
                                {showPassword ? (
                                    <EyeOff className="h-5 w-5" aria-hidden="true" />
                                ) : (
                                    <Eye className="h-5 w-5" aria-hidden="true" />
                                )}
                            </button>
                        </div>
                    </div>

                    <div className="pt-2">
                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full min-h-[44px] flex items-center justify-center gap-2 py-2.5 px-4 border border-transparent text-sm font-medium rounded-lg text-white bg-brand-700 hover:bg-brand-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-brand-500 focus-visible:ring-offset-gray-900 transition-colors disabled:opacity-60"
                        >
                            {loading ? (
                                <>
                                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                                    <span>Signing in</span>
                                </>
                            ) : (
                                'Sign in'
                            )}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
