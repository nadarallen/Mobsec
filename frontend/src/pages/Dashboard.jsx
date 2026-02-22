import { useState, useEffect, useContext } from 'react';
import { AuthContext } from '../context/AuthContext';
import axios from 'axios';
import {
    Activity, Bug, ShieldAlert, Key,
    CheckCircle2, AlertTriangle, FileWarning, Download
} from 'lucide-react';
import {
    BarChart, Bar, XAxis, YAxis, CartesianGrid,
    Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell
} from 'recharts';

// Color map for charts
const COLORS = ['#ef4444', '#f59e0b', '#10b981'];

export default function Dashboard() {
    const { user } = useContext(AuthContext);
    const [scans, setScans] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let timeoutId;

        const fetchScans = async () => {
            try {
                const token = JSON.parse(localStorage.getItem('mobsf_user'))?.token;
                const res = await axios.get('/api/scans', {
                    headers: { Authorization: `Bearer ${token}` }
                });

                setScans(res.data);

                // Auto-poll every 5 seconds if any scan is still processing
                const hasActiveScans = res.data.some(s => s.status === 'pending' || s.status === 'uploading' || s.status === 'scanning');
                if (hasActiveScans) {
                    timeoutId = setTimeout(fetchScans, 5000);
                }
            } catch (error) {
                console.error("Error fetching scans", error);
            } finally {
                setLoading(false);
            }
        };

        if (user) {
            fetchScans();
        } else {
            setLoading(false);
        }

        return () => {
            if (timeoutId) clearTimeout(timeoutId);
        };
    }, [user]);

    const handleDownload = async (scanId, fileName) => {
        try {
            const token = JSON.parse(localStorage.getItem('mobsf_user'))?.token;
            const res = await axios.get(`/api/scans/${scanId}/download`, {
                headers: { Authorization: `Bearer ${token}` },
                responseType: 'blob'
            });
            const url = window.URL.createObjectURL(new Blob([res.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `SecurityReport_${fileName}.pdf`);
            document.body.appendChild(link);
            link.click();
            link.parentNode.removeChild(link);
        } catch (error) {
            console.error("Failed to download PDF", error);
            alert("Report not ready or failed to download.");
        }
    };

    // Dummy logic for charts based on history stats
    const mockSeverityData = [
        { name: 'High', value: 24 },
        { name: 'Medium', value: 45 },
        { name: 'Low', value: 89 }
    ];

    if (loading) return (
        <div className="flex h-[60vh] items-center justify-center">
            <div className="animate-spin rounded-full h-16 w-16 border-t-2 border-b-2 border-brand-500"></div>
        </div>
    );

    if (!user) return (
        <div className="flex flex-col h-[60vh] items-center justify-center space-y-4">
            <ShieldAlert className="h-16 w-16 text-warning-500" />
            <h2 className="text-2xl font-bold text-white">Authentication Required</h2>
            <p className="text-gray-400">Please log in to view your security posture and dashboard.</p>
        </div>
    );

    return (
        <div className="space-y-8 animate-in fade-in zoom-in duration-500">

            {/* Header section */}
            <div className="flex justify-between items-center">
                <div>
                    <h1 className="text-3xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-brand-400 to-brand-600">
                        Security Posture
                    </h1>
                    <p className="text-gray-400 mt-1">Overview of your application fleet vulnerability metrics.</p>
                </div>
                <button className="flex items-center gap-2 px-4 py-2 bg-gray-800 hover:bg-gray-700 text-white rounded-lg transition-colors border border-gray-700">
                    <Download className="h-4 w-4" /> Export Report
                </button>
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
                        title: 'Critical Vulnerabilities',
                        val: scans.reduce((acc, scan) => acc + (scan.criticalVulnerabilities || 0), 0),
                        icon: Bug,
                        color: 'text-danger-500'
                    },
                    {
                        title: 'Exposed Secrets',
                        val: scans.reduce((acc, scan) => acc + (scan.exposedSecrets || 0), 0),
                        icon: Key,
                        color: 'text-warning-500'
                    },
                    {
                        title: 'Avg Security Score',
                        val: scans.length ? `${Math.round(scans.reduce((acc, scan) => acc + (scan.securityScore || 0), 0) / scans.filter(s => s.securityScore).length || 1)}/100` : '0/100',
                        icon: ShieldAlert,
                        color: 'text-brand-400'
                    }
                ].map((stat, i) => (
                    <div key={i} className="glass-card hover:-translate-y-1 transition-transform cursor-pointer group">
                        <div className="flex justify-between items-start">
                            <div>
                                <p className="text-gray-400 text-sm font-medium">{stat.title}</p>
                                <p className="text-3xl font-bold text-white mt-2">{stat.val}</p>
                            </div>
                            <div className={`p-3 rounded-lg bg-gray-800/50 ${stat.color} group-hover:bg-gray-800 transition-colors`}>
                                <stat.icon className="h-6 w-6" />
                            </div>
                        </div>
                    </div>
                ))}
            </div>

            {/* Charts Section */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="glass-card h-96 flex flex-col">
                    <h3 className="text-lg font-medium text-white mb-4">Vulnerability Severity Distribution</h3>
                    <div className="flex-1 min-h-0">
                        <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                                <Pie
                                    data={mockSeverityData}
                                    cx="50%"
                                    cy="50%"
                                    innerRadius={80}
                                    outerRadius={120}
                                    fill="#8884d8"
                                    paddingAngle={5}
                                    dataKey="value"
                                >
                                    {mockSeverityData.map((entry, index) => (
                                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                    ))}
                                </Pie>
                                <Tooltip
                                    contentStyle={{ backgroundColor: '#111827', borderColor: '#374151' }}
                                    itemStyle={{ color: '#fff' }}
                                />
                                <Legend />
                            </PieChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                <div className="glass-card h-96 flex flex-col">
                    <h3 className="text-lg font-medium text-white mb-4">OWASP Mobile Top 10 Mapping</h3>
                    <div className="flex-1 min-h-0">
                        {/* Placeholder for Bar Chart */}
                        <div className="h-full flex items-center justify-center border-2 border-dashed border-gray-700/50 rounded-lg">
                            <p className="text-gray-500 flex items-center gap-2"><Activity className="h-5 w-5" /> Sufficient scan data required to map OWASP metrics.</p>
                        </div>
                    </div>
                </div>
            </div>

            {/* Scan History Table */}
            <div className="glass-card overflow-hidden">
                <h3 className="text-lg font-medium text-white mb-4">Recent Scan History</h3>
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="border-b border-gray-800">
                                <th className="pb-3 text-gray-400 font-medium text-sm">App Name</th>
                                <th className="pb-3 text-gray-400 font-medium text-sm">Status</th>
                                <th className="pb-3 text-gray-400 font-medium text-sm">Score</th>
                                <th className="pb-3 text-gray-400 font-medium text-sm text-right">Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-800/50">
                            {scans.length === 0 ? (
                                <tr>
                                    <td colSpan="4" className="py-8 text-center text-gray-500">No scans found. Upload an APK to begin.</td>
                                </tr>
                            ) : scans.map((scan) => (
                                <tr key={scan._id} className="hover:bg-gray-800/30 transition-colors">
                                    <td className="py-4 text-white font-medium flex items-center gap-2">
                                        <FileWarning className="h-4 w-4 text-brand-500" />
                                        {scan.fileName}
                                    </td>
                                    <td className="py-4">
                                        {scan.status === 'completed' && <span className="inline-flex items-center gap-1 text-safe-500 text-sm bg-safe-500/10 px-2 py-1 rounded-full"><CheckCircle2 className="h-3 w-3" /> Completed</span>}
                                        {scan.status === 'scanning' && <span className="inline-flex items-center gap-1 text-warning-500 text-sm bg-warning-500/10 px-2 py-1 rounded-full"><Activity className="h-3 w-3 animate-spin" /> Scanning</span>}
                                        {scan.status === 'pending' && <span className="inline-flex items-center gap-1 text-gray-400 text-sm bg-gray-600/10 px-2 py-1 rounded-full"><Activity className="h-3 w-3" /> Pending</span>}
                                        {scan.status === 'failed' && <span className="inline-flex items-center gap-1 text-danger-500 text-sm bg-danger-500/10 px-2 py-1 rounded-full"><AlertTriangle className="h-3 w-3" /> Failed</span>}
                                    </td>
                                    <td className="py-4">
                                        {scan.securityScore ? (
                                            <span className={`font-bold ${scan.securityScore > 50 ? 'text-safe-500' : 'text-danger-500'}`}>
                                                {scan.securityScore}/100
                                            </span>
                                        ) : '-'}
                                    </td>
                                    <td className="py-4 text-right">
                                        <button
                                            onClick={() => handleDownload(scan._id, scan.fileName)}
                                            disabled={scan.status !== 'completed'}
                                            className={`text-sm font-medium transition-colors ${scan.status === 'completed' ? 'text-brand-400 hover:text-brand-300' : 'text-gray-600 cursor-not-allowed'}`}
                                        >
                                            View Report
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

        </div>
    );
}
