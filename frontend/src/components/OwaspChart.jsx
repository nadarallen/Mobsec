export default function OwaspChart({ owaspData }) {
    const maxCount = owaspData.length > 0 ? Math.max(...owaspData.map((d) => d.count)) : 0;

    return (
        <div className="surface-card flex flex-col">
            <h2 className="text-base sm:text-lg font-semibold text-white mb-4">
                OWASP Mobile Top 10
            </h2>

            {owaspData.length > 0 ? (
                <ul className="space-y-3">
                    {owaspData.map((item) => {
                        const widthPct = maxCount > 0 ? (item.count / maxCount) * 100 : 0;
                        return (
                            <li key={item.name} className="space-y-1">
                                <div className="flex items-center justify-between gap-3 text-sm">
                                    <span className="text-gray-200 truncate">{item.name}</span>
                                    <span className="font-semibold text-white tabular-nums shrink-0">
                                        {item.count}
                                    </span>
                                </div>
                                <div className="h-2 w-full bg-gray-800 rounded-full overflow-hidden">
                                    <div
                                        className="h-full bg-brand-400 rounded-full"
                                        style={{ width: `${widthPct}%` }}
                                    />
                                </div>
                            </li>
                        );
                    })}
                </ul>
            ) : (
                <p className="text-sm text-gray-300">
                    MobSF reported no code findings that map to the OWASP Mobile Top 10.
                </p>
            )}
        </div>
    );
}
