import React, { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';

const ACCENT = '#E37F1C';
const MAGENTA = '#CE261E';
const AMBER = '#F5E711';
const BLUE = '#177FE1';
const SUCCESS = '#0A9D23';
const MUTED = '#B3A68F';

const Icon = {
  Collections: (p) => (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" {...p}>
      <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  Pending: (p) => (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" {...p}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  Collected: (p) => (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" {...p}>
      <path d="M20 6L9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  Rate: (p) => (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" {...p}>
      <path d="M4 20V10M11 20V4M18 20v-7" strokeLinecap="round" />
    </svg>
  ),
  Contribution: (p) => (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" {...p}>
      <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  Penalty: (p) => (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" {...p}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v4M12 16h.01" strokeLinecap="round" />
    </svg>
  ),
};

function formatCurrency(amount) {
  return `₱${Number(amount).toLocaleString()}`;
}

function formatRelativeTime(dateString) {
  const date = new Date(dateString);
  const now = new Date();
  const diffInSeconds = Math.floor((now - date) / 1000);

  if (diffInSeconds < 60) return 'just now';
  if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)} min ago`;
  if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)} hrs ago`;
  if (diffInSeconds < 604800) return `${Math.floor(diffInSeconds / 86400)} day${Math.floor(diffInSeconds / 86400) > 1 ? 's' : ''} ago`;
  
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export default function TreasurerDashboard() {
  const { user } = useAuth();
  const [summary, setSummary] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const [summaryData, transactionsData] = await Promise.all([
          api.treasurerDashboardSummary(),
          api.treasurerRecentTransactions(10)
        ]);
        setSummary(summaryData);
        setTransactions(transactionsData.transactions);
      } catch (e) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    };

    load();
    const interval = setInterval(load, 30000);
    window.addEventListener('focus', load);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', load);
    };
  }, []);

  const statCards = summary ? [
    { label: 'Total Collections', value: formatCurrency(summary.totalCollections), color: ACCENT, icon: Icon.Collections },
    { label: 'Pending Payments', value: formatCurrency(summary.pendingAmount), color: MAGENTA, icon: Icon.Pending },
    { label: 'Collected This Month', value: formatCurrency(summary.thisMonthCollections), color: SUCCESS, icon: Icon.Collected },
    { label: 'Collection Rate', value: `${summary.collectionRate}%`, color: BLUE, icon: Icon.Rate },
  ] : [];

  if (loading) {
    return (
      <div style={{ padding: '24px 32px', maxWidth: 1240, margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 200 }}>
          <div style={{ 
            width: 44, height: 44, border: '4px solid var(--ivgva-border-strong)', 
            borderTopColor: ACCENT, borderRadius: '50%', animation: 'spin 0.8s linear infinite' 
          }} />
        </div>
      </div>
    );
  }

  return (
    <div style={{ padding: '24px 32px 64px', maxWidth: 1240, margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <div>
          <h1 style={{ margin: 0 }}>Dashboard</h1>
        </div>
      </div>

      {error && <p style={{ color: 'var(--ivgva-danger)' }}>{error}</p>}

      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
        gap: 14,
        marginBottom: 24,
      }}>
        {statCards.map((stat) => (
          <div key={stat.label} className="card-subtle" style={{
            padding: '18px 20px', display: 'flex', alignItems: 'center', gap: 16,
            borderTop: `3px solid ${stat.color}`,
            background: `linear-gradient(180deg, ${stat.color}1f, var(--ivgva-panel) 65%)`,
          }}>
            <div style={{
              width: 44, height: 44, borderRadius: 12, flexShrink: 0,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: `${stat.color}26`, color: stat.color,
            }}>
              <stat.icon />
            </div>
            <div>
              <p style={{ margin: 0, fontSize: 13, color: MUTED }}>{stat.label}</p>
              <p style={{ margin: '2px 0 0', fontSize: 28, fontWeight: 650, color: stat.color, fontFamily: 'var(--font-display)' }}>
                {stat.value}
              </p>
            </div>
          </div>
        ))}
      </div>

      <h3>Recent Transactions</h3>
      <div className="card" style={{ padding: 0 }}>
        {transactions.length === 0 ? (
          <div style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
            textAlign: 'center', padding: '40px 24px', minHeight: 220, color: MUTED,
          }}>
            <div style={{
              width: 64, height: 64, borderRadius: '50%', background: `${BLUE}22`,
              display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 14,
              color: BLUE,
            }}>
              <Icon.Collections />
            </div>
            <p style={{ margin: 0, fontWeight: 600, color: 'var(--ivgva-navy)', fontSize: 15 }}>No transactions yet</p>
            <p style={{ margin: '6px 0 0', fontSize: 13, maxWidth: 280 }}>
              Recent contributions and penalty payments will appear here.
            </p>
          </div>
        ) : (
          transactions.map((t) => (
            <div key={`${t.type}-${t.id}`} style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              padding: '14px 16px', borderBottom: '1px solid var(--ivgva-border)',
              borderLeft: `3px solid ${t.type === 'contribution' ? SUCCESS : BLUE}`,
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{
                  width: 32, height: 32, borderRadius: 8, flexShrink: 0,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: t.type === 'contribution' ? `${SUCCESS}26` : `${BLUE}26`,
                  color: t.type === 'contribution' ? SUCCESS : BLUE,
                }}>
                  {t.type === 'contribution' ? <Icon.Contribution /> : <Icon.Penalty />}
                </div>
                <div>
                  <strong style={{ fontSize: 14 }}>{t.memberName}</strong>
                  <p style={{ margin: '2px 0 0', fontSize: 12, color: MUTED }}>
                    {t.type === 'contribution' ? 'Contribution' : 'Penalty Payment'}
                    {t.purpose && ` • ${t.purpose}`}
                  </p>
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <p style={{ margin: 0, fontSize: 15, fontWeight: 650, color: 'var(--ivgva-navy)' }}>
                  {formatCurrency(t.amount)}
                </p>
                <p style={{ margin: '2px 0 0', fontSize: 12, color: MUTED }}>
                  {formatRelativeTime(t.createdAt)}
                </p>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
