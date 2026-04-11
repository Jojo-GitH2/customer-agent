import { useState, useEffect } from 'react';
import { supabase } from './supabaseClient.js';
import LoginForm from './components/LoginForm.jsx';
import Dashboard from './components/Dashboard.jsx';
import EscalationDashboard from './components/EscalationDashboard.jsx';
import SupportWidget from './components/SupportWidget.jsx';
import AnalyticsDashboard from './components/AnalyticsDashboard.jsx';

export default function App() {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState('home');

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });

    return () => subscription.unsubscribe();
  }, []);

  if (loading) return null;
  if (!session) return <LoginForm />;

  return (
    <div>
      {/* Navigation */}
      <nav className="bg-white border-b border-slate-200 px-6 py-3 flex items-center gap-4">
        <span className="font-bold text-slate-900 mr-6">RelayPay</span>
        {[
          { id: 'home', label: 'Home' },
          { id: 'escalations', label: 'Escalations' },
          { id: 'history', label: 'My Calls' },
          { id: 'analytics', label: 'Analytics' }
        ].map(item => (
          <button
            key={item.id}
            onClick={() => setPage(item.id)}
            className={`text-sm font-medium px-3 py-1.5 rounded transition-colors ${page === item.id
                ? 'bg-primary text-white'
                : 'text-slate-600 hover:bg-slate-100'
              }`}
          >
            {item.label}
          </button>
        ))}
        <button
          onClick={() => supabase.auth.signOut()}
          className="ml-auto text-sm text-slate-500 hover:text-red-500"
        >
          Sign out
        </button>
      </nav>

      {/* Pages */}
      {page === 'home' && <Dashboard session={session} />}
      {page === 'escalations' && <EscalationDashboard session={session} />}
      {page === 'history' && <EscalationDashboard session={session} defaultTab="Call History" />}
      {page === 'analytics' && <AnalyticsDashboard />}

      {/* Support widget floats on every page */}
      <SupportWidget session={session} />
    </div>
  );
}