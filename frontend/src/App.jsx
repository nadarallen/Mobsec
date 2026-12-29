import { useContext, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router';
import { AuthProvider, AuthContext } from './context/AuthContext';
import Navbar from './components/Navbar';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Upload from './pages/Upload';
import getSafeReturnPath from './utils/getSafeReturnPath';

function RequireAuth({ children }) {
    const { user, loading, manualLogout } = useContext(AuthContext);
    const location = useLocation();

    if (loading) {
        return (
            <div className="flex h-[60vh] items-center justify-center">
                <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-brand-500" aria-label="Loading" />
            </div>
        );
    }

    if (!user) {
        return (
            <Navigate
                to="/login"
                state={manualLogout ? undefined : { from: location }}
                replace
            />
        );
    }

    return children;
}

function PublicOnlyLogin() {
    const { user, loading, manualLogout, clearManualLogout } = useContext(AuthContext);
    const location = useLocation();

    useEffect(() => {
        if (manualLogout) clearManualLogout();
    }, [manualLogout, clearManualLogout]);

    if (loading) {
        return (
            <div className="flex h-[60vh] items-center justify-center">
                <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-brand-500" aria-label="Loading" />
            </div>
        );
    }

    if (user) {
        return <Navigate to={getSafeReturnPath(location.state?.from)} replace />;
    }

    return <Login />;
}

function App() {
    return (
        <AuthProvider>
            <BrowserRouter>
                <div className="min-h-screen bg-gray-950 selection:bg-brand-500/30 font-sans overflow-x-clip">
                    <Navbar />
                    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
                        <Routes>
                            <Route path="/" element={<Navigate to="/dashboard" replace />} />
                            <Route path="/login" element={<PublicOnlyLogin />} />
                            <Route path="/dashboard" element={<RequireAuth><Dashboard /></RequireAuth>} />
                            <Route path="/scan" element={<RequireAuth><Upload /></RequireAuth>} />
                            {/* Fallback */}
                            <Route path="*" element={<Navigate to="/" replace />} />
                        </Routes>
                    </main>
                </div>
            </BrowserRouter>
        </AuthProvider>
    )
}

export default App
