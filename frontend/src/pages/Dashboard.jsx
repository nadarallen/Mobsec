import { useState, useEffect, useContext, useCallback, useRef, useMemo } from 'react';
import { AuthContext } from '../context/AuthContext';
import api from '../api';
import {
    Activity, Bug, ShieldAlert, Key,
    CheckCircle2, AlertTriangle, FileWarning, RefreshCw
} from 'lucide-react';
import {
    Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell,
    BarChart, Bar, XAxis, YAxis, CartesianGrid
} from 'recharts';

const SEVERITY_COLORS = ['#ef4444', '#f59e0b', '#38bdf8', '#10b981'];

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

const getScoreColor = (score) => {
    if (score >= 80) return 'text-safe-500';
    if (score >= 50) return 'text-warning-500';
    return 'text-danger-500';
};

export default function Dashboard() {
    const { user } = useContext(AuthContext);
    const [scans, setScans] = useState([]);
    const [loading, setLoading] = useState(true);
    const [fetchError, setFetchError] = useState(null);
    const [downloadError, setDownloadError] = useState(null);
    const [statusAnnouncement, setStatusAnnouncement] = useState('');
    const prevStatusesRef = useRef(new Map());
    const retryDelayRef = useRef(5000);
    const timeoutIdRef = useRef(null);
    const mountedRef = useRef(true);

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
        setLoading(true);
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
    const hasSeverityData = severityData.some((d) => d.value > 0);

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

    if (loading) return (
        <div className="flex h-[60vh] items-center justify-center">
            <div className="animate-spin rounded-full h-16 w-16 border-t-2 border-b-2 border-brand-500" aria-label="Loading" />
        </div>
    );

    if (fetchError && scans.length === 0) return (
        <div className="glass-card flex flex-col items-center justify-center py-12 text-center space-y-4" role="alert">
            <AlertTriangle className="h-12 w-12 text-danger-500" />
            <h2 className="text-xl font-bold text-white">Unable to load scans</h2>
            <p className="text-gray-400 max-w-md">{fetchError}</p>
            <button
                type="button"
                onClick={handleRetry}
                className="flex items-center gap-2 px-4 py-2 bg-brand-600 hover:bg-brand-500 text-white rounded-lg font-medium transition-colors"
            >
                <RefreshCw className="h-4 w-4" /> Retry
            </button>
        </div>
    );

    return (
        <div className="space-y-8 animate-in fade-in zoom-in duration-500">
            <div className="sr-only" aria-live="polite">
                {statusAnnouncement}
            </div>

            {/* Header section */}
            <div className="flex justify-between items-center">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-brand-400 to-brand-600">
                        Scan results
                    </h1>
                    <p className="text-gray-400 mt-1 text-sm sm:text-base">Totals across all your completed scans.</p>
                </div>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                {[
                    {
                        title: 'Total Scans',
                        val: scans.length,
                        icon: Activity,
                        color: 'text-brand-500'
                    },
                    {
                        title: 'High-severity findings',
                        val: scans.reduce((acc, scan) => acc + (scan.criticalVulnerabilities || 0), 0),
                        icon: Bug,
                        color: 'text-danger-500'
                    },
                    {
                        title: 'Possible secrets',
                        val: scans.reduce((acc, scan) => acc + (scan.exposedSecrets || 0), 0),
                        icon: Key,
                        color: 'text-warning-500'
                    },
                    {
                        title: 'Average score',
                        val: avgScore,
                        icon: ShieldAlert,
                        color: 'text-brand-400'
                    }
                ].map((stat, i) => (
                    <div key={i} className="glass-card">
                        <div className="flex justify-between items-start">
                            <div>
                                <p className="text-gray-400 text-sm font-medium">{stat.title}</p>
                                <p className="text-3xl font-bold text-white mt-2">{stat.val}</p>
                            </div>
                            <div className={`p-3 rounded-lg bg-gray-800/50 ${stat.color}`}>
                                <stat.icon className="h-6 w-6" />
                            </div>
                        </div>
                    </div>
                ))}
            </div>

            {/* Charts Section */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="glass-card h-96 flex flex-col">
                    <h3 className="text-lg font-medium text-white mb-4">Findings by severity</h3>
                    <div
                        className="flex-1 min-h-0"
                        role="img"
                        aria-label={`Findings by severity: ${severityData.map((d) => `${d.name} ${d.value}`).join(', ')}`}
                    >
                        {hasSeverityData ? (
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie
                                        data={severityData}
                                        cx="50%"
                                        cy="50%"
                                        innerRadius={70}
                                        outerRadius={105}
                                        fill="#8884d8"
                                        paddingAngle={5}
                                        dataKey="value"
                                        isAnimationActive={false}
                                    >
                                        {severityData.map((entry, index) => (
                                            <Cell key={`cell-${index}`} fill={SEVERITY_COLORS[index % SEVERITY_COLORS.length]} />
                                        ))}
                                    </Pie>
                                    <Tooltip
                                        contentStyle={{ backgroundColor: '#111827', borderColor: '#374151' }}
                                        itemStyle={{ color: '#fff' }}
                                    />
                                    <Legend />
                                </PieChart>
                            </ResponsiveContainer>
                        ) : (
                            <div className="h-full flex items-center justify-center border-2 border-dashed border-gray-700/50 rounded-lg px-4 text-center">
                                <p className="text-gray-500 text-sm">No completed scan severity data yet.</p>
                            </div>
                        )}
                    </div>
                </div>

                <div className="glass-card h-96 flex flex-col">
                    <h3 className="text-lg font-medium text-white mb-4">OWASP Mobile Top 10</h3>
                    <div
                        className="flex-1 min-h-0"
                        role="img"
                        aria-label={owaspData.length > 0
                            ? `OWASP Mobile Top 10: ${owaspData.map((d) => `${d.name} ${d.count}`).join(', ')}`
                            : 'OWASP Mobile Top 10: no findings'}
                    >
                        {owaspData.length > 0 ? (
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={owaspData} layout="vertical" margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#374151" horizontal={false} />
                                    <XAxis type="number" allowDecimals={false} stroke="#9ca3af" fontSize={12} />
                                    <YAxis type="category" dataKey="name" width={160} stroke="#9ca3af" fontSize={11} />
                                    <Tooltip
                                        contentStyle={{ backgroundColor: '#111827', borderColor: '#374151' }}
                                        itemStyle={{ color: '#fff' }}
                                    />
                                    <Bar dataKey="count" fill="#38bdf8" radius={[0, 4, 4, 0]} isAnimationActive={false} />
                                </BarChart>
                            </ResponsiveContainer>
                        ) : (
                            <div className="h-full flex items-center justify-center border-2 border-dashed border-gray-700/50 rounded-lg px-4 text-center">
                                <p className="text-gray-500 flex items-center gap-2 text-sm">
                                    <Activity className="h-5 w-5 shrink-0" />
                                    {completedScans.length > 0
                                        ? 'MobSF reported no code findings that map to the OWASP Mobile Top 10.'
                                        : 'No OWASP Mobile Top 10 findings recorded yet.'}
                                </p>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Scan History Table */}
            <div className="glass-card overflow-hidden">
                <h3 className="text-lg font-medium text-white mb-4">Recent Scan History</h3>

                {downloadError && (
                    <div className="mb-4 p-3 bg-danger-500/10 border border-danger-500/50 rounded-lg text-sm text-danger-200" role="alert">
                        {downloadError}
                    </div>
                )}

                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="border-b border-gray-800">
                                <th className="pb-3 pr-4 text-gray-400 font-medium text-sm">App Name</th>
                                <th className="pb-3 pr-4 text-gray-400 font-medium text-sm">Date</th>
                                <th className="pb-3 pr-4 text-gray-400 font-medium text-sm">Status</th>
                                <th className="pb-3 pr-4 text-gray-400 font-medium text-sm">Score</th>
                                <th className="pb-3 text-gray-400 font-medium text-sm text-right">Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-800/50">
                            {scans.length === 0 ? (
                                <tr>
                                    <td colSpan="5" className="py-8 text-center text-gray-500">No scans found. Upload an APK to begin.</td>
                                </tr>
                            ) : scans.map((scan) => {
                                const hasScore = typeof scan.securityScore === 'number' && !Number.isNaN(scan.securityScore);
                                return (
                                    <tr key={scan._id} className="hover:bg-gray-800/30 transition-colors">
                                        <td className="py-4 pr-4 text-white font-medium">
                                            <div className="flex items-center gap-2">
                                                <FileWarning className="h-4 w-4 text-brand-500 shrink-0" />
                                                <span className="truncate max-w-[160px] sm:max-w-xs">{scan.fileName}</span>
                                            </div>
                                        </td>
                                        <td className="py-4 pr-4 text-gray-400 text-sm whitespace-nowrap">
                                            {scan.createdAt ? new Date(scan.createdAt).toLocaleDateString() : '-'}
                                        </td>
                                        <td className="py-4 pr-4 whitespace-nowrap">
                                            {scan.status === 'completed' && <span className="inline-flex items-center gap-1 text-safe-500 text-sm bg-safe-500/10 px-2 py-1 rounded-full"><CheckCircle2 className="h-3 w-3" /> Completed</span>}
                                            {scan.status === 'uploading' && <span className="inline-flex items-center gap-1 text-brand-400 text-sm bg-brand-500/10 px-2 py-1 rounded-full"><Activity className="h-3 w-3 animate-spin" /> Analyzing</span>}
                                            {scan.status === 'scanning' && <span className="inline-flex items-center gap-1 text-warning-500 text-sm bg-warning-500/10 px-2 py-1 rounded-full"><Activity className="h-3 w-3 animate-spin" /> Scanning</span>}
                                            {scan.status === 'pending' && <span className="inline-flex items-center gap-1 text-gray-400 text-sm bg-gray-600/10 px-2 py-1 rounded-full"><Activity className="h-3 w-3" /> Pending</span>}
                                            {scan.status === 'failed' && <span className="inline-flex items-center gap-1 text-danger-500 text-sm bg-danger-500/10 px-2 py-1 rounded-full"><AlertTriangle className="h-3 w-3" /> Failed</span>}
                                        </td>
                                        <td className="py-4 pr-4 whitespace-nowrap">
                                            {hasScore ? (
                                                <span className={`font-bold ${getScoreColor(scan.securityScore)}`}>
                                                    {scan.securityScore}/100
                                                </span>
                                            ) : '-'}
                                        </td>
                                        <td className="py-4 text-right whitespace-nowrap">
                                            <button
                                                type="button"
                                                onClick={() => handleDownload(scan._id, scan.fileName)}
                                                disabled={scan.status !== 'completed'}
                                                aria-label={`Download PDF report for ${scan.fileName}`}
                                                className={`text-sm font-medium transition-colors ${scan.status === 'completed' ? 'text-brand-400 hover:text-brand-300' : 'text-gray-600 cursor-not-allowed'}`}
                                            >
                                                Download PDF
                                            </button>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>

        </div>
    );
}
