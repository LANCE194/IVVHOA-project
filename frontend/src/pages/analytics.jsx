import React, { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import ChartWidget from '../components/ChartWidget.jsx';

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

/* Scoped keyframes for entrance + hover life on stat cards and charts. */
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
    .ivgva-stat-card {
      animation: ivgva-rise-in 0.45s ease both;
      transition: transform 0.2s ease, box-shadow 0.2s ease;
    }
    .ivgva-stat-card:hover {
      transform: translateY(-3px);
      box-shadow: var(--ivgva-shadow-elevated);
    }
    .ivgva-stat-card .ivgva-stat-value {
      animation: ivgva-count-pop 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) both;
      animation-delay: 0.15s;
      display: inline-block;
    }
    .ivgva-chart-block {
      animation: ivgva-rise-in 0.5s ease both;
    }
    /* Native <select> popups are rendered by the browser/OS, not by our CSS,
       so the closed box can look dark while the open list defaults to a
       light theme. color-scheme + option styling gets it as close to the
       dashboard palette as a native control allows. */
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
  `}</style>
);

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

export default function Analytics() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [monthly, setMonthly] = useState(null);
  const [yearly, setYearly] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    Promise.all([
      api.analyticsMonthly(year, month),
      api.analyticsYearly(year)
    ]).then(([m, y]) => { setMonthly(m); setYearly(y); })
      .catch((e) => setError(e.message));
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

  return (
    <div style={{ padding: 24, maxWidth: 1000, margin: '0 auto' }}>
      <AnalyticsStyles />
      <h1>Analytics</h1>

      <div style={{ display: 'flex', gap: 12, marginBottom: 20, alignItems: 'center' }}>
        <select className="input ivgva-select" style={{ width: 120 }} value={year} onChange={(e) => setYear(Number(e.target.value))}>
          {[2024, 2025, 2026, 2027].map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
        <select className="input ivgva-select" style={{ width: 140 }} value={month} onChange={(e) => setMonth(Number(e.target.value))}>
          {MONTHS.map((m, i) => <option key={i} value={i + 1}>{m}</option>)}
        </select>
      </div>

      {error && <p style={{ color: 'var(--ivgva-danger)' }}>{error}</p>}

      {monthly && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 20 }}>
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
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 20 }}>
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

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        <div className="ivgva-chart-block" style={{ animationDelay: '0.3s' }}>
          <h3>{MONTHS[month - 1]} — Status Breakdown</h3>
          <ChartWidget type="pie" data={statusPieData(monthlyTotals)} height={240} />
        </div>
        <div className="ivgva-chart-block" style={{ animationDelay: '0.4s' }}>
          <h3>{year} — Status Breakdown</h3>
          <ChartWidget type="pie" data={statusPieData(yearlyTotals)} height={240} />
        </div>
      </div>
    </div>
  );
}