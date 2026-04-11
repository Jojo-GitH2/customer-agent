import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../supabaseClient';


const TABS = ['Escalations', 'Call History'];
const STATUSES = ['Open', 'In Progress', 'Closed'];
const CATEGORIES = ['all', 'compliance', 'account', 'dispute', 'other'];
const SENTIMENTS = { positive: '😊', neutral: '😐', negative: '😟', frustrated: '😤' };
const PRIORITIES = {
  urgent: 'bg-red-100 text-red-800 border-red-200',
  high: 'bg-orange-100 text-orange-800 border-orange-200',
  normal: 'bg-blue-100 text-blue-800 border-blue-200',
  low: 'bg-slate-100 text-slate-600 border-slate-200',
};

function Badge({ children, className = '' }) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 text-xs font-medium border rounded ${className}`}>
      {children}
    </span>
  );
}

function StatusDropdown({ currentStatus, onUpdate, ticketId }) {
  const [updating, setUpdating] = useState(false);

  const handleChange = async (e) => {
    const newStatus = e.target.value;
    if (newStatus === currentStatus) return;

    setUpdating(true);
    const updateData = { status: newStatus };

    if (newStatus === 'Closed') {
      updateData.resolved_at = new Date().toISOString();
    }

    const { error } = await supabase
      .from('escalations')
      .update(updateData)
      .eq('escalation_id', ticketId);

    if (!error) {
      onUpdate(ticketId, newStatus);
    }
    setUpdating(false);
  };

  return (
    <select
      value={currentStatus}
      onChange={handleChange}
      disabled={updating}
      aria-label={`Status for ticket ${ticketId}`}
      className={`text-xs font-medium px-2 py-1 rounded border cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/50 ${
        currentStatus === 'Open' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
        currentStatus === 'In Progress' ? 'bg-amber-50 text-amber-700 border-amber-200' :
        'bg-slate-100 text-slate-500 border-slate-200'
      } ${updating ? 'opacity-50' : ''}`}
    >
      {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
    </select>
  );
}

function ExpandedRow({ ticket }) {
  return (
    <tr>
      <td colSpan={8} className="px-5 py-4 bg-slate-50/80 border-b border-slate-100">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <div>
            <h4 className="font-semibold text-slate-700 mb-1">Escalation Reason</h4>
            <p className="text-slate-600 leading-relaxed">{ticket.escalation_reason || '—'}</p>
          </div>
          <div>
            <h4 className="font-semibold text-slate-700 mb-1">Details</h4>
            <div className="space-y-1 text-slate-600">
              <p><span className="text-slate-400">Email:</span> {ticket.user_email || 'N/A'}</p>
              <p><span className="text-slate-400">User ID:</span> {ticket.user_id || 'N/A'}</p>
              <p><span className="text-slate-400">Calendar Event:</span> {ticket.google_event_id ? 'Booked' : 'None'}</p>
              {ticket.resolved_at && (
                <p><span className="text-slate-400">Resolved:</span> {new Date(ticket.resolved_at).toLocaleString()}</p>
              )}
            </div>
          </div>
          {ticket.Transcript_Summary && (
            <div className="md:col-span-2">
              <h4 className="font-semibold text-slate-700 mb-1">Transcript</h4>
              <pre className="text-xs text-slate-600 bg-white border border-slate-200 rounded p-3 max-h-48 overflow-y-auto whitespace-pre-wrap font-mono leading-relaxed">
                {ticket.Transcript_Summary}
              </pre>
            </div>
          )}
        </div>
      </td>
    </tr>
  );
}

export default function EscalationDashboard({ session, defaultTab })  {
  const [activeTab, setActiveTab] = useState(defaultTab || 'Escalations');
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState(null);
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterCategory, setFilterCategory] = useState('all');
  const [searchEmail, setSearchEmail] = useState('');
  const [dateRange, setDateRange] = useState({ from: '', to: '' });
  const debounceRef = useRef(null);

  const fetchTickets = useCallback(async () => {
    setLoading(true);

    let query = supabase
      .from('escalations')
      .select('*')
      .order('created_at', { ascending: false });

    // Apply filters
    if (filterStatus !== 'all') {
      query = query.eq('status', filterStatus);
    }
    if (filterCategory !== 'all') {
      query = query.eq('category', filterCategory);
    }
    if (searchEmail.trim()) {
      query = query.ilike('user_email', `%${searchEmail.trim()}%`);
    }
    if (dateRange.from) {
      query = query.gte('created_at', dateRange.from);
    }
    if (dateRange.to) {
      query = query.lte('created_at', dateRange.to + 'T23:59:59');
    }

    // For Call History tab, filter by current user
    // For Call History tab, filter by current user
    if (activeTab === 'Call History' && session?.user?.id) {
      query = query.or(`user_id.eq.${session.user.id},user_email.eq.${session.user.email}`);
    }

    const { data, error } = await query.limit(100);

    if (!error && data) {
      setTickets(data);
    }
    setLoading(false);
  }, [filterStatus, filterCategory, searchEmail, dateRange, activeTab, session]);

  useEffect(() => {
    // Debounce search
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      fetchTickets();
    }, 300);

    return () => clearTimeout(debounceRef.current);
  }, [fetchTickets]);

  const handleStatusUpdate = (ticketId, newStatus) => {
    setTickets(prev =>
      prev.map(t =>
        t.escalation_id === ticketId
          ? { ...t, status: newStatus, resolved_at: newStatus === 'Closed' ? new Date().toISOString() : t.resolved_at }
          : t
      )
    );
  };

  const toggleExpand = (id) => {
    setExpandedId(prev => prev === id ? null : id);
  };

  // Stats
  const stats = {
    total: tickets.length,
    open: tickets.filter(t => t.status === 'Open').length,
    inProgress: tickets.filter(t => t.status === 'In Progress').length,
    closed: tickets.filter(t => t.status === 'Closed').length,
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <div className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 py-5">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-xl font-bold text-slate-900 tracking-tight">
                RelayPay Support
              </h1>
              <p className="text-sm text-slate-500 mt-0.5">Escalation management & call history</p>
            </div>
            <div className="flex items-center gap-2">
              {TABS.map(tab => (
                <button
                  key={tab}
                  onClick={() => {
                    setActiveTab(tab);
                    setExpandedId(null);
                  }}
                  className={`px-4 py-2 text-sm font-medium rounded transition-colors focus:outline-none focus:ring-2 focus:ring-primary/50 ${
                    activeTab === tab
                      ? 'bg-primary text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-6">
        {/* Stat Cards */}
        <div className="grid grid-cols-4 gap-4 mb-6">
          {[
            { label: 'Total', value: stats.total, color: 'text-slate-900' },
            { label: 'Open', value: stats.open, color: 'text-emerald-600' },
            { label: 'In Progress', value: stats.inProgress, color: 'text-amber-600' },
            { label: 'Closed', value: stats.closed, color: 'text-slate-400' },
          ].map(stat => (
            <div key={stat.label} className="bg-white rounded border border-slate-200 px-4 py-3">
              <p className="text-xs text-slate-500 uppercase tracking-wide">{stat.label}</p>
              <p className={`text-2xl font-bold mt-1 ${stat.color}`}>{stat.value}</p>
            </div>
          ))}
        </div>

        {/* Filters */}
        <div className="bg-white rounded border border-slate-200 px-4 py-3 mb-4 flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label className="text-xs text-slate-500 uppercase tracking-wide">Status</label>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="text-sm border border-slate-200 rounded px-2 py-1 focus:outline-none focus:ring-2 focus:ring-primary/50"
            >
              <option value="all">All</option>
              {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs text-slate-500 uppercase tracking-wide">Category</label>
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="text-sm border border-slate-200 rounded px-2 py-1 focus:outline-none focus:ring-2 focus:ring-primary/50"
            >
              {CATEGORIES.map(c => (
                <option key={c} value={c}>{c === 'all' ? 'All' : c.charAt(0).toUpperCase() + c.slice(1)}</option>
              ))}
            </select>
          </div>

          {activeTab === 'Escalations' && (
            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-500 uppercase tracking-wide">Email</label>
              <input
                type="text"
                value={searchEmail}
                onChange={(e) => setSearchEmail(e.target.value)}
                placeholder="Search by email..."
                className="text-sm border border-slate-200 rounded px-2 py-1 w-48 focus:outline-none focus:ring-2 focus:ring-primary/50"
              />
            </div>
          )}

          <div className="flex items-center gap-2">
            <label className="text-xs text-slate-500 uppercase tracking-wide">From</label>
            <input
              type="date"
              value={dateRange.from}
              onChange={(e) => setDateRange(prev => ({ ...prev, from: e.target.value }))}
              className="text-sm border border-slate-200 rounded px-2 py-1 focus:outline-none focus:ring-2 focus:ring-primary/50"
            />
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs text-slate-500 uppercase tracking-wide">To</label>
            <input
              type="date"
              value={dateRange.to}
              onChange={(e) => setDateRange(prev => ({ ...prev, to: e.target.value }))}
              className="text-sm border border-slate-200 rounded px-2 py-1 focus:outline-none focus:ring-2 focus:ring-primary/50"
            />
          </div>

          {(filterStatus !== 'all' || filterCategory !== 'all' || searchEmail || dateRange.from || dateRange.to) && (
            <button
              onClick={() => {
                setFilterStatus('all');
                setFilterCategory('all');
                setSearchEmail('');
                setDateRange({ from: '', to: '' });
              }}
              className="text-xs text-red-500 hover:text-red-700 font-medium ml-auto"
            >
              Clear filters
            </button>
          )}
        </div>

        {/* Table */}
        <div className="bg-white rounded border border-slate-200 overflow-hidden">
          {loading ? (
            <div className="px-6 py-12 text-center text-slate-400 text-sm">Loading escalations...</div>
          ) : tickets.length === 0 ? (
            <div className="px-6 py-12 text-center text-slate-400 text-sm">
              {activeTab === 'Call History'
                ? 'No call history found for your account.'
                : 'No escalations match your filters.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm" role="grid">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/50">
                    <th className="text-left px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Ticket</th>
                    <th className="text-left px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">User</th>
                    <th className="text-left px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Category</th>
                    <th className="text-left px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Priority</th>
                    <th className="text-left px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Sentiment</th>
                    <th className="text-left px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Appointment</th>
                    <th className="text-left px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Status</th>
                    <th className="text-left px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Created</th>
                  </tr>
                </thead>
                <tbody>
                  {tickets.map(ticket => (
                    <>
                      <tr
                        key={ticket.escalation_id}
                        onClick={() => toggleExpand(ticket.escalation_id)}
                        className={`border-b border-slate-100 cursor-pointer transition-colors hover:bg-slate-50 ${
                          expandedId === ticket.escalation_id ? 'bg-slate-50' : ''
                        }`}
                        role="row"
                        aria-expanded={expandedId === ticket.escalation_id}
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            toggleExpand(ticket.escalation_id);
                          }
                        }}
                      >
                        <td className="px-5 py-3">
                          <span className="font-mono text-xs font-bold text-primary">
                            {ticket.ticket_id || `#${ticket.escalation_id}`}
                          </span>
                        </td>
                        <td className="px-5 py-3">
                          <div>
                            <p className="font-medium text-slate-800">{ticket.user_name || 'Unknown'}</p>
                            <p className="text-xs text-slate-400">{ticket.user_email || ''}</p>
                          </div>
                        </td>
                        <td className="px-5 py-3">
                          <Badge className="bg-slate-50 text-slate-600 border-slate-200">
                            {ticket.category || 'other'}
                          </Badge>
                        </td>
                        <td className="px-5 py-3">
                          <Badge className={PRIORITIES[ticket.priority] || PRIORITIES.normal}>
                            {ticket.priority || 'normal'}
                          </Badge>
                        </td>
                        <td className="px-5 py-3">
                          {ticket.sentiment ? (
                            <span title={`${ticket.sentiment} (${ticket.sentiment_score})`}>
                              {SENTIMENTS[ticket.sentiment] || '—'}{' '}
                              <span className="text-xs text-slate-400">{ticket.sentiment_score}</span>
                            </span>
                          ) : '—'}
                        </td>
                        <td className="px-5 py-3 text-xs text-slate-600">
                          {ticket.Appointment_Time
                            ? new Date(ticket.Appointment_Time).toLocaleString(undefined, {
                                month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'
                              })
                            : '—'}
                        </td>
                        <td className="px-5 py-3" onClick={(e) => e.stopPropagation()}>
                          <StatusDropdown
                            currentStatus={ticket.status || 'Open'}
                            onUpdate={handleStatusUpdate}
                            ticketId={ticket.escalation_id}
                          />
                        </td>
                        <td className="px-5 py-3 text-xs text-slate-400">
                          {ticket.created_at
                            ? new Date(ticket.created_at).toLocaleString(undefined, {
                                month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'
                              })
                            : '—'}
                        </td>
                      </tr>
                      {expandedId === ticket.escalation_id && (
                        <ExpandedRow key={`exp-${ticket.escalation_id}`} ticket={ticket} />
                      )}
                    </>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}