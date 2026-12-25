import { useContext } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Shield, UploadCloud, LogOut, LayoutDashboard } from 'lucide-react';
import { AuthContext } from '../context/AuthContext';

export default function Navbar() {
    const { user, logout } = useContext(AuthContext);
    const navigate = useNavigate();

    const handleLogout = () => {
        logout();
        navigate('/login');
    };

    return (
        <nav className="glass sticky top-0 z-50">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="flex items-center justify-between h-16">
                    <div className="flex items-center">
                        <Link to="/" className="flex items-center gap-2 group">
                            <Shield className="h-8 w-8 text-brand-500 group-hover:text-brand-400 transition-colors" />
                            <span className="font-bold text-xl tracking-tight text-white group-hover:text-gray-200 transition-colors">
                                MobSF<span className="text-brand-500">Cloud</span>
                            </span>
                        </Link>
                    </div>

                    {user ? (
                        <div className="flex items-center gap-1 sm:gap-6">
                            <Link
                                to="/dashboard"
                                aria-label="Dashboard"
                                className="flex items-center justify-center sm:justify-start gap-2 min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 text-gray-300 hover:text-white transition-colors"
                            >
                                <LayoutDashboard className="h-5 w-5" />
                                <span className="hidden sm:block">Dashboard</span>
                            </Link>
                            <Link
                                to="/scan"
                                aria-label="New scan"
                                className="flex items-center justify-center gap-2 min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 px-2.5 py-2 sm:px-4 bg-brand-600 hover:bg-brand-500 text-white rounded-lg font-medium text-sm sm:text-base transition-all shadow-lg shadow-brand-500/30 whitespace-nowrap"
                            >
                                <UploadCloud className="h-5 w-5 shrink-0" />
                                <span className="hidden sm:inline">New scan</span>
                            </Link>
                            <div className="hidden sm:block h-6 w-px bg-gray-700 mx-1 sm:mx-2"></div>
                            <button
                                onClick={handleLogout}
                                aria-label="Sign out"
                                className="flex items-center justify-center gap-2 min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 text-gray-400 hover:text-danger-500 transition-colors p-1"
                            >
                                <LogOut className="h-5 w-5" />
                            </button>
                        </div>
                    ) : (
                        <div className="flex gap-4">
                            <Link to="/login" className="text-gray-300 hover:text-white px-3 py-2 font-medium transition-colors">
                                Sign in
                            </Link>
                        </div>
                    )}
                </div>
            </div>
        </nav>
    );
}
