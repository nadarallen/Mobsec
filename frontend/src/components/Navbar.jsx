import { useContext } from 'react';
import { Link, useLocation } from 'react-router';
import { Shield, UploadCloud, LogOut, LayoutDashboard } from 'lucide-react';
import { AuthContext } from '../context/AuthContext';

export default function Navbar() {
    const { user, logout } = useContext(AuthContext);
    const { pathname } = useLocation();

    const isDashboard = pathname === '/dashboard';
    const isScan = pathname === '/scan';
    const isLogin = pathname === '/login';

    return (
        <nav className="bg-gray-900 border-b border-gray-800 sticky top-0 z-50">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="flex items-center justify-between h-16">
                    <div className="flex items-center">
                        <Link
                            to="/"
                            className="flex items-center gap-2 min-h-[44px] px-1 rounded-lg text-white hover:text-gray-200 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                        >
                            <Shield className="h-7 w-7 text-brand-500 shrink-0" />
                            <span className="font-bold text-xl tracking-tight">Mobsec</span>
                        </Link>
                    </div>

                    {user ? (
                        <div className="flex items-center gap-2 sm:gap-4">
                            <Link
                                to="/dashboard"
                                aria-label="Dashboard"
                                aria-current={isDashboard ? 'page' : undefined}
                                className={`flex items-center justify-center gap-2 min-w-[44px] min-h-[44px] px-3 rounded-lg text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
                                    isDashboard
                                        ? 'bg-gray-800 text-white border border-gray-700'
                                        : 'text-gray-300 hover:text-white hover:bg-gray-800/60'
                                }`}
                            >
                                <LayoutDashboard className="h-5 w-5 shrink-0" />
                                <span className="hidden sm:inline">Dashboard</span>
                            </Link>
                            <Link
                                to="/scan"
                                aria-label="New scan"
                                aria-current={isScan ? 'page' : undefined}
                                className={`flex items-center justify-center gap-2 min-w-[44px] min-h-[44px] px-3 sm:px-4 rounded-lg text-sm font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
                                    isScan
                                        ? 'bg-gray-800 text-white border border-gray-700'
                                        : 'bg-brand-700 hover:bg-brand-800 text-white'
                                }`}
                            >
                                <UploadCloud className="h-5 w-5 shrink-0" />
                                <span className="hidden sm:inline">New scan</span>
                            </Link>
                            <div className="hidden sm:block h-6 w-px bg-gray-800" aria-hidden="true" />
                            <button
                                type="button"
                                onClick={logout}
                                aria-label="Sign out"
                                className="flex items-center justify-center gap-2 min-w-[44px] min-h-[44px] px-3 rounded-lg text-sm font-medium text-gray-300 hover:text-danger-400 hover:bg-gray-800/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                            >
                                <LogOut className="h-5 w-5 shrink-0" />
                                <span className="hidden md:inline">Sign out</span>
                            </button>
                        </div>
                    ) : (
                        <div className="flex items-center">
                            <Link
                                to="/login"
                                aria-current={isLogin ? 'page' : undefined}
                                className="flex items-center min-h-[44px] px-3 rounded-lg text-sm font-medium text-gray-200 hover:text-white hover:bg-gray-800/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                            >
                                Sign in
                            </Link>
                        </div>
                    )}
                </div>
            </div>
        </nav>
    );
}
