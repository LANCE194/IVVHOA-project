import React, { useEffect, useState, useMemo } from 'react';
import { api } from '../api/client.js';
import ChartWidget from '../components/ChartWidget.jsx';

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

const PIE_COLORS = ['var(--ivgva-success)', 'var(--ivgva-warning)', 'var(--ivgva-danger)', 'var(--ivgva-purple)', '#177FE1', '#82A8AC'];

const AnalyticsStyles = () => (
  <style>{`
    @keyframes ivgva-rise-in {
      from { opacity: 0; transform: translateY(14px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes ivgva-count-pop {
      0%   { transform: scale(0.85); opacity: 0; }
      60%  { transform: scale(1.05); opacity: 1; }
      100% { transform: scale(1); }
    }
    @keyframes ivgva-pulse {
      0%, 100% { opacity: 0.4; }
      50% { opacity: 0.8; }
    }
    .ivgva-stat-card {
      animation: ivgva-rise-in 0.45s ease both;
      transition: transform 0.2s ease, box-shadow 0.2s ease;
    }
    .ivgva-stat-card:hover {
      transform: translateY(-3px);
      box-shadow: var(--ivgva-shadow-elevated);
    }
    .ivgva-stat-card:focus-within {
      outline: 2px solid var(--ivgva-purple);
      outline-offset: 2px;
    }
    .ivgva-stat-card .ivgva-stat-value {
      animation: ivgva-count-pop 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) both;
      animation-delay: 0.15s;
      display: inline-block;
    }
    .ivgva-chart-block {
      animation: ivgva-rise-in 0.5s ease both;
    }
    .ivgva-section-label {
      font-size: 12px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--ivgva-gray);
      margin: var(--space-6) 0 var(--space-3);
      padding-bottom: var(--space-2);
      border-bottom: 1px solid var(--ivgva-border);
    }
    .ivgva-select {
      color-scheme: dark;
      accent-color: var(--ivgva-purple);
    }
    .ivgva-select option {
      background-color: var(--ivgva-panel);
      color: var(--ivgva-navy);
    }
    .ivgva-select option:checked,
    .ivgva-select option:hover {
      background-color: var(--ivgva-purple);
      color: var(--ivgva-white);
    }
    .ivgva-skeleton {
      background: linear-gradient(90deg, var(--ivgva-panel) 25%, var(--ivgva-panel-hover) 50%, var(--ivgva-panel) 75%);
      background-size: 200% 100%;
      animation: ivgva-pulse 1.5s ease-in-out infinite;
      border-radius: var(--ivgva-radius-md);
    }
    .ivgva-stat-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: var(--space-3);
      margin-bottom: var(--space-2);
    }
    .ivgva-chart-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: var(--space-4);
      margin-bottom: var(--space-5);
    }
    @media (max-width: 840px) {
      .ivgva-stat-grid {
        grid-template-columns: repeat(2, 1fr);
      }
      .ivgva-chart-grid {
        grid-template-columns: 1fr;
      }
    }
    @media (max-width: 480px) {
      .ivgva-stat-grid {
        grid-template-columns: 1fr;
      }
    }
  `}</style>
);

function StatSkeleton() {
  return (
    <div className="card" style={{ textAlign: 'center', minHeight: 90 }}>
      <div className="ivgva-skeleton" style={{ width: '60%', height: 12, margin: '0 auto 8px' }} />
      <div className="ivgva-skeleton" style={{ width: '40%', height: 28, margin: '0 auto' }} />
    </div>
  );
}

function ChartSkeleton({ height = 260 }) {
  return (
    <div className="card" style={{ height, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div className="ivgva-skeleton" style={{ width: '80%', height: '60%' }} />
    </div>
  );
}

function sumStatus(rows) {
  return rows.reduce(
    (acc, r) => ({
      present: acc.present + (r.present || 0),
      late: acc.late + (r.late || 0),
      absent: acc.absent + (r.absent || 0)
    }),
    { present: 0, late: 0, absent: 0 }
  );
}

function statusPieData(totals) {
  return [
    { name: 'Present', value: totals.present, color: 'var(--ivgva-success)' },
    { name: 'Late', value: totals.late, color: 'var(--ivgva-warning)' },
    { name: 'Absent', value: totals.absent, color: 'var(--ivgva-danger)' }
  ];
}

function useYearRange() {
  const currentYear = new Date().getFullYear();
  return useMemo(() => {
    const years = [];
    for (let y = currentYear - 1; y <= currentYear + 1; y++) years.push(y);
    return years;
  }, [currentYear]);
}

export default function Analytics() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [monthly, setMonthly] = useState(null);
  const [yearly, setYearly] = useState(null);
  const [contribMonthly, setContribMonthly] = useState(null);
  const [contribYearly, setContribYearly] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  const yearOptions = useYearRange();

  useEffect(() => {
    setLoading(true);
    setError(null);
    Promise.all([
      api.analyticsMonthly(year, month),
      api.analyticsYearly(year),
      api.analyticsContributionsMonthly(year, month),
      api.analyticsContributionsYearly(year)
    ]).then(([m, y, cm, cy]) => {
      setMonthly(m);
      setYearly(y);
      setContribMonthly(cm);
      setContribYearly(cy);
    })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [year, month]);

  const yearlyChartData = yearly
    ? yearly.months.map((m) => ({ name: MONTHS[m.month - 1], rate: m.attendanceRate, present: m.present, late: m.late, absent: m.absent }))
    : [];

  const monthlyChartData = monthly
    ? monthly.sessions.map((s) => ({ name: s.session.name.slice(0, 18), present: s.present, late: s.late, absent: s.absent }))
    : [];

  const monthlyTotals = monthly ? sumStatus(monthly.sessions) : { present: 0, late: 0, absent: 0 };
  const yearlyTotals = yearly ? sumStatus(yearly.months) : { present: 0, late: 0, absent: 0 };

  const monthlyMarked = monthlyTotals.present + monthlyTotals.late + monthlyTotals.absent;
  const attendanceRate = monthlyMarked > 0
    ? Math.round(((monthlyTotals.present + monthlyTotals.late) / monthlyMarked) * 100)
    : null;

  const contribByPurpose = contribMonthly
    ? contribMonthly.byPurpose.map((p) => ({ name: p.purpose, value: p.total, count: p.count }))
    : [];

  const contribByMethod = contribMonthly
    ? contribMonthly.byMethod.map((m) => ({ name: m.method.replace('_', ' '), value: m.total, count: m.count }))
    : [];

  const contribYearlyChart = contribYearly
    ? contribYearly.months.map((m) => ({ name: MONTHS[m.month - 1], total: m.total, count: m.count }))
    : [];

  return (
    <div className="container-fluid" style={{ paddingTop: 'var(--space-6)', paddingBottom: 'var(--space-8)' }}>
      <AnalyticsStyles />
      <h1>Analytics</h1>

      <div style={{ display: 'flex', gap: 'var(--space-3)', marginBottom: 'var(--space-5)', alignItems: 'center', flexWrap: 'wrap' }}>
        <label htmlFor="analytics-year" style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>Year</label>
        <select
          id="analytics-year"
          className="input ivgva-select"
          style={{ width: 120 }}
          value={year}
          onChange={(e) => setYear(Number(e.target.value))}
        >
          {yearOptions.map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
        <label htmlFor="analytics-month" style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>Month</label>
        <select
          id="analytics-month"
          className="input ivgva-select"
          style={{ width: 140 }}
          value={month}
          onChange={(e) => setMonth(Number(e.target.value))}
        >
          {MONTHS.map((m, i) => <option key={i} value={i + 1}>{m}</option>)}
        </select>
      </div>

      {error && (
        <div role="alert" style={{ color: 'var(--ivgva-danger)', marginBottom: 'var(--space-4)', padding: 'var(--space-3)', background: 'var(--ivgva-danger-bg)', borderRadius: 'var(--ivgva-radius-md)' }}>
          {error}
        </div>
      )}

      {/* Attendance Section */}
      <div className="ivgva-section-label" role="heading" aria-level="2">Attendance</div>
      <div className="ivgva-stat-grid" role="group" aria-label="Attendance statistics">
        {loading ? (
          <>
            <StatSkeleton />
            <StatSkeleton />
            <StatSkeleton />
            <StatSkeleton />
          </>
        ) : monthly && (
          <>
            <div className="card ivgva-stat-card" style={{ textAlign: 'center', animationDelay: '0s' }}>
              <p style={{ margin: 0, fontSize: 12, color: 'var(--ivgva-gray)', textTransform: 'uppercase' }}>Active Members</p>
              <p className="ivgva-stat-value" style={{ margin: '4px 0 0', fontSize: 32, fontWeight: 700, color: 'var(--ivgva-navy)' }}>{monthly.totalMembers}</p>
            </div>
            <div className="card ivgva-stat-card" style={{ textAlign: 'center', animationDelay: '0.06s' }}>
              <p style={{ margin: 0, fontSize: 12, color: 'var(--ivgva-gray)', textTransform: 'uppercase' }}>Events This Month</p>
              <p className="ivgva-stat-value" style={{ margin: '4px 0 0', fontSize: 32, fontWeight: 700, color: 'var(--ivgva-navy)' }}>{monthly.sessions.length}</p>
            </div>
            <div className="card ivgva-stat-card" style={{ textAlign: 'center', animationDelay: '0.12s' }}>
              <p style={{ margin: 0, fontSize: 12, color: 'var(--ivgva-gray)', textTransform: 'uppercase' }}>Attendance Rate</p>
              <p className="ivgva-stat-value" style={{ margin: '4px 0 0', fontSize: 32, fontWeight: 700, color: 'var(--ivgva-success)' }}>
                {attendanceRate === null ? '—' : `${attendanceRate}%`}
              </p>
            </div>
            <div className="card ivgva-stat-card" style={{ textAlign: 'center', animationDelay: '0.18s' }}>
              <p style={{ margin: 0, fontSize: 12, color: 'var(--ivgva-gray)', textTransform: 'uppercase' }}>Penalties Charged</p>
              <p className="ivgva-stat-value" style={{ margin: '4px 0 0', fontSize: 32, fontWeight: 700, color: 'var(--ivgva-warning)' }}>₱{monthly.totalPenalties}</p>
            </div>
          </>
        )}
      </div>

      {/* Contributions Section */}
      <div className="ivgva-section-label" role="heading" aria-level="2">Contributions</div>
      <div className="ivgva-stat-grid" role="group" aria-label="Contribution statistics">
        {loading ? (
          <>
            <StatSkeleton />
            <StatSkeleton />
            <StatSkeleton />
            <StatSkeleton />
          </>
        ) : contribMonthly && (
          <>
            <div className="card ivgva-stat-card" style={{ textAlign: 'center', animationDelay: '0s' }}>
              <p style={{ margin: 0, fontSize: 12, color: 'var(--ivgva-gray)', textTransform: 'uppercase' }}>Total Raised</p>
              <p className="ivgva-stat-value" style={{ margin: '4px 0 0', fontSize: 32, fontWeight: 700, color: 'var(--ivgva-navy)' }}>₱{contribMonthly.total.toLocaleString()}</p>
            </div>
            <div className="card ivgva-stat-card" style={{ textAlign: 'center', animationDelay: '0.06s' }}>
              <p style={{ margin: 0, fontSize: 12, color: 'var(--ivgva-gray)', textTransform: 'uppercase' }}>Contributions</p>
              <p className="ivgva-stat-value" style={{ margin: '4px 0 0', fontSize: 32, fontWeight: 700, color: 'var(--ivgva-navy)' }}>{contribMonthly.count}</p>
            </div>
            <div className="card ivgva-stat-card" style={{ textAlign: 'center', animationDelay: '0.12s' }}>
              <p style={{ margin: 0, fontSize: 12, color: 'var(--ivgva-gray)', textTransform: 'uppercase' }}>Avg per Contribution</p>
              <p className="ivgva-stat-value" style={{ margin: '4px 0 0', fontSize: 32, fontWeight: 700, color: 'var(--ivgva-purple)' }}>₱{contribMonthly.avgAmount.toLocaleString()}</p>
            </div>
            <div className="card ivgva-stat-card" style={{ textAlign: 'center', animationDelay: '0.18s' }}>
              <p style={{ margin: 0, fontSize: 12, color: 'var(--ivgva-gray)', textTransform: 'uppercase' }}>Unique Contributors</p>
              <p className="ivgva-stat-value" style={{ margin: '4px 0 0', fontSize: 32, fontWeight: 700, color: 'var(--ivgva-success)' }}>{contribMonthly.uniqueMembers}</p>
            </div>
          </>
        )}
      </div>

      {/* Attendance Charts */}
      {loading ? (
        <div className="ivgva-chart-grid">
          <ChartSkeleton />
          <ChartSkeleton />
        </div>
      ) : monthly && (
        <div className="ivgva-chart-grid">
          <div className="ivgva-chart-block" style={{ animationDelay: '0.1s' }}>
            <h3>Monthly Events — Attendance Breakdown</h3>
            {monthlyChartData.length > 0
              ? <ChartWidget type="bar" data={monthlyChartData} xKey="name" yKey="present" color="var(--ivgva-success)" />
              : <p style={{ color: 'var(--ivgva-gray)' }}>No events this month.</p>}
          </div>
          <div className="ivgva-chart-block" style={{ animationDelay: '0.2s' }}>
            <h3>{year} — Attendance Rate by Month</h3>
            <ChartWidget type="line" data={yearlyChartData} xKey="name" yKey="rate" color="var(--ivgva-warning)" />
          </div>
        </div>
      )}

      {/* Status Breakdown */}
      <div className="ivgva-chart-grid">
        {loading ? (
          <>
            <ChartSkeleton />
            <ChartSkeleton />
          </>
        ) : (
          <>
            {monthly && (
              <div className="ivgva-chart-block" style={{ animationDelay: '0.3s' }}>
                <h3>{MONTHS[month - 1]} — Status Breakdown</h3>
                <ChartWidget type="pie" data={statusPieData(monthlyTotals)} height={240} />
              </div>
            )}
            {yearly && (
              <div className="ivgva-chart-block" style={{ animationDelay: '0.4s' }}>
                <h3>{year} — Status Breakdown</h3>
                <ChartWidget type="pie" data={statusPieData(yearlyTotals)} height={240} />
              </div>
            )}
          </>
        )}
      </div>

      {/* Contribution Charts */}
      {loading ? (
        <>
          <div className="ivgva-section-label">Contribution Charts</div>
          <div className="ivgva-chart-grid">
            <ChartSkeleton />
            <ChartSkeleton />
          </div>
          <ChartSkeleton height={200} />
        </>
      ) : contribMonthly && (
        <>
          <div className="ivgva-section-label" role="heading" aria-level="2">Contribution Charts</div>
          <div className="ivgva-chart-grid">
            <div className="ivgva-chart-block" style={{ animationDelay: '0.5s' }}>
              <h3>{MONTHS[month - 1]} — Contributions by Purpose</h3>
              {contribByPurpose.length > 0
                ? <ChartWidget type="pie" data={contribByPurpose} height={240} colors={PIE_COLORS} />
                : <p style={{ color: 'var(--ivgva-gray)' }}>No contributions this month.</p>}
            </div>
            <div className="ivgva-chart-block" style={{ animationDelay: '0.6s' }}>
              <h3>{MONTHS[month - 1]} — Contributions by Payment Method</h3>
              {contribByMethod.length > 0
                ? <ChartWidget type="pie" data={contribByMethod} height={240} colors={PIE_COLORS} />
                : <p style={{ color: 'var(--ivgva-gray)' }}>No contributions this month.</p>}
            </div>
          </div>
          <div className="ivgva-chart-block" style={{ animationDelay: '0.7s' }}>
            <h3>{year} — Monthly Contribution Trend</h3>
            <ChartWidget type="line" data={contribYearlyChart} xKey="name" yKey="total" color="var(--ivgva-purple)" />
          </div>
        </>
      )}
    </div>
  );
}
