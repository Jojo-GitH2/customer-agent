import { useState } from 'react';
import { supabase } from '../supabaseClient.js';

export default function LoginForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    const { error } = await supabase.auth.signInWithPassword({ email, password });

    if (error) {
      setError(error.message);
    }
    setSubmitting(false);
  };

  return (
    <div className="flex items-center justify-center h-screen w-full bg-white">
      <div className="border border-slate-200 p-8 w-full max-w-[400px]">
        <div className="flex justify-center mb-6">
          <img src="/assets/images/RelayPay-Logo.png" alt="RelayPay" className="h-8" />
        </div>
        <h2 className="text-lg font-medium text-center text-slate-800 mb-6">
          Secure Login
        </h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex flex-col space-y-1">
            <label className="text-xs font-medium text-slate-500 uppercase tracking-wide">
              Enterprise Email
            </label>
            <input
              type="email"
              required
              placeholder="name@relaypay.io"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-primary"
            />
          </div>
          <div className="flex flex-col space-y-1">
            <label className="text-xs font-medium text-slate-500 uppercase tracking-wide">
              Password
            </label>
            <input
              type="password"
              required
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-primary"
            />
          </div>
          {error && <p className="text-red-600 text-xs">{error}</p>}
          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-primary text-white py-2 text-sm font-medium hover:bg-slate-800 transition-colors disabled:opacity-50"
          >
            {submitting ? 'Authenticating...' : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
}
