import { Link } from 'react-router';
import { Activity, AlertTriangle, CheckCircle2, Download, FileWarning } from 'lucide-react';

const DATE_FORMATTER = new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
});

function formatScanDate(value) {
    if (!value) return '-';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '-';
    return (
        <time dateTime={date.toISOString()} className="tabular-nums">
            {DATE_FORMATTER.format(date)}
        </time>
    );
}

function getScoreInfo(score) {
    if (score >= 80) return { label: 'Good', color: 'text-safe-400' };
    if (score >= 50) return { label: 'Fair', color: 'text-warning-400' };
    return { label: 'Poor', color: 'text-danger-400' };
}

function StatusBadge({ status }) {
    if (status === 'completed') {
        return (
            <span className="inline-flex items-center gap-1.5 text-safe-300 text-xs sm:text-sm bg-safe-950 border border-safe-700 px-2.5 py-0.5 rounded-full">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Completed
            </span>
        );
    }
    if (status === 'uploading') {
        return (
            <span className="inline-flex items-center gap-1.5 text-brand-300 text-xs sm:text-sm bg-brand-950 border border-brand-700 px-2.5 py-0.5 rounded-full">
                <Activity className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
                Analyzing
            </span>
        );
    }
    if (status === 'scanning') {
        return (
            <span className="inline-flex items-center gap-1.5 text-warning-300 text-xs sm:text-sm bg-warning-950 border border-warning-700 px-2.5 py-0.5 rounded-full">
                <Activity className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
                Scanning
            </span>
        );
    }
    if (status === 'pending') {
        return (
            <span className="inline-flex items-center gap-1.5 text-gray-200 text-xs sm:text-sm bg-gray-800 border border-gray-700 px-2.5 py-0.5 rounded-full">
                <Activity className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Pending
            </span>
        );
    }
    if (status === 'failed') {
        return (
            <span className="inline-flex items-center gap-1.5 text-danger-200 text-xs sm:text-sm bg-danger-950 border border-danger-700 px-2.5 py-0.5 rounded-full">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Failed
            </span>
        );
    }
    return null;
}

function ScanAction({ scan, onDownload, fullWidth = false }) {
    if (scan.status === 'completed') {
        return (
            <button
                type="button"
                onClick={() => onDownload(scan._id, scan.fileName)}
                aria-label={`Download PDF report for ${scan.fileName}`}
                className={`inline-flex items-center justify-center gap-2 min-h-[44px] px-3 py-2 rounded-lg text-sm font-medium text-brand-300 hover:text-white bg-gray-800 hover:bg-gray-700 border border-gray-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
                    fullWidth ? 'w-full' : ''
                }`}
            >
                <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Download PDF</span>
            </button>
        );
    }

    if (scan.status === 'failed') {
        return (
            <Link
                to="/scan"
                className={`inline-flex items-center justify-center min-h-[44px] px-3 py-2 rounded-lg text-sm font-medium text-brand-300 hover:text-white bg-gray-800 hover:bg-gray-700 border border-gray-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
                    fullWidth ? 'w-full' : ''
                }`}
            >
                Try again
            </Link>
        );
    }

    return (
        <span className="text-xs sm:text-sm text-gray-300">
            Report when the scan is done
        </span>
    );
}

export default function ScanHistory({ scans, downloadError, onDownload }) {
    return (
        <div className="surface-card">
            <h2 className="text-base sm:text-lg font-semibold text-white mb-4">
                Recent scan history
            </h2>

            {downloadError && (
                <div
                    className="mb-4 p-3 bg-danger-950 border border-danger-500 rounded-lg text-sm text-danger-200"
                    role="alert"
                >
                    {downloadError}
                </div>
            )}

            {/* Phone and tablet list view */}
            <ul className="lg:hidden divide-y divide-gray-800">
                {scans.map((scan) => {
                    const hasScore = typeof scan.securityScore === 'number' && !Number.isNaN(scan.securityScore);
                    const scoreInfo = hasScore ? getScoreInfo(scan.securityScore) : null;

                    return (
                        <li key={scan._id} className="py-4 first:pt-0 last:pb-0 space-y-3">
                            <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                    <p
                                        className="text-sm font-medium text-white line-clamp-2 break-words"
                                        title={scan.fileName}
                                    >
                                        {scan.fileName}
                                    </p>
                                    {scan.status === 'failed' && scan.errorMessage && (
                                        <p className="text-xs text-danger-300 mt-1 break-words">
                                            {scan.errorMessage}
                                        </p>
                                    )}
                                </div>
                                <div className="shrink-0">
                                    <StatusBadge status={scan.status} />
                                </div>
                            </div>

                            <div className="flex items-center justify-between gap-3 text-xs text-gray-300">
                                <span>{formatScanDate(scan.createdAt)}</span>
                                {hasScore && (
                                    <span className={`font-semibold tabular-nums ${scoreInfo.color}`}>
                                        {scan.securityScore}/100 ({scoreInfo.label})
                                    </span>
                                )}
                            </div>

                            <div>
                                <ScanAction scan={scan} onDownload={onDownload} fullWidth />
                            </div>
                        </li>
                    );
                })}
            </ul>

            {/* Desktop table view */}
            <div className="hidden lg:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                    <thead>
                        <tr className="border-b border-gray-800">
                            <th className="pb-3 pr-4 text-gray-300 font-medium text-sm">App name</th>
                            <th className="pb-3 pr-4 text-gray-300 font-medium text-sm">Date</th>
                            <th className="pb-3 pr-4 text-gray-300 font-medium text-sm">Status</th>
                            <th className="pb-3 pr-4 text-gray-300 font-medium text-sm">Score</th>
                            <th className="pb-3 text-gray-300 font-medium text-sm text-right">Action</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-800">
                        {scans.map((scan) => {
                            const hasScore = typeof scan.securityScore === 'number' && !Number.isNaN(scan.securityScore);
                            const scoreInfo = hasScore ? getScoreInfo(scan.securityScore) : null;

                            return (
                                <tr key={scan._id} className="hover:bg-gray-800/40 transition-colors">
                                    <td className="py-4 pr-4 text-white font-medium align-top">
                                        <div className="flex items-start gap-2 max-w-64 xl:max-w-xs">
                                            <FileWarning className="h-4 w-4 text-brand-400 shrink-0 mt-0.5" aria-hidden="true" />
                                            <div className="min-w-0">
                                                <span className="block truncate" title={scan.fileName}>
                                                    {scan.fileName}
                                                </span>
                                                {scan.status === 'failed' && scan.errorMessage && (
                                                    <span className="block text-xs font-normal text-danger-300 mt-1 break-words">
                                                        {scan.errorMessage}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </td>
                                    <td className="py-4 pr-4 text-gray-300 text-sm whitespace-nowrap align-top">
                                        {formatScanDate(scan.createdAt)}
                                    </td>
                                    <td className="py-4 pr-4 whitespace-nowrap align-top">
                                        <StatusBadge status={scan.status} />
                                    </td>
                                    <td className="py-4 pr-4 whitespace-nowrap align-top text-sm">
                                        {hasScore ? (
                                            <span className={`font-semibold tabular-nums ${scoreInfo.color}`}>
                                                {scan.securityScore}/100 ({scoreInfo.label})
                                            </span>
                                        ) : (
                                            <span className="text-gray-400">-</span>
                                        )}
                                    </td>
                                    <td className="py-4 text-right whitespace-nowrap align-top">
                                        <ScanAction scan={scan} onDownload={onDownload} />
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
