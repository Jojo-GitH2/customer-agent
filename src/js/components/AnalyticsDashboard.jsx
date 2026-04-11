import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../supabaseClient';
import {
    BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
    PieChart, Pie, Cell, Legend,
    LineChart, Line, AreaChart, Area
} from 'recharts';

const COLORS = {
    category: { compliance: '#ef4444', account: '#3b82f6', dispute: '#f59e0b', other: '#6b7280' },
    sentiment: { positive: '#10b981', neutral: '#6b7280', negative: '#ef4444', frustrated: '#f97316' },
    priority: { urgent: '#ef4444', high: '#f97316', normal: '#3b82f6', low: '#94a3b8' },
    status: { Open: '#10b981', 'In Progress': '#f59e0b', Closed: '#94a3b8' },
};

const PIE_COLORS = ['#3b82f6', '#ef4444', '#f59e0b', '#6b7280', '#10b981', '#f97316'];

function StatCard({ label, value, sub, accent = false }) {
    return (
        <div className={`rounded border px-5 py-4 ${accent ? 'bg-primary text-white border-primary' : 'bg-white border-slate-200'}`}>
            <p className={`text-xs uppercase tracking-wide ${accent ? 'text-white/70' : 'text-slate-500'}`}>{label}</p>
            <p className={`text-3xl font-bold mt-1 ${accent ? '' : 'text-slate-900'}`}>{value}</p>
            {sub && <p className={`text-xs mt-1 ${accent ? 'text-white/60' : 'text-slate-400'}`}>{sub}</p>}
        </div>
    );
}

function ChartCard({ title, children, className = '' }) {
    return (
        <div className={`bg-white rounded border border-slate-200 p-5 ${className}`}>
            <h3 className="text-sm font-semibold text-slate-700 mb-4">{title}</h3>
            {children}
        </div>
    );
}

function CustomTooltip({ active, payload, label }) {
    if (!active || !payload?.length) return null;
    return (
        <div className="bg-slate-900 text-white text-xs rounded px-3 py-2 shadow-lg">
            <p className="font-medium mb-1">{label}</p>
            {payload.map((entry, i) => (
                <p key={i} style={{ color: entry.color }}>
                    {entry.name}: {entry.value}
                </p>
            ))}
        </div>
    );
}

export default function AnalyticsDashboard() {
    const [data, setData] = useState([]);
    const [loading, setLoading] = useState(true);
    const [range, setRange] = useState('30d');

    const fetchData = useCallback(async () => {
        setLoading(true);

        let query = supabase
            .from('escalations')
            .select('*')
            .order('created_at', { ascending: true });

        // Date filter
        const now = new Date();
        let from = new Date();
        if (range === '7d') from.setDate(now.getDate() - 7);
        else if (range === '30d') from.setDate(now.getDate() - 30);
        else if (range === '90d') from.setDate(now.getDate() - 90);
        else from = null;

        if (from) {
            query = query.gte('created_at', from.toISOString());
        }

        const { data: rows, error } = await query;

        if (!error && rows) {
            setData(rows);
        }
        setLoading(false);
    }, [range]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    // ── Computed metrics ──

    const total = data.length;
    const open = data.filter(d => d.status === 'Open').length;
    const inProgress = data.filter(d => d.status === 'In Progress').length;
    const closed = data.filter(d => d.status === 'Closed').length;

    // Average resolution time (for closed tickets with resolved_at)
    const closedWithTime = data.filter(d => d.status === 'Closed' && d.resolved_at && d.created_at);
    const avgResolutionHrs = closedWithTime.length > 0
        ? Math.round(closedWithTime.reduce((sum, d) => {
            const diff = new Date(d.resolved_at) - new Date(d.created_at);
            return sum + diff / (1000 * 60 * 60);
        }, 0) / closedWithTime.length)
        : null;

    // Average sentiment score
    const withSentiment = data.filter(d => d.sentiment_score != null);
    const avgSentiment = withSentiment.length > 0
        ? (withSentiment.reduce((sum, d) => sum + Number(d.sentiment_score), 0) / withSentiment.length).toFixed(2)
        : null;

    // ── Chart data ──

    // Escalations over time (by day)
    const byDay = {};
    data.forEach(d => {
        if (!d.created_at) return;
        const day = d.created_at.split('T')[0];
        byDay[day] = (byDay[day] || 0) + 1;
    });
    const timelineData = Object.entries(byDay)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, count]) => ({
            date: new Date(date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
            count
        }));

    // By category
    const byCategory = {};
    data.forEach(d => {
        const cat = d.category || 'other';
        byCategory[cat] = (byCategory[cat] || 0) + 1;
    });
    const categoryData = Object.entries(byCategory).map(([name, value]) => ({ name, value }));

    // By status
    const statusData = [
        { name: 'Open', value: open },
        { name: 'In Progress', value: inProgress },
        { name: 'Closed', value: closed },
    ].filter(d => d.value > 0);

    // By sentiment
    const bySentiment = {};
    data.forEach(d => {
        if (!d.sentiment) return;
        bySentiment[d.sentiment] = (bySentiment[d.sentiment] || 0) + 1;
    });
    const sentimentData = Object.entries(bySentiment).map(([name, value]) => ({ name, value }));

    // By priority
    const byPriority = {};
    data.forEach(d => {
        const p = d.priority || 'normal';
        byPriority[p] = (byPriority[p] || 0) + 1;
    });
    const priorityData = Object.entries(byPriority)
        .map(([name, value]) => ({ name, value }))
        .sort((a, b) => {
            const order = { urgent: 0, high: 1, normal: 2, low: 3 };
            return (order[a.name] ?? 4) - (order[b.name] ?? 4);
        });

    // Sentiment trend over time
    const sentimentByDay = {};
    data.forEach(d => {
        if (!d.created_at || d.sentiment_score == null) return;
        const day = d.created_at.split('T')[0];
        if (!sentimentByDay[day]) sentimentByDay[day] = { total: 0, count: 0 };
        sentimentByDay[day].total += Number(d.sentiment_score);
        sentimentByDay[day].count += 1;
    });
    const sentimentTrend = Object.entries(sentimentByDay)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, { total, count }]) => ({
            date: new Date(date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
            score: Number((total / count).toFixed(2)),
        }));

    // Top escalation reasons (word frequency from categories)
    const topUsers = {};
    data.forEach(d => {
        const name = d.user_name || 'Unknown';
        topUsers[name] = (topUsers[name] || 0) + 1;
    });
    const topUsersData = Object.entries(topUsers)
        .sort(([, a], [, b]) => b - a)
        .slice(0, 5)
        .map(([name, count]) => ({ name, count }));

    if (loading) {
        return (
            <div className="min-h-screen bg-slate-50 flex items-center justify-center">
                <p className="text-slate-400 text-sm">Loading analytics...</p>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-slate-50">
            {/* Header */}
            <div className="bg-white border-b border-slate-200">
                <div className="max-w-7xl mx-auto px-6 py-5 flex items-center justify-between">
                    <div>
                        <h1 className="text-xl font-bold text-slate-900 tracking-tight">Analytics</h1>
                        <p className="text-sm text-slate-500 mt-0.5">Escalation insights & trends</p>
                    </div>
                    <div className="flex items-center gap-1 bg-slate-100 rounded p-0.5">
                        {[
                            { id: '7d', label: '7 days' },
                            { id: '30d', label: '30 days' },
                            { id: '90d', label: '90 days' },
                            { id: 'all', label: 'All time' },
                        ].map(r => (
                            <button
                                key={r.id}
                                onClick={() => setRange(r.id)}
                                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${range === r.id
                                        ? 'bg-white text-slate-900 shadow-sm'
                                        : 'text-slate-500 hover:text-slate-700'
                                    }`}
                            >
                                {r.label}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            <div className="max-w-7xl mx-auto px-6 py-6 space-y-6">
                {/* Stat Cards */}
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
                    <StatCard label="Total Escalations" value={total} accent />
                    <StatCard label="Open" value={open} sub={total > 0 ? `${Math.round(open / total * 100)}%` : ''} />
                    <StatCard label="In Progress" value={inProgress} />
                    <StatCard label="Closed" value={closed} sub={total > 0 ? `${Math.round(closed / total * 100)}% resolved` : ''} />
                    <StatCard label="Avg Resolution" value={avgResolutionHrs != null ? `${avgResolutionHrs}h` : '—'} sub="hours to close" />
                    <StatCard label="Avg Sentiment" value={avgSentiment || '—'} sub="0 = negative, 1 = positive" />
                </div>

                {/* Row 1: Timeline + Status */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    <ChartCard title="Escalations Over Time" className="lg:col-span-2">
                        {timelineData.length > 0 ? (
                            <ResponsiveContainer width="100%" height={240}>
                                <AreaChart data={timelineData}>
                                    <defs>
                                        <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.2} />
                                            <stop offset="100%" stopColor="#3b82f6" stopOpacity={0} />
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#94a3b8' }} />
                                    <Tooltip content={<CustomTooltip />} />
                                    <Area type="monotone" dataKey="count" name="Escalations" stroke="#3b82f6" fill="url(#areaGrad)" strokeWidth={2} />
                                </AreaChart>
                            </ResponsiveContainer>
                        ) : (
                            <p className="text-sm text-slate-400 py-12 text-center">No data for this period</p>
                        )}
                    </ChartCard>

                    <ChartCard title="By Status">
                        {statusData.length > 0 ? (
                            <ResponsiveContainer width="100%" height={240}>
                                <PieChart>
                                    <Pie
                                        data={statusData}
                                        cx="50%" cy="50%"
                                        innerRadius={50} outerRadius={80}
                                        paddingAngle={3}
                                        dataKey="value"
                                    >
                                        {statusData.map((entry) => (
                                            <Cell key={entry.name} fill={COLORS.status[entry.name] || '#6b7280'} />
                                        ))}
                                    </Pie>
                                    <Tooltip content={<CustomTooltip />} />
                                    <Legend iconType="circle" wrapperStyle={{ fontSize: '12px' }} />
                                </PieChart>
                            </ResponsiveContainer>
                        ) : (
                            <p className="text-sm text-slate-400 py-12 text-center">No data</p>
                        )}
                    </ChartCard>
                </div>

                {/* Row 2: Category + Priority + Sentiment breakdown */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <ChartCard title="By Category">
                        {categoryData.length > 0 ? (
                            <ResponsiveContainer width="100%" height={220}>
                                <BarChart data={categoryData} layout="vertical">
                                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#94a3b8' }} />
                                    <YAxis type="category" dataKey="name" tick={{ fontSize: 11, fill: '#94a3b8' }} width={80} />
                                    <Tooltip content={<CustomTooltip />} />
                                    <Bar dataKey="value" name="Count" radius={[0, 4, 4, 0]}>
                                        {categoryData.map((entry) => (
                                            <Cell key={entry.name} fill={COLORS.category[entry.name] || '#6b7280'} />
                                        ))}
                                    </Bar>
                                </BarChart>
                            </ResponsiveContainer>
                        ) : (
                            <p className="text-sm text-slate-400 py-12 text-center">No data</p>
                        )}
                    </ChartCard>

                    <ChartCard title="By Priority">
                        {priorityData.length > 0 ? (
                            <ResponsiveContainer width="100%" height={220}>
                                <BarChart data={priorityData}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#94a3b8' }} />
                                    <Tooltip content={<CustomTooltip />} />
                                    <Bar dataKey="value" name="Count" radius={[4, 4, 0, 0]}>
                                        {priorityData.map((entry) => (
                                            <Cell key={entry.name} fill={COLORS.priority[entry.name] || '#6b7280'} />
                                        ))}
                                    </Bar>
                                </BarChart>
                            </ResponsiveContainer>
                        ) : (
                            <p className="text-sm text-slate-400 py-12 text-center">No data</p>
                        )}
                    </ChartCard>

                    <ChartCard title="By Sentiment">
                        {sentimentData.length > 0 ? (
                            <ResponsiveContainer width="100%" height={220}>
                                <PieChart>
                                    <Pie
                                        data={sentimentData}
                                        cx="50%" cy="50%"
                                        outerRadius={70}
                                        dataKey="value"
                                        label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                                    >
                                        {sentimentData.map((entry) => (
                                            <Cell key={entry.name} fill={COLORS.sentiment[entry.name] || '#6b7280'} />
                                        ))}
                                    </Pie>
                                    <Tooltip content={<CustomTooltip />} />
                                </PieChart>
                            </ResponsiveContainer>
                        ) : (
                            <p className="text-sm text-slate-400 py-12 text-center">No data</p>
                        )}
                    </ChartCard>
                </div>

                {/* Row 3: Sentiment trend + Top users */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    <ChartCard title="Sentiment Trend" className="lg:col-span-2">
                        {sentimentTrend.length > 1 ? (
                            <ResponsiveContainer width="100%" height={220}>
                                <LineChart data={sentimentTrend}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                                    <YAxis domain={[0, 1]} tick={{ fontSize: 11, fill: '#94a3b8' }} />
                                    <Tooltip content={<CustomTooltip />} />
                                    <Line
                                        type="monotone" dataKey="score" name="Avg Sentiment"
                                        stroke="#10b981" strokeWidth={2} dot={{ r: 3, fill: '#10b981' }}
                                    />
                                </LineChart>
                            </ResponsiveContainer>
                        ) : (
                            <p className="text-sm text-slate-400 py-12 text-center">Not enough data for trend</p>
                        )}
                    </ChartCard>

                    <ChartCard title="Top Escalated Users">
                        {topUsersData.length > 0 ? (
                            <div className="space-y-3">
                                {topUsersData.map((user, i) => (
                                    <div key={user.name} className="flex items-center gap-3">
                                        <span className="w-5 h-5 rounded-full bg-slate-200 text-slate-600 text-xs font-bold flex items-center justify-center flex-shrink-0">
                                            {i + 1}
                                        </span>
                                        <div className="flex-1 min-w-0">
                                            <p className="text-sm font-medium text-slate-700 truncate">{user.name}</p>
                                            <div className="w-full bg-slate-100 rounded-full h-1.5 mt-1">
                                                <div
                                                    className="bg-primary h-1.5 rounded-full"
                                                    style={{ width: `${(user.count / topUsersData[0].count) * 100}%` }}
                                                />
                                            </div>
                                        </div>
                                        <span className="text-xs font-mono text-slate-500 flex-shrink-0">{user.count}</span>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p className="text-sm text-slate-400 py-12 text-center">No data</p>
                        )}
                    </ChartCard>
                </div>
            </div>
        </div>
    );
}