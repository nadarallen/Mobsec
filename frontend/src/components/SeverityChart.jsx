import { ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';

const SEVERITY_COLORS = ['#ef4444', '#f59e0b', '#38bdf8', '#10b981'];

export default function SeverityChart({ severityData }) {
    const totalChecks = severityData.reduce((sum, item) => sum + item.value, 0);

    return (
        <div className="surface-card flex flex-col">
            <h2 className="text-base sm:text-lg font-semibold text-white mb-4">
                Findings by severity
            </h2>

            <div className="flex flex-col sm:flex-row items-center gap-6">
                <div
                    className="relative w-48 h-48 shrink-0"
                    role="img"
                    aria-label={`Findings by severity: ${severityData.map((d) => `${d.name} ${d.value}`).join(', ')}`}
                >
                    <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                            <Pie
                                data={severityData}
                                cx="50%"
                                cy="50%"
                                innerRadius={56}
                                outerRadius={84}
                                paddingAngle={3}
                                dataKey="value"
                                isAnimationActive={false}
                            >
                                {severityData.map((entry, index) => (
                                    <Cell
                                        key={entry.name}
                                        fill={SEVERITY_COLORS[index % SEVERITY_COLORS.length]}
                                    />
                                ))}
                            </Pie>
                        </PieChart>
                    </ResponsiveContainer>
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                        <span className="text-2xl font-bold text-white tabular-nums">
                            {totalChecks}
                        </span>
                        <span className="text-xs text-gray-300">checks</span>
                    </div>
                </div>

                <ul className="w-full space-y-2.5 text-sm">
                    {severityData.map((item, index) => {
                        const share = totalChecks > 0
                            ? Math.round((item.value / totalChecks) * 100)
                            : 0;
                        return (
                            <li key={item.name} className="flex items-center justify-between gap-3">
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <span
                                        className="w-3 h-3 rounded-sm shrink-0"
                                        style={{ backgroundColor: SEVERITY_COLORS[index % SEVERITY_COLORS.length] }}
                                        aria-hidden="true"
                                    />
                                    <span className="text-gray-200 truncate">{item.name}</span>
                                </div>
                                <div className="flex items-center gap-3 tabular-nums shrink-0">
                                    <span className="font-semibold text-white">{item.value}</span>
                                    <span className="text-gray-300 w-10 text-right">{share}%</span>
                                </div>
                            </li>
                        );
                    })}
                </ul>
            </div>
        </div>
    );
}
