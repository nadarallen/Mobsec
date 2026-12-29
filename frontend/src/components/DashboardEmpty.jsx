import { Link } from 'react-router';
import { UploadCloud } from 'lucide-react';

export default function DashboardEmpty() {
    return (
        <div className="surface-card max-w-2xl lg:max-w-none grid grid-cols-1 lg:grid-cols-2 lg:gap-x-8 lg:items-center">
            <div className="lg:col-start-1 lg:row-start-1">
                <h2 className="text-lg sm:text-xl font-semibold text-white">
                    Scan your first Android APK
                </h2>
                <p className="text-gray-300 text-sm sm:text-base mt-2">
                    Mobsec checks Android apps for security issues, exposed secrets, and OWASP Mobile Top 10 risks.
                </p>
            </div>

            <ol className="mt-6 lg:mt-0 space-y-3 text-sm text-gray-200 lg:col-start-2 lg:row-start-1 lg:row-span-2 lg:self-center">
                <li className="flex items-start gap-3">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-gray-800 border border-gray-700 text-xs font-semibold text-white shrink-0 tabular-nums">
                        1
                    </span>
                    <span>Upload an APK file up to 150 MB.</span>
                </li>
                <li className="flex items-start gap-3">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-gray-800 border border-gray-700 text-xs font-semibold text-white shrink-0 tabular-nums">
                        2
                    </span>
                    <span>Wait while MobSF analyzes it in the background.</span>
                </li>
                <li className="flex items-start gap-3">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-gray-800 border border-gray-700 text-xs font-semibold text-white shrink-0 tabular-nums">
                        3
                    </span>
                    <span>Read the security score, findings, and PDF report.</span>
                </li>
            </ol>

            <div className="mt-6 lg:col-start-1 lg:row-start-2">
                <Link
                    to="/scan"
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 bg-brand-700 hover:bg-brand-800 text-white rounded-lg font-medium text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                >
                    <UploadCloud className="h-4 w-4" aria-hidden="true" />
                    <span>New scan</span>
                </Link>
            </div>
        </div>
    );
}
