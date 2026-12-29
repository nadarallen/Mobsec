export default function DashboardSkeleton() {
    return (
        <div role="status" className="space-y-6">
            <span className="sr-only">Loading scans</span>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="surface-card h-24 animate-pulse">
                        <div className="h-3.5 w-24 bg-gray-800 rounded mb-3" />
                        <div className="h-7 w-14 bg-gray-800 rounded" />
                    </div>
                ))}
            </div>

            <div className="surface-card space-y-4 animate-pulse">
                <div className="h-5 w-40 bg-gray-800 rounded" />
                {[0, 1, 2].map((i) => (
                    <div key={i} className="h-12 bg-gray-800/70 rounded-lg" />
                ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {[0, 1].map((i) => (
                    <div key={i} className="surface-card h-72 animate-pulse">
                        <div className="h-5 w-36 bg-gray-800 rounded mb-4" />
                        <div className="h-48 bg-gray-800/60 rounded-lg" />
                    </div>
                ))}
            </div>
        </div>
    );
}
