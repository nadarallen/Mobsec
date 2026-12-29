import { useState, useEffect, useContext, useCallback, useRef, useMemo } from 'react';
import { AuthContext } from '../context/AuthContext';
import api from '../api';
import { AlertTriangle, Loader2, RefreshCw } from 'lucide-react';
import DashboardSkeleton from '../components/DashboardSkeleton';
import DashboardEmpty from '../components/DashboardEmpty';
import KpiCards from '../components/KpiCards';
import SeverityChart from '../components/SeverityChart';
import OwaspChart from '../components/OwaspChart';
import ScanHistory from '../components/ScanHistory';

const OWASP_LABELS = {
    M1: 'M1: Improper Platform Usage',
    M2: 'M2: Insecure Data Storage',
    M3: 'M3: Insecure Communication',
    M4: 'M4: Insecure Authentication',
    M5: 'M5: Insufficient Cryptography',
    M6: 'M6: Insecure Authorization',
    M7: 'M7: Client Code Quality',
    M8: 'M8: Code Tampering',
    M9: 'M9: Reverse Engineering',
    M10: 'M10: Extraneous Functionality',
};

export default function Dashboard() {
    const { user } = useContext(AuthContext);
    const [scans, setScans] = useState([]);
    const [loading, setLoading] = useState(true);
    const [retrying, setRetrying] = useState(false);
    const [fetchError, setFetchError] = useState(null);
    const [downloadError, setDownloadError] = useState(null);
    const [statusAnnouncement, setStatusAnnouncement] = useState('');
    const prevStatusesRef = useRef(new Map());
    const retryDelayRef = useRef(5000);
    const timeoutIdRef = useRef(null);
    const mountedRef = useRef(true);

    useEffect(() => {
        document.title = 'Dashboard, Mobsec';
    }, []);

    const fetchScans = useCallback(async () => {
        if (!user || !mountedRef.current) return;

        try {
            const res = await api.get('/api/scans');
            if (!mountedRef.current) return;

            setScans(res.data);
            setFetchError(null);
            retryDelayRef.current = 5000;

            const nextStatuses = new Map();
            const announcements = [];
            for (const scan of res.data) {
                nextStatuses.set(scan._id, scan.status);
                const prevStatus = prevStatusesRef.current.get(scan._id);
                if (prevStatus !== undefined && prevStatus !== scan.status) {
                    if (scan.status === 'completed') {
                        announcements.push(`Scan for ${scan.fileName} completed.`);
                    } else if (scan.status === 'failed') {
                        announcements.push(`Scan for ${scan.fileName} failed.`);
                    }
                }
            }
            prevStatusesRef.current = nextStatuses;
            if (announcements.length > 0) {
                setStatusAnnouncement(announcements.join(' '));
            }

            const hasActiveScans = res.data.some(
                (s) => s.status === 'pending' || s.status === 'uploading' || s.status === 'scanning'
            );
            if (hasActiveScans) {
                timeoutIdRef.current = setTimeout(fetchScans, 5000);
            }
        } catch (error) {
            if (!mountedRef.current) return;
            if (error.response?.status === 401) return;
            setFetchError(error.response?.data?.error || 'Failed to load scans. Please try again.');
            const delay = retryDelayRef.current;
            retryDelayRef.current = Math.min(delay * 2, 60000);
            timeoutIdRef.current = setTimeout(fetchScans, delay);
        } finally {
            if (mountedRef.current) {
                setLoading(false);
                setRetrying(false);
            }
        }
    }, [user]);

    useEffect(() => {
        mountedRef.current = true;
        if (user) {
            fetchScans();
        } else {
            setLoading(false);
        }

        return () => {
            mountedRef.current = false;
            if (timeoutIdRef.current) clearTimeout(timeoutIdRef.current);
        };
    }, [user, fetchScans]);

    const handleRetry = () => {
        if (timeoutIdRef.current) clearTimeout(timeoutIdRef.current);
        retryDelayRef.current = 5000;
        setRetrying(true);
        setFetchError(null);
        fetchScans();
    };

    const handleDownload = async (scanId, fileName) => {
        setDownloadError(null);
        try {
            const res = await api.get(`/api/scans/${scanId}/download`, {
                responseType: 'blob'
            });
            const url = window.URL.createObjectURL(new Blob([res.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `SecurityReport_${fileName}.pdf`);
            document.body.appendChild(link);
            link.click();
            link.parentNode.removeChild(link);
            window.URL.revokeObjectURL(url);
        } catch (error) {
            let message = 'Report not ready or failed to download.';
            const data = error.response?.data;
            if (data instanceof Blob) {
                try {
                    const text = await data.text();
                    const parsed = JSON.parse(text);
                    if (parsed?.error) message = parsed.error;
                } catch {
                    // Keep fallback message
                }
            } else if (data?.error) {
                message = data.error;
            }
            setDownloadError(message);
        }
    };

    const completedScans = useMemo(
        () => scans.filter((s) => s.status === 'completed'),
        [scans]
    );

    const severityData = useMemo(() => {
        const totals = completedScans.reduce(
            (acc, scan) => {
                const counts = scan.severityCounts || {};
                acc.high += counts.high || 0;
                acc.warning += counts.warning || 0;
                acc.info += counts.info || 0;
                acc.secure += counts.secure || 0;
                return acc;
            },
            { high: 0, warning: 0, info: 0, secure: 0 }
        );

        return [
            { name: 'High', value: totals.high },
            { name: 'Warning', value: totals.warning },
            { name: 'Info', value: totals.info },
            { name: 'Secure', value: totals.secure },
        ];
    }, [completedScans]);

    const owaspData = useMemo(() => {
        const totals = completedScans.reduce((acc, scan) => {
            const counts = scan.owaspCounts || {};
            for (const key of Object.keys(OWASP_LABELS)) {
                acc[key] = (acc[key] || 0) + (counts[key] || 0);
            }
            return acc;
        }, {});

        return Object.entries(OWASP_LABELS)
            .map(([key, name]) => ({ name, count: totals[key] || 0 }))
            .filter((item) => item.count > 0)
            .sort((a, b) => b.count - a.count);
    }, [completedScans]);

    const scoredScans = scans.filter(
        (s) => typeof s.securityScore === 'number' && !Number.isNaN(s.securityScore)
    );
    const avgScore = scoredScans.length > 0
        ? `${Math.round(scoredScans.reduce((acc, s) => acc + s.securityScore, 0) / scoredScans.length)}/100`
        : '-';

    return (
        <div className="space-y-6">
            <div className="sr-only" aria-live="polite">
                {statusAnnouncement}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-bold text-white">
                        Scan results
                    </h1>
                    <p className="text-gray-300 mt-1 text-sm sm:text-base">
                        Totals across all your completed scans.
                    </p>
                </div>

                {fetchError && scans.length > 0 && (
                    <div className="flex items-center gap-3 text-sm text-gray-300" role="status">
                        <span>Could not refresh. Trying again</span>
                        <button
                            type="button"
                            onClick={handleRetry}
                            disabled={retrying}
                            className="inline-flex items-center gap-1.5 min-h-[44px] px-3 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 border border-gray-700 text-white text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 disabled:opacity-60"
                        >
                            {retrying ? (
                                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                            ) : (
                                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                            )}
                            <span>Retry</span>
                        </button>
                    </div>
                )}
            </div>

            {loading ? (
                <DashboardSkeleton />
            ) : fetchError && scans.length === 0 ? (
                <div
                    className="surface-card flex flex-col items-center justify-center py-12 text-center space-y-4"
                    role="alert"
                >
                    <AlertTriangle className="h-10 w-10 text-danger-400" aria-hidden="true" />
                    <h2 className="text-lg font-semibold text-white">Unable to load scans</h2>
                    <p className="text-gray-300 text-sm max-w-md">{fetchError}</p>
                    <button
                        type="button"
                        onClick={handleRetry}
                        disabled={retrying}
                        className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 bg-brand-600 hover:bg-brand-500 text-white rounded-lg font-medium text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 disabled:opacity-60"
                    >
                        {retrying ? (
                            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        ) : (
                            <RefreshCw className="h-4 w-4" aria-hidden="true" />
                        )}
                        <span>{retrying ? 'Retrying' : 'Retry'}</span>
                    </button>
                </div>
            ) : scans.length === 0 ? (
                <DashboardEmpty />
            ) : (
                <div className="flex flex-col gap-6">
                    <div className="order-1">
                        <KpiCards scans={scans} avgScore={avgScore} />
                    </div>

                    <div className="order-2 lg:order-3">
                        <ScanHistory
                            scans={scans}
                            downloadError={downloadError}
                            onDownload={handleDownload}
                        />
                    </div>

                    <div className="order-3 lg:order-2">
                        {completedScans.length > 0 ? (
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                <SeverityChart severityData={severityData} />
                                <OwaspChart owaspData={owaspData} />
                            </div>
                        ) : (
                            <p className="text-sm text-gray-300 surface-card">
                                Charts appear once a scan completes.
                            </p>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
