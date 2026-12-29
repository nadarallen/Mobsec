import { Activity, Bug, Key, ShieldAlert } from 'lucide-react';

export default function KpiCards({ scans, avgScore }) {
    const stats = [
        {
            title: 'Total scans',
            val: scans.length,
            icon: Activity,
            color: 'text-brand-400',
        },
        {
            title: 'High-severity',
            val: scans.reduce((acc, scan) => acc + (scan.criticalVulnerabilities || 0), 0),
            icon: Bug,
            color: 'text-danger-400',
        },
        {
            title: 'Possible secrets',
            val: scans.reduce((acc, scan) => acc + (scan.exposedSecrets || 0), 0),
            icon: Key,
            color: 'text-warning-400',
        },
        {
            title: 'Average score',
            val: avgScore,
            icon: ShieldAlert,
            color: 'text-brand-400',
        },
    ];

    return (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {stats.map((stat) => (
                <div key={stat.title} className="surface-card p-3 sm:p-4">
                    <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                            <p className="text-gray-300 text-xs sm:text-sm font-medium truncate">
                                {stat.title}
                            </p>
                            <p className="text-2xl sm:text-3xl font-bold text-white mt-1 tabular-nums">
                                {stat.val}
                            </p>
                        </div>
                        <div className={`p-2 rounded-lg bg-gray-800 ${stat.color} shrink-0`}>
                            <stat.icon className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
                        </div>
                    </div>
                </div>
            ))}
        </div>
    );
}
