import { supabase } from '../supabaseClient.js';
import SupportWidget from './SupportWidget.jsx';

const NAV_ITEMS = [
  { label: 'Home', active: true },
  { label: 'Invoices', active: false },
  { label: 'Payouts', active: false },
  { label: 'Settings', active: false },
];

const TRANSACTIONS = [
  { date: 'Oct 24, 2026', desc: 'Acme Corp Invoice #1204', amount: '+$14,500.00', status: 'Completed' },
  { date: 'Oct 23, 2026', desc: 'Stripe Payout', amount: '-$2,400.00', status: 'Completed' },
  { date: 'Oct 21, 2026', desc: 'Globex Inc Refund', amount: '-$450.00', status: 'Pending' },
];

export default function Dashboard({ session }) {
  const handleSignOut = async () => {
    await supabase.auth.signOut();
  };

  return (
    <div className="flex h-screen w-full bg-slate-50 text-slate-800 font-sans">
      {/* Sidebar */}
      <aside className="w-64 bg-primary flex flex-col shrink-0">
        <div className="p-6 flex items-center border-b border-slate-800">
          <img
            src="/assets/images/RelayPay-Logo.png"
            alt="RelayPay"
            className="h-6 brightness-0 invert"
          />
        </div>
        <nav className="flex-1 px-4 py-6 space-y-1">
          {NAV_ITEMS.map((item) => (
            <a
              key={item.label}
              href="#"
              className={`block px-3 py-2 rounded-sm text-sm font-medium transition-colors ${
                item.active
                  ? 'bg-slate-800/50 text-white'
                  : 'text-slate-300 hover:bg-slate-800/30'
              }`}
            >
              {item.label}
            </a>
          ))}
        </nav>
        <div className="p-4 border-t border-slate-800">
          <button
            onClick={handleSignOut}
            className="w-full text-left px-3 py-2 text-sm text-slate-400 hover:text-white transition-colors"
          >
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col overflow-y-auto">
        <header className="bg-white border-b border-slate-200 px-8 py-5 flex justify-between items-center">
          <h1 className="text-lg font-medium text-slate-800">Dashboard</h1>
          <div className="text-sm text-slate-500">
            Available Balance:
            <span className="font-semibold text-slate-800 ml-2">$142,500.00</span>
          </div>
        </header>
        <div className="p-8 flex-1">
          <h2 className="text-sm font-medium text-slate-800 mb-4">Recent Transactions</h2>
          <div className="bg-white border border-slate-200">
            <table className="w-full text-left text-sm text-slate-600">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-xs">
                <tr>
                  <th className="px-6 py-3 font-medium">Date</th>
                  <th className="px-6 py-3 font-medium">Description</th>
                  <th className="px-6 py-3 font-medium">Amount</th>
                  <th className="px-6 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {TRANSACTIONS.map((tx, i) => (
                  <tr
                    key={i}
                    className={i < TRANSACTIONS.length - 1 ? 'border-b border-slate-100' : ''}
                  >
                    <td className="px-6 py-4">{tx.date}</td>
                    <td className="px-6 py-4">{tx.desc}</td>
                    <td className="px-6 py-4 text-slate-800 font-medium">{tx.amount}</td>
                    <td className="px-6 py-4">
                      <span
                        className={`px-2 py-1 text-xs font-medium rounded-sm border ${
                          tx.status === 'Completed'
                            ? 'bg-slate-100 text-slate-700 border-slate-200'
                            : 'bg-slate-50 text-slate-500 border-slate-200 border-dashed'
                        }`}
                      >
                        {tx.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      <SupportWidget session={session} />
    </div>
  );
}
